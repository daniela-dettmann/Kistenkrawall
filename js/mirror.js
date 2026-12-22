/* Kistenkrawall: echte Spiegelung (Auftrag „realistischere Grafik“). Die Szene wird ein zweites Mal gezeichnet, von
   unterhalb der Wasserfläche aus gesehen; das Wasser (water.js) legt dieses Bild leicht verzerrt auf seine Wellen.
   So spiegeln sich Bäume, Felsen, Brücken, Himmel, Wolken und die Blechlinge selbst.
   Damit es flüssig bleibt:
   - nur auf „Grafik: Hoch“ und nur, wenn Wasser im Bild ist,
   - halbe Auflösung (höchstens 720 Bildpunkte breit), Wellen verdecken den Unterschied,
   - jedes zweite Bild, abwechselnd mit den Schatten; dazwischen bleibt das letzte Spiegelbild an seinem Platz,
   - Kleinkram (Gras, Blumen, Kiesel, Schattenflecken, Staub) spiegelt sich nicht: Er liegt auf Ebene 1, die nur die
     Spielkamera sieht. */
'use strict';
const MIRROR={on:{value:0},tex:{value:null},mat:{value:new THREE.Matrix4()},y:-1.65,frames:0,seen:false,hide(o){o.layers.set(1);}};
camera.layers.enable(1);
(function(){
  const rt=new THREE.WebGLRenderTarget(512,256,{minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter,format:THREE.RGBAFormat});
  MIRROR.tex.value=rt.texture;MIRROR.rt=rt;
  const cam=new THREE.PerspectiveCamera(),plane=new THREE.Plane(),n=new THREE.Vector3(0,1,0),p0=new THREE.Vector3(),clip=new THREE.Vector4(),q=new THREE.Vector4(),look=new THREE.Vector3(),pos=new THREE.Vector3(),dir=new THREE.Vector3(),up=new THREE.Vector3(),sz=new THREE.Vector2();
  // is there any water in the picture? A grid of view rays, met with the water plane
  function waterSeen(){
    const D=typeof WATER!=='undefined'&&WATER.dist;if(!D)return false;
    for(let j=0;j<7;j++)for(let i=0;i<7;i++){
      dir.set(i/3-1,j/3-1,0.5).unproject(camera).sub(camera.position);if(dir.y>-1e-3)continue;
      const t=(MIRROR.y-camera.position.y)/dir.y;if(t>0&&t<260&&D.at(camera.position.x+dir.x*t,camera.position.z+dir.z*t)>0)return true;
    }
    return false;
  }
  window.mirrorRender=function(turn){
    if(!MIRROR.water||!gfxFine()){MIRROR.on.value=0;return;}
    if(!turn&&MIRROR.on.value>0&&state!=='menu')return;
    camera.updateMatrixWorld();MIRROR.seen=waterSeen();if(!MIRROR.seen||camera.position.y<MIRROR.y+0.05)return;
    renderer.getDrawingBufferSize(sz);const w=Math.min(720,Math.round(sz.x/2)),h=Math.max(1,Math.round(w*sz.y/sz.x));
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
    renderer.setRenderTarget(rt);renderer.clear();renderer.render(scene,cam);renderer.setRenderTarget(keep);renderer.shadowMap.needsUpdate=sh;
    MIRROR.on.value=1;MIRROR.frames++;
  };
})();
