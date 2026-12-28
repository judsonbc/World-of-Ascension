/* ---------- chat commands: type /help in chat. On the server only -admin accounts may use them; boss/bossclear/who/announce run on the server, the rest run here. ---------- */
const CMDHELP=[
 'World Boss:  /wb now [world]  \u00b7 /wb end  \u00b7 /wb status  \u00b7 /wb hp N (next boss)',
 'Spawn:  /boss [1-5] [level]  \u00b7 /bossclear  \u00b7 /bosses (list + distance)  \u00b7 /gotoboss',
 'Me:  /heal  \u00b7 /god (invincible on/off)  \u00b7 /speed 0.5-5  \u00b7 /home  \u00b7 /where',
 'Stats:  /lvl N  \u00b7 /exp N  \u00b7 /coins N  \u00b7 /ore N  \u00b7 /pots N  \u00b7 /exppot 5|10|25|all [count]  \u00b7 /gear [grade] [common|rare|epic|legendary] [count] \u00b7 /set list|status|clear|wear|1-10 ...',
 'Reset:  /coinsreset (coins to 0)  \u00b7 /orereset (ore to 0)  \u00b7 /walletreset (both)   also /coins reset  \u00b7 /ore reset',
 'Pets:  /pet [species] [class] [count] (species: chicken dragon fairy phoenix tiger wolf random \u00b7 class: F E D C B A S)  \u00b7 /egg [count]  \u00b7 /petreset (remove every pet and egg)',
 'Pet equipment:  /petgear (show)  \u00b7 /petgear [collar|armor|charm|all] 0-10|max [every]  \u00b7 /petgear reset [every]',
 'Pet gear drops:  /petgear give [collar|armor|charm|all] [rarity|random] [grade] [count]  \u00b7 /petgear bag  \u00b7 /petgear clear',
 'Gems:  /gem [attack|defense|accuracy|evasion|crit|all|random] [common|rare|epic|legendary] [count]  \u00b7 /gem list  \u00b7 /gemreset (remove every gem)',
 'Forge:  /forge (show levels)  \u00b7 /forge [slot|all] 0-'+FORGE_MAX+' (set forge level)  \u00b7 /forgereset [slot|all] (back to 0)  \u00b7 slots: wpn wpn2 robe ear neck ring brace glove belt legs boot',
 'View:  /minimap 500-'+3080*MAP_K+' | max | min (radar range, default 2000; max = full map radius)',
 'Party:  /invite name [rift|dungeon]  \u00b7 /accept  \u00b7 /decline  \u00b7 /leave  \u00b7 /p message or the Party chat tab  \u00b7 leader: /ptype rift|dungeon  \u00b7 /kick name  \u00b7 /leader name  \u00b7 /disband  (Rift party = 5 players, Dungeon party = 15)',
 'Friends:  /friend name (send a request)  \u00b7 /friend accept [name]  \u00b7 /friend decline [name]  \u00b7 /unfriend name  \u00b7 /friends (open the window)',
 'Clan:  /clan create name  \u00b7 /clan playername (invite)  \u00b7 /clan accept [name]  \u00b7 /clan decline [name]  \u00b7 leader: /clan role name officer|member|new  \u00b7 leader: /clan ps number (PS needed to join)  \u00b7 /clan leave  \u00b7 /clan (open the window)',
 'Private:  /w name message  \u00b7 /r message (reply)  \u00b7 or tap a name in the Here list',
 'Quest:  J or tap the quest line under your HP bar = quest log  \u00b7 /quest (log)  \u00b7 /questreset (start the quests over; worlds that need a quest are sealed again)  \u00b7 admin: /questskip [fill] \u00b7 /questdone [n|all]',
 'Daily:  /daily (quests, streak, calendar)  \u00b7 /daily claim (take everything ready)  \u00b7 /weekly  \u00b7 /calendar  \u00b7 admin: /dq status | done | reset | streak N | day N | login',
 'Chests:  /chest (how many found)  \u00b7 admin: /chest list | goto [rarity] | open [rarity] | openall | reset | fast [on|off]  (rarity: common rare epic legendary)',
 'Fun:  /fireworks  \u00b7 /roll [sides]  \u00b7 /flip',
 'Server:  /who  \u00b7 /announce message  \u00b7 /backup (copy all player data to your private GitHub repository)'];
const CMDNUM=(v,d)=>{const n=parseFloat(v);return isFinite(n)?n:d};
function refreshCurrencyUi(){if($('bag')&&!$('bag').hidden)renderBag();if($('forge')&&!$('forge').hidden)renderForge();if($('shop')&&!$('shop').hidden&&typeof renderShop==='function')renderShop()}
const isReset=v=>v!==undefined&&/^(reset|zero|clear|none)$/i.test(String(v));
function bossNear(n,lv){
  const alive=mons.filter(m=>m.boss&&!m.dead).length,w=W[curWorld],out=[];n=Math.min(n,BOSS_MAX-alive);
  if(curWorld===ARENA){say('There are no bosses in the arena.','#8d9aa2');return}
  if(n<=0){say('Already '+BOSS_MAX+' bosses alive. Use /bossclear.','#8d9aa2');return}
  for(let k=0;k<n;k++){
    const a=rnd()*Math.PI*2,d=350+rnd()*500,l=lv>0?clamp(lv,w.lo,w.hi):w.lo+Math.floor(rnd()*(w.hi-w.lo+1));
    let x=P.x+Math.cos(a)*d,y=P.y+Math.sin(a)*d;const dc=dist(x,y,C,C),lim=RIM-340;if(dc>lim){x=C+(x-C)*lim/dc;y=C+(y-C)*lim/dc}
    const m=monsterAt(x,y,BOSSES[Math.floor(rnd()*BOSSES.length)],l);m.life=BOSS_LIFE;mons.push(m);out.push(m);
  }
  announceBosses(out);
}
const RARNAME={common:0,rare:1,epic:2,legendary:3};
/* slot name (or alias) -> list of slot keys; 'all' = every slot; null = unknown */
function forgeSlots(w){
  if(w===undefined)return null;w=String(w).toLowerCase();
  if(w==='all')return GEAR.map(q=>q.k);
  const al={weapon:'wpn',blade:'wpn',primary:'wpn',secondary:'wpn2',offhand:'wpn2',earrings:'ear',earring:'ear',necklace:'neck',gloves:'glove',bracelet:'brace',boots:'boot',legguards:'legs',armor:'robe'};
  w=al[w]||w;return GEAR.some(q=>q.k===w)?[w]:null}
function forgeApply(keys,n){
  for(const k of keys)P.gear[k].lv=n; /* wpn / robe write through to P.wlv / P.alv */
  P.hp=Math.min(P.hp,maxHp());P.qi=Math.min(P.qi,maxQi());
  save();if(!$('forge').hidden)renderForge();if(!$('bag').hidden)renderBag()}
const CMDS={
  help(){for(const l of CMDHELP)say(l,'#ffc43d',14000)},
  heal(){P.hp=maxHp();P.qi=maxQi();say('Fully healed.','#8ff0c4')},
  god(){P.god=!P.god;say('Invincible: '+(P.god?'ON':'OFF'),'#ffc43d')},
  speed(a){const v=clamp(CMDNUM(a[0],1),.5,5);P.spdMul=v;say('Move speed x'+v,'#ffc43d')},
  home(){P.x=C;P.y=C+110;P.target=null;P.mv=null;P.task=null;say('Teleported to the hub.','#d2b4ff')},
  where(){say(W[curWorld].n+' \u00b7 x '+Math.round(P.x)+', y '+Math.round(P.y)+' \u00b7 '+Math.round(dist(P.x,P.y,C,C))+' from the hub \u00b7 Lv '+P.lvl,'#8d9aa2',9000)},
  lvl(a){const n=clamp(CMDNUM(a[0],P.lvl)|0,1,MAXLV);P.lvl=n;P.exp=0;P.hp=maxHp();P.qi=maxQi();buildBar();save();say('Level set to '+n+'.','#ffc43d')},
  exp(a){const n=Math.max(0,CMDNUM(a[0],0)|0);if(n)gainExp(n);say('+'+n.toLocaleString()+' EXP','#ffc43d')},
  coins(a){if(isReset(a[0])){CMDS.coinsreset();return}const n=CMDNUM(a[0],1000)|0;P.coins=clamp(P.coins+n,0,2e9);save();say('Coins: '+P.coins.toLocaleString(),'#ffc43d')},
  ore(a){if(isReset(a[0])){CMDS.orereset();return}const n=CMDNUM(a[0],100)|0;P.ore=clamp(P.ore+n,0,2e9);save();say('Ore: '+P.ore.toLocaleString(),'#7fe0ee')},
  /* v5_200 admin: set coins / ore back to zero (also /coins reset, /ore reset, /coins zero ...) */
  coinsreset(){P.coins=0;save();refreshCurrencyUi();say('Coins reset to 0.','#ffc43d')},
  orereset(){P.ore=0;save();refreshCurrencyUi();say('Ore reset to 0.','#7fe0ee')},
  walletreset(){P.coins=0;P.ore=0;save();refreshCurrencyUi();say('Coins and ore reset to 0.','#ffc43d')},
  resetcoins(){CMDS.coinsreset()},resetore(){CMDS.orereset()},resetwallet(){CMDS.walletreset()},
  /* v5_200 admin: /pet [species] [class] [count]  -> gives pets straight into the bag (no egg needed). Chicken has no class. Every argument is optional and may come in any order. */
  pet(a){
    let s=-1,c=0,n=1,rs=false;
    for(const w0 of a){const w=String(w0).toLowerCase();
      if(w==='random'||w==='any'||w==='r'){rs=true;continue}
      const si=PET_SP.findIndex(q=>q.n.toLowerCase()===w||(w.length>=3&&q.n.toLowerCase().startsWith(w)));if(si>=0){s=si;continue}
      const ci=PET_CLS.indexOf(w.toUpperCase());if(ci>=0&&w.length===1){c=ci;continue}
      if(/^x?\d+$/.test(w)){n=clamp(parseInt(w.replace('x',''),10)||1,1,999);continue}
      say('Usage: /pet [species] [class] [count]   species: '+PET_SP.map(q=>q.n.toLowerCase()).join(' ')+' random   class: '+PET_CLS.join(' ')+'   e.g. /pet dragon S 2','#ff4b38');return}
    const given=[];
    for(let i=0;i<n;i++){
      const sp=s>=0&&!rs?s:1+Math.floor(rnd()*(PET_SP.length-1)),cl=sp===0?0:c;
      const k=petKey(sp,cl);if(!(petsObj()[k]>0)&&!given.includes(k)&&bagCount()+given.length>=BAG_CAP){say('Bag full - '+i+' of '+n+' pets given. Make room first.','#8d9aa2');break}
      petAdd(sp,cl,1);if(!given.includes(k))given.push(k)}
    if(!given.length)return;
    save();if(!$('bag').hidden)renderBag();
    say('Added '+(n>1?n+' pets: ':'a pet: ')+given.map(k=>{const p=petParse(k);return petName(p.s,p.c)}).join(', ')+'.','#ffe14a',6000)},
  egg(a){const n=clamp(CMDNUM(a[0],1)|0,1,9999);P.eggs=clamp((P.eggs|0)+n,0,99999);save();if(!$('bag').hidden)renderBag();say('Pet Eggs: '+P.eggs.toLocaleString(),'#f4ecd8')},
  exppot(a){xpbGive(a)}, /* v5_781 admin: exppot 5|10|25|all [count] */
  petreset(){P.pets={};P.petLv={};P.petEv={};P.petBd={};P.petEq={};P.eggs=0;P.pet=null;P.pf=null;petComb=null;if(typeof bagSel==='string'&&(bagSel==='egg'||bagSel.indexOf('pet_')===0))bagSel=null;save();if(!$('bag').hidden)renderBag();say('All pets and eggs removed.','#ffc43d')},
  /* v5_614 admin: /petgear (show) | /petgear [collar|armor|charm|all] 0-5|max [every] | /petgear reset [every].  Free (no Ore / coins).  Summoned pet unless "every". */
  petgear(a){
    const usage=()=>say('Usage: /petgear [collar|armor|charm|all] 0-'+PET_EQ_MAX+'|max [every]   or  /petgear reset [every]','#ff4b38');
    let slot=-1,lv=null,every=false;
    const sub1=String(a[0]||'').toLowerCase(),redraw=()=>{P.hp=Math.min(P.hp,maxHp());save();if(!$('bag').hidden)renderBag();if(!$('pgw').hidden)petBagRender()};
    if(sub1==='bag'){petBagOpen();return}
    if(sub1==='clear'){const n=(P.petBag||[]).length;P.petBag=[];redraw();say('Removed '+n+' spare pet gear piece(s). Worn pieces stay.','#ffc43d');return}
    if(sub1==='give'){ /* v5_670: /petgear give [slot|all] [rarity|random] [grade] [count] */
      let s=-1,r=-1;const num=[];
      for(const w0 of a.slice(1)){const w=String(w0).toLowerCase(),i=PET_EQ.findIndex(e=>e.n.toLowerCase()===w);
        if(i>=0)s=i;else if(w in RARNAME)r=RARNAME[w];else if(/^\d+$/.test(w))num.push(parseInt(w,10));else if(w!=='all'&&w!=='random'){say('Usage: /petgear give [collar|armor|charm|all] [rarity|random] [grade 1-'+NW+'] [count]','#ff4b38');return}}
      const g=clamp(num.length?num[0]:Math.max(1,curWorld),1,NW),n=clamp(num.length>1?num[1]:1,1,20),b=P.petBag||(P.petBag=[]);let made=0;
      for(let c=0;c<n;c++)for(const i of s<0?[0,1,2]:[s])if(b.length<PET_BAG_CAP){b.push(rollPetGear(g,.5,r<0?rollRarity():r,i));made++}
      redraw();say('Added '+made+' grade '+g+' pet gear piece(s)'+(b.length>=PET_BAG_CAP?' (bag full).':'.'),'#ffc43d');return}
    for(const w0 of a){const w=String(w0).toLowerCase(),i=PET_EQ.findIndex(e=>e.n.toLowerCase()===w);
      if(i>=0)slot=i;else if(w==='all')slot=-1;else if(w==='every')every=true;
      else if(w==='max')lv=PET_EQ_MAX;else if(w==='reset')lv=0;
      else if(/^\d+$/.test(w))lv=clamp(parseInt(w,10),0,PET_EQ_MAX);
      else{usage();return}}
    const own=petsObj(),keys=every?Object.keys(own).filter(k=>own[k]>0):(P.pet&&own[P.pet]>0?[P.pet]:[]);
    if(!keys.length){say(every?'You have no pets. Use /pet first.':'Summon a pet first, or add "every".','#8d9aa2');return}
    const nm=k=>{const p=petParse(k);return petName(p.s,p.c)},line=k=>nm(k)+': '+PET_EQ.map((e,i)=>e.n+' '+petEqLv(k,i)+'/'+PET_EQ_MAX).join(', ');
    if(lv===null){if(a.some(w=>!/^every$/i.test(w))){usage();return}for(const k of keys)say(line(k),'#ffc43d',9000);return}
    if(!P.petEq)P.petEq={};
    for(const k of keys){PET_EQ.forEach((e,i)=>{const g=P.petGr&&P.petGr[k]&&P.petGr[k][i];if(g&&(slot<0||slot===i)){if(lv)g.up=lv;else delete g.up}});if(P.petEq[k])PET_EQ.forEach((e,i)=>{if(slot<0||slot===i)P.petEq[k][i]=0})}
    P.hp=Math.min(P.hp,maxHp());save();if(!$('bag').hidden)renderBag();
    say((slot<0?'All pet equipment':'Pet '+PET_EQ[slot].n)+' (worn pieces) set to '+lv+' on '+(every?keys.length+' pet type(s)':nm(keys[0]))+'.','#ffc43d')},
  peteq(a){CMDS.petgear(a)},
  pots(a){const n=CMDNUM(a[0],10)|0;for(const k of ['hp','ck','qi','tp','pf'])P.pots[k]=clamp(P.pots[k]+n,0,POT_MAX);save();say('Potions and scrolls '+(n>=0?'+':'')+n+' each.','#ffc43d')},
  minimap(a){const w=String(a[0]||'').toLowerCase();MINI_MAX=w==='max';if(!MINI_MAX)MINI_R=w==='min'?500:clamp(CMDNUM(a[0],2000),500,3080*MAP_K);say('Minimap range: '+(MINI_MAX?RIM+' units (maximum radius = whole map)':MINI_R+' units.'),'#ffc43d')},
  boss(a){bossNear(clamp(CMDNUM(a[0],1)|0,1,BOSS_MAX),CMDNUM(a[1],0)|0)},
  bossclear(){let n=0;for(const m of mons)if(m.boss&&!m.dead){m.dead=true;m.dieT=0;m.respawn=1e9;n++}say('Removed '+n+' boss(es).','#ffc43d')},
  bosses(){
    const L=mons.filter(m=>m.boss&&!m.dead).sort((p,q)=>dist(p.x,p.y,P.x,P.y)-dist(q.x,q.y,P.x,P.y));
    if(!L.length){say('No bosses alive. Try /boss','#8d9aa2');return}
    const dirs=['E','SE','S','SW','W','NW','N','NE'];
    for(const m of L)say(m.name+' Lv '+m.lvl+' \u00b7 '+Math.round(dist(m.x,m.y,P.x,P.y))+' away to the '+dirs[Math.round(((Math.atan2(m.y-P.y,m.x-P.x)+6.2832)%6.2832)/.7854)%8],'#ff9a6a',12000)},
  /* v5_712 admin: /gem [type|all|random] [rarity] [count], any order. Defaults: random type, common, 1 */
  gem(a){
    const T={attack:'atk',atk:'atk',defense:'def',def:'def',accuracy:'acc',acc:'acc',evasion:'eva',eva:'eva',crit:'cdb',cdb:'cdb',all:'all',random:''};
    let t='',r=0,n=1;
    if(String(a[0]||'').toLowerCase()==='list'){
      const L=Object.keys(P.gems||{}).sort();
      if(!L.length)say('No gems.','#8d9aa2');
      for(const c of L)say(gemName(c)+' \u00d7 '+gemList(c).length,'#ffc43d',9000);
      return}
    for(const x of a){
      const w=x.toLowerCase();
      if(Object.prototype.hasOwnProperty.call(T,w))t=T[w];else if(Object.prototype.hasOwnProperty.call(RARNAME,w))r=RARNAME[w];else if(/^\d+$/.test(w))n=clamp(+w,1,100);
      else{say('Usage: /gem [attack|defense|accuracy|evasion|crit|all|random] [common|rare|epic|legendary] [count]','#ff4b38');return}}
    const K=Object.keys(GEMS);
    if(t==='all')for(const k of K)for(let i=0;i<n;i++)gemAdd(k+r);
    else for(let i=0;i<n;i++)gemAdd((t||K[Math.floor(rnd()*K.length)])+r);
    save();if(!$('bag').hidden)renderBag();nestRender();
    say('Added '+n*(t==='all'?K.length:1)+' '+RAR[r].n+' gem(s)'+(t==='all'?' ('+n+' of each type)':'')+'.',RAR[r].c)},
  gemreset(){P.gems={};P.gemS={};P.gemW={};gemReset();save();if(!$('bag').hidden)renderBag();nestRender();say('All gems removed.','#ffc43d')},
  dq(a){dqAdmin(a)}, /* v5_568 admin: dq status|done|reset|streak N|day N|login */
  chest(a){treAdmin(a)},cache(a){treAdmin(a)},treasure(a){treAdmin(a)},tre(a){treAdmin(a)}, /* v5_568 admin: chest list|goto|open|openall|reset|fast */
  gotoboss(){
    const L=mons.filter(m=>m.boss&&!m.dead).sort((p,q)=>dist(p.x,p.y,P.x,P.y)-dist(q.x,q.y,P.x,P.y));
    if(!L.length){say('No bosses alive. Try /boss','#8d9aa2');return}
    const m=L[0];P.x=m.x-160;P.y=m.y;P.target=null;P.mv=null;P.task=null;say('Teleported next to '+m.name+'. Good luck!','#ff9a6a')},
  fireworks(){
    const cols=['#ff6a6a','#ffd36b','#8ff0c4','#6ab8ff','#d2b4ff','#ff9ad5'];
    for(let i=0;i<16;i++)setTimeout(()=>{const x=P.x+(rnd()-.5)*520,y=P.y+(rnd()-.5)*340,c=cols[i%cols.length];ring(x,y,70+rnd()*60,c);spark(x,y,c,28,280,.9,3);pop(x,y,'\u2726',c,26)},i*150);
    say('Celebrate!','#ffd36b')},
  roll(a){const n=clamp(CMDNUM(a[0],100)|0,2,1e6);say('You rolled '+(1+Math.floor(Math.random()*n))+' (1-'+n+')','#e8e0ca')},
  flip(){say(Math.random()<.5?'Heads!':'Tails!','#e8e0ca')},
  gear(a){
    const g=clamp(CMDNUM(a[0],Math.max(1,curWorld))|0,1,NW),rr=a[1]===undefined||a[1]==='random'?-1:(a[1] in RARNAME?RARNAME[a[1]]:clamp(CMDNUM(a[1],0)|0,0,RAR.length-1)),n=clamp(CMDNUM(a[2],1)|0,1,20);
    for(let i=0;i<n;i++){const q=GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(q,g,.5,rr<0?rollRarity():rr))}
    renderBag&&!$('bag').hidden&&renderBag()},
  /* v5_487 admin gear sets:  /set list  |  /set status  |  /set <1-15> [count|all|slot] [epic|legendary] [grade]  gives set pieces to the bag  |  /set wear <1-15> [forge level]  wears a full set at once (old pieces go to the bag)  |  /set clear  takes every worn set piece off */
  set(a){
    const w0=String(a[0]||'').toLowerCase(),slotOf=k=>GEAR.find(q=>q.k===k);
    if(w0==='list'){for(let i=0;i<SETS.length;i++)say((i+1)+'. '+SETS[i].n+' (worlds '+[...Array(15).keys()].filter(w=>setForWorld(w+1)===i+1).map(w=>w+1).join(', ')+')',SETS[i].c);return}
    if(w0==='status'){const w=setNow().sets,ids=Object.keys(w);if(!ids.length){say('No set pieces worn.','#8d9aa2');return}
      for(const id of ids){const e=w[id];say(SETS[id-1].n+': '+e.n+'/'+SET_COUNTS[SET_COUNTS.length-1]+' pieces, lowest forge +'+e.lv+' (tier '+setTierOf(e.lv)+', power '+Math.round(setPower(e.lv)*100)+'%), active: '+SET_COUNTS.filter(c=>e.n>=c).join('/')+' pc',SETS[id-1].c)}
      const t=setNow();say('Totals: '+Object.keys(t.pct).filter(k=>t.pct[k]>0).map(k=>'+'+(t.pct[k]*100).toFixed(1)+'% '+k.toUpperCase()).concat(Object.keys(t.fx).map(k=>k+' '+(t.fx[k]*100).toFixed(1)+'%')).join(', '),'#ffc43d');return}
    if(w0==='clear'){let n=0;for(const q of GEAR)if(P.gear[q.k].g>0&&P.gear[q.k].set>0){unequipGear(q.k);n++}say('Took off '+n+' set piece'+(n===1?'':'s')+'.','#ffc43d');return}
    if(w0==='wear'){
      const id=clamp(CMDNUM(a[1],setForWorld(Math.max(1,curWorld)))|0,1,SETS.length),lv=a[2]===undefined?null:clamp(CMDNUM(a[2],0)|0,0,FORGE_MAX),g=clamp(Math.max(1,curWorld),1,NW);
      for(const q of GEAR){const o=P.gear[q.k];if(o.g>0)unequipGear(q.k);const it=rollGear(q,g,.5,rollSetRarity(),id);o.g=it.g;o.r=it.r;o.st=it.st;o.set=id;if(lv!==null)o.lv=lv}
      P.hp=Math.min(P.hp,maxHp());save();renderBag&&!$('bag').hidden&&renderBag();if(!$('forge').hidden)renderForge();
      say('Wearing the full '+SETS[id-1].n+' set'+(lv!==null?' at forge +'+lv:'')+'.',SETS[id-1].c);return}
    const id=clamp(CMDNUM(a[0],setForWorld(Math.max(1,curWorld)))|0,1,SETS.length);
    if(!(a[0]!==undefined&&!isNaN(parseFloat(a[0])))&&a[0]!==undefined){say('Usage: /set list | status | clear | wear <1-15> [forge lv] | <1-15> [count|all|slot] [epic|legendary] [grade]','#ff4b38');return}
    let slots=null,n=1;
    if(a[1]==='all')slots=GEAR.slice();else if(a[1]&&slotOf(a[1]))slots=[slotOf(a[1])];else n=clamp(CMDNUM(a[1],1)|0,1,20);
    const rar=a.includes('epic')?2:a.includes('legendary')?3:-1,gr=a.find((x,i)=>i>=2&&/^\d+$/.test(x)),g=clamp(gr?+gr:Math.max(1,curWorld),1,NW);
    const cnt=slots?slots.length:n;
    for(let i=0;i<cnt;i++){const q=slots?slots[i]:GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(q,g,.5,rar<0?rollSetRarity():rar,id))}
    renderBag&&!$('bag').hidden&&renderBag()},
  /* v5_143 admin: set / reset forge level. The level belongs to the SLOT (wpn / robe use the Blade / Robe level), so it works with or without an item worn. */
  forge(a){
    const sl=forgeSlots(a[0]);
    if(a.length===0){say('Forge levels: '+GEAR.map(q=>q.k+' +'+P.gear[q.k].lv).join(' \u00b7 '),'#ffc43d');return}
    let keys=sl,val=a.length>1?a[1]:a[0];
    if(a.length===1&&!isNaN(parseFloat(a[0]))){keys=GEAR.map(q=>q.k);val=a[0]} /* "/forge 50" = every slot */
    if(!keys||keys.length===0||isNaN(parseFloat(val))){say('Usage: /forge [slot|all] 0-'+FORGE_MAX+'   slots: '+GEAR.map(q=>q.k).join(' '),'#ff4b38');return}
    const n=clamp(parseFloat(val)|0,0,FORGE_MAX);
    forgeApply(keys,n);say('Forge level set to +'+n+' on '+(keys.length===GEAR.length?'all slots':keys.join(', '))+'.','#ffc43d')},
  forgereset(a){
    const keys=a.length?forgeSlots(a[0]):GEAR.map(q=>q.k);
    if(!keys||keys.length===0){say('Usage: /forgereset [slot|all]   slots: '+GEAR.map(q=>q.k).join(' '),'#ff4b38');return}
    forgeApply(keys,0);say('Forge level reset to +0 on '+(keys.length===GEAR.length?'all slots':keys.join(', '))+'.','#ffc43d')},
  quest(){qOpenDlg(null)},
  /* v5_386 admin testing: /questskip = finish the quest step in progress (starts this world's quest if none; ignores level / distance / cost; the last step pays the reward), /questskip fill = only fill its progress,
     /questdone [n|all] = mark quests 1..n finished (default: this world's) so the next worlds open */
  questskip(a){qDevSkip(a[0]==='fill')},
  questdone(a){qDevDone(a[0])},
  questreset(){P.q={d:{},a:null,t:0};save();qHud();say('Quests reset (the worlds that need a quest are sealed again, starting at World 2).','#ffc43d')},
  who(){say('/who needs the multiplayer server.','#8d9aa2')},
  announce(){say('/announce needs the multiplayer server.','#8d9aa2')},
  backup(){say('/backup needs the multiplayer server.','#8d9aa2')}
};
function runCmd(line){
  if(!started)return;
  const f=line.trim().split(/\s+/),c=f[0].replace(/^\//,'').toLowerCase();
  if(CMDS[c]&&Object.prototype.hasOwnProperty.call(CMDS,c)){try{CMDS[c](f.slice(1))}catch(e){say('Command failed: '+e.message,'#ff4b38')}}
  else say('Unknown command "/'+c+'". Type /help','#8d9aa2');
}
let PM_LAST=''; /* name of the last player who whispered to you (for /r) */
/* ---------- CHAT WINDOW ----------
   Tabs: All (world chat + system + whispers), World (player chat), System (kills, drops, announcements), and one tab per whisper partner.
   Enter / Chat button opens it; Enter sends. History is kept while the page is open. State object CP is declared next to say(). */
const CPREF=(()=>{const d={sys:true,pm:true,ts:true,feed:true};try{return Object.assign(d,JSON.parse(localStorage.getItem('wl_chatpref')||'{}'))}catch(e){return d}})();
function cpSavePref(){try{localStorage.setItem('wl_chatpref',JSON.stringify(CPREF))}catch(e){}$('hud').classList.toggle('nofeed',!CPREF.feed)}
function cpOpen(){const e=$('cp');return !!e&&!e.hidden}
function cpFmt(u){const d=new Date(u*1000),n=new Date(),t=String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0');return d.toDateString()===n.toDateString()?t:(d.getMonth()+1)+'/'+d.getDate()+' '+t}
function cpTime(){const d=new Date();return String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')}
const pcKey=n=>String(n).toLowerCase();
function cpMatch(m){
  const c=CP.cur;
  if(c==='all')return m.k==='chat'||m.k==='pty'||m.k==='cln'||(m.k==='sys'&&CPREF.sys)||(m.k==='pm'&&CPREF.pm);
  if(c==='party')return m.k==='pty';
  if(c==='clan')return m.k==='cln'; /* v5_562 */
  if(c==='world')return m.k==='chat';
  if(c==='sys')return m.k==='sys';
  return m.k==='pm'&&'pm:'+m.th===c;
}
function cpPush(m){
  if(!m.ts)m.ts=cpTime();CP.log.push(m);
  if(CP.log.length>300){const i=CP.log.findIndex(x=>x.k!=='pm');CP.log.splice(i<0?0:i,1)} /* trim old world/system lines first: private messages are kept until the player deletes them */
  if(m.k==='pm')pmSaveSoon();
  const open=cpOpen(),c=CP.cur;
  if(m.k==='chat'){if(!m.me&&!(open&&(c==='all'||c==='world')))CP.un.world=Math.min(99,CP.un.world+1)}
  else if(m.k==='sys'){if(!(open&&(c==='sys'||(c==='all'&&CPREF.sys))))CP.un.sys=Math.min(99,CP.un.sys+1)}
  else if(m.k==='pty'){if(!m.me&&!(open&&(c==='party'||c==='all')))CP.un.party=Math.min(99,CP.un.party+1)}
  else if(m.k==='cln'){if(!m.me&&!m.old&&!(open&&(c==='clan'||c==='all')))CP.un.clan=Math.min(99,CP.un.clan+1)}
  else if(m.k==='pm'&&!m.me){const t=CP.th.get(m.th);if(t&&!(open&&c==='pm:'+m.th))t.un=Math.min(99,t.un+1)}
  cpSched();
}
function cpSched(){if(CP.raf)return;CP.raf=requestAnimationFrame(()=>{CP.raf=0;cpRender()})}
function cpClearUn(){
  const c=CP.cur;
  if(c==='all'){CP.un.world=0;CP.un.party=0;CP.un.clan=0;if(CPREF.sys)CP.un.sys=0}
  else if(c==='party')CP.un.party=0;
  else if(c==='clan')CP.un.clan=0;
  else if(c==='world')CP.un.world=0;
  else if(c==='sys')CP.un.sys=0;
  else{const t=CP.th.get(c.slice(3));if(t)t.un=0}
}
function cpBadges(){
  let pm=0;CP.th.forEach(t=>pm+=t.un);
  const tot=CP.un.world+CP.un.party+CP.un.clan+pm,txt=tot>99?'99+':String(tot);
  for(const id of ['cpDoorN','chN']){const b=$(id);if(b){b.textContent=txt;b.style.display=tot?'':'none'}}
  const pn=$('pcN');if(pn){pn.textContent=pm>99?'99+':String(pm);pn.style.display=pm?'':'none'}
}
function cpAvatar(sk){
  const s=skinOf(sk|0),a=document.createElement('span');a.className='av';
  a.style.background='linear-gradient(#25324a,'+s.sash+')';
  const b=document.createElement('i');b.className='bd2';b.style.background=s.robe;b.style.borderTopColor=s.trim;
  const h=document.createElement('i');h.className='hd2';h.style.background='linear-gradient('+s.hair+' 0 40%,'+s.skin+' 40%)';
  a.appendChild(b);a.appendChild(h);return a;
}
function cpEl(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e}
function cpRow(m){
  if(m.k==='sys'){
    const d=cpEl('div','cs',m.m);if(m.col)d.style.color=m.col;
    if(CPREF.ts)d.appendChild(cpEl('span','tm',' ('+m.ts+')'));
    return d;
  }
  const pm=m.k==='pm',d=cpEl('div','cm'+(m.me?' me':'')+(pm?' pm':''));
  d.appendChild(cpAvatar(m.sk));
  const body=cpEl('div','cb'),h=cpEl('div','ch');
  if(pm){const t=CP.th.get(m.th);const w=cpEl('span','wh','[Whisper'+(m.me&&CP.cur==='all'&&t?' \u2192 '+t.name:'')+(m.off?' \u00b7 offline':'')+']');if(m.off)w.title=m.me?'They were offline. They will get this when they log in.':'Sent while you were offline.';h.appendChild(w)}
  else if(m.k==='pty'){const w=cpEl('span','wh','[Party]');w.style.color='#8ff0b0';h.appendChild(w);if(m.lv)h.appendChild(cpEl('span','tg','[Lv '+m.lv+']'))}
  else if(m.k==='cln'){const w=cpEl('span','wh','[Clan'+(m.rk===3?' \u00b7 Leader':m.rk===2?' \u00b7 Officer':'')+']');w.style.color='#ffb86b';h.appendChild(w);if(m.lv)h.appendChild(cpEl('span','tg','[Lv '+m.lv+']'))} /* v5_562 */
  else if(m.lv)h.appendChild(cpEl('span','tg','[Lv '+m.lv+']'));
  if(m.wt)h.appendChild(cpEl('span','wt','['+m.wt+']'));
  h.appendChild(cpEl('span','nm',m.me?'You':m.n));
  if(CPREF.ts)h.appendChild(cpEl('span','tm','('+m.ts+')'));
  body.appendChild(h);
  const bb=cpEl('div','bb',m.m),lm=String(m.m).match(CP_LOC_RE);
  if(lm){bb.classList.add('loc');bb.title='Click to walk to this location';bb.addEventListener('click',()=>cpGoLoc(lm[1],+lm[2],+lm[3]))}
  body.appendChild(bb);d.appendChild(body);return d;
}
function cpTabsRender(){
  const box=$('cpTabs'),sc=box.scrollTop,defs=[{id:'all',ic:'\u{1F310}',lb:'All',un:0},{id:'world',ic:'\u{1F3EF}',lb:'World',un:CP.un.world},{id:'sys',ic:'\u{1F4E2}',lb:'System',un:CP.un.sys}];
  if(CL.c)defs.splice(2,0,{id:'clan',ic:'\u{1F3F0}',lb:'Clan',un:CP.un.clan}); /* v5_562 */
  if(PARTY.m.length>1)defs.splice(2,0,{id:'party',ic:'\u{1F6E1}',lb:'Party',un:CP.un.party});
  CP.th.forEach((t,k)=>defs.push({id:'pm:'+k,ic:'\u{1F91D}',lb:t.name,un:t.un,pm:k}));
  box.innerHTML='';
  for(const d of defs){
    const b=cpEl('div','ct'+(d.id===CP.cur?' on':''));b.title=d.lb;
    b.appendChild(cpEl('span','ic2',d.ic));b.appendChild(cpEl('span','lb2',d.lb));
    if(d.un&&d.id!==CP.cur)b.appendChild(cpEl('span','bdg',d.un>99?'99+':String(d.un)));
    if(d.pm){const x=cpEl('span','cx','\u00d7');x.title='Close this chat';x.addEventListener('click',e=>{e.stopPropagation();cpCloseThread(d.pm)});b.appendChild(x)}
    b.addEventListener('click',()=>cpSwitch(d.id));
    box.appendChild(b);
  }
  box.scrollTop=sc;
}
function cpLogRender(){
  const log=$('cpLog'),stick=CP.stick||log.scrollHeight-log.scrollTop-log.clientHeight<48,list=CP.log.filter(cpMatch).slice(-150),fr=document.createDocumentFragment();
  if(!list.length){
    const c=CP.cur;
    fr.appendChild(cpEl('div','hint',c.startsWith('pm:')?'Say something to '+CP.th.get(c.slice(3)).name+'. Only they can see it. If they are offline they get it when they log in.':c==='sys'?'Kills, drops and announcements show up here.':c==='clan'?'Only your clan can see messages here. Press Enter and type. (/c message works from any tab. The last 40 lines are kept for members who log in later.)':c==='party'?'Only your party can see messages here. Press Enter and type. (/p message works from any tab.)':(NET.on&&NET.joined)?'No messages yet. Press Enter and say hello.':'Chat needs the multiplayer server.'));
  }
  for(const m of list)fr.appendChild(cpRow(m));
  log.innerHTML='';log.appendChild(fr);
  if(stick)log.scrollTop=log.scrollHeight;CP.stick=false;
}
function cpRender(){
  cpBadges();
  if(!cpOpen())return;
  cpTabsRender();cpLogRender();
  const inp=$('cpIn'),ro=CP.cur==='sys';
  inp.disabled=ro;inp.placeholder=ro?'System messages are read-only.':CP.cur==='party'?'Party chat':CP.cur==='clan'?'Clan chat':CP.cur.startsWith('pm:')?'Whisper to '+CP.th.get(CP.cur.slice(3)).name:'Enter text.';
}
function cpSwitch(id){
  if(id.startsWith('pm:')&&!CP.th.has(id.slice(3)))id='all';
  if(id==='party'&&PARTY.m.length<2)id='all';
  if(id==='clan'&&!CL.c)id='all';
  CP.cur=id;CP.stick=true;cpClearUn();cpPopHide();cpRender();
  if(!$('cpIn').disabled&&!PHONE)$('cpIn').focus();
}
function cpShow(ch,focus){
  $('cp').hidden=false;$('hud').classList.add('cpOpen');
  if(ch)CP.cur=ch;
  if(CP.cur.startsWith('pm:')&&!CP.th.has(CP.cur.slice(3)))CP.cur='all';
  if(CP.cur==='party'&&PARTY.m.length<2)CP.cur='all';
  if(CP.cur==='clan'&&!CL.c)CP.cur='all';
  CP.stick=true;cpClearUn();cpPopHide();cpRender();
  if(focus!==false&&!$('cpIn').disabled){for(const k in keys)keys[k]=false;setTimeout(()=>$('cpIn').focus(),0)}
}
function cpHide(){if(!cpOpen())return;$('cp').hidden=true;$('hud').classList.remove('cpOpen');$('cpIn').blur();cpPopHide()}
function openChat(){
  if(!started)return;
  if(cpOpen()){if(document.activeElement!==$('cpIn')&&!$('cpIn').disabled){for(const k in keys)keys[k]=false;$('cpIn').focus()}return}
  cpShow(null,true);
}
function toggleChat(){if(!started)return;if(cpOpen())cpHide();else cpShow(null,!PHONE)}
/* ----- private chat is kept per account in this browser until the player deletes it (tab X = delete conversation, menu "Clear this tab" = clear its messages) ----- */
let PM_LOADED=false,PM_T=0;
const pmKey=()=>'al_pm_'+String(AUTH.email||'').toLowerCase();
function pmSaveNow(){
  clearTimeout(PM_T);PM_T=0;
  if(!PM_LOADED||!AUTH.email)return;   /* never overwrite the stored chat before it has been loaded */
  try{
    const th=[],msgs=[],per={};
    CP.th.forEach((t,k)=>th.push({k:k,n:t.name,u:t.un||0}));
    for(let i=CP.log.length-1;i>=0;i--){const m=CP.log[i];if(m.k!=='pm')continue;
      per[m.th]=(per[m.th]||0)+1;if(per[m.th]>200)continue;   /* newest 200 messages per conversation */
      msgs.push({th:m.th,n:m.n,m:m.m,me:m.me?1:0,sk:m.sk||0,lv:m.lv||0,off:m.off?1:0,ts:m.ts||''})}
    msgs.reverse();
    localStorage.setItem(pmKey(),JSON.stringify({v:1,th:th,msgs:msgs}));
  }catch(e){}
}
function pmSaveSoon(){if(!PM_LOADED)return;clearTimeout(PM_T);PM_T=setTimeout(pmSaveNow,400)}
function pmLoad(){
  PM_LOADED=false;
  CP.th.clear();CP.log=CP.log.filter(m=>m.k!=='pm');
  try{
    const d=JSON.parse(localStorage.getItem(pmKey())||'null');
    if(d&&Array.isArray(d.th)){
      for(const t of d.th)if(t&&t.k&&t.n)CP.th.set(String(t.k),{name:String(t.n),un:Math.min(99,t.u|0)});
      const old=[];
      for(const x of (d.msgs||[]))if(x&&CP.th.has(String(x.th)))old.push({k:'pm',th:String(x.th),n:String(x.n),m:String(x.m),me:!!x.me,sk:x.sk|0,lv:x.lv|0,off:!!x.off,ts:String(x.ts||'')});
      CP.log=old.concat(CP.log);
    }
  }catch(e){}
  PM_LOADED=true;cpSched();
}
/* v5_708 the server's whisper history: add what this browser does not have (re-deploy, new address, other device). Local-only older lines stay first. */
function pmMerge(list){
  const local=CP.log.filter(m=>m.k==='pm'),used=new Set(),out=[];let added=0;
  for(let i=(list||[]).length-1;i>=0;i--){
    const x=list[i],k=pcKey(x.n),me=!!x.me,text=String(x.m);
    let j=local.length-1;while(j>=0&&(used.has(j)||local[j].th!==k||local[j].me!==me||local[j].m!==text))j--;
    if(j>=0){used.add(j);out.push(local[j]);continue}
    if(!CP.th.has(k))CP.th.set(k,{name:String(x.n),un:0});
    out.push({k:'pm',th:k,n:me?'You':String(x.n),m:text,me:me,sk:0,lv:0,off:false,ts:cpFmt(+x.t||0)});added++;
  }
  if(!added)return;
  out.reverse();
  CP.log=local.filter((m,j)=>!used.has(j)).concat(out,CP.log.filter(m=>m.k!=='pm'));
  pmSaveSoon();cpSched();
}
window.addEventListener('pagehide',pmSaveNow);
window.addEventListener('beforeunload',pmSaveNow);
/* ----- whisper threads (messages live in CP.log; a thread is just a tab + unread count) ----- */
function pcThread(name,mk){const k=pcKey(name);let t=CP.th.get(k);if(!t&&mk){t={name:String(name),un:0};CP.th.set(k,t);pmSaveSoon()}return t}
function cpCloseThread(k){
  const t=CP.th.get(k);if(t)netSend({t:'pmdel',name:t.name});
  CP.th.delete(k);CP.log=CP.log.filter(m=>!(m.k==='pm'&&m.th===k));
  if(CP.cur==='pm:'+k)CP.cur='all';CP.stick=true;cpRender();pmSaveSoon();
}
function pcAdd(name,text,me,id,x){
  let t=pcThread(name,false);
  /* a tab opened with a typed name that is still empty takes the real name the server resolved (e.g. "Win" -> "Wind Walker") */
  if(me&&!t&&CP.cur.startsWith('pm:')){
    const ck=CP.cur.slice(3),ct=CP.th.get(ck);
    if(ct&&!CP.log.some(x=>x.k==='pm'&&x.th===ck)&&pcKey(ct.name)!==pcKey(name)){CP.th.delete(ck);ct.name=String(name);CP.th.set(pcKey(name),ct);CP.cur='pm:'+pcKey(name);t=ct}
  }
  if(!t)t=pcThread(name,true);
  const k=pcKey(t.name),q=me?null:NET.peers.get(id),info=me?{sk:SKIN,lv:P.lvl}:q?{sk:q.sk,lv:q.lvl}:CP.who.get(k);
  if(info&&!me)CP.who.set(k,info);
  cpPush({k:'pm',th:k,n:me?'You':String(name),m:String(text),me:!!me,sk:info?info.sk:0,lv:info?info.lv:0,off:!!(x&&x.off),ts:(x&&x.ts)?cpFmt(x.ts):''});
}
function openPrivate(name,focus){
  if(!started)return;
  if(!(NET.on&&NET.joined)){say('Private chat needs the multiplayer server.','#8d9aa2');return}
  const t=pcThread(name,true);t.un=0;cpShow('pm:'+pcKey(t.name),focus!==false);
}
function whisperTo(name){openPrivate(name,true)}
function togglePchat(){
  if(!started)return;
  if(cpOpen()){cpHide();return}
  const u=[...CP.th.entries()].find(e=>e[1].un);
  cpShow(u?'pm:'+u[0]:null,!PHONE);
}
/* ----- sending ----- */
/* v5_429 sent-message history: Arrow Up recalls the last message sent (and the ones before it), Arrow Down walks forward again to what you were typing */
const CPH={l:[],i:-1,draft:''};
function cpHistAdd(t){if(CPH.l[CPH.l.length-1]!==t){CPH.l.push(t);if(CPH.l.length>50)CPH.l.shift()}CPH.i=-1;CPH.draft=''}
function cpHistKey(e,inp){
  if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return false;
  if(e.shiftKey||e.ctrlKey||e.altKey||e.metaKey)return false;
  if(e.key==='ArrowUp'){
    if(!CPH.l.length)return false;
    if(CPH.i<0){CPH.draft=inp.value;CPH.i=CPH.l.length-1}else if(CPH.i>0)CPH.i--;
  }else{
    if(CPH.i<0)return false;
    if(CPH.i<CPH.l.length-1)CPH.i++;else CPH.i=-1;
  }
  e.preventDefault();
  inp.value=CPH.i<0?CPH.draft:CPH.l[CPH.i];
  const n=inp.value.length;try{inp.setSelectionRange(n,n)}catch(_){}
  return true;
}
function cpSend(){
  const inp=$('cpIn');let t=inp.value.trim();if(!t||CP.cur==='sys')return;
  cpHistAdd(t);
  const online=NET.on&&NET.joined,c=CP.cur,done=()=>{inp.value='';CP.stick=true;if(PHONE)inp.blur()};
  if(c==='party'&&t[0]!=='/'){
    if(!online||PARTY.m.length<2){say('You are not in a party.','#8d9aa2');return}
    netSend({t:'party',m:'chat',tx:t});done();return;
  }
  if(c==='clan'&&t[0]!=='/'){ /* v5_562 */
    if(!online||!CL.c){say('You are not in a clan.','#8d9aa2');return}
    netSend({t:'clan',m:'chat',tx:t});done();return;
  }
  if(c.startsWith('pm:')&&t[0]!=='/'){
    const th=CP.th.get(c.slice(3));
    if(!online){say('Private messages need the multiplayer server.','#8d9aa2');return}
    netSend({t:'chat',m:'/w "'+th.name+'" '+t});done();return;
  }
  const rm=t.match(/^\/r\s+(.+)/i);
  if(rm){if(!PM_LAST){say('Nobody has whispered to you yet.','#8d9aa2');inp.value='';return}t='/w "'+PM_LAST+'" '+rm[1]}
  const wm=t.match(/^\/(?:w|pm|msg|tell|whisper)\s+(?:"([^"]+)"|(\S+))\s*$/i);
  if(wm){inp.value='';openPrivate(wm[1]||wm[2],true);return}
  if(/^\/r\s*$/i.test(t)){inp.value='';if(PM_LAST)openPrivate(PM_LAST,true);else say('Nobody has whispered to you yet.','#8d9aa2');return}
  if(/^\/(w|pm|msg|tell|whisper)(\s|$)/i.test(t)&&!online){say('Private messages need the multiplayer server.','#8d9aa2');inp.value='';return}
  const fc=t.match(/^\/(friend|friends|unfriend|addfriend)(?:\s+(.*))?$/i);
  if(fc){inp.value='';frCmd(fc[1].toLowerCase()==='addfriend'?'friend':fc[1].toLowerCase(),fc[2]);return}
  const ccm=t.match(/^\/(?:c|cc|clanchat)\s+(.+)$/i); /* v5_562 /c message = clan chat */
  if(ccm){inp.value='';if(!(NET.on&&NET.joined&&CL.c)){say('You are not in a clan.','#8d9aa2');return}netSend({t:'clan',m:'chat',tx:ccm[1]});return}
  const cc=t.match(/^\/clan(?:\s+(.*))?$/i); /* v5_493 */
  if(cc){inp.value='';clCmd(cc[1]);return}
  const tc=t.match(/^\/(trade|market|mk)(?:\s+(.*))?$/i); /* v5_364 */
  if(tc){inp.value='';if(tc[1].toLowerCase()==='trade')tradeRequest((tc[2]||'').trim().replace(/^"(.*)"$/,'$1'));else mkOpen();return}
  const pc=t.match(/^\/(invite|accept|decline|leave|kick|leader|promote|disband|ptype|party|p)(?:\s+(.*))?$/i);
  if(pc){inp.value='';partyCmd(pc[1].toLowerCase(),(pc[2]||'').trim().replace(/^"(.*)"$/,'$1'));return}
  const wpc=t.match(/^\/(?:wp|waypoints?|travel)(?:\s+(\d+|add|del|delete)(?:\s+(\w+))?)?\s*$/i); /* v5_469, v5_470 add / del */
  if(wpc){inp.value='';wpCmd(wpc[1],wpc[2]);return}
  if(/^\/rift\s*$/i.test(t)){inp.value='';rfCmd();return} /* v5_573 */
  if(/^\/dungeons?\s*$/i.test(t)){inp.value='';rfCmd(1);return} /* v5_586 Dungeon Raids */
  if(/^\/(?:wb|worldboss)\s*$/i.test(t)){inp.value='';wbCmd();return} /* v5_571 (with arguments it is the admin command, handled by the server) */
  {const lm=t.match(/^\/(?:top|ranks?|leaderboards?|lb)(?:\s+(\w+))?\s*$/i);if(lm){inp.value='';lbCmd(lm[1]);return}} /* v5_570 */
  {const dm=t.match(/^\/(?:daily|dailies|weekly|calendar|login|streak)(?:\s+(\w+))?\s*$/i);if(dm){inp.value='';dqCmd(/^\/weekly/i.test(t)&&!dm[1]?'weekly':/^\/(?:calendar|login|streak)/i.test(t)&&!dm[1]?'calendar':dm[1]);return}} /* v5_568 */
  {const du=t.match(/^\/dummy(?:\s+(boss|off|remove|reset))?\s*$/i);if(du){inp.value='';dummyCmd(du[1]);return}} /* v5_647 */
  if(/^\/(?:treasures?|chests?|caches?)\s*$/i.test(t)){inp.value='';treCmd();return} /* v5_567 */
  if(/^\/(?:ach|achievements?|titles?)\s*$/i.test(t)){inp.value='';achOpen();return} /* v5_471 */
  const emc=t.match(/^\/(?:emote\s+|e\s+)?([a-z]+)\s*$/i);
  if(emc&&emoteCmd(emc[1].toLowerCase())){inp.value='';return}
  if(t[0]==='/'){if(online)netSend({t:'chat',m:t});else runCmd(t)}
  else if(NET.on)netSend({t:'chat',m:t});else say('Chat needs the multiplayer server.','#8d9aa2');
  done();
}
/* ----- pop-ups: settings, new whisper, help, quick phrases ----- */
function cpPopHide(){const p=$('cpPop');if(p){p.hidden=true;p.innerHTML=''}CP.pop=''}
function cpPopOpen(kind,top){
  const p=$('cpPop');if(!p.hidden&&CP.pop===kind){cpPopHide();return null}
  p.innerHTML='';p.hidden=false;CP.pop=kind;p.classList.toggle('top',!!top);return p;
}
function cpItem(p,a,b,fn){const it=cpEl('button','it');it.type='button';it.appendChild(cpEl('span','',a));if(b!==undefined)it.appendChild(cpEl('span','',b));it.addEventListener('click',fn);p.appendChild(it);return it}
function cpSettings(){
  const p=cpPopOpen('set',true);if(!p)return;
  p.appendChild(cpEl('h5','','Chat settings'));
  for(const [k,lb] of [['sys','Show system messages in All'],['pm','Show whispers in All'],['ts','Show times'],['feed','Floating messages over the game']]){
    const l=cpEl('label'),c=document.createElement('input');c.type='checkbox';c.checked=!!CPREF[k];
    c.addEventListener('change',()=>{CPREF[k]=c.checked;cpSavePref();CP.stick=true;cpRender()});
    l.appendChild(c);l.appendChild(cpEl('span','',lb));p.appendChild(l);
  }
  cpItem(p,'Clear this tab',undefined,()=>{const th=CP.cur.startsWith('pm:')&&CP.th.get(CP.cur.slice(3));if(th)netSend({t:'pmdel',name:th.name});else if(CP.cur==='all'&&CPREF.pm)netSend({t:'pmdel',on:1});CP.log=CP.log.filter(m=>!cpMatch(m));CP.stick=true;cpPopHide();cpRender();pmSaveSoon()});
}
function cpNewChat(){
  const p=cpPopOpen('new',true);if(!p)return;
  p.appendChild(cpEl('h5','','New private chat'));
  if(!(NET.on&&NET.joined)){p.appendChild(cpEl('p','','Private chat needs the multiplayer server.'));return}
  const list=[...NET.peers.values()].sort((a,b)=>b.lvl-a.lvl).slice(0,8);
  if(list.length){for(const q of list)cpItem(p,q.name,'Lv '+q.lvl,()=>openPrivate(q.name,true))}
  else p.appendChild(cpEl('p','','Nobody else is in this world. Type a name to whisper anyone, even if they are offline.'));
  p.appendChild(cpEl('p','','Offline players get your message when they next log in.'));
  const r=cpEl('div','rw'),i=document.createElement('input');i.type='text';i.placeholder='Player name';i.maxLength=16;
  const go=cpEl('button','it','Start');go.type='button';go.style.width='auto';
  const run=()=>{const v=i.value.trim();if(v)openPrivate(v,true)};
  go.addEventListener('click',run);
  i.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')run();else if(e.key==='Escape')cpPopHide()});i.addEventListener('keyup',e=>e.stopPropagation());
  r.appendChild(i);r.appendChild(go);p.appendChild(r);
}
function cpHelp(){
  const p=cpPopOpen('help',true);if(!p)return;
  p.appendChild(cpEl('h5','','Chat help'));
  for(const t of ['Enter opens chat, Enter sends, Esc closes.','All = everything. World = player chat. System = kills, drops, announcements.','Whisper: /w name message, or tap a name in the Here list or the + button. Works even if they are offline (they get it when they log in). Reply with /r message.','Tap the door button to jump to unread messages, the pin to share where you are.'])p.appendChild(cpEl('p','',t));
  cpItem(p,'Show all commands',undefined,()=>{cpPopHide();$('cpIn').value='/help';cpSend()});
}
function cpQuick(){
  const p=cpPopOpen('list',false);if(!p)return;
  p.appendChild(cpEl('h5','','Quick phrases'));
  for(const t of ['Anyone want to party?','Boss spotted!','Help, I need backup!','Thanks!','GG','Brb'])cpItem(p,t,undefined,()=>{cpPopHide();if(CP.cur==='sys')cpSwitch('world');$('cpIn').value=t;cpSend()});
  p.appendChild(cpEl('h5','','Commands'));
  cpItem(p,'/w name message','Whisper',()=>{cpPopHide();if(CP.cur==='sys')cpSwitch('world');const i=$('cpIn');i.value='/w ';i.focus()});
  cpItem(p,'/trade name','Trade',()=>{cpPopHide();if(CP.cur==='sys')cpSwitch('world');const i=$('cpIn');i.value='/trade ';i.focus()});
  cpItem(p,'/market','Market board',()=>{cpPopHide();mkOpen()});
  cpItem(p,'/r message','Reply',()=>{cpPopHide();if(CP.cur==='sys')cpSwitch('world');const i=$('cpIn');i.value='/r ';i.focus()});
}
/* clicking a shared "[Location] World (x, y)" message walks the character there (same world only) */
const CP_LOC_RE=/^\[Location\]\s+(.+?)\s+\((-?\d+),\s*(-?\d+)\)\s*$/;
function cpGoLoc(wn,x,y){
  if(!started||P.dead>0)return;
  const wi=W.findIndex(w=>w.n===wn);
  if(wi<0){say('Unknown location.','#8d9aa2');return}
  if(wi!==curWorld){say('That location is in '+wn+'. Travel to that world first.','#8d9aa2');return}
  const d=dist(x,y,C,C);if(d>RIM-20){x=C+(x-C)/d*(RIM-20);y=C+(y-C)/d*(RIM-20)} /* keep the destination inside the map edge */
  {const fd=freeDest(x,y);x=fd.x;y=fd.y} /* v5_466 inside a building: the nearest spot outside it */
  P.mv={x:x,y:y};P.target=null;P.task=null;P.mine=0;stopMine('Auto-mine off.');
  say('Heading to ('+Math.round(x)+', '+Math.round(y)+').','#8d9aa2');
}
function cpShareLoc(){
  if(!(NET.on&&NET.joined)){say('Chat needs the multiplayer server.','#8d9aa2');return}
  const loc='[Location] '+W[curWorld].n+' ('+Math.round(P.x)+', '+Math.round(P.y)+')';
  /* send only to the selected tab: a whisper tab gets a private whisper to that player, otherwise world chat */
  const th=CP.cur.startsWith('pm:')?CP.th.get(CP.cur.slice(3)):null;
  if(th){netSend({t:'chat',m:'/w \"'+th.name+'\" '+loc});CP.stick=true;return}
  netSend({t:'chat',m:loc});
  if(CP.cur==='sys')cpSwitch('world');
}
function cpJump(){
  const u=[...CP.th.entries()].find(e=>e[1].un);
  if(u)cpSwitch('pm:'+u[0]);else if(CP.un.world)cpSwitch('world');else if(CP.un.sys)cpSwitch('sys');
  else{CP.stick=true;cpLogRender()}
}
{
  const inp=$('cpIn');
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(cpHistKey(e,inp))return;if(e.key==='Enter'){e.preventDefault();cpSend()}else if(e.key==='Escape'){if(!$('cpPop').hidden)cpPopHide();else cpHide()}});
  inp.addEventListener('keyup',e=>e.stopPropagation());
  $('cpSet').addEventListener('click',cpSettings);$('cpNew').addEventListener('click',cpNewChat);$('cpHelp').addEventListener('click',cpHelp);
  $('cpPin').addEventListener('click',cpShareLoc);$('cpDoor').addEventListener('click',cpJump);$('cpList').addEventListener('click',cpQuick);
  $('cpX').addEventListener('click',cpHide);{const bp=$('bPchat');if(bp)bp.addEventListener('click',togglePchat)} /* v5_151 the top-bar Msg button was removed; private chat still opens with I or /w */
  $('cpLog').addEventListener('click',()=>{if(!$('cpPop').hidden)cpPopHide()});
  $('hud').classList.toggle('nofeed',!CPREF.feed);
  /* drag the window by its title bar */
  const box=$('cp'),hd=$('cpHead');let dg=null;
  hd.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;const r=box.getBoundingClientRect(),h=$('hud').getBoundingClientRect();dg={id:e.pointerId,ox:e.clientX-r.left,oy:e.clientY-r.top,hx:h.left,hy:h.top,hw:h.width,hh:h.height};try{hd.setPointerCapture(e.pointerId)}catch(_){}});
  hd.addEventListener('pointermove',e=>{if(!dg||e.pointerId!==dg.id)return;const w=box.offsetWidth,hh=box.offsetHeight;box.style.left=clamp(e.clientX-dg.hx-dg.ox,0,Math.max(0,dg.hw-w))+'px';box.style.top=clamp(e.clientY-dg.hy-dg.oy,0,Math.max(0,dg.hh-Math.min(hh,40)))+'px'});
  const end=e=>{if(dg&&e.pointerId===dg.id)dg=null};hd.addEventListener('pointerup',end);hd.addEventListener('pointercancel',end);
}
$('nameIn').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')$('bStart').click()});
$('nameIn').addEventListener('input',ignCheck);

/* ---------- landscape mode (phones): full screen + rotation lock. Not every browser allows it (iPhone Safari does not), then we say so. ---------- */
const LAND={on:false,hinted:false};
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),STANDALONE=!!navigator.standalone||matchMedia('(display-mode: standalone)').matches||matchMedia('(display-mode: fullscreen)').matches;
function landPref(v){try{if(v===undefined)return localStorage.getItem('wl_land')==='1';localStorage.setItem('wl_land',v?'1':'0')}catch(e){return false}}
async function landOn(quiet){
  let ok=false;
  try{if(!document.fullscreenElement&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen({navigationUI:'hide'})}catch(e){}
  try{if(screen.orientation&&screen.orientation.lock){await screen.orientation.lock('landscape');ok=true}}catch(e){}
  LAND.on=ok||innerWidth>innerHeight;$('bLand').classList.toggle('on',LAND.on);
  if(ok)say('Landscape mode on.','#34e6a4');
  else if(!quiet&&IOS&&!STANDALONE)say('iPhone Safari cannot hide its tabs or lock rotation. Tap Share, then Add to Home Screen, and open World of Ascension from your home screen for full screen. Turn off Portrait Orientation Lock and hold the phone sideways.','#ffc43d',14000);
  else if(!quiet)say('This browser cannot lock rotation. Turn off your phone\u2019s rotation lock and hold it sideways.','#ffc43d',9000);
}
function landOff(){
  try{screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch(e){}
  try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}
  LAND.on=false;$('bLand').classList.remove('on');say('Landscape mode off.','#8d9aa2');
}
$('bLand').addEventListener('click',()=>{if(LAND.on&&screen.orientation&&screen.orientation.type&&screen.orientation.type.startsWith('landscape')){landPref(false);landOff()}else{landPref(true);landOn(false)}});
/* remembered preference is re-applied on the first touch (browsers need a tap for fullscreen); portrait gets a one-time hint */
window.addEventListener('pointerdown',()=>{if(started&&PHONE&&landPref()&&!LAND.on&&innerHeight>innerWidth)landOn(true)},{passive:true});
setInterval(()=>{if(started&&PHONE&&IOS&&!STANDALONE&&!LAND.hinted){LAND.hinted=true;say('Tip for iPhone: Share > Add to Home Screen, then open from your home screen to play full screen without Safari tabs.','#ffc43d',12000);return}if(started&&PHONE&&!LAND.hinted&&innerHeight>innerWidth*1.1){LAND.hinted=true;say('Tip: tap the Land button (left side) to play in landscape.','#ffc43d',9000)}},3000);

/* v5_584 FULL SCREEN ON iPHONE: Safari on iPhone has no fullscreen API for a page and cannot hide its address / tab bars, so the ONLY way to get a full screen there is the home-screen app
   (the page already has apple-mobile-web-app-capable, a fullscreen manifest and, now, an icon). A small card tells Safari users how, once, until they close it. */
(function(){
  if(!IOS||STANDALONE)return;
  try{if(localStorage.getItem('wl_a2hs')==='1')return}catch(e){}
  const c=document.createElement('div');c.id='a2hs';
  c.innerHTML='<style>#a2hs{position:fixed;left:50%;bottom:calc(8px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:2147481000;width:min(94vw,460px);box-sizing:border-box;padding:10px 12px;border-radius:12px;background:rgba(13,17,20,.96);border:1px solid #ffc43d;color:#e8e0ca;font:600 13px/1.35 system-ui,-apple-system,sans-serif;display:flex;gap:10px;align-items:center}'
   +'#a2hs svg{flex:0 0 auto;width:26px;height:26px;stroke:#ffc43d;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}#a2hs b{color:#ffc43d}#a2hs span{flex:1 1 auto;min-width:0}'
   +'#a2hs button{flex:0 0 auto;min-height:34px;padding:4px 12px;border-radius:8px;border:1px solid #5fcf9b;background:#1f604a;color:#fff;font:700 13px system-ui,sans-serif;touch-action:manipulation}'
   +'@media (orientation:landscape) and (max-height:520px){#a2hs{font-size:11.5px;padding:6px 10px}#a2hs button{min-height:30px}}</style>'
   +'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>'
   +'<span><b>Play full screen:</b> tap Share, then <b>Add to Home Screen</b>, and open the game from your home screen. Safari itself cannot hide its bars.</span><button type="button">OK</button>';
  const close=()=>{try{localStorage.setItem('wl_a2hs','1')}catch(e){}c.remove()};
  c.querySelector('button').addEventListener('click',close);
  setTimeout(()=>{if(!STANDALONE)document.body.appendChild(c)},1500);
})();

/* ---------- keep the screen awake while playing ----------
   Screen Wake Lock API where available (needs https or localhost). Over plain http on a LAN address browsers hide that API,
   so we fall back to the NoSleep trick: a tiny muted video playing from a canvas stream keeps the phone from dimming. */
const AWAKE={lock:null,vid:null,want:false};
async function keepAwake(){
  AWAKE.want=true;
  try{
    if(navigator.wakeLock&&!AWAKE.lock){
      AWAKE.lock=await navigator.wakeLock.request('screen');
      AWAKE.lock.addEventListener('release',()=>{AWAKE.lock=null});
      return;
    }
  }catch(e){}
  if(AWAKE.lock||(AWAKE.vid&&!AWAKE.vid.paused))return;
  try{
    if(!AWAKE.vid){
      const c=document.createElement('canvas');c.width=c.height=16;
      const g=c.getContext('2d'),v=document.createElement('video');
      v.setAttribute('playsinline','');v.muted=true;v.loop=true;
      v.style.cssText='position:fixed;width:1px;height:1px;opacity:.01;pointer-events:none;left:0;top:0';
      v.srcObject=c.captureStream(5);
      document.body.appendChild(v);AWAKE.vid=v;
      let f=0;setInterval(()=>{g.fillStyle=(f++&1)?'#000':'#010101';g.fillRect(0,0,16,16)},200); /* keep the stream producing frames */
    }
    await AWAKE.vid.play();
  }catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&AWAKE.want)keepAwake()});
window.addEventListener('pointerdown',()=>{if(started&&AWAKE.want&&!AWAKE.lock&&(!AWAKE.vid||AWAKE.vid.paused))keepAwake()},{passive:true});

