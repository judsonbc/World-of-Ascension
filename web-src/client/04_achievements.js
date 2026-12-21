/* ---------- v5_471 ACHIEVEMENTS AND TITLES ----------
   About 20 achievements in tiers (kills, bosses, realm waypoints, bought waypoints, fast travel, coins, level, quests). Progress is counted live or kept in ACH
   (saved with the character as 'ac'; older clients ignore it). A finished achievement shows 'Claim' in the window (Menu > Achievements, or chat /ach):
   it pays coins + potions and unlocks its TITLE. One claimed title can be worn: it appears as a chip under your name (next to the realm and quest-title chips).
   Only you see it for now (other players would need a server change). Add / change achievements in ACH_LIST: id (unique, saved), n name, d text, g goal, v() progress, t title, r [coins, potions of each kind]. */
const ACH_CNT=['k','b','ce','wx','ft','om','eh','fs','pk','dd']; /* saved counters: kills, bosses, coins earned, bought waypoints, fast travels, ore mined, eggs hatched, forge successes, PvP kills, deaths. ACH.cfc = failed pet combines PER CLASS (index 0 = Class F pets ... 5 = Class A pets), saved as 'cf' */
const ACH={k:0,b:0,ce:0,wx:0,ft:0,om:0,eh:0,fs:0,pk:0,dd:0,cfc:[0,0,0,0,0,0],rn:{},d:{},t:'',tm:0};
const achWpWorld=()=>{let m=0;for(const w in WP.d)m=Math.max(m,Object.keys(WP.d[w]).length);return m};
const achWpAll=()=>{let n=0;for(const w in WP.d)n+=Object.keys(WP.d[w]).length;return n};
const achWorlds=()=>{let n=0;for(let i=1;i<NW;i++){try{if(worldOpen(i))n++}catch(e){}}return n};
const achPetSp=()=>{const s={};for(const k in petsObj())if(petsObj()[k]>0){const q=petParse(k);if(q.s>0)s[q.s]=1}return Object.keys(s).length}; /* different special species owned */
const achPetCls=()=>{let c=-1;for(const k in petsObj())if(petsObj()[k]>0){const q=petParse(k);if(q.s>0)c=Math.max(c,q.c)}return c+1}; /* best class of a special pet: 1 = F ... 7 = S */
const achQuests=()=>{try{return Object.keys(qs().d).length}catch(e){return 0}};
const ACH_LIST=[
  {id:'k1',n:'Hunter',d:'Defeat 100 monsters',g:100,v:()=>ACH.k,t:'Hunter',r:[500,5]},
  {id:'k2',n:'Slayer',d:'Defeat 2,000 monsters',g:2000,v:()=>ACH.k,t:'Slayer',r:[5000,10]},
  {id:'k3',n:'Reaper',d:'Defeat 20,000 monsters',g:20000,v:()=>ACH.k,t:'Reaper',r:[50000,20]},
  {id:'b1',n:'First Giant',d:'Defeat a boss',g:1,v:()=>ACH.b,t:'Giantfeller',r:[1000,5]},
  {id:'b2',n:'Boss Slayer',d:'Defeat 25 bosses',g:25,v:()=>ACH.b,t:'Boss Slayer',r:[10000,10]},
  {id:'b3',n:'Titan Bane',d:'Defeat 250 bosses',g:250,v:()=>ACH.b,t:'Titan Bane',r:[100000,20]},
  {id:'w1',n:'Wayfinder',d:'Discover 5 realm waypoints',g:5,v:achWpAll,t:'Wayfinder',r:[500,5]},
  {id:'w2',n:'Realm Explorer',d:'Discover all '+ZD.length+' realm waypoints of one world',g:ZD.length,v:achWpWorld,t:'Explorer of all '+ZD.length+' Realms',r:[5000,10]},
  {id:'w3',n:'World Explorer',d:'Discover every realm waypoint in all '+(NW-1)+' worlds',g:(NW-1)*ZD.length,v:achWpAll,t:'Explorer of All Worlds',r:[200000,30]},
  {id:'x1',n:'Pathfinder',d:'Buy a waypoint',g:1,v:()=>ACH.wx,t:'Pathfinder',r:[1000,5]},
  {id:'x2',n:'Waymaker',d:'Buy 15 waypoints',g:15,v:()=>ACH.wx,t:'Waymaker',r:[20000,10]},
  {id:'t1',n:'Roofwalker',d:'Open 5 hidden treasure caches',g:5,v:()=>treTotal(),t:'Roofwalker',r:[3000,5]},
  {id:'t2',n:'Treasure Hunter',d:'Open 50 hidden treasure caches',g:50,v:()=>treTotal(),t:'Treasure Hunter',r:[40000,10]},
  {id:'f1',n:'Swiftstep',d:'Fast travel 25 times',g:25,v:()=>ACH.ft,t:'Swiftstep',r:[2000,5]},
  {id:'f2',n:'Windwalker',d:'Fast travel 250 times',g:250,v:()=>ACH.ft,t:'Windwalker',r:[20000,10]},
  {id:'c1',n:'Coin Collector',d:'Earn 100,000 coins from monsters',g:1e5,v:()=>ACH.ce,t:'Coin Collector',r:[5000,5]},
  {id:'c2',n:'Gold Hoarder',d:'Earn 10,000,000 coins from monsters',g:1e7,v:()=>ACH.ce,t:'Gold Hoarder',r:[100000,20]},
  {id:'l1',n:'Rising',d:'Reach level 50',g:50,v:()=>P.lvl,t:'Rising Cultivator',r:[2000,5]},
  {id:'l2',n:'Veteran',d:'Reach level 200',g:200,v:()=>P.lvl,t:'Veteran',r:[20000,10]},
  {id:'l3',n:'Ascendant',d:'Reach level 500',g:500,v:()=>P.lvl,t:'Ascendant',r:[100000,20]},
  {id:'l4',n:'Peak of Ascension',d:'Reach level '+MAXLV,g:MAXLV,v:()=>P.lvl,t:'Peak of Ascension',r:[1000000,50]},
  {id:'o1',n:'Prospector',d:'Mine 100 darksteel ore',g:100,v:()=>ACH.om,t:'Prospector',r:[500,5]},
  {id:'o2',n:'Miner',d:'Mine 5,000 darksteel ore',g:5000,v:()=>ACH.om,t:'Deepdelver',r:[10000,10]},
  {id:'o3',n:'Ore Lord',d:'Mine 100,000 darksteel ore',g:1e5,v:()=>ACH.om,t:'Ore Lord',r:[100000,20]},
  {id:'h1',n:'Egg Hatcher',d:'Hatch 5 Pet Eggs',g:5,v:()=>ACH.eh,t:'Egg Hatcher',r:[1000,5]},
  {id:'h2',n:'Nest Keeper',d:'Hatch 100 Pet Eggs',g:100,v:()=>ACH.eh,t:'Nest Keeper',r:[20000,10]},
  {id:'h3',n:'Breeder',d:'Hatch 1,000 Pet Eggs',g:1000,v:()=>ACH.eh,t:'Master Breeder',r:[100000,20]},
  {id:'p1',n:'Special Friend',d:'Own a special pet (Dragon, Fairy, Phoenix, Tiger or Wolf)',g:1,v:achPetSp,t:'Beastfriend',r:[2000,5]},
  {id:'p2',n:'Menagerie',d:'Own all 5 special pet species',g:5,v:achPetSp,t:'Menagerie Keeper',r:[50000,20]},
  {id:'p3',n:'Elite Tamer',d:'Own a special pet of class B or better',g:5,nb:1,v:achPetCls,t:'Elite Tamer',r:[30000,10]},
  {id:'p4',n:'S-Class Tamer',d:'Own a special pet of class S',g:7,nb:1,v:achPetCls,t:'Soulbound',r:[200000,30]},
  {id:'g1',n:'Apprentice Smith',d:'Succeed at 10 forge strikes',g:10,v:()=>ACH.fs,t:'Apprentice Smith',r:[1000,5]},
  {id:'g2',n:'Journeyman Smith',d:'Succeed at 100 forge strikes',g:100,v:()=>ACH.fs,t:'Journeyman Smith',r:[20000,10]},
  {id:'g3',n:'Master Smith',d:'Succeed at 500 forge strikes',g:500,v:()=>ACH.fs,t:'Master Smith',r:[100000,20]},
  {id:'v1',n:'Duelist',d:'Defeat a player in PvP',g:1,v:()=>ACH.pk,t:'Duelist',r:[2000,5]},
  {id:'v2',n:'Gladiator',d:'Defeat 25 players in PvP',g:25,v:()=>ACH.pk,t:'Gladiator',r:[30000,10]},
  {id:'v3',n:'Arena Champion',d:'Defeat 250 players in PvP',g:250,v:()=>ACH.pk,t:'Arena Champion',r:[200000,30]},
  {id:'r1',n:'Worldwalker',d:'Open 5 worlds',g:5,v:achWorlds,t:'Worldwalker',r:[5000,10]},
  {id:'r2',n:'Gatebreaker',d:'Open all '+(NW-1)+' worlds',g:NW-1,v:achWorlds,t:'Gatebreaker',r:[200000,30]},
  {id:'d1',n:'Persistent',d:'Fall in battle 25 times',g:25,v:()=>ACH.dd,t:'Undying',r:[2000,10]},
  {id:'m1',n:'Unlucky Tamer',d:'Fail 10 combines of Class F pets (repeatable)',g:10,rep:1,v:()=>ACH.cfc[0],rs:()=>{ACH.cfc[0]=Math.max(0,ACH.cfc[0]-10)},t:'Unlucky Tamer',r:[2000,5],pet:1},
  {id:'m2',n:'Stubborn Tamer',d:'Fail 10 combines of Class E pets (repeatable)',g:10,rep:1,v:()=>ACH.cfc[1],rs:()=>{ACH.cfc[1]=Math.max(0,ACH.cfc[1]-10)},t:'Stubborn Tamer',r:[5000,5],pet:2},
  {id:'m3',n:'Relentless Tamer',d:'Fail 10 combines of Class D pets (repeatable)',g:10,rep:1,v:()=>ACH.cfc[2],rs:()=>{ACH.cfc[2]=Math.max(0,ACH.cfc[2]-10)},t:'Relentless Tamer',r:[10000,10],pet:3},
  {id:'m4',n:'Unbroken Tamer',d:'Fail 10 combines of Class C pets (repeatable)',g:10,rep:1,v:()=>ACH.cfc[3],rs:()=>{ACH.cfc[3]=Math.max(0,ACH.cfc[3]-10)},t:'Unbroken Tamer',r:[20000,10],pet:4},
  {id:'m5',n:'Fate Defier',d:'Fail 10 combines of Class B pets (repeatable)',g:10,rep:1,v:()=>ACH.cfc[4],rs:()=>{ACH.cfc[4]=Math.max(0,ACH.cfc[4]-10)},t:'Fate Defier',r:[50000,20],pet:5},
  {id:'m6',n:'Destiny Breaker',d:'Fail 10 combines of Class A pets (repeatable)',g:10,rep:1,v:()=>ACH.cfc[5],rs:()=>{ACH.cfc[5]=Math.max(0,ACH.cfc[5]-10)},t:'Destiny Breaker',r:[100000,20],pet:6},
  {id:'q1',n:'Questor',d:'Finish 5 quests',g:5,v:achQuests,t:'Questor',r:[5000,10]},
  {id:'q2',n:'Chronicler',d:'Finish 15 quests',g:15,v:achQuests,t:'Chronicler',r:[50000,20]}
];
/* the reward of an achievement (v5_473): coins x3, potions x2 of the base numbers r:[coins,potions] in ACH_LIST, plus ore, Home Scrolls, Pet Eggs for the bigger ones,
   and for a.pet = class number (1 = E ... 6 = S): one special pet (random Dragon / Fairy / Phoenix / Tiger / Wolf) of that class. Change ACH_MULT_C / ACH_MULT_P to rebalance. */
const ACH_MULT_C=3,ACH_MULT_P=2;
function achReward(a){
  const c0=a.r[0],p0=a.r[1];
  return {c:c0*ACH_MULT_C,p:p0*ACH_MULT_P,o:Math.max(5,Math.round(c0/100)),tp:Math.max(1,Math.ceil(p0/5)),e:(c0>=1e6?50:c0>=1e5?10:c0>=2e4?2:1)*EGG_MULT, /* v5_480 every achievement pays eggs (smallest tier 1 x EGG_MULT) */  /* v5_478 eggs x2 / x5 / x10 of the old 1 / 2 / 5 */ pet:a.pet};
}
function achRewText(a){
  const r=achReward(a),o=[r.c.toLocaleString()+' coins',r.p+' Health + '+r.p+' Mana Potions',r.o.toLocaleString()+' ore',r.tp+' Home Scroll'+(r.tp>1?'s':'')];
  if(r.e)o.push(r.e+' Pet Egg'+(r.e>1?'s':''));
  if(r.pet!==undefined)o.push('a special pet of Class '+PET_CLS[r.pet]+' (random species)');
  {const x=RAID_TIX['ach:'+a.id];if(x)o.push(tixTxt(x))} /* v5_589 */
  return o.join(', ')+', title';
}
const achById=id=>ACH_LIST.find(a=>a.id===id);
const achVal=a=>{let v=0;try{v=+a.v()||0}catch(e){}return Math.max(0,Math.min(a.g,v))};
const achReady=a=>(a.rep||!ACH.d[a.id])&&achVal(a)>=a.g; /* a.rep: repeatable, ready again whenever its counter is full */
function achSave(){const o={d:Object.keys(ACH.d),t:ACH.t,cf:ACH.cfc.map(Math.round),rn:Object.assign({},ACH.rn)};for(const c of ACH_CNT)o[c]=Math.round(ACH[c]);return o}
function achLoad(o){
  for(const c of ACH_CNT)ACH[c]=0;ACH.cfc=[0,0,0,0,0,0];ACH.rn={};ACH.d={};ACH.t='';ACH.tm=0;
  if(!o||typeof o!=='object')return;
  const n=v=>{v=+v;return isFinite(v)&&v>0?Math.floor(v):0};
  for(const c of ACH_CNT)ACH[c]=n(o[c]);
  if(o.rn&&typeof o.rn==='object')for(const id in o.rn){const a=achById(id);if(a&&a.rep)ACH.rn[id]=n(o.rn[id])}
  if(Array.isArray(o.cf))for(let i=0;i<6;i++)ACH.cfc[i]=n(o.cf[i]); /* (a single number from v5_473 is ignored) */
  if(Array.isArray(o.d))for(const id of o.d.slice(0,200))if(achById(id))ACH.d[id]=1;
  if(typeof o.t==='string'&&ACH.d[o.t])ACH.t=o.t;
}
/* events from the rest of the game */
function achKill(m){ACH.k++;dqCount('kill');if(m&&m.boss){ACH.b++;dqCount('boss')}}
function achCoins(n){ACH.ce+=n}
function achCombineFail(c){if(c>=0&&c<6)ACH.cfc[c]++} /* a failed pet combine of two Class c pets (0 = F) */
const DQ_ACH={fs:'forge',eh:'hatch',ft:'ft',om:'mine'}; /* v5_568 achievement counters that also feed daily / weekly quests (a mined vein counts once, whatever the ore amount) */
function achCount(k,n){ACH[k]=(ACH[k]||0)+(n===undefined?1:n);if(DQ_ACH[k])dqCount(DQ_ACH[k],k==='om'?1:n)}
/* claim: pays the reward and unlocks the title */
function achClaim(id,quiet){
  const a=achById(id);if(!a||!achReady(a))return false;
  const r=achReward(a);let sp=0;
  if(r.pet!==undefined){ /* the pet needs a bag slot unless that exact pet is already stacked */
    sp=1+Math.floor(rnd()*5);
    if(!(petsObj()[petKey(sp,r.pet)]>0)&&bagCount()>=BAG_CAP){say('Your bag is full. Make room, then claim \u201c'+a.n+'\u201d again.','#ff9a7a',5000);return false}
  }
  if(r.e>0&&P.eggs===0&&bagCount()>=BAG_CAP){say('Your bag is full. Make room, then claim \u201c'+a.n+'\u201d again.','#ff9a7a',5000);return false}
  tixGrant('ach:'+id); /* v5_589 raid tickets (the bigger achievements) */
  ACH.d[id]=1;if(a.rep){ACH.rn[id]=(ACH.rn[id]|0)+1;if(a.rs)a.rs();achSeen[id]=0}
  P.coins+=r.c;P.ore+=r.o;P.eggs=(P.eggs|0)+r.e;addPot('hp',r.p);addPot('qi',r.p);addPot('tp',r.tp);
  let pn='';if(r.pet!==undefined){petAdd(sp,r.pet,1);pn=PET_SP[sp].n+' [Class '+PET_CLS[r.pet]+']'}
  bagLog('Achievement: '+a.n+' (+'+r.c.toLocaleString()+' coins'+(pn?', '+pn:'')+', title "'+a.t+'")','#d2b4ff');
  if(!quiet){say('Achievement claimed: '+a.n+' \u2014 '+r.c.toLocaleString()+' coins, '+r.p+' Health + '+r.p+' Mana Potions, '+r.o.toLocaleString()+' ore, '+r.tp+' Home Scroll'+(r.tp>1?'s':'')+(r.e?', '+r.e+' Pet Egg'+(r.e>1?'s':''):'')+(pn?', '+pn:'')+', title \u201c'+a.t+'\u201d.','#d2b4ff',9000);pop(P.x,P.y-60,a.n,'#d2b4ff',16);ring(P.x,P.y,90,'#d2b4ff');spark(P.x,P.y,'#d2b4ff',24,200,1,3,100);
    if(pn){pop(P.x,P.y-84,'\u2605 '+pn,PET_CLS_COL[r.pet],18);spark(P.x,P.y-20,PET_CLS_COL[r.pet],34,220,.9,3.2)}}
  else if(pn)say('Achievement pet: '+pn+'.',PET_CLS_COL[r.pet],6000);
  if(!ACH.t)ACH.t=id; /* the first title is worn at once */
  achChip();save();if(typeof renderBag==='function')renderBag();return true;
}
function achWear(id){
  if(id&&!ACH.d[id])return;
  ACH.t=ACH.t===id?'':(id||'');achChip();saveSoon();
}
/* the title chip under the hero's name */
function achChip(){
  const row=$('ttl');if(!row)return;let tg=$('aTag');const a=ACH.t&&achById(ACH.t);
  if(a){if(!tg){tg=document.createElement('span');tg.id='aTag';tg.className='rt';tg.style.color='#d2b4ff';row.appendChild(tg)}tg.textContent=a.t;tg.title='Achievement: '+a.n}
  else if(tg)tg.remove();
}
/* window */
let ACH_UI=null;
function achUi(){
  if(ACH_UI)return ACH_UI;
  const st=document.createElement('style');
  st.textContent='#ach .achcard{width:min(560px,96vw);max-height:92vh;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:hidden}html.phone #ach .card{zoom:1}'
   +'#achHead{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font:500 12px var(--body);color:var(--paper)}#achHead b{color:#d2b4ff}'
   +'#achList{overflow:auto;display:flex;flex-direction:column;gap:5px;min-height:0;-webkit-overflow-scrolling:touch}'
   +'.achr{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;padding:6px 8px;border-radius:8px;border:1px solid rgba(232,224,202,.18);background:rgba(16,22,28,.7)}'
   +'.achr.rdy{border-color:#d2b4ff;box-shadow:0 0 8px rgba(210,180,255,.35)}.achr.dn{opacity:.85}'
   +'.achr .an{font:700 13px var(--body);color:var(--paper)}.achr .ad{grid-column:1;font:500 11px var(--body);color:var(--mist,#9aa7ae)}'
   +'.achr .ab{grid-column:1/3;height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}.achr .ab i{display:block;height:100%;background:linear-gradient(90deg,#8ff0c4,#d2b4ff)}'
   +'.achr .ar{grid-column:1/3;font:500 11px var(--body);color:#ffc43d}.achr button{grid-row:1/3;grid-column:2;font:600 12px var(--body);min-height:0;padding:3px 10px;border-radius:6px;white-space:nowrap}';
  document.head.appendChild(st);
  const el=document.createElement('div');el.className='modal';el.id='ach';el.hidden=true;
  el.innerHTML='<div class="card panel achcard"><div class="bagtop"><h2>Achievements</h2><span id="achSum" style="font:500 11px var(--body);color:var(--mist,#9aa7ae)"></span></div><div id="achHead"></div><div id="achList"></div><div class="bagbtns"><button class="btn" id="achAll" type="button">Claim all</button><button class="btn" id="achX" type="button">Close</button></div></div>';
  ($('wmap')?$('wmap').parentNode:document.body).appendChild(el);
  const sm=el.querySelectorAll('.bagbtns .btn');sm.forEach(b=>{b.style.cssText='flex:0 0 auto;min-height:0;padding:3px 10px;font-size:12px;border-radius:6px;white-space:nowrap'});
  el.addEventListener('pointerdown',e=>{if(e.target===el)achClose()});
  $('achX').addEventListener('click',achClose);
  $('achAll').addEventListener('click',()=>{let n=0;for(const a of ACH_LIST){if(achClaim(a.id,true))n++;if(a.rep)for(let g=0;g<200&&achReady(a)&&achClaim(a.id,true);g++)n++}if(n)say(n+' achievement'+(n>1?'s':'')+' claimed.','#d2b4ff',6000);achRender()});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.hidden)achClose()});
  ACH_UI=el;return el;
}
function achOpen(){if(!started)return;const el=achUi();$('menu').hidden=true;el.hidden=false;achRender()}
function achClose(){if(ACH_UI)ACH_UI.hidden=true}
/* v5_484 orange number on the Menu button = achievements ready to claim (same badge as the Online button; hidden at 0) */
function achBadge(){let n=0;for(const a of ACH_LIST)if(achReady(a))n++;
  const q=dqReady(); /* v5_568 the Menu button badge also counts daily rewards ready; the Achievements item counts achievements only */
  for(const [id,c,tt] of [['achN',n,n+' achievement'+(n>1?'s':'')+' ready to claim'],['gearN',n+q,(n+q)+' reward'+(n+q>1?'s':'')+' ready to claim']]){
    const b=$(id);if(!b)continue;const t=c>99?'99+':String(c),d=c?'':'none';
    if(b.textContent!==t)b.textContent=t;if(b.style.display!==d)b.style.display=d;b.title=c?tt:''}}
function achRender(){
  achBadge();
  if(!ACH_UI||ACH_UI.hidden)return;
  const L=$('achList'),done=ACH_LIST.filter(a=>ACH.d[a.id]).length,rdy=ACH_LIST.filter(achReady).length,cur=ACH.t&&achById(ACH.t);
  $('achSum').textContent=done+' / '+ACH_LIST.length+' claimed'+(rdy?' \u00b7 '+rdy+' ready':'');
  $('achHead').innerHTML='Title worn: <b>'+(cur?cur.t:'none')+'</b>'+(cur?'':' \u2014 claim an achievement, then press Wear');
  $('achAll').disabled=!rdy;
  /* ready ones first, then in progress (closest first), then claimed */
  const rank=a=>achReady(a)?0:((ACH.d[a.id]&&!a.rep)?2:1),pr=a=>achVal(a)/a.g;
  const S=ACH_LIST.slice().sort((a,b)=>rank(a)-rank(b)||(rank(a)===1?pr(b)-pr(a):0));
  L.innerHTML='';
  for(const a of S){
    const v=achVal(a),r=document.createElement('div');r.className='achr'+(achReady(a)?' rdy':'')+(ACH.d[a.id]&&!a.rep?' dn':'');
    const nm=document.createElement('div');nm.className='an';nm.textContent=a.n+' \u00b7 \u201c'+a.t+'\u201d';r.appendChild(nm);
    const ds=document.createElement('div');ds.className='ad';ds.textContent=(a.nb?a.d:a.d+' ('+Math.floor(v).toLocaleString()+' / '+a.g.toLocaleString()+')')+(a.rep&&ACH.rn[a.id]?' \u00b7 claimed \u00d7'+ACH.rn[a.id]:'');r.appendChild(ds);
    const bt=document.createElement('button');bt.type='button';bt.className='btn';
    if(achReady(a)){bt.className='btn pri';bt.textContent='Claim';bt.addEventListener('click',()=>{achClaim(a.id);achRender()})}
    else if(ACH.d[a.id]){bt.textContent=ACH.t===a.id?'Worn \u2713':'Wear';bt.addEventListener('click',()=>{achWear(a.id);achRender()})}
    else{bt.textContent=Math.floor(v/a.g*100)+'%';bt.disabled=true}
    r.appendChild(bt);
    const ab=document.createElement('div');ab.className='ab';const bi=document.createElement('i');bi.style.width=(v/a.g*100)+'%';ab.appendChild(bi);r.appendChild(ab);
    const rw=document.createElement('div');rw.className='ar';rw.textContent='Reward: '+achRewText(a);r.appendChild(rw);
    L.appendChild(r);
  }
}
/* once a second: announce finished achievements, keep the chip and an open window up to date */
let achT=0,achSeen={};
function achTick(dt){
  achT+=dt;if(achT<1)return;achT=0;
  if(!started)return;
  achChip();achBadge();
  for(const a of ACH_LIST)if(achReady(a)&&!achSeen[a.id]){achSeen[a.id]=1;say('Achievement complete: '+a.n+'! Open Menu > Achievements (or type /ach) to claim it.','#d2b4ff',7000)}
  achRender();
}
/* menu button */
/* v5_498 the Achievements button in the System window is gone: Achievements opens from the Menu grid (and /ach) */
