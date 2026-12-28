/* Kistenkrawall: Boden mit echten Materialien und lebendige Ufer (Grafik Paket A; lädt nach street.js).
   Bisher trug jede Karte eine einzige Bodentextur, die Farben kamen aus den groben Punkten des Geländes (ein Punkt je
   Meter). Jetzt hat jede Karte vier Materialien mit eigener Farbe, eigenem Relief und eigener Höhe:
   - Insel: Wiese, Erde, Sand, Kies · Dschungel: Laub, Moos, Erde, Steinplatten · Wüste: Rippelsand, fester Sand,
     Steinplatten, Wiese (Oasen) · Vulkan: Asche, Basalt, Erde, Schlacke · Mond: Staub, Geröll, Trittspur, Fels.
   - Eine Karte (256 x 256) sagt, wo welches Material liegt. An den Rändern entscheidet die Höhe: Kiesel und Halme
     ragen zuerst heraus, so greifen die Materialien ineinander statt zu verschwimmen.
   - Ufer: Die Wasserlinie atmet, dahinter ist der Boden nass, dunkel und glänzt. Dazu Steine, Schilf und Seerosen.
   Verschneite Karten, Stadt, Flughafen und Weihnachtsmarkt behalten ihren eigenen Boden (snow.js, street.js).
   Nur auf „Hoch“ und abschaltbar (Einstellungen › Grafik › Boden und Ufer); „Niedrig“ bleibt, wie es war. */
'use strict';
const GROUND={on:false,layers:[],plants:[],weightAt:null,counts:{}};
(function(){
  const KIND=MOON?'mond':DESERT?'wueste':JUNGLE?'dschungel':VOLCANO?'vulkan':URBAN||MOUNTAIN||XSNOW?null:'insel';
  const WY=-1.65,river=!URBAN&&!MOUNTAIN&&!VOLCANO||JUNGLE;   // maps with a river one can stand beside
  // own random numbers: the shared ones decide where trees and rocks stand, on both devices of a multiplayer round
  let sd=90210;const R=()=>{sd=(sd*16807)%2147483647;return (sd-1)/2147483646;},rr=(a,b)=>a+(b-a)*R();
  const S=512,V=(x,y,z)=>new THREE.Vector3(x,y,z);

  /* ---------- Materials: colour, height and relief, painted once while loading ---------- */
  const mix=(a,b,t)=>a+(b-a)*t,hex=h=>[(h>>16&255)/255,(h>>8&255)/255,(h&255)/255];
  // pebbles, slabs, cracks: distance to the nearest and second nearest point of a jittered grid that tiles
  function cells(n,jit){
    const px=new Float32Array(n*n),py=new Float32Array(n*n),t=new Float32Array(n*n),d=new Float32Array(S*S),e=new Float32Array(S*S),id=new Float32Array(S*S);
    for(let i=0;i<n*n;i++){px[i]=0.5+(R()-0.5)*jit;py[i]=0.5+(R()-0.5)*jit;t[i]=R();}
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){
      const u=x/S*n,v=y/S*n,cx=Math.floor(u),cy=Math.floor(v);let a=9,b=9,k=0;
      for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const q=((cy+j+n)%n)*n+(cx+i+n)%n,dx=cx+i+px[q]-u,dy=cy+j+py[q]-v,l=dx*dx+dy*dy;if(l<a){b=a;a=l;k=q;}else if(l<b)b=l;}
      const o=y*S+x;d[o]=Math.sqrt(a);e[o]=Math.sqrt(b)-d[o];id[o]=t[k];}
    return {d,e,id};
  }
  const canvas2=()=>{const c=document.createElement('canvas');c.width=c.height=S;return c.getContext('2d');};
  // draw something so that it also continues on the opposite side (the texture tiles)
  const tiled=(g,x,y,r,fn)=>{for(const ox of [-S,0,S])for(const oy of [-S,0,S]){const a=x+ox,b=y+oy;if(a<-r||b<-r||a>S+r||b>S+r)continue;g.save();g.translate(a,b);fn(g);g.restore();}};
  // each painter fills c (rgb, 0..1) and h (height, 0..1)
  const PAINT={
    wiese(c,h){   // short turf from above: layers of blades, darker towards the soil, clover, dry blades
      const n=fbm(S,[128,64,16]),f=fbm(S,[4,2]),g=canvas2(),k=canvas2();g.fillStyle='#4c5a26';g.fillRect(0,0,S,S);k.fillStyle='#000';k.fillRect(0,0,S,S);
      const N=19000;
      for(let i=0;i<N;i++){const q=i/N,x=R()*S,y=R()*S,l=9+R()*15,a=n[(y|0)*S+(x|0)]*9+R()*2.4,b=(0.62+q*0.40)*(0.90+R()*0.20),dry=R()<0.045,cl=dry?[150*b,150*b,80*b]:[(102+R()*20)*b,(140+R()*14)*b,(52+R()*12)*b];
        const dx=Math.cos(a)*l,dy=Math.sin(a)*l,w=1.1+R()*0.9;
        for(const [t,s] of [[g,`rgb(${cl.map(v=>v|0).join()})`],[k,`rgb(${[0,0,0].fill(60+q*180|0).join()})`]]){t.strokeStyle=s;t.lineWidth=w;tiled(t,x,y,22,t=>{t.beginPath();t.moveTo(0,0);t.quadraticCurveTo(dx*0.5+dy*0.12,dy*0.5-dx*0.12,dx,dy);t.stroke();});}}
      for(let i=0;i<70;i++){const x=R()*S,y=R()*S,s=2.2+R()*1.6,b=0.8+R()*0.3;tiled(g,x,y,10,g=>{g.fillStyle=`rgb(${88*b|0},${132*b|0},${50*b|0})`;for(let j=0;j<3;j++){g.beginPath();g.arc(Math.cos(j*2.1)*s*0.9,Math.sin(j*2.1)*s*0.9,s,0,TAU);g.fill();}});}
      const a=g.getImageData(0,0,S,S).data,b=k.getImageData(0,0,S,S).data;
      for(let i=0;i<S*S;i++){const v=0.86+(n[i]-0.5)*0.5+(f[i]-0.5)*0.12;for(let j=0;j<3;j++)c[i*3+j]=a[i*4+j]/255*v;h[i]=b[i*4]/255;}
    },
    erde(c,h){   // trodden earth: clods, fine cracks, a few small stones
      const n=fbm(S,[128,64,32,16]),f=fbm(S,[8,4,2]),q=cells(9,0.9),p=cells(26,0.8);
      for(let i=0;i<S*S;i++){const cr=smooth((0.055-q.e[i])/0.055)*smooth((n[i]-0.46)*9),st=p.id[i]>0.90?smooth((0.20+p.id[i]*0.14+(f[i]-0.5)*0.30-p.d[i])/0.09):0,v=0.72+(n[i]-0.5)*0.75+(f[i]-0.5)*0.55;
        const s=0.52+((p.id[i]*37)%1)*0.16+(f[i]-0.5)*0.4-p.d[i]*0.3,k=v*(1-cr*0.5);c[i*3]=mix(0.60*k,s*0.98,st);c[i*3+1]=mix(0.46*k,s*0.92,st);c[i*3+2]=mix(0.31*k,s*0.82,st);
        h[i]=clamp(0.42+(n[i]-0.5)*0.5+(f[i]-0.5)*0.35-cr*0.32+st*0.4*Math.sqrt(Math.max(0,1-p.d[i]*p.d[i]*5)),0,1);}
    },
    sand(c,h){   // damp-packed beach sand: grain, soft waves, bits of shell
      const n=fbm(S,[128,64,32]),f=fbm(S,[2,1]),m=fbm(S,[8,4]);
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,w=Math.sin((y/S*7+n[i]*2.2)*TAU)*0.5+0.5,g=f[i]-0.5,v=0.86+(n[i]-0.5)*0.24+g*0.24+(w-0.5)*0.05;
        c[i*3]=v*0.90;c[i*3+1]=v*0.80;c[i*3+2]=v*0.60;h[i]=clamp(0.42+(w-0.5)*0.22+(n[i]-0.5)*0.4+g*0.22+(m[i]-0.5)*0.2,0,1);}
      for(let i=0;i<120;i++){const x=R()*S|0,y=R()*S|0,l=R();for(let j=0;j<4;j++){const o=((y+(j>>1))%S)*S+(x+(j&1))%S;c[o*3]=0.95-l*0.4;c[o*3+1]=0.92-l*0.42;c[o*3+2]=0.86-l*0.44;h[o]+=0.2;}}
    },
    kies(c,h,tint){   // river gravel: big pebbles, small ones between, sand at the bottom
      const a=cells(11,0.75),b=cells(27,0.8),f=fbm(S,[4,2]),n=fbm(S,[32,16]),T=tint||[[0.66,0.64,0.60],[0.78,0.72,0.62],[0.48,0.47,0.47],[0.70,0.58,0.46]];
      for(let i=0;i<S*S;i++){
        const big=a.id[i]>0.30?clamp((0.47-a.d[i])/0.10,0,1)*smooth(a.e[i]*9):0,sm=clamp((0.50-b.d[i])/0.12,0,1)*smooth(b.e[i]*7),id=big>0.02?a.id[i]*7.3:b.id[i]*9.1,t=T[Math.floor(id*4)%4],sh=0.78+0.4*(id%1);
        const hb=big>0?0.45+0.55*Math.sqrt(clamp(1-a.d[i]*a.d[i]*3.6,0,1)):0,hs=sm>0?0.12+0.36*Math.sqrt(clamp(1-b.d[i]*b.d[i]*3.4,0,1)):0,H=Math.max(hb*Math.min(1,big*2),hs*Math.min(1,sm*2));
        const v=(sh+(f[i]-0.5)*0.22+(n[i]-0.5)*0.12)*(0.42+0.62*smooth(H*1.7)),g=H>0.12?1:0.6;
        for(let j=0;j<3;j++)c[i*3+j]=t[j]*v*g;h[i]=H;}
    },
    laub(c,h){   // forest floor: fallen leaves over dark soil, twigs
      const n=fbm(S,[128,32,8]),f=fbm(S,[4,2]),g=canvas2(),k=canvas2();
      for(let y=0;y<S;y++);g.fillStyle='#3a2f1e';g.fillRect(0,0,S,S);k.fillStyle='#181818';k.fillRect(0,0,S,S);
      const L=[[122,84,44],[96,70,38],[148,108,56],[84,78,40],[104,56,34],[72,84,40],[164,132,74]],N=1500;
      for(let i=0;i<N;i++){const q=i/N,x=R()*S,y=R()*S,l=9+R()*13,w=l*(0.28+R()*0.22),a=R()*TAU,b=(0.52+q*0.5)*(0.85+R()*0.3),cl=L[Math.floor(R()*L.length)],cu=(R()-0.5)*0.5;
        tiled(g,x,y,26,g=>{g.rotate(a);g.fillStyle='rgba(8,6,3,.42)';g.beginPath();g.ellipse(1.5,2,l,w,cu,0,TAU);g.fill();
          g.fillStyle=`rgb(${cl.map(v=>v*b|0).join()})`;g.beginPath();g.moveTo(-l,0);g.quadraticCurveTo(0,-w*2,l,0);g.quadraticCurveTo(0,w*2,-l,0);g.fill();
          g.strokeStyle=`rgba(${cl.map(v=>Math.min(255,v*b*1.35)|0).join()},.8)`;g.lineWidth=1;g.beginPath();g.moveTo(-l*1.2,0);g.lineTo(l*0.9,0);g.stroke();});
        const z=50+q*170|0;tiled(k,x,y,26,g=>{g.rotate(a);const r=g.createLinearGradient(0,-w,0,w);r.addColorStop(0,`rgb(${z*0.8|0},0,0)`);r.addColorStop(0.5,`rgb(${z*1.15|0},0,0)`);r.addColorStop(1,`rgb(${z*0.7|0},0,0)`);g.fillStyle=r;g.beginPath();g.moveTo(-l,0);g.quadraticCurveTo(0,-w*2,l,0);g.quadraticCurveTo(0,w*2,-l,0);g.fill();});}
      for(let i=0;i<34;i++){const x=R()*S,y=R()*S,l=18+R()*42,a=R()*TAU,w=1.6+R()*2;for(const [t,s] of [[g,'#6b5638'],[k,'rgb(235,0,0)']])tiled(t,x,y,64,t=>{t.rotate(a);t.strokeStyle=s;t.lineWidth=w;t.beginPath();t.moveTo(-l,0);t.quadraticCurveTo(0,l*0.16,l,0);t.stroke();});}
      const a=g.getImageData(0,0,S,S).data,b=k.getImageData(0,0,S,S).data;
      for(let i=0;i<S*S;i++){const v=0.95+(n[i]-0.5)*0.5+(f[i]-0.5)*0.2;for(let j=0;j<3;j++)c[i*3+j]=a[i*4+j]/255*v;h[i]=b[i*4]/255;}
    },
    moos(c,h){   // cushions of moss, fine and dense, light on top
      const a=cells(9,0.9),b=cells(22,0.9),f=fbm(S,[4,2,1]),n=fbm(S,[128,64]);
      for(let i=0;i<S*S;i++){const H=clamp(0.68*(1-a.d[i]*a.d[i]*1.7)+0.28*(1-b.d[i]*1.3)+(f[i]-0.5)*0.42,0,1),v=0.36+H*0.62+(f[i]-0.5)*0.35,y=clamp((n[i]-0.45)*2,0,1);
        c[i*3]=v*mix(0.40,0.58,y);c[i*3+1]=v*mix(0.60,0.66,y);c[i*3+2]=v*0.20;h[i]=H;}
    },
    platten(c,h,tint){   // old paving: uneven slabs, worn edges, moss or sand in the joints
      const a=cells(4,0.62),f=fbm(S,[4,2]),n=fbm(S,[64,32,16]),m=fbm(S,[128,64,8]),T=tint||{s:[0.62,0.61,0.54],j:[0.26,0.33,0.14]};
      for(let i=0;i<S*S;i++){const e=a.e[i]+(f[i]-0.5)*0.03,k=smooth((e-0.035)/0.06),mo=smooth((m[i]-0.55)*8)*0.55*k,v=(0.80+a.id[i]*0.3)*(1+(n[i]-0.5)*0.45+(f[i]-0.5)*0.28)*(0.72+0.28*smooth(e*7));
        for(let j=0;j<3;j++)c[i*3+j]=mix(mix(T.j[j]*(0.8+f[i]*0.5),T.s[j]*v,k),T.j[j]*1.5,mo);
        h[i]=clamp(k*(0.62+a.id[i]*0.18+(n[i]-0.5)*0.35)+(1-k)*(0.12+(f[i]-0.5)*0.2),0,1);}
    },
    rippel(c,h){   // wind ripples in dry sand: gentle windward, steep lee side
      const n=fbm(S,[128,64]),f=fbm(S,[2,1]),m=fbm(S,[32,16]);
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,u=y/S*13+(n[i]-0.5)*4.4+(m[i]-0.5)*0.9,w=u-Math.floor(u),r=w<0.72?smooth(w/0.72):smooth((1-w)/0.28),g=f[i]-0.5,v=0.82+r*0.13+g*0.15+(n[i]-0.5)*0.12;
        c[i*3]=v*0.93;c[i*3+1]=v*0.80;c[i*3+2]=v*0.54;h[i]=clamp(0.2+r*0.55+g*0.12,0,1);}
    },
    basalt(c,h){   // cooled lava: cracked plates, pores
      const a=cells(5,0.85),b=cells(34,0.9),f=fbm(S,[4,2]),n=fbm(S,[64,32,16,8]);
      for(let i=0;i<S*S;i++){const e=a.e[i]+(n[i]-0.5)*0.10,k=smooth(e/0.07),po=b.id[i]>0.72?smooth((0.28-b.d[i])/0.1):0,v=(0.30+a.id[i]*0.10+(n[i]-0.5)*0.34+(f[i]-0.5)*0.16)*(0.42+0.58*k)*(1-po*0.45);
        c[i*3]=v*1.04;c[i*3+1]=v*0.97;c[i*3+2]=v*0.95;h[i]=clamp(k*(0.55+a.id[i]*0.22+(n[i]-0.5)*0.6)-po*0.2+0.08,0,1);}
    },
    asche(c,h){   // soft grey ash with cinders
      const n=fbm(S,[128,64,32,16]),f=fbm(S,[4,2,1]),b=cells(30,0.9);
      for(let i=0;i<S*S;i++){const st=b.id[i]>0.80?smooth((0.36-b.d[i])/0.12):0,v=0.50+(n[i]-0.5)*0.42+(f[i]-0.5)*0.26,s=0.20+b.id[i]*0.16;
        c[i*3]=mix(v,s,st);c[i*3+1]=mix(v*0.945,s*0.93,st);c[i*3+2]=mix(v*0.89,s*0.9,st);h[i]=clamp(0.35+(n[i]-0.5)*0.55+(f[i]-0.5)*0.2+st*0.45,0,1);}
    },
    staub(c,h){   // moon dust: powder with tiny impact pits
      const n=fbm(S,[128,64,32]),f=fbm(S,[4,2,1]),b=cells(12,0.95),d=cells(33,0.95);
      for(let i=0;i<S*S;i++){const pit=(q,r,on)=>{if(q.id[i]<on)return 0;const t=q.d[i]/r;return t<1?-(1-t*t)+0.5*smooth((t-0.6)/0.4):0.5*(1-smooth((t-1)/0.5));};
        const p=pit(b,0.24,0.62)*0.5+pit(d,0.26,0.6)*0.25,v=0.62+(n[i]-0.5)*0.26+(f[i]-0.5)*0.22+p*0.16;c[i*3]=v;c[i*3+1]=v*0.99;c[i*3+2]=v*0.965;h[i]=clamp(0.46+(n[i]-0.5)*0.5+(f[i]-0.5)*0.18+p*0.42,0,1);}
    },
    fels(c,h){   // bare rock: layers, chips
      const n=fbm(S,[128,64,32,16,8]),f=fbm(S,[4,2]),a=cells(7,0.95);
      for(let i=0;i<S*S;i++){const cr=smooth((0.05-a.e[i])/0.05)*smooth((n[i]-0.4)*6),v=(0.56+(n[i]-0.5)*0.8+(f[i]-0.5)*0.24+a.id[i]*0.08)*(1-cr*0.5);c[i*3]=v;c[i*3+1]=v*0.985;c[i*3+2]=v*0.955;h[i]=clamp(0.5+(n[i]-0.5)*1.1+(a.id[i]-0.5)*0.24-cr*0.35,0,1);}
    }
  };
  const SLAG=[[0.30,0.28,0.27],[0.42,0.36,0.32],[0.22,0.21,0.22],[0.33,0.27,0.24]],GREY=[[0.62,0.61,0.59],[0.50,0.49,0.48],[0.72,0.71,0.68],[0.56,0.55,0.53]];
  /* What each map wears: painter, size of one tile in metres, strength of the relief, own colour (as the light sees it) */
  const SETS={
    insel:[['wiese',3.4,0.55,0x7e9a44],['erde',4.2,0.75,0xa58a62],['sand',4.6,0.5,0xdac79c],['kies',2.6,1.0,0xa79f90]],
    dschungel:[['laub',3.8,0.8,0x66562f],['moos',2.9,0.85,0x4f7a2c],['erde',4.2,0.8,0x7a6240],['platten',4.4,0.9,0x8f9078]],
    wueste:[['rippel',4.4,0.75,0xdcbd80],['sand',4.8,0.55,0xd2b272],['platten',5.0,0.85,0xcdb68a,{s:[0.86,0.77,0.58],j:[0.70,0.58,0.36]}],['wiese',3.4,0.55,0x8c9f50]],
    vulkan:[['asche',4.4,0.7,0x70675f],['basalt',5.2,1.0,0x4c4644],['erde',4.2,0.75,0x8c7d6a],['kies',3.0,1.0,0x4a4240,SLAG]],
    mond:[['staub',4.6,0.8,0x9a9894],['kies',3.4,0.9,0x86847f,GREY],['erde',5.0,0.5,0x8a8884],['fels',5.4,1.0,0x8e8c88]]
  };
  // how deep the hollows are in metres: near the camera every pixel looks along its ray for the first thing that sticks out
  const DEPTH={wiese:0.045,erde:0.06,sand:0.04,kies:0.10,laub:0.07,moos:0.09,platten:0.08,rippel:0.07,basalt:0.11,asche:0.05,staub:0.05,fels:0.10};
  const set=KIND&&SETS[KIND];

  /* ---------- Where which material lies (red, green, blue: second to fourth, the first takes the rest; alpha: damp) ---------- */
  const N=256,cell=172/N,nz=(x,z,f,o)=>NAT.noise3(x*f+o,o*1.7,z*f-o);
  const nearBase=(x,z,r)=>{let k=0;for(const b of BASES)k=Math.max(k,clamp(1-Math.hypot(x-b.x,z-b.z)/r,0,1));return k;};
  function where(x,z){
    const h=hgtRaw(x,z),a=nz(x,z,0.55,3),b=nz(x,z,0.16,11),wob=(a-0.5)*1.1;let w=[0,0,0],wet=0;
    if(KIND==='insel'){
      const p=pathDist(x,z)+wob,path=smooth((2.0-p)/1.2),base=smooth(nearBase(x,z,10.5)*2.2+wob*0.5),is=smooth((1.42-islandE(x,z))/0.35);
      const sl=Math.hypot(hgtRaw(x+0.6,z)-h,hgtRaw(x,z+0.6)-h)/0.6;
      const beach=Math.max(smooth((-0.42-h+wob*0.35)/0.34),is),gravel=smooth((-0.78-h+wob*0.3)/0.3)*smooth((h+1.95)/0.25)*smooth((b-0.44)*7);
      w=[Math.max(path*0.95,base,smooth((sl-0.38)*5)*0.8,smooth((b-0.68)*9)*0.7),beach,gravel*(1-is*0.7)];
      wet=smooth((-0.95-h+wob*0.2)/0.35);
    }else if(KIND==='dschungel'){
      const r=riverDepth(x,z)+wob*0.5,m=Math.hypot(x,z),pv=smooth((15.0-m+wob)/1.0),cl=Math.max(...URB.clear.map(q=>clamp(1-Math.hypot(x-q.x,z-q.z)/q.r,0,1)));
      const path=smooth((2.2-pathDist(x,z)-wob)/1.3),mud=smooth((r+2.4)/1.1);
      w=[smooth((b-0.47)*7)*(1-path)*(1-mud)*0.95+0.25*smooth((a-0.55)*6)*(1-path),Math.max(path*0.9,mud,smooth(nearBase(x,z,11)*2+wob*0.4),smooth(cl*1.6+wob*0.4)*0.55),pv*(1-mud*0.6)];
      wet=Math.max(smooth((r+1.5)/1.1),smooth((nz(x,z,0.09,23)-0.62)*9)*0.6*(1-pv));
    }else if(KIND==='wueste'){
      const m=Math.max(Math.abs(x),Math.abs(z)),pd=Math.min(...URB.ponds.map(p=>Math.hypot(x-p.x,z-p.z)-p.r))+wob*0.8;
      w=[Math.max(smooth(nearBase(x,z,11)*2+wob*0.4),smooth((b-0.58)*6)*0.8),smooth((16.6-m+wob*0.8)/1.0)*(0.55+0.45*smooth((a-0.34)*6)),smooth((4.4-pd)/1.8)*smooth((pd-0.5)/0.7)];
      wet=smooth((1.6-pd)/1.3);
    }else if(KIND==='vulkan'){
      const sl=Math.hypot(hgtRaw(x+0.6,z)-h,hgtRaw(x,z+0.6)-h)/0.6,lava=Math.abs(z)<BANK+4?smooth((0.1-h+wob*0.3)/0.7):0,path=smooth((2.0-pathDist(x,z)-wob)/1.2);
      w=[Math.max(lava,smooth((sl-0.35)*4),smooth((b-0.50)*8)*0.95)*(1-path*0.8),Math.max(path*0.9,smooth(nearBase(x,z,10.5)*2.2+wob*0.5)),smooth((nz(x,z,0.21,31)-0.60)*9)*0.85*(1-path)];
      if(Math.abs(z)>BANK+4)wet=smooth((-0.95-h)/0.35);
    }else{
      const sl=Math.hypot(hgtRaw(x+0.6,z)-h,hgtRaw(x,z+0.6)-h)/0.6;let rim=0;for(const c of URB.craters){const t=Math.hypot(x-c.x,z-c.z)/c.r;rim=Math.max(rim,smooth(1-Math.abs(t-0.95)/0.3));}
      w=[Math.max(rim*0.8,smooth((b-0.60)*8)*0.85)*(0.5+0.5*smooth((a-0.4)*6)),smooth(nearBase(x,z,10)*2+wob*0.4),smooth((sl-0.30)*5)];
    }
    let t=w[0]+w[1]+w[2];   // later materials lie on top of earlier ones
    w[1]*=1-w[2]*0.98;w[0]*=(1-w[1])*(1-w[2]);t=w[0]+w[1]+w[2];if(t>1)w=w.map(v=>v/t);
    return [w[0],w[1],w[2],wet];
  }

  let tex=null;
  function build(){
    const n=set.length,A=new Uint8Array(S*S*4*n),B=new Uint8Array(S*S*4*n),c=new Float32Array(S*S*3),h=new Float32Array(S*S);
    set.forEach(([name,size,,,tint],l)=>{
      c.fill(0);h.fill(0);PAINT[name](c,h,tint);
      const m=[0,0,0];for(let i=0;i<S*S;i++)for(let j=0;j<3;j++)m[j]+=c[i*3+j];for(let j=0;j<3;j++)m[j]=Math.max(m[j]/(S*S),0.01);
      const o=l*S*S*4,k=S/size*0.035;   // the relief is 3.5 cm deep, whatever the size of the tile
      for(let y=0;y<S;y++)for(let x=0;x<S;x++){const i=y*S+x,q=o+i*4;
        for(let j=0;j<3;j++)A[q+j]=c8(c[i*3+j]/m[j]*110);A[q+3]=c8(h[i]*255);   // 110: average brightness; brighter spots up to 2.3 times
        const X0=h[y*S+(x+S-1)%S],X1=h[y*S+(x+1)%S],Y0=h[((y+S-1)%S)*S+x],Y1=h[((y+1)%S)*S+x],dx=(X0-X1)*k*2.2,dz=(Y0-Y1)*k*2.2,L=Math.hypot(dx,1,dz);
        const ao=clamp(1+(h[i]*4-X0-X1-Y0-Y1)*0.6,0,1);
        B[q]=c8((dx/L*0.5+0.5)*255);B[q+1]=c8((dz/L*0.5+0.5)*255);B[q+2]=c8(ao*255);B[q+3]=255;}
    });
    const arr=(d,l)=>{const t=new THREE.DataTexture2DArray(d,S,S,n);t.format=THREE.RGBAFormat;t.type=THREE.UnsignedByteType;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=l?Math.min(4,renderer.capabilities.getMaxAnisotropy()):1;t.needsUpdate=true;return t;};
    const W=new Uint8Array(N*N*4),I=[];
    for(let j=0;j<N;j++)for(let i=0;i<N;i++){const w=where((i+0.5)*cell-86,(j+0.5)*cell-86),k=(j*N+i)*4;for(let q=0;q<4;q++)W[k+q]=c8(clamp(w[q],0,1)*255);}
    const wt=new THREE.DataTexture(W,N,N,THREE.RGBAFormat);wt.magFilter=wt.minFilter=THREE.LinearFilter;wt.needsUpdate=true;
    GROUND.weightAt=(x,z)=>{const i=clamp(Math.floor((x+86)/cell),0,N-1),j=clamp(Math.floor((z+86)/cell),0,N-1),k=(j*N+i)*4,w=[W[k]/255,W[k+1]/255,W[k+2]/255];return [Math.max(0,1-w[0]-w[1]-w[2]),...w,W[k+3]/255];};
    return {a:arr(A,true),n:arr(B),w:wt};
  }

  if(set&&renderer.capabilities.isWebGL2){
    const t0=performance.now();tex=build();GROUND.ms=performance.now()-t0;GROUND.layers=set.map(s=>s[0]);
    const col4=(i,f)=>set.map(s=>f(s[i])),U={
      uGA:{value:tex.a},uGN:{value:tex.n},uGW:{value:tex.w},uGrd:GFX.grd,uFarG:GFX.far,uLite:GFX_LITE,uTimeG:timeU,
      uGC:{value:col4(3,h=>new THREE.Vector3(...hex(h)))},uGS:{value:new THREE.Vector4(...col4(1,v=>1/v))},uGB:{value:new THREE.Vector4(...col4(2,v=>v))},uGP:{value:new THREE.Vector4(...col4(0,v=>DEPTH[v]))},
      uSwash:{value:river||VOLCANO?1:0},uSkyHor:sky.material.uniforms.hor,uSkyTop:sky.material.uniforms.top
    };
    scene.traverse(o=>{
      if(!o.isMesh||!o.material||o.material.map!==TX.ground||!o.geometry.attributes.color)return;
      GROUND.mat=o.material;GROUND.U=U;
      gfxChain(o.material,sh=>{
        Object.assign(sh.uniforms,U);
        sh.fragmentShader=`precision highp sampler2DArray;
          uniform sampler2DArray uGA;uniform sampler2DArray uGN;uniform sampler2D uGW;uniform vec3 uGC[4];uniform vec4 uGS;uniform vec4 uGB;uniform vec4 uGP;uniform float uFarG;uniform float uLite;uniform float uTimeG;uniform float uSwash;uniform vec3 uSkyHor;uniform vec3 uSkyTop;
          vec3 kkGn=vec3(0.0,1.0,0.0);float kkGw=0.0;float kkGh=0.5;\n`+sh.fragmentShader
        .replace('#include <map_fragment>',`if(uGrd<0.5){
          #include <map_fragment>
          }
          if(uGrd>0.5){
            vec2 p=vKkG.xz;vec4 s=texture2D(uGW,p/172.0+0.5),w=vec4(max(0.0,1.0-s.r-s.g-s.b),s.rgb);
            if(uLite>0.5){w=max(w-0.07,0.0);w/=w.x+w.y+w.z+w.w;}   // traces of a third and fourth material are left out, without an edge
            vec2 dx=dFdx(p),dy=dFdy(p);float dist=length(vViewPosition),px=log2(max(length(dx),length(dy))*512.0+1e-4);   // px: mip level for one metre per tile
            // Relief with depth (instead of tessellation, which WebGL does not have): step down along the line of sight until the
            // height of the material is met. Only near the camera and inside one material, so nothing jumps at the borders.
            {int L=0;float a=w.x;for(int i=1;i<4;i++)if(w[i]>a){a=w[i];L=i;}
             float D=uGP[L]*smoothstep(0.55,0.85,a)*mix(smoothstep(17.0,8.0,dist),smoothstep(mix(11.0,8.5,uLite),mix(6.0,4.5,uLite),dist),uFarG);
             if(D>0.004){vec3 v=vViewPosition/dist,vw=inverseTransformDirection(v,viewMatrix);vec2 st=vw.xz/max(dot(v,normalize(vNormal)),0.28)*D/7.0;
               float f=uGS[L],l=float(L),z=0.0,g0=0.0,lod=max(0.0,px+log2(f)-0.7);
               for(int i=0;i<7;i++){float g=(1.0-textureLod(uGA,vec3(p*f,l),lod).a)-z;if(g<=0.0){p+=st*(g/min(g-g0,-0.001));break;}g0=g;p-=st;z+=1.0/7.0;}
             }}
            vec2 q=vec2(p.x*0.83-p.y*0.56,p.x*0.56+p.y*0.83)*0.29+0.37;   // a second, turned and larger copy hides the repeat
            vec3 col[4];vec4 hh=vec4(-1.0);float ez=uFarG*smoothstep(mix(16.0,11.0,uLite),mix(27.0,20.0,uLite),dist),far=mix(0.30+0.45*smoothstep(8.0,40.0,dist),1.0,ez);   // ez: „Ferne vereinfachen“, from 27 m on the large copy alone is enough
            vec3 ref=vec3(0.0);float hs[4];
            for(int i=0;i<4;i++){
              ref+=uGC[i]*w[i];if(w[i]<0.02)continue;float f=uGS[i],l=float(i);
              vec4 a=vec4(0.5);if(ez<0.99){a=textureLod(uGA,vec3(p*f,l),max(0.0,px+log2(f)-1.0));a.a=mix(a.a,0.5,ez);}col[i]=a.rgb;hs[i]=a.a;hh[i]=w[i]*1.3+a.a*0.55*min(1.0,w[i]*6.0);
            }
            // whatever stands higher wins at the border: blades and pebbles reach into the neighbour
            float top=max(max(hh.x,hh.y),max(hh.z,hh.w));vec4 k=max(hh-top+0.16,0.0);k/=(k.x+k.y+k.z+k.w);
            float lum=dot(vColor,vec3(0.3,0.59,0.11)),shade=clamp(lum/max(dot(ref,vec3(0.3,0.59,0.11)),0.05),0.45,1.35);
            vec3 c=vec3(0.0),n=vec3(0.0);float hgt=0.0;
            for(int i=0;i<4;i++){   // the finer reading only for layers that show
              if(k[i]<0.02)continue;float f=uGS[i],l=float(i);
              vec3 b=textureLod(uGA,vec3(q*f,l),max(0.0,px+log2(f*0.29)-0.6)).rgb,m=vec3(0.5,0.5,0.9);if(ez<0.99&&dist<45.0)m=mix(textureLod(uGN,vec3(p*f,l),max(0.0,px+log2(f)-0.8)).xyz,m,ez);
              c+=k[i]*mix(col[i],b,far)*2.318*mix(1.0,m.z,0.55)*mix(uGC[i]*shade,vColor,0.35);n+=k[i]*vec3((m.xy*2.0-1.0)*uGB[i],0.0);hgt+=k[i]*hs[i];}
            // the water line rises and falls with the waves (world.js); above it the ground stays damp, and hollows between the stones stay wet longest
            float wl=-1.65+sin(p.x*0.15+uTimeG)*0.12+cos(-p.y*0.2+uTimeG*1.3)*0.10,wy=vKkG.y+(hgt-0.5)*0.10;
            float sw=uSwash*smoothstep(wl+0.17,wl+0.03,wy),damp=wy<-0.5?uSwash*smoothstep(-0.70,-1.22,wy+(textureLod(uRockT,p*0.09,max(0.0,px-4.9)).g-0.5)*0.35):0.0;
            kkGw=clamp(max(sw,max(damp*0.70,s.a*0.45*(1.15-hgt*0.5))),0.0,1.0);kkGh=hgt;
            float fade=1.0/(1.0+dist*0.02);kkGn=vec3(n.x*fade,1.0,n.y*fade);
            diffuseColor.rgb=c*0.88/max(vColor,vec3(0.04));
          }`)
        .replace('#include <color_fragment>',`diffuseColor.rgb*=mix(1.0,0.46,kkGw);   // wet earth is darker
          #include <color_fragment>`)
        .replace('#include <normal_fragment_maps>',`if(uGrd<0.5){
          #include <normal_fragment_maps>
          }else{normal=normalize(normal+(viewMatrix*vec4(kkGn.x*(1.0-0.55*kkGw),0.0,kkGn.z*(1.0-0.55*kkGw),0.0)).xyz);}`)
        .replace('#include <lights_phong_fragment>',`#include <lights_phong_fragment>
          material.specularColor=mix(material.specularColor,vec3(0.22,0.21,0.19),kkGw);material.specularShininess=mix(material.specularShininess,55.0,kkGw);`)
        .replace('#include <tonemapping_fragment>',`if(kkGw>0.02){vec3 v=normalize(vViewPosition);float f=pow(1.0-clamp(dot(normal,v),0.0,1.0),4.0);gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uSkyHor,uSkyTop,0.4),f*0.40*kkGw*smoothstep(0.35,1.0,kkGw+0.25));}   // wet ground mirrors a little sky
          #include <tonemapping_fragment>`);
      },'ground2');
    });
    GROUND.on=true;
  }

  /* ---------- Plants and stones on the banks ----------
     Only something to look at: nobody bumps into them, and they stay low enough not to hide anyone. */
  const free=(x,z,m)=>{
    if(JUNGLE)return !onJBridge(x,z,m+0.6)&&pathDist(x,z)>1.6+m*0.5&&!URB.clear.some(c=>Math.hypot(x-c.x,z-c.z)<c.r*0.6);
    if(DESERT)return true;
    return !BRIDGES.some(b=>Math.abs(x-b)<crossW(b)+0.8+m&&Math.abs(z)<11+ZS)&&islandE(x,z)>1.25+m*0.12;
  };
  const dm=new THREE.Object3D(),col=new THREE.Color();
  function scatter(name,geo,mat,max,find){
    const im=new THREE.InstancedMesh(geo,mat,max);let n=0;
    for(let t=0;t<max*220&&n<max;t++){const p=find();if(!p)continue;
      dm.position.set(p.x,p.y,p.z);dm.rotation.set(p.rx||0,R()*TAU,p.rz||0);if(p.s.x)dm.scale.copy(p.s);else dm.scale.setScalar(p.s);dm.updateMatrix();im.setMatrixAt(n,dm.matrix);im.setColorAt(n,p.c);n++;}
    GROUND.counts[name]=n;if(!n)return null;
    im.count=n;im.name='kk'+name;im.frustumCulled=false;im.receiveShadow=true;scene.add(im);GROUND.plants.push(im);return im;
  }
  const geoOf=(p,n,c)=>{const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));return g;};
  // a clump of reeds: bent blades, dark at the water, and two stalks with brown heads
  function reedGeo(){
    const p=[],n=[],c=[],tri=(a,b,d,k)=>{p.push(...a,...b,...d);for(const v of [a,b,d]){n.push(v[0]*0.5,1,v[2]*0.5);const s=k*(0.42+0.62*clamp(v[1]/1.1,0,1));c.push(0.62*s*1.25,0.78*s*1.25,0.34*s*1.25);}};
    for(let i=0;i<10;i++){const a=R()*TAU,r=R()*0.26,x=Math.cos(a)*r,z=Math.sin(a)*r,b=a+(R()-0.5),H=0.8+R()*0.75,le=0.12+R()*0.42,w=0.022+R()*0.014,sx=-Math.sin(b)*w,sz=Math.cos(b)*w,k=0.8+R()*0.4;
      const at=t=>[x+Math.cos(b)*le*t*t,H*(t-0.22*le*t*t),z+Math.sin(b)*le*t*t];let q=at(0),wq=0.8;
      for(let j=1;j<=3;j++){const e=at(j/3),we=j===3?0:1-j*0.2;tri([q[0]-sx*wq,q[1],q[2]-sz*wq],[q[0]+sx*wq,q[1],q[2]+sz*wq],[e[0]+sx*we,e[1],e[2]+sz*we],k);if(we)tri([q[0]-sx*wq,q[1],q[2]-sz*wq],[e[0]+sx*we,e[1],e[2]+sz*we],[e[0]-sx*we,e[1],e[2]-sz*we],k);q=e;wq=we;}}
    for(let i=0;i<2;i++){const a=R()*TAU,x=Math.cos(a)*0.1,z=Math.sin(a)*0.1,H=1.2+R()*0.35,tube=(m,r,y0,y1,k)=>{for(let j=0;j<m;j++){const a0=j/m*TAU,a1=(j+1)/m*TAU,P=(t,y)=>[x+Math.cos(t)*r,y,z+Math.sin(t)*r];
        for(const q of [[P(a0,y0),P(a1,y1),P(a1,y0)],[P(a0,y0),P(a0,y1),P(a1,y1)]])for(const v of q){p.push(...v);n.push(Math.cos(a0),0.6,Math.sin(a0));c.push(...k);}}};
      tube(3,0.009,0,H,[0.42,0.50,0.24]);tube(5,0.034,H-0.34,H-0.08,[0.36,0.20,0.10]);}
    return geoOf(p,n,c);
  }
  // a water lily: round leaf with a notch, slightly raised rim
  function lilyGeo(){
    const p=[],n=[],c=[],K=10;for(let i=0;i<K;i++){const a=0.22+i/K*(TAU-0.44),b=0.22+(i+1)/K*(TAU-0.44),P=(t,r,y)=>[Math.cos(t)*r,y,Math.sin(t)*r],k=i%2?1:0.9;
      const add=(v,s)=>{p.push(...v);n.push(v[0]*0.2,1,v[2]*0.2);c.push(s,s,s);};
      add([0,0,0],k*0.80);add(P(b,0.8,0.004),k);add(P(a,0.8,0.004),k);
      add(P(a,0.8,0.004),k);add(P(b,0.8,0.004),k);add(P(b,1,0.03),k*1.18);add(P(a,0.8,0.004),k);add(P(b,1,0.03),k*1.18);add(P(a,1,0.03),k*1.18);}
    return geoOf(p,n,c);
  }
  // its blossom: three rings of petals round a yellow heart
  function blossomGeo(){
    const p=[],n=[],c=[],add=(v,k)=>{p.push(...v);n.push(v[0],1.2,v[2]);c.push(...k);};
    for(const [m,r,h,o] of [[8,1.0,0.32,0],[7,0.75,0.55,0.3],[5,0.45,0.70,0.1]])for(let i=0;i<m;i++){const a=o+i/m*TAU,w=2.1/m,P=(t,q,y)=>[Math.cos(t)*q,y,Math.sin(t)*q],b=[0.94,0.62,0.74],t=[1,0.93,0.96];
      add([0,0.03,0],b);add(P(a+w,r*0.55,h*0.4),t);add(P(a,r,h),t);add([0,0.03,0],b);add(P(a,r,h),t);add(P(a-w,r*0.55,h*0.4),t);}
    for(let i=0;i<6;i++){const a=i/6*TAU,b=(i+1)/6*TAU;add([0,0.5,0],[1,0.85,0.3]);add([Math.cos(b)*0.2,0.3,Math.sin(b)*0.2],[0.95,0.66,0.15]);add([Math.cos(a)*0.2,0.3,Math.sin(a)*0.2],[0.95,0.66,0.15]);}
    return geoOf(p,n,c);
  }
  if(GROUND.on&&!MOON){
    // the water moves up and down a little (world.js, the same formula); lilies ride on it, reeds sway in the wind
    const wind=typeof LOOK!=='undefined'?LOOK.wind:{value:1};
    const reedM=NAT.grassMat({map:null,alphaTest:0});reedM.alphaToCoverage=false;
    reedM.onBeforeCompile=sh=>{NAT.bothSides(sh);sh.uniforms.uTime=timeU;sh.uniforms.uWind=wind;
      sh.vertexShader='uniform float uTime;uniform float uWind;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n{vec3 o=instanceMatrix[3].xyz;float k=position.y*position.y*0.055*(0.5+0.5*uWind);transformed.x+=sin(uTime*1.35+o.x*0.5+o.z*0.35)*k;transformed.z+=cos(uTime*1.05+o.x*0.3)*k*0.7;}');};
    const ride=m=>{m.onBeforeCompile=sh=>{NAT.bothSides(sh);sh.uniforms.uTime=timeU;
      sh.vertexShader='uniform float uTime;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n{vec3 o=instanceMatrix[3].xyz;transformed.y+='+(DESERT?'0.0':'sin(o.x*0.15+uTime)*0.12+cos(-o.z*0.2+uTime*1.3)*0.10')+';}');};return m;};
    const lilyM=ride(new THREE.MeshPhongMaterial({vertexColors:true,side:THREE.DoubleSide,specular:0x445544,shininess:40})),bloomM=ride(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
    const spot=()=>{   // somewhere along a bank
      if(DESERT){const p=URB.ponds[Math.floor(R()*URB.ponds.length)],a=R()*TAU,r=p.r+rr(-1,1);return {x:p.x+Math.cos(a)*r,z:p.z+Math.sin(a)*r,p,d:r-p.r};}
      if(JUNGLE)return {x:rr(-50,50),z:rr(-50,50)};
      return VOLCANO?{x:rr(-60,60),z:rr(-60,60)}:{x:rr(-56,56),z:rr(-10,10)};};
    const shore=-1.65;
    // stones: half in the water, half on land, dark where they are wet
    const sto=scatter('Shore',NAT.rock(0.30,1),NAT.rockMat,DESERT?60:VOLCANO?220:300,()=>{const s=spot(),h=hgtRaw(s.x,s.z);
      if(DESERT?s.d<-0.1||s.d>0.9:h<shore-0.45||h>shore+0.55||(VOLCANO&&Math.abs(s.z)<BANK+5))return null;
      if(!VOLCANO&&nz(s.x,s.z,0.24,41)<0.44||!free(s.x,s.z,0.2))return null;
      const k=Math.pow(R(),2.2)*1.9+0.35,b=DESERT?0.95:VOLCANO?0.6:0.62+R()*0.3;return {x:s.x,y:(DESERT?hgt(s.x,s.z):h)+k*0.06,z:s.z,rx:rr(-0.3,0.3),rz:rr(-0.3,0.3),s:V(k*rr(0.9,1.5),k*rr(0.6,0.9),k),c:col.setRGB(b*1.02,b,b*0.95)};});if(sto&&typeof MIRROR!=='undefined')MIRROR.hide(sto);
    if(!VOLCANO){
      scatter('Reed',reedGeo(),reedM,DESERT?46:JUNGLE?230:300,()=>{const s=spot(),h=hgtRaw(s.x,s.z);
        if(DESERT?s.d<-0.55||s.d>0.35:h<shore-0.45||h>shore+0.10)return null;
        if(nz(s.x,s.z,0.17,7)<(DESERT?0.40:0.50)||!free(s.x,s.z,0.9))return null;
        const k=rr(0.72,1.15);return {x:s.x,y:(DESERT?hgt(s.x,s.z):h)-0.05,z:s.z,s:V(k,k*rr(0.9,1.15),k),c:col.setHSL(rr(0.17,0.25),rr(0.25,0.45),rr(0.66,0.86))};});
      const pads=[];
      const lil=scatter('Lily',lilyGeo(),lilyM,DESERT?26:JUNGLE?130:170,()=>{const s=spot();let y=-1.61;
        if(DESERT){s.d=-rr(0.5,2.0);const a=Math.atan2(s.z-s.p.z,s.x-s.p.x);s.x=s.p.x+Math.cos(a)*(s.p.r+s.d);s.z=s.p.z+Math.sin(a)*(s.p.r+s.d);y=hgt(s.p.x,s.p.z)+0.085;}
        else{const d=WATER.dist.at(s.x,s.z);if(d<0.7||d>3.4||hgtRaw(s.x,s.z)>shore-0.25)return null;}
        if(nz(s.x,s.z,0.22,17)<(DESERT?0.42:0.56)||!free(s.x,s.z,0.8)||pads.some(q=>Math.hypot(q.x-s.x,q.z-s.z)<q.k+0.16))return null;
        const k=rr(0.17,0.40);pads.push({x:s.x,y,z:s.z,k});return {x:s.x,y,z:s.z,s:V(k,1,k),c:col.setHSL(rr(0.24,0.33),rr(0.40,0.55),rr(0.24,0.36))};});
      const some=pads.filter((q,i)=>i%5===0);let bi=0;
      const blo=scatter('Bloom',blossomGeo(),bloomM,Math.max(1,some.length),()=>{const q=some[bi++];if(!q)return null;return {x:q.x+q.k*0.3,y:q.y+0.02,z:q.z,s:rr(0.10,0.15),c:col.setHSL(R()<0.5?0.93:0.12,0.35,0.93)};});
      if(typeof MIRROR!=='undefined')for(const o of [lil,blo])if(o)MIRROR.hide(o);   // they lie on the mirror itself
    }
  }
  // oasis ponds: clear water, dark in the middle, with ripples and the sky on it (before: one flat blue)
  if(GROUND.on)scene.traverse(o=>{if(o.isMesh&&o.material===GROUND.mat)o.renderOrder=0.5;});   // after trees and bushes: what they hide is not computed
  if(GROUND.on&&DESERT)scene.traverse(o=>{
    if(!o.isMesh||o.geometry.type!=='CircleGeometry'||!o.material.transparent||GROUND.pond===o.material||!URB.ponds.some(p=>p.x===o.position.x&&p.z===o.position.z))return;
    if(GROUND.pond)return;GROUND.pond=o.material;
    gfxChain(o.material,sh=>{
      Object.assign(sh.uniforms,{uGrd:GFX.grd,uTimeG:timeU,uRockT:{value:TX.rockN},uSkyHor:sky.material.uniforms.hor,uSkyTop:sky.material.uniforms.top});
      sh.vertexShader='varying vec2 vPd;varying vec2 vPw;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPd=uv*2.0-1.0;vPw=(modelMatrix*vec4(position,1.0)).xz;').replace('#include <uv_pars_vertex>','#include <uv_pars_vertex>');
      sh.fragmentShader='uniform float uGrd;uniform float uTimeG;uniform sampler2D uRockT;uniform vec3 uSkyHor;uniform vec3 uSkyTop;varying vec2 vPd;varying vec2 vPw;\n'+sh.fragmentShader
        .replace('#include <color_fragment>','#include <color_fragment>\nif(uGrd>0.5){float r=length(vPd);diffuseColor.rgb=mix(vec3(0.05,0.17,0.18),vec3(0.36,0.42,0.28),smoothstep(0.45,1.0,r));diffuseColor.a=mix(0.95,0.55,smoothstep(0.7,1.0,r));}')
        .replace('#include <normal_fragment_maps>','#include <normal_fragment_maps>\nif(uGrd>0.5){vec2 a=texture2D(uRockT,vPw*0.10+vec2(uTimeG*0.012,uTimeG*0.008)).xy+texture2D(uRockT,vPw*0.13-vec2(uTimeG*0.010,-uTimeG*0.011)).xy-1.0;normal=normalize((viewMatrix*vec4(normalize(vec3(a.x*0.16,1.0,a.y*0.16)),0.0)).xyz);}')
        .replace('#include <tonemapping_fragment>','if(uGrd>0.5){float f=0.08+0.92*pow(1.0-clamp(dot(normal,normalize(vViewPosition)),0.0,1.0),3.0);gl_FragColor.rgb=mix(gl_FragColor.rgb,mix(uSkyHor,uSkyTop,0.45),f*0.9);gl_FragColor.a=max(gl_FragColor.a,f);}\n#include <tonemapping_fragment>');
    },'pond');
  });
  // settings › Grafik: called from gfxApply
  GFX.ground=()=>{const on=GROUND.on&&gfxOn('ground');GFX.grd.value=on?1:0;for(const o of GROUND.plants)o.visible=on;if(typeof SHADOW!=='undefined'&&SHADOW.reset)SHADOW.reset();};
  GFX.ground();
})();
