/* Kistenkrawall: weniger Bildpunkte, trotzdem scharf (Danielas Wunsch vom 26. Dezember 2026; lädt vor perf.js).
   Ein iPhone gibt nur für einige Sekunden volle Leistung, dann drosselt es seinen Grafikchip. Kommt das Spiel mit der
   eingestellten Bildrate nicht mehr mit, zeichnet es in ein etwas kleineres Zwischenbild. Ein Filter vergrößert es auf die
   volle Größe und schärft nach. Licht, Schatten, Spiegelungen und Sichtweite bleiben unverändert.
   - GFX.dyn (gfx.js) entscheidet, wie groß das Zwischenbild ist; hier gleitet die Größe in winzigen Schritten dorthin,
     damit man die Umstellung nicht sieht.
   - Solange nichts gespart werden muss, zeichnet das Spiel wie immer direkt auf den Bildschirm, ohne Filter.
   - Anzeigen und Knöpfe liegen als Webseite darüber und sind immer in voller Schärfe. */
'use strict';
const SHARP={s:1,on:false,MAX:0.95,rt:null,frames:0,free:null,warm:null};
(function(){
  if(!renderer.capabilities.isWebGL2)return;
  const gl=renderer.getContext(),size=new THREE.Vector2(),inval=[gl.COLOR_ATTACHMENT0,gl.DEPTH_STENCIL_ATTACHMENT];
  let rt=null,fullW=0,fullH=0;
  const U={t:{value:null},px:{value:new THREE.Vector2()},use:{value:new THREE.Vector2()},k:{value:0}};
  // Catmull-Rom from five reads (edges stay steep where plain stretching blurs them), then the contrast to the neighbours
  // is raised a little. The four nearest pixels set the limits, so no bright or dark seams appear along edges.
  const mat=new THREE.ShaderMaterial({uniforms:U,depthTest:false,depthWrite:false,toneMapped:false,fog:false,
    vertexShader:'varying vec2 v;void main(){v=position.xy*0.5+0.5;gl_Position=vec4(position.xy,0.0,1.0);}',
    fragmentShader:`uniform sampler2D t;uniform vec2 px,use;uniform float k;varying vec2 v;
      vec3 rd(vec2 p){return texture2D(t,clamp(p,vec2(0.5),use-0.5)*px).rgb;}
      void main(){
        vec2 p=v*use,c=floor(p-0.5)+0.5,f=p-c;
        vec2 w0=f*(-0.5+f*(1.0-0.5*f)),w1=1.0+f*f*(-2.5+1.5*f),w2=f*(0.5+f*(2.0-1.5*f)),w3=f*f*(-0.5+0.5*f),wm=w1+w2,m=c+w2/wm;
        vec3 a=rd(vec2(m.x,c.y-1.0)),b=rd(vec2(c.x-1.0,m.y)),e=rd(m),g=rd(vec2(c.x+2.0,m.y)),h=rd(vec2(m.x,c.y+2.0));
        float wa=wm.x*w0.y,wb=w0.x*wm.y,we=wm.x*wm.y,wg=w3.x*wm.y,wh=wm.x*w3.y;
        vec3 o=(a*wa+b*wb+e*we+g*wg+h*wh)/(wa+wb+we+wg+wh);
        vec3 q=rd(c),r=rd(c+vec2(1.0,0.0)),s=rd(c+vec2(0.0,1.0)),u=rd(c+1.0),lo=min(min(q,r),min(s,u)),hi=max(max(q,r),max(s,u)),d=(hi-lo)*0.12;
        o+=(o-(a+b+g+h)*0.25)*k;
        gl_FragColor=vec4(clamp(o,lo-d,hi+d),1.0);
      }`});
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));
  const quad=new THREE.Mesh(geo,mat),post=new THREE.Scene(),cam=new THREE.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;quad.matrixAutoUpdate=false;post.autoUpdate=false;post.add(quad);

  SHARP.free=()=>{if(rt){rt.width=fullW;rt.height=fullH;rt.depthBuffer=rt.stencilBuffer=true;rt.dispose();}SHARP.rt=rt=null;};
  // one buffer, large enough for every step: changing the size only moves the edge of the part in use, nothing is allocated while playing
  function buffer(){
    renderer.getDrawingBufferSize(size);const w=Math.ceil(size.x*SHARP.MAX/2)*2,h=Math.ceil(size.y*SHARP.MAX/2)*2;
    if(rt&&(fullW!==w||fullH!==h))SHARP.free();
    if(!rt){fullW=w;fullH=h;rt=new THREE.WebGLMultisampleRenderTarget(w,h,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBFormat,stencilBuffer:true});
      // same colour format as the screen: the graphics chip can reuse everything it has prepared. With stencil three.js gives 24 bits of depth, without only 16 and far surfaces would flicker.
      rt.texture.name='kkSharp';rt.texture.generateMipmaps=false;rt.scissorTest=true;renderer.setRenderTarget(rt);renderer.setRenderTarget(null);rt.depthBuffer=rt.stencilBuffer=false;SHARP.rt=rt;}   // false from here on: the depth is not copied along
    return rt;
  }
  canvas.addEventListener('webglcontextrestored',()=>{SHARP.rt=rt=null;});
  // sparks, snow and stars are measured in pixels: on the smaller picture they have to be smaller, too
  THREE.Points.prototype.onBeforeRender=function(r,s,c,g,m){if(SHARP.on&&rt&&r.getRenderTarget()===rt&&m.size!==undefined){m.userData.kkSize=m.size;m.size*=SHARP.s;}};
  THREE.Points.prototype.onAfterRender=function(r,s,c,g,m){if(m.userData.kkSize!==undefined){m.size=m.userData.kkSize;delete m.userData.kkSize;}};

  const _r=window.gfxRender;
  function small(s){
    buffer();const w=Math.max(2,Math.min(fullW,Math.round(size.x*s))),h=Math.max(2,Math.min(fullH,Math.round(size.y*s)));
    rt.viewport.set(0,0,w,h);rt.scissor.set(0,0,w,h);rt.width=w;rt.height=h;   // three.js copies width × height after drawing: only the part in use
    SHARP.on=true;renderer.setRenderTarget(rt);
    try{_r();gl.invalidateFramebuffer(gl.FRAMEBUFFER,inval);}finally{SHARP.on=false;renderer.setRenderTarget(null);}
    U.t.value=rt.texture;U.px.value.set(1/fullW,1/fullH);U.use.value.set(w,h);U.k.value=Math.min(0.55,(1-s)*1.5);
    const ac=renderer.autoClear;renderer.autoClear=false;renderer.shadowMap.needsUpdate=false;
    try{renderer.render(post,cam);}finally{renderer.autoClear=ac;}
    SHARP.frames++;
  }
  window.gfxRender=function(){
    const want=gfxOn('dyn')?GFX.dyn.s:1,d=want-SHARP.s;
    SHARP.s=Math.abs(d)<0.004?want:SHARP.s+Math.sign(d)*Math.min(Math.abs(d),0.004);   // glides: a quarter of the way takes about a second
    if(SHARP.s>SHARP.MAX||glLost){_r();return;}
    small(SHARP.s);
  };
  // called behind the loading screen, so neither the buffer nor the filter has to be made while playing
  // (a tiny picture: everything is prepared, but hardly any pixels are painted)
  SHARP.warm=()=>{if(gfxOn('dyn')){renderer.getDrawingBufferSize(size);small(48/Math.max(size.x,size.y,48));}};
})();
