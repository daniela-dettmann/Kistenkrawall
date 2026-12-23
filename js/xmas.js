/* Kistenkrawall: Weihnachtsedition.
   Jedes Jahr automatisch vom 1. November bis 10. Januar (Datum des Geräts). Im Menü abschaltbar
   (kk-xmas=off). Zum Testen: ?weihnachten erzwingt sie, ?normal schaltet sie aus.

   Die Datei legt sich über das fertig geladene Spiel, ohne den übrigen Code zu verändern:
   - Funktionen, die Figuren, Fahrzeuge, Kisten und Schüsse bauen, werden umhüllt und schmücken ihr Ergebnis.
   - Die beim Laden gebaute Welt (Bäume, Gelände, Wasser, Brücken, Hauptquartiere) wird nachträglich dekoriert.
   Viele gleiche Kleinteile (Christbaumkugeln, Schneehauben, Lichter) sind InstancedMeshes: ein Zeichenaufruf statt hunderte. */
'use strict';
// XMAS and xmasSeason() are decided in core.js, so every file built before this one knows them too
const XMAS_FORCED=/weihnachten/i.test(location.search+location.hash);
/* How much snow lies at a spot, 0 (a thin dusting, grass shows through) to 1 (deep, fresh snow). Smooth value noise
   in two sizes, so there are wide deep fields, thin patches and everything in between. Used for the ground, the grass
   and the drifts (snow.js). */
function snowCover(x,z){
  const hash=(i,j)=>{const s=Math.sin(i*127.1+j*311.7)*43758.5453;return s-Math.floor(s);};
  const vn=(x,z)=>{const i=Math.floor(x),j=Math.floor(z),fx=x-i,fz=z-j,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);
    return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
  const n=vn(x/17+3.1,z/17+7.7)*0.68+vn(x/6.5+11.3,z/6.5+1.9)*0.32;
  return Math.max(0,Math.min(1,(n-0.3)*2.1));
}

/* ----- menu: toggle (only in season or when forced) ----- */
(function(){
  const btn=$('#xmasToggle');if(!btn)return;
  if(!xmasSeason()&&!XMAS_FORCED)return;
  const row=$('#xmasRow');if(row)row.hidden=false;btn.setAttribute('aria-checked',XMAS?'true':'false');
  btn.addEventListener('click',()=>{
    if(typeof MP!=='undefined'&&MP){toast('Im Mehrspieler nicht umschaltbar',1.8);return;}
    try{localStorage.setItem('kk-xmas',XMAS?'off':'on');}catch(e){}
    // the page reloads; a running round is saved and continues paused afterwards
    if(state==='play'||state==='pause'){writeSave();try{sessionStorage.setItem('kk-autoresume','1');}catch(e){}}
    const u=new URL(location.href);u.search='';u.hash='';location.replace(u.href);
  });
})();

if(XMAS)(function(){
  document.documentElement.classList.add('xmas');
  {const h=$('.logo');if(h)h.innerHTML='<span class="kis">Kisten</span><span>krawall</span>';}

  const RED=0xd42b2b,GREEN=0x1f8a3c,GOLD=0xffc93c,WHITE=0xf4f8ff;
  const ORN=[0xd42b2b,0xffc93c,0x2f6fd6,0x1f9a4a,0xe8e8f0,0xc23bd4];
  const shiny=c=>new THREE.MeshPhongMaterial({color:c,specular:0xffffff,shininess:110});
  const matte=c=>new THREE.MeshLambertMaterial({color:c});
  const snowMat=new THREE.MeshLambertMaterial({color:0xdde5f0,emissive:0x1a2230});
  const add=(parent,geo,mat,x,y,z)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=true;parent.add(m);return m;};
  function stripeTex(a,b,n){return canvasTex(64,(g,S)=>{g.fillStyle=a;g.fillRect(0,0,S,S);g.fillStyle=b;const w=S/n;for(let i=-n;i<n*2;i+=2){g.beginPath();g.moveTo(i*w,0);g.lineTo(i*w+w,0);g.lineTo(i*w+w+S,S);g.lineTo(i*w+S,S);g.fill();}});}
  const candy=new THREE.MeshPhongMaterial({map:stripeTex('#ffffff','#d42b2b',4),shininess:60,specular:0x666666});
  // collect instance placements, build one InstancedMesh per kind at the end
  function instanced(geo,mat,items){
    if(!items.length)return null;
    const im=new THREE.InstancedMesh(geo,mat,items.length),d=new THREE.Object3D(),c=new THREE.Color();
    items.forEach((it,i)=>{d.position.copy(it.p);d.rotation.set(it.rx||0,it.ry||0,it.rz||0);d.scale.copy(it.s||new THREE.Vector3(1,1,1));d.updateMatrix();im.setMatrixAt(i,d.matrix);if(it.c!=null)im.setColorAt(i,c.set(it.c));});
    im.castShadow=geo.type!=='SphereGeometry';scene.add(im);return im;   // tiny baubles and lights: no shadow, they are far too small to see one
  }
  const V=(x,y,z)=>new THREE.Vector3(x,y,z);

  // Winter light: nearly white sun, bluish sky light and blue shadows, so the snow reads as snow and not as sand
  if(XSNOW&&!MOUNTAIN){
    MOOD.sun=[new THREE.Color(0xfff6ec),new THREE.Color(0xffd6c2)];
    MOOD.sky=[new THREE.Color(0xdfeaff),new THREE.Color(0xd9d4ee)];
    MOOD.hor=[new THREE.Color(0xd3dfec),new THREE.Color(0xe9c4b4)];
    MOOD.top=[new THREE.Color(0x5d8fc9),new THREE.Color(0x56679c)];
    hemi.groundColor.set(0x8ea2c4);
  }
  /* ---------- Gelände, Wasser, Gras, Schneewälle ---------- */
  scene.traverse(o=>{
    if(!o.isMesh)return;
    if(XSNOW&&!MOUNTAIN&&!MARKET&&o.material&&o.material.map===TX.ground&&o.geometry.attributes.color){   // the market keeps its cobblestones (world.js)
      const p=o.geometry.attributes.position,col=o.geometry.attributes.color,snow=new THREE.Color(0xffffff),dirt=new THREE.Color(0xa7a9ac),deep=new THREE.Color(0xf4f8ff),c=new THREE.Color(),tmpG=new THREE.Color();
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),z=p.getZ(i),h=p.getY(i);
        // sand stays free only at the river and the sea; a hollow inland lies just as low but is full of snow
        const shore=Math.max(smooth((BANK+3.4-Math.abs(z))/1.8),smooth((Math.max(Math.abs(x),Math.abs(z))-49)/3)),sand=shore*smooth((-0.5-h)/0.35);if(h<-1.05&&sand>0.98)continue;
        c.setRGB(col.getX(i),col.getY(i),col.getZ(i));
        // thin snow: the ground shows through as a cool grey green; deep snow: pure white with a touch of blue in the shade
        const path=pathDist(x,z),sc=snowCover(x,z),k=(0.80+0.19*sc)*(1-sand)+(h<-1.05?0:0.4)*sand;
        {const g=(c.r+c.g+c.b)/3;c.lerp(tmpG.setRGB(g*0.98,g*0.99,g*1.02),0.94*(1-sand));}   // under a thin layer everything looks grey, not green or sandy
        c.lerp(snow,k);if(sc>0.75)c.lerp(deep,(sc-0.75)*1.2);if(path<2.0)c.lerp(dirt,(1-path/2)*0.38);   // trodden snow: greyer, not sandy
        col.setXYZ(i,c.r,c.g,c.b);
      }
      col.needsUpdate=true;
    }
    if(!VOLCANO&&o.material&&o.position.y===-1.65&&o.material.transparent){o.material.color.set(0x4f9fc9);}
  });
  // grass: frosted where the snow is deep, still green where it is thin (and shorter in deep snow, it is half buried)
  scene.traverse(o=>{if(o.isInstancedMesh&&o.count>2000){const c=new THREE.Color(),m=new THREE.Matrix4(),P=new THREE.Vector3(),Q=new THREE.Quaternion(),S=new THREE.Vector3();let keep=0;for(let i=0,n=o.count;i<n;i++){o.getMatrixAt(i,m);m.decompose(P,Q,S);const sc=snowCover(P.x,P.z);o.getColorAt(i,c);
      // only where the snow is thin do tufts still stick out, dry and dark; elsewhere it covers them
      const hs=Math.sin(P.x*127.1+P.z*311.7)*43758.5453;if(hs-Math.floor(hs)>0.62-0.85*sc)continue;
      c.lerp(new THREE.Color(0x8a7650),0.7).multiplyScalar(0.78);o.setColorAt(keep,c);S.multiplyScalar(0.85);S.y*=1-0.35*sc;m.compose(P,Q,S);o.setMatrixAt(keep++,m);}o.count=keep;o.instanceColor.needsUpdate=true;o.instanceMatrix.needsUpdate=true;}
    else if(o.isInstancedMesh&&o.count>200&&o.count<=2000&&o.geometry.type==='IcosahedronGeometry'){const c=new THREE.Color();for(let i=0;i<o.count;i++)o.setColorAt(i,c.set(ORN[i%ORN.length]));o.instanceColor.needsUpdate=true;
      // these were the summer flowers: a few lost baubles lying in the snow, not hundreds hovering above it
      o.count=Math.min(o.count,45);const m=new THREE.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);m.elements[13]-=0.19;o.setMatrixAt(i,m);}o.instanceMatrix.needsUpdate=true;}});
  bagMat.color.set(0xf2f6ff);bagMat.emissive=new THREE.Color(0x141c26);
  rockMat.color.set(0xc9ccd2);

  /* ---------- Bäume: geschmückte Tannen, Schneehauben ---------- */
  const balls=[],stars=[],caps=[],tmp=new THREE.Vector3();
  scene.updateMatrixWorld(true);
  scene.traverse(o=>{
    if(!o.isMesh)return;
    if(o.userData.kkPine){   // the firs of nature.js: baubles on the tips of the branches, a star on top
      const {H,R,y0}=o.userData.kkPine,n=Math.round(14+R*8);
      for(let i=0;i<n;i++){const t=Math.pow(i/n,1.25)*0.9,a=i*2.4+srand()*0.4,r=R*Math.pow(1-t,0.82)*0.97;
        tmp.set(Math.cos(a)*r,y0+(H*0.95-y0)*t-r*0.22,Math.sin(a)*r);o.localToWorld(tmp);balls.push({p:tmp.clone(),c:ORN[Math.floor(srand()*ORN.length)],s:V(1,1,1).multiplyScalar(0.8+srand()*0.5)});}
      tmp.set(0,H*1.02,0);o.localToWorld(tmp);stars.push({p:tmp.clone(),s:V(1,1,1).multiplyScalar(0.26),ry:srand()*3});
    }
    if(pineMat.includes(o.material)&&o.geometry.type==='ConeGeometry'){
      const pr=o.geometry.parameters,r=pr.radius,h=pr.height;
      const n=Math.max(4,Math.round(r*5));
      for(let i=0;i<n;i++){
        const a=i/n*TAU+srand()*0.4,dy=-0.32*h+srand()*0.12*h,rr=r*(0.5-dy/h)*1.02;
        tmp.set(Math.cos(a)*rr,dy,Math.sin(a)*rr);o.localToWorld(tmp);
        balls.push({p:tmp.clone(),c:ORN[Math.floor(srand()*ORN.length)],s:V(1,1,1).multiplyScalar(0.8+srand()*0.5)});
      }
      tmp.set(0,h*0.5+0.12,0);o.localToWorld(tmp);
      const above=o.parent.children.some(s=>s!==o&&s.geometry&&s.geometry.type==='ConeGeometry'&&s.position.y>o.position.y);
      if(!above)stars.push({p:tmp.clone(),s:V(1,1,1).multiplyScalar(r*0.42+0.12),ry:srand()*3});
      // a little snow on the branches
      tmp.set(0,-0.18*h,0);o.localToWorld(tmp);caps.push({p:tmp.clone(),s:V(r*0.9,0.12,r*0.9)});
    }
    if(leafPal.includes(o.material)&&o.geometry.parameters){
      const r=o.geometry.parameters.radius;
      tmp.set(0,r*0.55,0);o.localToWorld(tmp);
      caps.push({p:tmp.clone(),s:V(r*0.86,r*0.34,r*0.86),ry:srand()*3});
    }
  });
  instanced(new THREE.SphereGeometry(0.11,6,4),new THREE.MeshPhongMaterial({color:0xffffff,specular:0xffffff,shininess:120}),balls);
  instanced(new THREE.OctahedronGeometry(1,0),new THREE.MeshBasicMaterial({color:GOLD}),stars);
  {const capMat=snowMat.clone();capMat.userData.sway=true;instanced(new THREE.IcosahedronGeometry(1,0),capMat,caps);}   // snow on the crowns sways with them (look.js)

  /* ---------- Lichterketten an den Brücken ---------- */
  {const lights=[];for(const bx of BRIDGES){if((MOUNTAIN&&bx>0)||VOLCANO||URBAN)continue;const cw=crossW(bx)-0.05;for(const sx of [-cw,cw])for(const side of [-1,1])for(let k=0;k<9;k++)
     lights.push({p:V(bx+sx,1.12,side*(2.9+k*0.79)),c:[RED,GOLD,0x3fa0ff,0x3fd46a][(k+(sx>0?1:0))%4]});}
   const lm=instanced(new THREE.SphereGeometry(0.085,6,4),new THREE.MeshBasicMaterial({color:0xffffff}),lights);if(lm)lm.castShadow=false;}

  /* ---------- Hauptquartiere als Lebkuchenhäuser ---------- */
  const ginger=texMat(0xb86a32,canvasTex(128,(g,S)=>{
    const n=fbm(S,[32,8]);paintPixels(g,S,(x,y)=>{const k=0.85+n[y*S+x]*0.25;return [c8(190*k),c8(112*k),c8(58*k)];});
    g.fillStyle='rgba(255,255,255,.9)';for(let i=0;i<5;i++){g.beginPath();g.arc(16+i*24,10,7,0,Math.PI);g.fill();}
    g.strokeStyle='rgba(255,255,255,.8)';g.lineWidth=3;g.beginPath();for(let x=0;x<=S;x+=8)g.lineTo(x,S-10+Math.sin(x*0.4)*4);g.stroke();
  }),0.05,{shininess:8});
  for(const hq of hqs){
    const g=hq.g;
    const body=g.children.find(c=>c.isMesh&&c.geometry.type==='BoxGeometry'&&c.geometry.parameters.width===4.2);
    if(body)body.material=ginger;
    const icing=add(g,new THREE.BoxGeometry(4.9,0.28,4.1),snowMat,0,2.82,0);icing.receiveShadow=true;
    for(let i=0;i<14;i++){const a=i/14;const x=-2.35+a*4.7;add(g,new THREE.SphereGeometry(0.16,8,6),snowMat,x,2.66,2.05).scale.y=1.6;add(g,new THREE.SphereGeometry(0.16,8,6),snowMat,x,2.66,-2.05).scale.y=1.6;}
    for(let i=0;i<7;i++)add(g,new THREE.SphereGeometry(0.17,10,8),shiny(ORN[i%ORN.length]),-1.9+i*0.63,3.03,1.85);
    for(const sx of [-1,1])for(const sz of [-1,1]){const cc=add(g,new THREE.CylinderGeometry(0.2,0.2,2.55,10),candy,sx*2.05,1.27,sz*1.65);cc.material=candy;}
    // a team-coloured wreath on the door keeps both houses easy to tell apart
    const wreath=add(g,new THREE.TorusGeometry(0.42,0.13,8,18),matte(GREEN),0,1.15,1.82);
    add(g,new THREE.SphereGeometry(0.13,8,6),matte(TEAMC[hq.team]),0,0.75,1.86);
    wreath.add(new THREE.Mesh(new THREE.TorusGeometry(0.42,0.04,6,18),matte(TEAMC[hq.team])));
  }

  /* ---------- Kisten als Geschenke ---------- */
  // the presents themselves (paper, lid, ribbon, bow) are built in models.js
  M.blau.color.set(0x1f55bf);M.gelb.color.set(0xeaa517);M.gold.color.set(0xffc93c);
  M.chute.map=stripeTex('#ffffff','#d42b2b',6);M.chute.color.set(0xffffff);M.chute.needsUpdate=true;
  function addBow(c){c.bow=true;}
  const _spawnCrate=spawnCrate;
  spawnCrate=function(x,z,sky,gold,sort){const c=_spawnCrate(x,z,sky,gold,sort);addBow(c);return c;};
  for(const c of crates)addBow(c);

  /* ---------- Kostüme ---------- */
  const COSTUMES=['santa','elf','snowman','elf','santa'];let costumeN=0;
  const {Hull,B,bend}=HULL,K=HK,FUR=0xf7f8fb,FELT=0xb81f24,GRN=0x1c7a38,BLK=0x1b1b20,SKIN=0xf0c49c,GLD=0xe9b23c;
  // a soft pointed cap: a cone whose tip droops to one side
  const cap=(r,h,dx,dy,dz)=>bend(B.lathe([[r,0],[r*0.98,h*0.12],[r*0.86,h*0.3],[r*0.66,h*0.5],[r*0.46,h*0.68],[r*0.28,h*0.84],[r*0.14,h*0.96],[0,h]],16,true),v=>{const t=v.y/h,k=t*t;v.x+=dx*k;v.y-=dy*k*t;v.z+=dz*k;const w=1+0.05*Math.sin(v.y*26+v.x*9);v.x*=w;});
  const roll=(R,r,z)=>{const g=B.torus(R,r,9,26);return bend(g,v=>{const a=Math.atan2(v.y,v.x);const w=1+0.06*Math.sin(a*11)+0.05*Math.sin(a*7+v.z*30);v.x*=w;v.y*=w*(z||1);v.z*=w;});};
  const costumeGeo=kind=>MODEL.get('c'+kind,()=>{
    const h=new Hull();
    if(kind==='santa'){
      h.add(cap(0.335,0.62,0.3,0.26,-0.12),K.felt,FELT,0,1.74,-0.01,0,0,-0.06);h.add(roll(0.335,0.085,0.86),K.fur,FUR,0,1.76,-0.01,Math.PI/2,0,0);
      h.add(B.ball(0.105,12),K.fur,FUR,0.31,2.1,-0.13);h.add(B.lathe([[0.31,0],[0.335,0.01],[0.33,0.05],[0.3,0.055]],18),K.team,null,0.005,1.84,-0.01,0,0,0,[1,1,0.9]);
      const curl=bend(B.ball(1,18),v=>{const a=Math.atan2(v.x,v.y);const w=1+0.05*Math.sin(a*12)+0.04*Math.sin(v.y*14);v.x*=0.33*w;v.y*=(v.y<0?0.34:0.13)*w;v.z*=0.17;if(v.y<0)v.x*=1+v.y*0.9;});
      h.add(curl,K.fur,FUR,0,1.36,0.26);h.both(bend(B.ball(1,12),v=>{v.x*=0.125;v.y*=0.042;v.z*=0.05;v.y+=v.x*v.x*2.2;}),K.fur,0xffffff,0.1,1.4,0.39,0,0,0.12);
    }else if(kind==='elf'){
      h.add(cap(0.33,0.82,-0.36,0.34,-0.16),K.felt,GRN,0,1.74,-0.01,0,0,0.05);h.add(roll(0.335,0.07,0.86),K.fur,0xe6efe2,0,1.755,-0.01,Math.PI/2,0,0);
      for(let i=0;i<9;i++){const a=i/9*TAU;h.add(B.box(0.17,0.15,0.02,0.006,v=>{if(v.y<0)v.x*=0.15;}),K.team,null,Math.sin(a)*0.35,1.67,Math.cos(a)*0.31,-0.1*Math.cos(a),a,0);}
      h.add(B.ball(0.06,12),K.steel,GLD,-0.37,2.2,-0.17);h.add(B.cyl(0.02,0.02,0.02,6,0),K.steel,GLD,-0.37,2.265,-0.17);
      h.both(bend(B.lathe([[0.085,0],[0.08,0.06],[0.055,0.18],[0.025,0.3],[0,0.36]],10,true),v=>{v.z*=0.45;v.x+=v.y*v.y*0.5;}),K.felt,SKIN,0.44,1.52,0,0,0,-1.05);
      h.add(roll(0.3,0.05,0.95),K.felt,GRN,0,1.22,0,Math.PI/2,0,0);
    }else{
      h.add(B.lathe([[0,-0.02],[0.43,-0.02],[0.455,0],[0.43,0.02],[0.29,0.022],[0.275,0.06],[0.285,0.46],[0.3,0.5],[0.28,0.515],[0,0.5]],24),K.felt,BLK,0.02,1.79,0,0,0,-0.09);h.add(B.lathe([[0.28,0.04],[0.292,0.045],[0.294,0.15],[0.282,0.155]],24),K.team,null,0.02,1.79,0,0,0,-0.09);
      h.add(B.box(0.12,0.06,0.02,0.006),K.felt,GRN,0.1,1.88,0.295,0,0.3,0.4);h.add(B.ball(0.028,8),K.paint,0xd0202a,0.07,1.875,0.305);
      h.add(bend(B.lathe([[0,0],[0.068,0.01],[0.05,0.16],[0.024,0.3],[0,0.33]],10,true),v=>{const w=1+0.05*Math.sin(v.y*60);v.x*=w;v.z*=w;v.x+=v.y*v.y*0.35;}),K.paint,0xf0741c,0,1.41,0.29,Math.PI/2,0,0);
      h.add(roll(0.33,0.085,0.95),K.felt,FELT,0,1.215,0,Math.PI/2,0,0);h.add(bend(B.box(0.15,0.44,0.05,0.018),v=>{v.z+=0.03*Math.sin(v.y*9);}),K.felt,FELT,0.2,1.0,0.47,-0.12,0.25,0.12);h.add(B.box(0.155,0.06,0.054,0.015),K.felt,0xf0ead8,0.22,0.86,0.49,-0.12,0.25,0.12);
      for(const y of [0.72])h.add(B.ball(0.04,8),K.rubber,0x17171a,0,y,0.5);
    }
    return h.build();});
  function costume(b,team,kind){
    if(b.antP)b.antP.visible=false;
    part(costumeGeo(kind),b.paint,b.g);b.costume=kind;
  }
  const _makeBot=makeBot;
  makeBot=function(team){const b=_makeBot(team);costume(b,team,COSTUMES[costumeN++%COSTUMES.length]);return b;};

  /* ---------- Fahrzeuge ---------- */
  const gift=(h,x,y,z,w,ht,d,ry,col,rib)=>{const c=Math.cos(ry),q=Math.sin(ry);h.add(B.box(w,ht,d,0.015),K.gift,col,x,y,z,0,ry,0);h.add(B.box(0.08,ht+0.012,d+0.012),K.ribbon,rib,x,y,z,0,ry,0);h.add(B.box(w+0.012,ht+0.012,0.08),K.ribbon,rib,x,y,z,0,ry,0);
    for(const s of [-1,1])h.add(B.torus(0.065,0.018,5,10),K.ribbon,rib,x+s*0.06*c,y+ht/2+0.045,z-s*0.06*q,0,ry,s*0.5);};
  const runner=(h,x,l)=>{h.add(B.tube([[x,0.08,-l/2],[x,0.06,0],[x,0.08,l/2-0.2],[x,0.24,l/2+0.12],[x,0.56,l/2+0.16],[x,0.7,l/2-0.06],[x,0.56,l/2-0.16]],0.045,8,30),K.steel,GLD);
    for(const z of [-l*0.3,0,l*0.28])h.add(B.tube([[x,0.08,z-0.12],[x*0.93,0.34,z],[x*0.86,0.62,z+0.04]],0.032,7),K.steel,GLD);};
  const sledGeo=team=>MODEL.get('sled'+team,()=>{const h=new Hull();
      const side=[[-1.62,1.0],[-1.72,1.9],[-1.5,2.02],[-1.2,1.75],[-0.9,1.32],[0.7,1.2],[1.25,1.34],[1.62,1.62],[1.8,1.5],[1.66,1.0],[1.3,0.62],[-1.25,0.6]];
      for(const s of [-1,1]){h.add(B.prism(side,0.12,0.03),K.paint,0xb01c22,s*0.96,0,0);h.add(B.tube(side.slice(1,9).map(p=>[s*0.96,p[1]+0.02,p[0]]),0.045,7,26),K.steel,GLD);
        h.add(B.prism([[-1.3,0.86],[-1.24,1.1],[0.8,1.02],[1.2,1.08],[1.3,0.92],[1.05,0.78],[-1.1,0.76]],0.05,0.015),K.team,null,s*1.03,0,0);h.add(B.ball(0.05,10),K.steel,GLD,s*1.06,0.93,1.1);h.add(B.ball(0.05,10),K.steel,GLD,s*1.06,0.94,-1.15);runner(h,s*1.02,3.3);}
      h.add(B.box(1.85,0.12,2.9,0.02),K.wood,0x8a5228,0,0.68,-0.05);h.add(B.box(1.85,0.55,0.1,0.03),K.paint,0xb01c22,0,1.0,1.5,-0.42,0,0);h.add(B.box(1.85,1.05,0.12,0.04),K.paint,0xb01c22,0,1.42,-1.52,-0.12,0,0);h.add(B.box(1.62,0.8,0.14,0.06),K.felt,0x6e1420,0,1.5,-1.42,-0.12,0,0);
      h.add(B.lathe([[0.72,0.66],[0.8,0.7],[0.8,1.22],[0.72,1.28],[0,1.28]],22),K.iron,0x565c62,0,0,-0.1);
      h.add(bend(B.ball(1,20,0,Math.PI*0.5),v=>{const w=1+0.06*Math.sin(v.x*9+v.z*7);v.x*=0.88*w;v.z*=0.3*w;v.y*=0.18;}),K.fur,FUR,0,0.95,1.2);
      gift(h,-0.62,1.0,-1.05,0.5,0.46,0.46,0.2,0x1f55bf,0xf6f7fb);gift(h,0.6,0.98,-1.08,0.52,0.42,0.44,-0.25,0x1c7a38,0xe9b23c);gift(h,-0.02,1.02,-1.14,0.5,0.5,0.36,0.05,0xeaa517,0xc8262a);gift(h,-0.5,1.4,-1.08,0.36,0.32,0.36,0.6,0xc8262a,0xf6f7fb);
      lampOn(h,0,1.18,1.74);return h.build();});
  const _makeTank=makeTank;
  makeTank=function(team){   // Schlitten, der Geschenke verschießt
    const b=_makeTank(team);b.g.children.find(c=>c.isMesh).visible=false;
    part(sledGeo(team),b.paint,b.g);
    return b;
  };
  function lampOn(h,x,y,z){h.add(B.lathe([[0,-0.1],[0.08,-0.09],[0.1,0],[0.1,0.05]],12),K.steel,GLD,x,y,z,Math.PI/2,0,0);h.add(B.ball(0.085,12,0,Math.PI*0.5),K.lamp,0xfff0c4,x,y,z+0.03,Math.PI/2,0,0,[1,0.5,1]);}
  const _makeBuggy=makeBuggy;
  makeBuggy=function(team){   // Motorschlitten: Kufen vorne, Raupe hinten
    const b=_makeBuggy(team);for(const w of b.wheels)w.visible=false;b.tracks=true;
    part(MODEL.get('ski',()=>{const h=new Hull(),P=[];
      for(const s of [-1,1]){h.add(bend(B.box(0.24,0.045,1.7,0.012,null),v=>{if(v.z>0.2)v.y+=(v.z-0.2)*(v.z-0.2)*0.9;}),K.paint,0xe9ecef,s*0.82,0.05,0.82);h.add(B.cyl(0.04,0.05,0.42,8,0.005),K.steel,GLD,s*0.8,0.27,0.74);h.add(B.box(0.12,0.08,0.3,0.02),K.iron,0x565c62,s*0.82,0.1,0.74);
        h.add(B.ball(0.065,10),K.steel,GLD,s*0.3,0.98,1.02);}
      const n=7;for(let j=0;j<=n;j++){const a=-Math.PI/2+Math.PI*j/n;P.push([-0.1+Math.cos(a)*0.24,0.27+Math.sin(a)*0.24]);}for(let j=0;j<=n;j++){const a=Math.PI/2+Math.PI*j/n;P.push([-1.0+Math.cos(a)*0.24,0.27+Math.sin(a)*0.24]);}
      for(const s of [-1,1])h.add(B.prism(P,0.36,0,true),K.tread,0xffffff,s*0.78,0,0);

      h.add(roll(0.2,0.055),K.felt,GRN,0,0.76,1.16);h.add(B.ball(0.05,8),K.paint,0xd0202a,0,0.56,1.2);return h.build();}),b.paint,b.g);
    return b;
  };
  const ballSnow=h=>bend(B.ball(h,12),v=>{const w=1+0.05*Math.sin(v.x*31+v.y*23)+0.04*Math.sin(v.z*37);v.multiplyScalar(w);});
  const _makeMortar=makeMortar;
  makeMortar=function(team){   // Schneeball-Katapult
    const b=_makeMortar(team);
    part(MODEL.get('morX',()=>{const h=new Hull(1.0);h.at(0,0.4,0.05,MODEL.mortarTilt,0,0);h.add(ballSnow(0.27),K.fur,FUR,0,1.24,0);return h.build();}),b.paint,b.turret);
    part(MODEL.get('morY',()=>{const h=new Hull();for(let i=0;i<5;i++)h.add(ballSnow(0.22),K.fur,FUR,-0.44+(i%3)*0.44+(i>2?0.22:0),1.16+Math.floor(i/3)*0.33,-0.92);h.add(bend(B.box(1.5,0.12,0.5,0.05),v=>{v.y+=0.04*Math.sin(v.x*7);}),K.fur,FUR,0,1.0,0.5,0.02,0,0);return h.build();}),b.paint,b.g);
    return b;
  };
  const _makeTurm=makeTurm;
  makeTurm=function(team){   // Nussknacker-Turm
    const b=_makeTurm(team);b.bulb.position.set(0,1.62,0.02);
    part(MODEL.get('nut',()=>{const h=new Hull(1.45);
      h.add(B.box(0.6,0.5,0.48,0.07),K.paint,SKIN,0,0.72,0.0);h.add(B.lathe([[0.3,0],[0.345,0.01],[0.345,0.09],[0.33,0.1],[0.36,0.56],[0.33,0.6],[0,0.58]],22),K.felt,BLK,0,0.95,0);h.add(B.lathe([[0.34,0.0],[0.36,0.01],[0.36,0.09],[0.34,0.1]],22),K.steel,GLD,0,0.95,0);
      h.add(B.lathe([[0.36,0.44],[0.375,0.45],[0.375,0.5],[0.36,0.51]],22),K.steel,GLD,0,0.95,0);h.add(B.box(0.17,0.22,0.03,0.012,v=>{if(v.y<0)v.x*=0.4;}),K.steel,GLD,0,1.24,0.355);h.add(B.box(0.4,0.03,0.2,0.012),K.rubber,BLK,0,0.97,0.3,0.15,0,0);
      h.add(B.ball(0.05,10),K.paint,0xe8a884,0,0.72,0.26);h.add(B.box(0.3,0.09,0.03,0.008),K.paint,0xf6f3ea,0,0.56,0.245);for(let i=-2;i<3;i++)h.add(B.box(0.006,0.09,0.004),K.rubber,0x40302a,i*0.055,0.56,0.262);
      h.both(B.ball(0.045,10),K.paint,0xf8f8f4,0.14,0.8,0.225);h.both(B.ball(0.024,8),K.rubber,0x15233a,0.14,0.8,0.258);h.both(bend(B.ball(1,10),v=>{v.x*=0.09;v.y*=0.02;v.z*=0.03;v.y-=v.x*v.x*3;}),K.fur,0x6b4a2c,0.14,0.88,0.24);
      h.both(bend(B.ball(1,12),v=>{v.x*=0.13;v.y*=0.04;v.z*=0.045;v.y+=v.x*v.x*2.6;}),K.fur,FUR,0.11,0.655,0.26);h.add(bend(B.ball(1,14),v=>{const w=1+0.06*Math.sin(v.x*20);v.x*=0.25*w;v.y*=0.2;v.z*=0.1;}),K.fur,FUR,0,0.42,0.22);
      h.both(B.ball(1,10),K.fur,FUR,0.32,0.72,-0.04,0,0,0,[0.06,0.26,0.2]);h.add(B.box(0.8,0.1,0.98,0.03),K.paint,0xb01c22,0,0.44,-0.02);return h.build();}),b.paint,b.turret);
    return b;
  };

  /* ---------- Geschosse ---------- */
  const ballG=new THREE.SphereGeometry(0.15,10,8),capG=new THREE.CylinderGeometry(0.05,0.05,0.07,8);
  const ballMats=ORN.map(c=>new THREE.MeshPhongMaterial({color:c,specular:0xffffff,shininess:120,emissive:new THREE.Color(c).multiplyScalar(0.25)}));
  const flakeMat=new THREE.MeshBasicMaterial({color:0xeaf6ff}),flakeG=new THREE.OctahedronGeometry(0.13,0);
  const starMat=new THREE.MeshBasicMaterial({color:GOLD}),starG=new THREE.TetrahedronGeometry(0.12,0);
  const giftG=new THREE.BoxGeometry(0.46,0.46,0.46),ribG=new THREE.BoxGeometry(0.48,0.48,0.1),snowballG=new THREE.SphereGeometry(0.34,12,10);
  function shotMesh(weapon,old){
    let m;
    if(weapon==='spritzer'){m=new THREE.Mesh(flakeG,flakeMat);}
    else if(weapon==='streuer'){m=new THREE.Mesh(starG,starMat);}
    else if(weapon==='krachrohr'){   // Feuerwerksrakete
      m=new THREE.Group();const r=new THREE.Mesh(new THREE.CylinderGeometry(0.1,0.1,0.55,8),candy);r.rotation.x=Math.PI/2;m.add(r);
      const tip=new THREE.Mesh(new THREE.ConeGeometry(0.12,0.24,8),shiny(GOLD));tip.rotation.x=Math.PI/2;tip.position.z=0.38;m.add(tip);
    }else if(weapon==='kanone'){   // Geschenkpaket
      m=new THREE.Group();const c=ORN[Math.floor(Math.random()*ORN.length)];
      m.add(new THREE.Mesh(giftG,matte(c)));const r1=new THREE.Mesh(ribG,matte(c===0xffc93c?RED:GOLD));m.add(r1);const r2=r1.clone();r2.rotation.y=Math.PI/2;m.add(r2);
      m.userData.spin=true;
    }else if(weapon==='moerser'){m=new THREE.Mesh(snowballG,snowMat);}
    else{   // Christbaumkugel
      m=new THREE.Mesh(ballG,ballMats[Math.floor(Math.random()*ballMats.length)]);
      const cap=new THREE.Mesh(capG,shiny(GOLD));cap.position.y=0.15;m.add(cap);
    }
    m.position.copy(old.position);m.rotation.y=old.rotation.y;m.castShadow=true;m.userData.xmas=true;
    return m;
  }
  window.xmasShotMesh=(w,old)=>shotMesh(w,old);   // the multiplayer guest builds shots itself
  const _fire=fire;
  fire=function(u,ang,cdMul,tgt){
    const n=shots.length,ok=_fire(u,ang,cdMul,tgt);
    if(ok)for(let i=n;i<shots.length;i++){const s=shots[i];const m=shotMesh(u.weapon,s.m);scene.remove(s.m);scene.add(m);s.m=m;}
    return ok;
  };

  /* ---------- Schneefall, Eisschollen, Weihnachtsmann am Himmel ---------- */
  const SN=MOUNTAIN||DESERT||MOON||JUNGLE?0:1400,   // the mountain already has its own snow drift, the desert stays dry
  snowGeo=new THREE.BufferGeometry(),sp=new Float32Array(SN*3);
  for(let i=0;i<SN;i++){sp[i*3]=rand(-40,40);sp[i*3+1]=rand(0,30);sp[i*3+2]=rand(-40,40);}
  snowGeo.setAttribute('position',new THREE.BufferAttribute(sp,3));
  const flakes=new THREE.Points(snowGeo,new THREE.PointsMaterial({map:NAT.dotTex,color:0xffffff,size:0.17,transparent:true,opacity:0.85,depthWrite:false}));
  flakes.frustumCulled=false;scene.add(flakes);

  const floes=[];
  for(let i=0;i<(MOUNTAIN||VOLCANO||URBAN?0:16);i++){
    const m=new THREE.Mesh(new THREE.CylinderGeometry(rand(0.6,1.4),rand(0.7,1.5),0.16,7),snowMat);
    m.position.set(rand(-60,60),-1.58,rand(-5.5,5.5));m.rotation.y=rand(0,3);m.receiveShadow=true;scene.add(m);floes.push({m,v:rand(0.5,1.1)});
  }

  for(const b of birds)b.g.visible=false;
  const sleigh=(function(){
    const g=new THREE.Group();
    const s=new THREE.Group(),flyM=HULL.mat(RED,{keep:true});g.add(s);s.scale.setScalar(0.8);part(sledGeo(0),flyM,s);
    part(MODEL.get('claus',()=>{const h=new Hull();h.add(bend(B.ball(1,16),v=>{v.x*=0.46;v.y*=0.55;v.z*=0.42;}),K.felt,FELT,0,1.65,-0.2);h.add(B.lathe([[0.45,0],[0.48,0.02],[0.48,0.12],[0.45,0.14]],18),K.rubber,BLK,0,1.5,-0.2);h.add(B.box(0.16,0.14,0.04,0.01),K.steel,GLD,0,1.57,0.27);
      h.add(B.ball(0.25,14),K.felt,SKIN,0,2.3,-0.18);h.add(bend(B.ball(1,14),v=>{v.x*=0.27;v.y*=0.3;v.z*=0.16;}),K.fur,FUR,0,2.13,0.0);h.add(cap(0.25,0.55,0.05,0.2,-0.4),K.felt,FELT,0,2.42,-0.2);h.add(roll(0.25,0.065),K.fur,FUR,0,2.43,-0.2,Math.PI/2,0,0);h.add(B.ball(0.08,10),K.fur,FUR,0.05,2.76,-0.6);
      for(const q of [-1,1]){h.add(B.tube([[q*0.36,1.95,-0.15],[q*0.5,1.65,0.15],[q*0.28,1.62,0.55]],0.11,8),K.felt,FELT);h.add(B.ball(0.12,10),K.rubber,BLK,q*0.26,1.62,0.64);}return h.build();}),flyM,s);
    const deer=[];
    for(let i=0;i<6;i++){
      const d=new THREE.Group();d.position.set((i%2?0.55:-0.55),0.7,2.4+Math.floor(i/2)*1.7);g.add(d);
      part(MODEL.get('deer',()=>{const h=new Hull(),F=0x7a4a2a,L=0xb08a62;
        h.add(bend(B.ball(1,14),v=>{v.x*=0.23;v.y*=0.25+0.04*v.z;v.z*=0.6;}),K.fur,F);h.add(bend(B.ball(1,10),v=>{v.x*=0.15;v.y*=0.13;v.z*=0.42;}),K.fur,L,0,-0.13,0.02);h.add(B.cyl(0.17,0.11,0.55,10,0.02),K.fur,F,0,0.27,0.6,0.55,0,0);
        h.add(bend(B.ball(1,12),v=>{v.x*=0.13*(1-0.35*v.z);v.y*=0.14*(1-0.3*v.z);v.z*=0.27;}),K.fur,F,0,0.55,0.84,0.25,0,0);h.add(B.lathe([[0.17,0],[0.19,0.02],[0.19,0.08],[0.17,0.1]],14),K.felt,FELT,0,0.16,0.5,0.55,0,0);h.add(B.ball(0.05,8),K.steel,GLD,0,0.02,0.66);h.add(B.ball(0.08,8),K.fur,0xf2ece2,0,0.08,-0.6);
        for(const q of [-1,1]){h.add(B.tube([[q*0.06,0.66,0.72],[q*0.2,0.9,0.6],[q*0.24,1.2,0.66],[q*0.16,1.42,0.78]],0.022,5),K.wood,0xd9c29a);for(const [y,z] of [[0.92,0.6],[1.14,0.64]])h.add(B.tube([[q*0.21,y,z],[q*0.27,y+0.1,z+0.12],[q*0.25,y+0.2,z+0.2]],0.016,5),K.wood,0xd9c29a);h.add(bend(B.ball(1,8),v=>{v.x*=0.11;v.y*=0.05;v.z*=0.03;}),K.fur,F,q*0.16,0.64,0.7,0,0,q*0.4);h.add(B.ball(0.02,6),K.rubber,BLK,q*0.1,0.6,0.92);}
        return h.build();}),flyM,d);
      const hd=new THREE.Group();hd.position.set(0,0.52,0.87);d.add(hd);
      const legs=[];for(const [lx,lz] of [[-0.14,0.38],[0.14,0.38],[-0.14,-0.4],[0.14,-0.4]]){const l=part(MODEL.get('hoof',()=>{const h=new Hull();h.add(B.lathe([[0.03,-0.52],[0.035,-0.25],[0.06,0],[0.08,0.12]],8),K.fur,0x7a4a2a);h.add(B.cyl(0.045,0.035,0.08,8,0),K.rubber,0x201a18,0,-0.55,0);return h.build();}),flyM,d,lx,-0.12,lz);legs.push(l);}
      if(i>=4){const nose=add(hd,new THREE.SphereGeometry(0.09,8,6),new THREE.MeshBasicMaterial({color:0xff2020}),0,-0.02,0.25);nose.userData.glow=true;}
      deer.push({d,legs});
    }
    const reinMat=new THREE.LineBasicMaterial({color:0xffd27a});
    const rein=new THREE.BufferGeometry().setFromPoints([V(-0.3,0.9,0.9),V(-0.55,0.8,5.8),V(0.3,0.9,0.9),V(0.55,0.8,5.8)]);
    g.add(new THREE.LineSegments(rein,reinMat));
    g.visible=false;g.scale.setScalar(1.15);scene.add(g);
    return {g,deer,t:-1,wait:rand(12,25),dur:26,y:30,z:0,dir:1};
  })();

  let last=performance.now(),tAcc=0;
  (function tick(now){
    requestAnimationFrame(tick);
    const dt=Math.min(0.05,(now-last)/1000);last=now;tAcc+=dt;
    if(state==='pause'||document.hidden)return;
    // snow follows the camera
    const P=snowGeo.attributes.position,a=P.array,cx=camera.position.x,cz=camera.position.z,cy=camera.position.y;
    for(let i=0;i<SN;i++){
      // wind (weather.js / daynight.js): in a blizzard the flakes drive sideways and fall a little faster
      const w=(window.wxWind||1)-1;a[i*3+1]-=dt*(1.6+(i%7)*0.18)*(1+w*0.35);a[i*3]+=Math.sin(tAcc*0.7+i)*dt*0.4+dt*w*(4+(i%5));
      if(a[i*3+1]<cy-14){a[i*3+1]=cy+16;a[i*3]=cx+rand(-38,38);a[i*3+2]=cz+rand(-38,38);}
      if(Math.abs(a[i*3]-cx)>40)a[i*3]=cx+rand(-38,38);if(Math.abs(a[i*3+2]-cz)>40)a[i*3+2]=cz+rand(-38,38);
    }
    P.needsUpdate=true;
    for(const f of floes){f.m.position.x+=f.v*dt;f.m.rotation.y+=dt*0.05;if(f.m.position.x>62)f.m.position.x=-62;}
    // Santa's sleigh crosses the sky every couple of minutes
    const S=sleigh;
    if(S.t<0){S.wait-=dt;if(S.wait<=0){S.t=0;S.dir=Math.random()<.5?1:-1;S.z=rand(-30,30);S.y=rand(24,32);S.g.visible=true;S.g.rotation.y=S.dir>0?Math.PI/2:-Math.PI/2;if(typeof xmasJingle==='function')xmasJingle();}}
    else{
      S.t+=dt;const k=S.t/S.dur;
      S.g.position.set(S.dir*(-130+260*k),S.y+Math.sin(S.t*1.3)*1.2,S.z+Math.sin(S.t*0.4)*6);
      for(const [i,r] of S.deer.entries())r.legs.forEach((l,j)=>{l.rotation.x=Math.sin(S.t*9+i+j*Math.PI)*0.6;});
      if(k>=1){S.t=-1;S.wait=rand(70,140);S.g.visible=false;}
    }
    // present shells tumble, bows sit only on the top crate of a stack
    for(const s of shots)if(s.m.userData.spin){s.m.rotation.x+=dt*4;s.m.rotation.z+=dt*3;}
  })(last);

  /* ---------- Musik, Töne, Namen, Sprüche ---------- */
  const _wanted=wantedMusic;
  wantedMusic=function(){const w=_wanted();return w&&MUSIC.tracks[w+'_x']?w+'_x':w;};
  musicJingle=function(win){if(music&&soundOn)music.play(win?'sieg_x':'niederlage',{now:true});};
  const _sfx=sfx;
  sfx=function(kind,x,z){return _sfx(kind==='hit'?'xhit':kind,x,z);};
  window.xmasJingle=function(){if(AC&&soundOn&&AC.state==='running'&&state!=='pause')playSound(AC,noiseBuf,'sleigh',0.55,master);};
  NAMES.splice(0,NAMES.length,'Flinki','Zimtstern','Lebkuchen','Rudi','Knecht Bolzen','Glöckchen','Lametta','Zuckerstange','Schneeflocke','Nussknacker','Stollen','Marzipan','Plätzchen','Tannenzapfen','Wichtel','Pfefferkuchen');
  Object.assign(LINES,{
    pick:['Ho ho ho, meins!','Ein Geschenk!','Gut eingepackt.','Was da wohl drin ist?','Nicht schütteln!'],
    stack:['Unterm Baum wird es voll!','Ordentlich gestapelt, wie in der Werkstatt.','Noch ein Päckchen!','Die Bescherung naht!'],
    open:['Bescherung!','Oh, was glänzt da?','Genau das wollte ich!','Auspacken ist das Beste.'],
    recruit:['Frisch vom Nordpol!','Bin noch in Geschenkpapier!','Wer hat mich bestellt?'],
    hit:['Au, meine Mütze!','Mein Bommel!','He, das war Lametta!','Kalt, kalt, kalt!','Das gibt Beulen im Lack!'],
    kill:['Ab in den Kamin!','Kein Geschenk für dich!','Fröhliche Verschrottung!','Rute statt Päckchen!'],
    steal:['Danke fürs Einpacken!','Das kommt unter meinen Baum.','Frühe Bescherung!'],
    empty:['Keine Kugeln mehr! Zurück zum Knipser.','Klingeling. Leer.'],
    idle:['Riecht nach Plätzchen hier.','Wer hat die Geschenke bestellt?','Mir ist kalt an den Schrauben.','Hörst du die Glöckchen?']
  });

  window.xmasSleigh=sleigh;   // for tests
  // the menu's demo round was built before the costumes existed: rebuild it
  if(state==='menu')newGame(true);
})();
