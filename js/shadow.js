/* Kistenkrawall: Schatten ohne Nachziehen (Danielas Hinweis auf Mikroruckler; lädt direkt nach gfx.js).
   Bisher wurde die ganze Schattenkarte nur in jedem zweiten Bild gezeichnet: Figuren bewegten sich in jedem Bild, ihre
   Schatten nur in jedem zweiten, und die Bilder kosteten abwechselnd viel und wenig. Jetzt:
   - Was still steht (Bäume, Häuser, Felsen, liegende Kisten), liegt in einer eigenen, gemerkten Schattenkarte. Sie wird
     nur erneuert, wenn sich die Ansicht, die Sonne oder eine Kiste bewegt hat, und dann in kleinen Stücken über mehrere
     Bilder verteilt (im Hintergrund, getauscht wird erst, wenn sie fertig ist).
   - In jedem Bild wird diese Karte übernommen, und nur die beweglichen Dinge (Blechlinge, Fahrzeuge, fallende und getragene
     Kisten, Bomben, Riesenrad) kommen dazu. Ihr Schatten sitzt damit in jedem Bild genau unter ihnen.
   - Alle Karten bestehen nur aus Tiefe mit 16 Bit (2 mm je Stufe). Vorher hatten sie zusätzlich Farbe, und die ganze Karte
     wurde in jedem Bild erst kopiert und dann noch einmal geladen: rund 100 MB je Bild, sechsmal so viel wie das Bild
     selbst. Jetzt übernimmt eine einzige Fläche die gemerkte Karte im selben Durchgang wie die beweglichen Schatten.
   - Weiche Schatten lesen die Karte je Bildpunkt 4-mal statt 16-mal, weiter weg und auf Laub 1-mal statt 4-mal: Der Chip
     vergleicht vier Nachbarn auf einmal und mischt sie gleich (sampler2DShadow). Heraus kommt derselbe Schatten.
   Ohne WebGL 2 bleibt es beim alten Weg (jedes zweite Bild). */
'use strict';
const SHADOW={on:false,chip:false,cycles:0,full:0,steps:0,bare:false,parts:5,hold:false,dirty:false,moving:0,reset:null};
(function(){
  let SM=renderer.shadowMap,orig=SM.render;const gl=renderer.getContext();
  if(!renderer.capabilities.isWebGL2||!gl.blitFramebuffer)return;
  SHADOW.on=true;
  const view=()=>({pos:new THREE.Matrix4(),tgt:new THREE.Matrix4(),c:new THREE.Vector3(),off:new THREE.Vector3(),rt:null});
  let front=view(),back=view(),out=null,shown=null,job=null,last=0,rest=0;
  const now=view(),group={visible:true,layers:new THREE.Layers(),children:[]},live=new Set(),cost=new WeakMap();
  // the shaders read the depth itself instead of a depth packed into a colour. Samplers are lowp unless told otherwise.
  {const C=THREE.ShaderChunk,k='step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) )',s=C.shadowmap_pars_fragment;
   if(!s.includes(k)){SHADOW.on=false;return;}
   C.shadowmap_pars_fragment='precision highp sampler2D;\n'+s.replace(k,'step( compare, texture2D( depths, uv ).r )')+'\nprecision lowp sampler2D;\n';}
  /* Can the chip compare and mix four neighbours by itself? Asked once with a tiny map: the left half is in front of the
     asked depth, the right half behind it, so exactly between them the answer has to be one half. */
  const ask=()=>{const G=gl,s=(k,c)=>{const q=G.createShader(k);G.shaderSource(q,'#version 300 es\nprecision highp float;precision highp sampler2DShadow;\n'+c);G.compileShader(q);return q;};
    const p=G.createProgram(),d=G.createTexture(),c=G.createTexture(),f=G.createFramebuffer(),px=new Uint8Array(4);let ok=false;
    try{
      G.attachShader(p,s(G.VERTEX_SHADER,'void main(){gl_Position=vec4(0.0,0.0,0.0,1.0);gl_PointSize=1.0;}'));G.attachShader(p,s(G.FRAGMENT_SHADER,'uniform sampler2DShadow t;out vec4 o;void main(){o=vec4(texture(t,vec3(0.5,0.5,0.5)),texture(t,vec3(0.25,0.5,0.5)),texture(t,vec3(0.75,0.5,0.5)),1.0);}'));G.linkProgram(p);
      if(!G.getProgramParameter(p,G.LINK_STATUS))return false;
      G.activeTexture(G.TEXTURE0);G.bindTexture(G.TEXTURE_2D,c);G.texImage2D(G.TEXTURE_2D,0,G.RGBA,1,1,0,G.RGBA,G.UNSIGNED_BYTE,null);
      G.bindFramebuffer(G.FRAMEBUFFER,f);G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,c,0);
      G.bindTexture(G.TEXTURE_2D,d);G.pixelStorei(G.UNPACK_ALIGNMENT,4);G.pixelStorei(G.UNPACK_FLIP_Y_WEBGL,false);G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT16,2,2,0,G.DEPTH_COMPONENT,G.UNSIGNED_SHORT,new Uint16Array([0,65535,0,65535]));chipRead();
      G.viewport(0,0,1,1);G.disable(G.BLEND);G.disable(G.DEPTH_TEST);G.disable(G.SCISSOR_TEST);G.disable(G.CULL_FACE);G.disable(G.STENCIL_TEST);G.colorMask(true,true,true,true);G.bindVertexArray(null);G.useProgram(p);G.uniform1i(G.getUniformLocation(p,'t'),0);G.drawArrays(G.POINTS,0,1);
      G.readPixels(0,0,1,1,G.RGBA,G.UNSIGNED_BYTE,px);ok=Math.abs(px[0]-128)<8&&px[1]<4&&px[2]>251&&!G.getError();
    }finally{G.deleteProgram(p);G.deleteTexture(d);G.deleteTexture(c);G.deleteFramebuffer(f);renderer.resetState();}
    return ok;};
  function chipRead(){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL);}
  /* The soft edge of three.js is a square of 3 x 3 steps, each mixed with its neighbours. Along one line that weighs four steps
     with (1-f), 1, 1, f, and two mixed readings at the right places give exactly the same, in both directions four. */
  {const C=THREE.ShaderChunk,s=C.shadowmap_pars_fragment,u='uniform sampler2D directionalShadowMap[',e='\nvec2 cubeToUV( vec3 v',i=s.indexOf('vec2 cubeToUV( vec3 v');
   if(renderer.kkSoft4&&s.includes(u)&&i>0){try{SHADOW.chip=ask();}catch(x){console.warn(x);}}
   if(SHADOW.chip)C.shadowmap_pars_fragment='precision highp sampler2DShadow;\n'+s.slice(0,i).replace(u,'uniform sampler2DShadow directionalShadowMap[')+`float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
   vec3 q=shadowCoord.xyz/shadowCoord.w;q.z+=shadowBias;vec2 e=abs(q.xy-0.5)*2.0;float out1=smoothstep(0.84,0.99,max(e.x,e.y));if(out1>=1.0||q.z>1.0)return 1.0;
   float r=1.0;
   #ifndef KK_SOFT4
   float w=1.0/gl_FragCoord.w,far=clamp((w-18.0)*0.25,0.0,1.0);
   if(far<1.0){vec2 t=1.0/shadowMapSize;
     #ifdef SHADOWMAP_TYPE_PCF_SOFT
     vec2 f=fract(q.xy*shadowMapSize+0.5),c=q.xy-f*t,a=2.0-f,b=1.0+f,u=c+(1.0/a-1.0)*t,v=c+(f/b+1.0)*t;
     r=(texture(shadowMap,vec3(u,q.z))*a.x*a.y+texture(shadowMap,vec3(v.x,u.y,q.z))*b.x*a.y+texture(shadowMap,vec3(u.x,v.y,q.z))*a.x*b.y+texture(shadowMap,vec3(v,q.z))*b.x*b.y)/9.0;
     #else
     vec2 h=0.5*t;r=(texture(shadowMap,vec3(q.xy-h,q.z))+texture(shadowMap,vec3(q.xy+h,q.z))+texture(shadowMap,vec3(q.x-h.x,q.y+h.y,q.z))+texture(shadowMap,vec3(q.x+h.x,q.y-h.y,q.z)))*0.25;
     #endif
   }
   if(far>0.0)r=mix(r,texture(shadowMap,q),far);
   #else
   r=texture(shadowMap,q);
   #endif
   return mix(r,1.0,out1);}
  `+s.slice(i);}
  // a map of depth only. three always adds a colour picture; it is taken off again, so the chip never has to load or store it
  function mk(n){
    const t=new THREE.WebGLRenderTarget(n,n,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,depthTexture:new THREE.DepthTexture(n,n,THREE.UnsignedShortType),stencilBuffer:false});
    t.texture.name='kkShadow';const keep=renderer.getRenderTarget(),c=t.texture;renderer.setRenderTarget(t);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,null,0);gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    SHADOW.bare=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;
    if(SHADOW.bare){   // one point instead of 16 MB; three keeps its handle and deletes it with the map
      renderer.state.bindTexture(gl.TEXTURE_2D,renderer.properties.get(c).__webglTexture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    }else{gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,renderer.properties.get(c).__webglTexture,0);gl.drawBuffers([gl.COLOR_ATTACHMENT0]);gl.readBuffer(gl.COLOR_ATTACHMENT0);}
    renderer.setRenderTarget(keep);return t;
  }
  const free=()=>{for(const r of [out,front.rt,back.rt])if(r)r.dispose();};   // with their depth textures
  SHADOW.reset=()=>{job=null;front.ok=false;};
  // after a reset of the chip everything on it is gone, and three has just built itself a new shadow part (its listener runs first)
  canvas.addEventListener('webglcontextrestored',()=>{out=null;sun.shadow.map=null;SHADOW.reset();SM=renderer.shadowMap;orig=SM.render;SM.render=render;});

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
    s.map=rt;group.children=list;renderer.clear=()=>{renderer.clear=clear;begin();};SM.needsUpdate=true;
    cam.layers.enable(SLIM.S);   // the lighter foliage that only throws shadows (slim.js)
    try{orig.call(SM,lights,group,cam);}finally{cam.layers.disable(SLIM.S);renderer.clear=clear;group.children=[];}
  }
  const nothing=()=>{},wipe=()=>renderer.clear(false,true,false);
  /* the stored map moves into the visible one: one triangle over everything that writes the stored depth, in the same pass in
     which the moving things follow. The clearing in front tells the chip that it need not load the old contents. */
  const fill=new THREE.Mesh(new THREE.BufferGeometry(),new THREE.MeshBasicMaterial({shadowSide:THREE.DoubleSide}));
  fill.geometry.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));fill.castShadow=true;fill.frustumCulled=false;
  fill.customDepthMaterial=new THREE.ShaderMaterial({name:'kkShadowFill',uniforms:{t:{value:null}},depthFunc:THREE.AlwaysDepth,extensions:{fragDepth:true},
    vertexShader:'varying vec2 u;void main(){u=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader:'uniform highp sampler2D t;varying vec2 u;void main(){gl_FragColor=vec4(1.0);gl_FragDepthEXT=texture2D(t,u).r;}'});
  const set=(v)=>{v.pos.copy(now.pos);v.tgt.copy(now.tgt);v.c.copy(now.c);v.off.copy(now.off);};
  function plan(parts){   // the still objects in groups of about equal effort
    const all=scene.children.filter(o=>o.visible&&isStatic(o)&&weight(o)>0),sum=all.reduce((a,o)=>a+weight(o),0),r=[];let cur=[],w=0;
    for(const o of all){const k=weight(o);if(cur.length&&w+k*0.5>sum/parts){r.push(cur);cur=[];w=0;}cur.push(o);w+=k;}
    if(cur.length||!r.length)r.push(cur);return r;
  }
  function render(lights,scn,cam){
    if(!SM.enabled||(!SM.autoUpdate&&!SM.needsUpdate)||!lights.length)return;
    if(scn!==scene||lights.length!==1||lights[0]!==sun)return orig.call(SM,lights,scn,cam);
    const n=sun.shadow.mapSize.x,t=performance.now();
    if(!out||out.width!==n){if(out)free();out=mk(n);if(SHADOW.chip){renderer.state.bindTexture(gl.TEXTURE_2D,renderer.properties.get(out.depthTexture).__webglTexture);chipRead();}shown={texture:out.depthTexture,width:n,height:n,dispose(){}};front.rt=mk(n);back.rt=mk(n);front.ok=false;job=null;sun.shadow.camera.updateProjectionMatrix();}
    collect();
    now.pos.copy(sun.matrixWorld);now.tgt.copy(sun.target.matrixWorld);now.c.setFromMatrixPosition(now.tgt);now.off.setFromMatrixPosition(now.pos).sub(now.c);
    const shift=front.c.distanceTo(now.c),turn=front.off.distanceTo(now.off);
    if(!front.ok||shift>8||turn>6){   // start of a round, jump of the camera: everything at once
      job=null;set(front);pass(front,front.rt,scene.children.filter(isStatic),wipe,lights,cam);
      front.ok=true;last=t;SHADOW.cycles++;SHADOW.full++;SHADOW.dirty=false;
    }else if(!SHADOW.hold){
      if(!job&&(shift>0.9||turn>1e-3||SHADOW.dirty||t-last>500)){SHADOW.dirty=false;set(back);job={list:plan(SHADOW.parts),i:0};}
      if(job){
        const l=job.list[job.i];pass(back,back.rt,l.filter(o=>o.parent===scene&&isStatic(o)),job.i?nothing:wipe,lights,cam);SHADOW.steps++;
        if(++job.i>=job.list.length){const f=front;front=back;back=f;front.ok=true;job=null;last=t;SHADOW.cycles++;}
      }
    }
    fill.customDepthMaterial.uniforms.t.value=front.rt.depthTexture;pass(front,out,[fill,...scene.children.filter(isLive)],wipe,lights,cam);
    sun.shadow.map=shown;   // what the materials read
    sun.matrixWorld.copy(now.pos);sun.target.matrixWorld.copy(now.tgt);SM.needsUpdate=false;
  }
  SM.render=render;
})();
