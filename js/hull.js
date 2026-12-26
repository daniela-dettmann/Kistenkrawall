/* Kistenkrawall: Blech, Lack und Gummi (Auftrag „realistischere Grafik“, Teil 3: Blechlinge, Fahrzeuge, Kisten).
   Baukasten für Modelle aus vielen Einzelteilen, die trotzdem nur ein Netz und ein Material sind (ein Zeichenvorgang).
   Jeder Eckpunkt trägt drei Zusatzangaben:
     aFace  Lage auf der Fläche in Metern (u, v) und halbe Größe der Fläche; daraus rechnet der Shader den Abstand
            zur Kante: Nähte, Nieten und abgestoßener Lack sitzen dadurch immer an der richtigen Stelle
     aSurf  Stoffart (HK), Zufallszahl, Höhe über dem Boden (unten liegt mehr Schmutz)
     aTint  Farbe des Teils (Teamfarbe kommt aus dem Material)
   Braucht nur three.js, core.js und render.js (fbm). */
'use strict';
const HK={team:0,steel:1,iron:2,rubber:3,paint:4,visor:5,hazard:6,decal:7,tread:8,lamp:9,paper:10,ribbon:11,felt:12,fur:13,vent:14,candy:15,wood:16,canvas:17,liquid:18,gauge:19,gift:20};
const HULL={env:{value:null},wet:{value:0},night:{value:0},q:{value:1},dust:{value:new THREE.Color(0x8a7a5e)},dustK:{value:0.5},snow:{value:0},all:new Set()};
(function(){
  /* ---------- One noise texture for all wear: patches, scratches, grime, fine grain ---------- */
  const S=256,big=fbm(S,[64,32,16,8,4]),gr=fbm(S,[32,16,8]),fine=fbm(S,[4,2]),d=new Uint8Array(S*S*4),scr=new Float32Array(S*S);
  let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};   // own generator: Math.random and srand() stay untouched
  for(let i=0;i<90;i++){let x=rnd()*S,y=rnd()*S;const a=rnd()*TAU,l=8+rnd()*50,b=(rnd()-0.5)*0.02,s=0.35+rnd()*0.65;let dir=a;
    for(let k=0;k<l;k++){const j=((y|0)&255)*S+((x|0)&255),f=s*Math.sin(Math.PI*k/l);if(scr[j]<f)scr[j]=f;x+=Math.cos(dir);y+=Math.sin(dir);dir+=b;}}
  const norm=a=>{let lo=9,hi=-9;for(const v of a){if(v<lo)lo=v;if(v>hi)hi=v;}return v=>(v-lo)/(hi-lo);},nb=norm(big),ng=norm(gr),nf=norm(fine);
  for(let i=0;i<S*S;i++){d[i*4]=nb(big[i])*255;d[i*4+1]=scr[i]*255;d[i*4+2]=ng(gr[i])*255;d[i*4+3]=nf(fine[i])*255;}
  const tex=new THREE.DataTexture(d,S,S,THREE.RGBAFormat);tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.magFilter=THREE.LinearFilter;tex.minFilter=THREE.LinearMipmapLinearFilter;tex.generateMipmaps=true;tex.anisotropy=4;tex.needsUpdate=true;HULL.tex=tex;

  /* ---------- Shader ---------- */
  const PARS=`
  varying vec4 vFace;varying vec3 vSurf;varying vec3 vTint;
  uniform sampler2D uWear;uniform float uDmg,uId,uTime,uWet,uNight,uQ,uDustK,uSym,uGlow;uniform vec3 uDust;
  float kkMetal=0.0,kkCoat=0.0,kkRough=0.5,kkH=0.0,kkFuzz=0.0;
  float kh1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  vec3 kkBump(vec3 pos,vec3 n,float h){vec3 sx=dFdx(pos),sy=dFdy(pos),r1=cross(sy,n),r2=cross(n,sx);float det=dot(sx,r1);
    vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);return normalize(abs(det)*n-g);}`;
  const BODY=`
  float kk=floor(vSurf.x+0.5),kkSh=vSurf.y;vec2 kp=vFace.xy;vec2 kn=kp*0.85+vec2(kkSh*7.31,kkSh*3.17);
  vec4 wr=texture2D(uWear,kn);float wb=texture2D(uWear,kn*0.27+0.31).r,px=length(fwidth(kp)),wd=1.0-smoothstep(0.004,0.011,px);
  float ed=vFace.z>0.0?min(vFace.z-abs(kp.x),vFace.w-abs(kp.y)):9.0,along=vFace.z-abs(kp.x)<vFace.w-abs(kp.y)?kp.y:kp.x;
  float room=vFace.z>0.0?min(vFace.z,vFace.w):0.0;vec3 kc=vTint;float kkWearK=0.0,kkDirt=1.0;vec3 kkEm=vec3(0.0);
  if(kk<0.5||kk==4.0||kk==6.0||kk==7.0||kk==15.0){
    // paint: seams and rivets a little inside the edge, clear coat on top
    if(kk<0.5)kc=diffuse;
    if(kk==6.0){float st=fract((kp.x+kp.y)*3.2);kc=mix(vec3(0.05,0.05,0.055),vec3(0.95,0.66,0.08),smoothstep(0.47,0.5,st)*(1.0-smoothstep(0.97,1.0,st)));}
    if(kk==15.0){float st=fract((kp.x+kp.y)*3.6);kc=mix(vec3(0.93,0.92,0.9),vec3(0.8,0.08,0.08),smoothstep(0.46,0.5,st)*(1.0-smoothstep(0.96,1.0,st)));}
    if(kk==7.0){
      kc=diffuse;vec2 q=kp/max(vFace.z,0.01);float r=length(q),m=0.0;vec3 ink=vec3(0.93,0.95,0.98);
      if(uSym<1.5){m=smoothstep(0.03,0.0,abs(r-0.56)-0.07)*step(0.0,1.0);m=max(m,smoothstep(0.03,0.0,max(min(abs(q.x),abs(q.y))-0.075,max(abs(q.x),abs(q.y))-0.36)));}
      else if(uSym<2.5){float st=fract((q.x+q.y)*1.7);float bd=smoothstep(0.03,0.0,abs(q.y)-0.4);ink=vec3(0.055,0.05,0.045);m=bd*smoothstep(0.46,0.5,st)*(1.0-smoothstep(0.96,1.0,st));m=max(m,smoothstep(0.02,0.0,abs(abs(q.y)-0.45)-0.02));}
      else{float a=atan(q.x,q.y),k5=0.62831853,s=abs(mod(a+k5,2.0*k5)-k5);float R=0.27/cos(k5)*1.0;float st=r*cos(s)+r*sin(s)*1.55;ink=vec3(1.0,0.97,0.82);m=smoothstep(0.02,-0.02,st-0.62);m=max(m,smoothstep(0.03,0.0,abs(r-0.8)-0.025));}
      m*=1.0-0.85*smoothstep(0.74,0.84,wr.r+0.2*wr.g);kc=mix(kc,ink,m);if(uSym>2.5){kkMetal=0.55;}
    }
    kkCoat=0.8;kkRough=0.12+0.25*wr.b;kkWearK=1.0;
    if(room>0.13){
      float s=abs(ed-0.04),gv=(1.0-smoothstep(0.003,0.0075,s))*wd;
      vec2 rv=vec2(ed-0.075,mod(along+0.06,0.12)-0.06);float rl=length(rv),riv=(1.0-smoothstep(0.009,0.0135,rl))*wd;
      kkH-=gv*0.006;kkH+=riv*0.005;kc*=1.0-gv*0.6;kc*=1.0-0.35*wd*(smoothstep(0.022,0.013,rl)-riv);
    }
  }else if(kk==1.0||kk==2.0){
    // bare metal: fine brushed lines, cloudy polish, a little rust in patches
    float br=texture2D(uWear,kn*vec2(0.35,5.0)).a;kkMetal=kk==1.0?1.0:0.7;kkRough=(kk==1.0?0.16:0.42)+0.35*wr.b+0.12*br;
    kc*=0.86+0.2*br+0.12*(wb-0.5);
    float rs=smoothstep(0.68,0.86,wb*0.65+wr.r*0.42+0.12*uDmg);kc=mix(kc,vec3(0.33,0.17,0.085)*(0.7+0.6*wr.a),rs*0.75);kkMetal*=1.0-rs*0.85;kkRough+=rs*0.4;
    kc+=0.16*wr.g*wd;float hi=smoothstep(0.02,0.0,ed);kc=mix(kc,kc*1.25+0.05,hi*0.6);
    if(room>0.16){float s=abs(ed-0.035);float gv=(1.0-smoothstep(0.003,0.007,s))*wd;kkH-=gv*0.004;kc*=1.0-gv*0.5;}
  }else if(kk==3.0){
    kkRough=0.85;kc*=0.8+0.4*wr.b;kkCoat=0.12;kkH+=0.002*wr.a*wd;
  }else if(kk==5.0){
    // visor: dark curved glass with two glowing eyes that blink now and then and narrow when the Blechling is hurt
    kkCoat=1.6;kkRough=0.0;kkDirt=0.15;kc=vec3(0.012,0.016,0.02);
    vec2 q=kp/vec2(vFace.w);float ex=abs(q.x)-1.12,bl=abs(fract(uTime*0.21+uId*7.7)-0.5)*2.0;bl=smoothstep(0.0,0.03,bl)*smoothstep(0.0,0.025,abs(bl-0.12)+0.002);
    float lid=mix(0.08,1.0,bl);vec2 e=vec2(ex,q.y+0.10*uDmg*(ex*3.0));float rr=max(abs(e.x)-0.34,0.0),ry=max(abs(e.y)/lid-(0.42-0.16*uDmg),0.0);
    float dE=length(vec2(rr,ry))-0.12,on=1.0-smoothstep(-0.05,0.05,dE),halo=exp(-max(dE,0.0)*4.5);
    float scan=0.86+0.14*step(0.5,fract(q.y*7.0));
    kkEm=vTint*vTint*(on*1.25*scan+halo*0.3)*(0.9+0.5*uNight);kkEm+=on*0.1;
  }else if(kk==8.0){
    // tracks: steel links that run with the vehicle
    float c=fract((kp.y+uTime*0.0)/0.17),pad=smoothstep(0.0,0.08,c)*(1.0-smoothstep(0.62,0.7,c)),pin=smoothstep(0.05,0.02,abs(c-0.84));
    float mid=smoothstep(0.0,0.02,abs(kp.x)-0.02);kkMetal=0.55*pad;kkRough=0.55;kc=mix(vec3(0.045,0.042,0.04),vec3(0.3,0.295,0.28)*(0.7+0.5*wr.b),pad*mix(0.75,1.0,mid));kc=mix(kc,vec3(0.36),pin*0.5);
    kc*=0.75+0.25*smoothstep(0.0,0.05,vFace.z-abs(kp.x));kkH+=pad*0.02*wd;kkDirt=1.7;
  }else if(kk==9.0){
    kkCoat=1.0;kkRough=0.0;kkDirt=0.2;float rr=vFace.z>0.0?1.0:1.0;kkEm=vTint*(0.35+uNight*0.95)*rr;kc=vTint*0.6;
  }else if(kk==10.0||kk==20.0){
    // wrapping paper: foil stars on a satin ground, creased where it was folded
    kc=(kk==20.0?vTint:diffuse)*(0.93+0.12*wr.b);vec2 g=kp*7.0;g.x+=0.5*mod(floor(g.y),2.0);vec2 f=fract(g)-0.5;float a=atan(f.x,f.y),k5=0.62831853,s=abs(mod(a+k5,2.0*k5)-k5),r=length(f);
    float st=1.0-smoothstep(0.19,0.23,r*cos(s)+r*sin(s)*1.55);kc=mix(kc,mix(vec3(0.96,0.93,0.82),vec3(1.0),0.4),st*0.85);kkMetal=uSym>2.5?0.6:st*0.35;
    kkCoat=0.55;kkRough=0.22+0.2*wr.b;kkH+=0.006*wr.r+0.002*wr.g;kkDirt=0.25;kc*=0.82+0.18*smoothstep(0.0,0.06,ed);
  }else if(kk==11.0){
    float rb=0.5+0.5*sin(kp.x*230.0);kkCoat=0.35;kkRough=0.4;kkH+=0.0006*rb*wd;kkFuzz=0.25;kkDirt=0.15;kc*=0.92+0.08*rb;kc*=0.75+0.25*smoothstep(0.0,0.02,ed);
  }else if(kk==12.0){
    kkRough=1.0;kkFuzz=0.55;kc*=0.82+0.3*wr.a;kkH+=0.004*wr.a*wd;kkDirt=0.2;
  }else if(kk==13.0){
    kkRough=1.0;kkFuzz=0.5;vec4 w2=texture2D(uWear,kn*3.1);kc*=0.74+0.42*w2.a*0.6+0.2*w2.r;kkH+=0.012*w2.r*wd+0.003*w2.a*wd;kkDirt=0.15;
  }else if(kk==14.0){
    float c=fract(kp.y/0.05+0.5),sl=smoothstep(0.1,0.3,c)*(1.0-smoothstep(0.62,0.72,c)),fr=smoothstep(0.012,0.02,ed);kkMetal=0.6;kkRough=0.45;kc*=mix(1.0,mix(0.14,0.95,sl),fr);kkH+=sl*0.012*fr*wd;
  }else if(kk==16.0){
    float g=texture2D(uWear,kn*vec2(3.0,0.25)).r;kc*=0.62+0.7*g;kkRough=0.7;kkCoat=0.18;kkH+=0.002*g*wd;
  }else if(kk==17.0){
    float w1=0.5+0.5*sin(kp.x*300.0),w2=0.5+0.5*sin(kp.y*300.0);kc*=0.78+0.2*wr.b+0.1*mix(1.0,w1*w2,wd);kkRough=1.0;kkH+=0.012*wr.r*wd;kkFuzz=0.15;
  }else if(kk==18.0){
    // a glass tank, two thirds full
    float lv=0.22*vFace.w+0.03*sin(uTime*2.3+kp.x*9.0),in1=smoothstep(0.004,-0.004,kp.y-lv);kc=mix(vec3(0.62,0.74,0.8),vTint,in1);kkEm=vTint*0.16*in1;kkCoat=1.7;kkRough=0.0;kkDirt=0.2;
  }else if(kk==19.0){
    // pressure gauge: the needle shows how healthy the Blechling is
    vec2 q=kp/vFace.z;float r=length(q),a=atan(q.x,q.y);kc=vec3(0.92,0.9,0.82);kc=mix(kc,vec3(0.75,0.12,0.08),step(0.9,a)*step(a,2.0)*step(0.55,r)*step(r,0.78));
    kc*=1.0-0.8*step(0.6,r)*step(r,0.8)*step(0.82,abs(cos(a*6.0)))*step(abs(a),2.3);float na=-1.9+3.6*uDmg+0.05*sin(uTime*9.0+uId*20.0);vec2 nd=vec2(sin(na),cos(na));
    float t=clamp(dot(q,nd),-0.1,0.72);kc=mix(kc,vec3(0.08),1.0-smoothstep(0.05,0.09,length(q-nd*t)));kc=mix(kc,vec3(0.3),smoothstep(0.88,0.92,r));kkCoat=1.0;kkRough=0.0;kkDirt=0.3;
  }
  // dents and soot from the battle
  if(uDmg>0.01&&kkDirt>0.5){float dn=smoothstep(0.62-0.12*uDmg,0.8,texture2D(uWear,kn*0.5+0.7).r)*uDmg;kkH-=dn*0.03*wd;
    float so=smoothstep(0.55,0.95,wb*0.7+uDmg*0.62);kc*=1.0-0.72*so;kkCoat*=1.0-0.8*so;kkMetal*=1.0-0.6*so;kkRough=mix(kkRough,1.0,so);}
  // paint flakes off along edges: bare steel, a dark rim of primer and rust around it
  if(kkWearK>0.0){
    float e=(1.0-smoothstep(0.0,0.055,ed))*0.44+wr.r*0.5+(wb-0.5)*0.42+uDmg*0.2;
    float ch=smoothstep(0.80,0.83,e),rg=smoothstep(0.74,0.80,e)*(1.0-ch);
    ch=max(ch,wr.g*smoothstep(0.45,0.7,wr.b+0.3*uDmg)*0.8*wd);
    kc=mix(kc,vec3(0.27,0.13,0.07),rg*0.6);kc=mix(kc,vec3(0.6,0.61,0.62)*(0.75+0.4*wr.a),ch);kkMetal=max(kkMetal,ch*0.85);kkCoat*=1.0-ch;kkRough=mix(kkRough,0.35,ch);kkH-=ch*0.0025*wd;
  }
  // dust and mud, most of it near the ground
  {float lo=1.0-smoothstep(0.0,0.85,vSurf.z),du=clamp((lo*lo*1.25+0.16)*smoothstep(0.25,0.85,wr.b*0.6+wb*0.55)*kkDirt*uDustK,0.0,0.85)*(1.0-0.55*uWet);
   kc=mix(kc,uDust*(0.75+0.35*wr.a),du);kkCoat*=1.0-du;kkMetal*=1.0-du;kkRough=mix(kkRough,1.0,du);}
  // rain: darker, glossier, with beads of water that slowly run down
  if(uWet>0.02){
    kc*=1.0-0.22*uWet*(1.0-kkMetal*0.6);kkRough*=1.0-0.6*uWet;kkCoat=mix(kkCoat,max(kkCoat,0.9),uWet*step(kkFuzz,0.01));
    if(uQ>0.5&&kkFuzz<0.01){vec2 g=kp*vec2(26.0,22.0);g.y+=uTime*0.25*step(0.72,kh1(vec2(floor(g.x),kkSh)));vec2 c=floor(g),f=fract(g)-0.5;float hh=kh1(c+kkSh*13.0);
      vec2 o=(vec2(hh,fract(hh*17.3))-0.5)*0.5;float dr=(1.0-smoothstep(0.0,0.12+0.2*fract(hh*7.7),length(f-o)))*step(1.0-0.75*uWet,hh)*wd;kkH+=dr*0.007;kkCoat=max(kkCoat,dr*1.4);}
  }
  diffuseColor.rgb=kc*(1.0-0.62*kkMetal);totalEmissiveRadiance=totalEmissiveRadiance*(kk==5.0?0.2:1.0)+kkEm;
  if(uGlow>0.0)totalEmissiveRadiance+=kc*uGlow;`;
  const LIGHT=`
  #ifdef USE_ENVMAP
  {vec3 kC=normalize(vWorldPosition-cameraPosition),kN=inverseTransformDirection(normal,viewMatrix),kR=reflect(kC,kN);
   float nv=max(dot(-kC,kN),0.0),fr=pow(1.0-nv,4.0),oc=smoothstep(-0.9,0.1,kR.y);
   vec3 e1=textureCube(envMap,vec3(flipEnvMap*kR.x,kR.yz),clamp(kkRough,0.0,1.0)*4.5).rgb*mix(0.55,1.0,oc);
   outgoingLight+=e1*reflectivity*(kc*kkMetal*(0.8+0.5*fr)+kkCoat*(0.045+0.55*fr)*(1.0-0.7*clamp(kkRough,0.0,1.0)));
   outgoingLight+=kc*kkFuzz*pow(1.0-nv,2.0)*(ambientLightColor+0.25);}
  #endif`;
  const timeV=()=>typeof timeU!=='undefined'?timeU:{value:0};
  // The head of a Blechling (everything above the neck, hat included, but not the exhausts behind it) turns in the vertex
  // shader: uLook = yaw, pitch, tilt, set by gesture.js. The model stays one mesh, one draw call.
  const HEAD=`float kkHeadW(vec3 p){return dot(uLook,uLook)<1e-6||(p.z<-0.36&&p.y<1.6)?0.0:smoothstep(1.25,1.31,p.y);}
    mat3 kkTurn(vec3 a){vec3 s=sin(a),c=cos(a);return mat3(c.x,0.0,-s.x, 0.0,1.0,0.0, s.x,0.0,c.x)*mat3(1.0,0.0,0.0, 0.0,c.y,s.y, 0.0,-s.y,c.y)*mat3(c.z,s.z,0.0, -s.z,c.z,0.0, 0.0,0.0,1.0);}\n`;
  // 0: fine, 1: the shape of the coarse model. Depends on the distance alone; models without a coarse version have no aLowN
  // (then it reads as zero). uEye: camera x and z and the distance of the change, uNear: earlier or later by kind (see look.js).
  const MORPH=`float kkMorph(){if(dot(aLowN,aLowN)<0.1)return 0.0;float e=uEye.z+uNear;return smoothstep(e*0.66,e,distance(modelMatrix[3].xz,uEye.xy));}\n`;
  HULL.eye={value:new THREE.Vector3(0,0,15)};
  const PARTS='attribute float aPart;uniform mat4 uPart[7];mat4 kkPart(){return uPart[int(aPart+0.5)];}';let packN=0;
  function compile(sh){
    const u=this.userData.kkU;
    Object.assign(sh.uniforms,{uWear:{value:tex},uDmg:u.dmg,uId:u.id,uSym:u.sym,uGlow:u.glow,uTime:timeV(),uWet:HULL.wet,uNight:HULL.night,uQ:HULL.q,uDust:HULL.dust,uDustK:HULL.dustK,uRoll:u.roll,uLook:u.look,uEye:HULL.eye,uNear:u.near});
    sh.vertexShader='#ifdef KK_PARTS\n'+PARTS+'\n#endif\nattribute vec4 aFace;attribute vec3 aSurf;attribute vec3 aTint;uniform float uRoll;uniform vec3 uLook;attribute vec3 aLowP;attribute vec3 aLowN;uniform vec3 uEye;uniform float uNear;varying vec4 vFace;varying vec3 vSurf;varying vec3 vTint;\n'+MORPH+HEAD+
      sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=mix(transformed,aLowP,kkM);vFace=aFace;vSurf=aSurf;vTint=aTint;if(aSurf.x>7.5&&aSurf.x<8.5)vFace.y+=uRoll;\nif(kkHw>0.0)transformed=kkHead*(transformed-vec3(0.0,1.27,0.0))+vec3(0.0,1.27,0.0);\n#ifdef KK_PARTS\ntransformed=(kkPart()*vec4(transformed,1.0)).xyz;\n#endif')
      .replace('#include <beginnormal_vertex>','#include <beginnormal_vertex>\nfloat kkM=kkMorph();if(kkM>0.0)objectNormal=normalize(mix(objectNormal,aLowN,kkM)+vec3(0.0,1e-5,0.0));\nfloat kkHw=kkHeadW(position);mat3 kkHead=mat3(1.0);if(kkHw>0.0){kkHead=kkTurn(uLook*kkHw);objectNormal=kkHead*objectNormal;}\n#ifdef KK_PARTS\nobjectNormal=mat3(kkPart())*objectNormal;\n#endif');
    if(u.parts)sh.uniforms.uPart=u.parts;
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>'+PARS)
      .replace('#include <map_fragment>',BODY)
      .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nif(kkH!=0.0||true)normal=kkBump(-vViewPosition,normal,kkH);')
      .replace('#include <lights_phong_fragment>',`#include <lights_phong_fragment>
      {float gl=1.0-clamp(kkRough,0.0,1.0);material.specularShininess=mix(6.0,170.0,gl*gl);material.specularColor=mix(vec3(0.05+0.45*min(kkCoat,1.0)),kc*1.1+0.1,kkMetal)*(0.25+gl*1.1);material.specularStrength=1.0-0.9*min(kkFuzz*2.0,1.0);}`)
      .replace('#include <envmap_fragment>',LIGHT);
  }
  const key=()=>'kkHull';
  /* One Blechling, one mesh (Danielas Wunsch vom 26. Dezember 2026): body, costume, arms, legs, antenna and key used to be
     up to eight meshes, each drawn twice (picture and shadow). Now they share one geometry; aPart says to which joint a
     corner belongs, uPart holds the joints. The joints stay ordinary objects, so game.js and gesture.js turn them as before,
     and the uniform points straight at their matrices. */
  const depthKey=()=>'kkPartDepth';
  function depthCompile(sh){sh.uniforms.uPart=this.userData.parts;sh.vertexShader=PARTS+'\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ntransformed=(kkPart()*vec4(transformed,1.0)).xyz;');}
  function join(list){
    const at={position:3,normal:3,aFace:4,aSurf:3,aTint:3},g=new THREE.BufferGeometry();let n=0,m=0;for(const q of list){n+=q.g.attributes.position.count;m+=q.g.index.count;}
    if(list.every(q=>q.g.attributes.aLowP))at.aLowP=at.aLowN=3;
    for(const k in at){const a=new Float32Array(n*at[k]);let o=0;for(const q of list){a.set(q.g.attributes[k].array,o);o+=q.g.attributes[k].array.length;}g.setAttribute(k,new THREE.BufferAttribute(a,at[k]));}
    const id=new Float32Array(n),ix=new (n>65535?Uint32Array:Uint16Array)(m);let o=0,p=0;
    for(const q of list){const c=q.g.attributes.position.count,I=q.g.index.array;id.fill(q.j,o,o+c);for(let i=0;i<I.length;i++)ix[p++]=I[i]+o;o+=c;}
    g.setAttribute('aPart',new THREE.BufferAttribute(id,1));g.setIndex(new THREE.BufferAttribute(ix,1));
    g.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.15,0),1.75);g.boundingBox=new THREE.Box3(new THREE.Vector3(-1,-0.1,-1),new THREE.Vector3(1,2.6,1));   // arms up, hat on
    g.userData.kkHull=g.userData.kkRound=true;return g;
  }
  HULL.pack=function(b){
    {const k=new THREE.Object3D();k.position.copy(b.key.position);k.add(b.key);b.key.position.set(0,0,0);b.g.add(k);b.key=k;}   // the key becomes a joint, too
    const joints=[null,b.legs[0],b.legs[1],b.arms[0],b.arms[1],b.antP,b.key],list=[],old=[];
    const take=(o,j)=>{if(o.isMesh&&o.visible&&o.material===b.paint&&o.geometry.userData.kkHull){list.push({g:o.geometry,j});old.push(o);}};
    for(const o of b.g.children)take(o,0);
    joints.forEach((o,j)=>{if(o&&o.visible)for(const c of o.children)take(c,j);});
    if(list.length<2)return b;
    for(const q of list)MODEL.low(q.g);
    const name='pack'+list.map(q=>q.j+':'+(q.g.userData.kkId||(q.g.userData.kkId=++packN))).join(',');
    const geo=MODEL.get(name,()=>join(list));geo.userData.build=()=>join(list.map(q=>({g:MODEL.low(q.g),j:q.j})));
    const parts={value:joints.map(o=>o?o.matrix:new THREE.Matrix4())},m=new THREE.Mesh(geo,b.paint);
    for(const o of old)o.parent.remove(o);
    b.paint.userData.kkU.parts=parts;b.paint.defines=Object.assign({},b.paint.defines,{KK_PARTS:''});
    const dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking});dm.userData.parts=parts;dm.onBeforeCompile=depthCompile;dm.customProgramCacheKey=depthKey;
    m.customDepthMaterial=dm;m.castShadow=m.receiveShadow=true;b.g.add(m);b.mesh=m;return b;   // added last: the joints are up to date when it is drawn
  };
  /* A material for a whole model. Every unit gets its own (its damage, its flash, its tracks); the program is shared. */
  HULL.mat=function(color,o){
    o=o||{};const m=new THREE.MeshPhongMaterial({color,emissive:0x000000,reflectivity:1,combine:THREE.MixOperation});
    m.userData={kkHull:true,kkEnv:true,kkTags:['coat'],kkU:{dmg:{value:0},id:{value:Math.random()},sym:{value:o.sym||0},glow:{value:o.glow||0},roll:{value:0},look:{value:new THREE.Vector3()},near:{value:o.near||0}}};
    m.onBeforeCompile=compile;m.customProgramCacheKey=key;m.envMap=HULL.env.value;m.reflectivity=HULL.refl||1;
    if(o.keep)HULL.all.add(m);return m;
  };
  // the sky reflection comes from look.js, which loads later
  HULL.setEnv=t=>{HULL.env.value=t;for(const m of HULL.all){m.envMap=t;m.needsUpdate=true;}};
  HULL.setShine=k=>{if(HULL.refl===k)return;HULL.refl=k;for(const m of HULL.all)m.reflectivity=k;if(typeof units!=='undefined')for(const u of units)if(u.bot&&u.bot.paint)u.bot.paint.reflectivity=k;};

  /* ---------- Building blocks. Each returns {p,n,f,i}: positions, normals, face data, triangles ---------- */
  const FAR=60;let low=false;   // low: the same model with fewer triangles, for units further away
  HULL.coarse=fn=>{low=true;try{return fn();}finally{low=false;}};
  function weld(p,i){   // normals weighted by area: large faces stay flat, the bevel between them turns smoothly
    const map=new Map(),id=[],acc=[],a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
    for(let k=0;k<p.length/3;k++){const s=(p[k*3]*2e3|0)+','+(p[k*3+1]*2e3|0)+','+(p[k*3+2]*2e3|0);if(!map.has(s)){map.set(s,acc.length);acc.push(new THREE.Vector3());}id.push(map.get(s));}
    for(let t=0;t<i.length;t+=3){a.fromArray(p,i[t]*3);b.fromArray(p,i[t+1]*3).sub(a);c.fromArray(p,i[t+2]*3).sub(a);b.cross(c);for(let k=0;k<3;k++)acc[id[i[t+k]]].add(b);}
    const n=[];for(const j of id){const v=acc[j];const l=v.length()||1;n.push(v.x/l,v.y/l,v.z/l);}return n;
  }
  const BX={};
  /* Where each corner of a fine part lies on its coarse twin: up to four corners of the twin and their shares (HULL.morph).
     Both come from the same grid, only with fewer lines, so the place is known exactly. */
  const lin=(i,n,m)=>{const t=i/n*m,q=Math.round(t);if(Math.abs(t-q)<=0.5*m/n+1e-6)return [q,q,0];const a=Math.floor(t);return [a,a+1,t-a];};
  const gridMap=(na,nb,ma,mb)=>{const o=[];for(let a=0;a<=na;a++)for(let b=0;b<=nb;b++)o.push(four(lin(a,na,ma),lin(b,nb,mb),0,mb+1));return o;};
  const four=(A,B,o,w)=>[o+A[0]*w+B[0],o+A[0]*w+B[1],o+A[1]*w+B[0],o+A[1]*w+B[1],(1-A[2])*(1-B[2]),(1-A[2])*B[2],A[2]*(1-B[2]),A[2]*B[2]];
  // box with a bevel r (0: sharp); fn(v) may bend the corners afterwards (tapered or sloped shapes)
  BX.box=function(w,h,d,r,fn){
    if(r&&(Math.max(w,h,d)<0.1||low))r=0;
    const g=r?3:1,G0=new THREE.BoxGeometry(1,1,1,g,g,g),P=G0.attributes.position,hs=[w/2,h/2,d/2],p=[],n=[],f=[],i=Array.from(G0.index.array),per=(g+1)*(g+1),map=r?[]:undefined,v=new THREE.Vector3();
    const mp=(x,a)=>!r?x*2*a:x<-0.4?-a:x<0?-(a-r):x<0.4?a-r:a;
    for(let k=0;k<P.count;k++){
      const s=Math.floor(k/per),ax=s>>1,q=[mp(P.getX(k),hs[0]),mp(P.getY(k),hs[1]),mp(P.getZ(k),hs[2])],uA=ax===0?2:0,vA=ax===1?2:1;
      f.push(q[uA],q[vA],hs[uA],hs[vA]);
      if(r){const e=k%per,t=(j,h)=>[0,1,[0,r/(2*h),1-r/(2*h),1][j]];map.push(four(t(Math.floor(e/4),hs[ax===1?2:1]),t(e%4,hs[ax===0?2:0]),s*4,2));}
      if(r){const inn=q.map((x,j)=>Math.max(-(hs[j]-r),Math.min(hs[j]-r,x)));let l=0;for(let j=0;j<3;j++)l+=(q[j]-inn[j])**2;l=Math.sqrt(l)||1;
        const e=[0,1,2].map(j=>(q[j]-inn[j])/l);n.push(...e);for(let j=0;j<3;j++)q[j]=inn[j]+e[j]*r;}
      else n.push(ax===0?(s%2?-1:1):0,ax===1?(s%2?-1:1):0,ax===2?(s%2?-1:1):0);
      if(fn){v.set(...q);fn(v);p.push(v.x,v.y,v.z);}else p.push(...q);
    }
    G0.dispose();
    if(fn){if(r)return {p,n:weld(p,i),f,i,map};const nn=[];const a=new THREE.Vector3(),b=new THREE.Vector3(),c=new THREE.Vector3();
      for(let s=0;s<6;s++){a.fromArray(p,s*12);b.fromArray(p,s*12+6).sub(a);c.fromArray(p,s*12+3).sub(a);b.cross(c).normalize();for(let k=0;k<4;k++)nn.push(b.x,b.y,b.z);}return {p,n:nn,f,i};}
    return {p,n,f,i,map};
  };
  // a profile [[radius,y],…] turned around the y axis; corners sharper than about 40 degrees stay sharp
  BX.lathe=function(prof,seg,smooth){
    const seg0=seg,segL=Math.max(5,Math.round(seg*0.5)),thin=smooth&&prof.length>8;
    if(low){seg=segL;if(smooth&&prof.length>8)prof=prof.filter((q,k)=>k%2===0||k===prof.length-1);}
    const runs=[],lim=Math.cos(smooth?1.4:0.7);let cur=[prof[0]],pd=null;
    for(let k=1;k<prof.length;k++){const a=prof[k-1],b=prof[k],l=Math.hypot(b[0]-a[0],b[1]-a[1])||1e-6,dr=[(b[0]-a[0])/l,(b[1]-a[1])/l];
      if(pd&&pd[0]*dr[0]+pd[1]*dr[1]<lim){runs.push(cur);cur=[a];}cur.push(b);pd=dr;}
    runs.push(cur);
    const p=[],n=[],f=[],i=[];
    for(const R of runs){
      const s=[0],m=R.length;for(let k=1;k<m;k++)s.push(s[k-1]+Math.hypot(R[k][0]-R[k-1][0],R[k][1]-R[k-1][1]));
      const L=s[m-1],z0=R[0][0]<1e-4,z1=R[m-1][0]<1e-4,hv=z0||z1?FAR:L/2,off=z0&&z1?0:z0?FAR-L:z1?-FAR:-L/2,b0=p.length/3;
      const nr=R.map((q,k)=>{let x=0,y=0;for(const j of [k,k+1])if(j>0&&j<m){const l=(s[j]-s[j-1])||1e-6;x+=(R[j][1]-R[j-1][1])/l;y-=(R[j][0]-R[j-1][0])/l;}const l=Math.hypot(x,y)||1;return [x/l,y/l];});
      const rm=Math.max(...R.map(q=>q[0]));
      for(let j=0;j<=seg;j++){const a=j/seg*TAU,sn=Math.sin(a),cs=Math.cos(a);
        for(let k=0;k<m;k++){p.push(sn*R[k][0],R[k][1],cs*R[k][0]);n.push(sn*nr[k][0],nr[k][1],cs*nr[k][0]);f.push((a-Math.PI)*rm,s[k]+off,FAR,hv);}}
      for(let j=0;j<seg;j++)for(let k=0;k<m-1;k++){const a=b0+j*m+k,b=a+m;if(R[k][0]>1e-4)i.push(a,b,a+1);if(R[k+1][0]>1e-4)i.push(b,b+1,a+1);}
    }
    if(low||thin&&runs.length>1)return {p,n,f,i};
    const map=[];let c0=0;
    for(const R of runs){const m=R.length,M=thin?Math.floor((m-1)/2)+1+((m-1)%2):m,kk=k=>!thin?[k,k,0]:k===m-1?[M-1,M-1,0]:k%2===0?[k/2,k/2,0]:[(k-1)/2,(k+1)/2,0.5];
      for(let j=0;j<=seg0;j++)for(let k=0;k<m;k++)map.push(four(lin(j,seg0,segL),kk(k),c0,M));c0+=M*(segL+1);}
    return {p,n,f,i,map};
  };
  BX.cyl=function(r0,r1,h,seg,b){b=b===undefined?Math.min(r0,r1,h)*0.12:b;
    return BX.lathe(b?[[0,-h/2],[r0-b,-h/2],[r0,-h/2+b],[r1,h/2-b],[r1-b,h/2],[0,h/2]]:[[0,-h/2],[r0,-h/2],[r1,h/2],[0,h/2]],seg||12);};
  BX.pipe=(r,ri,h,seg)=>BX.lathe([[ri,-h/2],[r,-h/2],[r,h/2],[ri,h/2],[ri*0.98,-h/2]],seg||12);   // open tube: you can look into it
  // ball or dome: from the polar angle a0 (0: top) to a1 (PI: bottom)
  BX.ball=function(r,seg,a0,a1){a0=a0||0;a1=a1||Math.PI;const k=Math.max(3,Math.round((seg||10)*0.5*(a1-a0)/Math.PI)),P=[];
    for(let j=k;j>=0;j--){const a=a0+(a1-a0)*j/k;P.push([Math.max(0,Math.sin(a)*r),Math.cos(a)*r]);}return BX.lathe(P,seg||10,true);};
  // a side view (points [z,y]) pulled along x, with a bevel b; loop: surface pattern runs around the outside (tracks)
  BX.prism=function(poly,w,b,loop){
    let A=0;const N=poly.length;for(let k=0;k<N;k++){const a=poly[k],c=poly[(k+1)%N];A+=a[0]*c[1]-c[0]*a[1];}
    if(A<0)poly=poly.slice().reverse();b=b||0;
    const en=[],el=[];for(let k=0;k<N;k++){const a=poly[k],c=poly[(k+1)%N],l=Math.hypot(c[0]-a[0],c[1]-a[1]);el.push(l);en.push([(c[1]-a[1])/l,-(c[0]-a[0])/l]);}
    const vn=(k,e)=>{const a=en[e],o=e===k?en[(k+N-1)%N]:en[(e+1)%N],dt=a[0]*o[0]+a[1]*o[1];if(dt<0.72)return a;const x=a[0]+o[0],y=a[1]+o[1],l=Math.hypot(x,y);return [x/l,y/l];};
    const p=[],n=[],f=[],i=[],hw=w/2;let cum=0;
    const quad=(P,Nn,F)=>{const o=p.length/3;for(let k=0;k<4;k++){p.push(...P[k]);n.push(...Nn[k]);f.push(...F[k]);}i.push(o,o+1,o+2,o,o+2,o+3);};
    const ins=poly.map((q,k)=>{const a=en[(k+N-1)%N],c=en[k],d=1+a[0]*c[0]+a[1]*c[1];return [q[0]-b*(a[0]+c[0])/Math.max(0.35,d),q[1]-b*(a[1]+c[1])/Math.max(0.35,d)];});
    for(let k=0;k<N;k++){
      const a=poly[k],c=poly[(k+1)%N],na=vn(k,k),nc=vn((k+1)%N===0?N:k+1,k),l=el[k],x=hw-b,v0=loop?cum:-l/2,v1=v0+l,hv=loop?FAR*9:l/2;cum+=l;
      quad([[-x,a[1],a[0]],[x,a[1],a[0]],[x,c[1],c[0]],[-x,c[1],c[0]]],[[0,na[1],na[0]],[0,na[1],na[0]],[0,nc[1],nc[0]],[0,nc[1],nc[0]]],[[-x,v0,hw,hv],[x,v0,hw,hv],[x,v1,hw,hv],[-x,v1,hw,hv]]);
      if(b)for(const s of [-1,1]){const ia=ins[k],ic=ins[(k+1)%N],q=0.707,E=[0,0,0.012,0.012];
        quad([[s*x,a[1],a[0]],[s*hw,ia[1],ia[0]],[s*hw,ic[1],ic[0]],[s*x,c[1],c[0]]],[[s*q,na[1]*q,na[0]*q],[s*q,na[1]*q,na[0]*q],[s*q,nc[1]*q,nc[0]*q],[s*q,nc[1]*q,nc[0]*q]],[E,E,E,E]);}
    }
    const tri=THREE.ShapeUtils.triangulateShape(ins.map(q=>new THREE.Vector2(q[0],q[1])),[]);
    for(const s of [-1,1]){const o=p.length/3;for(const q of ins){p.push(s*hw,q[1],q[0]);n.push(s,0,0);f.push(q[0],q[1],FAR,FAR);}for(const t of tri)i.push(o+t[0],o+t[1],o+t[2]);}
    return {p,n,f,i};
  };
  BX.geo=function(g,k){const P=g.attributes.position,N=g.attributes.normal,U=g.attributes.uv,f=[];for(let j=0;j<P.count;j++)f.push(U.getX(j)*k[0],U.getY(j)*k[1],FAR,FAR);
    const r={p:Array.from(P.array),n:Array.from(N.array),f,i:Array.from(g.index.array)};g.dispose();return r;};
  BX.tube=function(pts,r,seg,n,closed){const n0=n||pts.length*3,nL=Math.max(3,Math.round(n0*0.4)),map=low?undefined:gridMap(n0,seg||6,nL,4);if(low){seg=4;n=nL;}const c=new THREE.CatmullRomCurve3(pts.map(q=>new THREE.Vector3(...q)),!!closed,'catmullrom',0.4);return Object.assign(BX.geo(new THREE.TubeGeometry(c,n||pts.length*3,r,seg||6,!!closed),[c.getLength(),TAU*r]),{map});};
  BX.torus=(R,r,a,b,arc)=>Object.assign(BX.geo(new THREE.TorusGeometry(R,r,low?4:a||6,low?8:b||16,arc||TAU),[TAU*r,(arc||TAU)*R].reverse()),{map:low?undefined:gridMap(a||6,b||16,4,8)});

  // moves every corner of a part and works out the light again
  HULL.bend=(b,fn)=>{const v=new THREE.Vector3(),p=b.p.slice();for(let k=0;k<p.length;k+=3){v.set(p[k],p[k+1],p[k+2]);fn(v);p[k]=v.x;p[k+1]=v.y;p[k+2]=v.z;}
    const n=weld(p,b.i);let s=0;for(let k=0;k<n.length;k++)s+=n[k]*b.n[k];if(s<0)for(let k=0;k<n.length;k++)n[k]=-n[k];return {p,n,f:b.f,i:b.i,map:b.map};};
  /* Collects parts into one geometry: new Hull(h).add(part, kind, colour, x, y, z, rx, ry, rz, scale) */
  class Hull{
    constructor(h){this.h=h||0;this.parts=[];this.p=[];this.n=[];this.f=[];this.s=[];this.t=[];this.i=[];this.k=0;this.base=new THREE.Matrix4();}
    at(x,y,z,rx,ry,rz){this.base.makeRotationFromEuler(new THREE.Euler(rx||0,ry||0,rz||0)).setPosition(x||0,y||0,z||0);return this;}
    add(b,kind,col,x,y,z,rx,ry,rz,sc){
      ++this.k;
      if(low){let q=0;for(const v of b.p)q=Math.max(q,Math.abs(v));if(q<0.035)return this;}   // bolts and rounds are smaller than a pixel from there
      const m=new THREE.Matrix4().compose(new THREE.Vector3(x||0,y||0,z||0),new THREE.Quaternion().setFromEuler(new THREE.Euler(rx||0,ry||0,rz||0)),sc?new THREE.Vector3(...(Array.isArray(sc)?sc:[sc,sc,sc])):new THREE.Vector3(1,1,1)).premultiply(this.base);
      const nm=new THREE.Matrix3().getNormalMatrix(m),v=new THREE.Vector3(),c=new THREE.Color(col===undefined||col===null?0xffffff:col),o=this.p.length/3,i0=this.i.length,hs=(this.k*0.6180339)%1,A=new THREE.Vector3(),B=new THREE.Vector3(),C=new THREE.Vector3();
      for(let j=0;j<b.p.length/3;j++){v.fromArray(b.p,j*3).applyMatrix4(m);this.p.push(v.x,v.y,v.z);this.s.push(kind,hs,v.y+this.h);v.fromArray(b.n,j*3).applyMatrix3(nm).normalize();this.n.push(v.x,v.y,v.z);this.t.push(c.r,c.g,c.b);}
      for(const q of b.f)this.f.push(q);
      for(let j=0;j<b.i.length;j+=3){let a=o+b.i[j],d=o+b.i[j+1],e=o+b.i[j+2];A.fromArray(this.p,a*3);B.fromArray(this.p,d*3).sub(A);C.fromArray(this.p,e*3).sub(A);B.cross(C);if(B.lengthSq()<1e-14)continue;
        v.fromArray(this.n,a*3);A.fromArray(this.n,d*3);v.add(A);A.fromArray(this.n,e*3);v.add(A);if(B.dot(v)<0){const t=d;d=e;e=t;}this.i.push(a,d,e);}
      this.parts.push([this.k,o,this.p.length/3,b.map]);return this;
    }
    // the same part on both sides (mirrored in x)
    both(b,kind,col,x,y,z,rx,ry,rz,sc){this.add(b,kind,col,x,y,z,rx,ry,rz,sc);return this.add(b,kind,col,-x,y,z,rx,-(ry||0),-(rz||0),sc);}
    build(){
      const g=new THREE.BufferGeometry(),A=(n,a,k)=>g.setAttribute(n,new THREE.BufferAttribute(new Float32Array(a),k));
      A('position',this.p,3);A('normal',this.n,3);A('aFace',this.f,4);A('aSurf',this.s,3);A('aTint',this.t,3);g.setIndex(this.i);g.computeBoundingSphere();g.computeBoundingBox();g.userData.kkHull=g.userData.kkRound=true;g.userData.parts=this.parts;return g;
    }
  }
  /* Soft change of detail (Danielas Wunsch vom 26. Dezember 2026: nichts soll aufploppen). The fine and the coarse model
     come from the same recipe, so part number k means the same in both. Every corner of the fine model knows where it
     lies on the coarse one (aLowP, aLowN; map in the building blocks above). On the way out the vertex shader slides the
     corners there; when the models are swapped they already have the same shape. Tiny bolts shrink to a point. */
  HULL.morph=function(g,l){
    const a=g.userData.parts,b=l.userData.parts;if(!a||!b||g.attributes.aLowP)return;
    const P=g.attributes.position.array,Q=l.attributes.position.array,M=l.attributes.normal.array,op=new Float32Array(P),on=new Float32Array(g.attributes.normal.array),by=new Map();for(const q of b)by.set(q[0],q);
    for(const [k,v0,v1,map] of a){
      const q=by.get(k);
      if(!q){let x=0,y=0,z=0;for(let v=v0;v<v1;v++){x+=P[v*3];y+=P[v*3+1];z+=P[v*3+2];}const n=v1-v0;for(let v=v0;v<v1;v++){op[v*3]=x/n;op[v*3+1]=y/n;op[v*3+2]=z/n;}continue;}
      if(!map){if(q[2]-q[1]!==v1-v0)HULL.lost=(HULL.lost||0)+1;continue;}   // no twin with fewer corners: nothing changes (lost: a recipe without a map, see the test)
      const o=q[1],n=q[2]-q[1];
      for(let v=v0;v<v1;v++){const e=map[v-v0];if(e[3]>=n){HULL.lost=(HULL.lost||0)+1;break;}
        let L=0;for(let c=0;c<3;c++){let x=0,y=0;for(let h=0;h<4;h++){const w=e[h+4];if(w){x+=w*Q[(o+e[h])*3+c];y+=w*M[(o+e[h])*3+c];}}op[v*3+c]=x;on[v*3+c]=y;L+=y*y;}
        L=Math.sqrt(L)||1;for(let c=0;c<3;c++)on[v*3+c]/=L;}
    }
    g.setAttribute('aLowP',new THREE.BufferAttribute(op,3));g.setAttribute('aLowN',new THREE.BufferAttribute(on,3));
  };
  HULL.Hull=Hull;HULL.B=BX;
})();
