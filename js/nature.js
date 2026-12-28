/* Kistenkrawall: Natur nach echtem Vorbild (Auftrag „realistischere Grafik“, lädt vor world.js).
   Baupläne für Bäume, Büsche, Gras und Felsen; world.js stellt sie auf.
   - Laub: viele kleine Karten mit Blattbüscheln (durchsichtige Ränder) statt fester Klumpen. Die Normalen zeigen von
     der Kronenmitte nach außen, dadurch liegt das Licht weich auf der ganzen Krone; innen und unten ist es dunkler,
     im Gegenlicht scheint die Sonne durch die Blätter.
   - Tannen: Quirle aus hängenden Zweigen mit Nadeln, nach oben kürzer.
   - Felsen: eine Kugel, von Ebenen angeschnitten und mit Rauschen verwittert, mit Rissen, Flechten und Normalen-Textur.
   - Schnee liegt auf allem, was nach oben zeigt (Gebirge und Weihnachtsedition), statt als weiße Kugeln obenauf.
   Eigener Zufallsgenerator: Die Anordnung der Karten (srand) bleibt, wie sie war. */
'use strict';
const NAT={trees:0,rocks:0,snow:{value:XSNOW||MOUNTAIN?1:0}};
(function(){
  let sd=4711;const R=()=>{sd=(sd*16807)%2147483647;return (sd-1)/2147483646;},rr=(a,b)=>a+(b-a)*R();NAT.rnd=R;

  /* ---------- Textures with soft holes ----------
     The colour runs on under the transparent parts, otherwise leaf edges get dark or white fringes. */
  function cutoutTex(W,H,avg,draw){
    const c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');draw(g,W,H);
    const d=g.getImageData(0,0,W,H).data,px=new Uint8Array(W*H*4);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      const i=(y*W+x)*4,k=((H-1-y)*W+x)*4,a=d[i+3]/255;
      for(let q=0;q<3;q++)px[k+q]=Math.round(avg[q]+(d[i+q]-avg[q])*Math.min(1,a*1.6));px[k+3]=d[i+3];
    }
    const t=new THREE.DataTexture(px,W,H,THREE.RGBAFormat);
    t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.wrapS=THREE.RepeatWrapping;t.needsUpdate=true;return t;
  }
  function leaf(g,x,y,l,w,a,v,warm){
    g.save();g.translate(x,y);g.rotate(a);
    const c=(k,q)=>`rgb(${c8((214+warm*30)*k*q)},${c8(232*k*q)},${c8((176-warm*40)*k*q)})`;
    g.fillStyle=c(v,0.86);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*0.45,-w,l,0);g.quadraticCurveTo(l*0.45,w,0,0);g.fill();
    g.fillStyle=c(v,1.06);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(l*0.45,-w,l,0);g.closePath();g.fill();
    g.strokeStyle=c(v,1.2);g.lineWidth=0.8;g.beginPath();g.moveTo(0,0);g.lineTo(l*0.9,0);g.stroke();g.restore();
  }
  NAT.leafTex=cutoutTex(256,256,[165,180,130],(g,S)=>{
    g.strokeStyle='rgb(96,80,58)';
    for(let i=0;i<9;i++){const a=i/9*TAU+rr(-0.2,0.2);g.lineWidth=2;g.beginPath();g.moveTo(S/2,S/2);g.lineTo(S/2+Math.cos(a)*S*0.36,S/2+Math.sin(a)*S*0.36);g.stroke();}
    for(let i=0;i<250;i++){   // dark leaves at the back first, bright ones on top
      const a=R()*TAU,r=Math.sqrt(R())*S*0.40,k=i/250;
      leaf(g,S/2+Math.cos(a)*r,S/2+Math.sin(a)*r*0.95,rr(20,29),rr(6,9.5),a+rr(-1,1),0.5+k*0.5+rr(-0.06,0.06),R());
    }
  });
  NAT.needleTex=cutoutTex(128,256,[120,140,110],(g,W,H)=>{
    // a fir twig: the stem runs up the middle, side shoots with rows of needles; base at the bottom
    const needles=(x0,y0,x1,y1,l,k)=>{const n=Math.max(6,Math.hypot(x1-x0,y1-y0)/1.5),a=Math.atan2(y1-y0,x1-x0);
      for(let i=0;i<n;i++){const t=i/n,x=x0+(x1-x0)*t,y=y0+(y1-y0)*t,s=i%2?1:-1,b=a+s*rr(0.55,1.05),v=k*rr(0.7,1.12);
        g.strokeStyle=`rgb(${c8(168*v)},${c8(196*v)},${c8(158*v)})`;g.lineWidth=1.5;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(b)*l,y+Math.sin(b)*l);g.stroke();}};
    g.lineCap='round';
    for(let i=0;i<13;i++){const t=i/13,y=H*(0.97-t*0.82),L=W*0.47*(1-t*0.72)*rr(0.85,1.05);
      for(const s of [-1,1]){const x1=W/2+s*L,y1=y-L*0.62;g.strokeStyle='rgb(92,76,56)';g.lineWidth=1.6;g.beginPath();g.moveTo(W/2,y);g.lineTo(x1,y1);g.stroke();
        needles(W/2,y,x1,y1,11,0.62+0.3*R());needles(W/2+s*L*0.3,y-L*0.18,x1,y1,8.5,1.0);}}
    g.strokeStyle='rgb(92,76,56)';g.lineWidth=3;g.beginPath();g.moveTo(W/2,H);g.lineTo(W/2,H*0.08);g.stroke();
    needles(W/2,H*0.9,W/2,H*0.03,10,0.95);
  });
  NAT.grassTex=cutoutTex(128,128,[150,160,110],(g,S)=>{
    for(let i=0;i<46;i++){const x=S*0.5+rr(-0.4,0.4)*S,h=S*rr(0.45,0.96)*(1-Math.abs(x/S-0.5)*0.7),b=rr(-0.28,0.28)*S*0.8,w=rr(1.8,3.4),dry=R()<0.16;
      const gr=g.createLinearGradient(0,S,0,S-h),q=rr(0.8,1.1);
      gr.addColorStop(0,`rgb(${c8(150*q)},${c8(160*q)},${c8(104*q)})`);gr.addColorStop(1,dry?`rgb(${c8(236*q)},${c8(214*q)},${c8(150*q)})`:`rgb(${c8(206*q)},${c8(224*q)},${c8(146*q)})`);
      g.fillStyle=gr;g.beginPath();g.moveTo(x-w,S);g.quadraticCurveTo(x-w*0.6+b*0.3,S-h*0.6,x+b,S-h);g.quadraticCurveTo(x+w*0.8+b*0.3,S-h*0.6,x+w,S);g.fill();}
  });

  /* ---------- Foliage material ---------- */
  // the alpha of leaves only decides which samples they cover; in the picture it stays 1
  const KEEP={blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.ZeroFactor,blendSrcAlpha:THREE.ZeroFactor,blendDstAlpha:THREE.OneFactor};
  function foliage(map,o){
    const m=new THREE.MeshPhongMaterial(Object.assign({color:0xffffff,map,alphaTest:0.42,side:THREE.DoubleSide,vertexColors:true,specular:0x10140c,shininess:14},KEEP,o||{}));
    m.alphaToCoverage=true;   // smooth leaf edges with the device's own edge smoothing
    m.defines=Object.assign({},m.defines,{KK_SOFT4:''});
    m.onBeforeCompile=sh=>{
      sh.uniforms.uLite=GFX_LITE;sh.vertexShader='uniform float uLite;\n'+sh.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nif(uv.x>1.5&&uLite>0.5)gl_Position=vec4(2.0,2.0,2.0,1.0);');
      sh.uniforms.uSnowOn=NAT.snow;sh.uniforms.uSunD=sky.material.uniforms.sunDir;sh.uniforms.uSunC={value:sun.color};sh.uniforms.uThin={value:map===NAT.leafTex?0.24:0.08};
      sh.fragmentShader='uniform float uSnowOn;uniform float uThin;uniform vec3 uSunD;uniform vec3 uSunC;\n'+sh.fragmentShader
        // far away the mip levels thin the leaves out: give the coverage back, and keep the edge one pixel wide
        .replace('#include <alphatest_fragment>',`{vec2 kkD=fwidth(vUv)*200.0;diffuseColor.a*=1.0+0.28*max(0.0,log2(max(max(kkD.x,kkD.y),1.0)));
          diffuseColor.a=clamp((diffuseColor.a-0.42)/max(fwidth(diffuseColor.a),0.001)+0.5,0.0,1.0);}
          #include <alphatest_fragment>`)
        // both sides of a card take the crown's normal, so the light does not jump from card to card
        .replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal=normalize(vNormal);')
        // the highlight was too faint to see (specular 0x10140c), but cost as much as the light itself
        .replace('#include <lights_phong_pars_fragment>',THREE.ShaderChunk.lights_phong_pars_fragment.replace(/reflectedLight\.directSpecular \+=[^;]*;/,''))
        .replace('#include <lights_phong_fragment>',`vec3 kkUp=inverseTransformDirection(normal,viewMatrix);
          float kkSn=uSnowOn*smoothstep(0.12,0.62,kkUp.y+(diffuseColor.g-0.3)*0.9);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.90,0.93,0.98)*(0.72+0.28*vColor.g),kkSn);
          vec3 kkLeaf=diffuseColor.rgb;
          #include <lights_phong_fragment>`)
        .replace('#include <tonemapping_fragment>',`{vec3 kkL=normalize((viewMatrix*vec4(uSunD,0.0)).xyz);
          float kkT=pow(clamp(dot(-normalize(vViewPosition),kkL)*0.5+0.5,0.0,1.0),4.0)*uThin*(1.0-kkSn);
          gl_FragColor.rgb+=kkLeaf*uSunC*vec3(1.05,1.0,0.45)*kkT*vColor.g;}
          #include <tonemapping_fragment>`);
    };
    const dm=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map,alphaTest:0.4});dm.side=THREE.DoubleSide;
    m.userData.kkDepth=dm;m.userData.kkLeaf=true;m.userData.sway=true;return m;
  }
  NAT.leafMat=foliage(NAT.leafTex);NAT.pineMat=foliage(NAT.needleTex);NAT.bushMat=foliage(NAT.leafTex);

  // grass: lit from above on both sides (three.js would light the back of every card from below, almost black)
  NAT.grassMat=function(o){
    const m=new THREE.MeshLambertMaterial(Object.assign({vertexColors:true,side:THREE.DoubleSide,map:NAT.grassTex,alphaTest:0.4},KEEP,o||{}));m.alphaToCoverage=true;m.defines={KK_SOFT4:''};return m;
  };
  NAT.bothSides=sh=>{sh.fragmentShader=sh.fragmentShader.split('( gl_FrontFacing )').join('( true )');};

  /* ---------- Soft dots and smoke ---------- */
  NAT.dotTex=(function(){const c=document.createElement('canvas');c.width=c.height=32;const g=c.getContext('2d'),r=g.createRadialGradient(16,16,1,16,16,16);
    r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.45,'rgba(255,255,255,.8)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,32,32);return new THREE.CanvasTexture(c);})();
  // billowing smoke: soft at the rim, lighter on top, so a puff never shows corners
  NAT.smokeTex=(function(){const S=128,n=fbm(S,[32,16,8,4]),c=document.createElement('canvas');c.width=c.height=S;const g=c.getContext('2d'),id=g.createImageData(S,S);
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){const u=(x+0.5)/S*2-1,v=(y+0.5)/S*2-1,r=Math.hypot(u,v),q=n[y*S+x],a=smooth((1-r)*1.7+(q-0.5)*1.5-0.12)*smooth((1-r)*5),l=c8(205+(q-0.5)*90-v*34),k=(y*S+x)*4;
      id.data[k]=id.data[k+1]=id.data[k+2]=l;id.data[k+3]=c8(a*255);}
    g.putImageData(id,0,0);return new THREE.CanvasTexture(c);})();
  const cl=new THREE.Color();
  NAT.smoke=function(color,opacity,size){   // always faces the camera; takes on the darkness of the night
    const m=new THREE.Sprite(new THREE.SpriteMaterial({map:NAT.smokeTex,color:cl.set(color).multiplyScalar(typeof LOOK!=='undefined'?0.35+0.65*LOOK.day.value:1),transparent:true,opacity,depthWrite:false,rotation:Math.random()*TAU}));
    m.geometry=size===2.6?NAT.smokeBig||(NAT.smokeBig=new THREE.PlaneGeometry(2.6,2.6)):NAT.smokeSmall||(NAT.smokeSmall=new THREE.PlaneGeometry(1.05,1.05));return m;
  };

  /* ---------- Geometry helpers ---------- */
  function Buf(){this.p=[];this.n=[];this.u=[];this.c=[];}
  Buf.prototype.v=function(p,n,u,v,c){this.p.push(p.x,p.y,p.z);this.n.push(n.x,n.y,n.z);this.u.push(u,v);this.c.push(c[0],c[1],c[2]);};
  Buf.prototype.geo=function(){const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(this.p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(this.n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(this.u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(this.c,3));return g;};
  const V=(x,y,z)=>new THREE.Vector3(x,y,z),dirR=()=>{const y=rr(-1,1),a=R()*TAU,q=Math.sqrt(1-y*y);return V(Math.cos(a)*q,y,Math.sin(a)*q);};
  // one card: centre p, facing f, size s; the normals fan out from the crown centre
  function card(b,p,f,s,cen,cc,tint,shade,inner){   // inner: left out by „Laub und Boden vereinfachen“ (marked by a shift of the picture that changes nothing)
    const up=Math.abs(f.y)>0.95?V(1,0,0):V(0,1,0),x=V(0,0,0).crossVectors(up,f).normalize(),y=V(0,0,0).crossVectors(f,x),a=R()*TAU,ca=Math.cos(a)*s/2,sa=Math.sin(a)*s/2;
    const q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{const w=p.clone().addScaledVector(x,i*ca-j*sa).addScaledVector(y,i*sa+j*ca);
      const n=w.clone().sub(cen).multiplyScalar(0.8).add(w.clone().sub(cc).multiplyScalar(0.7));n.y+=0.25*s;n.normalize();
      return {w,n,u:(i+1)/2,v:(j+1)/2,c:shade(w).map((k,m)=>k*tint[m])};});
    for(const k of [0,1,2,0,2,3])b.v(q[k].w,q[k].n,q[k].u+(inner?2:0),q[k].v,q[k].c);
  }
  // a bent, tapered tube for trunks and boughs
  function limb(b,pts,rad,sides,uvL,tint){
    const rings=pts.map((p,i)=>{const d=(pts[Math.min(i+1,pts.length-1)].clone().sub(pts[Math.max(i-1,0)])).normalize(),x=V(0,0,0).crossVectors(Math.abs(d.y)>0.9?V(1,0,0):V(0,1,0),d).normalize(),z=V(0,0,0).crossVectors(d,x);
      return [...Array(sides+1)].map((_,k)=>{const a=k/sides*TAU,flare=i===0&&uvL>1?1+0.22*Math.sin(a*3+1):1,n=x.clone().multiplyScalar(Math.cos(a)).addScaledVector(z,Math.sin(a));
        return {w:p.clone().addScaledVector(n,rad[i]*flare),n,u:k/sides*2,v:i/(pts.length-1)*uvL};});});
    const T=t=>t.map(k=>k);
    for(let i=0;i<rings.length-1;i++)for(let k=0;k<sides;k++){const A=rings[i][k],B=rings[i][k+1],C=rings[i+1][k+1],D=rings[i+1][k];
      for(const o of [A,C,B,A,D,C])b.v(o.w,o.n,o.u,o.v,T(tint));}
  }
  const LEAF=[[0.36,0.44,0.20],[0.42,0.50,0.23],[0.33,0.42,0.19],[0.47,0.52,0.24],[0.50,0.50,0.22]];   // oak, beech, dark, light, a touch of autumn

  /* ---------- A broad-leaved tree: trunk, boughs, about ten leafy clusters ---------- */
  NAT.leafTree=function(s,kind){
    const wood=new Buf(),lv=new Buf(),tint=LEAF[kind%LEAF.length].map(v=>v*rr(1.5,1.75)),lean=V(rr(-0.18,0.18)*s,0,rr(-0.18,0.18)*s),top=V(lean.x,1.75*s,lean.z);
    limb(wood,[V(0,-0.15,0),V(lean.x*0.1,0.3*s,lean.z*0.1),V(lean.x*0.5,1.0*s,lean.z*0.5),top,V(lean.x*1.5,2.7*s,lean.z*1.5)],[0.36*s,0.22*s,0.17*s,0.14*s,0.05*s],9,3,[1,1,1]);
    const cen=V(lean.x,2.95*s,lean.z),n=10;
    const cl=[V(cen.x,cen.y+1.12*s,cen.z)];
    for(let i=1;i<n;i++){const low=i<6,a=i*2.4+rr(-0.3,0.3),r=(low?1.02:0.68)*s*rr(0.88,1.12);cl.push(V(cen.x+Math.cos(a)*r,cen.y+(low?rr(-0.55,0.05):rr(0.42,0.8))*s,cen.z+Math.sin(a)*r));}
    cl.forEach((c,i)=>{
      if(i%2)limb(wood,[top.clone().add(V(0,-0.25*s,0)),top.clone().lerp(c,0.55).add(V(0,-0.1*s,0)),c],[0.075*s,0.05*s,0.015*s],5,1,[0.9,0.9,0.9]);
      const cr=0.66*s*rr(0.9,1.12);
      for(let k=0;k<11;k++){const d=dirR();if(d.y<-0.3)d.y*=0.5;const p=c.clone().addScaledVector(d,cr*rr(0.45,0.95)),f=d.clone().add(dirR().multiplyScalar(0.7)).normalize();
        card(lv,p,f,rr(0.82,1.14)*s,cen,c,tint,w=>{const o=w.clone().sub(cen).length()/(1.75*s),h=(w.y-cen.y)/(1.6*s),k2=clamp(0.40+0.42*o+0.22*h+0.14*(w.y-c.y)/cr,0.3,1.12);return [k2,k2,k2*0.96];},p.distanceTo(cen)<0.86*s);}
    });
    NAT.trees++;return {wood:wood.geo(),leaves:lv.geo(),pine:null};
  };

  /* ---------- A fir ---------- */
  NAT.pineTree=function(H,Rm){
    const wood=new Buf(),lv=new Buf(),s=H/5,k0=rr(0.86,1.08),tint=[0.66*k0,0.84*k0,0.60*k0];
    limb(wood,[V(0,-0.15,0),V(0,0.25*s,0),V(0,H*0.5,0),V(0,H*0.97,0)],[0.27*s,0.17*s,0.1*s,0.015*s],8,4,[0.85,0.82,0.8]);
    const N=Math.round(clamp(H*3.4,14,30)),wide=Rm>2.2?1.6:1,y0=H*0.11;
    for(let i=0;i<N;i++){
      const t=i/(N-1),y=y0+(H*0.95-y0)*Math.pow(t,0.92),L=Math.max(0.22*s,Rm*Math.pow(1-t,0.88)),n=Math.round((t<0.4?8:t<0.75?7:t<0.92?6:5)*wide),off=R()*TAU;
      for(let k=0;k<n;k++){
        const a=off+k/n*TAU+rr(-0.18,0.18),l=L*rr(0.84,1.12),d=V(Math.cos(a),0,Math.sin(a)),side=V(-d.z,0,d.x),roll=rr(-0.32,0.32),w=Math.max(l*0.86/Math.sqrt(wide),0.42*s),drop=0.30*(1-t)+0.02,rise=t>0.85?0.55:0;
        const at=(u,q)=>{const p=d.clone().multiplyScalar(l*u);p.y=y+l*(0.10*u+rise*u-drop*u*u*1.35);p.addScaledVector(side,q*w*0.5);p.y+=q*roll*w*0.5-Math.abs(q)*w*0.10;return p;};
        const nn=(u,q)=>V(d.x*0.62+side.x*q*0.35,0.62-0.15*u,d.z*0.62+side.z*q*0.35).normalize();
        for(const [u0,u1] of [[0.02,0.55],[0.55,1.0]])for(const e of [[u0,-1],[u0,1],[u1,1],[u0,-1],[u1,1],[u1,-1]]){
          const sh=0.36+0.80*e[0],c=[tint[0]*sh,tint[1]*sh,tint[2]*sh];lv.v(at(e[0],e[1]),nn(e[0],e[1]),(e[1]+1)/2,e[0]*0.97+0.015,c);}
      }
    }
    NAT.trees++;return {wood:wood.geo(),leaves:lv.geo(),pine:{H,R:Rm,y0}};
  };
  // one flat, rounded clump of foliage (the storeys of a rainforest crown), radius r, n cards
  NAT.clump=function(r,n,kind){
    const b=new Buf(),cen=V(0,-r*0.25,0),tint=[[0.40,0.54,0.24],[0.47,0.61,0.27],[0.55,0.66,0.27],[0.36,0.50,0.27]][kind%4].map(v=>v*1.35);
    for(let i=0;i<n;i++){const d=dirR();if(d.y<-0.2)d.y*=0.3;d.normalize();const q=rr(0.55,1.02),p=V(d.x*r*0.86,d.y*r*0.5,d.z*r*0.86).multiplyScalar(q);
      card(b,p,V(d.x,d.y+0.7,d.z).normalize().add(dirR().multiplyScalar(0.55)).normalize(),r*rr(0.72,0.98),cen,V(0,0,0),tint,w=>{const k=clamp(0.55+0.65*w.y/r+0.28*Math.hypot(w.x,w.z)/r,0.3,1.12);return [k,k,k*0.95];},q<0.70);}
    NAT.trees++;return b.geo();
  };
  // a whole fir as a group, for the big trees of the city and the market
  NAT.firGroup=function(H,R){
    const T=NAT.pineTree(H,R),g=new THREE.Group(),lv=new THREE.Mesh(T.leaves,NAT.pineMat);lv.customDepthMaterial=NAT.pineMat.userData.kkDepth;
    g.add(new THREE.Mesh(T.wood,trunkMat));g.add(lv);return g;
  };
  // a palm frond: narrow leaflets on both sides of the rib
  NAT.frondTex=cutoutTex(128,256,[110,140,70],(g,W,H)=>{
    for(let i=0;i<64;i++){const t=i/64,y=H*(0.98-t*0.92),L=W*0.48*Math.sin(Math.PI*Math.min(1,0.16+t*0.86))*rr(0.9,1.05);
      for(const s of [-1,1]){const v=rr(0.75,1.1);g.fillStyle=`rgb(${c8(176*v)},${c8(208*v)},${c8(118*v)})`;g.beginPath();g.moveTo(W/2,y-2.2);g.quadraticCurveTo(W/2+s*L*0.5,y-L*0.32-3,W/2+s*L,y-L*0.62);g.quadraticCurveTo(W/2+s*L*0.5,y-L*0.22+3,W/2,y+2.2);g.fill();}}
    g.strokeStyle='rgb(196,190,120)';g.lineWidth=3;g.beginPath();g.moveTo(W/2,H);g.lineTo(W/2,H*0.04);g.stroke();
  });
  NAT.frondMat=c=>{const m=NAT.grassMat({color:c,map:NAT.frondTex,vertexColors:false});m.onBeforeCompile=NAT.bothSides;m.userData.kkDepth=new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking,map:NAT.frondTex,alphaTest:0.4});return m;};
  // a meadow flower: five petals round a yellow eye
  NAT.flower=function(){
    const p=[],n=[],c=[],y=0.02,add=(a,b,d,k)=>{p.push(...a,...b,...d);for(let i=0;i<3;i++){n.push(0,1,0);c.push(...k);}};
    for(let i=0;i<6;i++){const a=i/6*TAU,w=0.36,r=0.095,P=(b,q,h)=>[Math.cos(b)*q,h,Math.sin(b)*q];
      add([0,y-0.012,0],P(a+w,r*0.72,y+0.012),P(a,r,y+0.004),[1,1,1]);add([0,y-0.012,0],P(a,r,y+0.004),P(a-w,r*0.72,y+0.012),[0.9,0.9,0.9]);
      add([0,y+0.022,0],P(a+0.53,0.026,y+0.012),P(a-0.53,0.026,y+0.012),[1.0,0.78,0.2]);}
    add([-0.007,-0.24,0],[0.007,-0.24,0],[0,y,0],[0.42,0.55,0.26]);add([0,-0.24,-0.007],[0,-0.24,0.007],[0,y,0],[0.42,0.55,0.26]);
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;
  };
  NAT.bush=function(){
    const b=new Buf(),cen=V(0,-0.1,0);
    for(let i=0;i<30;i++){const d=dirR();d.y=Math.abs(d.y)*0.9-0.05;d.normalize();const q=rr(0.7,1.05),p=V(d.x*0.6,d.y*0.62,d.z*0.6).multiplyScalar(q);
      card(b,p,d.clone().add(dirR().multiplyScalar(0.6)).normalize(),rr(0.6,0.85),cen,cen,[1,1,1],w=>{const k=clamp(0.42+0.6*(w.y+0.1)+0.16*Math.hypot(w.x,w.z),0.34,1.1);return [k,k,k];},q<0.80);}
    return b.geo();
  };
  // a tuft: three crossed cards; the lower edge is dark, so it sits in the ground instead of floating on it
  NAT.tuft=function(){
    const p=[],n=[],u=[],c=[];
    for(let i=0;i<3;i++){const a=i/3*Math.PI+0.2,x=Math.cos(a)*0.34,z=Math.sin(a)*0.34,h=0.46;
      const q=[[-x,0,-z,0,0],[x,0,z,1,0],[x*1.08,h,z*1.08,1,1],[-x*1.08,h,-z*1.08,0,1]];
      for(const k of [0,1,2,0,2,3]){const v=q[k];p.push(v[0],v[1],v[2]);n.push(0,1,0);u.push(v[3],v[4]);const s=v[4]?1.12:0.74;c.push(s,s,s);}}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));
    g.setAttribute('uv',new THREE.Float32BufferAttribute(u,2));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;
  };

  /* ---------- Rocks ---------- */
  const h3=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-Math.floor(s);};
  const n3=(x,y,z)=>{const X=Math.floor(x),Y=Math.floor(y),Z=Math.floor(z),u=smooth(x-X),v=smooth(y-Y),w=smooth(z-Z),L=(a,b,t)=>a+(b-a)*t;
    return L(L(L(h3(X,Y,Z),h3(X+1,Y,Z),u),L(h3(X,Y+1,Z),h3(X+1,Y+1,Z),u),v),L(L(h3(X,Y,Z+1),h3(X+1,Y,Z+1),u),L(h3(X,Y+1,Z+1),h3(X+1,Y+1,Z+1),u),v),w);};
  NAT.noise3=n3;
  NAT.rock=function(r,detail,tone){
    const g=new THREE.IcosahedronGeometry(1,detail),P=g.attributes.position,o=R()*50,planes=[...Array(9)].map(()=>({d:dirR(),k:rr(0.62,0.9)}));
    const col=[],uv=[],nor=[],v=V(0,0,0),key=[],acc=new Map();
    for(let i=0;i<P.count;i++){
      v.fromBufferAttribute(P,i).normalize();let q=1;
      for(const pl of planes){const c=v.dot(pl.d);if(c>0.05)q=Math.min(q,pl.k/c);}   // cut flat faces, like broken stone
      q*=0.90+0.22*n3(v.x*2.2+o,v.y*2.2,v.z*2.2)+0.08*n3(v.x*6+o,v.y*6,v.z*6);
      v.multiplyScalar(q*r);v.y*=0.82;P.setXYZ(i,v.x,v.y,v.z);
    }
    const a=V(0,0,0),b=V(0,0,0),c=V(0,0,0),fn=[];
    for(let i=0;i<P.count;i+=3){a.fromBufferAttribute(P,i);b.fromBufferAttribute(P,i+1);c.fromBufferAttribute(P,i+2);const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize();fn.push(n);
      for(let k=0;k<3;k++){const s=[P.getX(i+k),P.getY(i+k),P.getZ(i+k)].map(x=>Math.round(x*1000)).join();key.push(s);(acc.get(s)||acc.set(s,[]).get(s)).push(n);}}
    for(let i=0;i<P.count;i++){
      const n=fn[(i/3)|0],m=V(0,0,0);for(const q of acc.get(key[i]))if(q.dot(n)>0.80)m.add(q);m.normalize();nor.push(m.x,m.y,m.z);   // smooth along a face, sharp at the edges
      const x=P.getX(i),y=P.getY(i),z=P.getZ(i),ax=Math.abs(n.x),ay=Math.abs(n.y),az=Math.abs(n.z);
      if(ay>ax&&ay>az)uv.push(x*0.55+o,z*0.55);else if(ax>az)uv.push(z*0.55,y*0.55+o);else uv.push(x*0.55,y*0.55+o);
      const k=(0.62+0.42*smooth((y/r+0.75)/1.2))*(0.9+0.22*n3(x*1.3+o,y*1.3,z*1.3)),moss=NAT.snow.value||VOLCANO||URBAN?0:clamp((m.y-0.35)*1.4,0,1)*smooth((n3(x*2+o,y*2,z*2)-0.42)/0.25)*0.55;
      const T=tone||[1,0.97,0.91];col.push(k*(T[0]*(1-moss)+0.52*moss),k*(T[1]*(1-moss)+0.60*moss),k*(T[2]*(1-moss)+0.32*moss));
    }
    g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
    NAT.rocks++;return g;
  };
  NAT.rockMat=new THREE.MeshPhongMaterial({color:VOLCANO?0x5c5652:0xb0aca4,map:TX.rock,normalMap:TX.rockN,normalScale:new THREE.Vector2(0.9,0.9),vertexColors:true,specular:0x1c1c1c,shininess:14});
  NAT.rockMat.onBeforeCompile=sh=>{
    sh.uniforms.uSnowOn=NAT.snow;
    sh.fragmentShader='uniform float uSnowOn;\n'+sh.fragmentShader.replace('#include <lights_phong_fragment>',`{float kkUp=inverseTransformDirection(normal,viewMatrix).y;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(0.92,0.95,0.99),uSnowOn*smoothstep(0.42,0.72,kkUp+(diffuseColor.r-0.5)*0.35));}
      #include <lights_phong_fragment>`);
  };
})();
