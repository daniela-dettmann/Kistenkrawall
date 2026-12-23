/* Kistenkrawall: Petrols Anführer „Rostkappe“ (nur Einzelspieler; lädt vor ai.js).
   Vor jeder Welle wählt er einen Plan. Der Plan sagt, welche Kisten die Bande sammelt, wie hoch sie stapelt und wie sie
   danach angreift.
   - Leicht: drei einfache Pläne. Er verrät vorher, was kommt und von welcher Seite.
   - Normal: wechselnde Pläne, nie zweimal derselbe hintereinander, nur eine Andeutung vorher. Fehlt zu Wellenbeginn,
     was der Plan braucht (zum Beispiel der Panzer), greift er so an, wie es zu den vorhandenen Einheiten passt.
   - Schwer: Er schaut, womit du spielst (Türme, Fahrzeuge, hoher Stapel, Seite) und was in den letzten Wellen gewirkt
     hat, und wählt den Gegenplan. Dafür beginnt er schwächer und wird bis Welle 4 stärker.
   Alles steht in teams[1].chief und wird mit der Runde gespeichert. */
'use strict';
// build = stacks to open one after the other [colour, crates]; att = more or fewer attackers; shape: 'eine' = everybody over one side, 'zange' = both
const PLANS={
  trupp:   {build:[['blau',4],['blau',2],['blau',4]],att:0,shape:'eine',say:'Ich schicke einen kleinen Trupp.',hint:'Frische Leute braucht die Bande.'},
  sturm:   {build:[['blau',5],['blau',4],['blau',2],['blau',7]],att:1,shape:'eine',say:'Alle Mann auf eine Stelle!',hint:'Zusammen sind wir stark.'},
  zange:   {build:[['blau',4],['gelb',1],['blau',5],['gelb',5]],att:0,shape:'zange',say:'Wir nehmen sie in die Zange.',hint:'Links oder rechts? Ratet doch.'},
  panzer:  {build:[['blau',8],['blau',3],['blau',4]],att:0,shape:'zange',need:'tank',say:'Mein Panzer rollt!',hint:'Riecht ihr das? Motoröl!'},
  moerser: {build:[['gelb',8],['blau',4],['gelb',1]],att:0,shape:'zange',need:'moerser',say:'Der Mörser grüßt eure Türme.',hint:'Gleich regnet es Eisen.'},
  luft:    {build:[['blau',6],['blau',4],['blau',2]],att:0,shape:'zange',say:'Augen nach oben!',hint:'Schaut mal in den Himmel.'},
  festung: {build:[['gelb',4],['gelb',4],['blau',4]],att:-1,shape:'eine',say:'Wir mauern uns ein.',hint:'An unseren Türmen beißt ihr euch die Zähne aus.'},
  raub:    {build:[['blau',4],['gelb',5],['blau',2]],att:0,shape:'zange',say:'Holt euch ihre Kisten!',hint:'Schöner Stapel habt ihr da. Noch.'},
  jagd:    {build:[['blau',3],['blau',3],['blau',4]],att:0,shape:'zange',hunt:true,say:'Knackt ihre Fahrzeuge!',hint:'Eure Fahrzeuge? Bald Altmetall.'}
};
const CHIEF_PLANS={leicht:['trupp','festung','sturm'],normal:['sturm','zange','panzer','moerser','luft','festung','raub'],schwer:['sturm','zange','panzer','moerser','luft','raub','jagd','festung']};
const chiefLevel=()=>D===DIFFS.leicht?'leicht':D===DIFFS.schwer?'schwer':'normal';
const chiefSide=bx=>(bx<0)===(BRIDGES[0]<0)?0:1;
const chiefNew=()=>({plan:null,last:null,todo:[],bx:0,told:false,mem:{},by:{turm:0,fahrzeug:0,du:0,fuss:0},side:[0,0],hq:0,lost:0,kills:0});
function chief(){const T=teams[1];if(!T.chief)T.chief=chiefNew();if(!T.chief.plan)chiefPick();return T.chief;}

/* What Petrol can see of you */
function chiefEyes(){
  const own=units.filter(u=>u.alive&&u.team===0);
  return {turm:own.filter(u=>u.kind==='turm').length,fz:own.filter(u=>isVeh(u)&&u.kind!=='turm').length,stapel:pads[0].stack.length,
    meine:units.filter(u=>u.alive&&u.team===1&&u.kind==='turm').length,leute:teamUnits(1).length};
}
/* Hard: the answer to how you play, plus what has worked so far */
function chiefScore(p,C,E){
  const tot=C.by.turm+C.by.fahrzeug+C.by.du+C.by.fuss||1,tT=1+C.by.turm/tot,tF=1+C.by.fahrzeug/tot;
  let s=rand(0,1);
  if(p==='moerser')s+=E.turm*1.6*tT;
  if(p==='luft')s+=E.turm*0.9*tT+E.stapel*0.1;
  if(p==='panzer')s+=0.8+E.turm*0.7*tT;
  if(p==='jagd')s+=E.fz*1.9*tF-1;
  if(p==='raub')s+=E.stapel>=4?E.stapel*0.35:-1;
  if(p==='sturm')s+=(E.leute>=5?1.2:0.4)-E.turm*0.9*tT;
  if(p==='zange')s+=1;
  if(p==='festung')s+=(E.leute<=3?0.8:-0.6)-E.meine*0.8+(hqs[1].hp<hqs[1].max*0.45?1.6:0);
  const m=C.mem[p];if(m)s+=clamp(m.s/m.n,-2,2);
  if(p===C.last)s-=1.2*(C.row||1);   // a good trick, but not for ever
  return s;
}
function chiefPick(){
  const T=teams[1],C=T.chief||(T.chief=chiefNew()),lv=chiefLevel(),pool=CHIEF_PLANS[lv].filter(p=>p!=='festung'||chiefEyes().meine<3);
  C.row=C.plan&&C.plan===C.last?(C.row||1)+1:1;C.last=C.plan;
  if(lv==='schwer'){const E=chiefEyes();let b=null,bs=-1e9;for(const p of pool){const s=chiefScore(p,C,E);if(s>bs){bs=s;b=p;}}C.plan=b;}
  else C.plan=pick(pool.filter(p=>p!==C.last));
  C.again=false;C.todo=PLANS[C.plan].build.map(b=>b.slice());C.bx=pick(BRIDGES);C.told=false;
}

/* ----- building: which colour, how high ----- */
// crates of a colour within reach: own half and own pile
const chiefStock=sort=>crates.filter(c=>c.state==='ground'&&c.z<2&&(c.gold||c.sort===sort)).length;
function chiefSort(){
  const C=chief();if(teamUnits(1).length<3)return 'blau';if(!C.todo.length)return chiefStock('blau')>=chiefStock('gelb')?'blau':'gelb';
  // the plan's next colour is short, but plenty of the other one is lying around: do that stack first
  const a=C.todo[0][0],b=a==='blau'?'gelb':'blau';
  return chiefStock(a)<2&&chiefStock(b)>=4?b:a;
}
function chiefGoal(pad){
  const C=chief(),c=stackColor(pad);if(teamUnits(1).length<3&&c!=='gelb')return 4;
  const m=c?C.todo.find(b=>b[0]===c):C.todo[0];return m?m[1]:Math.min(4,Math.max(2,chiefStock(c||'blau')+pad.stack.length));
}
// no crate of the right colour around: a small stack is opened as it is. A big one (tank, mortar, airstrike) waits for more,
// until the wave is close or the other colour blocks the supply
function chiefSaves(pad){
  if(!inPeace()||peaceT<20||chiefGoal(pad)<6)return false;
  return chiefStock(stackColor(pad)==='blau'?'gelb':'blau')<9;
}
function chiefOpened(sort){const C=chief(),i=C.todo.findIndex(b=>b[0]===sort);if(i>=0)C.todo.splice(i,1);}

/* ----- nothing to carry in the rest phase ----- */
// what needs repair: turrets and vehicles first, then the headquarters (not on easy); at most two at the same place
function chiefFix(u){
  let b=null,bd=1e9;
  const busy=t=>units.filter(o=>o!==u&&o.alive&&o.team===1&&o.plan==='wartung'&&o.goal&&Math.hypot(o.goal.x-t.x,o.goal.z-t.z)<1).length>1;
  for(const t of units)if(t.alive&&t.team===1&&t!==u&&isVeh(t)&&t.hp<t.maxHp*0.98){const d=dist(u,t);if(d<bd&&!busy(t)){bd=d;b=t;}}
  const h=hqs[1];if(!b&&!h.dead&&h.hp<h.max*0.98&&!busy(h))b=h;
  return b;
}
function chiefIdle(u){   // true: this one has something to do
  if(MP||u.team!==1||!inPeace())return false;const lv=chiefLevel(),C=chief();
  if(!isVeh(u)&&lv!=='leicht'){const t=chiefFix(u);if(t){u.plan='wartung';u.goal={x:t.x,z:t.z};return true;}}
  if(peaceT<22&&u.role!=='sammler'){   // fall in before the attack: on easy at the side it comes from, otherwise spread over both
    const bx=lv==='leicht'?C.bx:BRIDGES[u.id%2];if(u.plan!=='antreten'||!u.goal){u.plan='antreten';u.goal={x:bx+rand(-3,3),z:-(17+ZS)-rand(0,4)};}return true;}
  return false;
}
function chiefWork(u,dt,P){
  const g=u.goal,t=g&&(units.find(o=>o.alive&&o.team===1&&o!==u&&isVeh(o)&&Math.hypot(o.x-g.x,o.z-g.z)<1.5)||(Math.hypot(hqs[1].x-g.x,hqs[1].z-g.z)<1?hqs[1]:null));
  const max=t?(t.maxHp||t.max):0;if(!t||t.dead||t.hp>=max){u.goal=null;u.thinkT=0;return;}
  if(!moveToward(u,t.x,t.z,dt,P,(t.r||1)+1.7))return;
  u.h+=clamp(angDiff(Math.atan2(t.x-u.x,t.z-u.z),u.h),-4*dt,4*dt);t.hp=Math.min(max,t.hp+(t===hqs[1]?1.2:8)*dt);
  u.fixT=(u.fixT||0)-dt;if(u.fixT<=0){u.fixT=rand(0.5,0.9);if(state==='play'&&player&&dist(u,player)<40)sparks(u.x+Math.sin(u.h)*0.9,hgt(u.x,u.z)+1.1,u.z+Math.cos(u.h)*0.9,2);}
}

/* ----- attacking ----- */
// Hard grows: the first wave plays about like Normal, from wave 4 on it is at full strength
const chiefK=()=>clamp((waveNo-1)/3,0,1);
let chiefRamp={w:-1,o:null};
function chiefParams(){
  if(D!==DIFFS.schwer)return D;
  if(chiefRamp.w===waveNo)return chiefRamp.o;
  const a=DIFFS.normal,k=0.25+0.75*chiefK(),o=Object.assign({},D);
  for(const q of ['speed','jitter','turn','react','cdMul','aggro','strafe','retreatAt'])o[q]=a[q]+(D[q]-a[q])*k;
  if(waveNo<2)o.sync=false;
  chiefRamp={w:waveNo,o};return o;
}
/* Nobody loses a round to a single wave right at the start: once the attack has done enough damage, the leader whistles his
   gang back. The limit rises from wave to wave; on hard there is none from wave 4 on. */
const chiefLimit=()=>({leicht:0.25+0.05*waveNo,normal:0.3+0.1*waveNo,schwer:waveNo>3?9:0.25+0.17*waveNo})[chiefLevel()];
function chiefBack(W){
  if(state!=='play'||W.phase!=='attack'||hqs[0].dead)return;
  const C=chief();if(!C.hq||(C.hq-hqs[0].hp)/hqs[0].max<chiefLimit())return;
  for(const u of units)if(u.team===1&&u.alive){if(u.attacker||u.z>0)u.retreating=true;u.attacker=false;u.go=false;u.thinkT=0;}
  W.phase='done';W.groups=[];C.back=(C.back||0)+1;chiefSay(pick(['Das reicht für heute. Zurück mit euch!','Genug gebeult. Abmarsch!','Rückzug! Den Rest holen wir uns nächstes Mal.']));
}
/* The plan as it is really carried out: without the vehicle it was made for, the attack takes the shape that fits */
function chiefOrder(){
  const C=chief(),P=PLANS[C.plan],has=k=>units.some(u=>u.alive&&u.team===1&&u.kind===k);
  let shape=P.shape;if(P.need&&!has(P.need))shape=teamUnits(1).length>=5?'zange':'eine';
  return {id:C.plan,shape:D.pincer?shape:'eine',att:P.att,hunt:!!P.hunt,raid:C.plan==='raub',bx:C.bx,side:C.side};
}
function chiefSay(txt){if(state==='play'&&!MP)toast('Rostkappe: „'+txt+'“',3.4);}
const chiefWay=bx=>chiefSide(bx)?'rechts':'links';
function chiefTick(){   // the announcement in the last seconds of the rest phase
  if(MP||state!=='play'||!inPeace())return;
  const C=chief();
  // hard: half-way through the rest phase he looks across again, at what you have built meanwhile
  if(!C.again&&peaceT<peaceMin*30){C.again=true;if(chiefLevel()==='schwer'){const E=chiefEyes(),s=p=>chiefScore(p,C,E);
    let b=C.plan,bs=s(b)+0.8;for(const p of CHIEF_PLANS.schwer)if(p!==b&&!(p==='festung'&&E.meine>2)){const v=s(p);if(v>bs){bs=v;b=p;}}
    if(b!==C.plan){C.plan=b;C.todo=PLANS[b].build.map(q=>q.slice());C.turned=(C.turned||0)+1;}}}
  if(peaceT>30)return;
  if(C.told)return;C.told=true;const P=PLANS[C.plan],lv=chiefLevel();
  if(lv==='leicht')chiefSay(P.say+' Wir kommen von '+chiefWay(C.bx)+'!');
  else if(lv==='normal')chiefSay(P.hint);
}
function chiefWaveStart(){
  if(MP)return;const C=chief();C.hq=hqs[0].hp;C.lost=0;C.kills=0;
  if(chiefLevel()==='schwer'){const E=chiefEyes();
    chiefSay(C.plan==='moerser'&&E.turm?'Eure Türme? Kenne ich. Mörser, Feuer!':C.plan==='jagd'&&E.fz?'Schönes Fahrzeug. Das gehört jetzt auf den Schrott!':C.mem[C.plan]&&C.mem[C.plan].s>0?'Das hat schon einmal geklappt. '+PLANS[C.plan].say:PLANS[C.plan].say);}
}
function chiefWaveEnd(){   // remember how it went, then plan the next one
  if(MP)return;const C=chief(),s=(C.hq-hqs[0].hp)/hqs[0].max*6+C.kills*0.4-C.lost*0.4,m=C.mem[C.plan]||(C.mem[C.plan]={n:0,s:0});
  m.n++;m.s+=s;C.side[0]*=0.6;C.side[1]*=0.6;for(const k in C.by)C.by[k]*=0.7;   // older waves count less
  chiefPick();
}
function chiefDeath(u,by){
  if(MP||inPeace()||!teams[1].chief)return;const C=teams[1].chief;
  if(u.team===0){C.kills++;return;}
  C.lost++;if(u.attacker&&u.waveBx!==undefined)C.side[chiefSide(u.waveBx)]++;
  if(by)C.by[by.kind==='turm'?'turm':isVeh(by)?'fahrzeug':by===player?'du':'fuss']++;
}
