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
const BGM=(()=>{
  const RATE=22050,NAMES={menu:'Titelmusik',ruhe:'Bauruhe',angriff:'Angriffswelle',ruhe_x:'Bauruhe (Weihnachten)',angriff_x:'Angriffswelle (Weihnachten)',menu_x:'Titelmusik (Weihnachten)'};
  // off unless switched on: rendering the pieces made the menu hang on Daniela's iPhone (4 Dec 2026)
  let on=false;
  try{if(localStorage.getItem('kk-bgm')==='1')on=true;}catch(e){}
  const files={};       // name -> {url, level}
  let el=null,busy=false,cur=null,unlocked=false,front=!document.hidden;
  const level=()=>musicVol*mainVol;
  const title=n=>'Kistenkrawall – '+(NAMES[n]||n);
  // the pieces the game can want right now: the one playing first, then the other one of the round, then the title
  function wanted(){
    const w=soundOn?wantedMusic():null;
    if(!w)return [];
    const x=/_x$/.test(w)?'_x':'',list=[w,'ruhe'+x,'angriff'+x,'menu'+x];
    return [...new Set(list)].filter(n=>MUSIC.tracks[n]&&!MUSIC.tracks[n].once);
  }
  function silentUrl(){
    const n=Math.round(RATE/10),b=new DataView(new ArrayBuffer(44+n*4));
    header(b,n);return URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}));
  }
  function header(b,n){
    const w=(o,t)=>{for(let i=0;i<t.length;i++)b.setUint8(o+i,t.charCodeAt(i));};
    w(0,'RIFF');b.setUint32(4,36+n*4,true);w(8,'WAVE');w(12,'fmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,2,true);
    b.setUint32(24,RATE,true);b.setUint32(28,RATE*4,true);b.setUint16(32,4,true);b.setUint16(34,16,true);w(36,'data');b.setUint32(40,n*4,true);
  }
  // render one loop of a piece (intro, then the loop twice; the second loop already holds the echo of the first)
  async function render(name,lv,limit){
    const tr=MUSIC.tracks[name],sd=60/tr.bpm/4,st=tr.steps||16,dur=secs=>secs.reduce((a,s)=>a+tr.sections[s].bars.length*st*sd,0);
    const intro=dur(tr.intro||[]),loop=limit?Math.min(limit,dur(tr.loop)):dur(tr.loop);
    const ctx=new OfflineAudioContext(2,Math.ceil((0.05+intro+2*loop+0.5)*RATE),RATE);
    const m=MUSIC.create(ctx,ctx.destination);m.volume=lv;m.renderUntil(name,0.05+intro+2*loop);
    const buf=await ctx.startRendering(),from=Math.round((0.05+intro+loop)*RATE),n=Math.round(loop*RATE);
    const b=new DataView(new ArrayBuffer(44+n*4));header(b,n);
    const L=buf.getChannelData(0),R=buf.getChannelData(1);
    for(let i=0;i<n;i++){b.setInt16(44+i*4,Math.max(-1,Math.min(1,L[from+i]))*32767,true);b.setInt16(46+i*4,Math.max(-1,Math.min(1,R[from+i]))*32767,true);}
    return URL.createObjectURL(new Blob([b.buffer],{type:'audio/wav'}));
  }
  // a file is stale when the music volume changed noticeably since it was rendered
  const fresh=n=>files[n]&&Math.abs(files[n].level-level())<=Math.max(0.01,0.2*level());
  async function prepare(name,limit){
    const lv=level(),url=await render(name,lv,limit);
    if(files[name])URL.revokeObjectURL(files[name].url);
    files[name]={url,level:lv};
    if(cur===name)cur=null;   // let sync() load the new file
  }
  // one piece at a time, never during a fight (scheduling a piece takes the main thread for a moment)
  async function work(){
    if(busy||!on||!unlocked||document.hidden)return;
    if(navigator.webdriver&&!BGM.allowInTests)return;   // the browser test renders short pieces itself
    if(state==='play'&&!(peaceT>0))return;
    const next=wanted().find(n=>!fresh(n));
    if(!next||level()<=0)return;
    busy=true;
    try{await prepare(next);}catch(e){console.error(e);}
    busy=false;sync();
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
    el.addEventListener('pause',()=>{if('mediaSession' in navigator)navigator.mediaSession.playbackState='paused';});
  }
  // inside a tap: start the element once (silently), so that iOS lets it play later without a tap
  function unlock(){
    if(unlocked||!on)return;
    if(!el)make();
    unlocked=true;el.src=silentUrl();
    // only a refusal counts; an abort because the real music was loaded right after is fine
    el.play().catch(e=>{if(e&&e.name==='NotAllowedError')unlocked=false;});
    setTimeout(work,3000);
  }
  for(const ev of ['pointerdown','touchend','keydown'])window.addEventListener(ev,unlock,{capture:true,passive:true});
  // keep the element on the piece the game wants, muted in front and audible in the background
  function sync(){
    if(!el||!unlocked)return;
    const w=on&&soundOn&&level()>0?wanted()[0]:null,f=w&&files[w];
    if(!f){if(!el.paused&&cur){el.pause();cur=null;}return;}
    if(cur!==w){cur=w;el.src=f.url;session(w);}
    el.muted=front;
    try{el.volume=1;}catch(e){}
    if(el.paused)el.play().catch(()=>{});
  }
  document.addEventListener('visibilitychange',()=>{
    front=!document.hidden;
    if(!el||!unlocked)return;
    if(!front&&on&&soundOn){sync();el.muted=false;if(el.paused)el.play().catch(()=>{});}
    else{el.muted=true;sync();}
  });
  setInterval(()=>{sync();work();},1000);
  // settings: the switch in Einstellungen › Ton
  function syncUI(){const b=document.querySelector('#bgmToggle');if(b){b.setAttribute('aria-checked',on?'true':'false');b.disabled=!soundOn;}}
  const btn=document.querySelector('#bgmToggle');
  if(btn)btn.addEventListener('click',()=>{
    on=!on;try{localStorage.setItem('kk-bgm',on?'1':'0');}catch(e){}
    if(on){unlock();work();}else if(el){el.pause();cur=null;}
    syncUI();
  });
  for(const b of document.querySelectorAll('.sndBtn'))b.addEventListener('click',()=>{syncUI();sync();});
  syncUI();
  return {prepare,sync,files,get el(){return el;},get on(){return on;},get unlocked(){return unlocked;},get front(){return front;},wanted,fresh,allowInTests:false};
})();
