/* Kistenkrawall: Gebäude (Auftrag „realistischere Grafik“, Teil 2). Baut Häuser mit echten Fensteröffnungen, Simsen,
   Gesims, Läden und Markisen, dazu die Hochhäuser am Horizont und die Glasfassaden am Flughafen.
   Ein Haus ist ein einziges Netz mit einem Material. Was ein Dreieck ist, steht im Attribut aFac (Art, Zufallszahl,
   Breite, Höhe): 0 Wand, 1 Fenster, 2 Fensterraster (Hochhaus), 3 Glasfassade, 4 glatt, 5 Ladenschild, 6 Tür.
   Hinter den Scheiben rechnet der Shader ein Zimmer aus (nachts brennt in manchen Licht), auf den Scheiben spiegelt
   sich derselbe Himmel mit denselben ziehenden Wolken wie über der Karte, darunter die Häuser gegenüber. */
'use strict';
const FAC={mats:[],q:{value:1},day:{value:1},houses:0};
(function(){
  const X=typeof XMAS!=='undefined'&&XMAS,su=sky.material.uniforms;
  /* ---------- Wall textures: 2 x 2 m each, also used as bump map ---------- */
  const plaster=()=>{const S=256,a=fbm(S,[128,64,32]),f=fbm(S,[8,4,2]);
    return canvasTex(S,(g)=>paintPixels(g,S,(x,y)=>{const i=y*S+x,v=236+(a[i]-0.5)*44+(f[i]-0.5)*46;return [c8(v),c8(v-1),c8(v-4)];}));};
  const brick=()=>{const S=256,a=fbm(S,[64,32,16]),f=fbm(S,[4,2]),rows=16,cols=8,tone=[];for(let i=0;i<rows*cols;i++)tone.push(Math.random());
    return canvasTex(S,(g)=>paintPixels(g,S,(x,y)=>{const i=y*S+x,r=Math.floor(y/S*rows),u=x/S*cols+(r%2)*0.5,c=Math.floor(u)%cols,fx=u-Math.floor(u),fy=y/S*rows-r;
      if(fx<0.055||fy<0.12){const m=168+(f[i]-0.5)*30;return [c8(m),c8(m-4),c8(m-10)];}
      const t=tone[r*cols+c],v=0.92+t*0.16+(f[i]-0.5)*0.2+(a[i]-0.5)*0.12;return [c8(190*v),c8((140+t*18)*v),c8((118+t*16)*v)];}));};
  const sheet=()=>{const S=256,a=fbm(S,[128,32]),f=fbm(S,[4,2]);   // corrugated metal: ribs, streaks of dirt running down
    return canvasTex(S,(g)=>paintPixels(g,S,(x,y)=>{const w=Math.sin(x/S*TAU*10),v=206+w*30+(a[(y>>3)*S+x]-0.5)*46+(f[y*S+x]-0.5)*10-(y%128<2?50:0);return [c8(v),c8(v+1),c8(v+3)];}));};
  const make={plaster,brick,sheet},cache={},tex=k=>cache[k]||(cache[k]=make[k]());
  FAC.tex=tex;
  /* ---------- Shop signs ---------- */
  const NAMES=['Café Kolben','Zahnrad & Söhne','Schraubenbäck','Ölstube','Blechfriseur','Akku-Bar','Mutternladen','Federleicht'],SC=['#24483c','#6e2b26','#2b3f60','#5a4327','#4a2f52','#1f4f58','#6a5a22','#37404a'];
  let signT=null;const signTex=()=>signT||(signT=(function(){
    const c=document.createElement('canvas');c.width=512;c.height=512;const g=c.getContext('2d');
    NAMES.forEach((n,i)=>{const y=i*64;g.fillStyle=SC[i];g.fillRect(0,y,512,64);g.strokeStyle='rgba(240,220,170,.75)';g.lineWidth=2;g.strokeRect(5,y+6,502,52);
      g.fillStyle='#f4e6c2';g.font='600 34px Georgia,serif';g.textAlign='center';g.textBaseline='middle';g.fillText(n,256,y+33);});
    const t=new THREE.CanvasTexture(c);t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;})());

  /* ---------- Shader ---------- */
  const GLSL=`uniform vec3 kkTop;uniform vec3 kkHor;uniform vec3 kkSunD;uniform vec3 kkSunC;uniform sampler2D kkCl;uniform float kkCov;uniform float kkLit;uniform float kkTime;uniform float kkQ;uniform float kkDay;uniform sampler2D kkSign;uniform vec3 kkStreet;
    varying vec4 vFac;varying vec3 vFP;varying vec3 vFN;varying vec2 vFU;
    float kkH(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    // what a pane mirrors: the sky of render.js with its clouds, the houses opposite, the street
    vec3 kkSky(vec3 d){
      float h=clamp(d.y,0.0,1.0),s=max(dot(d,kkSunD),0.0);
      vec3 c=mix(kkHor,mix(kkHor,kkTop,0.72),smoothstep(0.0,0.24,h));c=mix(c,kkTop,smoothstep(0.12,0.75,h));
      c+=kkSunC*(pow(s,6.0)*0.10+pow(s,48.0)*0.2+pow(s,900.0)*1.6)*kkLit;
      if(kkQ>0.5&&d.y>0.02){vec2 p=d.xz/(d.y+0.16)*0.105+vec2(kkTime*0.0011,kkTime*0.0005);
        float n=texture2D(kkCl,p,-1.0).r*0.62+texture2D(kkCl,p*2.63+0.31,-1.0).r*0.38,e=1.0-kkCov,a=smoothstep(e,e+0.17,n)*smoothstep(0.015,0.12,d.y);
        c=mix(c,mix(mix(kkHor,kkTop,0.35)*0.8,kkSunC,clamp(0.78-(n-e)*0.9,0.0,1.0))*mix(0.55,1.0,kkLit),a*0.95);}
      float az=atan(d.z,d.x)*5.0,sil=(0.05+0.13*kkH(vec2(floor(az),3.0))+0.04*kkH(vec2(floor(az*2.3),7.0)))*${AIRPORT?'0.45':'1.0'};
      vec3 far=mix(kkHor*0.62,${AIRPORT?'vec3(0.60,0.63,0.65)':'vec3(0.56,0.51,0.45)'}*(0.25+0.75*kkDay),0.6)*(0.85+0.3*kkH(vec2(floor(az),9.0)));
      c=mix(far,c,smoothstep(sil-0.012,sil+0.012,d.y));
      return mix(kkStreet*(0.18+0.82*kkDay),c,smoothstep(-0.03,0.0,d.y));}
    // the room behind a window: the ray through the pane meets a box
    vec3 kkRoom(vec2 p,vec2 sz,vec3 d,float h,float lit){
      vec3 lo=vec3(-0.8,-0.85,0.0),hi=vec3(sz.x+0.8,sz.y+0.55,3.4),o=vec3(p,0.0),iv=1.0/(d+vec3(1e-4)),t=max((lo-o)*iv,(hi-o)*iv);
      float m=min(t.x,min(t.y,t.z));vec3 q=o+d*m;
      vec3 wall=mix(vec3(0.72,0.64,0.52),mix(vec3(0.5,0.58,0.6),vec3(0.66,0.48,0.4),fract(h*7.0)),fract(h*3.0));
      vec3 c;
      if(m>=t.z-1e-4){c=wall*0.8;float fx=q.x/(hi.x-lo.x);   // back wall: a picture, a cupboard
        if(abs(fx-0.25-0.3*fract(h*11.0))<0.13&&abs(q.y-1.25)<0.3)c=mix(vec3(0.2,0.25,0.35),vec3(0.8,0.6,0.3),fract(h*17.0));
        if(q.y<0.35+0.5*fract(h*5.0)&&abs(fx-0.45)<0.3)c=vec3(0.3,0.2,0.13);}
      else if(m>=t.y-1e-4&&m<t.x){c=d.y<0.0?vec3(0.34,0.24,0.16):vec3(0.8);}
      else c=wall*0.66;
      float day=exp(-q.z*0.55);
      vec3 l=mix(vec3(0.05,0.06,0.09),vec3(0.5,0.52,0.55)*day,kkDay)+lit*vec3(1.25,0.86,0.48)*(0.55+0.45*clamp(q.y/hi.y,0.0,1.0));
      return c*l;}
    float kkGl;vec3 kkPane;vec3 kkRf;float kkFr;\n`;
  function shader(sh){
    Object.assign(sh.uniforms,{kkTop:su.top,kkHor:su.hor,kkSunD:su.sunDir,kkSunC:su.sunCol,kkCl:su.clouds,kkCov:su.cover,kkLit:su.cloudLit,kkTime:su.time,kkQ:FAC.q,kkDay:FAC.day,kkSign:{value:signTex()},
      kkStreet:{value:new THREE.Color(typeof XSNOW!=='undefined'&&XSNOW?0xb9c2cc:AIRPORT?0x9c9d99:0x86847c)}});
    sh.vertexShader='attribute vec4 aFac;varying vec4 vFac;varying vec3 vFP;varying vec3 vFN;varying vec2 vFU;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvFac=aFac;vFU=uv;vFP=(modelMatrix*vec4(transformed,1.0)).xyz;vFN=normalize((modelMatrix*vec4(normal,0.0)).xyz);');
    sh.fragmentShader=GLSL+sh.fragmentShader
      .replace('#include <map_fragment>',`
        float kkK=floor(vFac.x+0.5);vec4 kkT=texture2D(map,vUv);vec2 kkAA=fwidth(vFU);kkGl=0.0;kkFr=0.0;kkPane=vec3(0.0);kkRf=vec3(0.0);
        vec4 kkSg=texture2D(kkSign,vFU);
        if(kkK<0.5){diffuseColor.rgb*=kkT.rgb;}
        else if(kkK>4.5&&kkK<5.5){diffuseColor.rgb*=kkSg.rgb;}
        else if(kkK<3.5||kkK>5.5){
          vec2 sz=vFac.zw,u=vFU,cell=vec2(0.0);float h=vFac.y,fr=0.0,dirty=0.0;
          if(kkK>1.5&&kkK<2.5){   // towers: a grid of windows; far away it blends into its average
            cell=floor(u);u=fract(u);float rib=step(0.6,h),mx=mix(0.24,0.05,rib),y0=mix(0.26,0.34,rib),y1=mix(0.80,0.86,rib);
            vec2 a=kkAA*0.75+0.002;float w=smoothstep(mx-a.x,mx+a.x,u.x)*(1.0-smoothstep(1.0-mx-a.x,1.0-mx+a.x,u.x))*smoothstep(y0-a.y,y0+a.y,u.y)*(1.0-smoothstep(y1-a.y,y1+a.y,u.y));
            float av=(1.0-2.0*mx)*(y1-y0);w=mix(w,av,smoothstep(0.35,0.8,max(kkAA.x,kkAA.y)));
            fr=1.0-w;u=vec2((u.x-mx)/(1.0-2.0*mx),(u.y-y0)/(y1-y0));sz=vec2(sz.x*(1.0-2.0*mx),sz.y*(y1-y0));
            diffuseColor.rgb*=0.86+0.14*smoothstep(0.0,0.05,fract(vFU.y));}
          else if(kkK>2.5&&kkK<3.5){   // curtain wall: panes between thin metal bars, a dark band at every floor
            cell=floor(u);u=fract(u);vec2 e=min(u,1.0-u)*sz,a=kkAA*sz+0.004;fr=max(1.0-smoothstep(0.045-a.x*0.5,0.045+a.x,e.x),1.0-smoothstep(0.04-a.y*0.5,0.04+a.y,e.y));
            dirty=step(0.5,1.0-mod(cell.y,3.0));}
          else{   // a window or a door: frame, bars
            vec2 e=min(u,1.0-u)*sz,a=kkAA*sz+0.003;fr=max(1.0-smoothstep(0.07-a.x,0.07+a.x,e.x),1.0-smoothstep(0.07-a.y,0.07+a.y,e.y));
            float big=step(1.7,sz.x),bx=big>0.5?abs(fract(u.x*3.0)-0.5)-0.5:abs(u.x-0.5);bx=big>0.5?-bx*sz.x/3.0:bx*sz.x;
            fr=max(fr,1.0-smoothstep(0.03-a.x*0.5,0.03+a.x,bx));
            float ty=big>0.5?0.78:0.70;fr=max(fr,1.0-smoothstep(0.025-a.y*0.5,0.025+a.y,abs(u.y-ty)*sz.y));
            if(kkK>5.5)fr=max(fr,1.0-smoothstep(0.42-0.01,0.42+0.01,u.y));}
          h=fract(h+kkH(cell+floor(h*97.0))*0.731);
          kkGl=1.0-clamp(fr,0.0,1.0);
          if(kkGl>0.003){
            vec3 N=vFN,B=vec3(0.0,1.0,0.0),T=normalize(cross(B,N)),V=normalize(vFP-cameraPosition);
            float lit=step(0.52,fract(h*23.0))*(1.0-kkDay)*(kkK>1.5&&kkK<3.5?0.75:1.0);
            float shop=step(kkK,1.5)*step(1.7,sz.x);lit=mix(lit,0.42+0.43*(1.0-kkDay),shop);   // shops keep their lights on all day
            vec3 dir=vec3(dot(V,T),dot(V,B),max(-dot(V,N),0.05));
            if(kkK>1.5&&kkK<2.5||kkQ<0.5){kkPane=mix(vec3(0.10,0.12,0.14)*(0.2+0.8*kkDay),vec3(1.0,0.72,0.40)*(0.7+0.4*fract(h*5.0)),lit);}
            else{kkPane=kkRoom(u*sz,sz,dir,h,lit);
              if(kkK<1.5&&sz.x<1.7&&fract(h*13.0)>0.35){float cw=0.10+0.16*fract(h*19.0),cx=min(u.x,1.0-u.x);   // curtains
                kkPane=mix(kkPane,vec3(0.86,0.84,0.78)*(0.80+0.20*sin(u.x*sz.x*46.0))*mix(vec3(0.09,0.10,0.14),vec3(0.55),kkDay)+lit*vec3(0.62,0.42,0.22),1.0-smoothstep(cw,cw+0.02,cx));}
              if(kkK<1.5&&sz.x<1.7&&fract(h*29.0)>0.72)kkPane=mix(kkPane,vec3(0.72,0.68,0.58)*mix(0.12,0.62,kkDay)*(0.86+0.14*step(0.5,fract(u.y*sz.y*14.0))),step(1.0-0.55*fract(h*31.0),u.y));}   // a blind, partly down
            if(dirty>0.5)kkPane=vec3(0.07,0.10,0.12)*(0.25+0.75*kkDay);
            // no two panes hang quite alike: each mirrors a slightly different piece of sky
            vec3 n2=normalize(N+T*(fract(h*41.0)-0.5)*0.05+B*(fract(h*43.0)-0.5)*0.04+T*sin(vFP.y*2.1+h*9.0)*0.004);
            kkRf=kkSky(reflect(V,n2));float cs=clamp(-dot(V,N),0.0,1.0),b=kkK>2.5&&kkK<3.5?0.42:kkK>1.5&&kkK<2.5?0.38:0.33;
            kkFr=(b+(1.0-b)*pow(1.0-cs,4.0))*kkGl*(1.0-0.55*lit);}
        }`)
      .replace('#include <tonemapping_fragment>',`gl_FragColor.rgb=mix(gl_FragColor.rgb,kkPane,kkGl);
        #include <tonemapping_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,kkRf,kkFr);`);
  }
  FAC.mat=function(kind,o){
    const t=tex(kind||'plaster'),m=new THREE.MeshPhongMaterial(Object.assign({color:0xffffff,map:t,bumpMap:t,bumpScale:kind==='plaster'?0.012:0.03,vertexColors:true,specular:kind==='sheet'?0x3a3f44:0x0c0c0c,shininess:kind==='sheet'?40:8},o||{}));
    m.onBeforeCompile=shader;m.customProgramCacheKey=()=>'kkFacade';FAC.mats.push(m);return m;
  };

  /* ---------- Geometry: quads with uv, colour and kind ---------- */
  function Build(){this.p=[];this.n=[];this.u=[];this.c=[];this.f=[];this.i=[];}
  const cA=new THREE.Color();
  // a quad from corner o along a and b (a x b points outwards); uv from (u0,v0) to (u1,v1); shade: brightness at b=0 and b=1
  Build.prototype.quad=function(o,a,b,uv,col,fac,s0,s1){
    const k=this.p.length/3,nx=a[1]*b[2]-a[2]*b[1],ny=a[2]*b[0]-a[0]*b[2],nz=a[0]*b[1]-a[1]*b[0],l=Math.hypot(nx,ny,nz)||1;
    cA.set(col);if(s0===undefined)s0=1;if(s1===undefined)s1=s0;
    for(const [x,y] of [[0,0],[1,0],[1,1],[0,1]]){
      this.p.push(o[0]+a[0]*x+b[0]*y,o[1]+a[1]*x+b[1]*y,o[2]+a[2]*x+b[2]*y);this.n.push(nx/l,ny/l,nz/l);
      this.u.push(uv[0]+(uv[2]-uv[0])*x,uv[1]+(uv[3]-uv[1])*y);const s=y?s1:s0;this.c.push(cA.r*s,cA.g*s,cA.b*s);this.f.push(fac[0],fac[1],fac[2],fac[3]);}
    this.i.push(k,k+1,k+2,k,k+2,k+3);
  };
  // the triangle o, o+a, o+b
  Build.prototype.tri=function(o,a,b,col,s){this.quad(o,a,b,[0,0,1,1],col,[4,0,1,1],s);const k=this.p.length/3-4;this.i.length-=6;this.i.push(k,k+1,k+3);};
  // axis-aligned box; tops may have their own colour (snow)
  Build.prototype.box=function(x0,x1,y0,y1,z0,z1,col,top,kind){
    const w=x1-x0,h=y1-y0,d=z1-z0,f=[kind===undefined?4:kind,0,1,1],m=0.5;
    this.quad([x0,y0,z1],[w,0,0],[0,h,0],[x0*m,y0*m,x1*m,y1*m],col,f);this.quad([x1,y0,z0],[-w,0,0],[0,h,0],[x1*m,y0*m,x0*m,y1*m],col,f);
    this.quad([x1,y0,z1],[0,0,-d],[0,h,0],[z1*m,y0*m,z0*m,y1*m],col,f);this.quad([x0,y0,z0],[0,0,d],[0,h,0],[z0*m,y0*m,z1*m,y1*m],col,f);
    this.quad([x0,y1,z1],[w,0,0],[0,0,-d],[x0*m,z1*m,x1*m,z0*m],top===undefined?col:top,f);this.quad([x0,y0,z0],[w,0,0],[0,0,d],[x0*m,z0*m,x1*m,z1*m],col,f,0.6);
  };
  Build.prototype.mesh=function(mat){
    const g=new THREE.BufferGeometry(),F=(a,n)=>new THREE.Float32BufferAttribute(a,n);
    g.setAttribute('position',F(this.p,3));g.setAttribute('normal',F(this.n,3));g.setAttribute('uv',F(this.u,2));g.setAttribute('color',F(this.c,3));g.setAttribute('aFac',F(this.f,4));g.setIndex(this.i);
    const m=new THREE.Mesh(g,mat);m.castShadow=m.receiveShadow=true;return m;
  };
  FAC.Build=Build;
  const dark=(c,k)=>new THREE.Color(c).multiplyScalar(k).getHex(),SNOW_C=0xf2f6fb;
  // the four walls of a box: origin, direction along the wall, outward normal, length
  const sides=b=>[{o:[b.x0,b.z1],t:[1,0],n:[0,1],L:b.x1-b.x0},{o:[b.x1,b.z0],t:[-1,0],n:[0,-1],L:b.x1-b.x0},{o:[b.x1,b.z1],t:[0,-1],n:[1,0],L:b.z1-b.z0},{o:[b.x0,b.z0],t:[0,1],n:[-1,0],L:b.z1-b.z0}];
  // is this wall built against the next house?
  const joined=(b,s)=>{const mx=s.o[0]+s.t[0]*s.L/2+s.n[0]*0.3,mz=s.o[1]+s.t[1]*s.L/2+s.n[1]*0.3;return URB.boxes.some(q=>q!==b&&q.k===b.k&&mx>q.x0&&mx<q.x1&&mz>q.z0&&mz<q.z1);};
  /* ---------- A town house: shops or rooms below, windows with reveals and sills above, cornice, flat roof ---------- */
  FAC.house=function(b,y,o){
    const B=new Build(),h=b.h,R=k=>{const v=Math.sin((b.x0*3.1+b.z0*7.7+k*13.37))*43758.5;return v-Math.floor(v);},gh=3.05,m=Math.max(1,Math.round((h-gh-0.35)/2.45)),fh=(h-gh-0.35)/m,wall=o.wall,trim=o.trim,rec=0.24;
    let wn=0;
    sides(b).forEach((s,si)=>{
      const P=(a,yy,out)=>[s.o[0]+s.t[0]*a+s.n[0]*(out||0),y+yy,s.o[1]+s.t[1]*a+s.n[1]*(out||0)],A=l=>[s.t[0]*l,0,s.t[1]*l],U=l=>[0,l,0],I=l=>[-s.n[0]*l,0,-s.n[1]*l];
      const W=(a0,a1,y0,y1,col)=>{if(a1-a0<0.005||y1-y0<0.005)return;const sh=v=>v<1.3?0.80+0.20*v/1.3:v>h-0.5?0.9:1;B.quad(P(a0,y0),A(a1-a0),U(y1-y0),[a0*0.5,y0*0.5,a1*0.5,y1*0.5],col||wall,[0,0,1,1],sh(y0),sh(y1));};
      if(joined(b,s)){W(0,s.L,0,h);return;}
      const hole=(a0,a1,y0,y1,x0,x1,v0,v1,kind,frame,col)=>{   // a wall with an opening, its reveals and the pane set back
        W(a0,a1,y0,v0,col);W(a0,a1,v1,y1,col);W(a0,x0,v0,v1,col);W(x1,a1,v0,v1,col);const ww=x1-x0,hh=v1-v0,rc=dark(col||wall,0.82);
        B.quad(P(x0,v0),I(rec),U(hh),[0,0,rec/2,hh/2],rc,[0,0,1,1],0.8);B.quad(P(x1,v0,-rec),I(-rec),U(hh),[0,0,rec/2,hh/2],rc,[0,0,1,1],0.8);
        B.quad(P(x0,v1,-rec),A(ww),I(-rec),[0,0,ww/2,rec/2],rc,[0,0,1,1],0.55);
        B.quad(P(x0,v0),A(ww),I(rec),[0,0,ww/2,rec/2],X?SNOW_C:rc,[X?4:0,0,1,1]);
        B.quad(P(x0,v0,-rec),A(ww),U(hh),[0,0,1,1],frame,[kind,R(si*31+(wn++)),ww,hh]);
      };
      const bar=(a0,a1,y0,y1,out,col,top)=>{   // a moulding along the wall
        B.quad(P(a0,y0,out),A(a1-a0),U(y1-y0),[0,0,1,1],col,[4,0,1,1]);B.quad(P(a0,y1,out),A(a1-a0),I(out),[0,0,1,1],top===undefined?col:top,[4,0,1,1],1.0);
        B.quad(P(a0,y0,0),A(a1-a0),I(-out),[0,0,1,1],col,[4,0,1,1],0.55);B.quad(P(a0,y0,0),I(-out),U(y1-y0),[0,0,1,1],col,[4,0,1,1],0.85);B.quad(P(a1,y0,out),I(out),U(y1-y0),[0,0,1,1],col,[4,0,1,1],0.85);};
      const n=Math.max(1,Math.round(s.L/3)),cw=s.L/n,shop=o.shop&&R(si+50)>0.25,door=Math.floor(R(si+3)*n);
      for(let i=0;i<n;i++){
        const a0=i*cw,a1=a0+cw,mid=(a0+a1)/2,gcol=shop?o.base:wall;
        if(i===door)hole(a0,a1,0,gh,mid-0.62,mid+0.62,0.02,2.45,6,o.door,gcol);
        else if(shop){const hw=cw/2-0.32;hole(a0,a1,0,gh,mid-hw,mid+hw,0.48,2.35,1,o.frame2,gcol);}
        else hole(a0,a1,0,gh,mid-0.6,mid+0.6,0.95,2.4,1,o.frame,wall);
        if(shop&&i!==door){   // awning: striped cloth on a slant, with a short valance; over the door a sign
          const st=8,L=cw-0.5,q=L/st,c2=o.awn;for(let k=0;k<st;k++){const c=X?SNOW_C:(k&1?0xefe9dc:c2),x=a0+0.25+k*q;
            B.quad(P(x,2.42,0.85),A(q),[-s.n[0]*0.85,0.42,-s.n[1]*0.85],[0,0,1,1],c,[4,0,1,1],1,0.9);
            B.quad(P(x+q,2.42,0.85),A(-q),[-s.n[0]*0.85,0.42,-s.n[1]*0.85],[0,0,1,1],k&1?0xefe9dc:c2,[4,0,1,1],0.5,0.45);
            B.quad(P(x,2.24,0.85),A(q),U(0.18),[0,0,1,1],k&1?0xefe9dc:c2,[4,0,1,1]);B.quad(P(x+q,2.24,0.85),A(-q),U(0.18),[0,0,1,1],k&1?0xefe9dc:c2,[4,0,1,1],0.5);}
        }
        for(let f=0;f<m;f++){const y0=gh+f*fh,wh=Math.min(1.5,fh-0.85),v0=y0+0.72;
          hole(a0,a1,y0,y0+fh,mid-0.56,mid+0.56,v0,v0+wh,1,o.frame);
          bar(mid-0.70,mid+0.70,v0-0.10,v0,0.13,trim,X?SNOW_C:undefined);
          if(o.lintel)bar(mid-0.66,mid+0.66,v0+wh,v0+wh+0.16,0.05,trim);
          if(o.shutter)for(const k of [-1,1]){const x=mid+k*0.86;bar(x-0.26,x+0.26,v0,v0+wh,0.05,o.shutter);}
        }
      }
      W(0,s.L,gh+m*fh,h);
      if(shop){const id=Math.floor(R(si+9)*8),sw=Math.min(cw+0.6,3.4),c=Math.max(sw/2+0.05,Math.min(s.L-sw/2-0.05,(door+0.5)*cw));B.quad(P(c-sw/2,2.56,0.07),A(sw),U(0.425),[0,1-(id+1)/8,1,1-id/8],0xffffff,[5,0,1,1]);}
      else bar(0.02,s.L-0.02,0,0.5,0.05,dark(o.base,0.9));
      bar(0,s.L,gh+0.02,gh+0.2,0.1,trim,X?SNOW_C:undefined);
      if(o.corner)for(let k=0;k*0.42<h-gh-0.6;k++){const l=k&1?0.34:0.52;bar(0.0,l,gh+0.24+k*0.42,gh+0.62+k*0.42,0.035,trim);bar(s.L-l,s.L,gh+0.24+k*0.42,gh+0.62+k*0.42,0.035,trim);}   // quoins
    });
    // cornice and parapet, gravel roof inside
    const x0=b.x0,x1=b.x1,z0=b.z0,z1=b.z1,yt=y+h,rc=X?SNOW_C:o.roof;
    B.box(x0-0.12,x1+0.12,yt-0.26,yt-0.06,z0-0.12,z1+0.12,trim);
    B.box(x0-0.26,x1+0.26,yt-0.06,yt+0.1,z0-0.26,z1+0.26,trim,rc);
    for(const [a,c,d,e] of [[x0-0.1,x1+0.1,z1-0.2,z1+0.1],[x0-0.1,x1+0.1,z0-0.1,z0+0.2],[x0-0.1,x0+0.2,z0+0.2,z1-0.2],[x1-0.2,x1+0.1,z0+0.2,z1-0.2]])B.box(a,c,yt+0.1,yt+0.35,d,e,wall,X?SNOW_C:trim,0);
    // chimneys with a cap, a skylight, an air conditioner
    for(let k=0;k<2;k++){const cx=x0+1.5+(x1-x0-3)*R(k+70),cz=z0+1.5+(z1-z0-3)*R(k+80);
      if(R(k+90)>0.4){B.box(cx-0.42,cx+0.42,yt+0.1,yt+1.25,cz-0.32,cz+0.32,0x9a6650,undefined,0);B.box(cx-0.5,cx+0.5,yt+1.25,yt+1.36,cz-0.4,cz+0.4,0x8d8a84,X?SNOW_C:undefined);for(const s of [-0.2,0.2])B.box(cx+s-0.09,cx+s+0.09,yt+1.36,yt+1.62,cz-0.09,cz+0.09,0xa5583e);}
      else{B.box(cx-0.6,cx+0.6,yt+0.2,yt+0.95,cz-0.45,cz+0.45,0xb9bdc0,X?SNOW_C:undefined);B.box(cx-0.5,cx+0.5,yt+0.95,yt+1.0,cz-0.36,cz+0.36,X?SNOW_C:0x4a4e52);}}
    FAC.houses++;return B;
  };
  /* ---------- Towers on the horizon: one mesh, windows drawn by the shader ---------- */
  FAC.tower=function(B,x,z,w,h,rot,col,hash){
    const c=Math.cos(rot),s=Math.sin(rot),n=Math.max(2,Math.round(w/3)),f=Math.max(2,Math.round(h/3)),D=[[c,-s],[-s,-c],[-c,s],[s,c]];
    for(let k=0;k<4;k++){const t=D[k],nn=[-t[1],t[0]],o=[x+nn[0]*w/2-t[0]*w/2,0,z+nn[1]*w/2-t[1]*w/2];
      B.quad(o,[t[0]*w,0,t[1]*w],[0,h,0],[0,0,n,f],col,[2,hash,w/n,h/f],0.82,1);
      B.quad([o[0]+nn[0]*0.15,h,o[2]+nn[1]*0.15],[t[0]*w,0,t[1]*w],[0,0.6,0],[0,0,1,1],dark(col,0.85),[4,0,1,1]);}
    const t=D[0],u=D[1];B.quad([x-t[0]*w/2-u[0]*w/2,h+0.6,z-t[1]*w/2-u[1]*w/2],[t[0]*w,0,t[1]*w],[u[0]*w,0,u[1]*w],[0,0,1,1],X?SNOW_C:0x8a867e,[4,0,1,1]);
  };
  /* ---------- Glass and metal halls (airport) ---------- */
  // glass from y0 to y1 on all sides, panes about pw x ph; below a plinth, above a metal fascia with an overhang
  FAC.glassHall=function(b,y,o){
    const B=new Build(),h=b.h,pw=o.pw||1.5,ph=o.ph||1.2;
    sides(b).forEach((s,si)=>{const n=Math.max(1,Math.round(s.L/pw)),y0=0.45,y1=h-0.7,r=Math.max(1,Math.round((y1-y0)/ph)),P=(a,yy,out)=>[s.o[0]+s.t[0]*a+s.n[0]*(out||0),y+yy,s.o[1]+s.t[1]*a+s.n[1]*(out||0)];
      B.quad(P(0,y0),[s.t[0]*s.L,0,s.t[1]*s.L],[0,y1-y0,0],[0,1,n,1+r],o.bar||0xdfe4e8,[3,(si*0.23+Math.abs(b.x0)*0.071)%1,s.L/n,(y1-y0)/r]);
      B.quad(P(0,y1),[s.t[0]*s.L,0,s.t[1]*s.L],[0,h-y1,0],[0,0,1,1],o.trim,[4,0,1,1],0.8,1);
      // steel columns in front of the glass
      const c=Math.max(1,Math.round(s.L/6));for(let k=0;k<=c;k++){const a=Math.min(s.L-0.12,Math.max(0.12,k*s.L/c)),q=P(a,0,0.08);B.box(q[0]-0.12,q[0]+0.12,y,y+h-0.2,q[2]-0.12,q[2]+0.12,o.trim);}});
    B.box(b.x0-0.08,b.x1+0.08,y,y+0.45,b.z0-0.08,b.z1+0.08,0x85888a);
    B.box(b.x0-0.45,b.x1+0.45,y+h-0.15,y+h+0.32,b.z0-0.45,b.z1+0.45,o.trim,X?SNOW_C:o.roof||0x9aa0a4);
    return B;
  };
  const _m=updateMood;updateMood=function(dt){_m(dt);FAC.q.value=gfxFine()?1:0;if(typeof LOOK!=='undefined')FAC.day.value=LOOK.day.value;};
})();
