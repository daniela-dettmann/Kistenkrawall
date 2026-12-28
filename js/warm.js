/* Kistenkrawall: alles vorbereiten, solange der Ladebildschirm steht (Danielas Hinweis auf Mikroruckler; lädt zuletzt).
   Grafikprogramme, Texturen und Formen entstehen im Browser erst, wenn etwas zum ersten Mal zu sehen ist. Das gab kurze
   Hänger bei der ersten Explosion, beim ersten Turm, am Abend und in der Nacht. Nach jeder Explosion wurden ihre
   Programme sogar wieder weggeworfen. Hier wird einmal alles gezeichnet, auch das noch Unsichtbare; je ein Exemplar der
   Effekte bleibt gemerkt, damit ihre Programme erhalten bleiben. Danach verschwindet der Ladebildschirm. */
'use strict';
const WARM={done:false,ms:0,keep:[]};
(function(){
  function samples(){   // things that only appear later: vehicles, plane, golden crate, explosion
    const tmp=[],names=new Set(usedNames),n0=units.length,p0=parts.length,c0=crates.length,s0=shots.length;
    try{for(const kind of ['tank','buggy','moerser','turm'])for(const team of [0,1])spawnUnit(team,team*4-2,0,'fahrzeug',kind);}catch(e){console.warn(e);}
    try{for(const team of [0,1]){const p=makePlane(team);scene.add(p.g);tmp.push(p.g);}}catch(e){console.warn(e);}
    try{for(const sort of ['blau','gelb'])for(const gold of [false,true])spawnCrate(0,0,true,gold,sort);}catch(e){console.warn(e);}   // with parachute and landing ring
    try{for(const w in WEAPONS){const u=spawnUnit(0,0,0,'kaempfer');if(!isVeh(u))u.weapon=w;u.ammo=9;u.cd=0;const keep=[peaceT,waveT];peaceT=0;waveT=1;try{fire(u,0,1,{x:0,z:-14});}finally{[peaceT,waveT]=keep;}}}catch(e){console.warn(e);}
    try{if(typeof MOONFX!=='undefined'&&MOONFX.sample){tmp.push(MOONFX.sample());}}catch(e){console.warn(e);}
    try{if(WX.sample)tmp.push(WX.sample());}catch(e){console.warn(e);}
    try{for(const g of MODEL.cache.values())if(g.userData.kkHull)MODEL.low(g);}catch(e){console.warn(e);}   // the simple shapes for the distance and the way there
    try{boom(0,0,3);sparks(0,2,0,2);sparks(0,2,0,2,1);}catch(e){console.warn(e);}
    return ()=>{
      for(const u of units.splice(n0)){scene.remove(u.bot.g);scene.remove(u.bot.blob);u.tag.el.remove();}
      for(const c of crates.slice(c0))removeCrate(c);
      for(const q of shots.splice(s0))scene.remove(q.m);
      for(const o of tmp)scene.remove(o);
      for(const p of parts.splice(p0)){scene.remove(p.m);if(!p.solid)WARM.keep.push(p.m.material);}   // kept on purpose, never disposed
      usedNames.clear();for(const n of names)usedNames.add(n);
      flashT=0;flashLight.intensity=0;
    };
  }
  WARM.run=function(){
    SLIM.build();TILES.build();const undo=samples(),hid=[],cul=[];
    const lit=o=>{let l=false;o.traverse(q=>{if(q.isLight)l=true;});return l;};
    try{
      (function walk(o){
        if(o.isLight)return;
        if(!o.visible){if(lit(o))return;o.visible=true;hid.push(o);}   // never touch the number of lights: that would rebuild everything
        if(o.frustumCulled){o.frustumCulled=false;cul.push(o);}
        for(const c of o.children)walk(c);
      })(scene);
      if(LOOK.envAll)LOOK.envAll();   // the surroundings for the reflections; some maps add to them after look.js (the Earth)
      if(typeof SNOW!=='undefined'&&SNOW.warm)SNOW.warm();
      // Three builds a shadow program for the lights it knows at that moment, and in the very first picture it knows none yet.
      // Figures that came later then needed the program a second time, in the first picture of the round. So: one empty pass first.
      {const f=renderer.renderBufferDirect;renderer.renderBufferDirect=()=>{};try{gfxRender();}finally{renderer.renderBufferDirect=f;}}
      if(SHADOW.reset)SHADOW.reset();
      // a tiny picture: everything is prepared, but hardly any pixels are painted
      updateCamera(0);
      if(SHARP.warm&&gfxOn('dyn'))SHARP.warm();
      else{const vp=renderer.getViewport(new THREE.Vector4());renderer.setViewport(0,0,48,48);try{gfxRender();}finally{renderer.setViewport(vp);}}
    }finally{
      for(const o of hid)o.visible=false;for(const o of cul)o.frustumCulled=true;
      undo();if(SHADOW.reset)SHADOW.reset();
    }
  };
  function ready(){
    if(WARM.done)return;
    try{WARM.run();}catch(e){console.warn(e);}
    window.kkWait=false;try{gfxRender();}catch(e){console.warn(e);}   // the first real picture is ready before the screen lifts
    WARM.done=true;WARM.ms=performance.now();WARM.programs=new Set(renderer.info.programs.map(p=>p.id));GFX.probe();
    // The bare refreshes of the screen are counted now (about 0.2 s), not in the first moment of a round. Waiting goes by refreshes,
    // not by the clock: they come late while the graphics chip is still busy with the preparation. In the background there are none.
    let n=0;const t0=performance.now();(function count(){if(++n<45)requestAnimationFrame(count);})();
    (function wait(){if(GFX.hz||n>=45||(document.hidden&&performance.now()-t0>1000))lift();else setTimeout(wait,15);})();
  }
  function lift(){
    window.kkReady=true;
    let go=false;try{go=sessionStorage.getItem('kk-go')==='1';sessionStorage.removeItem('kk-go');}catch(e){}
    const on=()=>{kkLoading(null);if(go&&state==='menu')startGame();};
    // Only where the next thing is the main menu or a new round: a resumed round or the multiplayer screen waits for a tap anyway.
    const ask=soundOn&&state==='menu'&&(go||!document.querySelector('#panelStart').hidden);
    if(!ask){on();return;}
    soundAllowed().then(ok=>{if(ok)on();else gate(on);});
  }
  /* The iPhone allows sound only after a real tap, and forgets it with every page load (also when the map changes). So the
     loading screen ends with „Tippe zum Starten“: that tap switches on the music and the sound file for the background. */
  function soundAllowed(){   // some browsers allow it straight away; then nobody has to tap
    return new Promise(done=>{
      let c=null;const end=ok=>{if(!c)return;const k=c;c=null;try{k.close().catch(()=>{});}catch(e){}done(ok);};
      try{c=new (window.AudioContext||window.webkitAudioContext)();}catch(e){done(true);return;}
      if(c.state==='running'){end(true);return;}
      c.onstatechange=()=>{if(c&&c.state==='running')end(true);};setTimeout(()=>end(!!c&&c.state==='running'),150);
    });
  }
  function gate(on){
    window.kkWait=true;   // nothing to see behind the screen: do not draw until the tap
    const box=document.querySelector('#loading'),b=document.querySelector('#tapStart');
    document.querySelector('#loadText').hidden=true;b.hidden=false;document.documentElement.classList.add('tap');b.focus({preventScroll:true});
    const tap=()=>{window.kkWait=false;box.removeEventListener('click',tap);document.documentElement.classList.remove('tap');b.hidden=true;document.querySelector('#loadText').hidden=false;on();};
    box.addEventListener('click',tap);   // a click, not pointerdown: only a completed tap counts on the iPhone (Enter and Space click the button)
  }
  requestAnimationFrame(()=>setTimeout(ready,0));   // the loading screen is on the glass before the heavy work begins
})();
