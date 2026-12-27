/* Kistenkrawall: Leistungstest (nach Danielas Messbericht vom 27. Dezember 2026: mit einem Drittel der Bildpunkte war es
   nicht schneller; lädt nach perf.js). Statt zu raten, was das iPhone bremst, misst das Spiel es selbst: Es zeichnet
   dieselbe Ansicht der Karte (mit Wasser im Bild, sonst sagt „ohne Spiegelbild“ nichts), lässt dabei jeweils eine Sache weg und vergleicht. Nach jeder Messung kommt wieder das ganze
   Bild dran; so stört es nicht, wenn das Gerät unterwegs warm wird. Dauert knapp eine Minute, verändert keine
   Einstellung und keinen Spielstand. Das Ergebnis steht im Messbericht (Einstellungen › Grafik › Messen). */
'use strict';
const BENCH={on:false,last:null,ROUNDS:3,FRAMES:4,PACE:8000,water:false,run:null,text:null};
(function(){
  try{BENCH.last=JSON.parse(localStorage.getItem('kk-bench')||'null');}catch(e){}
  const gl=renderer.getContext(),px=new Uint8Array(4),num=(v,n)=>v.toFixed(n||0).replace('.',',');
  const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);   // waits until the picture is really finished
  // hiding: layers instead of visible, because children and lights must stay (their number may never change)
  const hide=test=>()=>{const m=[];scene.traverse(o=>{if((o.isMesh||o.isPoints||o.isLine||o.isSprite)&&o.layers.mask&&test(o)){m.push([o,o.layers.mask]);o.layers.mask=0;}});return ()=>{for(const [o,k] of m)o.layers.mask=k;};};
  const mats=o=>[].concat(o.material||[]),inUnit=new Set();
  const size=k=>()=>{renderer.setPixelRatio(GFX.dyn.top*k);return ()=>renderer.setPixelRatio(GFX.dyn.top);};
  const calm=s=>()=>{const d=GFX.opt.dyn,s0=GFX.dyn.s;GFX.opt.dyn=true;GFX.dyn.s=SHARP.s=s;SHARP.cut=true;return ()=>{GFX.opt.dyn=d;GFX.dyn.s=s0;SHARP.s=d?s0:1;SHARP.cut=true;};};
  const LIST=()=>[
    ['halb so viele Bildpunkte',size(0.707)],['fast keine Bildpunkte',size(0.15)],
    ...(SHARP.warm&&gfxFine()?[['Auflösung automatisch, 80 %',calm(0.8)],['Auflösung automatisch, 60 %',calm(0.6)]]:[]),
    ['ohne Spiegelbild',()=>{const m=GFX.opt.mirror;GFX.opt.mirror=false;return ()=>{GFX.opt.mirror=m;};}],
    ['ohne Schattenkarte',()=>{const M=renderer.shadowMap,r=M.render;M.render=()=>{};return ()=>{M.render=r;};}],
    ['ohne Blätter',hide(o=>mats(o).some(m=>m.userData.kkLeaf))],
    ['ohne Gras',hide(o=>mats(o).some(m=>m.alphaTest>0&&!m.userData.kkLeaf))],
    ['ohne Boden',hide(o=>mats(o).some(m=>m.map&&m.map===TX.ground))],
    ['ohne Himmel',hide(o=>o===sky)],
    ['ohne Durchsichtiges',hide(o=>o!==sky&&mats(o).some(m=>m.transparent))],
    ['ohne Figuren und Fahrzeuge',()=>{inUnit.clear();for(const u of units)if(u.bot&&u.bot.g)u.bot.g.traverse(o=>inUnit.add(o));return hide(o=>inUnit.has(o))();}],
    ['leeres Bild',hide(()=>true)]];
  // always the same view: behind the own base, looking across the map, turned until water is in the picture
  let yaw=0;const UP=new THREE.Vector3(0,1,0);
  const turn=()=>{for(const a of [0,0.5,-0.5,1,-1,1.6,-1.6,2.3,-2.3,3.1]){yaw=a;view();if(!MIRROR.water||MIRROR.look())return MIRROR.water;}yaw=0;return false;};
  function view(){const b=BASES[0],c=BASES[1],d=Math.hypot(c.x-b.x,c.z-b.z),x=b.x-(c.x-b.x)/d*6,z=b.z-(c.z-b.z)/d*6;
    camera.position.set(x,hgt(x,z)+4.2,z);camera.lookAt(b.x+(c.x-b.x)/d*14,hgt(b.x,b.z)+1,b.z+(c.z-b.z)/d*14);if(yaw)camera.rotateOnWorldAxis(UP,yaw);camera.updateMatrixWorld();}
  let own=0;
  function shot(change){   // average time of one picture in ms
    const p=camera.position.clone(),q=camera.quaternion.clone(),undo=change&&change();
    try{view();gfxRender();gfxRender();sync();const t=performance.now();own=0;
      for(let i=0;i<BENCH.FRAMES;i++){const a=performance.now();gfxRender();own+=performance.now()-a;}
      sync();return (performance.now()-t)/BENCH.FRAMES;
    }finally{if(undo)undo();camera.position.copy(p);camera.quaternion.copy(q);camera.updateMatrixWorld();}
  }
  /* The same picture at the pace of the game, for some seconds each: as fast as the screen allows, 40 a second with a rest in
     between, and 40 a second while the processor stays busy in the rest. If the second gets slower and slower and the third
     does not, the device saves power between the pictures; if all three stay fast, it is something else. */
  async function paced(gap,busy){const a=[],js=[],t0=performance.now();let next=0;
    while(performance.now()-t0<BENCH.PACE){const now=await new Promise(requestAnimationFrame);if(document.hidden)return null;
      if(now<next){if(busy)while(performance.now()<next-6);continue;}next=now+gap;
      const p=camera.position.clone(),q=camera.quaternion.clone();view();const t=performance.now();gfxRender();js.push(performance.now()-t);sync();a.push(performance.now()-t);camera.position.copy(p);camera.quaternion.copy(q);camera.updateMatrixWorld();}
    const n=Math.max(1,Math.round(a.length/5)),m=l=>+(l.reduce((s,x)=>s+x,0)/l.length).toFixed(2);
    return [m(a.slice(0,n)),m(a.slice(-n)),m(js.slice(0,n)),m(js.slice(-n)),+(a.length*1000/(performance.now()-t0)).toFixed(1)];}
  const mid=a=>{const s=a.slice().sort((x,y)=>x-y),n=s.length;return n%2?s[(n-1)/2]:(s[n/2-1]+s[n/2])/2;},wait=ms=>new Promise(r=>setTimeout(r,ms));
  // progress(0…1); gives the result, or null when it was interrupted
  BENCH.run=async progress=>{
    if(BENCH.on||glLost)return null;BENCH.on=true;const hold=window.kkWait;window.kkWait=true;   // the game itself does not draw meanwhile
    const list=LIST(),rel=list.map(()=>[]),base=[],js=[];let done=0,stop=false;const all=BENCH.ROUNDS*list.length,had=!!SHARP.rt;
    let pace=null;const p0=camera.position.clone(),q0=camera.quaternion.clone();BENCH.water=!!turn();camera.position.copy(p0);camera.quaternion.copy(q0);camera.updateMatrixWorld();
    try{
      if(SHARP.warm&&gfxFine()&&!had){const d=GFX.opt.dyn;GFX.opt.dyn=true;try{SHARP.warm();}finally{GFX.opt.dyn=d;}}
      shot();
      for(let r=0;r<BENCH.ROUNDS&&!stop;r++)for(let i=0;i<list.length;i++){
        const k=r%2?list.length-1-i:i,a=shot();js.push(own/BENCH.FRAMES);const v=shot(list[k][1]),b=shot();
        base.push(a,b);rel[k].push(v/((a+b)/2));if(progress)progress(++done/all*0.7);
        await wait(20);if(document.hidden||state==='play'){stop=true;break;}
      }
      if(!stop){pace=[];for(const [n,g,b] of [['so schnell es geht',0,false],['40 je Sekunde',24,false],['40 je Sekunde ohne Ruhe dazwischen',24,true]]){const v=await paced(g,b);if(!v){stop=true;break;}pace.push([n,...v]);if(progress)progress(0.7+0.1*pace.length);}}
    }finally{if(!had&&!GFX.opt.dyn&&SHARP.free)SHARP.free();if(typeof resize==='function')resize();if(SHADOW.reset)SHADOW.reset();window.kkWait=hold;BENCH.on=false;}
    if(stop)return null;
    const n=Math.max(1,Math.round(base.length/6));
    BENCH.last={at:Date.now(),v:appVersion(),map:MAP,xmas:!!XMAS,w:canvas.width,h:canvas.height,look:PERF.look(),ms:mid(base),from:mid(base.slice(0,n)),to:mid(base.slice(-n)),js:mid(js),pace,water:BENCH.water,rows:list.map((l,i)=>[l[0],+mid(rel[i]).toFixed(3)])};
    try{localStorage.setItem('kk-bench',JSON.stringify(BENCH.last));}catch(e){}
    return BENCH.last;
  };
  BENCH.text=()=>{const b=BENCH.last;if(!b)return '';
    return ['','Leistungstest: '+b.map+(b.xmas?' (Weihnachten)':'')+(b.at?' · '+PERF.when(b.at):'')+' · '+b.w+' × '+b.h+' · Version '+b.v,'Einstellungen: '+b.look,
      'Ganzes Bild: '+num(b.ms,1)+' ms (am Anfang '+num(b.from,1)+', am Ende '+num(b.to,1)+') · Rechnen '+num(b.js,1)+' ms',
      ...(b.pace||[]).map(([n,x,y,u,v,f])=>'Im Tempo des Spiels, '+n+': '+num(x,1)+' → '+num(y,1)+' ms je Bild, Rechnen '+num(u,1)+' → '+num(v,1)+' ms, '+num(f)+' FPS'),'Wasser im Bild: '+(b.water?'ja':'nein'),
      ...b.rows.map(([n,r])=>n+': '+num(r*100)+' % ('+num(r*b.ms,1)+' ms)')].join('\n');};
  const btn=$('#benchGo'),out=$('#benchInfo');
  const say=t=>{if(out)out.textContent=t||(BENCH.last?'Zuletzt: '+num(BENCH.last.ms,1)+' ms je Bild. Steht im Messbericht':'Misst eine knappe Minute lang, was am meisten bremst');};
  if(btn)btn.addEventListener('click',async()=>{if(BENCH.on)return;btn.disabled=true;say('Misst … bitte nichts antippen');let r=null;
    try{await wait(60);r=await BENCH.run(p=>say('Misst … '+Math.round(p*100)+' %'));}catch(e){console.warn(e);}
    btn.disabled=false;say(r?'Fertig. Jetzt „Bericht kopieren“ und Claude schicken':'Unterbrochen. Bitte noch einmal starten');});
  say();
})();
