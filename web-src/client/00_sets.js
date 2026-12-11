/* ---------- GEAR SETS (v5_487) ----------
   15 sets (v5_490), one per world, named after cultivation realms 2-16 (Qi Gathering .. Samsara Breaker). A set piece is a normal boss drop with one extra optional field, it.set = 1..15
   (old saves and old items have no 'set' and keep working). The forge level belongs to the SLOT, so a piece's forge tier is floor(slot forge level / 10).
   Drop: every gear piece a boss drops has SET_DROP_CHANCE (15%) to be a set piece of the boss's world (setForWorld: world N drops set N), always Epic or Legendary.
   Bonuses unlock by how many pieces OF THAT SET you wear: 2 and 4 = plain stats, 6 and 8 = a skill effect, 11 (all slots) = the signature effect.
   Mixed sets count separately (4 + 4 + 3 pieces of three sets gives both 4-piece bonuses and the 2-piece bonus of the third).
   POWER: every bonus is scaled by the LOWEST forge tier among the worn pieces of that set (tier 10 = 100%; tier 0 and tier 1 both give 10%).
   WORLD RANK (v5_490): every set is first scaled to the same power budget (SET_REF), then multiplied by SET_MUL(N) = 1 + 0.05 x (N-1), so set 1 = x1.00 ... set 15 = x1.70. A higher world's set is therefore always stronger than a lower one at the same forge tier.
   BALANCE: one full set-1 at tier 10 is about +15-20% power; SET_PCT_CAP / SET_ST_CAP / SETFX_CAP stop mixed sets from stacking past it. The caps grow with the best (highest world) set worn: cap x SET_MUL(best active set).
   The skill effects are small engines (SETFX below) hooked into hitMonster / hurtPlayer / rewardKill; the enchant step can reuse them. */
/* v5_491: every set has its own colour c (badge, drop message, tooltip title, trade window); none is close to the gold of set effects or to the Epic / Legendary colours. */
const SET_DROP_CHANCE=.15,SET_COUNTS=[2,4,6,8,11];
const SET_MUL_STEP=.05,SET_MUL=id=>1+SET_MUL_STEP*((id|0)-1); /* v5_490 world rank: set 1 = x1.00 .. set 15 = x1.70 on every bonus value */
const SET_TIER_NAMES=['Iron','Bronze','Steel','Silver','Gold','Jade','Crystal','Dragon','Celestial','Rainbow']; /* forge tier 1..10 */
const SET_PCT_CAP=.12; /* ATK / HP / DEF: all sets together, as a fraction (0.12 = +12%) */
const SET_ST_CAP={crit:6,cdb:15,cdr:6,aspd:8,spd:5,eva:6,acc:15,cev:6,mab:10,bsa:12,mdr:6,bsd:6,qrg:1}; /* other stats: all sets together, in the stat's own unit */
const SETFX_CAP={leech:.06,exec:.3,ward:.2,wind:.35,thorn:.2,nova:.6,surge:.12,rage:.12,purse:.25,lore:.15};
const SET_PCT_KEYS={atk:1,hp:1,def:1}; /* these three are multipliers (value in %), everything else goes through gearStat */
/* s2 / s4: stats at full tier ({stat: value}); f6 / f8: [effect, value]; sig: the 11-piece signature (a name + a list of [effect, value]) */
const SETS=[
 {n:'Qi Gathering',c:'#4fdcf2',s2:{hp:3,qrg:.3},s4:{hp:4,bsd:3},f6:['surge',.04],f8:['wind',.2],sig:{n:'Spring of Qi',fx:[['surge',.06],['wind',.15],['lore',.05]]}},
 {n:'Foundation',c:'#a8845a',s2:{def:3,mdr:2},s4:{hp:4,bsd:3},f6:['ward',.1],f8:['thorn',.08],sig:{n:'Unmoving Foundation',fx:[['ward',.08],['thorn',.06],['wind',.1]]}},
 {n:'Golden Core',c:'#f7e23c',s2:{atk:3,crit:2},s4:{atk:4,cdb:6},f6:['exec',.12],f8:['rage',.04],sig:{n:'Golden Core Burst',fx:[['exec',.1],['rage',.04],['nova',.3]]}},
 {n:'Nascent Soul',c:'#ff7fc6',s2:{aspd:3,spd:2},s4:{atk:3,aspd:3,eva:2},f6:['leech',.02],f8:['rage',.04],sig:{n:'Reborn Soul',fx:[['leech',.02],['rage',.03],['surge',.04]]}},
 {n:'Soul Severing',c:'#e24fe8',s2:{mab:4,acc:6},s4:{atk:3,bsa:6},f6:['nova',.2],f8:['exec',.12],sig:{n:'Soul Reaper',fx:[['nova',.2],['exec',.08],['leech',.02]]}},
 {n:'Void Walker',c:'#5a6bff',s2:{eva:2,cev:3},s4:{def:3,eva:2,cdr:3},f6:['ward',.1],f8:['leech',.02],sig:{n:'Step Beyond',fx:[['ward',.06],['leech',.02],['rage',.04]]}},
 {n:'Dao Seeker',c:'#2f9bff',s2:{atk:2,acc:6},s4:{atk:3,hp:3,qrg:.3},f6:['lore',.06],f8:['surge',.05],sig:{n:'Dao Insight',fx:[['lore',.06],['nova',.2],['wind',.1]]}},
 {n:'Immortal Ascendant',c:'#3fdc5e',s2:{hp:3,def:2},s4:{hp:4,mdr:2},f6:['wind',.15],f8:['leech',.02],sig:{n:'Immortal Body',fx:[['wind',.15],['thorn',.06],['ward',.06]]}},
 {n:'Celestial Sovereign',c:'#1fc9a4',s2:{atk:3,bsa:4},s4:{atk:4,cdb:6},f6:['purse',.1],f8:['lore',.05],sig:{n:'Celestial Decree',fx:[['purse',.1],['nova',.2],['exec',.06]]}},
 {n:'Heavenly Monarch',c:'#ff2f55',s2:{atk:2,hp:2,def:2},s4:{atk:3,hp:3,def:3},f6:['exec',.1],f8:['rage',.05],sig:{n:'Heavenly Mandate',fx:[['exec',.08],['rage',.04],['leech',.02],['ward',.06]]}},
 {n:'Primordial Lord',c:'#ff7a2e',s2:{atk:3,crit:2,hp:2},s4:{atk:4,hp:3,cdb:6},f6:['exec',.12],f8:['rage',.05],sig:{n:'Primordial Wrath',fx:[['exec',.1],['rage',.05],['nova',.3],['leech',.02]]}},
 {n:'Eon Walker',c:'#a6f0d2',s2:{aspd:3,spd:2,cdr:2},s4:{atk:3,aspd:3,cdr:3,eva:2},f6:['surge',.05],f8:['wind',.2],sig:{n:'Timeless Stride',fx:[['surge',.06],['wind',.15],['ward',.06],['lore',.05]]}},
 {n:'Chaos Sage',c:'#9a45ff',s2:{mab:4,bsa:4,acc:6},s4:{atk:3,mab:4,bsa:6,cev:3},f6:['nova',.25],f8:['lore',.06],sig:{n:'Chaos Unbound',fx:[['nova',.3],['exec',.08],['surge',.05],['leech',.02]]}},
 {n:'Karma Emperor',c:'#b8f230',s2:{def:3,hp:3,mdr:2},s4:{def:4,hp:4,bsd:4},f6:['thorn',.1],f8:['ward',.12],sig:{n:'Karmic Retribution',fx:[['thorn',.08],['ward',.08],['wind',.12],['leech',.02]]}},
 {n:'Samsara Breaker',c:'#f4efff',s2:{atk:3,hp:3,def:3},s4:{atk:4,hp:4,def:4,crit:2},f6:['exec',.12],f8:['leech',.03],sig:{n:'Samsara Shattered',fx:[['exec',.1],['rage',.05],['leech',.02],['ward',.08],['nova',.3]]}}];
/* v5_490 POWER BUDGET: sets have different themes, so a plain x-per-world multiplier could not keep a higher set above a lower one (a stat-rich theme beats the next, weaker theme).
   Every set is first scaled to the SAME budget (setRaw = weighted sum of its bonus values, weights below = how much a point of each stat / effect is worth), then multiplied by SET_MUL(world).
   Result: at the same forge tier, set N+1 is always stronger than set N (tools/check_sets.js proves it). */
const SET_W={atk:1,hp:1,def:1,crit:1,cdb:.4,cdr:1,aspd:1,spd:1,eva:1,acc:.3,cev:1,mab:.6,bsa:.5,mdr:1,bsd:1,qrg:3};
const SETFX_W={leech:3,exec:.8,ward:.5,wind:.4,thorn:.6,nova:.5,surge:1,rage:1.5,purse:.3,lore:.5}; /* per 1% of the effect value */
const SET_REF=36;
function setRaw(S){let t=0;for(const o of [S.s2,S.s4])for(const k in o)t+=o[k]*(SET_W[k]||1);for(const a of [S.f6,S.f8].concat(S.sig.fx))t+=a[1]*100*(SETFX_W[a[0]]||1);return t}
for(const S of SETS)S.k=SET_REF/setRaw(S); /* budget scale of the set (about 0.5 .. 1.1) */
const setScale=id=>SETS[id-1].k*SET_MUL(id); /* everything a set gives is multiplied by this (budget x world rank) */
const setOk=id=>id>=1&&id<=SETS.length;
/* v5_492 WORLD LOCK: a set piece can be bought, traded or dropped at any time, but it can only be WORN (and its set bonus only counts) once the world it comes from is unlocked (set N = world N). */
const setUsable=id=>setOk(id|0)&&worldOpen(id|0);
const setLockMsg=id=>'Sealed \u2014 unlock World '+id+' ('+W[id].n+') to wear this set piece.';
/* the boss's world decides the set: 15 worlds, 15 sets (world N drops set N; v5_490, was 15 worlds over 10 sets) */
const setForWorld=w=>clamp(w|0,1,SETS.length);
const rollSetRarity=()=>rnd()<RAR[2].w/(RAR[2].w+RAR[3].w)?2:3; /* Epic or Legendary, in the proportion of their drop weights */
const setTierOf=lv=>clamp(Math.floor((lv|0)/10),0,10);
const setPower=lv=>Math.max(1,setTierOf(lv))/10;
const setTierName=lv=>{const t=setTierOf(lv);return t>0?SET_TIER_NAMES[t-1]:'Untempered'};
/* worn pieces per set: get(slotKey) -> item {g, set, lv}; returns {setId: {n: pieces, lv: lowest forge level among them}} */
function setWorn(get){const r={};for(const q of GEAR){const o=get(q.k);if(o&&o.g>0&&setUsable(o.set|0)){const e=r[o.set]||(r[o.set]={n:0,lv:1e9});e.n++;const l=o.lv|0;if(l<e.lv)e.lv=l}}return r}
/* every active bonus of the worn sets, already scaled by each set's power and capped: {st:{stat:value}, pct:{atk,hp,def}, fx:{effect:value}, sets:{...}} */
function setCalc(get){
  const w=setWorn(get),out={st:{},pct:{atk:0,hp:0,def:0},fx:{},sets:w,capMul:1};
  const addSt=(o,pw)=>{for(const k in o){const v=o[k]*pw;if(SET_PCT_KEYS[k])out.pct[k]+=v/100;else out.st[k]=(out.st[k]||0)+v}};
  const addFx=(a,pw)=>{out.fx[a[0]]=(out.fx[a[0]]||0)+a[1]*pw};
  for(const id in w){
    const e=w[id],S=SETS[id-1],pw=setPower(e.lv)*setScale(id); /* forge power x budget x world rank */
    if(e.n>=SET_COUNTS[0]&&SET_MUL(id)>out.capMul)out.capMul=SET_MUL(id);
    if(e.n>=SET_COUNTS[0])addSt(S.s2,pw);
    if(e.n>=SET_COUNTS[1])addSt(S.s4,pw);
    if(e.n>=SET_COUNTS[2])addFx(S.f6,pw);
    if(e.n>=SET_COUNTS[3])addFx(S.f8,pw);
    if(e.n>=SET_COUNTS[4])for(const a of S.sig.fx)addFx(a,pw);
  }
  const cm=out.capMul; /* caps grow with the best set worn */
  for(const k in out.pct)out.pct[k]=Math.min(SET_PCT_CAP*cm,out.pct[k]);
  for(const k in out.st)out.st[k]=Math.min((SET_ST_CAP[k]!==undefined?SET_ST_CAP[k]:15)*cm,out.st[k]);
  for(const k in out.fx)out.fx[k]=Math.min((SETFX_CAP[k]!==undefined?SETFX_CAP[k]:1)*cm,out.fx[k]);
  return out}
/* the bonuses of YOUR worn gear. Memoised on the set pieces + their slot forge levels (cheap to build), so equipping / forging / loading always refresh it. */
const SET_NONE={st:{},pct:{atk:0,hp:0,def:0},fx:{},sets:{},capMul:1};
let setMemo={sig:'',v:SET_NONE};
function setNow(){
  let sig='';for(let i=0;i<GEAR.length;i++){const o=P.gear[GEAR[i].k];if(o.g>0&&o.set>0)sig+=i+':'+o.set+':'+(o.lv|0)+(setUsable(o.set)?'':'x')+';'}
  if(!sig)return SET_NONE;
  if(sig!==setMemo.sig)setMemo={sig,v:setCalc(k=>P.gear[k])};
  return setMemo.v}
const setStat=k=>setNow().st[k]||0;   /* added to gearStat(k) */
const setPct=k=>setNow().pct[k]||0;   /* ATK / HP / DEF multiplier: (1 + setPct('atk')) */
const setFx=k=>setNow().fx[k]||0;     /* strength of one skill effect (0 = not active) */
/* ---------- skill effects ---------- */
const SET_CD={ward:0,wind:0},SET_CD_WARD=25,SET_CD_WIND=90,SET_WIND_HP=.3,SET_EXEC_HP=.3,SET_RAGE_T=5,SET_NOVA_R=150,SET_NOVA_MAX=6,SET_LEECH_CAP=.03,SET_WARD_T=5;
let setNovaBusy=false;
const setSec=()=>performance.now()/1000;
const SET_GOLD='#ffc43d'; /* v5_488 every gear set effect (buff icon, floating text, ring) is drawn in gold so it is easy to tell from skill effects */
const SETBUF={ward:null,rage:null}; /* running set buffs: {v: value, until: HBCLK time} (read by the buff icons in hud) */
/* Execute: more damage against a monster under 30% HP (multiplier used inside hitMonster) */
function setDmgMul(m){const e=setFx('exec');return e>0&&m.maxhp>0&&m.hp/m.maxhp<SET_EXEC_HP?1+e:1}
/* Lifesteal: after a normal hit (not after the extra hits of skills / thorns / shockwaves, which run with sigBusy set) */
function setOnHit(m,dmg){
  const v=setFx('leech');if(v<=0||dmg<=0)return;
  const h=healS(Math.max(1,Math.round(Math.min(maxHp()*SET_LEECH_CAP,dmg*v))));
  if(h>0&&P.hp<maxHp())P.hp=Math.min(maxHp(),P.hp+h)}
/* After the player took damage (and is still alive): Thorns, Barrier, Second Wind */
function setOnHurt(dmg,mon,byPlayer){
  const t=setSec(),th=setFx('thorn'),wd=setFx('ward'),wn=setFx('wind');
  if(th>0&&mon&&!mon.dead&&!mon.pend&&!byPlayer){const rd=Math.round(dmg*th);if(rd>0){sigBusy=true;try{hitMonster(mon,rd,false,true)}finally{sigBusy=false}}}
  if(wd>0&&t>=SET_CD.ward){SET_CD.ward=t+SET_CD_WARD;sigShield(wd,SET_WARD_T);SETBUF.ward={v:P.sh,until:HBCLK+SET_WARD_T,amt:Math.round(maxHp()*wd)};pop(P.x,P.y-44,'BARRIER',SET_GOLD,13)}
  if(wn>0&&t>=SET_CD.wind&&P.hp<maxHp()*SET_WIND_HP){SET_CD.wind=t+SET_CD_WIND;const h=healS(Math.round(maxHp()*wn));if(h>0){P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-44,'SECOND WIND +'+h,SET_GOLD,13)}}}
/* When you kill a monster: Qi Surge, Battle Fury, Shockwave (a shockwave kill never triggers another shockwave) */
function setOnKill(m){
  const su=setFx('surge'),rg=setFx('rage'),nv=setFx('nova');
  if(su>0)P.qi=Math.min(maxQi(),P.qi+maxQi()*su);
  if(rg>0){sigBuff(rg,SET_RAGE_T);SETBUF.rage={v:rg,until:HBCLK+SET_RAGE_T}}
  if(nv>0&&!setNovaBusy){
    let c=0;setNovaBusy=true;sigBusy=true;
    try{for(const q of mons){if(q===m||q.dead||q.pend)continue;if(dist(q.x,q.y,m.x,m.y)<SET_NOVA_R+q.r){hitMonster(q,Math.max(1,Math.round(atkVal()*nv)),false,true);if(++c>=SET_NOVA_MAX)break}}}
    finally{sigBusy=false;setNovaBusy=false}
    ring(m.x,m.y,SET_NOVA_R,SET_GOLD);spark(m.x,m.y,SET_GOLD,10,200,.4,2.6)}}
/* ---------- text for the bag / forge / drop messages ---------- */
const setF1=v=>String(Math.round(v*10)/10);
const SETFX_TXT={
  leech:v=>'Lifesteal: heal '+setF1(v*100)+'% of the damage you deal',
  exec:v=>'Execute: +'+setF1(v*100)+'% damage to enemies under '+SET_EXEC_HP*100+'% HP',
  ward:v=>'Barrier: a shield of '+setF1(v*100)+'% max HP when hit ('+SET_CD_WARD+' s cooldown)',
  wind:v=>'Second Wind: heal '+setF1(v*100)+'% max HP when hit below '+SET_WIND_HP*100+'% HP ('+SET_CD_WIND+' s cooldown)',
  thorn:v=>'Thorns: reflect '+setF1(v*100)+'% of the damage you take',
  nova:v=>'Shockwave: a kill deals '+setF1(v*100)+'% ATK to enemies around it',
  surge:v=>'Qi Surge: a kill restores '+setF1(v*100)+'% max Qi',
  rage:v=>'Battle Fury: a kill gives +'+setF1(v*100)+'% ATK for '+SET_RAGE_T+' s',
  purse:v=>'Fortune: +'+setF1(v*100)+'% coins from kills',
  lore:v=>'Scholar: +'+setF1(v*100)+'% EXP from kills'};
function setStatTxt(o,pw){const a=[];for(const k in o){const v=o[k]*pw;a.push(SET_PCT_KEYS[k]?'+'+setF1(v)+'% '+k.toUpperCase():'+'+setF1(v)+(STAT_LBL[k]||' '+k))}return a.join(', ')}
const setFxTxt=(a,pw)=>SETFX_TXT[a[0]](a[1]*pw);
/* the five lines of one set, at power pw: [{pieces, txt}] */
function setLines(id,pw){
  const S=SETS[id-1];pw*=setScale(id); /* v5_490 budget x world rank */
  return [{n:SET_COUNTS[0],t:setStatTxt(S.s2,pw)},{n:SET_COUNTS[1],t:setStatTxt(S.s4,pw)},{n:SET_COUNTS[2],t:setFxTxt(S.f6,pw)},{n:SET_COUNTS[3],t:setFxTxt(S.f8,pw)},
    {n:SET_COUNTS[4],t:S.sig.n+' \u2014 '+S.sig.fx.map(a=>setFxTxt(a,pw)).join('; ')}]}
/* tooltip block (HTML built only from the constants above) for set id, with a tick on every bonus you have active */
function setTipHTML(id){
  if(!setOk(id))return '';
  const S=SETS[id-1],e=setNow().sets[id],n=e?e.n:0,pw=e?setPower(e.lv):1;
  let h='<div class="setbox"><b style="color:'+S.c+'">'+S.n+' Set</b> <span class="setn">'+n+' / '+SET_COUNTS[SET_COUNTS.length-1]+' worn</span>';
  h+='<div class="setp">'+(e?'Set power '+Math.round(pw*100)+'%: your lowest worn piece of this set is forge tier '+setTierOf(e.lv)+' ('+setTierName(e.lv)+'). Forge every slot to raise it.':'Full-tier values shown. Bonuses scale with the lowest forge tier among the set pieces you wear.')+'</div>';
  h+='<div class="setp">World '+id+' set, rank x'+(Math.round(SET_MUL(id)*100)/100).toFixed(2)+' (every higher world drops a stronger set).</div>';
  for(const L of setLines(id,pw)){const on=n>=L.n;h+='<div class="setl'+(on?' on':'')+'">'+(on?'\u2714':'\u25CB')+' <b>'+L.n+'</b> pieces: '+L.t+'</div>'}
  return h+'</div>'}
