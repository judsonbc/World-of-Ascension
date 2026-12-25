/* ---------- v5_647 TRAINING DUMMY ----------
   Menu > Dummy, or chat /dummy [boss|off|reset]. A target only YOU see: it never moves, fights back or dies and gives no EXP or loot. It has the DEF of a monster (or boss) of YOUR level and
   goes through hitMonster like a real one (accuracy, DEF, class balance, gear bonuses, crits), but nothing is sent to the server (id -1). Execute bonuses and lifesteal do not apply.
   It is an ordinary entry at the END of mons (the server's monster ids are indexes below it), so skills, area hits, spirits and pets all reach it. Auto-hunt, pets and spirits never
   pick it by themselves. The panel shows damage, DPS, hits, crits and misses; DUMMY_IDLE seconds without a hit ends the measurement and the next hit starts a new one. */
const DUMMY_HP=1e12,DUMMY_IDLE=10,DUMMY_FAR=1500;
let DUMMY=null,dummyUiEl=null;
let DUMMY_COPY=null,DUMMY_LIST=[]; /* v5_658 the friend / clan mate being copied; the list the server sent */
const DPS={tot:0,hits:0,crits:0,miss:0,max:0,t0:0,t1:0};
function dpsReset(){DPS.tot=DPS.hits=DPS.crits=DPS.miss=DPS.max=DPS.t0=DPS.t1=0;dummyRender()}
function dummyNote(dmg,crit){ /* dmg 0 = a miss */
  const t=performance.now()/1000;
  if(DPS.t1&&t-DPS.t1>DUMMY_IDLE)dpsReset();
  if(!DPS.t0)DPS.t0=t;DPS.t1=t;
  if(!dmg)DPS.miss++;else{DPS.hits++;DPS.tot+=dmg;if(crit)DPS.crits++;if(dmg>DPS.max)DPS.max=dmg}
  dummyRender();
}
const dummyDps=()=>DPS.tot/Math.max(1,DPS.t1-DPS.t0);
function dummyStats(m){ /* follows your level, so DEF and hit chance stay those of an equal-level monster */
  const c=DUMMY_COPY;m.copy=!!c;m.name=c?c.name+'\u2019s dummy':(m.boss?'Boss Dummy':'Training Dummy');
  const top=c?c.mh:DUMMY_HP;if(m.maxhp!==top){m.maxhp=top;dummyRefill()}
  if(c){m.lvl=c.lv;m.def=c.df;return}
  m.lvl=P.lvl;m.def=Math.round((MON_DEF_BASE+P.lvl*MON_DEF_PER_LV)*(m.boss?BOSS_DEF_MUL:1));
}
/* v5_659 a copied player has their real HP pool and natural out-of-hub regen (same formula as your own, in 05_render2d.js). Emptying it is a KO: the time is kept and the pool refills. */
const dummyRegen=lv=>1+lv*.15;
function dummyRefill(){const m=DUMMY;if(m){m.hp=m.maxhp;m.ko0=0;m.koT=0;m.rt=0}}
function dummyReset(){dummyRefill();dpsReset()}
/* v5_660 DUEL SIMULATION: a hit on a copied player goes through the same steps as a real PvP hit. KEEP EQUAL TO the "phit" case, defRed, pvpGap and pvpMatch in game.go,
   and to the 'phurt' message (08_network_social.js) and hurtPlayer (02_combat.js) on the victim's side. Not simulated: their skills, shields, heals and attacks. */
const DUEL_MATCH_LV=[30,100,200,300,600,1000];
const DUEL_MATCH=[[[1,1.231,1.742,1.434,0.939],[0.812,1,1.609,1.166,0.881],[0.574,0.621,1,0.934,0.628],[0.697,0.858,1.07,1,0.782],[1.065,1.135,1.592,1.28,1]],[[1,0.945,1.435,1.407,0.892],[1.058,1,1.553,1.392,0.968],[0.697,0.644,1,0.848,0.941],[0.711,0.718,1.179,1,0.871],[1.121,1.033,1.063,1.148,1]],[[1,1.443,1.223,1.058,0.709],[0.693,1,1.29,0.764,0.543],[0.818,0.775,1,0.894,0.89],[0.945,1.309,1.119,1,0.78],[1.41,1.842,1.124,1.282,1]],[[1,1.653,1.316,0.888,0.764],[0.605,1,1.104,0.663,0.526],[0.76,0.906,1,0.923,0.973],[1.126,1.508,1.084,1,0.782],[1.309,1.902,1.028,1.279,1]],[[1,1.158,1.279,1,0.915],[0.864,1,1.235,0.829,0.758],[0.782,0.81,1,1.007,1],[1,1.206,0.993,1,1.059],[1.093,1.32,1,0.944,1]],[[1,1.314,1.477,0.971,1.511],[0.761,1,1.194,0.552,0.739],[0.677,0.837,1,0.82,1],[1.03,1.812,1.22,1,1.494],[0.662,1.353,1,0.669,1]]];
function dummyMatchMul(lv,a,v){
  let i=0;while(i<DUEL_MATCH_LV.length-2&&lv>DUEL_MATCH_LV[i+1])i++;
  const f=clamp((lv-DUEL_MATCH_LV[i])/(DUEL_MATCH_LV[i+1]-DUEL_MATCH_LV[i]),0,1);
  return DUEL_MATCH[i][a][v]*(1-f)+DUEL_MATCH[i+1][a][v]*f;
}
function dummyDuelStats(c){ /* everything that depends on who attacks (you) and who is hit (them) */
  let gap=P.lvl-c.lv,eff=P.lvl;if(gap>PVP_MAX_GAP){gap=PVP_MAX_GAP;eff=c.lv+PVP_MAX_GAP}
  const cs=clamp(gap/PVP_CAP_GAP,0,1),g=eff-c.lv,pg=g>0?Math.max(.5,1/(1+g*.01)):Math.min(1.25,1-g*.005);
  const D=clamp(Math.min(P.lvl-c.lv,PVP_MAX_GAP)/PVP_CAP_GAP,0,1),a=clamp(P.cls,0,4),v=clamp(c.cls,0,4);
  return{D,lethal:gap>=500,gapF:pg+(1-pg)*cs,defRed:Math.min(.75,c.df/(c.df+10+eff*3)),cap:.1+.9*cs,match:dummyMatchMul(P.lvl,a,v),
    dodge:Math.max(0,c.eva-Math.max(0,P.lvl-c.lv)*EVA_LV_PEN)/100*(1-D),cev:c.cev/100*(1-D),cdr:c.cdr/100*(1-D),pdr:c.pdr/100*(1-D)};
}
function dummyRoll(c,dmg,crit,orb,near){ /* one hit: the damage they would take, 0 = dodged */
  const s=dummyDuelStats(c);
  let d=clamp(Math.max(1,Math.round(dmg*(1+pabVal()/100))),1,1e12);
  d=Math.round(d*PVP_MULT*(1-s.defRed)*s.gapF);
  if(s.lethal)d=Math.max(d,c.mh);else{d=Math.min(d,Math.round(c.mh*s.cap));d=Math.round(d*s.match*(orb?.2:1))}
  d=Math.max(1,d);
  if(c.cls===2&&near)d=Math.max(1,Math.round(d*(1-IG_GUARD*(1-s.D))));
  if(rnd()<s.dodge)return 0;
  if(crit)d=Math.max(1,Math.round(rnd()<s.cev?d/CRIT_MUL:d*(1-(1-1/CRIT_MUL)*s.cdr)));
  return Math.max(1,Math.round(d*(1-s.pdr)));
}
function dummyDuel(m,dmg,crit){
  const d=dummyRoll(DUMMY_COPY,dmg,crit,SPIRIT_HIT,dist(P.x,P.y,m.x,m.y)<=IG_GUARD_R);
  combatPing();
  if(!d){pop(m.x,m.y-m.r-8,'DODGE','#bfe6ff',14);SFX('dodge');dummyNote(0);return 0}
  m.flash=.12;monHitFx(m,crit,false,P.x,P.y);spark(m.x,m.y,crit?'#ffd36b':'#ffb0a0',crit?10:5,160,.3,2.4);if(crit)shake=Math.max(shake,.4);
  dummyHit(m,d);pop(m.x,m.y-m.r-8,String(d)+(crit?'!':''),crit?'#ffd36b':'#fff',crit?17:13);SFX(crit?'crit':'hit');dummyNote(d,crit);return d;
}
function dummyHit(m,dmg){
  if(!m.copy){m.hp=m.maxhp;return}
  const t=performance.now()/1000;
  if(!m.ko0)m.ko0=t;
  m.hp-=dmg;
  if(m.hp<=0){m.koT=t-m.ko0;m.ko0=0;m.hp=m.maxhp;pop(m.x,m.y-m.r-26,'KO '+m.koT.toFixed(1)+' s','#ffd24a',17)}
}
function dummyHeal(m){
  const t=performance.now()/1000,dt=m.rt?Math.min(1,t-m.rt):0;m.rt=t;
  if(!m.copy||m.hp>=m.maxhp)return;
  m.hp=Math.min(m.maxhp,m.hp+dt*dummyRegen(m.lvl));
  if(m.hp>=m.maxhp)m.ko0=0;
  if(t-(m.drawn||0)>.25){m.drawn=t;dummyRender()}
}
function dummyList(msg){ /* server reply: [name,level,class,maxHP,def,ps,group] */
  DUMMY_LIST=(msg.l||[]).map(e=>({name:String(e[0]).slice(0,16),lv:clamp(e[1]|0,1,MAXLV),cls:e[2]|0,mh:Math.max(1,+e[3]||1),df:Math.max(0,+e[4]||0),ps:+e[5]||0,group:e[6]|0,full:!!e[7],eva:+e[8]||0,cev:+e[9]||0,cdr:+e[10]||0,pdr:+e[11]||0}));
  if(DUMMY_COPY)DUMMY_COPY=DUMMY_LIST.find(q=>q.name===DUMMY_COPY.name)||null;
  dummyFill();if(DUMMY){dummyStats(DUMMY);dummyRender()}
}
function dummyFill(){
  if(!dummyUiEl)return;const s=dummyUiEl.querySelector('select');s.innerHTML='';
  s.add(new Option(DUMMY_LIST.length?'Copy: nobody':'No friend or clan stats yet',''));
  for(const [g,label] of [[0,'Friends'],[1,'Clan mates']]){
    const l=DUMMY_LIST.filter(q=>q.group===g);if(!l.length)continue;
    const og=document.createElement('optgroup');og.label=label;
    for(const q of l)og.appendChild(new Option(q.name+' (Lv '+q.lv+')',q.name));
    s.appendChild(og);
  }
  s.value=DUMMY_COPY?DUMMY_COPY.name:'';
}
function dummyOff(quiet){
  const m=DUMMY;DUMMY=null;if(dummyUiEl)dummyUiEl.hidden=true;
  if(!m)return;
  const i=mons.indexOf(m);if(i>=0)mons.splice(i,1);
  m.dead=true;m.dieT=0;if(P.target===m)P.target=null;if(P.sel===m)P.sel=null;
  if(!quiet)say('Training dummy removed.','#8d9aa2');
}
function dummyCall(boss){
  if(!started)return;
  if(STRIP){say('No training dummy inside a raid.','#8d9aa2');return}
  dummyOff(true);
  let x=P.x+110,y=P.y;const fromHub=dist(x,y,C,C)<TOWN+80;
  if(fromHub){const d=dist(P.x,P.y,C,C),a=d>1?Math.atan2(P.y-C,P.x-C):Math.PI/2;x=C+Math.cos(a)*(TOWN+90);y=C+Math.sin(a)*(TOWN+90)}
  const m=monsterAt(x,y,null,P.lvl);
  Object.assign(m,{id:-1,dummy:true,boss:!!boss,name:boss?'Boss Dummy':'Training Dummy',col:'#c9a45c',r:boss?30:18,spd:0,aggro:0,atk:0,exp:0,hp:DUMMY_HP,maxhp:DUMMY_HP,state:'idle',wt:1e9});
  dummyStats(m);monSolid(m);m.hx=m.x;m.hy=m.y;
  DUMMY=m;mons.push(m);dpsReset();dummyUi().hidden=false;dummyRender();dummyUiEl._place();netSend({t:'dumst'});
  const what=DUMMY_COPY?m.name:'A '+m.name.toLowerCase();
  say(fromHub?what+' stands just outside the safe hub. Step out and tap it to attack.':what+' stands next to you. Tap it to attack.','#ffd24a',6000);
}
function dummyCmd(a){
  const s=String(a||'').toLowerCase();
  if(s==='off'||s==='remove')dummyOff();else if(s==='reset')dummyReset();else dummyCall(s==='boss');
}
function dummyTick(){ /* every frame: gone with a world change or when you walk far away */
  const m=DUMMY;if(!m)return;
  if(!mons.includes(m)||STRIP||dist(P.x,P.y,m.x,m.y)>DUMMY_FAR){dummyOff(true);return}
  dummyStats(m);dummyHeal(m);
}
/* v5_657 drag the panel anywhere but its buttons (mouse or finger). It stays on screen and the spot is remembered in this browser. */
function dummyPlace(el,x,y){
  el.style.left=Math.round(Math.max(0,Math.min(innerWidth-el.offsetWidth,x)))+'px';el.style.top=Math.round(Math.max(0,Math.min(innerHeight-el.offsetHeight,y)))+'px';
}
function dummyDrag(el){
  let d=null,pos=null;
  try{const o=JSON.parse(localStorage.getItem('dummyPos')||'null');if(o&&typeof o.x==='number'&&typeof o.y==='number')pos=o}catch(e){}
  el.addEventListener('pointerdown',e=>{if(e.button>0||e.target.closest('button,select'))return;const r=el.getBoundingClientRect();d={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top};try{el.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault()});
  el.addEventListener('pointermove',e=>{if(!d||e.pointerId!==d.id)return;dummyPlace(el,e.clientX-d.dx,e.clientY-d.dy);pos={x:el.offsetLeft,y:el.offsetTop}});
  const end=e=>{if(!d||e.pointerId!==d.id)return;d=null;try{if(pos)localStorage.setItem('dummyPos',JSON.stringify(pos))}catch(_){}};
  el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);
  addEventListener('resize',()=>{if(!el.hidden&&pos)dummyPlace(el,pos.x,pos.y)});
  el._place=()=>{if(pos)dummyPlace(el,pos.x,pos.y)};
}
function dummyUi(){
  if(dummyUiEl)return dummyUiEl;
  const el=document.createElement('div');el.id='dummyPanel';
  el.innerHTML='<div class="dh">Training dummy</div><div class="dps"><b></b> DPS</div><select aria-label="Copy a friend or clan mate"></select><div class="ds"></div><div class="db"></div>';
  const row=el.querySelector('.db');
  for(const [txt,fn] of [['Reset',dummyReset],['Normal / Boss',()=>dummyCall(DUMMY&&!DUMMY.boss)],['Remove',()=>dummyOff()]]){
    const b=document.createElement('button');b.type='button';b.textContent=txt;b.addEventListener('click',e=>{e.stopPropagation();fn()});row.appendChild(b)}
  el.addEventListener('pointerdown',e=>e.stopPropagation());
  const sel=el.querySelector('select');
  sel.addEventListener('keydown',e=>e.stopPropagation());
  sel.addEventListener('change',()=>{DUMMY_COPY=DUMMY_LIST.find(q=>q.name===sel.value)||null;sel.blur();if(DUMMY){dummyStats(DUMMY);dummyReset()}});
  document.body.appendChild(el);dummyDrag(el);dummyUiEl=el;dummyFill();return el;
}
function dummyRender(){
  const el=dummyUiEl;if(!el||!DUMMY)return;
  const n=v=>Math.round(v).toLocaleString(),sw=DPS.hits+DPS.miss;
  el.querySelector('.dh').textContent=DUMMY.name+' \u00b7 Lv '+DUMMY.lvl;
  el.querySelector('.dps b').textContent=n(dummyDps());
  const c=DUMMY_COPY,dps=dummyDps(),rg=c?dummyRegen(c.lv):0,s=c?dummyDuelStats(c):null,pc=v=>Math.round(v*100)+'%';
  el.querySelector('.ds').textContent=(c?'HP '+n(Math.ceil(DUMMY.hp))+' / '+n(c.mh)+' \u00b7 regen '+rg.toFixed(1)+'/s\n'+CLASSES[clamp(c.cls,0,4)].n+' \u00b7 PS '+n(c.ps)+'\nDEF '+n(c.df)+' (blocks '+pc(s.defRed)+')\nDodge '+pc(s.dodge)+' \u00b7 crit EVA '+pc(s.cev)+'\nCrit DMG cut '+pc(s.cdr)+' \u00b7 PvP DMG cut '+pc(s.pdr)+'\nClass balance x'+s.match.toFixed(2)+(s.lethal?' \u00b7 your hits are lethal':' \u00b7 max per hit '+pc(s.cap)+' HP')+(c.full?'':'\nDodge and cuts unknown until they log in again')+'\nTime to KO at this DPS: '+(dps>rg?(c.mh/(dps-rg)).toFixed(1)+' s':dps>0?'never (regen is higher)':'-')+(DUMMY.koT?'\nLast KO: '+DUMMY.koT.toFixed(1)+' s':'')+'\n':'')+'Total '+n(DPS.tot)+' in '+(DPS.t1-DPS.t0).toFixed(1)+' s\nHits '+n(DPS.hits)+' \u00b7 average '+n(DPS.hits?DPS.tot/DPS.hits:0)+' \u00b7 best '+n(DPS.max)+
    '\nCrits '+(DPS.hits?Math.round(DPS.crits/DPS.hits*100):0)+'% \u00b7 '+(c?'dodged ':'misses ')+(sw?Math.round(DPS.miss/sw*100):0)+'%';
}
/* 3D body: a straw post in units of the monster's radius; userData has the shape updMon / animMonster expect from AL3D.makeMonster */
function dummyMesh(){
  const g=new THREE.Group(),own=[];
  const add=(geo,col,x,y,z,rx,rz)=>{const mat=new THREE.MeshLambertMaterial({color:col}),o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);o.rotation.set(rx||0,0,rz||0);g.add(o);own.push(geo,mat);return mat};
  add(new THREE.CylinderGeometry(.7,.85,.25,12),'#5a4632',0,.12,0);
  add(new THREE.CylinderGeometry(.16,.2,1.4,8),'#7a5a38',0,.9,0);
  const body=add(new THREE.CylinderGeometry(.55,.45,1.2,12),'#c9a45c',0,1.9,0);
  add(new THREE.CylinderGeometry(.11,.11,2,8),'#7a5a38',0,2.2,0,0,Math.PI/2);
  const head=add(new THREE.SphereGeometry(.42,12,10),'#d8b873',0,2.9,0);
  add(new THREE.CylinderGeometry(.33,.33,.08,16),'#e8e0ca',0,1.95,.53,Math.PI/2);
  add(new THREE.CylinderGeometry(.2,.2,.1,16),'#c0392b',0,1.95,.55,Math.PI/2);
  add(new THREE.CylinderGeometry(.07,.07,.12,12),'#e8e0ca',0,1.95,.57,Math.PI/2);
  g.userData={rig:{anim(){},sp:1,sw:1},flash:[body,head],h:3.3,seed:0,fl:false,far:false,small:[],boss:false,mat:{dispose(){for(const o of own)o.dispose()}}};
  return g;
}
function drawDummy2D(m,x,y){
  const s=m.r/14;ctx.save();ctx.translate(x+(m.hitT>0?(m.hitDx||0)*3:0),y);ctx.scale(s,s);
  ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,9,13,5,0,0,6.2832);ctx.fill();
  ctx.fillStyle='#7a5a38';ctx.fillRect(-2.5,-8,5,18);ctx.fillRect(-15,-19,30,4);
  ctx.fillStyle=m.flash>0?'#fff':'#c9a45c';ctx.fillRect(-8,-23,16,19);ctx.beginPath();ctx.arc(0,-29,6.5,0,6.2832);ctx.fill();
  for(const [r,c] of [[6,'#e8e0ca'],[4,'#c0392b'],[1.8,'#e8e0ca']]){ctx.fillStyle=c;ctx.beginPath();ctx.arc(0,-13,r,0,6.2832);ctx.fill()}
  ctx.restore();
}
$('mnDummy').addEventListener('click',e=>{e.stopPropagation();$('menu').hidden=true;dummyCall(false)});
