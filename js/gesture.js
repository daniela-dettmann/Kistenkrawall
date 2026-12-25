/* Kistenkrawall: Gesten der Blechlinge (Grafik Paket B). Reines Schauspiel, jedes Gerät rechnet es für sich:
   - Umschauen, wenn sie stehen: zu Freunden, zu fallenden Kisten am Himmel, sonst in die Gegend.
   - Winken, wenn du (oder ein Freund) vorbeikommst; beim Reden bewegen sie die Hand.
   - In der Bauruhe wippen manche im Takt der Musik, bei Regen und Schnee schütteln sie sich.
   - Nach einer überstandenen Welle jubeln alle, am Ende der Runde die Sieger.
   Nur wer eine Weile stillsteht (WAIT Sekunden), macht Gesten; wer läuft, trägt oder schießt, nie (Danielas Wunsch). Der Kopf dreht sich im Shader (hull.js, uLook). */
'use strict';
const GEST={n:{look:0,wave:0,dance:0,shake:0,cheer:0},cheer:null};
(function(){
  const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a)),mixTo=(a,b,k)=>a+(b-a)*k;
  const antB=new THREE.Vector3(0.2,1.73,-0.05),piv=new THREE.Vector3(0,1.27,0),eu=new THREE.Euler(0,0,0,'YXZ'),v=new THREE.Vector3();
  const fresh=()=>({yaw:0,pitch:0,tilt:0,arm:0,sw:0,up:0,hop:0,lean:0,idle:0,lookT:rand(0,2),at:null,ry:0,rp:0,waveT:0,waveCd:rand(2,10),shakeT:0,shakeCd:rand(2,9),danceT:0,danceCd:rand(1,8),cheerT:0,cheerIn:-1,cheerAt:0,still:true});
  const WAIT=2.5;
  const calm=u=>gameT-u.lastFire>2.5;
  let beatNow=null;   // 0…1 within a beat, and which beat, for everyone this frame
  function readBeat(){
    beatNow=null;
    try{if(typeof music!=='undefined'&&music&&soundOn&&musicVol>0&&AC&&AC.state==='running'){const b=music.beat;if(b!=null&&isFinite(b))beatNow=((-b)%1024+1024)%1024;}}catch(e){}
  }
  GEST.beat=()=>beatNow;
  /* everyone of a team (or both) throws up the arms, not all at the same moment */
  GEST.cheer=function(team){for(const u of units){if(!u.alive||u.kind!=='bot'||(team!==undefined&&u.team!==team))continue;const s=u.gs||(u.gs=fresh());s.cheerIn=rand(0,0.7);s.cheerWait=0;}};
  function pose(u,s,dt){   // carry the numbers over to the model
    const b=u.bot,g=b.g;
    b.paint.userData.kkU.look.value.set(s.yaw,s.pitch,s.tilt);
    if(b.antP){eu.set(s.pitch,s.yaw,s.tilt);b.antP.quaternion.setFromEuler(eu);b.antP.position.copy(v.copy(antB).sub(piv).applyQuaternion(b.antP.quaternion).add(piv));}
    g.rotation.z=s.lean;g.position.y+=s.hop;
    if(!u.carry){
      const a=Math.max(s.arm,s.up);b.arms[0].rotation.x=mixTo(b.arms[0].rotation.x,-2.75,a);b.arms[0].rotation.z=s.sw*a-0.22*s.up;
      b.arms[1].rotation.x=mixTo(-0.9,-2.7,s.up);b.arms[1].rotation.z=0.18*s.up;
    }else{b.arms[0].rotation.z=b.arms[1].rotation.z=0;}
    const big=u.weapon==='krachrohr',up=u.carry?0:s.up;   // the weapon goes up with the hand (rest position: setWeapon)
    b.gun.position.set(big?0.32:0.42,(big?1.0:0.82)+up*(big?0.55:0.74),(big?0.05:0.32)-up*0.12);b.gun.rotation.x=-1.15*up;
  }
  window.gesture=function(u,dt){
    const s=u.gs||(u.gs=fresh()),far=Math.hypot(u.x-camera.position.x,u.z-camera.position.z)>42;
    if(!u.alive||far){if(!s.still){Object.assign(s,{yaw:0,pitch:0,tilt:0,arm:0,sw:0,up:0,hop:0,lean:0,still:true});pose(u,s,dt);}return;}
    s.still=false;
    const peace=peaceT>0||state==='menu',quiet=calm(u),wx=typeof DN!=='undefined'?DN.wx:null;
    s.idle=u.moving?0:s.idle+dt;s.waveCd-=dt;s.shakeCd-=dt;s.danceCd-=dt;
    let yaw=0,pitch=0,tilt=0,arm=0,up=0,hop=0,lean=0;
    // ---- waving at the player who comes by (or at a friend)
    if(s.waveCd<=0&&s.waveT<=0&&s.cheerT<=0&&!u.carry&&u!==player&&quiet&&s.idle>WAIT){
      let who=null;if(player&&player.alive&&player.team===u.team){const d=Math.hypot(player.x-u.x,player.z-u.z);if(d>1.4&&d<10)who=player;}
      if(!who&&peace&&Math.random()<0.02)who=units.find(o=>o!==u&&o.alive&&o.team===u.team&&o.kind==='bot'&&Math.hypot(o.x-u.x,o.z-u.z)<7)||null;
      if(who&&Math.abs(wrap(Math.atan2(who.x-u.x,who.z-u.z)-u.h))<1.5){s.waveT=2.1;s.waveCd=rand(16,34);s.at=who;s.lookT=2.4;GEST.n.wave++;}
    }
    // ---- cheering: whoever is still running waits until the feet stand (at most 8 s), never with the enemy in the sights
    if(s.cheerIn>=0&&u.moving){if((s.cheerWait=(s.cheerWait||0)+dt)>8)s.cheerIn=-1;}
    else if(s.cheerIn>=0&&(s.cheerIn-=dt)<0){s.cheerT=rand(2.0,2.9);s.cheerAt=gameT;GEST.n.cheer++;}
    if(s.cheerT>0){s.cheerT-=dt;if(u.lastFire>s.cheerAt||u.carry||u.moving)s.cheerT=0;else{up=1;pitch=-0.28;const t=s.cheerT*7+u.id;hop=Math.abs(Math.sin(t))*0.26;tilt=Math.sin(t)*0.12;}}
    else if(s.idle>WAIT&&quiet){
      // ---- looking around: a falling crate, a friend, or simply the landscape
      if((s.lookT-=dt)<=0){
        s.lookT=rand(1.3,3.6);s.at=null;s.ry=Math.random()<0.25?0:rand(-0.8,0.8);s.rp=rand(-0.14,0.12);GEST.n.look++;
        const c=crates.find(c=>c.state==='fall'&&c.chute&&Math.hypot(c.x-u.x,c.z-u.z)<26);
        if(c&&Math.random()<0.75){s.at=c;s.lookT+=1.5;}
        else if(Math.random()<0.4){let bd=8;for(const o of units)if(o!==u&&o.alive&&o.team===u.team){const d=Math.hypot(o.x-u.x,o.z-u.z);if(d<bd){bd=d;s.at=o;}}}
      }
      if(s.at){const o=s.at;if(o.alive===false||(o.m&&o.state!=='fall'))s.at=null;else{const dx=o.x-u.x,dz=o.z-u.z,a=wrap(Math.atan2(dx,dz)-u.h);if(Math.abs(a)<2)yaw=clamp(a,-0.85,0.85);
        if(o.m)pitch=-clamp(Math.atan2(o.y-hgt(u.x,u.z)-1.5,Math.hypot(dx,dz)),0,0.6);}}
      else{yaw=s.ry;pitch=s.rp;}
      // ---- in time with the music, while there is peace
      if(s.danceT<=0&&s.danceCd<=0){s.danceCd=rand(9,20);if(beatNow!==null&&peace&&s.idle>WAIT+1&&Math.random()<0.7){s.danceT=rand(6,12);GEST.n.dance++;}}
      if(s.danceT>0){s.danceT-=dt;if(beatNow===null||!peace)s.danceT=0;else{const f=beatNow%1,side=Math.floor(beatNow)%2?1:-1,k=Math.sin(f*Math.PI);hop+=k*0.055;tilt+=side*k*0.13;pitch+=0.10*(1-k)-0.03;lean+=side*k*0.035;}}
    }
    // ---- shaking off rain or snow
    if(wx&&wx.s>0.45&&(wx.kind==='regen'||wx.kind==='schnee')&&s.shakeCd<=0&&!u.carry&&s.cheerT<=0&&quiet&&s.idle>0.8){s.shakeCd=rand(7,16);s.shakeT=0.85;GEST.n.shake++;
      if(player&&Math.hypot(u.x-player.x,u.z-player.z)<20)puffs(u.x,hgt(u.x,u.z)+1.5,u.z,4,wx.kind==='regen'?0xbfe0f2:0xffffff,{size:.16,spread:.7,up:.9,life:.5,op:.7,grow:.2});}
    if(u.sayT>3.9&&!u.carry&&s.idle>1&&quiet)arm=0.62;   // talking with the hand
    if(s.waveT>0){s.waveT-=dt;if(u.moving||u.carry||!quiet)s.waveT=0;else arm=1;}
    // ---- glide to the new pose
    const go=u.moving?2:1,k=1-Math.exp(-dt*7*go),q=1-Math.exp(-dt*12*go);
    s.yaw=mixTo(s.yaw,yaw,k*0.8);s.pitch=mixTo(s.pitch,pitch,k);s.tilt=mixTo(s.tilt,tilt,q);s.arm=mixTo(s.arm,arm,k);s.up=mixTo(s.up,up,q);s.hop=mixTo(s.hop,hop,0.6);s.lean=mixTo(s.lean,lean,q);
    s.sw=s.waveT>0?-0.3+Math.sin(gameT*10+u.id)*0.38:-0.2+Math.sin(gameT*6+u.id)*0.15;
    const keep=s.lean,y0=s.yaw;if(u.moving)s.shakeT=0;if(s.shakeT>0){s.shakeT-=dt;const a=Math.sin(s.shakeT*46)*Math.min(1,s.shakeT*3);s.lean+=a*0.09;s.yaw+=a*0.45;}
    pose(u,s,dt);s.lean=keep;s.yaw=y0;
  };
  /* The end of a wave is read from the clock, so host and guest both see it */
  let was=0;
  const _update=update;update=function(dt){
    readBeat();_update(dt);
    if(state==='play'){if(was<=0&&peaceT>1&&waveNo>0&&gameT>1)GEST.cheer();was=peaceT;}else was=1;
  };
  /* The round is over: the world stands still, but the winners jump for joy */
  let winner=-1;
  const _end=endGame;endGame=function(win,why){const t=player?player.team:0;_end(win,why);winner=win?t:1-t;GEST.cheer(winner);};
  const _cam=updateCamera;updateCamera=function(dt){
    if(state==='end'&&winner>=0)for(const u of units)if(u.alive&&u.kind==='bot'&&u.team===winner){
      const g=u.bot.g,s=u.gs||(u.gs=fresh());if(s.cheerIn<0&&s.cheerT<=0)s.cheerIn=rand(0,1.2);
      g.position.y=hgt(u.x,u.z);u.bot.arms[0].rotation.x=0;u.lastFire=-9;u.moving=false;gesture(u,dt);}
    _cam(dt);
  };
})();
