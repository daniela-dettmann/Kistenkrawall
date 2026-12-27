/* Kistenkrawall: Three.js-Renderer, Licht, Himmel und prozedurale Texturen */
'use strict';
/* ---------- Renderer ---------- */
const canvas=$('#c');
const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
renderer.shadowMap.enabled=true;
// Exposure curve: colours below 0.62 stay exactly as they are, brighter ones roll off softly towards 0.95 instead of
// clipping to white. It runs inside every material, so the picture goes straight to the screen (and keeps the
// device's own edge smoothing) without a separate post-processing pass.
THREE.ShaderChunk.tonemapping_pars_fragment=THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',
  'vec3 CustomToneMapping( vec3 color ) { color *= toneMappingExposure; vec3 o = max( color - 0.62, 0.0 ); return min( color, 0.62 ) + 0.33 * ( 1.0 - exp( -o / 0.33 ) ); }');
// The picture is drawn smaller and put together from several frames (sharp.js): surfaces must keep the detail of the full
// size. Every texture reading with two arguments takes a slightly finer step; decided once per page load.
{const gl=renderer.getContext(),src=gl.shaderSource,K='#define texture2D texture\n';let on=renderer.capabilities.isWebGL2;try{if(localStorage.getItem('kk-g-dyn')==='0'||localStorage.getItem('kk-gfx')==='schnell')on=false;}catch(e){}
 const two=s=>{for(let i=s.indexOf('texture2D(');i>=0;i=s.indexOf('texture2D(',i+9)){let d=0,n=1;for(let j=i+9;j<s.length;j++){const c=s[j];if(c==='('||c==='[')d++;else if(c===')'||c===']'){if(!--d)break;}else if(c===','&&d===1)n++;}if(n!==2)return false;}return true;};
 if(on)gl.shaderSource=function(sh,s){if(s.includes(K)&&s.includes('pc_fragColor')&&!s.includes('KK_EXACT')){if(two(s))s=s.replace(K,'#define texture2D(a,b) texture(a,b,-0.6)\n');else renderer.kkCoarse=(renderer.kkCoarse||0)+1;}return src.call(this,sh,s);};}
renderer.toneMapping=THREE.CustomToneMapping;renderer.toneMappingExposure=1.0;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
// Soft shadows read the shadow map 16 times for every pixel. From 22 m on a step of the map is about as small as a pixel,
// there four reads look the same; between 18 and 22 m one turns into the other. Leaves and grass (KK_SOFT4) are so restless
// that four are enough everywhere. The shadow area ends about 30 m around the player: towards its edge every shadow fades
// out, so that nothing pops in while walking.
{const C=THREE.ShaderChunk,k='float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {',s=C.shadowmap_pars_fragment;
 if(s.includes(k)){C.shadowmap_pars_fragment=s.replace(k,`float kkShadowFew(sampler2D shadowMap,vec2 shadowMapSize,vec3 q){
   vec2 t=1.0/shadowMapSize,f=fract(q.xy*shadowMapSize+0.5),u=q.xy-f*t;
   return mix(mix(texture2DCompare(shadowMap,u,q.z),texture2DCompare(shadowMap,u+vec2(t.x,0.0),q.z),f.x),mix(texture2DCompare(shadowMap,u+vec2(0.0,t.y),q.z),texture2DCompare(shadowMap,u+t,q.z),f.x),f.y);}
  float kkShadowSoft( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {`)
  .replace('vec2 cubeToUV( vec3 v',`float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
   vec3 q=shadowCoord.xyz/shadowCoord.w;q.z+=shadowBias;vec2 e=abs(q.xy-0.5)*2.0;float out1=smoothstep(0.84,0.99,max(e.x,e.y));if(out1>=1.0||q.z>1.0)return 1.0;
   #ifdef KK_SOFT4
   float r=kkShadowFew(shadowMap,shadowMapSize,q);
   #else
   float w=1.0/gl_FragCoord.w,r=w<22.0?kkShadowSoft(shadowMap,shadowMapSize,shadowBias,shadowRadius,shadowCoord):1.0;
   if(w>18.0)r=mix(r,kkShadowFew(shadowMap,shadowMapSize,q),min(1.0,(w-18.0)*0.25));
   #endif
   return mix(r,1.0,out1);}
  vec2 cubeToUV( vec3 v`);
  renderer.kkSoft4=true;}}
// If the device resets the GPU (low memory, long time in background), three.js restores the
// context by itself; meanwhile the game pauses and shows a hint instead of a frozen picture.
let glLost=false;
canvas.addEventListener('webglcontextlost',e=>{
  e.preventDefault();glLost=true;
  if(typeof state!=='undefined'&&state==='play')pause(true);
  if(window.kkNotice)window.kkNotice('Die 3D-Grafik wird gerade wiederhergestellt …');
},false);
canvas.addEventListener('webglcontextrestored',()=>{glLost=false;if(window.kkNotice)window.kkNotice(null);},false);
const scene=new THREE.Scene();
const HORIZON=0xd3e0e8;
scene.background=new THREE.Color(HORIZON);
scene.fog=new THREE.Fog(HORIZON,62,170);
const camera=new THREE.PerspectiveCamera(55,1,0.1,400);
const hemi=new THREE.HemisphereLight(0xcfe0f2,0x6b6750,0.62);scene.add(hemi);
{const fill=new THREE.DirectionalLight(0x9fc4ff,0.26);fill.position.set(-30,18,-26);scene.add(fill);}
const SUN_OFF=new THREE.Vector3(30,34,22);
const sun=new THREE.DirectionalLight(0xffdcaa,1.05);
sun.position.copy(SUN_OFF);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-30,right:30,top:30,bottom:-30,near:1,far:140});
sun.shadow.bias=-0.0006;sun.shadow.normalBias=0.02;
scene.add(sun);scene.add(sun.target);
const flashLight=new THREE.PointLight(0xffa65a,0,14,2);scene.add(flashLight);

/* Sky dome: a real sky's colours (deep blue overhead, pale and hazy at the horizon, warm haze round the sun) and drifting
   clouds. The clouds are painted by the shader from one tileable noise texture, seen as a flat layer high above: large
   heaps with fine edges, bright towards the sun, grey underneath. The dome is also what water, metal and glass mirror. */
const cloudTex=(function(){
  const S=256,n=fbm(S,[64,32,16,8,4,2]),d=new Uint8Array(S*S*4);
  for(let i=0;i<S*S;i++){const v=Math.max(0,Math.min(255,Math.round((n[i]-0.5)*330+128)));d[i*4]=d[i*4+1]=d[i*4+2]=v;d[i*4+3]=255;}
  const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
})();
function makeSky(){
  return new THREE.Mesh(new THREE.SphereGeometry(300,32,24),new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,fog:false,
    uniforms:{top:{value:new THREE.Color(0x3a76bb)},hor:{value:new THREE.Color(HORIZON)},sunDir:{value:SUN_OFF.clone().normalize()},
      sunCol:{value:new THREE.Color(0xfff2dc)},clouds:{value:cloudTex},cover:{value:0.5},cloudLit:{value:1},time:{value:0}},
    vertexShader:'varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader:`uniform vec3 top;uniform vec3 hor;uniform vec3 sunDir;uniform vec3 sunCol;uniform sampler2D clouds;uniform float cover;uniform float cloudLit;uniform float time;varying vec3 vP;
      float dens(vec2 p){return texture2D(clouds,p).r*0.58+texture2D(clouds,p*2.63+0.31).r*0.28+texture2D(clouds,p*7.1+0.77).r*0.14;}
      void main(){
        vec3 d=normalize(vP);float h=clamp(d.y,0.0,1.0),s=max(dot(d,sunDir),0.0);
        vec3 c=mix(hor,mix(hor,top,0.72),smoothstep(0.0,0.24,h));c=mix(c,top,smoothstep(0.12,0.75,h));
        c+=sunCol*(pow(s,6.0)*0.10+pow(s,48.0)*0.16)*cloudLit;
        float disc=smoothstep(0.99935,0.9997,s)*1.1+pow(s,700.0)*0.55;
        if(cover>0.01&&d.y>0.015){
          vec2 p=d.xz/(d.y+0.16)*0.105+vec2(time*0.0011,time*0.0005);
          float n=dens(p),e=1.0-cover,a=smoothstep(e,e+0.17,n);
          float l=dens(p+sunDir.xz*0.016);
          float lit=clamp(0.62+(n-l)*2.6-(n-e)*0.95,0.0,1.0);
          vec3 shade=mix(mix(hor,top,0.35)*0.80,sunCol*1.02,lit);
          shade+=sunCol*pow(s,12.0)*(1.0-a)*0.35;
          shade=mix(shade*mix(0.55,1.0,cloudLit),hor,0.55*(1.0-smoothstep(0.03,0.30,d.y)));
          a*=smoothstep(0.015,0.12,d.y)*0.96;
          c=mix(c,shade,a);disc*=1.0-a;
        }
        c+=sunCol*disc*cloudLit;
        if(d.y<0.0)c=mix(hor,hor*vec3(0.62,0.70,0.72),clamp(-d.y*3.0,0.0,1.0));
        gl_FragColor=vec4(c,1.0);
      }`
  }));
}
const sky=makeSky();scene.add(sky);
const timeU={value:0};

/* ---------- Procedural textures (tileable noise painted into canvases) ---------- */
function noiseField(S,cell){
  const n=S/cell,g=new Float32Array(n*n);for(let i=0;i<g.length;i++)g[i]=Math.random();
  const f=new Float32Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const gx=x/cell,gy=y/cell,x0=Math.floor(gx),y0=Math.floor(gy),tx=gx-x0,ty=gy-y0,sx=tx*tx*(3-2*tx),sy=ty*ty*(3-2*ty);
    const x1=(x0+1)%n,y1=(y0+1)%n,a=g[y0*n+x0],b=g[y0*n+x1],c=g[y1*n+x0],d=g[y1*n+x1];
    f[y*S+x]=a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy;
  }
  return f;
}
function fbm(S,cells){const o=new Float32Array(S*S);let tw=0;cells.forEach((c,i)=>{const w=1/(i+1);tw+=w;const f=noiseField(S,c);for(let k=0;k<o.length;k++)o[k]+=f[k]*w;});for(let k=0;k<o.length;k++)o[k]/=tw;return o;}
function canvasTex(S,draw,rep){
  const c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d');draw(g,S);
  const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;if(rep)t.repeat.set(rep[0],rep[1]);
  t.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return t;
}
function paintPixels(g,S,fn){const id=g.createImageData(S,S),d=id.data;for(let y=0;y<S;y++)for(let x=0;x<S;x++){const k=(y*S+x)*4,c=fn(x,y);d[k]=c[0];d[k+1]=c[1];d[k+2]=c[2];d[k+3]=255;}g.putImageData(id,0,0);}
const c8=v=>Math.max(0,Math.min(255,v|0));
function panelTex(soft){
  return canvasTex(256,(g,S)=>{
    const n=fbm(S,[64,16,4]),amp=soft?26:48,base=soft?236:214;
    paintPixels(g,S,(x,y)=>{const v=c8(base+(n[y*S+x]-0.5)*amp-(y%128)/128*(soft?6:12));return [v,v,v];});
    g.fillStyle=soft?'rgba(40,40,40,.35)':'rgba(30,30,30,.6)';
    for(const p of [0,128]){g.fillRect(p,0,2,S);g.fillRect(0,p,S,2);}
    g.fillStyle='rgba(255,255,255,.35)';for(const p of [2,130]){g.fillRect(p,0,1,S);g.fillRect(0,p,S,1);}
    for(let i=8;i<S;i+=24)for(const p of [8,120,136,248]){
      g.fillStyle='rgba(30,30,30,.55)';g.beginPath();g.arc(p,i,2.6,0,TAU);g.fill();g.beginPath();g.arc(i,p,2.6,0,TAU);g.fill();
      g.fillStyle='rgba(255,255,255,.6)';g.fillRect(p-1,i-1.5,1.2,1.2);g.fillRect(i-1,p-1.5,1.2,1.2);
    }
    for(let i=0;i<(soft?30:60);i++){const x=Math.random()*S,y=Math.random()*S,a=Math.random()*TAU,l=4+Math.random()*16;
      g.strokeStyle=Math.random()<.5?'rgba(255,255,255,.35)':'rgba(0,0,0,.18)';g.lineWidth=0.7;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke();}
    if(!soft)for(let i=0;i<14;i++){const x=Math.random()*S,y=Math.random()*S;const r=g.createLinearGradient(x,y,x,y+40);r.addColorStop(0,'rgba(90,70,50,.22)');r.addColorStop(1,'rgba(90,70,50,0)');g.fillStyle=r;g.fillRect(x,y,3+Math.random()*4,40);}
  });
}
const TX={};
TX.panel=panelTex(false);
TX.paint=panelTex(true);
TX.wood=canvasTex(256,(g,S)=>{
  const n=fbm(S,[32,8]);
  paintPixels(g,S,(x,y)=>{const row=Math.floor(y/64),grain=Math.sin((x*0.06+n[y*S+x]*7+row*3.1)*3.0)*0.5+0.5;const k=(row%2?0.9:1)*(0.82+grain*0.18)*(0.9+n[y*S+x]*0.2);return [c8(205*k),c8(146*k),c8(84*k)];});
  for(let i=0;i<4;i++){g.fillStyle='rgba(60,30,10,.55)';g.fillRect(0,i*64,S,3);g.fillStyle='rgba(255,230,190,.18)';g.fillRect(0,i*64+3,S,1);}
  g.strokeStyle='#6b4220';g.lineWidth=22;g.strokeRect(11,11,S-22,S-22);
  g.beginPath();g.moveTo(20,20);g.lineTo(S-20,S-20);g.stroke();
  g.strokeStyle='rgba(30,15,5,.5)';g.lineWidth=2;g.strokeRect(22,22,S-44,S-44);g.strokeRect(1,1,S-2,S-2);
  g.fillStyle='#3a3a3a';for(const [x,y] of [[11,11],[S-11,11],[11,S-11],[S-11,S-11],[S/2,11],[S/2,S-11],[11,S/2],[S-11,S/2]]){g.beginPath();g.arc(x,y,4,0,TAU);g.fill();}
  g.fillStyle='rgba(40,20,5,.55)';g.font='bold 40px sans-serif';g.textAlign='center';g.fillText('▲',S*0.3,S*0.72);
});
TX.plank=canvasTex(256,(g,S)=>{const n=fbm(S,[32,8]);paintPixels(g,S,(x,y)=>{const gr=Math.sin((y*0.08+n[y*S+x]*6)*3)*0.5+0.5,k=0.8+gr*0.2+n[y*S+x]*0.12;return [c8(240*k),c8(225*k),c8(210*k)];});});
{ // bark: long, broken ridges
  const S=128,n=fbm(S,[32,16,8,4]),f=fbm(S,[4,2]),h=new Float32Array(S*S);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,r=Math.abs(Math.sin((x/S*8+n[i]*2.6)*Math.PI)),br=n[((y*3)%S)*S+x];h[i]=Math.pow(r,0.6)*(0.7+0.5*br)+f[i]*0.25;}
  TX.bark=canvasTex(S,g=>paintPixels(g,S,(x,y)=>{const k=0.34+h[y*S+x]*0.52;return [c8(250*k),c8(238*k),c8(222*k)];}),[1,2]);
}
// a height field as normal map: stone and bark get relief that follows the light
function normalTex(h,S,k){
  const d=new Uint8Array(S*S*4),H=(x,y)=>h[((y+S)%S)*S+((x+S)%S)];
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){const dx=(H(x-1,y)-H(x+1,y))*k,dy=(H(x,y-1)-H(x,y+1))*k,l=Math.hypot(dx,dy,1),i=((S-1-y)*S+x)*4;d[i]=(dx/l*0.5+0.5)*255;d[i+1]=(-dy/l*0.5+0.5)*255;d[i+2]=(1/l*0.5+0.5)*255;d[i+3]=255;}
  const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
// Dressed stone blocks in rows: worn edges, chipped corners, every block its own tone (pyramid, ruins, temple). 4 rows, 3 blocks a row.
function blockTex(tint){
  const S=256,a=fbm(S,[128,64,32]),f=fbm(S,[8,4,2]),R=4,C=3,tone=[];for(let i=0;i<R*C;i++)tone.push(0.88+Math.random()*0.14);
  return canvasTex(S,g=>paintPixels(g,S,(x,y)=>{const i=y*S+x,r=Math.floor(y/S*R),u=x/S*C+(r%2)*0.5,c=Math.floor(u)%C,fx=u-Math.floor(u),fy=y/S*R-r,w=(f[i]-0.5)*4;
    const ex=Math.min(fx,1-fx)*S/C+w,ey=Math.min(fy,1-fy)*S/R+w,e=Math.min(ex,ey),j=smooth((e-0.8)/3.2),up=fy<0.12&&e>2?1.05:1;   // the upper edge catches the light
    const v=250*tone[r*C+c]*(0.90+(a[i]-0.5)*0.36+(f[i]-0.5)*0.24)*(0.52+0.48*j)*up,k=1-j;
    return [c8(v*(1-k*(1-tint[0]))),c8(v*(1-k*(1-tint[1]))),c8(v*(1-k*(1-tint[2])))];}));
}
{ // stone: broad stains, grain, cracks (where a second noise crosses its middle) and pale lichen
  const S=256,a=fbm(S,[64,32,16,8,4,2]),b=fbm(S,[64,32,16,8]),l=fbm(S,[32,16,4]),g=fbm(S,[2,4]),h=new Float32Array(S*S),cr=new Float32Array(S*S);
  for(let i=0;i<S*S;i++){cr[i]=Math.max(0,1-Math.abs(b[i]-0.5)*46)*smooth((a[i]-0.42)*5);h[i]=a[i]*0.9+g[i]*0.28-cr[i]*0.22;}
  TX.rock=canvasTex(S,(c)=>paintPixels(c,S,(x,y)=>{const i=y*S+x,li=smooth((l[i]-0.60)*9)*0.5,v=(118+a[i]*150+(g[i]-0.5)*70)*(1-cr[i]*0.55),w=b[i]*22-11;
    return [c8((v+w)*(1-li)+206*li),c8(v*(1-li)+204*li),c8((v-w)*(1-li)+178*li)];}));
  TX.rockN=normalTex(h,S,7);
}
TX.fabric=canvasTex(128,(g,S)=>{const n=fbm(S,[32,8]);paintPixels(g,S,(x,y)=>{const w=((x>>1)+(y>>1))%2?0.93:1,k=(0.8+n[y*S+x]*0.25)*w;return [c8(240*k),c8(228*k),c8(200*k)];});g.fillStyle='rgba(60,45,25,.35)';g.fillRect(0,0,S,3);g.fillRect(0,S/2,S,2);});
TX.diamond=canvasTex(128,(g,S)=>{const n=fbm(S,[32,8]);paintPixels(g,S,(x,y)=>{const v=c8(170+(n[y*S+x]-.5)*50);return [v,v,v];});
  for(let y=0;y<S;y+=16)for(let x=(y/16%2)*8;x<S;x+=16){g.save();g.translate(x+4,y+4);g.rotate(0.6);g.fillStyle='rgba(255,255,255,.5)';g.fillRect(-1,-5,3,10);g.fillStyle='rgba(0,0,0,.3)';g.fillRect(2,-5,1,10);g.restore();}});
TX.tread=canvasTex(128,(g,S)=>{g.fillStyle='#8a8a8a';g.fillRect(0,0,S,S);for(let y=0;y<S;y+=16){g.fillStyle='#3a3a3a';g.fillRect(0,y,S,9);g.fillStyle='#b0b0b0';g.fillRect(0,y+9,S,2);}},[1,6]);
TX.leaf=canvasTex(128,(g,S)=>{const n=fbm(S,[16,8,4]);paintPixels(g,S,(x,y)=>{const v=n[y*S+x],k=0.72+v*0.5;return [c8(255*k*0.95),c8(255*k),c8(255*k*0.9)];});
  for(let i=0;i<260;i++){g.fillStyle=Math.random()<.5?'rgba(255,255,220,.25)':'rgba(0,30,0,.25)';g.beginPath();g.ellipse(Math.random()*S,Math.random()*S,2+Math.random()*3,1+Math.random()*1.5,Math.random()*3,0,TAU);g.fill();}});
// Ground: a lawn of single blades, a smooth snow cover, or fine grit for sand, stone and asphalt. The colour itself
// comes from the terrain's vertex colours (world.js); this is the texture close up.
const GROUND_KIND=(XSNOW&&!MARKET)||MOUNTAIN?'snow':DESERT||MOON||VOLCANO||CITY||AIRPORT||MARKET?'grit':'grass';
TX.ground=canvasTex(512,(g,S)=>{
  if(GROUND_KIND==='snow'){
    const n=fbm(S,[64,32,16]),f=fbm(S,[4,2]);
    paintPixels(g,S,(x,y)=>{const i=y*S+x,v=232+(n[i]-.5)*30+(f[i]-.5)*12;return [c8(v-1),c8(v),c8(v+3)];});
    for(let i=0;i<420;i++){g.fillStyle=`rgba(255,255,255,${.4+Math.random()*.5})`;g.fillRect(Math.random()*S,Math.random()*S,1,1);}
    return;
  }
  if(GROUND_KIND==='grit'){
    const n=fbm(S,[128,32,8]),f=fbm(S,[4,2]);
    paintPixels(g,S,(x,y)=>{const i=y*S+x,v=206+(n[i]-.5)*46+(f[i]-.5)*62;return [c8(v+2),c8(v),c8(v-3)];});
    for(let i=0;i<1500;i++){const x=Math.random()*S,y=Math.random()*S,r=0.5+Math.random()*1.3,l=Math.random()<.5;g.fillStyle='rgba(30,26,22,.28)';g.beginPath();g.arc(x+.6,y+.7,r,0,TAU);g.fill();g.fillStyle=l?'rgba(250,246,238,.42)':'rgba(120,112,102,.38)';g.beginPath();g.arc(x,y,r,0,TAU);g.fill();}
    return;
  }
  const n=fbm(S,[128,64,16]),f=fbm(S,[4,2]);
  paintPixels(g,S,(x,y)=>{const i=y*S+x,v=150+(n[i]-.5)*50+(f[i]-.5)*40;return [c8(v*1.04),c8(v),c8(v*0.86)];});
  for(let i=0;i<26000;i++){   // dark blades below, light ones on top; some dry and yellow
    const k=i/26000,x=Math.random()*S,y=Math.random()*S,l=4+Math.random()*7,a=Math.random()*TAU,v=(150+k*92)*(0.88+Math.random()*0.24)*(0.86+n[(y|0)*S+(x|0)]*0.28),dry=Math.random()<.13;
    g.strokeStyle=`rgba(${c8(v*(dry?1.12:0.98))},${c8(v*(dry?1.0:1.03))},${c8(v*0.78)},.8)`;g.lineWidth=0.9+Math.random()*0.5;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*l*.5,y+Math.sin(a)*l*.6,x+Math.cos(a)*l+(Math.random()-.5)*3,y+Math.sin(a)*l);g.stroke();}
},[44,44]);
const texMat=(color,tex,bump,opts)=>new THREE.MeshPhongMaterial(Object.assign({color,map:tex,bumpMap:tex,bumpScale:bump,specular:0x222222,shininess:12},opts||{}));
