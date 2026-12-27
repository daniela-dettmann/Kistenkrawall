/* Kistenkrawall: nur zeichnen, was im Blickfeld liegt (Danielas Wunsch vom 27. Dezember 2026; lädt nach slim.js).
   Boden, Wasser, Hügel am Horizont, Gras und Pflanzen waren je ein einziges Stück für die ganze Karte. Der Grafikchip
   musste deshalb in jedem Bild alles durchrechnen, auch was hinter der Kamera liegt. Hier werden sie in Kacheln geteilt;
   three.js lässt jede weg, die außerhalb des Blickfelds liegt. Bild, Spiegelbild und Schatten prüfen das jeweils mit
   ihrer eigenen Kamera: Was hinter der Spielfigur steht, wirft seinen Schatten also weiter ins Bild.
   Ecken und Farben bleiben gemeinsam im Speicher, am Bild ändert sich nichts. Das Original bleibt als Halter in der
   Szene (Ebene 0 = wird selbst nicht gezeichnet); sichtbar, Schatten und Material der Kacheln folgen ihm. */
'use strict';
const TILES={on:true,MIN:3000,PART:2200,SIDE:4,PAD:0.6,list:[],split:null,build:null,mask:o=>o.userData.kkMask===undefined?o.layers.mask:o.userData.kkMask};
(function(){
  const NAMES=/^kk(J?Bush|Fern|Leaves|Reed|Grass|Flowers|Pebbles|Shore|Stones|Slim)/;
  const v=new THREE.Vector3(),M=new THREE.Matrix4();
  const share=g=>{const q=new THREE.BufferGeometry();for(const k in g.attributes)q.setAttribute(k,g.attributes[k]);if(g.index)q.setIndex(g.index);return q;};
  const follow=(t,o)=>{for(const k of ['castShadow','receiveShadow','material','customDepthMaterial'])Object.defineProperty(t,k,{get:()=>o[k],set(){},enumerable:true,configurable:true});};
  // which cell of an n × n field over the box a point belongs to
  function field(pts,n){
    let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(let i=0;i<pts.length;i+=2){x0=Math.min(x0,pts[i]);x1=Math.max(x1,pts[i]);z0=Math.min(z0,pts[i+1]);z1=Math.max(z1,pts[i+1]);}
    const at=(a,a0,a1)=>Math.min(n-1,Math.floor((a-a0)/Math.max(1e-6,a1-a0)*n)),cells=new Map();
    for(let i=0;i<pts.length;i+=2){const k=at(pts[i],x0,x1)+n*at(pts[i+1],z0,z1);let c=cells.get(k);if(!c)cells.set(k,c=[]);c.push(i/2);}
    return [...cells.values()];
  }
  function ball(add,pad){const b=new THREE.Box3();add(p=>b.expandByPoint(p));const s=b.getBoundingSphere(new THREE.Sphere());let r=0;add((p,e)=>{r=Math.max(r,p.distanceTo(s.center)+(e||0));});s.radius=r+pad;return s;}
  /* Splits one object; the tiles hang below it. Returns how many there are (0: left as it is). */
  TILES.split=function(o){
    const g=o.geometry,P=g.attributes.position,per=(g.index?g.index.count:P.count)/3,all=per*(o.isInstancedMesh?o.count:1);
    if(o.userData.kkTiles||Array.isArray(o.material)||g.groups.length||all<TILES.MIN||!(o.layers.mask))return 0;
    for(const k in g.attributes)if(g.attributes[k].isInstancedBufferAttribute)return 0;
    const n=Math.max(2,Math.min(TILES.SIDE,Math.round(Math.sqrt(all/TILES.PART)))),pts=[],out=[];
    if(o.isInstancedMesh){
      const A=o.instanceMatrix.array;for(let i=0;i<o.count;i++)pts.push(A[i*16+12],A[i*16+14]);
      const s=ball(f=>{for(let i=0;i<P.count;i++)f(v.fromBufferAttribute(P,i));},0);
      for(const c of field(pts,n)){
        const q=share(g),t=new THREE.InstancedMesh(q,o.material,c.length),take=(a,w)=>{const x=new Float32Array(c.length*w);c.forEach((i,j)=>x.set(a.array.subarray(i*w,i*w+w),j*w));return new THREE.InstancedBufferAttribute(x,w);};
        t.instanceMatrix=take(o.instanceMatrix,16);if(o.instanceColor)t.instanceColor=take(o.instanceColor,3);
        q.boundingSphere=ball(f=>{for(const i of c){M.fromArray(A,i*16);f(v.copy(s.center).applyMatrix4(M),s.radius*M.getMaxScaleOnAxis());}},TILES.PAD);out.push(t);
      }
    }else{
      const I=g.index?g.index.array:null,id=i=>I?I[i]:i,X=i=>P.getX(i),Z=i=>P.getZ(i);
      for(let i=0;i<per*3;i+=3)pts.push((X(id(i))+X(id(i+1))+X(id(i+2)))/3,(Z(id(i))+Z(id(i+1))+Z(id(i+2)))/3);
      for(const c of field(pts,n)){
        const q=share(g),x=new (P.count>65535?Uint32Array:Uint16Array)(c.length*3);c.forEach((k,j)=>{for(let e=0;e<3;e++)x[j*3+e]=id(k*3+e);});
        q.setIndex(new THREE.BufferAttribute(x,1));q.boundingSphere=ball(f=>{for(const i of x)f(v.fromBufferAttribute(P,i));},TILES.PAD);out.push(new THREE.Mesh(q,o.material));
      }
    }
    o.updateMatrixWorld();
    for(const t of out){t.frustumCulled=true;t.name=o.name;t.renderOrder=o.renderOrder;t.layers.mask=o.layers.mask;t.matrixAutoUpdate=false;t.userData.kkTile=true;follow(t,o);o.add(t);}
    o.userData.kkMask=o.layers.mask;o.layers.mask=0;o.userData.kkTiles=out;TILES.list.push(o);return out.length;
  };
  // everything that stands still and reaches over the whole map
  const whole=o=>o.isMesh&&!o.userData.kkMove&&!o.userData.kkTile&&(o.isInstancedMesh?NAMES.test(o.name):o.userData.kkFar||o.material===GROUND.mat||o.material.map===TX.ground||(GFX.water&&o.material===GFX.water.mat));
  TILES.build=()=>{if(TILES.on)for(const o of scene.children.slice())if(whole(o))TILES.split(o);};
})();
