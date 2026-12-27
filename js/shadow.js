/* Kistenkrawall: Schatten ohne Nachziehen (Danielas Hinweis auf Mikroruckler; lädt direkt nach gfx.js).
   Bisher wurde die ganze Schattenkarte nur in jedem zweiten Bild gezeichnet: Figuren bewegten sich in jedem Bild, ihre
   Schatten nur in jedem zweiten, und die Bilder kosteten abwechselnd viel und wenig. Jetzt:
   - Was still steht (Bäume, Häuser, Felsen, liegende Kisten), liegt in einer eigenen, gemerkten Schattenkarte. Sie wird
     nur erneuert, wenn sich die Ansicht, die Sonne oder eine Kiste bewegt hat, und dann in kleinen Stücken über mehrere
     Bilder verteilt (im Hintergrund, getauscht wird erst, wenn sie fertig ist).
   - In jedem Bild wird diese Karte kopiert, und nur die beweglichen Dinge (Blechlinge, Fahrzeuge, fallende und getragene
     Kisten, Bomben, Riesenrad) kommen dazu. Ihr Schatten sitzt damit in jedem Bild genau unter ihnen.
   Ohne WebGL 2 bleibt es beim alten Weg (jedes zweite Bild). */
'use strict';
const SHADOW={on:false,cycles:0,full:0,steps:0,parts:5,hold:false,dirty:false,moving:0,reset:null};
(function(){
  const SM=renderer.shadowMap,orig=SM.render,gl=renderer.getContext();
  if(!renderer.capabilities.isWebGL2||!gl.blitFramebuffer)return;
  SHADOW.on=true;
  const view=()=>({pos:new THREE.Matrix4(),tgt:new THREE.Matrix4(),c:new THREE.Vector3(),off:new THREE.Vector3(),rt:null});
  let front=view(),back=view(),out=null,job=null,last=0,rest=0;
  const now=view(),group={visible:true,layers:new THREE.Layers(),children:[]},live=new Set(),cost=new WeakMap();
  const mk=n=>{const t=new THREE.WebGLRenderTarget(n,n,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,format:THREE.RGBAFormat});t.texture.name='kkShadow';return t;};
  SHADOW.reset=()=>{job=null;front.ok=false;};
  canvas.addEventListener('webglcontextrestored',SHADOW.reset);

  /* what moves: drawn afresh in every frame */
  function collect(){
    live.clear();
    for(const u of units)if(u.bot&&u.bot.g)live.add(u.bot.g);
    for(const p of planes)live.add(p.g);
    for(const b of bombs)live.add(b.m);
    for(const s of shots)if(s.m)live.add(s.m);
    let n=0,mv=0;
    for(const c of crates){
      const m=c.m,p=m.position,d=m.userData,q=d.kkAt||(d.kkAt={x:1e9,y:0,z:0,r:0,cyc:0,still:false});
      const go=Math.abs(p.x-q.x)+Math.abs(p.y-q.y)+Math.abs(p.z-q.z)+Math.abs(m.rotation.y-q.r)>0.002||m.parent!==scene;
      if(go){if(q.still)SHADOW.dirty=true;q.x=p.x;q.y=p.y;q.z=p.z;q.r=m.rotation.y;q.cyc=SHADOW.cycles;q.still=false;}else q.still=true;
      // a crate that has just come to rest stays in the moving set until the stored map surely contains it
      if(go||SHADOW.cycles<q.cyc+2){live.add(m);mv++;if(!go)SHADOW.dirty=true;}else n++;
    }
    if(n<rest)SHADOW.dirty=true;rest=n;SHADOW.moving=live.size;
  }
  const isLive=o=>live.has(o)||o.userData.kkMove===true;
  // a crate at rest belongs to both sets for a moment: that is harmless, a gap would blink
  const isStatic=o=>!o.userData.kkMove&&(!live.has(o)||!!(o.userData.kkAt&&o.userData.kkAt.still));
  function weight(o){
    let w=cost.get(o);if(w!==undefined)return w;w=0;
    o.traverse(q=>{if(!q.isMesh||!q.castShadow||!q.geometry||q.userData.kkTiles)return;const g=q.geometry,n=g.index?g.index.count:g.attributes.position?g.attributes.position.count:0;w+=n*(q.isInstancedMesh?q.count:1);});
    cost.set(o,w);return w;
  }

  /* one pass with three's own shadow renderer: which light position, into which map, which objects, how to begin */
  function pass(v,rt,list,begin,lights,cam){
    const s=sun.shadow,clear=renderer.clear;
    sun.matrixWorld.copy(v.pos);sun.target.matrixWorld.copy(v.tgt);
    s.map=rt;group.children=list;renderer.clear=begin;SM.needsUpdate=true;
    cam.layers.enable(SLIM.S);   // the lighter foliage that only throws shadows (slim.js)
    try{orig.call(SM,lights,group,cam);}finally{cam.layers.disable(SLIM.S);renderer.clear=clear;group.children=[];}
  }
  const nothing=()=>{};
  function copyFront(){   // the stored map with its depth, so moving things sort correctly against it
    const P=renderer.properties,a=P.get(front.rt).__webglFramebuffer,b=P.get(out).__webglFramebuffer,n=out.width;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,a);
    gl.blitFramebuffer(0,0,n,n,0,0,n,n,gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT,gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER,b);
  }
  const set=(v)=>{v.pos.copy(now.pos);v.tgt.copy(now.tgt);v.c.copy(now.c);v.off.copy(now.off);};
  function plan(parts){   // the still objects in groups of about equal effort
    const all=scene.children.filter(o=>o.visible&&isStatic(o)&&weight(o)>0),sum=all.reduce((a,o)=>a+weight(o),0),r=[];let cur=[],w=0;
    for(const o of all){const k=weight(o);if(cur.length&&w+k*0.5>sum/parts){r.push(cur);cur=[];w=0;}cur.push(o);w+=k;}
    if(cur.length||!r.length)r.push(cur);return r;
  }
  SM.render=function(lights,scn,cam){
    if(!SM.enabled||(!SM.autoUpdate&&!SM.needsUpdate)||!lights.length)return;
    if(scn!==scene||lights.length!==1||lights[0]!==sun)return orig.call(SM,lights,scn,cam);
    const n=sun.shadow.mapSize.x,t=performance.now();
    if(!out||out.width!==n){for(const r of [out,front.rt,back.rt])if(r)r.dispose();out=mk(n);front.rt=mk(n);back.rt=mk(n);front.ok=false;job=null;sun.shadow.camera.updateProjectionMatrix();}
    collect();
    now.pos.copy(sun.matrixWorld);now.tgt.copy(sun.target.matrixWorld);now.c.setFromMatrixPosition(now.tgt);now.off.setFromMatrixPosition(now.pos).sub(now.c);
    const shift=front.c.distanceTo(now.c),turn=front.off.distanceTo(now.off);
    if(!front.ok||shift>8||turn>6){   // start of a round, jump of the camera: everything at once
      job=null;set(front);pass(front,front.rt,scene.children.filter(isStatic),renderer.clear,lights,cam);
      front.ok=true;last=t;SHADOW.cycles++;SHADOW.full++;SHADOW.dirty=false;
    }else if(!SHADOW.hold){
      if(!job&&(shift>0.9||turn>1e-3||SHADOW.dirty||t-last>500)){SHADOW.dirty=false;set(back);job={list:plan(SHADOW.parts),i:0};}
      if(job){
        const l=job.list[job.i];pass(back,back.rt,l.filter(o=>o.parent===scene&&isStatic(o)),job.i?nothing:renderer.clear,lights,cam);SHADOW.steps++;
        if(++job.i>=job.list.length){const f=front;front=back;back=f;front.ok=true;job=null;last=t;SHADOW.cycles++;}
      }
    }
    pass(front,out,scene.children.filter(isLive),copyFront,lights,cam);
    sun.matrixWorld.copy(now.pos);sun.target.matrixWorld.copy(now.tgt);SM.needsUpdate=false;
  };
})();
