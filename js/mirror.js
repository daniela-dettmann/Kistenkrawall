/* Kistenkrawall: echte Spiegelung (Auftrag „realistischere Grafik“). Die Szene wird ein zweites Mal gezeichnet, von
   unterhalb der Wasserfläche aus gesehen; das Wasser (water.js) legt dieses Bild leicht verzerrt auf seine Wellen.
   So spiegeln sich Bäume, Felsen, Brücken, Himmel, Wolken und die Blechlinge selbst.
   Damit es flüssig bleibt:
   - nur auf „Grafik: Hoch“ und nur, wenn Wasser im Bild ist,
   - kleinere Auflösung: höchstens MIRROR.AREA Bildpunkte, Wellen verdecken den Unterschied,
   - jedes zweite Bild, abwechselnd mit den Schatten; im Bild dazwischen wird das letzte Spiegelbild auf den neuen
     Standort der Kamera umgerechnet (MIRROR.at), sonst springt es beim Laufen und Drehen hin und her,
   - Blechlinge, Kisten und Hauptquartiere nur, wenn ihr Spiegelbild von hier aus wirklich aufs Wasser fällt,
   - „Spiegelbild vereinfachen“ (Einstellungen, an): auch kleine Teile und Schmuck fehlen im Spiegelbild, Boden, Hügel und
     Unterholz sind einfacher (slim.js). Ausgeschaltet: alles in voller Auflösung des Bildschirms,
   - Kleinkram (Gras, Blumen, Kiesel, Schattenflecken, Staub) spiegelt sich nicht: Er liegt auf Ebene 1, die nur die
     Spielkamera sieht. */
'use strict';
const MIRROR={on:{value:0},tex:{value:null},mat:{value:new THREE.Matrix4()},eye:{value:new THREE.Vector3()},y:-1.65,frames:0,seen:false,skipped:0,small:0,reach:1e9,wetAt:null,hide(o){o.layers.set(1);},
  /* Where in the mirror image does a point of the water look? Not at the water itself but at what stands behind it: the
     line from the eye goes on, reflected, about as far again (AHEAD; 0.5 to 1 was the best of 0 to 5 on three maps). With a fresh image every point of that line gives
     the same result; with one from the previous frame this makes up for the way the camera has moved since. */
  AREA:120000,AHEAD:1,at:(x,y,z)=>`(uMirM*vec4(${x}+(${x}-uMirC.x)*${MIRROR.AHEAD.toFixed(2)},${y}+(uMirC.y-(${y}))*${MIRROR.AHEAD.toFixed(2)},${z}+(${z}-uMirC.z)*${MIRROR.AHEAD.toFixed(2)},1.0))`};
camera.layers.enable(1);
(function(){
  const rt=new THREE.WebGLRenderTarget(512,256,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});
  MIRROR.tex.value=rt.texture;MIRROR.rt=rt;
  const cam=new THREE.PerspectiveCamera(),plane=new THREE.Plane(),n=new THREE.Vector3(0,1,0),p0=new THREE.Vector3(),clip=new THREE.Vector4(),q=new THREE.Vector4(),look=new THREE.Vector3(),pos=new THREE.Vector3(),dir=new THREE.Vector3(),up=new THREE.Vector3(),eye0=new THREE.Vector3(),sz=new THREE.Vector2();
  // is there water at (x, z)? The sea and rivers of water.js, or the puddles of street.js
  const sea=(x,z)=>WATER.dist.at(x,z)>0,wet=()=>MIRROR.wetAt||(typeof WATER!=='undefined'&&WATER.dist?sea:null);
  // is there any water in the picture? A grid of view rays, met with the water plane
  function waterSeen(){
    const D=wet();if(!D)return false;
    for(let j=0;j<7;j++)for(let i=0;i<7;i++){
      dir.set(i/3-1,j/3-1,0.5).unproject(camera).sub(camera.position);if(dir.y>-1e-3)continue;
      const t=(MIRROR.y-camera.position.y)/dir.y;if(t>0&&t<260&&D(camera.position.x+dir.x*t,camera.position.z+dir.z*t))return true;
    }
    return false;
  }
  MIRROR.look=waterSeen;
  // Does the reflection of something at (x, y..y+h, z) fall on water? The line from the camera to its mirror image meets
  // the surface at a point that depends only on the two heights above the water; on land there is nothing to see.
  function reflects(x,y,z,h,r){
    const D=wet(),c=camera.position,cy=c.y-MIRROR.y;const far=Math.hypot(x-c.x,z-c.z);if(far<r+1)return true;if(far>MIRROR.reach)return false;
    for(let i=0;i<=4;i++){const py=Math.max(0.05,y+h*i/4-MIRROR.y),t=cy/(cy+py),px=c.x+(x-c.x)*t,pz=c.z+(z-c.z)*t;
      if(D(px,pz)||D(px+r*t,pz)||D(px-r*t,pz)||D(px,pz+r*t)||D(px,pz-r*t))return true;}
    return false;
  }
  MIRROR.reflects=reflects;
  const off=[];
  function skip(o,x,y,z,h,r){if(o&&o.visible&&!reflects(x,y,z,h,r)){o.visible=false;off.push(o);}}
  function skipUnseen(){
    for(const u of units)if(u.bot&&u.bot.g){const v=isVeh(u);skip(u.bot.g,u.x,hgt(u.x,u.z),u.z,v?3.4:2.4,v?2.2:1);}
    for(const c of crates)skip(c.m,c.x,c.y,c.z,c.state==='fall'?5:1.4,1);
    for(const q of hqs)skip(q.g,q.x,hgt(q.x,q.z),q.z,6,3.4);
    MIRROR.skipped=off.length;if(gfxOn('lean')){skipSmall();SLIM.hide(off);}
  }
  // „Spiegelbild vereinfachen“: what is too small to be made out in the waves is left out. Buildings, trees, bridges,
  // sky and the Blechlinge stay; they only lose key, lamp, antenna and weapon there.
  let small=null,smallT=-99;
  function skipSmall(){
    if(!small||gameT-smallT>12||gameT<smallT){
      small=[];smallT=gameT;const own=new Set();for(const u of units)own.add(u.bot.g);for(const c of crates)own.add(c.m);for(const h of hqs)own.add(h.g);
      const s=new THREE.Vector3(),all=(o,moving)=>{if(own.has(o))return;const mv=moving||o.userData.kkMove;
        if(o.isMesh&&!mv&&!(Array.isArray(o.material))&&TILES.mask(o)&1&&o.geometry&&o.geometry.attributes.position){
          if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere();const r=o.geometry.boundingSphere.radius*o.getWorldScale(s).length()/1.73;
          if(o.isInstancedMesh?r<0.45:r<1.1)small.push(o);}
        else if(o.isSprite&&o.scale.x<1.5)small.push(o);
        if(!o.userData.kkTiles)for(const q of o.children)all(q,mv);};
      all(scene,false);
    }
    for(const o of small)if(o.visible){o.visible=false;off.push(o);}
    for(const u of units){const b=u.bot;if(!b||isVeh(u)||!b.g.visible)continue;for(const o of [b.key,b.bulb,b.antP,b.gun,b.blob])if(o&&o.visible){o.visible=false;off.push(o);}}
    MIRROR.small=small.length;
  }
  window.mirrorRender=function(turn){
    if(!MIRROR.water||!gfxOn('mirror')){MIRROR.on.value=0;return;}
    camera.updateMatrixWorld();MIRROR.eye.value.copy(camera.position);
    if(!turn&&MIRROR.on.value>0&&MIRROR.seen&&state!=='menu'&&eye0.distanceToSquared(camera.position)<4)return;   // water comes into view or the camera jumps: at once
    MIRROR.seen=waterSeen();if(!MIRROR.seen||camera.position.y<MIRROR.y+0.05)return;
    renderer.getDrawingBufferSize(sz);const lean=gfxOn('lean'),w=Math.max(1,Math.round(sz.x*(lean?Math.min(0.5,Math.sqrt(MIRROR.AREA/(sz.x*sz.y))):1))),h=Math.max(1,Math.round(w*sz.y/sz.x));
    if(lean)cam.layers.enable(SLIM.M);else cam.layers.disable(SLIM.M);
    if(rt.width!==w||rt.height!==h)rt.setSize(w,h);
    // the camera under the surface
    const y2=2*MIRROR.y;camera.getWorldDirection(look);
    pos.copy(camera.position);cam.position.set(pos.x,y2-pos.y,pos.z);
    look.add(pos);look.y=y2-look.y;up.set(0,1,0).applyQuaternion(camera.quaternion);up.y=-up.y;
    cam.up.copy(up);cam.lookAt(look);
    cam.near=camera.near;cam.far=camera.far;cam.updateMatrixWorld();cam.matrixWorldInverse.copy(cam.matrixWorld).invert();cam.projectionMatrix.copy(camera.projectionMatrix);
    MIRROR.mat.value.set(0.5,0,0,0.5, 0,0.5,0,0.5, 0,0,0.5,0.5, 0,0,0,1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    // cut off everything below the surface (oblique near plane, Lengyel)
    plane.setFromNormalAndCoplanarPoint(n,p0.set(0,MIRROR.y-0.04,0)).applyMatrix4(cam.matrixWorldInverse);clip.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const e=cam.projectionMatrix.elements;
    q.set((Math.sign(clip.x)+e[8])/e[0],(Math.sign(clip.y)+e[9])/e[5],-1,(1+e[10])/e[14]);clip.multiplyScalar(2/clip.dot(q));
    e[2]=clip.x;e[6]=clip.y;e[10]=clip.z+1;e[14]=clip.w;cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const keep=renderer.getRenderTarget(),sh=renderer.shadowMap.needsUpdate;renderer.shadowMap.needsUpdate=false;
    skipUnseen();const grd=GFX.grd.value;GFX.grd.value=0;   // in the mirror the plain ground is enough
    renderer.setRenderTarget(rt);renderer.clear();
    try{renderer.render(scene,cam);}finally{GFX.grd.value=grd;for(const o of off)o.visible=true;off.length=0;}
    renderer.setRenderTarget(keep);renderer.shadowMap.needsUpdate=sh;
    MIRROR.on.value=1;MIRROR.frames++;eye0.copy(camera.position);
  };
})();
