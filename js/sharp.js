/* Kistenkrawall: ruhige Kanten mit weniger Bildpunkten (Danielas Rückmeldung vom 27. Dezember 2026: Kantenflimmern; lädt vor perf.js).
   Ein iPhone gibt nur für einige Sekunden volle Leistung, dann drosselt es seinen Grafikchip. Deshalb zeichnet das Spiel in ein
   kleineres Zwischenbild. Vergrößern und Nachschärfen allein ließ Kanten flimmern. Jetzt gibt es eine zeitliche Kantenglättung:
   - Jedes Bild wird um einen Bruchteil eines Bildpunkts versetzt gezeichnet und mit den vorherigen Bildern verrechnet. Aus
     mehreren kleinen Bildern entsteht so ein großes, ruhiges.
   - Dafür wird für jeden Bildpunkt aus seiner Entfernung berechnet, wo er im Bild davor lag. Blechlinge und Fahrzeuge
     bewegen sich selbst; ihre Bewegung wird mitgerechnet.
   - Was im alten Bild nicht mehr zum neuen passt, wird verworfen, damit nichts nachzieht. Schnell bewegte Dinge wie Schnee,
     Regen und Funken (SHARP.fast) kommen direkt aus dem neuen Bild.
   GFX.dyn (gfx.js) entscheidet, wie groß das Zwischenbild ist. Nur bei Auflösung „Automatisch“ (Einstellungen › Grafik); sonst, auf „Niedrig“ und ohne WebGL 2
   zeichnet das Spiel direkt auf den Bildschirm. Anzeigen und Knöpfe liegen als Webseite darüber. */
'use strict';
const SHARP={s:1,on:false,flat:false,how:'',rt:null,frames:0,free:null,warm:null,cut:true,fast(m,add){   // alpha of the picture = how much to trust the new one alone
  m.blending=THREE.CustomBlending;m.blendSrc=THREE.SrcAlphaFactor;m.blendDst=add?THREE.OneFactor:THREE.OneMinusSrcAlphaFactor;m.blendSrcAlpha=THREE.ZeroFactor;m.blendDstAlpha=THREE.OneMinusSrcAlphaFactor;return m;}};
(function(){
  if(!renderer.capabilities.isWebGL2)return;
  const gl=renderer.getContext(),size=new THREE.Vector2(),inval=[gl.COLOR_ATTACHMENT0,gl.DEPTH_STENCIL_ATTACHMENT],MV=8;
  let rt=null,depth=null,A=null,B=null,fullW=0,fullH=0,outW=0,outH=0,n=0;
  const U={t:{value:null},z:{value:null},h:{value:null},use:{value:new THREE.Vector2()},out1:{value:new THREE.Vector2()},j:{value:new THREE.Vector2()},cut:{value:1},tight:{value:3},
    inv:{value:new THREE.Matrix4()},old:{value:new THREE.Matrix4()},mn:{value:0},mp:{value:Array.from({length:MV},()=>new THREE.Vector4())},md:{value:Array.from({length:MV},()=>new THREE.Vector4())}};
  const VS='varying vec2 v;void main(){v=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.0,1.0);}',P={depthTest:false,depthWrite:false,toneMapped:false,fog:false,blending:THREE.NoBlending,vertexShader:VS};
  const mix1=new THREE.ShaderMaterial(Object.assign({uniforms:U,fragmentShader:`//KK_EXACT
    precision highp float;precision highp int;
    uniform sampler2D t,h;uniform highp sampler2D z;uniform vec2 use,out1,j;uniform float cut,tight;uniform mat4 inv,old;uniform int mn;uniform vec4 mp[${MV}],md[${MV}];varying vec2 v;
    vec3 before(vec2 uv){   // Catmull-Rom from five reads: the picture stays crisp although it is moved a little every time
      vec2 p=uv*out1,c=floor(p-0.5)+0.5,f=p-c,w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f),wm=w1+w2,m=(c+w2/wm)/out1,a=(c-1.0)/out1,b=(c+2.0)/out1;
      float wa=wm.x*w0.y,wb=w0.x*wm.y,we=wm.x*wm.y,wg=w3.x*wm.y,wh=wm.x*w3.y;
      return max((texture2D(h,vec2(m.x,a.y)).rgb*wa+texture2D(h,vec2(a.x,m.y)).rgb*wb+texture2D(h,m).rgb*we+texture2D(h,vec2(b.x,m.y)).rgb*wg+texture2D(h,vec2(m.x,b.y)).rgb*wh)/(wa+wb+we+wg+wh),0.0);}
    void main(){
      // the new picture around this place: a smooth value, and the range of colours that can be right here
      vec2 p=v*use-j,k=floor(p);vec3 s=vec3(0.0),m1=vec3(0.0),m2=vec3(0.0),lo=vec3(9.0),hi=vec3(-9.0);float w=0.0,re=0.0,d=1.0,near1=0.0;ivec2 top=ivec2(use)-1;
      for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
        vec2 q=k+vec2(float(x),float(y)),o=q+0.5-p;ivec2 i=clamp(ivec2(q),ivec2(0),top);vec4 c=texelFetch(t,i,0);float g=exp(-tight*dot(o,o));
        s+=c.rgb*g;w+=g;near1=max(near1,g);re+=(1.0-c.a)*g;m1+=c.rgb;m2+=c.rgb*c.rgb;lo=min(lo,c.rgb);hi=max(hi,c.rgb);
        if(x*y!=0||x==y)d=min(d,texelFetch(z,i,0).r);   // the nearest surface decides, so outlines move with the thing in front
      }
      s/=w;re/=w;
      // where was this place in the last picture?
      vec4 W=inv*vec4(v*2.0-1.0,d*2.0-1.0,1.0);vec3 P=W.xyz/W.w;float me=0.0,leg=0.0;   // me: belongs to something that moves by itself; remembered in the alpha of the picture
      for(int i=0;i<${MV};i++){if(i>=mn)break;vec3 q=P-mp[i].xyz;if(q.y>0.07&&q.y<3.4&&dot(q.xz,q.xz)<mp[i].w){float c=cos(md[i].w),e=sin(md[i].w);P=mp[i].xyz-md[i].xyz+vec3(q.x*c+q.z*e,q.y,q.z*c-q.x*e);me=1.0;leg=max(0.55*(1.0-smoothstep(0.42,0.6,q.y)),min(0.5,abs(md[i].w)*3.5));break;}}
      vec4 O=old*vec4(P,1.0);vec2 uv=O.xy/O.w*0.5+0.5;
      if(cut>0.5||O.w<=0.0||uv.x<0.0||uv.y<0.0||uv.x>1.0||uv.y>1.0){gl_FragColor=vec4(s,me);return;}
      if(abs(texture2D(h,uv).a-me)>0.6){gl_FragColor=vec4(s,me);return;}   // it has just moved away from here or come here: the old picture is of no use
      vec3 e=before(uv);m1/=9.0;vec3 sd=sqrt(max(m2/9.0-m1*m1,0.0));
      float mv=length((uv-v)*out1),wide=mix(GAMMA0,GAMMA1,min(1.0,mv*0.1));
      vec3 mi=(lo+hi)*0.5,ex=max(sd*wide,vec3(0.004)),bx=max(min(ex,vec3(1.0)),0.0);
      vec3 r=(e-m1)/bx;float f=max(1.0,max(abs(r.x),max(abs(r.y),abs(r.z))));e=m1+(e-m1)/f;
      float a=mix(ALPHA0,ALPHA1,near1);a=max(max(a,leg),clamp(re*1.6,0.0,0.92));   // swinging legs, wheels and quick turns, too, come mostly from the new picture
     
      a=max(a,0.75*smoothstep(1.5,4.0,f));   // the old colour is far off: a light went on (muzzle flash, explosion), so take the new picture
      // bright specks count less, so a glint does not blink
      float ls=1.0/(1.0+dot(s,vec3(0.3,0.6,0.1))),le=1.0/(1.0+dot(e,vec3(0.3,0.6,0.1)));float x=a*ls,y=(1.0-a)*le;
      gl_FragColor=vec4((s*x+e*y)/(x+y),me);
    }`.replace('GAMMA0','2.2').replace('GAMMA1','1.25').replace('ALPHA0','0.04').replace('ALPHA1','0.12')},P));
  const V={h:{value:null},px:{value:new THREE.Vector2()},k:{value:1.0}};
  const show=new THREE.ShaderMaterial(Object.assign({uniforms:V,fragmentShader:`//KK_EXACT
    uniform sampler2D h;uniform vec2 px;uniform float k;varying vec2 v;
    void main(){vec3 c=texture2D(h,v).rgb,a=texture2D(h,v+vec2(px.x,0.0)).rgb,b=texture2D(h,v-vec2(px.x,0.0)).rgb,d=texture2D(h,v+vec2(0.0,px.y)).rgb,e=texture2D(h,v-vec2(0.0,px.y)).rgb;
      vec3 lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));vec3 r=(hi-lo)*0.2;gl_FragColor=vec4(clamp(c+(c-(a+b+d+e)*0.25)*k,lo-r,hi+r),1.0);}`},P));
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
  const quad=new THREE.Mesh(geo,mix1),post=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;quad.matrixAutoUpdate=false;post.autoUpdate=false;post.add(quad);
  SHARP.mats={mix:mix1,show};

  // half floats, if the device can draw into them: the slow blending needs finer steps than 256
  const kind=(gl.getExtension('EXT_color_buffer_float')||gl.getExtension('EXT_color_buffer_half_float'))?THREE.HalfFloatType:THREE.UnsignedByteType;
  const hist=()=>{const r=new THREE.WebGLRenderTarget(outW,outH,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat,type:kind,depthBuffer:false});r.texture.generateMipmaps=false;r.texture.name='kkSharpOld';return r;};
  SHARP.free=()=>{if(rt){rt.width=fullW;rt.height=fullH;rt.depthBuffer=rt.stencilBuffer=true;rt.dispose();if(!depth.isDepthTexture){gl.deleteTexture(renderer.properties.get(depth).__webglTexture);renderer.properties.remove(depth);}A.dispose();B.dispose();}SHARP.rt=rt=A=B=depth=null;};
  // one buffer, large enough for every step: changing the size only moves the edge of the part in use, nothing is allocated while playing
  function buffer(){
    renderer.getDrawingBufferSize(size);const top=GFX.dyn.hi(),w=Math.min(size.x,Math.ceil(size.x*top/2)*2),h=Math.min(size.y,Math.ceil(size.y*top/2)*2);
    if(rt&&(fullW!==w||fullH!==h||outW!==size.x||outH!==size.y))SHARP.free();
    if(rt)return;
    fullW=w;fullH=h;outW=size.x;outH=size.y;SHARP.cut=true;
    if(SHARP.flat){   // the device does not hand out the distance of a smoothed picture (see check): then without, the frames together smooth the edges, too
      depth=new THREE.DepthTexture(w,h,THREE.UnsignedInt248Type);depth.format=THREE.DepthStencilFormat;
      rt=new THREE.WebGLRenderTarget(w,h,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,format:THREE.RGBAFormat,stencilBuffer:true,depthTexture:depth});rt.texture.generateMipmaps=false;rt.scissorTest=true;
      renderer.setRenderTarget(rt);renderer.setRenderTarget(null);A=hist();B=hist();SHARP.rt=rt;return;
    }
    rt=new THREE.WebGLMultisampleRenderTarget(w,h,{minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,format:THREE.RGBAFormat,stencilBuffer:true});rt.texture.name='kkSharp';rt.texture.generateMipmaps=false;rt.scissorTest=true;
    renderer.setRenderTarget(rt);renderer.setRenderTarget(null);
    // the distance of every pixel, readable afterwards (three.js r128 offers that only without edge smoothing)
    const q=renderer.properties.get(rt),x=gl.createTexture();renderer.state.bindTexture(gl.TEXTURE_2D,x);
    gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH24_STENCIL8,w,h);for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    renderer.state.bindTexture(gl.TEXTURE_2D,null);
    renderer.state.bindFramebuffer(gl.FRAMEBUFFER,q.__webglFramebuffer);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_STENCIL_ATTACHMENT,gl.TEXTURE_2D,x,0);renderer.state.bindFramebuffer(gl.FRAMEBUFFER,null);
    if(q.__webglDepthbuffer){gl.deleteRenderbuffer(q.__webglDepthbuffer);q.__webglDepthbuffer=undefined;}
    depth=new THREE.Texture();renderer.properties.get(depth).__webglTexture=x;renderer.properties.get(depth).__webglInit=true;
    rt.stencilBuffer=false;   // from here on only colour and distance are copied
    A=hist();B=hist();SHARP.rt=rt;
  }
  canvas.addEventListener('webglcontextrestored',()=>{SHARP.rt=rt=A=B=depth=null;});
  // sparks, snow and stars are measured in pixels: on the smaller picture they have to be smaller, too
  THREE.Points.prototype.onBeforeRender=function(r,s,c,g,m){if(SHARP.on&&rt&&r.getRenderTarget()===rt&&m.size!==undefined){m.userData.kkSize=m.size;m.size*=SHARP.s;}};
  THREE.Points.prototype.onAfterRender=function(r,s,c,g,m){if(m.userData.kkSize!==undefined){m.size=m.userData.kkSize;delete m.userData.kkSize;}};

  // what moves by itself: position, radius, and how far it went and turned since the last picture
  const was=new WeakMap(),near=[];
  function moving(){
    near.length=0;
    for(const u of units){const g=u.bot&&u.bot.g;if(!g||!g.visible)continue;const p=g.position,o=was.get(g);
      if(o){const dx=p.x-o.x,dy=p.y-o.y,dz=p.z-o.z,r=g.rotation.y-o.r;if((dx||dy||dz||r)&&dx*dx+dz*dz<4)near.push({g,dx,dy,dz,r,R:isVeh(u)?2.3:0.95,d:p.distanceToSquared(camera.position)});o.x=p.x;o.y=p.y;o.z=p.z;o.r=g.rotation.y;}
      else was.set(g,{x:p.x,y:p.y,z:p.z,r:g.rotation.y});}
    near.sort((a,b)=>a.d-b.d);const c=U.mn.value=Math.min(MV,near.length);
    for(let i=0;i<c;i++){const q=near[i];U.mp.value[i].set(q.g.position.x,q.g.position.y,q.g.position.z,q.R*q.R);U.md.value[i].set(q.dx,q.dy,q.dz,-q.r);}
  }
  // snow, rain, ash, sparks and shots: always from the new picture (halos and stars stand still, they may be smoothed)
  {const still=new Set([typeof LAMPS!=='undefined'&&LAMPS.halo,typeof URB!=='undefined'&&URB.halo]),f=m=>SHARP.fast(m,m.blending===THREE.AdditiveBlending);
   scene.traverse(o=>{if(o.isPoints&&o.material.transparent&&o.material.sizeAttenuation&&!still.has(o))f(o.material);});
   if(typeof WX!=='undefined'&&WX.streakMesh)f(WX.streakMesh.material);for(const m of [SPARK_M,SPARK_MB,...M.bullet])f(m);}
  const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b);}return r;},HX=[],HY=[];for(let i=1;i<=16;i++){HX.push(halton(i,2)-0.5);HY.push(halton(i,3)-0.5);}
  const vp=new THREE.Matrix4(),last=new THREE.Vector3(1e9,0,0),pass=(m,target)=>{quad.material=m;renderer.setRenderTarget(target);renderer.render(post,cam);};

  const _r=window.gfxRender;
  function small(s){
    buffer();const w=Math.max(2,Math.min(fullW,Math.round(size.x*s))),h=Math.max(2,Math.min(fullH,Math.round(size.y*s)));
    rt.viewport.set(0,0,w,h);rt.scissor.set(0,0,w,h);rt.width=w;rt.height=h;   // three.js copies width × height after drawing: only the part in use
    const e=camera.projectionMatrix.elements,e8=e[8],e9=e[9],i=n++%16;U.j.value.set(-HX[i],-HY[i]);   // the picture is shifted by a part of a pixel
    e[8]-=2*HX[i]/w;e[9]-=2*HY[i]/h;camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    SHARP.on=true;renderer.setRenderTarget(rt);
    try{_r();if(!SHARP.flat)gl.invalidateFramebuffer(gl.FRAMEBUFFER,inval);}finally{SHARP.on=false;e[8]=e8;e[9]=e9;camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();renderer.setRenderTarget(null);}
    moving();if(camera.position.distanceToSquared(last)>9)SHARP.cut=true;last.copy(camera.position);   // a jump of the camera: start afresh
    vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);U.inv.value.copy(vp).invert();
    U.t.value=rt.texture;U.z.value=depth;U.h.value=A.texture;U.use.value.set(w,h);U.out1.value.set(outW,outH);U.tight.value=2.29/(s*s);U.cut.value=SHARP.cut?1:0;SHARP.cut=false;
    const ac=renderer.autoClear;renderer.autoClear=false;renderer.shadowMap.needsUpdate=false;
    try{pass(mix1,B);V.h.value=B.texture;V.px.value.set(1/outW,1/outH);pass(show,null);}finally{renderer.autoClear=ac;renderer.setRenderTarget(null);}
    const q=A;A=B;B=q;U.old.value.copy(vp);SHARP.frames++;
  }
  window.gfxRender=function(){
    if(!gfxOn('dyn')||glLost){SHARP.cut=true;SHARP.s=1;_r();return;}
    const want=Math.min(GFX.dyn.hi(),GFX.dyn.s),d=SHARP.cut?0:want-SHARP.s;
    SHARP.s=Math.abs(d)<0.004?want:SHARP.s+Math.sign(d)*Math.min(Math.abs(d),0.004);   // glides: a quarter of the way takes about a second
    small(SHARP.s);
  };
  // called behind the loading screen, so neither the buffers nor the filters have to be made while playing
  // (a tiny picture: everything is prepared, but hardly any pixels are painted)
  const tiny=()=>{renderer.getDrawingBufferSize(size);small(48/Math.max(size.x,size.y,48));SHARP.cut=true;};
  // does the distance arrive? Two triangles at different distances have to come out as two different numbers
  const probe=new THREE.ShaderMaterial(Object.assign({uniforms:{z:U.z},fragmentShader:`//KK_EXACT
    precision highp float;uniform highp sampler2D z;varying vec2 v;void main(){gl_FragColor=vec4(texelFetch(z,ivec2(0),0).r,texelFetch(z,ivec2(8,0),0).r,0.0,1.0);}`},P));
  const mark=new THREE.ShaderMaterial(Object.assign({},P,{depthTest:true,depthWrite:true,depthFunc:THREE.AlwaysDepth,vertexShader:'varying vec2 v;void main(){v=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader:'//KK_EXACT\nvarying vec2 v;void main(){gl_FragColor=vec4(1.0);gl_FragDepth=gl_FragCoord.x<4.0?0.25:0.75;}'}));
  function check(){
    buffer();rt.viewport.set(0,0,16,16);rt.scissor.set(0,0,16,16);rt.width=rt.height=16;const ac=renderer.autoClear;renderer.autoClear=false;
    const o=new THREE.WebGLRenderTarget(2,2,{depthBuffer:false}),p=new Uint8Array(4);let ok=false;
    try{pass(mark,rt);U.z.value=depth;pass(probe,o);renderer.readRenderTargetPixels(o,0,0,1,1,p);ok=Math.abs(p[0]-64)<4&&Math.abs(p[1]-191)<4;}catch(e){}
    renderer.autoClear=ac;renderer.setRenderTarget(null);o.dispose();return ok;
  }
  SHARP.warm=()=>{
    if(!gfxOn('dyn'))return;
    if(!SHARP.how){if(check())SHARP.how='4-fach';else{SHARP.free();SHARP.flat=true;SHARP.how=check()?'ohne 4-fach':'ohne Tiefe';}mark.dispose();probe.dispose();}
    tiny();SHARP.s=GFX.dyn.s;
  };
})();
