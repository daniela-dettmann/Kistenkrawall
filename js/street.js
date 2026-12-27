/* Kistenkrawall: Straßen und Plätze (Auftrag „realistischere Grafik“, Teil 2): Stadt, Flughafen, Weihnachtsmarkt.
   Diese Karten sind eben (Höhe 0,32). Der Bodenshader malt Asphalt mit Flicken und Rissen, Gehwegplatten, Bordsteine,
   Pflaster, Betonplatten und Markierungen in voller Schärfe, statt sie aus den Farben der groben Bodenpunkte zu nehmen.
   In flachen Mulden steht Wasser: ein paar Pfützen immer, bei Regen immer mehr, dazu ein nasser Film auf dem ganzen
   Boden. Darin spiegelt sich die Szene (mirror.js, hier mit der Spiegelebene auf Straßenhöhe).
   In der Weihnachtsedition sind die Straßen geräumt, der Schnee liegt auf Plätzen, Gehwegen und am Bordstein. */
'use strict';
const STREET={on:CITY||AIRPORT||MARKET,y:0.32,cover:{value:0},film:{value:0},rain:{value:0}};
if(STREET.on)(function(){
  const S=256,T=46,snowy=XSNOW&&!MARKET;
  /* ---------- Hollows: noise, evened out so that a cover of 0.1 really means a tenth of the ground ---------- */
  const raw=fbm(S,[32,16,8]),N=new Float32Array(S*S);
  {const idx=[...raw.keys()].sort((a,b)=>raw[a]-raw[b]);idx.forEach((k,i)=>N[k]=i/(S*S));}
  const nd=new Uint8Array(S*S*4),fine=fbm(S,[8,4,2]);
  for(let i=0;i<S*S;i++){nd[i*4]=Math.round(N[i]*255);nd[i*4+1]=Math.round(raw[i]*255);nd[i*4+2]=c8(128+(fine[i]-0.5)*420);nd[i*4+3]=255;}
  const dtex=d=>{const t=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());t.needsUpdate=true;return t;};
  const holeT=dtex(nd);
  const noiseAt=(x,z)=>{const u=((x/T)%1+1)%1*S-0.5,v=((z/T)%1+1)%1*S-0.5,x0=Math.floor(u),y0=Math.floor(v),fx=u-x0,fy=v-y0,g=(a,b)=>N[((b+S)%S)*S+((a+S)%S)];
    return (g(x0,y0)*(1-fx)+g(x0+1,y0)*fx)*(1-fy)+(g(x0,y0+1)*(1-fx)+g(x0+1,y0+1)*fx)*fy;};
  const inBlock=v=>Math.max(Math.min(v+46,-22-v),Math.min(v+14,14-v),Math.min(v-22,46-v));
  const dry=(x,z)=>CITY?(snowy?Math.hypot(Math.max(-inBlock(x),0),Math.max(-inBlock(z),0))<1.6:x>22&&x<46&&z>22&&z<46):AIRPORT?x<-41.5&&Math.abs(z)<19.5:MARKET&&marketSnow(x,z)>0.42;   // under the snow there are no puddles
  STREET.water=(x,z)=>!dry(x,z)&&noiseAt(x,z)>1-STREET.cover.value;

  /* ---------- Cobbles: rows of rounded stones, 2 x 2 m ---------- */
  const cob=new Uint8Array(S*S*4),hc=new Float32Array(S*S),rows=9,cols=9,tone=[];for(let i=0;i<rows*cols;i++)tone.push([Math.random(),Math.random()*0.16-0.08,Math.random()*0.10]);
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const i=y*S+x,r=Math.floor(y/S*rows),w=(raw[i]-0.5)*0.10,u=x/S*cols+(r%2)*0.5+w,c=((Math.floor(u)%cols)+cols)%cols,t=tone[r*cols+c],fx=Math.abs(u-Math.floor(u)-0.5+t[1]*0.4),fy=Math.abs(y/S*rows-r-0.5);
    const e=Math.pow(Math.pow(fx*2.08,4)+Math.pow(fy*2.12,4),0.25)+t[2],h=smooth((1.03-e)/0.34);
    hc[i]=h*0.9+(fine[i]-0.5)*0.16*h;cob[i*4]=c8((0.60+t[0]*0.34+(fine[i]-0.5)*0.35)*255*(0.40+0.60*Math.min(1,h*1.6)));cob[i*4+1]=Math.round(h*255);cob[i*4+2]=Math.round(t[0]*255);cob[i*4+3]=255;}
  const cobT=dtex(cob),cobN=normalTex(hc,S,3.2);cobN.anisotropy=4;

  const U={uHole:{value:holeT},uCob:{value:cobT},uCobN:{value:cobN},uCover:STREET.cover,uFilm:STREET.film,uRain:STREET.rain,uTimeS:timeU,uMirOn:MIRROR.on,uMir:MIRROR.tex,uMirM:MIRROR.mat,uMirC:MIRROR.eye,
    uSkyHor:sky.material.uniforms.hor,uSkyTop:sky.material.uniforms.top};
  const LINE='float kkLn(float d,float w){float a=fwidth(d);return clamp(1.0-smoothstep(w-a*0.5,w+a,abs(d)),0.0,1.0)*min(1.0,w*3.0/max(a,1e-4));}float kkHs(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}';
  const SNOWC='vec3(0.95,0.97,1.0)';
  const PAINT=CITY?`
    float ex=max(max(min(p.x+46.0,-22.0-p.x),min(p.x+14.0,14.0-p.x)),min(p.x-22.0,46.0-p.x)),ez=max(max(min(p.y+46.0,-22.0-p.y),min(p.y+14.0,14.0-p.y)),min(p.y-22.0,46.0-p.y));
    float od=length(max(-vec2(ex,ez),0.0)),ins=step(0.0,min(ex,ez)),park=step(22.0,p.x)*step(p.x,46.0)*step(22.0,p.y)*step(p.y,46.0);
    // asphalt with patches, cracks and darker wheel tracks
    vec2 pc=floor(p/vec2(5.0,3.5));float pt=step(0.86,kkHs(pc));vec2 pf=abs(fract(p/vec2(5.0,3.5))-0.5);pt*=step(max(pf.x,pf.y),0.40);
    a=vec3(0.355,0.365,0.375)*(0.88+0.26*n2.g)*(1.0-0.20*pt);
    float cr=1.0-smoothstep(0.0,0.006+fwidth(n2.g)*0.5,abs(n2.g-0.5));a*=1.0-0.34*cr*smoothstep(0.62,0.68,n1.g);
    vec2 ax=abs(abs(p)-18.0);float inX=step(1.4,ez),inZ=step(1.4,ex);
    float w=kkLn(ax.x,0.07)*step(fract(p.y/3.2),0.5)*step(2.8,ez)+kkLn(ax.y,0.07)*step(fract(p.x/3.2),0.5)*step(2.8,ex);
    vec2 az=vec2(fract(p.x/0.9),fract(p.y/0.9));   // zebra crossings where a street meets the junction
    w+=step(ax.x,2.3)*step(0.25,ez)*step(ez,2.1)*step(az.x,0.5)+step(ax.y,2.3)*step(0.25,ex)*step(ex,2.1)*step(az.y,0.5);
    w*=1.0-ins;a=mix(a,vec3(0.80,0.79,0.74),clamp(w,0.0,1.0)*(0.62+0.38*smoothstep(0.35,0.6,n3.b)));
    // pavement: slabs with joints, the kerb a pale line with a dark gutter
    float side=step(od,1.6)*(1.0-ins);vec2 sl=p/vec2(0.62);float jt=max(kkLn(fract(sl.x)-0.5,0.0),0.0);
    vec2 sj=abs(fract(sl+0.5)-0.5)*0.62;float jo=max(kkLn(sj.x,0.012),kkLn(sj.y,0.012));
    vec3 slab=vec3(0.60,0.585,0.555)*(0.90+0.16*kkHs(floor(sl+0.5)))*(1.0-0.40*jo);
    a=mix(a,slab,side);a=mix(a,vec3(0.72,0.71,0.68),kkLn(od-1.52,0.08)*(1.0-ins));a*=1.0-0.35*kkLn(od-1.72,0.09)*(1.0-ins);
    // squares: small cobbles, in the middle a ring of darker stones
    vec4 cb=texture2D(uCob,p*0.62);vec3 cobble=mix(vec3(0.70,0.64,0.55),vec3(0.60,0.59,0.57),cb.b)*(0.35+0.85*cb.r);float rd=length(p);
    cobble*=1.0-0.28*(smoothstep(4.0,4.1,rd)*(1.0-smoothstep(4.7,4.8,rd))+smoothstep(9.6,9.7,rd)*(1.0-smoothstep(10.3,10.4,rd)));
    a=mix(a,cobble,ins);cobK=ins*(1.0-park);a=mix(a,vColor*0.92,park);low=(1.0-park);
    ${snowy?`// Christmas: ploughed streets, snow on the squares and along the kerbs, a little left between the tracks
    float sn=mix(0.42*smoothstep(0.62,0.80,n1.r)+0.85*smoothstep(0.0,0.5,1.0-abs(od-2.0)*1.3)*smoothstep(0.30,0.55,n2.r),0.55+0.45*smoothstep(0.18,0.5,n1.r),step(od,1.6));
    sn=max(sn,park);a=mix(a,${SNOWC}*(0.93+0.07*n3.b),clamp(sn,0.0,1.0));low=step(1.6,od)*(1.0-smoothstep(0.2,0.6,sn));cobK*=0.35;fk=1.0-step(od,1.6);`:''}`
  :AIRPORT?`
    float gr=step(p.x,-41.5)*step(abs(p.y),19.5),run=step(40.0,p.x);
    // apron: concrete slabs of 6 m with tar joints, stains, tyre marks
    vec2 sl=p/6.0,sj=abs(fract(sl+0.5)-0.5)*6.0;float jo=max(kkLn(sj.x,0.035),kkLn(sj.y,0.035));
    a=vec3(0.585,0.58,0.56)*(0.92+0.13*kkHs(floor(sl+0.5)))*(0.86+0.28*n2.g)*(1.0-0.55*jo);a*=1.0-0.30*smoothstep(0.80,0.94,n2.r);
    float cr=1.0-smoothstep(0.0,0.005+fwidth(n2.g)*0.5,abs(n2.g-0.5));a*=1.0-0.26*cr*smoothstep(0.62,0.68,n1.g);
    float y=kkLn(p.y,0.13)*step(12.0,p.x)*step(p.x,40.0)+kkLn(abs(p.x)-12.0,0.11)*step(abs(p.y),14.0);
    a=mix(a,vec3(0.88,0.66,0.16),clamp(y,0.0,1.0)*(0.7+0.3*n3.b));
    vec3 as=vec3(0.27,0.275,0.285)*(0.86+0.28*n2.g);as*=1.0-0.28*(1.0-smoothstep(0.4,2.4,abs(abs(p.x-46.0)-2.2)));
    float w=kkLn(p.x-46.0,0.22)*step(fract(p.y/7.0),0.55)+kkLn(abs(p.x-46.0)-5.0,0.22)+step(16.0,abs(p.y))*step(abs(p.y),19.0)*step(fract((p.x-46.0)/1.6),0.5)*step(abs(p.x-46.0),4.4);
    as=mix(as,vec3(0.84),clamp(w,0.0,1.0)*(0.65+0.35*n3.b));a=mix(a,as,run);a=mix(a,vColor*0.92,gr);low=1.0-gr;
    ${snowy?`float tr=1.0-smoothstep(0.5,2.2,abs(p.y))*smoothstep(0.5,2.4,abs(abs(p.x)-12.0))*smoothstep(1.2,3.4,abs(abs(p.x)-18.0));
    float sn=mix(0.28+0.72*smoothstep(0.25,0.55,n1.r),0.10+0.5*smoothstep(0.7,0.85,n1.r),max(tr,run));sn=max(sn,gr);
    a=mix(a,${SNOWC}*(0.93+0.07*n3.b),clamp(sn,0.0,1.0));low=(1.0-gr)*(1.0-smoothstep(0.25,0.6,sn));fk=low;`:''}`
  :`
    // market: old cobblestones, dark with damp; the dusting of snow comes from the ground colours (world.js)
    vec4 cb=texture2D(uCob,p*0.5);float sw=smoothstep(0.64,0.86,vColor.b+(n3.b-0.5)*0.20+(n2.g-0.5)*0.10);
    a=mix(vec3(0.60,0.55,0.49),vec3(0.50,0.50,0.50),cb.b)*(0.30+0.85*cb.r)*(0.72+0.4*vColor.r);
    a=mix(a,vec3(0.86,0.89,0.95)*(0.90+0.16*n3.r),smoothstep(0.05,0.75,sw*1.35-0.38*cb.r*(1.0-0.6*sw)));cobK=1.0-0.75*sw;low=1.0-smoothstep(0.1,0.45,sw);fk=1.0-0.8*sw;`;

  scene.traverse(o=>{
    if(!o.isMesh||!o.material||o.material.map!==TX.ground||!o.geometry.attributes.color)return;
    STREET.mat=o.material;MIRROR.hide(o);   // the ground carries the mirror image, it must not appear in it
    gfxChain(o.material,sh=>{
      Object.assign(sh.uniforms,U);
      sh.vertexShader='uniform mat4 uMirM;uniform vec3 uMirC;varying vec4 vKkMi;\n'+sh.vertexShader.replace('#include <project_vertex>',`{vec4 q=modelMatrix*vec4(transformed,1.0);vKkMi=${MIRROR.at('q.x',STREET.y.toFixed(2),'q.z')};}\n#include <project_vertex>`);
      sh.fragmentShader=`uniform sampler2D uHole;uniform sampler2D uCob;uniform sampler2D uCobN;uniform float uCover;uniform float uFilm;uniform float uRain;uniform float uTimeS;uniform float uMirOn;uniform sampler2D uMir;uniform vec3 uSkyHor;uniform vec3 uSkyTop;varying vec4 vKkMi;
        ${LINE}
        vec3 kkAl;float kkWa;float kkFi;vec2 kkNn;\n`+sh.fragmentShader
        .replace('#include <map_fragment>',`#include <map_fragment>
          {vec2 p=vKkG.xz;vec4 n1=texture2D(uHole,p/${T.toFixed(1)}),n2=texture2D(uHole,p*0.083+0.4),n3=texture2D(uHole,p*0.31+0.13);
           vec3 a=vec3(0.5);float cobK=0.0,low=1.0,fk=1.0;
           ${PAINT}
           kkAl=a;float dp=n1.r-(1.0-uCover)+(n3.b-0.5)*0.030;
           kkWa=smoothstep(0.0,0.035,dp)*low;float damp=smoothstep(-0.10,0.0,dp)*low;
           kkFi=clamp(uFilm*fk*(0.55+0.45*n2.r)+damp*0.30,0.0,1.0);
           vec2 cn=(texture2D(uCobN,p*${MARKET?'0.5':'0.62'}).xy*2.0-1.0)*cobK;kkNn=cn*(1.0-kkWa);
           kkAl*=mix(1.0,0.58,max(kkFi*0.85,damp*0.75));kkAl*=mix(1.0,0.55,kkWa);}`)
        .replace('#include <color_fragment>','diffuseColor.rgb*=kkAl;')
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          normal=normalize(mix(normal,normalize((viewMatrix*vec4(kkNn.x*0.9,1.0,kkNn.y*0.9,0.0)).xyz),max(kkWa,0.75)));`)
        .replace('#include <tonemapping_fragment>',`#include <tonemapping_fragment>
          {float w=max(kkWa,kkFi);
           if(w>0.01){
             float cs=clamp(dot(normalize(vViewPosition),normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz)),0.0,1.0),far=1.0/(1.0+length(vViewPosition)*0.05);
             vec2 rp=(texture2D(uHole,vKkG.xz*0.23+vec2(uTimeS*0.011,uTimeS*0.007)).bg-0.5)*0.012;
             if(uRain>0.02){for(int i=0;i<2;i++){vec2 g=vKkG.xz*(1.7+float(i)*1.1)+float(i)*3.7,c=floor(g);float h=kkHs(c),tt=fract(uTimeS*1.3+h),d=length(fract(g)-0.5-0.24*vec2(kkHs(c+7.0)-0.5,kkHs(c+3.0)-0.5));   // rings of raindrops
               rp+=normalize(fract(g)-0.5+1e-3)*sin((d-tt*0.45)*46.0)*exp(-abs(d-tt*0.45)*26.0)*(1.0-tt)*0.026*uRain*step(h,0.35+0.65*uRain);}}
             vec2 uv=vKkMi.xy/vKkMi.w+(rp*vec2(1.0,1.6)+kkNn*0.05*(1.0-kkWa))*far*2.2;
             vec3 r=mix(uSkyHor,uSkyTop,0.35);float sp=mix(0.034,0.0035,kkWa);
             if(uMirOn>0.5){r=texture2D(uMir,uv).rgb*0.28+(texture2D(uMir,uv+vec2(0.0,sp)).rgb+texture2D(uMir,uv-vec2(0.0,sp)).rgb)*0.22+(texture2D(uMir,uv+vec2(sp*0.3,sp*2.0)).rgb+texture2D(uMir,uv-vec2(sp*0.3,sp*2.0)).rgb)*0.14;}
             float g=1.0-cs,F=mix((0.06+0.66*g*g*g)*kkFi,0.32+0.68*g*g*g,kkWa);
             gl_FragColor.rgb=mix(gl_FragColor.rgb,r*vec3(0.95,0.97,0.98),clamp(F,0.0,1.0));}}`);
    },'street');
  });

  /* ---------- The mirror lies at street level ---------- */
  MIRROR.y=STREET.y;MIRROR.water=true;MIRROR.reach=30;   // a Blechling further away is a few pixels in a puddle
  MIRROR.wetAt=(x,z)=>STREET.film.value>0.12&&!dry(x,z)||STREET.water(x,z);
  scene.traverse(o=>{if(!o.isMesh&&!o.isPoints&&!o.isSprite)return;
    if(o.isPoints&&o!==DN.lights.stars||o===GFX.contact||o===WX.puddleMesh||o===WX.streakMesh||o.isInstancedMesh&&/^kk(Grass|Flowers|Pebbles)$/.test(o.name)||o.material&&o.material.transparent&&/^(Ring|Circle)Geometry$/.test(o.geometry.type))MIRROR.hide(o);});
  for(const b of birds)b.g.traverse(o=>{if(o.isMesh)MIRROR.hide(o);});
  WX.puddleMesh.count=0;   // the round puddles of the other maps are not needed here
  WX.inPuddle=(x,z)=>STREET.water(x,z)?{x,z,y:STREET.y+0.02}:null;

  const base=MARKET?0.17:snowy?0.16:0.09,film=MARKET?0.5:snowy?0.32:0;
  const _m=updateMood;updateMood=function(dt){_m(dt);const w=Math.min(1,WX.wet);STREET.cover.value=base+(0.40-base)*w;STREET.film.value=film+(1-film)*Math.min(1,w*1.3);STREET.rain.value=DN.wx.kind==='regen'?DN.wx.s:0;};
  STREET.cover.value=base;STREET.film.value=film;
})();
