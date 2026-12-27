/* Kistenkrawall: einfachere Doppelgänger für Spiegelbild und Schatten (Danielas Wunsch vom 27. Dezember 2026: beides
   einfacher rechnen, ohne dass es matschig wirkt; auf starken Geräten abschaltbar; lädt nach shadow.js und mirror.js).
   Das Bild selbst zeichnet weiter die feinen Modelle. Doppelgänger teilen Material und Farben mit dem Original:
   - Ebene 3, nur für die Spiegelkamera („Spiegelbild vereinfachen“): Boden und Hügel am Horizont mit weniger Dreiecken;
     Büsche, Farne und Schilf nur dort, wo Wasser in der Nähe ist. Weiter weg verdeckt das Ufer ihr Spiegelbild ohnehin.
   - Ebene 4, nur für die Schattenkarte („Schatten vereinfachen“): Laub aus halb so vielen, dafür größeren Karten, Farne
     mit halb so vielen Knicken. */
'use strict';
const SLIM={mirror:null,shadow:null,NEAR:7,M:3,S:4,saved:{mirror:0,shadow:0},hide:null,cast:null,build:null,burnt:null};
(function(){
  const tris=(g,n)=>(g.index?g.index.count:g.attributes.position.count)/3*(n||1),PLANT=/^kk(J?Bush|Fern|Leaves|Reed)$/;
  // the same mesh again with another shape; it is only seen by the camera that asks for its layer
  function twin(o,g,layer){
    const m=o.isInstancedMesh?new THREE.InstancedMesh(g,o.material,o.count):new THREE.Mesh(g,o.material);
    if(o.isInstancedMesh){m.instanceMatrix=o.instanceMatrix;m.instanceColor=o.instanceColor;m.count=o.count;}
    o.updateMatrixWorld();m.matrixAutoUpdate=false;m.matrix.copy(o.matrixWorld);m.frustumCulled=o.frustumCulled;m.receiveShadow=o.receiveShadow;m.castShadow=false;m.renderOrder=o.renderOrder;
    if(o.customDepthMaterial)m.customDepthMaterial=o.customDepthMaterial;m.name='kkSlim';m.layers.set(layer);scene.add(m);return m;
  }
  /* ---------- Mirror ---------- */
  // every second line of a regular grid, with the corners of the original
  function halfGrid(g){
    const w=g.parameters.widthSegments,h=g.parameters.heightSegments;if(!w||w%2||h%2)return null;
    const x=[],c=w+1;for(let j=0;j<h;j+=2)for(let i=0;i<w;i+=2){const a=j*c+i,b=a+2*c;x.push(a,b,a+2,b,b+2,a+2);}
    const q=new THREE.BufferGeometry();for(const k in g.attributes)q.setAttribute(k,g.attributes[k]);q.setIndex(x);return q;
  }
  // corners closer together than a cell become one (hills on the horizon)
  function melt(g,cell){
    const P=g.attributes.position,N=g.attributes.normal,C=g.attributes.color,at=new Map(),to=[],sum=[],n=g.index?g.index.count:P.count,x=[];
    for(let i=0;i<P.count;i++){const k=[P.getX(i),P.getY(i),P.getZ(i)].map(v=>Math.round(v/cell)).join();let j=at.get(k);if(j===undefined){at.set(k,j=sum.length);sum.push([0,0,0,0,0,0,0,0,0,0]);}
      to.push(j);const s=sum[j];s[0]++;s[1]+=P.getX(i);s[2]+=P.getY(i);s[3]+=P.getZ(i);if(N){s[4]+=N.getX(i);s[5]+=N.getY(i);s[6]+=N.getZ(i);}if(C){s[7]+=C.getX(i);s[8]+=C.getY(i);s[9]+=C.getZ(i);}}
    for(let i=0;i<n;i+=3){const a=to[g.index?g.index.getX(i):i],b=to[g.index?g.index.getX(i+1):i+1],c=to[g.index?g.index.getX(i+2):i+2];if(a!==b&&b!==c&&a!==c)x.push(a,b,c);}
    const q=new THREE.BufferGeometry(),put=(k,o)=>q.setAttribute(k,new THREE.Float32BufferAttribute(sum.flatMap(s=>[s[o]/s[0],s[o+1]/s[0],s[o+2]/s[0]]),3));
    put('position',1);if(N)put('normal',4);if(C)put('color',7);q.setIndex(x);return q;
  }
  // only the plants with water near them
  function nearWater(o){
    const D=typeof WATER!=='undefined'&&WATER.dist;if(!D||MIRROR.wetAt)return null;
    const keep=[],M=o.instanceMatrix.array;
    for(let i=0;i<o.count;i++){const x=M[i*16+12],z=M[i*16+14];let w=D.at(x,z)>0;for(let r=SLIM.NEAR;r>0&&!w;r-=2)for(let k=0;k<10&&!w;k++)w=D.at(x+Math.cos(k*TAU/10)*r,z+Math.sin(k*TAU/10)*r)>0;if(w)keep.push(i);}
    const m=twin(o,o.geometry,SLIM.M),take=(a,n)=>{const v=new Float32Array(keep.length*n);keep.forEach((i,j)=>v.set(a.array.subarray(i*n,i*n+n),j*n));return new THREE.InstancedBufferAttribute(v,n);};
    m.instanceMatrix=take(o.instanceMatrix,16);if(o.instanceColor)m.instanceColor=take(o.instanceColor,3);m.count=keep.length;if(!keep.length)m.visible=false;return m;
  }
  function buildMirror(){
    SLIM.mirror=[];SLIM.saved.mirror=0;
    for(const o of scene.children.slice()){
      if(!o.isMesh||!(TILES.mask(o)&1)||Array.isArray(o.material))continue;const g=o.geometry;let m=null;
      if(o.isInstancedMesh){if(PLANT.test(o.name))m=nearWater(o);}
      else if(g.type==='PlaneGeometry'&&o.material.map===TX.ground){const q=halfGrid(g);if(q)m=twin(o,q,SLIM.M);}
      else if(o.userData.kkFar&&tris(g)>6000){m=twin(o,melt(g,5),SLIM.M);m.userData.kkFar=true;}
      if(m){SLIM.mirror.push(o);SLIM.saved.mirror+=tris(g,o.isInstancedMesh?o.count:1)-tris(m.geometry,m.isInstancedMesh?m.count:1);}
    }
    if(TILES.list.length)TILES.build();   // switched on during the game: the twins are split as well
  }
  // mirror.js: these stay out of the mirror, their twins are drawn instead
  SLIM.hide=off=>{if(!SLIM.mirror)buildMirror();for(const o of SLIM.mirror)if(o.visible){o.visible=false;off.push(o);}};

  /* ---------- Shadow ---------- */
  const six=(p,i)=>p[i]===p[i+9]&&p[i+1]===p[i+10]&&p[i+2]===p[i+11]&&p[i+6]===p[i+12]&&p[i+7]===p[i+13]&&p[i+8]===p[i+14];
  // foliage of single cards (six corners each): every second card, a third larger
  function cards(g,old){
    const P=g.attributes.position;if(g.index||P.count%6)return null;for(let i=0;i<P.count;i+=6)if(!six(P.array,i*3))return null;
    const n=Math.ceil(P.count/12),q=old||new THREE.BufferGeometry();
    for(const k in g.attributes){const A=g.attributes[k],s=A.itemSize,v=old?old.attributes[k].array:new A.array.constructor(n*6*s);
      for(let j=0;j<n;j++)for(let e=0;e<6*s;e++)v[j*6*s+e]=A.array[j*12*s+e];
      if(k==='position')for(let j=0;j<n;j++){const o=j*18;for(let a=0;a<3;a++){const c=(v[o+a]+v[o+6+a])/2;for(let e=0;e<6;e++)v[o+e*3+a]=c+(v[o+e*3+a]-c)*1.36;}}
      if(old)old.attributes[k].needsUpdate=true;else q.setAttribute(k,new THREE.BufferAttribute(v,s,A.normalized));}
    return q;
  }
  // fern fronds of four pieces each: two pieces are enough for a shadow
  function fronds(g){
    const v=[],P=g.attributes.position.array;for(let i=0;i<P.length;i+=36){const a=P.subarray(i,i+18),b=P.subarray(i+18,i+36),A=a.subarray(0,3),B=a.subarray(3,6),C=b.subarray(6,9),D=b.subarray(15,18);v.push(...A,...B,...C,...A,...C,...D);}
    const q=new THREE.BufferGeometry();q.setAttribute('position',new THREE.Float32BufferAttribute(v,3));return q;
  }
  const leaf=new Map();   // foliage → its lighter shape
  function buildShadow(){
    SLIM.shadow=[];SLIM.saved.shadow=0;
    for(const o of scene.children.slice()){
      if(!o.isMesh||!o.castShadow||o.name==='kkSlim'||Array.isArray(o.material)||o.userData.kkMove)continue;const g=o.geometry;let q=null;
      if(o.name==='kkFern')q=fronds(g);else if(o.material.userData.kkLeaf&&tris(g,o.isInstancedMesh?o.count:1)>600){q=cards(g);if(q)leaf.set(g,q);}
      if(!q)continue;const m=twin(o,q,SLIM.S);m.castShadow=true;SLIM.shadow.push([o,m]);SLIM.saved.shadow+=(tris(g)-tris(q))*(o.isInstancedMesh?o.count:1);
    }
    if(TILES.list.length)TILES.build();
    SLIM.cast();
  }
  // the switch: who throws the shadow, the original or its twin
  SLIM.cast=()=>{if(!SHADOW.on)return;const on=!gfxFine()||GFX.opt.shade;if(on&&!SLIM.shadow){buildShadow();return;}if(!SLIM.shadow)return;for(const [o,m] of SLIM.shadow){o.castShadow=!on;m.castShadow=on;}SHADOW.dirty=true;};
  SLIM.build=()=>{SLIM.cast();if(gfxOn('lean')&&!SLIM.mirror)buildMirror();};   // behind the loading screen
  SLIM.burnt=g=>{const q=leaf.get(g);if(q)cards(g,q);};   // weather.js: a struck tree has lost its leaves
})();
