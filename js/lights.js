/* Kistenkrawall: Licht bei Nacht (Auftrag „schöne Lichter“). Einstellungen › Grafik › „Lichter bei Nacht“, nur auf „Hoch“.
   - Laternen, Schaufenster, Hauptquartiere, Brücken, Lava und Scheinwerfer beleuchten wirklich ihre Umgebung.
   - Mündungsfeuer und Explosionen strahlen kurz alles ringsum an, auch am Tag.
   - Lichtkegel an Laternen und Scheinwerfern, Lichthöfe um die Lampen, Lichtflecken am Boden.
   Es gibt viele Lampen, aber immer nur LAMPS.N echte Lichter: Sie wandern zu den nächsten Lampen, und jede Lampe
   blendet sanft ein und aus, bevor ihr Licht weiterzieht. Die Zahl der Lichter ändert sich nie, deshalb muss nichts
   neu übersetzt werden. Hinter dem letzten brennenden Licht hört der Shader auf (Reichweite kleiner als 0
   markiert das Ende), und wo eine Lampe nicht hinreicht, rechnet er sie nicht. Vorher kosteten die Lampen auch am Tag rund ein Zehntel der Bildzeit. */
'use strict';
const LAMPS={N:6,list:[],flashes:[],pool:[],used:0,cones:0,add(x,y,z,color,power,range,o){const l=Object.assign({x,y,z,c:new THREE.Color(color),p:power,r:range},o);this.list.push(l);return l;}};
(function(){
  /* ---------- Shader: a light that is off costs one comparison instead of a full calculation ---------- */
  const SC=THREE.ShaderChunk;
  /* three.js writes the light code out once per light. Eight lights made every material's program so long that the page
     loaded over a second slower, so the point lights stay a real loop here (they never cast shadows). */
  const loop=(name,body)=>{const s=SC[name],q='#if '+(name==='lights_lambert_vertex'?'NUM_POINT_LIGHTS > 0':'( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )'),i=s.indexOf(q),e='#pragma unroll_loop_end\n#endif',j=s.indexOf(e,i);
    if(i<0||j<0)return console.warn('Lichter: Shader-Baustein nicht gefunden',name);SC[name]=s.slice(0,i)+q+'\nfor(int i=0;i<NUM_POINT_LIGHTS;i++){\nif(pointLights[i].distance<0.0)break;\n{vec3 kkD=pointLights[i].position-geometry.position;if(dot(kkD,kkD)>=pointLights[i].distance*pointLights[i].distance)continue;}\n'+body+'\n}\n#endif'+s.slice(j+e.length);LAMPS.patched=(LAMPS.patched||0)+1;};
  loop('lights_fragment_begin','PointLight pointLight=pointLights[i];getPointDirectLightIrradiance(pointLight,geometry,directLight);\nif(directLight.visible){RE_Direct(directLight,geometry,material,reflectedLight);}');
  loop('lights_lambert_vertex','getPointDirectLightIrradiance(pointLights[i],geometry,directLight);dotNL=dot(geometry.normal,directLight.direction);directLightColor_Diffuse=PI*directLight.color;vLightFront+=saturate(dotNL)*directLightColor_Diffuse;\n#ifdef DOUBLE_SIDED\nvLightBack+=saturate(-dotNL)*directLightColor_Diffuse;\n#endif');
  for(let i=0;i<LAMPS.N;i++){const l=new THREE.PointLight(0xffffff,0,10,1.5);l.position.set(0,-50,0);scene.add(l);LAMPS.pool.push(l);}
  // Right before drawing: mark the first light behind the last one that burns. All point lights of the scene count, also the
  // muzzle flash (render.js) and the lantern (daynight.js), which come first in the list and are off most of the time.
  const every=[];
  LAMPS.mark=()=>{if(!every.length)scene.traverse(o=>{if(o.isPointLight)every.push(o);});
    let n=0;for(let i=0;i<every.length;i++){const l=every[i];if(l.distance<0)l.distance=-l.distance;if(l.visible&&l.intensity>0)n=i+1;}
    if(n<every.length)every[n].distance=-Math.abs(every[n].distance||1);LAMPS.burn=n;};

  /* ---------- Lamps on the map ---------- */
  const WARM=0xffc27a,{Hull,B}=HULL,K=HK,X=typeof XMAS!=='undefined'&&XMAS,posts=[],walls=[],cones=[];
  const IRON=0x33373c,GLASS=0xffd694;
  const postG=()=>MODEL.get('post',()=>{const h=new Hull();
    h.add(B.lathe([[0.2,0],[0.21,0.12],[0.15,0.2],[0.13,0.5],[0.09,0.58],[0.07,0.7],[0.055,3.4],[0.075,3.46],[0.055,3.52],[0.05,3.7],[0,3.72]],10),K.iron,IRON);h.add(B.torus(0.09,0.022,5,10),K.iron,IRON,0,1.1,0,Math.PI/2,0,0);
    h.both(B.tube([[0.02,3.3,0],[0.22,3.42,0],[0.2,3.62,0]],0.016,5),K.iron,IRON);h.add(B.cyl(0.13,0.1,0.06,8,0.01),K.iron,IRON,0,3.74,0);
    h.add(B.lathe([[0.1,3.77],[0.18,4.16],[0.17,4.18],[0,4.18]],6),K.lamp,GLASS);for(let i=0;i<6;i++){const a=i/6*TAU;h.add(B.cyl(0.011,0.011,0.42,4,0),K.iron,IRON,Math.sin(a)*0.145,3.965,Math.cos(a)*0.145,Math.cos(a)*0.2,0,-Math.sin(a)*0.2);}
    h.add(B.lathe([[0.22,4.17],[0.225,4.2],[0.1,4.34],[0.05,4.37],[0.05,4.42],[0,4.48]],6),K.iron,IRON);return h.build();});
  const wallG=()=>MODEL.get('wall',()=>{const h=new Hull(2.5);
    h.add(B.box(0.12,0.3,0.04,0.012),K.iron,IRON,0,0,0.02);h.add(B.tube([[0,0.08,0.03],[0,0.2,0.16],[0,0.12,0.3]],0.018,6),K.iron,IRON);h.add(B.cyl(0.05,0.12,0.06,8,0),K.iron,IRON,0,0.08,0.3,Math.PI,0,0);h.add(B.cyl(0.09,0.06,0.2,8,0.01),K.lamp,GLASS,0,-0.05,0.3);return h.build();});
  const lampPost=(x,z,s)=>{const y=hgt(x,z);s=s||1;posts.push({x,y,z,s,ry:(x*3+z)%3});LAMPS.add(x,y+3.7*s,z,WARM,1.9,16,{halo:1.5,cone:[0,-1,0,3.6*s,2.1],flat:[x,y+0.1,z,7]});};
  const wallLamp=(x,y,z,ry,o)=>{walls.push({x,y,z,ry,s:1});const nx=Math.sin(ry),nz=Math.cos(ry);LAMPS.add(x+nx*0.55,y-0.05,z+nz*0.55,(o&&o.c)||WARM,(o&&o.p)||1.25,(o&&o.r)||12,{halo:1.1});};
  if(CITY)for(const x of [-18,18])for(const z of [-18,18])for(const d of [3.6,-3.6])lampPost(x+d,z+d,1.04);
  if(MARKET){
    for(const q of URB.posts||[])LAMPS.add(q.x,3.9,q.z,WARM,2.2,16,{cone:[0,-1,0,3.4,1.9],flat:[q.x,hgt(q.x,q.z)+0.1,q.z,7]});
    for(const t of URB.stalls||[]){const a=Math.atan2(-t.x,-t.z),y=hgt(t.x,t.z);LAMPS.add(t.x+Math.sin(a)*2.4,y+2.1,t.z+Math.cos(a)*2.4,0xffb45e,1.7,10);}
    LAMPS.add(0,3.5,4,0xffd9a0,0.9,13);
  }
  // shop windows spill light onto the pavement; halls and stations get lamps on their walls
  if(URBAN&&!MARKET)for(const b of URB.boxes||[]){
    if(!(b.h>2.4))continue;const w=b.x1-b.x0,d=b.z1-b.z0,cx=(b.x0+b.x1)/2,cz=(b.z0+b.z1)/2,y=hgt(cx,cz);
    for(const [sx,sz,L] of [[0,1,w],[0,-1,w],[1,0,d],[-1,0,d]]){
      const n=CITY?1:Math.max(1,Math.round(L/16));if(L<3)continue;
      for(let i=0;i<n;i++){const t=((i+0.5)/n-0.5)*L,x=sx?(sx>0?b.x1:b.x0):cx+t,z=sz?(sz>0?b.z1:b.z0):cz+t;if(Math.abs(x)>50||Math.abs(z)>50)continue;
        if(CITY)LAMPS.add(x+sx*1.1,y+1.7,z+sz*1.1,0xffb868,1.3,10);
        else if(AIRPORT||MOON)wallLamp(x+sx*0.02,y+Math.min(b.h-0.5,3.2),z+sz*0.02,Math.atan2(sx,sz),MOON?{c:0xcfe4ff,p:1.1}:{c:0xffe2b4});
        else LAMPS.add(x+sx*0.7,y+2,z+sz*0.7,0xff9a4a,1.0,10,{flame:1,halo:1.2});}}}
  for(const q of hqs){const y=hgt(q.x,q.z),f=q.team?1:-1,c=Math.cos(q.g.rotation.y),s=Math.sin(q.g.rotation.y);
    for(const k of [-1.35,1.35]){const lx=k,lz=1.71,x=q.x+lx*c+lz*s,z=q.z-lx*s+lz*c;wallLamp(x,y+2.22,z,q.g.rotation.y,{c:0xffdfb0,p:1.4,r:12});LAMPS.list[LAMPS.list.length-1].hq=q;}}
  if(!URBAN||JUNGLE)for(const bx of BRIDGES){if(VOLCANO)break;const w=crossW(bx)+0.12;for(const [sx,sz] of [[-1,-1],[1,1]]){const z=sz*(8.2+ZS*0.5),x=bx+sx*w;if(Math.abs(hgt(x,z))<6)lampPost(x,z,0.72);}}
  // the lava lights its banks from below
  if(VOLCANO)for(let x=-48;x<=48;x+=6)LAMPS.add(x,-0.2,(x/6%2)*1.5,0xff5a1c,2.0,14,{flame:1,always:0.35});

  // one plain mesh with all lamps baked in: instancing would need a second build of the big paint shader (0.6 s more loading)
  {const A={position:[],normal:[],aFace:[],aSurf:[],aTint:[]},idx=[],o=new THREE.Object3D(),v=new THREE.Vector3(),nm=new THREE.Matrix3();
   const bake=(geo,list)=>{const g=geo.attributes,ix=geo.index.array;for(const p of list){const base=A.position.length/3;o.position.set(p.x,p.y,p.z);o.rotation.set(0,p.ry,0);o.scale.setScalar(p.s);o.updateMatrix();nm.getNormalMatrix(o.matrix);
     for(let i=0;i<g.position.count;i++){v.fromBufferAttribute(g.position,i).applyMatrix4(o.matrix);A.position.push(v.x,v.y,v.z);v.fromBufferAttribute(g.normal,i).applyMatrix3(nm).normalize();A.normal.push(v.x,v.y,v.z);}
     for(const k of ['aFace','aSurf','aTint'])for(const x of g[k].array)A[k].push(x);for(const i of ix)idx.push(base+i);}};
   if(posts.length)bake(postG(),posts);if(walls.length)bake(wallG(),walls);
   if(idx.length){const g=new THREE.BufferGeometry();for(const k in A)g.setAttribute(k,new THREE.Float32BufferAttribute(A[k],k==='aFace'?4:3));g.setIndex(idx);g.userData.kkHull=true;g.computeBoundingSphere();
     const m=new THREE.Mesh(g,HULL.mat(0x33373c,{keep:true}));m.castShadow=m.receiveShadow=true;scene.add(m);LAMPS.mesh=m;}}

  /* ---------- Halos (one cloud of points), pools of light on the ground, light cones ---------- */
  const tex=canvasTex(64,(g,S)=>{const r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.12,'rgba(255,255,255,.55)');r.addColorStop(.4,'rgba(255,255,255,.14)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,S,S);});
  const hl=LAMPS.list.filter(l=>l.halo),hg=new THREE.BufferGeometry(),hc=[];for(const l of hl)hc.push(l.c.r,l.c.g,l.c.b);
  hg.setAttribute('position',new THREE.Float32BufferAttribute([].concat(...hl.map(l=>[l.x,l.y,l.z])),3));hg.setAttribute('color',new THREE.Float32BufferAttribute(hc,3));
  const halo=new THREE.Points(hg,new THREE.PointsMaterial({map:tex,size:2.6,vertexColors:true,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false}));halo.frustumCulled=false;halo.visible=false;scene.add(halo);
  const fl=LAMPS.list.filter(l=>l.flat),flat=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:tex,color:WARM,transparent:true,opacity:0,blending:THREE.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}),Math.max(1,fl.length));
  {const o=new THREE.Object3D();fl.forEach((l,i)=>{o.position.set(l.flat[0],l.flat[1],l.flat[2]);o.scale.set(l.flat[3],1,l.flat[3]);o.updateMatrix();flat.setMatrixAt(i,o.matrix);});flat.count=fl.length;flat.frustumCulled=false;flat.renderOrder=2;flat.visible=false;scene.add(flat);if(typeof MIRROR!=='undefined')MIRROR.hide(flat);}
  // a cone of lit haze: strongest at the lamp, soft at its sides, stronger in rain and mist
  const CN=40,coneU={k:{value:0},fogN:{value:0}},cg=new THREE.CylinderGeometry(0.06,1,1,20,1,true).translate(0,-0.5,0),cone=new THREE.InstancedMesh(cg,new THREE.ShaderMaterial({uniforms:{uK:coneU.k},transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,
    vertexShader:`varying float vT;varying vec3 vN,vV;varying vec3 vC;
      void main(){vT=-position.y;vec4 w=modelMatrix*instanceMatrix*vec4(position,1.0);vec3 n=normalize(vec3(position.x,0.0,position.z)+1e-4);mat3 m=mat3(instanceMatrix);n/=vec3(dot(m[0],m[0]),dot(m[1],m[1]),dot(m[2],m[2]));vN=normalize(m*n);vV=cameraPosition-w.xyz;
      #ifdef USE_INSTANCING_COLOR
      vC=instanceColor;
      #else
      vC=vec3(1.0);
      #endif
      gl_Position=projectionMatrix*viewMatrix*w;}`,
    fragmentShader:`uniform float uK;varying float vT;varying vec3 vN,vV;varying vec3 vC;
      void main(){float e=abs(dot(normalize(vN),normalize(vV))),a=pow(1.0-vT,1.6)*smoothstep(0.05,0.85,e)*smoothstep(0.0,1.5,length(vV));gl_FragColor=vec4(vC*a*uK,1.0);}`}),CN);
  cone.setColorAt(0,new THREE.Color(1,1,1));cone.count=0;cone.frustumCulled=false;cone.renderOrder=3;cone.visible=false;scene.add(cone);if(typeof MIRROR!=='undefined')MIRROR.hide(cone);
  LAMPS.halo=halo;LAMPS.cone=cone;LAMPS.flat=flat;

  /* ---------- Short flashes: shots and explosions ---------- */
  LAMPS.flash=(x,y,z,color,p,r,life)=>{if(!gfxOn('lamps')||Math.hypot(x-camera.position.x,z-camera.position.z)>55)return;const F=LAMPS.flashes;if(F.length>7)F.shift();F.push({x,y,z,c:new THREE.Color(color),p,r,t:life,max:life});};
  {const _fire=fire;fire=function(u,ang){const ok=_fire.apply(this,arguments);if(ok&&u&&u.alive){const V=isVeh(u)?VEH[u.kind]:null,f=V?V.muzzle||1.6:0.9;LAMPS.flash(u.x+Math.sin(ang)*f,hgt(u.x,u.z)+(V?1.7:1.2),u.z+Math.cos(ang)*f,u.team?0x8feaff:0xffc070,V?2.2:1.2,V?11:7,0.09);}return ok;};
   const _boom=boom;boom=function(x,z,size){_boom.apply(this,arguments);LAMPS.flash(x,hgt(x,z)+1.8,z,0xff8a34,2.6+size*0.5,13+size*2,0.75);};}

  /* ---------- Per frame ---------- */
  const cand=[],V=()=>new THREE.Vector3(),pos=V(),dirv=V(),down=new THREE.Vector3(0,-1,0),q=new THREE.Quaternion(),sc=V(),mt=new THREE.Matrix4(),col=new THREE.Color();
  const _mood=updateMood;
  updateMood=function(dt){_mood(dt);
    const on=gfxOn('lamps'),night=typeof DN!=='undefined'?DN.night:0,dusk=typeof DN!=='undefined'?DN.dusk:0,W=typeof DN!=='undefined'?DN.wx:{s:0},k=on&&state!=='menu'?Math.min(1,Math.max(night,dusk*0.55)):0;
    for(let i=LAMPS.flashes.length-1;i>=0;i--){const f=LAMPS.flashes[i];f.t-=dt;if(f.t<=0||!on)LAMPS.flashes.splice(i,1);}
    halo.visible=flat.visible=k>0.03;halo.material.opacity=k*0.85;flat.material.opacity=k*0.3;
    // the place that matters: a little ahead of the camera
    const cx=camera.position.x,cz=camera.position.z;camera.getWorldDirection(dirv);const tac=player&&camMode==='taktik',dl=9/(Math.hypot(dirv.x,dirv.z)||1),fx=tac?player.x:cx+dirv.x*dl,fz=tac?player.z:cz+dirv.z*dl;
    cand.length=0;let cn=0;
    const putCone=(x,y,z,dx,dy,dz,len,rad,c,a)=>{if(cn>=CN)return;pos.set(x,y,z);dirv.set(dx,dy,dz).normalize();q.setFromUnitVectors(down,dirv);sc.set(rad,len,rad);mt.compose(pos,q,sc);cone.setMatrixAt(cn,mt);cone.setColorAt(cn++,col.copy(c).multiplyScalar(a));};
    if(on)for(const l of LAMPS.list){
      const kk=l.always?Math.max(l.always,k):k;if(kk<0.03||l.hq&&l.hq.dead)continue;const d=Math.hypot(l.x-fx,l.z-fz);
      if(d<34)cand.push({d:d-l.r*0.25,l,k:kk*(l.flame?0.86+0.14*Math.sin(gameT*9+l.x*3)*Math.sin(gameT*5.3+l.z):1)});
      if(l.cone&&k>0.03&&d<48)putCone(l.x,l.y,l.z,l.cone[0],l.cone[1],l.cone[2],l.cone[3],l.cone[4],l.c,1);
    }
    if(k>0.03){
      for(const u of units){if(!u.alive||!isVeh(u)||u.kind==='turm')continue;const s=Math.sin(u.hull),c=Math.cos(u.hull),y=hgt(u.x,u.z),d=Math.hypot(u.x-fx,u.z-fz);if(d>48)continue;
        const f=u.kind==='tank'?1.35:1.05,w=u.kind==='tank'?0.62:u.kind==='buggy'?0.4:0.55;
        for(const e of X&&u.kind==='tank'?[0]:[-w,w])putCone(u.x+s*f+c*e,y+0.95,u.z+c*f-s*e,s,-0.1,c,6.5,1.15,HEAD,0.9);
        if(d<30)cand.push({d:d-3,k,l:{x:u.x+s*(f+2.6),y:y+1.3,z:u.z+c*(f+2.6),c:HEAD,p:1.7,r:10}});}
      for(const c of crates)if(c.gold&&c.state!=='stack'){const d=Math.hypot(c.x-fx,c.z-fz);if(d<26)cand.push({d,k,l:{x:c.x,y:c.y+1.1,z:c.z,c:GOLDC,p:1.0,r:6}});}
      let n=0;for(const s of shots)if(s.m&&n<2&&Math.hypot(s.m.position.x-fx,s.m.position.z-fz)<24&&(s.rocket||s.splash||s.boom)){n++;cand.push({d:4,k,l:{x:s.m.position.x,y:s.m.position.y+0.3,z:s.m.position.z,c:HEAD,p:1.3,r:8}});}
    }
    cand.sort((a,b)=>a.d-b.d);
    const P=LAMPS.pool,F=LAMPS.flashes,nf=Math.min(F.length,2),room=LAMPS.N-nf,edge=cand.length>room?Math.max(4,cand[room].d):40;let i=0;
    for(let j=0;j<nf;j++){const f=F[F.length-1-j],l=P[i++],h=f.t/f.max;l.position.set(f.x,f.y,f.z);l.color.copy(f.c);l.distance=f.r;l.intensity=f.p*h*h*(0.35+0.65*Math.max(night,W.s*0.5));}
    for(let j=0;j<cand.length&&i<LAMPS.N;j++){const c=cand[j],l=P[i++];l.position.set(c.l.x,c.l.y,c.l.z);l.color.copy(c.l.c);l.distance=c.l.r;l.intensity=c.l.p*c.k*Math.min(1,Math.max(0,(edge-c.d)/6));}   // fades out before the next lamp takes over
    LAMPS.used=i;for(;i<LAMPS.N;i++)P[i].intensity=0;
    cone.count=cn;cone.visible=cn>0;LAMPS.cones=cn;if(cn){cone.instanceMatrix.needsUpdate=true;if(cone.instanceColor)cone.instanceColor.needsUpdate=true;}coneU.k.value=k*(0.13+0.2*Math.min(1,W.s));
  };
  const HEAD=new THREE.Color(0xffedc8),GOLDC=new THREE.Color(0xffc24a);
})();
