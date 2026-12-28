/* Kistenkrawall: Musik im Hintergrund weiterspielen (Einstellungen › Ton) */
'use strict';
// iOS stops Web Audio as soon as the app goes to the background, so the game music falls silent when the player
// swipes the app away or locks the iPhone. An <audio> element with a sound file may keep playing there, and shows
// in the Dynamic Island and on the lock screen (tested with musiktest.html on Daniela's iPhone, iOS 18.7).
// But iOS ignores the volume of an <audio> element. So the game keeps its live music in front (with the sliders,
// quieter in the pause, switching on the bar) and only hands over when it goes to the background:
//  - each piece the game wants is rendered once into a sound file (OfflineAudioContext, then WAV), at the music
//    volume of the moment (Musik × Gesamt), because the file cannot be made quieter afterwards;
//  - in front the element plays that file muted alongside (iOS allows muting, and an element that is already
//    playing may be started again in the background);
//  - on going to the background the element is unmuted (and restarted if iOS paused it); back in front it is
//    muted again and the live music takes over (audio.js resumes the AudioContext).
// Rendering a piece took 6 to 12 seconds on the iPhone and made the menu hang (4 Dec 2026), and a map change
// reloads the page, so everything was rendered again. Therefore (#54):
//  - finished pieces are kept in the Cache Storage ('kk-bgm', kept by sw.js across updates) and only rendered again
//    when the music volume or the piece itself changed;
//  - a piece is rendered in small steps with breaks in between, so the page stays responsive;
//  - rendering only starts a few seconds after the last tap, and only in the menu. Until #82 it also ran in the quiet
//    phase of a round, for half a minute and more. A round started meanwhile puts it on hold until the menu is back.
const BGM=(()=>{
  const RATE=22050,NAMES={menu:'Titelmusik',ruhe:'Bauruhe',angriff:'Angriffswelle',ruhe_x:'Bauruhe (Weihnachten)',angriff_x:'Angriffswelle (Weihnachten)',menu_x:'Titelmusik (Weihnachten)'};
  const STORE='kk-bgm',STEP=3,BREAK=40,IDLE=4000;   // render STEP seconds of music, then a BREAK (ms); start IDLE ms after the last tap
  // off unless switched on: rendering the pieces made the menu hang on Daniela's iPhone (4 Dec 2026)
  let on=false;
  try{if(localStorage.getItem('kk-bgm')==='1')on=true;}catch(e){}
  const files={};       // name -> {url, level}
  let el=null,busy=null,held=false,cur=null,unlocked=false,front=!document.hidden,loaded=false,loading=false,lastTap=0;
  const level=()=>musicVol*mainVol;
  const title=n=>'Kistenkrawall – '+(NAMES[n]||n);
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  const calm=async()=>{while(state!=='menu'){held=true;await wait(500);}held=false;};   // rendering is on hold outside the menu
  const note=t=>{if(typeof PERF!=='undefined'&&PERF.mark)PERF.mark(t);};   // for the measuring report: did a hitch come from here?
  // the pieces the game can want right now: the one playing first, then the other one of the round, then the title
  function wanted(){
    const w=soundOn?wantedMusic():null;
    if(!w)return [];
    const x=/_x$/.test(w)?'_x':'',list=[w,'ruhe'+x,'angriff'+x,'menu'+x];
    return [...new Set(list)].filter(n=>MUSIC.tracks[n]&&!MUSIC.tracks[n].once);
  }
  // a stored piece is only used while the piece itself is unchanged
  function stamp(name){
    const t=JSON.stringify(MUSIC.tracks[name])+'|'+RATE;let h=0;
    for(let i=0;i<t.length;i++)h=(h*31+t.charCodeAt(i))|0;
    return (h>>>0).toString(36);
  }
  const key=name=>new Request('bgm/'+name+'.wav');
  function silentUrl(){
    const n=Math.round(RATE/10),b=new DataView(new ArrayBuffer(44+n*4));
    header(b,n);return URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}));
  }
  function header(b,n){
    const w=(o,t)=>{for(let i=0;i<t.length;i++)b.setUint8(o+i,t.charCodeAt(i));};
    w(0,'RIFF');b.setUint32(4,36+n*4,true);w(8,'WAVE');w(12,'fmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,2,true);
    b.setUint32(24,RATE,true);b.setUint32(28,RATE*4,true);b.setUint16(32,4,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,n*4,true);
  }
  // render one loop of a piece (intro, then the loop twice; the second loop already holds the echo of the first),
  // in steps: the offline context stops every STEP seconds, the next notes are scheduled, and after a break it goes on
  // (with a limit, as in the browser test, it is a short piece that does not wait for the menu)
  async function render(name,lv,limit){
    const tr=MUSIC.tracks[name],sd=60/tr.bpm/4,st=tr.steps||16,dur=secs=>secs.reduce((a,s)=>a+tr.sections[s].bars.length*st*sd,0);
    const intro=dur(tr.intro||[]),loop=limit?Math.min(limit,dur(tr.loop)):dur(tr.loop),end=0.05+intro+2*loop;
    const ctx=new OfflineAudioContext(2,Math.ceil((end+0.5)*RATE),RATE);
    const m=MUSIC.create(ctx,ctx.destination);m.volume=lv;m.renderStart(name);m.renderTo(Math.min(end,STEP+1));
    const all=()=>m.renderTo(end);   // fallback: a browser without suspend gets the whole piece at once
    if(typeof ctx.suspend!=='function')all();
    else for(let t=STEP;t<end;t+=STEP){
      const at=t;
      try{ctx.suspend(at).then(()=>{m.renderTo(Math.min(end,at+STEP+1));setTimeout(async()=>{if(!limit)await calm();ctx.resume();},BREAK);},all);}catch(e){all();}
    }
    const buf=await ctx.startRendering(),from=Math.round((0.05+intro+loop)*RATE),n=Math.round(loop*RATE);
    const b=new DataView(new ArrayBuffer(44+n*4));header(b,n);
    const L=buf.getChannelData(0),R=buf.getChannelData(1);
    for(let i0=0;i0<n;i0+=RATE*4){   // also the conversion in steps
      for(let i=i0,e=Math.min(n,i0+RATE*4);i<e;i++){b.setInt16(44+i*4,Math.max(-1,Math.min(1,L[from+i]))*32767,true);b.setInt16(46+i*4,Math.max(-1,Math.min(1,R[from+i]))*32767,true);}
      await wait(0);if(!limit)await calm();
    }
    return new Blob([b.buffer],{type:'audio/wav'});
  }
  function use(name,blob,lv){
    if(files[name])URL.revokeObjectURL(files[name].url);
    files[name]={url:URL.createObjectURL(blob),level:lv};
    if(cur===name)cur=null;   // let sync() load the new file
  }
  // a file is stale when the music volume changed noticeably since it was rendered
  const fresh=n=>files[n]&&Math.abs(files[n].level-level())<=Math.max(0.01,0.2*level());
  async function prepare(name,limit){
    busy=name;info();note('Musikdatei wird vorbereitet');
    try{
      const lv=level(),blob=await render(name,lv,limit);
      use(name,blob,lv);
      try{const c=await caches.open(STORE);await c.put(key(name),new Response(blob,{headers:{'content-type':'audio/wav','x-level':String(lv),'x-stamp':stamp(name)}}));}catch(e){}
    }finally{busy=null;held=false;info();note('Musikdatei fertig');}
  }
  // the pieces rendered earlier on this device (after a map change, a restart or an update)
  async function load(){
    if(loaded||loading)return;
    if(!('caches' in window)){loaded=true;return;}
    loading=true;
    try{
      const c=await caches.open(STORE);
      for(const name of Object.keys(NAMES)){
        if(files[name]||!MUSIC.tracks[name])continue;
        const r=await c.match(key(name));if(!r)continue;
        if(r.headers.get('x-stamp')!==stamp(name)){await c.delete(key(name));continue;}
        use(name,await r.blob(),+r.headers.get('x-level')||0);
      }
    }catch(e){console.error(e);}
    loading=false;loaded=true;info();note('Musikdateien aus dem Speicher geholt');sync();
  }
  // one piece at a time, only in the menu and while the player is not tapping; the title comes last, it is by far the
  // longest, and the pieces of the round should be ready before the round begins
  async function work(){
    if(busy||!on||!unlocked||document.hidden)return;
    if(!loaded){load();return;}
    if(navigator.webdriver&&!BGM.allowInTests)return;   // the browser test renders short pieces itself
    if(state!=='menu')return;
    if(performance.now()-lastTap<IDLE)return;
    const next=wanted().sort((a,b)=>/^menu/.test(a)-/^menu/.test(b)).find(n=>!fresh(n));
    if(!next||level()<=0)return;
    try{await prepare(next);}catch(e){console.error(e);}
    sync();
  }
  function session(name){
    if(!('mediaSession' in navigator))return;
    try{
      navigator.mediaSession.metadata=new MediaMetadata({title:title(name),artist:'Kistenkrawall',album:'Kistenkrawall',
        artwork:[{src:'icons/icon-192.png',sizes:'192x192',type:'image/png'},{src:'icons/icon-512.png',sizes:'512x512',type:'image/png'}]});
      navigator.mediaSession.setActionHandler('play',()=>{if(el)el.play().catch(()=>{});});
      navigator.mediaSession.setActionHandler('pause',()=>{if(el)el.pause();});
    }catch(e){}
  }
  function make(){
    el=new Audio();el.loop=true;el.muted=true;el.preload='auto';el.setAttribute('playsinline','');
    el.addEventListener('play',()=>{if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing';});
    el.addEventListener('timeupdate',()=>{if(away&&away.t!==null&&Math.abs(el.currentTime-away.pos)>0.05){away.pos=el.currentTime;away.moved=performance.now();}});
    el.addEventListener('pause',()=>{if(away&&away.t!==null)away.stop=true;if('mediaSession' in navigator)navigator.mediaSession.playbackState='paused';});
  }
  // inside a tap: start the element once (silently), so that iOS lets it play later without a tap.
  // Only touchend, click and keydown count as a tap for iOS; pointerdown on a touch screen does not. Before #55 the
  // refused attempt on pointerdown blocked the one on touchend, so it only worked after using the switch (5 Dec 2026).
  let unlocking=false;
  function unlock(){
    lastTap=performance.now();
    if(unlocked||unlocking||!on)return;
    if(!el)make();
    // Not muted: a muted element may always play, so iOS would not refuse a touch that does not count (the end of a swipe or
    // of a push on the stick). The game then took itself for unlocked and iOS stopped the music on going to the background.
    // The file is silent, so nothing is heard.
    unlocking=true;el.muted=false;el.src=silentUrl();
    // only a refusal counts; an abort because the real music was loaded right after is fine
    el.play().then(()=>{unlocked=true;},e=>{if(!(e&&e.name==='NotAllowedError'))unlocked=true;})
      .finally(()=>{unlocking=false;el.muted=front;info();sync();});
    load();
  }
  window.addEventListener('pointerdown',()=>{lastTap=performance.now();},{capture:true,passive:true});
  for(const ev of ['touchend','click','keydown'])window.addEventListener(ev,unlock,{capture:true,passive:true});
  // keep the element on the piece the game wants, muted in front and audible in the background
  function sync(){
    if(!el||!unlocked)return;
    const w=on&&soundOn&&level()>0?wanted()[0]:null,f=w&&files[w];
    if(!f){if(!el.paused&&cur){el.pause();cur=null;}return;}
    if(cur!==w){cur=w;note('Musikdatei gewechselt');el.src=f.url;session(w);}
    el.muted=front;
    try{el.volume=1;}catch(e){}
    if(el.paused)el.play().catch(()=>{});
  }
  document.addEventListener('visibilitychange',()=>{
    front=!document.hidden;
    if(front)back();else leave();
    if(!el||!unlocked)return;
    if(!front&&on&&soundOn){sync();el.muted=false;if(el.paused)el.play().catch(e=>{if(away)away.err=e&&e.name;});if(away&&cur)away.t=away.pos=el.currentTime;}
    else{el.muted=true;sync();}
  });
  // what happened the last time the app was left, as one sentence under the switch (kept for the next start)
  let away=null,last='';try{last=localStorage.getItem('kk-bgm-last')||'';}catch(e){}
  function leave(){away=on&&soundOn&&level()>0&&wantedMusic()?{at:performance.now(),t:null,pos:null,moved:0,stop:false,err:'',why:!unlocked?'der Ton war noch nicht freigegeben':!files[wanted()[0]]?'das Stück „'+(NAMES[wanted()[0]]||'')+'“ war noch nicht vorbereitet':''}:null;}
  function back(){
    const a=away;away=null;if(!a||performance.now()-a.at<1500)return;   // too short to tell
    // The piece loops, so the place alone proves nothing: after a whole round it is the same again. What counts is that it
    // was still moving shortly before the return; only if the page itself slept meanwhile, the place has to do.
    const live=a.t!==null&&!a.stop&&el&&!el.paused;let ran=live&&performance.now()-a.moved<3000;
    if(live&&!ran&&!a.moved){ran=Math.abs(el.currentTime-a.t)>0.3;
      if(!ran){const d=el.duration,r=(performance.now()-a.at)/1000%d;if(!(d>0)||Math.min(r,d-r)<0.8)return;}}   // cannot tell
    last=ran?'Zuletzt im Hintergrund: Musik lief weiter.':'Zuletzt im Hintergrund: still, '+(a.why||(a.err?'das iPhone hat den Start abgelehnt ('+a.err+')':'die Musik wurde angehalten'))+'.';
    try{localStorage.setItem('kk-bgm-last',last);}catch(e){}info();
  }
  // leaving the page (map change, update): let go of the sound file first
  window.addEventListener('pagehide',()=>{if(el){try{el.pause();el.removeAttribute('src');el.load();}catch(e){}cur=null;}});
  setInterval(()=>{sync();work();info();},1000);
  // settings: the switch in Einstellungen › Ton, with a line that says how far the pieces are
  function info(){
    const i=document.querySelector('#bgmInfo');if(!i)return;
    let t='';
    if(on&&soundOn){
      const ready=wanted().filter(fresh).map(n=>NAMES[n]);
      if(busy)t=held?'Angefangen: '+NAMES[busy]+'. Geht im Hauptmenü weiter.':'Wird vorbereitet: '+NAMES[busy]+' …';
      else if(!loaded)t=unlocked?'Wird geladen …':'Startet nach dem ersten Tippen';
      else if(level()<=0)t='Musik steht auf 0';
      else if(ready.length&&ready.length===wanted().length)t='Bereit: '+ready.join(', ');
      else t=(ready.length?'Bereit: '+ready.join(', ')+'. ':'')+'Der Rest wird vorbereitet, sobald du im Hauptmenü kurz nichts tippst.';
    }
    if(t&&last)t+=' '+last;
    i.hidden=!t;if(i.textContent!==t)i.textContent=t;
  }
  function syncUI(){const b=document.querySelector('#bgmToggle');if(b){b.setAttribute('aria-checked',on?'true':'false');b.disabled=!soundOn;}info();}
  const btn=document.querySelector('#bgmToggle');
  if(btn)btn.addEventListener('click',()=>{
    on=!on;try{localStorage.setItem('kk-bgm',on?'1':'0');}catch(e){}
    if(on){unlock();}else if(el){el.pause();cur=null;}
    syncUI();
  });
  for(const b of document.querySelectorAll('.sndBtn'))b.addEventListener('click',()=>{syncUI();sync();});
  syncUI();
  return {prepare,sync,load,files,get el(){return el;},get on(){return on;},get unlocked(){return unlocked;},get front(){return front;},get loaded(){return loaded;},get busy(){return busy;},get held(){return held;},wanted,fresh,info,allowInTests:false};
})();
