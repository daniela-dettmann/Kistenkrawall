/* Kistenkrawall: kleine Tiere je Karte (Grafik Paket B). Nur zum Anschauen: niemand stößt an sie, Schüsse treffen sie
   nicht, und jedes Gerät lässt seine eigenen laufen. Kommt jemand näher oder knallt es, bringen sie sich in Sicherheit
   und kommen später wieder.
   Insel: Krebse, Frösche, Fische, Glühwürmchen · Dschungel: Frösche, Fische, Eidechsen, Glühwürmchen · Wüste: Eidechsen,
   Frösche an den Oasen · Vulkan: Feuersalamander, Krebse · Gebirge: Schneehasen · Insel im Schnee: Schneehasen, Fische ·
   Stadt, Flughafen, Weihnachtsmarkt: Tauben · Mond: keine.
   Je Art ein Zeichenvorgang (InstancedMesh); Beine, Flügel und Schwänze bewegt der Shader. Nur auf „Hoch“. */
'use strict';
const ANIMALS={kinds:{},list:[],meshes:[],glow:null,fled:0,jumps:0,step(){},draw(){}};
(function(){
  if(MOON)return;
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),WY=-1.65;

  /* ---------- Bodies: simple shapes joined into one mesh. aPart: kind of movement, its offset ----------
     1 leg swings · 2 wing beats · 3 body winds from side to side · 4 head nods */
  function body(parts){
    const p=[],n=[],c=[],a=[],col=new THREE.Color(),m=new THREE.Matrix4(),q=new THREE.Quaternion();
    for(const [g0,color,pos,rot,scale,kind,off] of parts){
      const g=g0.index?g0.toNonIndexed():g0.clone();q.setFromEuler(new THREE.Euler(...(rot||[0,0,0])));m.compose(V(...pos),q,V(...(scale||[1,1,1])));g.applyMatrix4(m);
      const P=g.attributes.position,N=g.attributes.normal;col.set(color);
      for(let i=0;i<P.count;i++){p.push(P.getX(i),P.getY(i),P.getZ(i));n.push(N.getX(i),N.getY(i),N.getZ(i));const s=0.82+0.18*N.getY(i);c.push(col.r*s,col.g*s,col.b*s);a.push(kind||0,off||0);}
      g.dispose();
    }
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('aPart',new THREE.Float32BufferAttribute(a,2));return g;
  }
  const ball=new THREE.SphereGeometry(1,8,6),small=new THREE.SphereGeometry(1,5,4),box=new THREE.BoxGeometry(1,1,1),cone=new THREE.ConeGeometry(1,1,6),rod=new THREE.CylinderGeometry(1,0.7,1,4);
  const K=0x15161a,W=0xffffff,two=fn=>[...fn(-1),...fn(1)];
  // a wing: a blade tapering to the tip, seen from both sides and lit like its upper side
  const blade=(function(){const g=new THREE.BufferGeometry();const v=[0,0,0.5, 0.55,0,0.42, 0,0,-0.5, 0.55,0,-0.55, 1,0,-0.35],t=[0,1,2,1,3,2,1,4,3],p=[];for(const i of [...t,...t.slice().reverse()])p.push(v[i*3],v[i*3+1],v[i*3+2]);
    g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(p.map((_,i)=>i%3===1?1:0),3));return g;})();
  const wings=(color,y,z,l,w)=>two(s=>[[blade,color,[s*0.05,y,z],null,[s*l,1,w],2,s]]);
  const BODY={
    krebs:()=>body([[ball,0xd8482a,[0,0.13,0],null,[0.2,0.09,0.15]],[ball,0xf0a070,[0,0.09,0],null,[0.17,0.06,0.13]],
      ...two(s=>[[rod,0xd8482a,[s*0.07,0.23,0.1],null,[0.012,0.09,0.012]],[small,K,[s*0.07,0.29,0.1],null,[0.03,0.03,0.03]],
        [rod,0xc23c22,[s*0.2,0.14,0.14],[0.9,0,s*0.9],[0.03,0.16,0.03]],[ball,0xe85a34,[s*0.25,0.18,0.24],[0.2,s*0.3,0],[0.06,0.05,0.1]],[cone,0xf07a4c,[s*0.22,0.19,0.33],[1.4,0,0],[0.03,0.1,0.03]],
        ...[-0.08,0,0.08].map((z,i)=>[rod,0xc23c22,[s*0.25,0.08,z*1.3-0.03],[0,0,s*0.95],[0.018,0.2,0.018],1,i*2.1+(s>0?1:0)])])]),
    frosch:()=>body([[ball,0x4f9a38,[0,0.12,0],[-0.35,0,0],[0.13,0.1,0.17]],[ball,0xd9dfa0,[0,0.08,0.03],[-0.3,0,0],[0.115,0.075,0.15]],[ball,0x59a83e,[0,0.18,0.12],null,[0.11,0.07,0.1],4],
      ...two(s=>[[small,0x6cbc48,[s*0.07,0.25,0.12],null,[0.042,0.042,0.042],4],[small,K,[s*0.085,0.255,0.14],null,[0.026,0.028,0.026],4],
        [ball,0x458a30,[s*0.14,0.08,-0.07],[0,s*0.5,0],[0.05,0.06,0.12]],[box,0x458a30,[s*0.17,0.015,0.02],[0,s*0.3,0],[0.06,0.02,0.14]],[rod,0x458a30,[s*0.1,0.06,0.13],[0.2,0,s*0.2],[0.022,0.12,0.022]]])]),
    eidechse:(a,b)=>body([[ball,a,[0,0.07,0],null,[0.065,0.045,0.2],3],[ball,a,[0,0.09,0.25],null,[0.055,0.045,0.09],3],[cone,a,[0,0.06,-0.37],[-Math.PI/2,0,0],[0.045,0.42,0.035],3],
      ...[-0.1,0.02,0.14].map(z=>[ball,b,[0,0.108,z],null,[0.035,0.012,0.035],3]),[ball,b,[0,0.075,-0.27],null,[0.034,0.03,0.03],3],
      ...two(s=>[[small,K,[s*0.045,0.115,0.28],null,[0.016,0.016,0.016],3],...[0.12,-0.11].map((z,i)=>[rod,a,[s*0.1,0.045,z],[0,0,s*1.1],[0.018,0.13,0.018],1,(i+(s>0?1:0))*Math.PI])])]),
    hase:()=>body([[ball,0xf4f6fa,[0,0.2,-0.05],null,[0.15,0.16,0.23]],[ball,0xffffff,[0,0.33,0.17],null,[0.1,0.1,0.12],4],[ball,W,[0,0.24,-0.28],null,[0.06,0.06,0.06]],[small,0xf0a0a8,[0,0.33,0.29],null,[0.018,0.015,0.015],4],
      ...two(s=>[[ball,0xeef1f6,[s*0.05,0.5,0.12],[-0.25,0,-s*0.12],[0.03,0.13,0.018],4],[ball,0xf2b8bc,[s*0.05,0.5,0.128],[-0.25,0,-s*0.12],[0.017,0.1,0.016],4],[small,K,[s*0.075,0.36,0.23],null,[0.018,0.022,0.018],4],
        [ball,0xe8ecf3,[s*0.11,0.11,-0.12],null,[0.06,0.1,0.12]],[ball,W,[s*0.1,0.03,-0.02],null,[0.04,0.03,0.12],1,0],[ball,W,[s*0.07,0.05,0.13],null,[0.035,0.07,0.045],1,2.6]])]),
    taube:()=>body([[ball,0x8b94a4,[0,0.17,0],[-0.25,0,0],[0.09,0.09,0.17]],[ball,0x4d7f78,[0,0.25,0.12],[0.5,0,0],[0.055,0.09,0.055],4],[ball,0x7a8496,[0,0.33,0.15],null,[0.05,0.05,0.058],4],[cone,0x3a3a40,[0,0.325,0.225],[Math.PI/2,0,0],[0.016,0.06,0.016],4],
      [box,0x5c6474,[0,0.15,-0.22],[0.15,0,0],[0.09,0.015,0.15]],...wings(0x747e90,0.2,0,0.34,0.17),
      ...two(s=>[[small,0xe87a20,[s*0.042,0.34,0.17],null,[0.011,0.013,0.013],4],[rod,0xd06a58,[s*0.04,0.05,0],null,[0.012,0.1,0.012],1,s>0?Math.PI:0]])]),
    fisch:()=>body([[ball,0xf07a28,[0,0,0.02],null,[0.075,0.11,0.26],3],[ball,0xfff0dc,[0,0.02,0.1],null,[0.078,0.095,0.06],3],[cone,0xf59a48,[0,0,-0.3],[Math.PI/2,0,0],[0.02,0.2,0.13],3],[cone,0xf59a48,[0,0.12,-0.02],[-0.5,0,0],[0.015,0.12,0.08],3],
      ...two(s=>[[small,K,[s*0.06,0.03,0.19],null,[0.018,0.022,0.022],3]])])
  };
  /* One program for all kinds. aLive per animal: phase, how much it moves, wing beat, nod */
  function mat(){
    const m=new THREE.MeshLambertMaterial({vertexColors:true});
    m.onBeforeCompile=sh=>{sh.vertexShader='attribute vec2 aPart;attribute vec4 aLive;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
      {float k=aPart.x,o=aPart.y,ph=aLive.x;
       if(k>0.5&&k<1.5){transformed.z+=sin(ph+o)*aLive.y*0.07;transformed.y+=max(0.0,cos(ph+o))*aLive.y*0.03;}
       else if(k<2.5&&k>1.5){float f=aLive.z,s=abs(position.x),b=sin(ph*1.0)*0.9*f;transformed.x=position.x*mix(0.16,1.0,f)*mix(1.0,cos(b),f)+o*0.05*(1.0-f);transformed.y+=s*sin(b)-(1.0-f)*s*0.12;transformed.z-=(1.0-f)*0.03;}
       else if(k>2.5&&k<3.5)transformed.x+=sin(ph-position.z*9.0)*(0.012+0.05*aLive.y)*smoothstep(0.32,-0.5,position.z);
       else if(k>3.5){transformed.y-=aLive.w*0.16;transformed.z+=aLive.w*0.05;}}`);};
    return m;
  }
  const shared=mat(),D=new THREE.Object3D(),col=new THREE.Color();
  function add(kind,geo,n,tint){
    const im=new THREE.InstancedMesh(geo,shared,n);im.name='kkTier';im.frustumCulled=false;im.receiveShadow=true;im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const live=new THREE.InstancedBufferAttribute(new Float32Array(n*4),4);live.setUsage(THREE.DynamicDrawUsage);geo.setAttribute('aLive',live);
    for(let i=0;i<n;i++)im.setColorAt(i,col.setRGB(1,1,1));im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(im);if(typeof MIRROR!=='undefined')MIRROR.hide(im);const k={kind,im,live,items:[],tint:tint||(()=>col.setRGB(1,1,1))};ANIMALS.kinds[kind]=k;ANIMALS.meshes.push(im);return k;
  }

  /* ---------- Where they may be ---------- */
  const clear=(x,z,m)=>Math.abs(x)<LIM-1&&Math.abs(z)<LIM-1&&urbanFree(x,z,m)&&!obstacles.some(o=>Math.abs(o.x-x)<3+o.r&&Math.hypot(o.x-x,o.z-z)<o.r+m)&&!inPyramid(x,z,m);
  const dry=(x,z)=>JUNGLE?riverDepth(x,z)<-0.9||onJBridge(x,z):VOLCANO?hgtRaw(x,z)>-0.7:URBAN||hgtRaw(x,z)>-1.0||onBridge(x,z);
  const land=(x,z)=>clear(x,z,0.35)&&dry(x,z);
  const firm=(x,z)=>land(x,z)&&!(typeof SNOW!=='undefined'&&SNOW.drifts.some(d=>Math.hypot(d.x-x,d.z-z)<d.r+0.3));   // not inside a snowdrift
  const noBase=(x,z)=>!BASES.some(b=>Math.hypot(x-b.x,z-b.z)<8);
  const wet=(x,z)=>DESERT?Math.max(...URB.ponds.map(p=>p.r-Math.hypot(x-p.x,z-p.z))):typeof WATER!=='undefined'&&WATER.dist?WATER.dist.at(x,z):0;   // metres into the water
  const seat=(x,z)=>DESERT?hgt(x,z):Math.max(hgtRaw(x,z),WY+0.02);
  const RULE={   // may stand here at home
    krebs:(x,z)=>{const h=hgtRaw(x,z);return h>-1.35&&h<-0.55&&!onBridge(x,z)&&(!VOLCANO||Math.abs(z)>BANK+5)&&Math.abs(x)<LIM+3&&Math.abs(z)<LIM+3;},
    frosch:(x,z)=>{if(DESERT){const w=wet(x,z);return w<-0.05&&w>-0.55;}const h=hgtRaw(x,z);return h>-1.48&&h<-1.12&&!onBridge(x,z)&&!onJBridge(x,z,0.4)&&Math.abs(x)<LIM&&Math.abs(z)<LIM&&(JUNGLE||islandE(x,z)>1.1);},
    eidechse:(x,z)=>land(x,z)&&noBase(x,z),hase:(x,z)=>firm(x,z)&&noBase(x,z)&&(!MOUNTAIN||Math.abs(z)>BANK+1),taube:(x,z)=>land(x,z)&&Math.abs(x)<44&&Math.abs(z)<44,
    fisch:(x,z)=>wet(x,z)>1.3&&Math.abs(x)<LIM-2&&Math.abs(z)<(JUNGLE?LIM-2:9)
  };
  const threat=(x,z,r)=>{let b=null,bd=r;for(const u of units){if(!u.alive||u.kind==='turm')continue;const d=Math.hypot(u.x-x,u.z-z)-(isVeh(u)?1.5:0);if(d<bd){bd=d;b=u;}}
    if(noise.t>0){const d=Math.hypot(noise.x-x,noise.z-z);if(d<13&&d*0.5<bd)b=noise;}return b;};
  const noise={x:0,z:0,t:0};
  const wave=(x,z)=>{const t=timeU.value;return WY+Math.sin(x*0.15+t)*0.12+Math.cos(-z*0.2+t*1.3)*0.10;};   // the surface as world.js moves it
  function home(kind,safe){for(let i=0;i<900;i++){const s=kind==='krebs'||kind==='fisch'?LIM+2:LIM-2;let x=rand(-s,s),z=rand(-s,s);
      if(kind==='krebs'&&!VOLCANO&&i%3)z=rand(-9,9);if(kind==='fisch'&&!JUNGLE)z=rand(-6,6);if(kind==='frosch'&&!JUNGLE&&!DESERT)z=rand(-8,8);
      if(kind==='frosch'&&DESERT){const p=pick(URB.ponds),a=Math.random()*TAU;x=p.x+Math.cos(a)*(p.r+0.3);z=p.z+Math.sin(a)*(p.r+0.3);}
      if(RULE[kind](x,z)&&!(safe&&threat(x,z,safe)))return {x,z};}return null;}
  // the way to the water from a bank
  function toWater(x,z){let a=0,b=-9;for(let i=0;i<12;i++){const t=i/12*TAU,w=wet(x+Math.cos(t)*1.5,z+Math.sin(t)*1.5);if(w>b){b=w;a=t;}}return b>0.3?{x:Math.cos(a),z:Math.sin(a)}:null;}

  const FAR=JUNGLE?34:48;
  const FEAR={krebs:4.2,frosch:3.6,eidechse:4.8,hase:8.5,taube:4.6,fisch:3.5};
  const animal=(k,p)=>({k:k.kind,x:p.x,z:p.z,y:0,h:rand(0,TAU),hx:p.x,hz:p.z,st:'ruhe',t:rand(0.5,5),ph:rand(0,9),mv:0,fly:0,nod:0,size:1,pitch:0,s:rand(0.85,1.2)});
  function populate(k,n,group){let p=null;for(let i=0;i<n;i++){if(!group||i%group===0)p=home(k.kind);if(!p)break;
      let q=p;if(group&&i%group)for(let j=0;j<20;j++){const x=p.x+rand(-1.8,1.8),z=p.z+rand(-1.8,1.8);if(RULE[k.kind](x,z)){q={x,z};break;}}
      const a=animal(k,q);a.col=k.tint(i).clone();a.group=group?Math.floor(i/group):i;k.items.push(a);ANIMALS.list.push(a);}}
  const turn=(a,to,k)=>{const d=Math.atan2(Math.sin(to-a.h),Math.cos(to-a.h));a.h+=clamp(d,-k,k);};
  // a step ahead; false if the way is blocked
  function step(a,dir,v,dt,ok){const x=a.x+Math.sin(dir)*v*dt,z=a.z+Math.cos(dir)*v*dt;if(!ok(x+Math.sin(dir)*0.25,z+Math.cos(dir)*0.25))return false;a.x=x;a.z=z;return true;}
  // away from the threat, but only where there is ground to run on
  function escape(a,t,ok,len){const w=Math.atan2(a.x-t.x,a.z-t.z);for(const o of [0,0.5,-0.5,1,-1,1.5,-1.5])if(ok(a.x+Math.sin(w+o)*len,a.z+Math.cos(w+o)*len)&&ok(a.x+Math.sin(w+o)*len*0.5,a.z+Math.cos(w+o)*len*0.5))return w+o;return null;}
  function vanish(a,lo,hi){a.st='weg';a.t=rand(lo,hi);}
  function comeBack(a,dt,fear){a.size=Math.max(0,a.size-dt*4);if((a.t-=dt)<=0){const p=home(a.k,fear*2);if(p){a.x=a.hx=p.x;a.z=a.hz=p.z;a.h=rand(0,TAU);a.st='ruhe';a.t=rand(1,5);a.fly=0;a.pitch=0;}else a.t=3;}}
  const crabOk=(x,z)=>{const h=hgtRaw(x,z);return h>-1.75&&h<-0.35;};

  const DO={
    krebs(a,dt,t){
      a.y=Math.max(hgtRaw(a.x,a.z),WY-0.1);
      if(t&&a.st!=='flucht'){a.st='flucht';a.t=1.5;a.dir=escape(a,t,crabOk,1.2);ANIMALS.fled++;}
      if(a.st==='flucht'){a.mv=1;a.ph+=dt*34;if(a.dir!==null&&step(a,a.dir,2.7,dt,crabOk))turn(a,a.dir+Math.PI/2,dt*14);else a.t-=dt*2;   // crabs run sideways
        if((a.t-=dt)<=0){vanish(a,8,15);puffs(a.x,a.y+0.1,a.z,2,VOLCANO?0x4a4442:0xd8c08c,{size:.22,spread:.5,up:.3,life:.5,op:.7});}}
      else if(a.st==='lauf'){a.mv=0.7;a.ph+=dt*15;if(!step(a,a.dir,0.55,dt,crabOk)||(a.t-=dt)<=0){a.st='ruhe';a.t=rand(1,5);}turn(a,a.dir+Math.PI/2,dt*6);}
      else{a.mv=0;if((a.t-=dt)<=0){a.dir=Math.hypot(a.x-a.hx,a.z-a.hz)>1.8?Math.atan2(a.hx-a.x,a.hz-a.z):rand(0,TAU);a.st='lauf';a.t=rand(0.6,1.8);}}
    },
    eidechse(a,dt,t){
      a.y=hgt(a.x,a.z);
      if(t&&a.st!=='flucht'){a.dir=escape(a,t,land,2.6);ANIMALS.fled++;if(a.dir===null){vanish(a,6,12);return;}a.st='flucht';a.t=rand(0.5,0.9);}
      if(a.st==='flucht'){a.mv=1;a.ph+=dt*32;turn(a,a.dir,dt*16);if(!step(a,a.dir,6.2,dt,land)||(a.t-=dt)<=0){a.st='ruhe';a.t=rand(2,6);a.hx=a.x;a.hz=a.z;}}
      else if(a.st==='lauf'){a.mv=0.7;a.ph+=dt*17;turn(a,a.dir,dt*7);if(!step(a,a.h,1.3,dt,land)||(a.t-=dt)<=0){a.st='ruhe';a.t=rand(2,8);}}
      else{a.mv=0;a.ph+=dt*1.2;if((a.t-=dt)<=0){a.dir=Math.hypot(a.x-a.hx,a.z-a.hz)>5?Math.atan2(a.hx-a.x,a.hz-a.z):rand(0,TAU);a.st='lauf';a.t=rand(0.3,1);}}
    },
    hase(a,dt,t){
      const hop=(v,every)=>{a.ph+=dt*TAU/every;const f=(a.ph/TAU)%1,air=Math.sin(Math.min(1,f/0.72)*Math.PI);a.y=hgt(a.x,a.z)+Math.max(0,air)*0.055*v;a.pitch=f<0.72?-Math.cos(f/0.72*Math.PI)*0.35:0;a.mv=0.9;return f<0.72?step(a,a.h,v,dt,firm):true;};
      if(t&&a.st!=='flucht'){a.dir=escape(a,t,firm,3.5);ANIMALS.fled++;if(a.dir===null)a.dir=rand(0,TAU);a.st='flucht';a.t=rand(1.6,2.6);}
      a.nod=0;
      if(a.st==='flucht'){turn(a,a.dir,dt*9);const go=hop(7.2,0.34);if(!go){a.dir+=rand(0.8,2)*(Math.random()<0.5?-1:1);a.t-=0.12;}if((a.t-=dt)<=0){a.st='ruhe';a.t=rand(1.5,4);}}
      else if(a.st==='lauf'){turn(a,a.dir,dt*5);if(!hop(2.2,0.6)||(a.t-=dt)<=0){a.st='ruhe';a.t=rand(2,7);}}
      else{a.y=hgt(a.x,a.z);a.mv=0;a.pitch=0;a.nod=a.t>1.2?0.5+0.5*Math.sin(a.t*7)*(a.t%2<1?1:0):0;if((a.t-=dt)<=0){a.dir=rand(0,TAU);a.st='lauf';a.t=rand(0.6,1.8);}}   // nibbles, sits up, hops on
    },
    frosch(a,dt,t){
      if(a.st==='sprung'){a.t+=dt/0.55;const f=Math.min(1,a.t);a.x=a.sx+a.dx*1.8*f;a.z=a.sz+a.dz*1.8*f;a.y=a.sy+(a.ty-a.sy)*f+Math.sin(f*Math.PI)*0.75;a.pitch=-0.7+f*1.6;
        if(f>=1){splash(a.x,a.z);vanish(a,9,18);a.size=0;}return;}
      a.y=seat(a.x,a.z);a.pitch=0;a.nod=Math.max(0,Math.sin(gameT*3+a.ph))*0.12;
      const quick=t||(a.t-=dt)<=0;if(!quick)return;
      const w=toWater(a.x,a.z);if(!w){vanish(a,4,8);return;}
      if(t){ANIMALS.fled++;}else if(Math.random()<0.7){a.h=rand(0,TAU);a.t=rand(4,10);return;}   // mostly it only turns round
      a.st='sprung';a.t=0;a.sx=a.x;a.sz=a.z;a.sy=a.y;a.dx=w.x;a.dz=w.z;a.ty=DESERT?hgt(a.x,a.z)+0.02:WY-0.1;a.h=Math.atan2(w.x,w.z);ANIMALS.jumps++;
    },
    taube(a,dt,t){
      if(a.st==='flug'){a.t+=dt/a.T;const f=Math.min(1,a.t),e=f*f*(3-2*f);a.x=a.sx+(a.gx-a.sx)*e+a.dz*Math.sin(f*Math.PI)*a.bow;a.z=a.sz+(a.gz-a.sz)*e-a.dx*Math.sin(f*Math.PI)*a.bow;
        a.y=a.sy+(hgt(a.gx,a.gz)-a.sy)*e+Math.sin(Math.pow(f,0.7)*Math.PI)*a.top;turn(a,Math.atan2(a.x-a.px,a.z-a.pz),dt*8);a.px=a.x;a.pz=a.z;
        a.fly=Math.min(1,f*14,(1-f)*14);a.ph+=dt*(f<0.35||f>0.85?26:f%0.2<0.1?20:4);a.mv=0;a.nod=0;a.pitch=-0.25*(1-f*1.6);if(f>=1){a.st='ruhe';a.t=rand(1,4);a.hx=a.x;a.hz=a.z;a.fly=0;a.pitch=0;}return;}
      if(t){ANIMALS.fled++;const G=ANIMALS.kinds.taube;if(!G.goal)G.goal=[];let g=G.goal[a.group];   // the whole flock takes off for the same place, never through a house
        if(!g||gameT-g.at>1.5||gameT<g.at){let p=null;for(let i=0;i<60&&!p;i++){const q=home('taube',9);if(q&&Math.hypot(q.x-a.x,q.z-a.z)>12&&!urbanBlocked(a.x,a.z,q.x,q.z,1.5))p=q;}if(!p)return;g=G.goal[a.group]={x:p.x,z:p.z,at:gameT};
          for(const o of G.items)if(o!==a&&o.group===a.group&&o.st!=='flug')o.up=rand(0.03,0.45);}
        lift(a,g);return;}
      if(a.up>0&&(a.up-=dt)<=0){lift(a,ANIMALS.kinds.taube.goal[a.group]);return;}
      a.y=hgt(a.x,a.z);a.fly=0;
      if(a.st==='lauf'){a.mv=0.8;a.ph+=dt*13;a.nod=0.25+0.25*Math.sin(a.ph);turn(a,a.dir,dt*6);if(!step(a,a.h,0.7,dt,land)||(a.t-=dt)<=0){a.st='ruhe';a.t=rand(0.8,3.5);}}
      else{a.mv=0;a.nod=Math.sin(a.t*2.1+a.ph)>0?Math.max(0,Math.sin(a.t*11)):0;if((a.t-=dt)<=0){a.dir=Math.hypot(a.x-a.hx,a.z-a.hz)>2.5?Math.atan2(a.hx-a.x,a.hz-a.z):rand(0,TAU);a.st='lauf';a.t=rand(0.5,1.8);}}
    },
    fisch(a,dt,t){
      if(a.st==='sprung'){a.t+=dt/0.8;const f=Math.min(1,a.t);a.x=a.sx+a.dx*2.2*f;a.z=a.sz+a.dz*2.2*f;a.y=WY-0.25+Math.sin(f*Math.PI)*1.25;a.pitch=-1.05+f*2.1;a.ph+=dt*22;a.mv=1;
        if(f>=1){splash(a.x,a.z);a.st='ruhe';a.t=rand(8,25);a.pitch=0;}return;}
      const v=t?3:a.v||(a.v=rand(0.5,1)),ok=(x,z)=>wet(x,z)>0.8&&Math.abs(x)<LIM&&Math.abs(z)<LIM;a.pitch=0;a.mv=t?1:0.45;a.ph+=dt*(t?20:7);a.y=wave(a.x,a.z)-(t?0.3:0.13)+Math.sin(gameT*0.5+a.s*40)*0.06;   // back and fin break the surface now and then
      if(t)a.dir=Math.atan2(a.x-t.x,a.z-t.z);else if(a.dir===undefined||Math.random()<dt*0.3)a.dir=a.h+rand(-0.9,0.9);
      turn(a,a.dir,dt*(t?6:1.5));if(!step(a,a.h,v,dt,ok)){let b=-1;for(let i=0;i<10;i++){const q=i/10*TAU,w=wet(a.x+Math.sin(q)*1.4,a.z+Math.cos(q)*1.4);if(w>b){b=w;a.dir=q;}}a.h+=clamp(Math.atan2(Math.sin(a.dir-a.h),Math.cos(a.dir-a.h)),-dt*6,dt*6);}
      if((a.t-=dt)<=0){a.t=rand(10,28);const s=Math.sin(a.h),c=Math.cos(a.h);if(ok(a.x+s*2.6,a.z+c*2.6)&&Math.hypot(a.x-camera.position.x,a.z-camera.position.z)<38){a.st='sprung';a.t=0;a.sx=a.x;a.sz=a.z;a.dx=s;a.dz=c;splash(a.x,a.z);ANIMALS.jumps++;}}
    }
  };
  function lift(a,g){let x=g.x,z=g.z;for(let j=0;j<12;j++){const p=g.x+rand(-1.8,1.8),q=g.z+rand(-1.8,1.8);if(RULE.taube(p,q)){x=p;z=q;break;}}
    const d=Math.hypot(x-a.x,z-a.z)||1;Object.assign(a,{st:'flug',t:0,T:d/rand(7.5,9)+0.9,sx:a.x,sz:a.z,sy:a.y,gx:x,gz:z,px:a.x,pz:a.z,dx:(x-a.x)/d,dz:(z-a.z)/d,bow:rand(-0.7,0.7),top:rand(5,7.5),up:0});}
  function splash(x,z){if(DESERT){puffs(x,hgt(x,z)+0.1,z,2,0xdff4ff,{size:.2,spread:.5,up:.5,life:.4,op:.8});return;}if(window.gfxSplash&&Math.hypot(x-camera.position.x,z-camera.position.z)<45)gfxSplash(x,z,false);}
  const _boom=boom;boom=function(x,z,size){_boom(x,z,size);noise.x=x;noise.z=z;noise.t=0.6;};

  /* ---------- Who lives where ---------- */
  const tone=(...c)=>i=>col.set(c[i%c.length]);
  const snowy=XSNOW&&!URBAN,green=!URBAN&&!MOUNTAIN&&!VOLCANO&&!XSNOW;
  if(green||VOLCANO)populate(add('krebs',BODY.krebs(),12,tone(0xffffff,0xffe0b0,0xffc0a8)),12);
  if(green||JUNGLE||DESERT)populate(add('frosch',BODY.frosch(),DESERT?8:12,JUNGLE?tone(0xffffff,0xff8a50,0x70c0ff,0xffe060):tone(0xffffff,0xe0d890)),DESERT?8:12);
  if(DESERT||JUNGLE||VOLCANO)populate(add('eidechse',VOLCANO?BODY.eidechse(0x25262b,0xffa21e):JUNGLE?BODY.eidechse(0x3f9a4a,0xd8e85a):BODY.eidechse(0xb08a52,0x6e4c2c),14),14);
  if(MOUNTAIN||snowy)populate(add('hase',BODY.hase(),9),9);
  if(CITY||AIRPORT||MARKET)populate(add('taube',BODY.taube(),15,tone(0xffffff,0xd8dce8,0xf4eadc,0xb8c0d0)),15,5);
  if((green||snowy||JUNGLE)&&typeof WATER!=='undefined'&&WATER.dist)populate(add('fisch',BODY.fisch(),14,JUNGLE?tone(0x60c8ff,0xffe050,0xffffff):tone(0xffffff,0xe8f0ff,0xffd0a0)),14);

  /* ---------- Fireflies: warm nights at the river ---------- */
  if(green||JUNGLE){
    const n=JUNGLE?140:70,P=new Float32Array(n*3),C=new Float32Array(n*3),F=[];
    for(let i=0;i<n;i++){let x=0,z=0;for(let j=0;j<40;j++){x=rand(-46,46);z=JUNGLE?rand(-46,46):rand(6,16)*(Math.random()<0.5?-1:1);if(land(x,z)&&(!JUNGLE||riverDepth(x,z)>-7))break;}F.push({x,z,y:rand(0.5,2.2),r:rand(0.6,2.2),a:rand(0,TAU),v:rand(0.25,0.7),b:rand(0,TAU),bs:rand(1.4,2.6)});}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(P,3).setUsage(THREE.DynamicDrawUsage));g.setAttribute('color',new THREE.BufferAttribute(C,3).setUsage(THREE.DynamicDrawUsage));
    const m=new THREE.Points(g,new THREE.PointsMaterial({map:NAT.dotTex,size:0.36,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending}));
    m.material.onBeforeCompile=sh=>{sh.vertexShader=sh.vertexShader.replace('#include <fog_vertex>','#include <fog_vertex>\ngl_PointSize=min(gl_PointSize,scale*0.055);');};   // one right in front of the camera stays small
    m.frustumCulled=false;m.visible=false;m.name='kkLeucht';scene.add(m);if(typeof MIRROR!=='undefined')MIRROR.hide(m);
    ANIMALS.glow={m,step(dt,night){for(let i=0;i<n;i++){const f=F[i];f.a+=f.v*dt;const x=f.x+Math.cos(f.a)*f.r,z=f.z+Math.sin(f.a*1.3)*f.r;P[i*3]=x;P[i*3+1]=hgt(x,z)+f.y+Math.sin(f.a*2.1)*0.3;P[i*3+2]=z;
      const b=Math.pow(Math.max(0,Math.sin(gameT*f.bs+f.b)),2)*night;C[i*3]=0.85*b;C[i*3+1]=1.0*b;C[i*3+2]=0.3*b;}g.attributes.position.needsUpdate=g.attributes.color.needsUpdate=true;}};
  }

  /* ---------- Every frame ---------- */
  // only what is near and not behind the camera goes to the graphics card
  const eye=new THREE.Vector3();
  function draw(){
    const C=camera.position;camera.getWorldDirection(eye);const l=Math.hypot(eye.x,eye.z)||1,ex=eye.x/l,ez=eye.z/l;
    for(const kind in ANIMALS.kinds){const k=ANIMALS.kinds[kind],L=k.live.array;let i=0;
      for(const a of k.items){const dx=a.x-C.x,dz=a.z-C.z,d=Math.hypot(dx,dz);if(d>FAR||a.size<=0||(d>4&&dx*ex+dz*ez<d*0.25))continue;const s=a.s*Math.max(0.0001,a.size)*1.25;D.position.set(a.x,a.y,a.z);D.rotation.set(a.pitch,a.h,0,'YXZ');D.scale.setScalar(s);D.updateMatrix();k.im.setMatrixAt(i,D.matrix);L[i*4]=a.ph;L[i*4+1]=a.mv;L[i*4+2]=a.fly;L[i*4+3]=a.nod;k.im.setColorAt(i,a.col);i++;}
      k.im.count=i;k.im.instanceColor.needsUpdate=true;k.im.instanceMatrix.needsUpdate=true;k.live.needsUpdate=true;}
  }
  ANIMALS.step=function(dt){
    if(noise.t>0)noise.t-=dt;
    for(const a of ANIMALS.list){if(a.st==='weg'){comeBack(a,dt,FEAR[a.k]);continue;}a.size=Math.min(1,a.size+dt*3);DO[a.k](a,dt,a.st==='flug'||a.st==='sprung'?null:threat(a.x,a.z,FEAR[a.k]));}
    draw();
    if(ANIMALS.glow){const night=typeof DN!=='undefined'?DN.night*(1-Math.min(1,DN.wx.s*1.5)):0;ANIMALS.glow.m.visible=night>0.25&&gfxFine();if(ANIMALS.glow.m.visible)ANIMALS.glow.step(dt,night);}
  };
  const _mood=updateMood;updateMood=function(dt){_mood(dt);
    const on=gfxFine();for(const m of ANIMALS.meshes)m.visible=on;if(ANIMALS.glow&&!on)ANIMALS.glow.m.visible=false;
    if(on)ANIMALS.step(dt);
  };
  ANIMALS.draw=draw;draw();
})();
