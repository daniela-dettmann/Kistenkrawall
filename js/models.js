/* Kistenkrawall: Modelle für Blechlinge, Waffen, Fahrzeuge und Kisten aus dem Baukasten in hull.js.
   Jedes Gelenk ist ein Netz; gleiche Teile teilen sich ihre Geometrie (MODEL.get baut sie beim ersten Mal).
   Vorne ist +z. Maße wie bisher, damit Treffer, Kamera und Stapel unverändert bleiben. */
'use strict';
const MODEL={mortarTilt:0.62,cache:new Map(),get(name,fn){let g=this.cache.get(name);if(!g){g=fn();this.cache.set(name,g);g.userData.build=fn;}return g;},
  // the same model with about a quarter of the triangles, for everything more than a few steps away
  low(g){const u=g.userData;if(u.low===undefined&&u.build){u.low=HULL.coarse(u.build);u.low.userData.high=g;HULL.morph(g,u.low);}return u.low||g;},
  // picks the version by distance; called every frame for units and crates. The shader has slid the shape over before (HULL.morph).
  detail(root,far){if(root.userData.kkFar===far)return;root.userData.kkFar=far;root.traverse(o=>{if(!o.isMesh||!o.geometry.userData.kkHull)return;const u=o.geometry.userData;o.geometry=far?this.low(o.geometry):u.high||o.geometry;});}};
(function(){
  const {Hull,B}=HULL,K=HK,STEEL=0xd3d8dc,DARK=0x565c63,BLACK=0x232427,BRASS=0xe0a840,COPPER=0xc87a48,CREAM=0xe8e1cd,WARM=0xffdf9a,RED=0xc8262a;
  const candyX=typeof XMAS!=='undefined'&&XMAS;
  const LENS=[0xffc25a,0x6ff5e4];
  const bolt=B.lathe([[0.018,0],[0.018,0.006],[0.011,0.013],[0,0.014]],6);

  /* ---------- Blechling ---------- */
  MODEL.body=team=>MODEL.get('body'+team,()=>{
    const h=new Hull();
    // hips and tin barrel
    h.add(B.cyl(0.27,0.31,0.14,14,0.02),K.iron,DARK,0,0.42,0);
    h.add(B.lathe([[0.3,0.46],[0.455,0.5],[0.475,0.53],[0.475,0.6],[0.46,0.62],[0.465,0.8],[0.445,0.98],[0.41,1.1],[0.33,1.19],[0.2,1.225],[0,1.23]],22),K.team,null);
    h.add(B.lathe([[0.462,0.612],[0.492,0.625],[0.492,0.675],[0.462,0.688]],22),K.iron,DARK);          // belt
    h.add(B.box(0.13,0.1,0.04,0.012),K.steel,BRASS,0,0.65,0.49);                                       // buckle
    h.both(B.box(0.12,0.13,0.09,0.025),K.canvas,0x6d5a3c,0.36,0.62,0.33,0,0.82,0);                      // pouches
    h.add(B.lathe([[0.445,0.975],[0.458,0.985],[0.45,1.02],[0.438,1.025]],22),K.steel,STEEL);          // upper hoop
    // chest: a plate with gauge, grille and three lamps
    h.add(B.box(0.42,0.27,0.07,0.022),K.steel,STEEL,0,0.855,0.435,-0.06,0,0);
    h.add(B.pipe(0.088,0.07,0.03,16),K.steel,BRASS,-0.105,0.868,0.474,1.51,0,0);
    h.add(B.box(0.15,0.15,0.004),K.gauge,0xffffff,-0.105,0.868,0.473,-0.06,0,0);
    h.add(B.box(0.15,0.1,0.02),K.vent,DARK,0.1,0.9,0.468,-0.06,0,0);
    for(const [i,c] of [0xff5040,0xffc040,0x58e070].entries())h.add(B.ball(0.016,8,0,Math.PI*0.5),K.lamp,c,0.05+i*0.05,0.8,0.479,1.5,0,0);
    for(const sx of [-0.185,0.185])for(const sy of [0.745,0.965])h.add(bolt,K.steel,0xb8bec4,sx,sy,sy<0.8?0.476:0.463,1.51,0,0);
    // back: boiler pack with grille, exhausts and a copper bottle
    h.add(B.box(0.46,0.46,0.2,0.045),K.paint,0x4a5058,0,0.88,-0.48);
    h.add(B.box(0.28,0.13,0.02),K.vent,DARK,0,0.745,-0.585);
    h.add(B.box(0.4,0.05,0.21,0.012),K.team,null,0,1.075,-0.48);
    h.both(B.cyl(0.036,0.036,0.5,10,0.004),K.steel,0xb9bfc4,0.17,1.16,-0.46);h.both(B.pipe(0.048,0.036,0.09,10),K.iron,0x3a3431,0.17,1.42,-0.46);
    h.add(B.lathe([[0,0.66],[0.05,0.67],[0.065,0.71],[0.065,0.98],[0.05,1.02],[0.02,1.035],[0.02,1.07],[0,1.07]],12),K.steel,COPPER,0.3,0,-0.46);
    h.add(B.tube([[0.3,1.06,-0.46],[0.32,1.17,-0.42],[0.25,1.22,-0.28],[0.14,1.2,-0.2]],0.018,6),K.rubber,0x2a2a2c);
    h.add(B.cyl(0.075,0.085,0.05,14,0.01),K.steel,BRASS,0,0.93,-0.6,Math.PI/2,0,0);
    // neck
    h.add(B.lathe([[0.17,1.2],[0.19,1.215],[0.15,1.235],[0.18,1.25],[0.15,1.27],[0.17,1.29]],14),K.rubber,BLACK);
    // head: polished steel helmet, painted crest, sunken visor
    h.add(B.box(0.7,0.5,0.58,0.1,v=>{if(v.y>0){v.x*=1-0.16*v.y;v.z*=1-0.12*v.y;}}),K.steel,STEEL,0,1.5,0);
    h.add(B.prism([[-0.27,0.0],[-0.24,0.055],[0.0,0.075],[0.2,0.055],[0.29,-0.02],[0.29,-0.06],[-0.27,-0.06]],0.13,0.018),K.team,null,0,1.745,0);
    h.add(B.box(0.62,0.05,0.1,0.02),K.team,null,0,1.635,0.27,-0.12,0,0);                                 // brow
    h.add(B.box(0.58,0.22,0.06,0.022),K.iron,0x3c4147,0,1.525,0.275);
    h.add(B.box(0.51,0.155,0.035,0.014),K.visor,LENS[team],0,1.525,0.3);
    h.add(B.box(0.25,0.075,0.02),K.vent,0x4c5258,0,1.34,0.29);h.add(B.box(0.34,0.2,0.03,0.012),K.team,null,0,1.53,-0.285,0.06,0,0);h.add(B.box(0.24,0.1,0.01),K.vent,DARK,0,1.53,-0.303,0.06,0,0);
    h.both(bolt,K.steel,0xb8bec4,0.27,1.345,0.287,Math.PI/2,0,0);h.both(bolt,K.steel,0xb8bec4,0.27,1.68,0.262,Math.PI/2,0,0);
    for(const s of [-1,1]){
      h.add(B.cyl(0.125,0.12,0.07,16,0.015),K.iron,DARK,s*0.365,1.5,0,0,0,Math.PI/2);h.add(B.cyl(0.075,0.07,0.04,14,0.01),K.team,null,s*0.405,1.5,0,0,0,Math.PI/2);h.add(bolt,K.steel,0xc4cad0,s*0.425,1.5,0,0,0,-s*Math.PI/2,1.4);
      // shoulder plates
      h.add(B.lathe([[0.215,-0.05],[0.222,-0.03],[0.205,0.05],[0.15,0.13],[0.07,0.17],[0,0.18]],14,true),K.team,null,s*0.5,1.1,0,0,0,-s*0.38);
      h.add(B.lathe([[0.2,-0.065],[0.232,-0.06],[0.232,-0.03],[0.2,-0.025]],14),K.steel,STEEL,s*0.5,1.1,0,0,0,-s*0.38);
    }
    return h.build();
  });
  MODEL.antenna=()=>MODEL.get('ant',()=>{const h=new Hull(1.7);
    h.add(B.cyl(0.05,0.04,0.05,10,0.01),K.iron,DARK,0,0.01,0);h.add(B.lathe([[0.022,0.03],[0.03,0.045],[0.022,0.06],[0.03,0.075],[0.022,0.09],[0.03,0.105],[0.014,0.12]],8),K.steel,BRASS);h.add(B.cyl(0.009,0.011,0.27,6,0),K.steel,STEEL,0,0.24,0);return h.build();});
  // the wind-up key turns on the back
  MODEL.key=()=>MODEL.get('key',()=>{const h=new Hull(0.93);
    h.add(B.cyl(0.026,0.026,0.16,8,0),K.steel,BRASS,0,0,-0.06,Math.PI/2,0,0);h.both(B.torus(0.085,0.024,6,14),K.steel,BRASS,0.095,0,-0.15);h.add(B.box(0.1,0.05,0.045,0.01),K.steel,BRASS,0,0,-0.15);return h.build();});
  MODEL.leg=()=>MODEL.get('leg',()=>{const h=new Hull(0.45);
    h.add(B.ball(0.105,12),K.iron,DARK,0,-0.02,0);h.add(B.cyl(0.07,0.065,0.2,10,0.01),K.steel,STEEL,0,-0.13,0);h.add(B.cyl(0.02,0.02,0.22,6,0),K.steel,0xeef2f5,0,-0.16,-0.085,0.12,0,0);
    h.add(B.ball(0.075,10),K.iron,DARK,0,-0.2,0.005);h.add(B.box(0.15,0.13,0.05,0.02),K.team,null,0,-0.19,0.085);
    h.add(B.box(0.17,0.15,0.17,0.03,v=>{if(v.y>0){v.x*=0.86;v.z*=0.86;}}),K.team,null,0,-0.295,0);
    h.add(B.box(0.215,0.09,0.31,0.035,v=>{if(v.z>0&&v.y>0)v.y*=0.75;}),K.steel,0xb4babf,0,-0.375,0.045);h.add(B.box(0.225,0.04,0.33,0.012),K.rubber,BLACK,0,-0.43,0.045);return h.build();});
  MODEL.arm=()=>MODEL.get('arm',()=>{const h=new Hull(1.08);
    h.add(B.ball(0.09,10),K.iron,DARK,0,0.01,0);h.add(B.cyl(0.055,0.06,0.2,10,0.008),K.steel,STEEL,0,-0.11,0);h.add(B.ball(0.072,10),K.iron,DARK,0,-0.22,0);
    h.add(B.lathe([[0.06,-0.42],[0.082,-0.415],[0.1,-0.3],[0.095,-0.25],[0.06,-0.235]],12),K.team,null);h.add(B.lathe([[0.075,-0.43],[0.092,-0.425],[0.092,-0.395],[0.075,-0.39]],12),K.steel,STEEL);
    h.add(B.box(0.1,0.07,0.085,0.02),K.iron,DARK,0,-0.46,0);
    for(const x of [-0.034,0,0.034])h.add(B.box(0.026,0.09,0.035,0.008),K.steel,0xb4babf,x,-0.52,0.028,-0.35,0,0);h.add(B.box(0.026,0.07,0.032,0.008),K.steel,0xb4babf,0,-0.505,-0.042,0.4,0,0);return h.build();});

  /* ---------- Weapons ---------- */
  MODEL.weapon=type=>MODEL.get('w'+type,()=>{const h=new Hull(1);
    if(type==='spritzer'){
      h.add(B.box(0.1,0.12,0.4,0.022),K.paint,0x35a7d8,0,0,0.05);h.add(B.lathe([[0,-0.16],[0.07,-0.155],[0.1,-0.12],[0.1,0.1],[0.075,0.145],[0,0.15]],14),K.liquid,0x38b8ff,0,0.2,0.0);
      h.add(B.cyl(0.045,0.045,0.05,10,0.008),K.steel,BRASS,0,0.07,0);h.add(B.cyl(0.032,0.038,0.28,10,0.004),K.steel,STEEL,0,0.01,0.36,Math.PI/2,0,0);h.add(B.pipe(0.05,0.03,0.07,10),K.paint,0xff8a1f,0,0.01,0.49,Math.PI/2,0,0);
      h.add(B.box(0.06,0.14,0.07,0.015),K.rubber,BLACK,0,-0.1,-0.06,0.3,0,0);h.add(B.box(0.08,0.05,0.13,0.015),K.rubber,BLACK,0,-0.075,0.2);h.add(B.tube([[0.06,0.2,0.08],[0.085,0.12,0.16],[0.05,0.03,0.22]],0.012,5),K.rubber,0x2a2a2c);
    }else if(type==='streuer'){
      for(const s of [-1,1]){h.add(B.pipe(0.05,0.036,0.62,12),K.steel,0x9aa2aa,s*0.053,0.02,0.26,Math.PI/2,0,0);h.add(B.cyl(0.036,0.036,0.02,10,0),K.rubber,0x080808,s*0.053,0.02,0.45,Math.PI/2,0,0);}
      h.add(B.box(0.17,0.055,0.24,0.018),K.wood,0x9a5f30,0,-0.05,0.2);h.add(B.box(0.16,0.13,0.17,0.02),K.steel,0x8d959c,0,0,-0.06);h.add(B.prism([[-0.13,0.05],[-0.13,-0.06],[-0.36,-0.17],[-0.42,-0.14],[-0.42,0.02],[-0.3,0.045]],0.09,0.02),K.wood,0x9a5f30);
      h.add(B.lathe([[0.1,-0.02],[0.112,-0.015],[0.112,0.015],[0.1,0.02]],12),K.steel,BRASS,0,0.02,0.4,Math.PI/2,0,0,[1,1,0.6]);h.add(B.box(0.012,0.03,0.02),K.steel,BRASS,0,0.08,0.54);
    }else if(type==='krachrohr'){
      h.add(B.pipe(0.135,0.108,1.0,16),K.paint,0x66753a,0,0.45,0.05,Math.PI/2,0,0);h.add(B.cyl(0.107,0.107,0.02,14,0),K.rubber,0x0a0a0a,0,0.45,0.42,Math.PI/2,0,0);h.add(B.lathe([[0.108,0],[0.14,0],[0.185,0.13],[0.175,0.14],[0.11,0.05]],16),K.iron,DARK,0,0.45,0.54,Math.PI/2,0,0);
      h.add(B.lathe([[0.108,0],[0.14,0],[0.17,0.12],[0.16,0.125],[0.108,0.03]],16),K.iron,DARK,0,0.45,-0.44,-Math.PI/2,0,0);for(const z of [-0.25,0.2,0.4])h.add(B.pipe(0.147,0.13,0.05,16),K.hazard,0xffffff,0,0.45,z,Math.PI/2,0,0);
      h.add(B.box(0.05,0.16,0.07,0.012),K.rubber,BLACK,0,0.26,0.16,0.2,0,0);h.add(B.box(0.06,0.09,0.13,0.012),K.iron,DARK,-0.15,0.55,0.1);h.add(B.cyl(0.026,0.026,0.015,10,0),K.lamp,0xff5a3a,-0.15,0.56,0.17,Math.PI/2,0,0);
      h.add(B.lathe([[0,0.28],[0.05,0.22],[0.075,0.12],[0.075,0]],10),K.paint,RED,0,0.45,0.46,Math.PI/2,0,0);
    }else{
      h.add(B.box(0.1,0.12,0.36,0.02),K.iron,DARK,0,0.01,0.11);h.add(B.box(0.105,0.05,0.38,0.015),K.steel,0xb7bdc3,0,0.075,0.11);h.add(B.pipe(0.034,0.02,0.12,10),K.steel,STEEL,0,0.05,0.35,Math.PI/2,0,0);
      h.add(B.box(0.075,0.16,0.09,0.018),K.wood,0x6f4425,0,-0.1,-0.02,0.25,0,0);h.add(B.box(0.02,0.03,0.025),K.lamp,0x7cff8a,0,0.11,0.26);h.add(B.torus(0.035,0.008,4,10),K.iron,DARK,0,-0.07,0.07,0,Math.PI/2,0);
    }
    return h.build();});

  /* ---------- Shared vehicle parts ---------- */
  const lampPart=(h,x,y,z,r)=>{h.add(B.lathe([[0,-r],[r*0.7,-r*0.8],[r,-r*0.2],[r*1.05,r*0.35],[r*0.92,r*0.4]],14),K.steel,STEEL,x,y,z,Math.PI/2,0,0);h.add(B.lathe([[r*0.92,0],[r*0.6,r*0.18],[0,r*0.25]],14,true),K.lamp,0xfff0c4,x,y,z+r*0.34,Math.PI/2,0,0);};
  const stadium=(l,r,y,seg,r2)=>{const P=[],n=seg||7;for(let j=0;j<=n;j++){const a=-Math.PI/2+Math.PI*j/n;P.push([l/2+Math.cos(a)*r,y+Math.sin(a)*r]);}for(let j=0;j<=n;j++){const a=Math.PI/2+Math.PI*j/n,R=r2||r;P.push([-l/2+Math.cos(a)*R,y+Math.sin(a)*R]);}return P;};
  const wheel=(h,x,y,z,r,w,hub)=>{const s=Math.sign(x)||1;h.add(B.lathe([[0,-w/2],[r*0.98,-w/2],[r,-w/2+0.02],[r,w/2-0.03],[r*0.93,w/2],[r*0.72,w/2],[r*0.68,w/2-0.03],[r*0.3,w/2-0.045],[r*0.27,w/2+0.01],[0,w/2+0.015]],16),K.iron,0x4a4f55,x,y,z,0,0,-s*Math.PI/2);
    for(let j=0;j<5;j++){const a=j/5*TAU;h.add(bolt,K.steel,STEEL,x+s*(w/2-0.035),y+Math.sin(a)*r*0.5,z+Math.cos(a)*r*0.5,0,0,-s*Math.PI/2,1.6);}if(hub)h.add(B.cyl(r*0.28,r*0.24,0.03,12,0.006),K.team,null,x+s*(w/2+0.02),y,z,0,0,-s*Math.PI/2);};
  const exhaust=(h,x,y,z)=>{h.add(B.cyl(0.075,0.075,0.5,12,0.015),K.iron,0x4b423d,x,y,z,Math.PI/2,0,0);h.add(B.pipe(0.05,0.036,0.16,10),K.steel,0x8a7466,x,y+0.02,z-0.31,Math.PI/2-0.25,0,0);};

  /* ---------- Tank ---------- */
  MODEL.tankHull=team=>MODEL.get('tankH'+team,()=>{const h=new Hull();
    h.add(B.prism([[-1.36,0.42],[-1.5,0.72],[-1.34,1.02],[-1.1,1.12],[0.72,1.12],[1.52,0.78],[1.3,0.4]],1.72,0.035),K.team,null);
    h.add(B.prism([[-1.02,1.1],[-0.96,1.27],[0.42,1.27],[0.72,1.1]],1.5,0.03),K.team,null);
    // running gear
    for(const s of [-1,1]){
      h.add(B.prism(stadium(2.25,0.36,0.4,8,0.35),0.46,0,true),K.tread,0xffffff,s*1.16,0,0);
      h.add(B.prism(stadium(2.25,0.27,0.4,6),0.5,0.01),K.iron,0x2c2f33,s*1.16,0,0);
      for(let i=0;i<5;i++)wheel(h,s*1.33,0.34,-0.92+i*0.46,0.215,0.14,i%2===0);
      wheel(h,s*1.32,0.44,1.13,0.21,0.13,true);wheel(h,s*1.32,0.44,-1.13,0.21,0.13,true);
      // fender with a hinged mud flap and a skirt
      h.add(B.box(0.64,0.05,2.95,0.018),K.team,null,s*1.19,0.82,0);h.add(B.box(0.64,0.04,0.3,0.012),K.rubber,BLACK,s*1.19,0.74,-1.57,0.6,0,0);h.add(B.box(0.64,0.05,0.34,0.016),K.team,null,s*1.19,0.75,1.58,0.55,0,0);
      for(const z of [-0.95,0,0.95])h.add(B.box(0.035,0.2,0.86,0.012),K.team,null,s*1.505,0.72,z);
      lampPart(h,s*0.62,0.97,1.27,0.095);h.add(B.tube([[s*0.74,0.88,1.26],[s*0.74,1.08,1.38],[s*0.5,1.08,1.38],[s*0.5,0.88,1.26]],0.013,5),K.iron,DARK);
      h.add(B.torus(0.065,0.02,5,10),K.steel,0xa5abb0,s*0.5,0.55,1.45,0,Math.PI/2,0);h.add(B.box(0.09,0.06,0.05,0.01),K.lamp,0xff4030,s*0.72,0.86,-1.46);
      exhaust(h,s*0.62,0.98,-1.45);
    }
    h.add(B.box(1.2,0.03,0.62),K.vent,0x5a6066,0,1.275,-0.62,0,0,0);h.add(B.box(0.36,0.12,0.09,0.02),K.iron,DARK,-0.28,1.03,0.98,0.4,0,0);h.add(B.box(0.26,0.05,0.02),K.visor,LENS[team],-0.28,1.05,1.035,-0.1,0,0);
    h.add(B.cyl(0.21,0.22,0.05,16,0.012),K.team,null,0.34,1.02,0.96,0.42,0,0);
    for(let i=0;i<4;i++)h.add(B.box(0.15,0.045,0.28,0.012),K.iron,0x6a665f,-0.33+i*0.22,0.82,1.44,-1.05,0,0);   // spare links as extra armour
    h.add(B.box(0.42,0.3,0.14,0.03),K.paint,0x59643a,-1.16,1.0,-1.05);h.add(B.tube([[0.82,0.93,1.1],[0.87,1.16,0.5],[0.86,1.17,-0.3],[0.8,1.16,-1.0]],0.022,6,14),K.steel,0x7d8387);
    return h.build();});
  MODEL.tankTurret=team=>MODEL.get('tankT'+team,()=>{const h=new Hull(1.32);
    h.add(B.cyl(0.8,0.78,0.08,24,0.015),K.iron,DARK,0,0.0,-0.1);
    h.add(B.lathe([[0.8,0.03],[0.9,0.09],[0.88,0.2],[0.72,0.44],[0.6,0.5],[0,0.52]],24),K.team,null,0,0,-0.12,0,0,0,[1,1,1.12]);
    h.add(B.box(0.95,0.34,0.36,0.05),K.team,null,0,0.26,-1.02);h.add(B.box(0.5,0.36,0.34,0.07),K.team,null,0,0.28,0.82);h.add(B.cyl(0.2,0.17,0.3,16,0.03),K.iron,DARK,0,0.3,1.05,Math.PI/2,0,0);
    h.add(B.box(0.52,0.09,0.03,0.01),K.visor,LENS[team],0,0.42,1.0);
    // commander's cupola and hatch
    h.add(B.cyl(0.27,0.25,0.12,18,0.02),K.team,null,0.3,0.56,-0.28);h.add(B.cyl(0.2,0.2,0.04,16,0.012),K.steel,0xa9b0b6,0.3,0.635,-0.28);h.add(B.box(0.16,0.035,0.04,0.01),K.iron,DARK,0.3,0.67,-0.38);
    for(let i=0;i<6;i++){const a=i/6*TAU;h.add(B.box(0.09,0.05,0.03),K.visor,0x3a5260,0.3+Math.sin(a)*0.262,0.565,-0.28+Math.cos(a)*0.262,0,a,0);}
    h.add(B.box(0.16,0.13,0.14,0.02),K.iron,DARK,-0.3,0.57,0.2);h.add(B.box(0.1,0.06,0.01),K.visor,LENS[team],-0.3,0.585,0.275);
    for(const s of [-1,1])for(let i=0;i<3;i++)h.add(B.pipe(0.045,0.034,0.2,8),K.iron,DARK,s*(0.76+i*0.02),0.32-i*0.0,0.38-i*0.12,0.9,s*0.7,0);  // smoke launchers
    h.add(B.box(1.15,0.05,0.34,0.012),K.vent,DARK,0,0.12,-1.3);h.add(B.cyl(0.12,0.12,0.95,12,0.03),K.canvas,0x8c8258,0,0.27,-1.3,0,0,Math.PI/2);for(const x of [-0.3,0.3])h.add(B.pipe(0.128,0.12,0.05,12),K.rubber,0x3a2c1e,x,0.27,-1.3,0,0,Math.PI/2);
    h.add(B.cyl(0.045,0.05,0.1,8,0.01),K.iron,DARK,-0.45,0.52,-0.5);h.add(B.cyl(0.011,0.014,0.75,6,0),K.steel,STEEL,-0.45,0.85,-0.5);
    return h.build();});
  MODEL.tankBarrel=candy=>MODEL.get('tankB'+(candy?1:0),()=>{const h=new Hull(1.6),k=candy?K.candy:K.iron,c=0x565c62;
    h.add(B.lathe([[0.125,0],[0.13,0.02],[0.118,0.5],[0.108,0.52],[0.1,1.25]],16),k,c,0,0,0,Math.PI/2,0,0);h.add(B.cyl(0.15,0.15,0.2,16,0.02),candy?K.steel:K.team,candy?BRASS:null,0,0,0.62,Math.PI/2,0,0);
    h.add(B.pipe(0.155,0.085,0.27,16),candy?K.steel:K.iron,candy?BRASS:0x4a4f55,0,0,1.32,Math.PI/2,0,0);h.add(B.cyl(0.086,0.086,0.02,14,0),K.rubber,0x050505,0,0,1.38,Math.PI/2,0,0);h.both(B.box(0.02,0.09,0.12),K.rubber,0x080808,0.15,0,1.32);return h.build();});

  /* ---------- Buggy ---------- */
  MODEL.buggy=team=>MODEL.get('buggy'+team,()=>{const h=new Hull(),bar=(p,r,n)=>h.add(B.tube(p,r||0.035,7,n),K.steel,0xbfc6cb);
    h.add(B.prism([[-1.02,0.46],[-1.08,0.78],[-0.5,0.8],[-0.42,0.6],[0.3,0.6],[0.38,0.86],[0.62,0.92],[1.08,0.72],[1.1,0.5],[0.9,0.42]],1.06,0.035),K.team,null);
    h.add(B.box(1.0,0.05,2.0,0.015),K.iron,DARK,0,0.42,0);
    h.add(B.box(0.84,0.03,0.42,0.01),K.vent,0x50565c,0,0.865,0.72,0.27,0,0);h.add(B.box(0.7,0.04,0.02),K.visor,0x24323a,0,0.64,1.105);
    h.add(B.cyl(0.055,0.055,1.12,10,0.012),K.iron,DARK,0,0.56,1.16,0,0,Math.PI/2);h.add(B.box(0.5,0.09,0.035,0.012),K.lamp,LENS[team],0,0.7,1.1);
    for(const s of [-1,1]){
      lampPart(h,s*0.4,0.83,0.98,0.095);h.add(B.box(0.09,0.06,0.03,0.01),K.lamp,0xff4030,s*0.44,0.7,-1.09);
      // roll cage
      bar([[s*0.48,0.62,-0.62],[s*0.5,1.35,-0.6],[s*0.46,1.7,-0.45],[s*0.44,1.72,-0.1],[s*0.46,1.62,0.08],[s*0.52,0.86,0.5]],0.036,20);bar([[s*0.49,1.3,-0.6],[s*0.47,0.8,-1.02]],0.03,2);
      // seats
      h.add(B.box(0.36,0.12,0.38,0.045),K.canvas,0x33363a,s*0.24,0.7,-0.05);h.add(B.box(0.36,0.46,0.12,0.045),K.canvas,0x33363a,s*0.24,0.95,-0.28,-0.18,0,0);h.add(B.box(0.2,0.12,0.09,0.03),K.canvas,0x33363a,s*0.24,1.22,-0.33,-0.18,0,0);
      // arched mudguards, springs and wishbones
      for(const z of [-0.72,0.72]){const P=[];for(let j=0;j<=6;j++){const a=0.35+j/6*2.45;P.push([z+Math.cos(a)*0.5,0.44+Math.sin(a)*0.5]);}for(let j=6;j>=0;j--){const a=0.35+j/6*2.45;P.push([z+Math.cos(a)*0.465,0.44+Math.sin(a)*0.465]);}
        h.add(B.prism(P,0.34,0),K.team,null,s*0.84,0,0);
        h.add(B.lathe([[0.035,0],[0.055,0.02],[0.035,0.04],[0.055,0.06],[0.035,0.08],[0.055,0.1],[0.035,0.12],[0.055,0.14],[0.035,0.16],[0.055,0.18],[0.035,0.2],[0.02,0.26]],8),K.steel,0xe0a030,s*0.58,0.5,z,0,0,-s*0.4);h.add(B.cyl(0.03,0.03,0.34,6,0),K.iron,DARK,s*0.6,0.44,z,0,0,Math.PI/2);}
      h.add(B.pipe(0.05,0.036,0.5,10),K.steel,0xc4a890,s*0.3,0.62,-1.2,Math.PI/2-0.45,0,0);
    }
    bar([[-0.44,1.72,-0.2],[0.44,1.72,-0.2]],0.036,2);bar([[-0.49,1.32,-0.6],[0.49,1.32,-0.6]],0.03,2);bar([[-0.5,0.98,0.44],[0.5,0.98,0.44]],0.026,2);
    h.add(B.torus(0.13,0.018,6,16),K.rubber,BLACK,-0.24,0.98,0.28,-0.5,0,0);h.add(B.cyl(0.014,0.014,0.26,6,0),K.iron,DARK,-0.24,0.9,0.4,-1.0,0,0);
    // engine block, open at the back
    h.add(B.box(0.52,0.3,0.4,0.03),K.iron,0x777d83,0,0.95,-0.78);h.add(B.cyl(0.13,0.13,0.1,14,0.02),K.steel,STEEL,0,1.16,-0.78);h.both(B.box(0.1,0.16,0.36,0.02),K.team,null,0.27,1.05,-0.78,0,0,-0.5);h.add(B.cyl(0.1,0.1,0.03,14,0.008),K.steel,BRASS,0,0.95,-1.0,Math.PI/2,0,0);
    h.add(B.cyl(0.011,0.014,0.5,6,0),K.steel,STEEL,0.5,1.66,-0.55);
    return h.build();});
  MODEL.tyre=()=>MODEL.get('tyre',()=>{const h=new Hull(0.42);
    h.add(B.lathe([[0.24,-0.15],[0.34,-0.17],[0.4,-0.13],[0.415,0],[0.4,0.13],[0.34,0.17],[0.24,0.15]],20,true),K.rubber,0x242427,0,0,0,0,0,Math.PI/2);
    for(let i=0;i<20;i++){const a=i/20*TAU;for(const s of [-1,1])h.add(B.box(0.13,0.028,0.055),K.rubber,0x1c1c1e,s*0.075,Math.cos(a+s*0.08)*0.41,Math.sin(a+s*0.08)*0.41,a+s*0.08,s*0.35,0);}
    for(const s of [-1,1]){h.add(B.lathe([[0.25,0],[0.25,0.03],[0.23,0.035],[0.2,0],[0.08,0.01],[0.07,0.05],[0,0.055]],16),K.steel,STEEL,s*0.12,0,0,0,0,-s*Math.PI/2);for(let j=0;j<5;j++){const a=j/5*TAU;h.add(bolt,K.iron,DARK,s*0.128,Math.sin(a)*0.13,Math.cos(a)*0.13,0,0,-s*Math.PI/2,1.3);}}
    return h.build();});
  MODEL.buggyGun=team=>MODEL.get('buggyG'+team,()=>{const h=new Hull(1.75);
    h.add(B.cyl(0.17,0.2,0.14,14,0.02),K.iron,DARK,0,0.03,0);h.add(B.box(0.24,0.16,0.34,0.03),K.iron,DARK,0,0.15,0.02);h.add(B.box(0.46,0.3,0.03,0.012),K.team,null,0,0.2,0.22,-0.12,0,0);
    for(const s of [-1,1]){h.add(B.pipe(0.05,0.03,0.5,10),K.vent,0x6a7077,s*0.08,0.14,0.42,Math.PI/2,0,0);h.add(B.pipe(0.032,0.02,0.22,10),K.steel,0x9aa1a8,s*0.08,0.14,0.74,Math.PI/2,0,0);}
    h.add(B.box(0.12,0.17,0.2,0.015),K.paint,0x59643a,0.2,0.1,-0.02);for(let i=0;i<5;i++)h.add(B.cyl(0.013,0.013,0.09,6,0),K.steel,BRASS,0.145-i*0.008,0.2+Math.sin(i*0.7)*0.02,-0.06+i*0.03,0,0,Math.PI/2);
    h.add(B.torus(0.07,0.008,4,12),K.iron,BLACK,0,0.33,0.2);return h.build();});

  /* ---------- Mortar ---------- */
  MODEL.mortarHull=team=>MODEL.get('morH'+team,()=>{const h=new Hull();
    h.add(B.prism([[-1.1,0.4],[-1.2,0.62],[-1.12,0.98],[0.62,0.98],[1.2,0.72],[1.1,0.4]],1.56,0.035),K.team,null);
    for(const s of [-1,1]){
      h.add(B.prism(stadium(1.85,0.33,0.37,8),0.42,0,true),K.tread,0xffffff,s*1.04,0,0);h.add(B.prism(stadium(1.85,0.245,0.37,6),0.46,0.01),K.iron,0x2c2f33,s*1.04,0,0);
      for(let i=0;i<4;i++)wheel(h,s*1.19,0.32,-0.66+i*0.44,0.2,0.13,i%2===1);wheel(h,s*1.18,0.4,0.95,0.19,0.12,true);wheel(h,s*1.18,0.4,-0.95,0.19,0.12,true);
      h.add(B.box(0.56,0.05,2.5,0.018),K.team,null,s*1.05,0.74,0);h.add(B.box(0.56,0.04,0.28,0.012),K.rubber,BLACK,s*1.05,0.67,-1.34,0.6,0,0);
      lampPart(h,s*0.55,0.94,0.92,0.09);h.add(B.box(0.09,0.06,0.05,0.01),K.lamp,0xff4030,s*0.6,0.8,-1.18);
      // folding spades that brace the recoil
      h.add(B.box(0.07,0.5,0.09,0.015),K.iron,DARK,s*0.52,0.62,-1.28,0.5,0,0);h.add(B.box(0.3,0.2,0.05,0.015),K.hazard,0xffffff,s*0.52,0.42,-1.42,0.5,0,0);
      // shells in the rack
      for(let i=0;i<3;i++)h.add(B.lathe([[0,0],[0.055,0.01],[0.075,0.12],[0.07,0.2],[0.03,0.29],[0,0.31]],10),i?K.paint:K.steel,i?0x5f6a3c:BRASS,s*0.68,0.99,-0.95+i*0.19);
    }
    h.add(B.box(0.5,0.05,0.02),K.visor,LENS[team],-0.2,0.9,0.86,-0.4,0,0);h.add(B.box(0.7,0.03,0.3),K.vent,DARK,0,0.99,-0.9);h.add(B.box(1.56,0.12,0.04,0.01),K.team,null,0,1.04,-1.1);
    return h.build();});
  MODEL.mortarTurret=team=>MODEL.get('morT'+team,()=>{const h=new Hull(1.0);
    h.add(B.cyl(0.78,0.74,0.12,24,0.02),K.iron,DARK,0,0.05,0);h.add(B.lathe([[0.72,0.1],[0.72,0.17],[0.66,0.2],[0,0.21]],24),K.team,null);
    for(let i=0;i<12;i++){const a=i/12*TAU;h.add(bolt,K.steel,STEEL,Math.sin(a)*0.65,0.2,Math.cos(a)*0.65,0,0,0,1.8);}
    for(const s of [-1,1]){h.add(B.prism([[-0.34,0.18],[-0.16,0.72],[0.1,0.76],[0.3,0.18]],0.1,0.02),K.team,null,s*0.4,0,0);h.add(B.cyl(0.11,0.11,0.06,14,0.012),K.steel,BRASS,s*0.47,0.42,0.03,0,0,Math.PI/2);
      h.add(B.cyl(0.045,0.045,0.5,10,0.006),K.steel,0xe6ebee,s*0.25,0.42,0.34,0.5,0,0);h.add(B.cyl(0.062,0.062,0.3,10,0.01),K.iron,DARK,s*0.25,0.32,0.28,0.5,0,0);}
    // cradle and tube
    h.at(0,0.4,0.05,MODEL.mortarTilt,0,0);const T=candyX;
    h.add(B.lathe([[0,-0.12],[0.2,-0.1],[0.31,0.02],[0.31,0.16],[0.27,0.2],[0.255,0.95],[0.3,0.99],[0.3,1.2],[0.285,1.24],[0.215,1.24],[0.21,0.7],[0,0.68]],20),T?K.candy:K.iron,0x565c62);
    for(const y of [0.32,0.62,0.86])h.add(B.lathe([[0.25,-0.03],[0.292,-0.025],[0.292,0.025],[0.25,0.03]],20),K.steel,T?BRASS:STEEL,0,y,0);h.at(0,0,0);
    h.add(B.cyl(0.05,0.055,0.08,8,0.01),K.iron,DARK,-0.6,0.22,-0.42);h.add(B.cyl(0.011,0.014,0.62,6,0),K.steel,STEEL,-0.6,0.56,-0.42);
    return h.build();});

  /* ---------- Gun turret ---------- */
  MODEL.turmBase=()=>MODEL.get('turmB',()=>{const h=new Hull();
    h.add(B.cyl(1.12,1.0,0.3,8,0.05),K.iron,0x6b7076,0,0.17,0,0,Math.PI/8,0);h.add(B.lathe([[0.95,0.32],[0.6,0.36],[0.52,0.5],[0.46,0.95],[0.5,1.0],[0.56,1.05],[0.56,1.2],[0.5,1.24],[0,1.24]],16),K.team,null);
    for(let i=0;i<8;i++){const a=i/8*TAU;h.add(B.box(0.06,0.4,0.24,0.012,v=>{if(v.y>0&&v.z>0)v.z-=0.15;}),K.steel,STEEL,Math.sin(a)*0.56,0.52,Math.cos(a)*0.56,0,a,0);h.add(bolt,K.steel,STEEL,Math.sin(a)*0.98,0.31,Math.cos(a)*0.98,0,0,0,2.2);}
    h.add(B.pipe(0.6,0.5,0.06,20),K.hazard,0xffffff,0,1.12,0);
    // sandbags in two staggered rows, open at the front
    for(let r=0;r<2;r++)for(let i=0;i<11-r;i++){const a=0.5+(i+r*0.5)/11*(TAU-1.0)+0.12;h.add(B.box(0.62,0.22,0.36,0.1,v=>{v.y*=1-0.35*v.x*v.x*4*0.6;}),K.canvas,[0xb9a273,0xa8926a,0xc2ad80][(i+r)%3],Math.sin(a)*(1.36-r*0.06),0.12+r*0.19,Math.cos(a)*(1.36-r*0.06),0,a+((i*7)%5-2)*0.05,((i*3)%4-1.5)*0.04);}
    h.add(B.box(0.4,0.26,0.24,0.02),K.paint,0x59643a,0.75,0.46,-0.5,0,0.6,0);h.add(B.tube([[0.62,0.55,-0.42],[0.5,0.8,-0.5],[0.36,1.0,-0.34],[0.3,1.24,-0.2]],0.03,6),K.rubber,0x202022);
    return h.build();});
  MODEL.turmHead=team=>MODEL.get('turmT'+team,()=>{const h=new Hull(1.45);
    h.add(B.cyl(0.42,0.46,0.12,18,0.02),K.iron,DARK,0,-0.13,0);
    h.add(B.prism([[-0.5,-0.08],[-0.55,0.2],[-0.42,0.42],[0.12,0.48],[0.46,0.3],[0.5,-0.04],[0.4,-0.1]],0.72,0.04),K.team,null);
    h.add(B.box(0.46,0.11,0.05,0.016),K.visor,LENS[team],0,0.29,0.47,-0.5,0,0);h.add(B.box(0.5,0.2,0.02),K.vent,DARK,0,0.18,-0.55,-0.35,0,0);
    for(const s of [-1,1]){
      h.add(B.box(0.17,0.34,0.62,0.035),K.team,null,s*0.42,0.12,0.12);h.add(B.cyl(0.09,0.09,0.03,12,0.008),K.steel,BRASS,s*0.515,0.14,0.05,0,0,Math.PI/2);
      h.add(B.pipe(0.075,0.052,0.62,12),K.vent,0x70767c,s*0.17,0.1,0.75,Math.PI/2,0,0);h.add(B.pipe(0.05,0.032,0.45,12),K.steel,0x9aa1a8,s*0.17,0.1,1.24,Math.PI/2,0,0);h.add(B.pipe(0.07,0.034,0.1,12),K.iron,0x3c4045,s*0.17,0.1,1.47,Math.PI/2,0,0);
      for(let i=0;i<6;i++)h.add(B.cyl(0.018,0.018,0.13,6,0),K.steel,BRASS,s*(0.46-i*0.028),-0.02+Math.sin(i*0.6)*0.05,0.34,Math.PI/2,0,0);
    }
    h.add(B.cyl(0.05,0.06,0.09,10,0.01),K.iron,DARK,0,0.47,-0.3);return h.build();});

  /* ---------- Crates: steel cases, or wrapped presents at Christmas ---------- */
  MODEL.crate=sort=>MODEL.get('crate'+sort,()=>{const h=new Hull(0.5),gold=sort==='gold';
    if(candyX){
      const rib=sort==='gelb'?0xd42b2b:0xf6f7fb;
      h.add(B.box(0.94,0.8,0.94,0.02),K.paper,null,0,-0.1,0);h.add(B.box(1.0,0.2,1.0,0.025),K.paper,null,0,0.395,0);
      for(const r of [0,Math.PI/2]){h.at(0,0,0,0,r,0);for(const s of [-1,1]){h.add(B.box(0.17,0.72,0.014),K.ribbon,rib,0,-0.13,s*0.474);h.add(B.box(0.17,0.2,0.014),K.ribbon,rib,0,0.395,s*0.504);}h.add(B.box(0.17,0.014,1.01),K.ribbon,rib,0,0.499,0);}h.at(0,0,0);
      // bow: four loops, two tails, a knot
      const loop=new THREE.TorusGeometry(0.13,0.02,4,14);loop.scale(1,1.0,3.2);const L=B.geo(loop,[0.9,0.3]);
      for(const [a,t,s] of [[0,0.75,1],[Math.PI,0.75,1],[Math.PI/2,0.62,0.86],[-Math.PI/2,0.62,0.86]]){h.at(0,0.51,0,0,a,0);h.add(L,K.ribbon,rib,0.14*s,0.075*s,0,0,0,t-0.6,s);}h.at(0,0,0);
      h.add(B.ball(0.062,10),K.ribbon,rib,0,0.56,0);h.add(B.box(0.09,0.012,0.34,0,v=>{v.y-=v.z*v.z*1.2;}),K.ribbon,rib,0.2,0.535,0.2,0.1,0.8,0);h.add(B.box(0.09,0.012,0.34,0,v=>{v.y-=v.z*v.z*1.2;}),K.ribbon,rib,-0.2,0.535,0.2,0.1,-0.8,0);
      return h.build();
    }
    const fr=gold?K.steel:K.iron,fc=gold?BRASS:sort==='gelb'?0x34363a:0x8d959d,bar=B.box(0.09,0.09,0.86),cap=B.box(0.15,0.15,0.15,0.022);
    h.add(B.box(0.9,0.9,0.9),K.paint,gold?0x6d4a12:0x2a2d31);
    for(const [x,y,z,rx,ry] of [[0,0,1,0,0],[0,0,-1,0,Math.PI],[1,0,0,0,Math.PI/2],[-1,0,0,0,-Math.PI/2],[0,1,0,-Math.PI/2,0],[0,-1,0,Math.PI/2,0]])h.add(B.box(0.8,0.8,0.024,0.01),K.decal,null,x*0.455,y*0.455,z*0.455,rx,ry,0);
    for(const a of [-0.452,0.452])for(const b of [-0.452,0.452]){h.add(bar,fr,fc,a,b,0);h.add(bar,fr,fc,b,0,a,Math.PI/2,0,0);h.add(bar,fr,fc,0,a,b,0,Math.PI/2,0);for(const c of [-0.427,0.427])h.add(cap,K.steel,gold?0xf2c65a:sort==='gelb'?0x6b7178:STEEL,a*0.945,c,b*0.945);}
    // latches in front, grab handles at the sides
    for(const x of [-0.24,0.24]){h.add(B.box(0.11,0.15,0.03,0.01),K.steel,gold?0xffdf8a:STEEL,x,0.33,0.485);h.add(B.cyl(0.018,0.018,0.13,6,0),K.steel,BRASS,x,0.36,0.505,0,0,Math.PI/2);}
    for(const s of [-1,1])h.add(B.tube([[s*0.47,0.3,-0.16],[s*0.51,0.27,-0.14],[s*0.515,0.26,0],[s*0.51,0.27,0.14],[s*0.47,0.3,0.16]],0.018,5,8),K.steel,gold?BRASS:STEEL);
    return h.build();});
  // parachute: puffed gores, scalloped hem, lines down to the crate
  MODEL.chute=()=>MODEL.get('chute',()=>{
    const g=new THREE.SphereGeometry(1.25,40,9,0,TAU,0,Math.PI/2.1),P=g.attributes.position,v=new THREE.Vector3();
    for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);const a=Math.atan2(v.z,v.x),e=Math.abs(Math.sin(a*5)),t=1-v.y/1.25,r=Math.hypot(v.x,v.z);const k=1+0.09*e*Math.min(1,r);v.x*=k;v.z*=k;v.y=v.y*0.86-(1-e)*0.14*t*t+0.1;P.setXYZ(i,v.x,v.y,v.z);}
    g.computeVertexNormals();return g;});
  MODEL.lines=()=>MODEL.get('lines',()=>{const p=[];for(let i=0;i<10;i++){const a=i/10*TAU;p.push(Math.cos(a)*1.24,0.05,Math.sin(a)*1.24,Math.sign(Math.cos(a+0.01))*0.4,-0.8,Math.sign(Math.sin(a+0.01))*0.4);}const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(p),3));return g;});
})();
