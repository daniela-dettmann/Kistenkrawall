/* Kistenkrawall: Messbericht (Danielas Wunsch vom 26. Dezember 2026: echte Werte vom iPhone statt Schätzungen).
   Während einer Runde schreibt das Spiel alle fünf Sekunden eine Zeile mit: Bilder pro Sekunde, Bildzeiten, eigene
   Rechenzeit, Zeichenvorgänge, Schärfe, Einheiten, Wetter und Ort auf der Karte. Einstellungen › Grafik › „Bericht
   kopieren“ legt die letzten drei Runden als Text in die Zwischenablage, die neueste zuerst, mit Uhrzeit und Version. Alles bleibt auf dem Gerät, nichts wird
   verschickt, und es steht nichts Persönliches darin.
   Wie man ihn liest: Ist die eigene Rechenzeit (Rechnen) klein und das Bild trotzdem langsam, bremst der Grafikchip.
   Wird es bei gleicher Arbeit (Aufrufe, Dreiecke) mit der Zeit langsamer, drosselt sich das Gerät. */
'use strict';
const PERF={STEP:5,FIRST:15,MAX:360,rounds:[],cur:null,last:0};
(function(){
  const KEY='kk-perf',WX={regen:'Regen',schnee:'Schnee',sand:'Sandsturm',asche:'Asche',dunst:'Dunst'};
  try{const v=JSON.parse(localStorage.getItem(KEY)||'[]');if(Array.isArray(v))PERF.rounds=v.filter(r=>r&&Array.isArray(r.rows)).slice(-3);}catch(e){}
  const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(PERF.rounds));}catch(e){}show();};
  // what is switched on, in one short line
  const look=()=>{const n={mirror:'Spiegelungen',ground:'Boden',lamps:'Lampen',rays:'Lichtstrahlen',lean:'Spiegelbild einfach',shade:'Schatten einfach',plain:'Ferne einfach'};
    return gfxFine()?'Hoch: Auflösung '+(GFX.opt.dyn?'automatisch':GFX.opt.sharp?'voll':'sparsam')+', '+Object.keys(n).filter(k=>GFX.opt[k]).map(k=>n[k]).join(', ')+(GFX.soft?', weiche Schatten':''):'Niedrig'+(GFX.soft?', weiche Schatten':'');},setup=()=>(GFX.cap>=999?'FPS offen':'höchstens '+GFX.cap+' FPS')+' · '+look()+(typeof BGM!=='undefined'&&BGM.on?' · Musik im Hintergrund an':'');

  PERF.look=look;

  /* ---------- Measuring ---------- */
  let own=0,t1=0,prev=0,seen=0,was='',d=[],js=0,calls=0,tri=0;
  // own work per frame: everything between the start of the calculation and the last drawing command
  {const _u=update;update=function(dt){t1=performance.now();return _u.apply(this,arguments);};}
  {const _r=window.gfxRender;window.gfxRender=function(){_r();own=t1?performance.now()-t1:0;t1=0;};}
  const clear=()=>{d=[];js=calls=tri=0;};
  /* Hitches (Danielas Hinweis vom 28. Dezember 2026: ein Hänger gut fünf Sekunden nach dem Start): a single picture that takes much
     longer than the ones before it, with the second it came and with what happened just before. PERF.mark notes such events. */
  let marks=[],usual=0,w0=0,had=null;
  PERF.mark=(what,at)=>{marks.push([at||performance.now(),what]);if(marks.length>40)marks.shift();};
  PERF.HIT=60;
  const watch=()=>{   // what the drawing itself loads or renews
    const p=renderer.info.programs.length,x=renderer.info.memory.textures,g=renderer.info.memory.geometries,s=typeof SHADOW!=='undefined'?SHADOW.full:0,n=units.length,c=crates.length;
    if(had){if(p>had.p)PERF.mark((p-had.p)+' Grafikprogramme');if(x>had.x)PERF.mark((x-had.x)+' Texturen');if(g>had.g+3)PERF.mark((g-had.g)+' Formen');if(s>had.s)PERF.mark('ganze Schattenkarte');
      if(n>had.n)PERF.mark('neue Einheit');if(c>had.c)PERF.mark('neue Kiste');}
    had={p,x,g,s,n,c};};
  const hit=(r,ms,w)=>{
    const now=performance.now(),why=[...new Set(marks.filter(m=>now-m[0]<ms+1500).map(m=>m[1]))];
    r.hits=r.hits||[];if(r.hits.length<12)r.hits.push({t:+r.t.toFixed(1),ms:Math.round(ms),w:Math.round(w),why});};
  PERF.begin=()=>{
    const now=Date.now(),l=PERF.rounds[PERF.rounds.length-1];
    PERF.cur={at:now,v:appVersion(),map:MAP,xmas:!!XMAS,set:setup(),set0:setup(),gap:l&&l.end?Math.max(0,Math.round((now-l.end)/1000)):null,end:now,t:0,rows:[]};
    PERF.rounds.push(PERF.cur);if(PERF.rounds.length>3)PERF.rounds.shift();clear();};
  // one frame: ms since the last one, own work, draw calls, triangles
  PERF.frame=(ms,w,c,k)=>{
    const r=PERF.cur;if(!r||ms<=0||ms>1000)return;   // longer gaps are pauses and loading
    if(ms>PERF.HIT&&ms>usual*2.5)hit(r,ms,w0);usual=usual?usual*0.95+Math.min(ms,100)*0.05:ms;w0=w;   // the work of the picture before: that is the one that was late
    {const q=Math.floor(r.t);if(q<PERF.FIRST){r.sec=r.sec||[];const e=r.sec[q]||(r.sec[q]=[0,0]);e[0]++;e[1]=Math.round((e[1]+ms)*10)/10;}}   // the first seconds one by one
    d.push(ms);js+=w;calls+=c;tri+=k;r.t+=ms/1000;PERF.last+=ms;if(PERF.last<PERF.STEP*1000)return;
    const n=d.length,s=d.slice().sort((a,b)=>a-b),sum=PERF.last,set=setup();PERF.last=0;
    if(set!==r.set){r.set=set;r.rows.push({t:Math.round(r.t),note:set});}
    let u=0;for(const q of units)if(q.alive)u++;
    r.rows.push({t:Math.round(r.t),f:+(n*1000/sum).toFixed(1),p:Math.round(s[Math.min(n-1,Math.floor(n*0.95))]),w:Math.round(s[n-1]),j:+(js/n).toFixed(1),c:Math.round(calls/n),k:Math.round(tri/n/1000),
      r:+(renderer.getPixelRatio()*(typeof SHARP!=='undefined'?SHARP.s:1)).toFixed(2),u,x:player?Math.round(player.x):0,z:player?Math.round(player.z):0,wx:DN.wx.s>0.15&&WX[DN.wx.kind]||'',n:DN.night>0.5?1:0});
    if(r.rows.length>PERF.MAX)r.rows.splice(120,r.rows.length-PERF.MAX);   // the start matters most, so a very long round loses its middle
    r.end=Date.now();clear();
  };
  (function tick(now){
    requestAnimationFrame(tick);if(typeof BENCH!=='undefined'&&BENCH.on)return;
    if(state==='play'&&was==='play'&&GFX.drawn===seen)return;seen=GFX.drawn;   // a skipped refresh is not a frame
    const ms=now-prev;prev=now;watch();
    if(state!=='play'||document.hidden){if(was==='play'){if(PERF.cur)PERF.cur.end=Date.now();save();}was=document.hidden?'':state;return;}
    if(was!=='play'){   // a round starts or goes on after a pause
      if(!PERF.cur||PERF.fresh){PERF.fresh=false;PERF.begin();PERF.last=0;}else if(PERF.cur.rows.length)PERF.cur.rows.push({t:Math.round(PERF.cur.t),note:'nach Pause weiter'});
      was='play';clear();PERF.last=0;w0=own;usual=0;return;}
    PERF.frame(ms,own,renderer.info.render.calls,renderer.info.render.triangles);
  })(performance.now());
  {const _n=newGame;newGame=function(){PERF.fresh=true;return _n.apply(this,arguments);};}
  window.addEventListener('pagehide',()=>{if(PERF.cur)save();});

  /* ---------- The report ---------- */
  const mean=(a,k)=>a.length?a.reduce((s,q)=>s+q[k],0)/a.length:0,num=(v,n)=>v.toFixed(n||0).replace('.',',');
  PERF.sum=r=>{const a=r.rows.filter(q=>q.f);if(!a.length)return null;
    const from=a.filter(q=>q.t<=20),end=a.slice(-6);
    return {all:mean(a,'f'),start:mean(from.length?from:a.slice(0,1),'f'),end:mean(end,'f'),min:Math.min(...a.map(q=>q.f)),js:mean(a,'j'),t:a[a.length-1].t};};
  const two=v=>String(v).padStart(2,'0'),clock=t=>{const d=new Date(t);return two(d.getHours())+':'+two(d.getMinutes());};
  PERF.when=t=>{const d=new Date(t);return two(d.getDate())+'.'+two(d.getMonth()+1)+'. '+clock(t)+' Uhr';};   // the clock of the device
  PERF.text=()=>{
    const gl=renderer.getContext(),x=gl.getExtension('WEBGL_debug_renderer_info'),L=['Kistenkrawall Messbericht','Version: '+appVersion()+' · '+diagDevice(),'Kopiert: '+PERF.when(Date.now()),
      'Bild: '+renderer.domElement.width+' × '+renderer.domElement.height+' · Bildschirm '+num(window.devicePixelRatio||1,1)+'-fach, '+(GFX.hz||'?')+' Hz im Browser · '+(gfxOn('dyn')&&SHARP.how?'Kanten '+SHARP.how+' · ':'')+(x?gl.getParameter(x.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))];
    if(!PERF.rounds.some(r=>r.rows.length))L.push('Noch keine Runde gemessen.');
    let nth=0;for(const r of PERF.rounds.slice().reverse()){const s=PERF.sum(r);if(!s)continue;   // the newest first
      L.push('',(nth++?'Ältere Runde: ':'Neueste Runde: ')+r.map+(r.xmas?' (Weihnachten)':'')+(r.at?' · '+PERF.when(r.at)+' bis '+clock(r.end):r.end?' · bis '+PERF.when(r.end):'')+(r.v?' · Version '+r.v:'')+(r.gap!==null?' · '+r.gap+' s nach der Runde davor':''),'Einstellungen: '+(r.set0||r.set),
        'FPS: Schnitt '+num(s.all)+', erste 20 s '+num(s.start)+', letzte 30 s '+num(s.end)+', schlechteste 5 s '+num(s.min)+' · Rechnen '+num(s.js,1)+' ms je Bild','Zeit | FPS | 95 % unter ms | längstes ms | Rechnen ms | Aufrufe | Dreiecke | Schärfe | Einheiten | Ort | Wetter');
      if(r.sec)L.splice(L.length-1,0,'Erste '+r.sec.length+' Sekunden, FPS je Sekunde: '+r.sec.map(e=>e&&e[1]?num(e[0]*1000/e[1]):'-').join(' · '),
        'Hänger: '+(r.hits?r.hits.map(h=>num(h.t,1)+' s: '+h.ms+' ms (Rechnen '+h.w+' ms'+(h.why.length?', kurz davor: '+h.why.join(', '):'')+')').join(' · '):'keine'));
      // the first two minutes line by line, after that three lines become one
      let g=[];const put=()=>{if(!g.length)return;const e=g[g.length-1],m=k=>mean(g,k);
        L.push([e.t+' s',num(m('f')),num(Math.max(...g.map(q=>q.p))),num(Math.max(...g.map(q=>q.w))),num(m('j'),1),num(m('c')),num(m('k'))+'k',num(e.r,2),e.u,e.x+'/'+e.z,(e.wx||'klar')+(e.n?', Nacht':'')].join(' | '));g=[];};
      for(const q of r.rows){if(q.note){put();L.push(q.t+' s | '+q.note);continue;}g.push(q);if(q.t<=120||g.length>=3)put();}put();}
    return L.join('\n')+(typeof BENCH!=='undefined'&&BENCH.last?'\n'+BENCH.text():'');};

  /* ---------- Settings › Grafik ---------- */
  const btn=$('#perfCopy'),out=$('#perfInfo');
  function show(t){if(!out)return;const r=PERF.rounds.filter(q=>q.rows.some(z=>z.f)).pop(),s=r&&PERF.sum(r);
    out.textContent=t||(s?'Letzte Runde: im Schnitt '+num(s.all)+' FPS, am Anfang '+num(s.start)+', am Ende '+num(s.end):'Das Spiel misst beim Spielen mit. Nach einer Runde hier kopieren und Claude schicken');}
  if(btn)btn.addEventListener('click',()=>{const t=PERF.text(),no=()=>show('Kopieren ging nicht. Bitte noch einmal tippen');
    if(navigator.clipboard)navigator.clipboard.writeText(t).then(()=>show('Kopiert. Jetzt bei Claude einfügen'),no);else no();});
  show();
})();
