/* ---------- QUESTS (v5_385): one seal quest per world, World 1 -> 14 (each one opens the next world) ----------
   The quest of world N has to be finished before world N+1 can be entered (World Gate, G). Quest N is given in the hub of world N by that world's
   Gatekeeper (key 'ren') and, when a step needs one, its Smith (key 'hua'); the NPC names change per world, the two spots in the hub do not.
   Every quest is a list of STEPS (QDEF[w].steps). A step is one of
     collect  kill monsters of the listed types (mons = indexes into W[w].m); each kill drops the quest item with chance p (no item = every kill counts: a slaying)
     frags    win trophies from bosses (bosses = indexes into W[w].b; fixed and random-wave bosses both count); need = how many of them are enough
     boss     slay one named boss (boss = index into W[w].b) - its item drops only while this step is the active one
     scout    walk into zones (zones = indexes into W[w].z); need = how many
     pay      pay a fee (cost) to the NPC, nothing to hunt
   When a step is complete the NPC named in `to` ('ren' | 'hua') takes it (hand-in button); an optional cost {ore,coins} is paid there (the forge / the toll).
   The LAST step's hand-in finishes the quest: reward, next world opens, title.
   State: P.q = {d:{worldNo:1}, a:{w,st,tk,fr,sg}|null, t:0|1}, saved as "q" (client side like every other rule here).
     a.st = number of the step in progress (1-based)   a.tk = counter (collect)   a.fr = bit mask (frags / scout)   a.sg = 1 boss slain   P.q.t = a title was earned
   Quest items are counters (no bag slots, cannot be traded or sold). Drops are credited by rewardKill(), so everyone who hit the monster gets them. */
const QUEST_STRICT=false,QV=2;
const QDEF={};
const qCoins=(w,m)=>Math.round((2+2*(W[w].lo+.6*(W[w].hi-W[w].lo)))*80*m/500)*500; /* about 80 kills of coin drops at the level where the quest starts, times m */
const qOre=(w,m)=>Math.round((16+4*w)*m);
const qc=(w,om,cm)=>({ore:qOre(w,om),coins:qCoins(w,cm)});
function Q(w,o){const b=W[w];QDEF[w]=Object.assign({w,next:w+1,minLv:Math.min(MAXLV,b.lo+Math.round(.6*(b.hi-b.lo))),rCoins:qCoins(w,.6),rOre:6+4*w},o)}
Q(1,{tag:'Hollow Seal',name:'The Hollow Seal',giver:'Gatewarden Ren',smith:'Forgemaster Hua',title:'Sealbreaker',fin:'Break the seal',
 intro:'The Hollow Emperor has sealed the World Gate to {next}. I can break the seal, but not alone.',
 outro:'The Hollow Seal is broken, hero. The way to {next} is open. Walk through the gate whenever you are ready.',
 steps:[
  {k:'collect',mons:[1],n:15,p:.3,item:'Bandit Token',to:'ren',say:'First, prove yourself: the {mons} of {zones} choke the roads. Bring me <b>{n} {items}</b>.'},
  {k:'frags',bosses:[0,1,2],noun:'fragments',items:['Mist Fang','Rho’s Seal','Gor’s Stone Heart'],to:'hua',cost:qc(1,1,1),make:'Hollow Key',verb:'Forge',say:'Now the seal itself. Its three fragments are held by the three lords of this land: {bosses}. Hunt them (watch the minimap) and take the fragments to {smith} at the Lotus Forge.'},
  {k:'boss',boss:3,item:'Emperor’s Sigil',to:'ren',say:'The key is forged. Cross to the far rim and slay <b>{boss}</b>. A party of up to four is wise.'}]});
Q(2,{tag:'Warlord’s Tithe',name:'The Warlord’s Tithe',giver:'Marshal Kessa',smith:'Armorer Brann',title:'Tithebreaker',fin:'Claim the road',
 intro:'The warlords of this land keep the road to {next} shut and charge a tithe in blood. Break their hold and I will open it.',
 outro:'The tithe is paid in full and the warlords are broken. The road to {next} lies open.',
 steps:[
  {k:'scout',zones:[2,3,4],to:'ren',say:'Before we strike, I need eyes on the war camps. Scout {zones}, then report to me.'},
  {k:'collect',mons:[1,7],n:24,p:.3,item:'Warband Banner',to:'hua',cost:qc(2,0,.5),make:'Truce Standard',verb:'Stitch',say:'Armorer Brann sews captured banners into a standard the warlords must respect. Tear <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'frags',bosses:[0,1,2],need:2,noun:'trophies',items:['Rustfang’s Pelt','Vask’s Warhorn','Matriarch’s Hide'],to:'ren',say:'Three warlords hold the road. Humble any two of them: {bosses}.'},
  {k:'boss',boss:3,item:'Regent’s Crown',to:'ren',say:'Only the Regent is left. Take his crown from <b>{boss}</b> on the far rim.'}]});
Q(3,{tag:'The Falling Star',name:'The Falling Star',giver:'Astromancer Lyra',smith:'Starsmith Oren',title:'Starcatcher',fin:'Call down the star bridge',
 intro:'The sky above {next} is not safe to cross. A bridge of fallen starlight could carry you over, but it needs gathering.',
 outro:'The star bridge burns bright. {next} awaits beyond it.',
 steps:[
  {k:'collect',mons:[0,4],n:30,p:.25,item:'Star Shard',to:'hua',cost:qc(3,1,0),make:'Star Compass',verb:'Forge',say:'Starsmith Oren can grind <b>{n} {items}</b> into a compass that finds the bridge. The shards fall from {mons} ({zones}).'},
  {k:'scout',zones:[5,6,7],to:'ren',say:'Walk the compass across the sky-roads of {zones} and let it taste the starlight.'},
  {k:'frags',bosses:[0,1,2],noun:'relics',items:['Moonfang’s Tooth','Lotus Blade Shard','Cairn-Eater’s Core'],to:'ren',say:'The bridge needs three anchors, one from each guardian: {bosses}.'},
  {k:'boss',boss:3,item:'Empress’s Diadem',to:'ren',say:'Last, the keystone: the diadem of <b>{boss}</b>.'}]});
Q(4,{tag:'Cooling the Throne',name:'The Cooling of the Throne',giver:'Cinderwarden Vex',smith:'Slagwright Dovan',title:'Flamequencher',fin:'Quench the gate',
 intro:'The gate to {next} is molten shut. I can quench it, but the Throne demands payment first.',
 outro:'The gate hisses and cools. {next} is open.',
 steps:[
  {k:'pay',to:'ren',cost:qc(4,0,1),make:'Ember Writ',btn:'Pay the Throne’s toll',say:'The Ember Throne sells passage, not mercy. Pay the toll at my table.'},
  {k:'collect',mons:[2,3],n:28,p:.4,item:'Slag Core',to:'hua',say:'Dovan needs slag cores to cast a cooling plug: <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'boss',boss:1,item:'Orrin’s Anvil',to:'hua',say:'The plug will not set without the anvil of <b>{boss}</b>. Bring it to Dovan.'},
  {k:'boss',boss:3,item:'Sovereign’s Crown',to:'ren',say:'Now cool the heart of it. Slay <b>{boss}</b> and bring the crown to me.'}]});
Q(5,{tag:'Nine Heavens Trial',name:'The Trial of Nine Heavens',giver:'Keeper Yun',smith:'Celestial Artisan Mei',title:'Heaven’s Chosen',fin:'Pass the trial',
 intro:'To leave the Sanctum for {next} you must pass the Trial of Nine Heavens. Each heaven tests a different thing.',
 outro:'The nine heavens have judged you worthy. {next} opens its gates.',
 steps:[
  {k:'scout',zones:[1,3,5],to:'ren',say:'The first heaven is humility: walk {zones} and see how small you are.'},
  {k:'frags',bosses:[0,1,2],noun:'sigils',items:['Cloudfang Pearl','Warden’s Lantern','Colossus Heart'],to:'hua',cost:qc(5,1,1),make:'Heaven Key',verb:'Forge',say:'The second heaven is strength. Win a sigil from each guardian ({bosses}) and Mei will forge them into a key.'},
  {k:'collect',mons:[6,7],n:35,to:'ren',say:'The third heaven is endurance. Slay <b>{n}</b> of the {mons} ({zones}) without stopping to rest on your laurels.'},
  {k:'boss',boss:3,item:'Eternal Seal',to:'ren',say:'The last heaven is the Emperor himself: <b>{boss}</b>. Bring me his seal.'}]});
Q(6,{tag:'The Drowned Tide',name:'The Drowned Tide',giver:'Harbormaster Coralie',smith:'Shellwright Tam',title:'Tidecaller',fin:'Turn the tide',
 intro:'The tide has swallowed the road to {next}. Turn it, and the harbor can sail again.',
 outro:'The tide turns and the road rises from the sea. {next} is open.',
 steps:[
  {k:'collect',mons:[1,3,4],n:40,p:.35,item:'Tide Pearl',to:'ren',say:'The sea answers to pearls. Take <b>{n} {items}</b> from the {mons} ({zones}).'},
  {k:'frags',bosses:[0,1,2],need:2,noun:'trophies',items:['Brinefang’s Tooth','Admiral’s Compass','Reef Heart'],to:'ren',say:'Any two of the three tide-lords will do: {bosses}.'},
  {k:'pay',to:'hua',cost:qc(6,1,0),make:'Tide Charm',verb:'Craft',btn:'Have Tam craft the Tide Charm',say:'Shellwright Tam crafts the charm from your pearls and trophies. Bring him the ore it needs.'},
  {k:'boss',boss:3,item:'Tidal Crown',to:'ren',say:'Wear the charm and break the heart of the storm: slay <b>{boss}</b>.'}]});
Q(7,{tag:'The Withering Gate',name:'The Withering Gate',giver:'Warden Sylva',smith:'Barkwright Moss',title:'Greenwarden',fin:'Heal the gate',
 intro:'The gate to {next} has withered and will not open. Something has poisoned its roots.',
 outro:'New leaves unfurl on the gate. The way to {next} is open.',
 steps:[
  {k:'boss',boss:0,item:'Thornfang’s Heartseed',to:'ren',say:'The poison began with <b>{boss}</b>. Take the heartseed from it.'},
  {k:'collect',mons:[3,5],n:26,p:.4,item:'Spore Sac',to:'hua',say:'Moss brews a cure from spores. Bring <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'scout',zones:[4,6,7],to:'ren',say:'Carry the cure through {zones} so the poison cannot hide.'},
  {k:'boss',boss:3,item:'Avatar’s Seedling',to:'ren',say:'The sickness sits in the crown. Take a seedling from <b>{boss}</b>.'}]});
Q(8,{tag:'Eye of the Storm',name:'The Eye of the Storm',giver:'Stormreader Aela',smith:'Boltsmith Garr',title:'Stormbreaker',fin:'Still the storm',
 intro:'A storm wall guards the way to {next}. There is a calm in its eye, if you can reach it and keep it open.',
 outro:'The storm parts like a curtain. {next} is open.',
 steps:[
  {k:'scout',zones:[3,5,7],to:'ren',say:'Map the lightning for me: cross {zones} and note where it strikes.'},
  {k:'frags',bosses:[0,1,2],noun:'bolts',items:['Galefang’s Plume','Aeran’s Bolt','Titan’s Hide'],to:'hua',cost:qc(8,1.2,1.2),make:'Storm Key',verb:'Forge',say:'Garr forges a storm key from the bolts of the three storm-lords: {bosses}.'},
  {k:'boss',boss:3,item:'Stormcrown Shard',to:'ren',say:'The eye is held shut by <b>{boss}</b>. Bring me a shard of his crown.'}]});
Q(9,{tag:'The Red Moon Rite',name:'The Red Moon Rite',giver:'Gravewarden Isolde',smith:'Boneweaver Mort',title:'Moonbreaker',fin:'End the rite',
 intro:'The Bloodmoon will not set until its rite is finished. Finish it, and the road to {next} unlocks.',
 outro:'The red moon sinks at last. {next} is open.',
 steps:[
  {k:'collect',mons:[1,4],n:45,p:.3,item:'Moon Relic',to:'ren',say:'The rite starts with relics. Gather <b>{n} {items}</b> from the {mons} ({zones}).'},
  {k:'pay',to:'hua',cost:qc(9,1,1),make:'Blood Chalice',verb:'Fill',btn:'Fill the Blood Chalice',say:'Mort fills the chalice. It drinks ore and coin alike.'},
  {k:'frags',bosses:[0,1,2],need:2,noun:'trophies',items:['Gravefang’s Claw','Mortrex’s Ring','Ossuary Tooth'],to:'ren',say:'The chalice is fed by two of the three lords of the dead: {bosses}.'},
  {k:'boss',boss:3,item:'Sovereign’s Heart',to:'ren',say:'The rite ends when <b>{boss}</b> does. Bring me his heart.'}]});
Q(10,{tag:'Sundial of Kings',name:'The Sundial of Kings',giver:'Sunwarden Khet',smith:'Goldsmith Ibra',title:'Sunwalker',fin:'Set the sundial',
 intro:'The Sundial of Kings stands still and the gate to {next} with it. Set it moving again.',
 outro:'The sundial turns and the gate with it. {next} is open.',
 steps:[
  {k:'frags',bosses:[0,1,2],noun:'gnomons',items:['Duneripper’s Fang','Sultan’s Signet','Obelisk Shard'],to:'hua',cost:qc(10,0,1.2),make:'Solar Prism',verb:'Forge',say:'Ibra cuts a prism from three gnomon pieces: {bosses}. It costs gold, not ore.'},
  {k:'scout',zones:[3,5,6],to:'ren',say:'Carry the prism where the sun is strongest: {zones}.'},
  {k:'collect',mons:[7,8],n:32,p:.4,item:'Sunscale',to:'ren',say:'The dial needs oil of sunscale: <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'boss',boss:3,item:'Sun Emperor’s Disc',to:'ren',say:'Set the last hour by taking the disc of <b>{boss}</b>.'}]});
Q(11,{tag:'The Hundred Faces',name:'The Hundred Faces',giver:'Warden Ilys',smith:'Glassblower Vey',title:'Truesight',fin:'Shatter the veil',
 intro:'Nothing in the Labyrinth is what it seems, including the gate to {next}. To open it you must see all hundred faces.',
 outro:'The faces fall away and only the true road remains. {next} is open.',
 steps:[
  {k:'collect',mons:[0,1,2,3],n:50,p:.3,item:'Mirror Shard',to:'hua',cost:qc(11,1,0),make:'Mirror Key',verb:'Cast',say:'Vey casts a mirror-key from <b>{n} {items}</b>. The shards break off the {mons} ({zones}).'},
  {k:'scout',zones:[4,6],to:'ren',say:'Hold the key up in {zones}. Where the glass rings true, mark it.'},
  {k:'boss',boss:1,item:'Blade’s Reflection',to:'ren',say:'<b>{boss}</b> hides in the false halls. Bring me its reflection.'},
  {k:'boss',boss:3,item:'Emperor’s True Face',to:'ren',say:'Finally, take the true face from <b>{boss}</b>.'}]});
Q(12,{tag:'Hunger of the Void',name:'The Hunger of the Void',giver:'Starwatcher Nyx',smith:'Gravesmith Null',title:'Voidwalker',fin:'Feed the Maw',
 intro:'The Voidmaw is eating the road to {next}. It can be fed, or it can be killed. We will do both.',
 outro:'The Maw is sated and the road holds. {next} is open.',
 steps:[
  {k:'frags',bosses:[0,1,2],noun:'shards',items:['Voidfang’s Shard','Kael’s Lantern','Hollow Heart'],to:'ren',say:'Take a shard from each of the three wardens of the Maw: {bosses}.'},
  {k:'pay',to:'hua',cost:qc(12,1.5,.5),make:'Void Anchor',verb:'Forge',btn:'Forge the Void Anchor',say:'Null forges an anchor that holds a road against the Maw. It eats a lot of ore.'},
  {k:'collect',mons:[6,7,8],n:40,p:.35,item:'Null Core',to:'ren',say:'The anchor needs null cores to wake: <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'boss',boss:3,item:'Sovereign’s Eye',to:'ren',say:'End the hunger at its source. Bring me the eye of <b>{boss}</b>.'}]});
Q(13,{tag:'The Last Wyrm',name:'The Last Wyrm',giver:'Dragonward Torvald',smith:'Wyrmsmith Ashka',title:'Wyrmslayer',fin:'Break the roost',
 intro:'The elder dragons roost across the pass to {next}. As long as the Last Wyrm lives, none may cross.',
 outro:'The roost is broken and the pass is quiet. {next} is open.',
 steps:[
  {k:'scout',zones:[2,4,5],to:'ren',say:'Walk the pass and find where the dragons roost: {zones}.'},
  {k:'frags',bosses:[0,1,2],need:2,noun:'trophies',items:['Wyrmfang’s Tooth','Ashkar’s Scale','Elder Bone'],to:'hua',cost:qc(13,.5,1),make:'Wyrm-Fang Spear',verb:'Forge',say:'Ashka forges a dragon-slaying spear from any two of three trophies: {bosses}.'},
  {k:'collect',mons:[5,6,7],n:30,p:.4,item:'Dragon Scale',to:'hua',say:'She will also need <b>{n} {items}</b> for the haft, from {mons} ({zones}).'},
  {k:'boss',boss:3,item:'Emperor’s Fang',to:'ren',say:'The Last Wyrm is <b>{boss}</b>. Bring me his fang.'}]});
Q(14,{tag:'The Final Hour',name:'The Final Hour',giver:'Chronicler Aeon',smith:'Clockmaker Tick',title:'Hourbreaker',fin:'Stop the clock',
 intro:'Time folds here, and the gate to {next} opens only in the Final Hour. Make it come.',
 outro:'The clock strikes the Final Hour and the gate swings open. {next} is open.',
 steps:[
  {k:'scout',zones:[1,3,5,7],to:'ren',say:'Time frays in four places: {zones}. Stand in each and let me chart the cracks.'},
  {k:'frags',bosses:[0,1,2],noun:'parts',items:['Epochfang’s Cog','Ixen’s Thread','Behemoth’s Spring'],to:'hua',cost:qc(14,1.5,1.5),make:'Chrono Key',verb:'Forge',say:'Tick builds a key from three stolen clock parts: {bosses}.'},
  {k:'collect',mons:[7,8],n:40,p:.35,item:'Hourglass Shard',to:'ren',say:'The key must be wound with <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'boss',boss:3,item:'Final Hour Sigil',to:'ren',say:'The last hand of the clock is <b>{boss}</b>. Stop it.'}]});
const QLAST=Math.max(...Object.keys(QDEF).map(Number)); /* the last world that has a quest (its quest opens QLAST+1); later worlds have NPCs but no quest */
const QEND={giver:'Gatewarden Ren',smith:'Forgemaster Hua'};
const QNPC=[{k:'ren',x:C-225,y:C+165,get n(){return(QDEF[curWorld]||QEND).giver}},{k:'hua',x:C+185,y:C+155,get n(){return(QDEF[curWorld]||QEND).smith}}]; /* hub-local (-225,165) in front of the World Gate, (185,155) beside the anvil; keep equal to SOL3 / SOL2 below and the figures in web/models3d.js */
const qs=()=>P.q||(P.q={d:{},a:null,t:0});
const qa=w=>{const q=qs();return q.a&&q.a.w===w?q.a:null};
const qDone=w=>!!qs().d[w];
const qBits=n=>{let c=0;for(;n;n>>=1)c+=n&1;return c};
const qAny=()=>qs().a; /* the quest in progress (any world) */
const qCur=()=>{const a=qAny();return a?QDEF[a.w]:QDEF[curWorld]||null}; /* the quest the tracker / log talks about */
const qStep=a=>QDEF[a.w].steps[a.st-1];
const qPlu=s=>/s$/.test(s)?s:s+'s';
const qList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const qNeed=s=>s.k==='frags'?(s.need||s.bosses.length):s.k==='scout'?(s.need||s.zones.length):0;
const qMons=(d,s)=>s.mons.map(i=>W[d.w].m[i]),qZones=(d,s)=>(s.zones||s.mons).map(i=>W[d.w].z[i]),qBosses=(d,s)=>s.bosses.map(i=>W[d.w].b[i][0]);
const qNm=(d,k)=>k==='ren'?d.giver:d.smith;
function qStepDone(s,a){switch(s.k){case 'collect':return a.tk>=s.n;case 'frags':case 'scout':return qBits(a.fr)>=qNeed(s);case 'boss':return !!a.sg;default:return true}}
const qTitle=()=>{let t='';for(let w=1;w<=QLAST;w++)if(qDone(w))t=QDEF[w].title;return t};
function qSave(){const q=qs();return {v:QV,d:q.d,a:q.a,t:q.t}}
function qLoad(s){
  const o=s&&s.q,q={d:{},a:null,t:0};
  if(o&&typeof o==='object'){
    if(o.d&&typeof o.d==='object')for(const k in o.d){const w=k|0;if(QDEF[w]&&o.d[k])q.d[w]=1}
    if(o.a&&typeof o.a==='object'){
      const w=o.a.w|0,d=QDEF[w];
      if(d&&!q.d[w]){
        let st=o.a.st|0,sg=o.a.sg?1:0;
        if(o.v!==QV&&w===1&&st===4){st=3;sg=1} /* v5_384 saves: stage 4 = Emperor's Sigil in hand = the last step done */
        st=clamp(st,1,d.steps.length);const sp=d.steps[st-1];
        q.a={w,st,tk:sp.k==='collect'?clamp(o.a.tk|0,0,sp.n):0,fr:(sp.k==='frags'||sp.k==='scout')?clamp(o.a.fr|0,0,(1<<(sp.k==='frags'?sp.bosses.length:sp.zones.length))-1):0,sg:sp.k==='boss'?sg:0};
      }
    }
    q.t=o.t?1:0;
  }
  if(!o||o.v!==QV){ /* a save from before the quests (all of them), or from v5_384 (only World 1's quest existed): heroes who already reached the next world (or outgrew this one) keep their access */
    const wi0=(s&&s.wv!==2&&(s.wi|0)<=10)?(s.wi|0)+1:((s&&s.wi)|0),lv=(s&&s.lvl)|0;
    if(s)for(const k in QDEF){const w=k|0;if(!q.d[w]&&(!o||w>=2)&&(wi0>w||lv>=W[w].hi)){q.d[w]=1;q.t=1}}
  }
  P.q=q;try{qHud()}catch(e){}
}
/* ---- world lock: which quest (world number) blocks entering world i; 0 = open ---- */
function worldBlock(i){for(let j=2;j<=i;j++){const d=QDEF[j-1];if(d?!qDone(j-1):QUEST_STRICT)return j-1}return 0}
const worldOpen=i=>i<=1||worldBlock(i)===0;
function worldLockMsg(i){const b=worldBlock(i),d=QDEF[b];return d?'Sealed — finish “'+d.name+'” (speak to '+d.giver+' at the World Gate of '+W[d.w].n+')':'Sealed — the seal quest of '+W[b].n+' is not written yet'}
/* ---- drops ---- */
function qGot(txt){say(txt,'#9fe8c8',5000);pop(P.x,P.y-46,txt,'#9fe8c8',12);bagLog(txt,'#9fe8c8')}
function qKill(m){
  const a=qAny();if(!a||curWorld!==a.w)return;
  const d=QDEF[a.w],s=qStep(a);if(!s)return;
  if(s.k==='collect'&&!m.boss&&a.tk<s.n&&qMons(d,s).includes(m.name)){
    if(s.item){
      if(rnd()>=(s.p||1))return;
      a.tk++;qGot('+1 '+s.item+' ('+a.tk+'/'+s.n+')');
    }else{a.tk++;pop(P.x,P.y-46,a.tk+'/'+s.n,'#9fe8c8',12)}
    if(a.tk>=s.n)say((s.item?'That is enough '+qPlu(s.item)+'. ':'That is enough. ')+'Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#e3b559',7000);
  }else if(s.k==='frags'&&m.boss){
    const i=qBosses(d,s).indexOf(m.name);
    if(i<0||(a.fr&(1<<i)))return;
    a.fr|=1<<i;qGot('+ '+s.items[i]+' ('+qBits(a.fr)+'/'+qNeed(s)+' '+(s.noun||'trophies')+')');
    if(qBits(a.fr)>=qNeed(s))say('You have enough '+(s.noun||'trophies')+'! Take them to '+qNm(d,s.to)+'.','#e3b559',7000);
  }else if(s.k==='boss'&&m.boss&&!a.sg&&m.name===W[d.w].b[s.boss][0]){
    a.sg=1;qGot('+ '+s.item);say(m.name+' has fallen. Take the '+s.item+' to '+qNm(d,s.to)+'.','#e3b559',8000);
  }else return;
  saveSoon();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
/* scouting: a step of kind 'scout' ticks when you stand in one of its zones */
let qScoutT=0;
function qTick(dt){
  qScoutT+=dt;if(qScoutT<.5)return;qScoutT=0;
  const a=qAny();if(!a||curWorld!==a.w||P.dead>0)return;
  const d=QDEF[a.w],s=qStep(a);if(!s||s.k!=='scout')return;
  const zi=zoneIdxAt(P.x,P.y),i=s.zones.indexOf(zi);
  if(i<0||(a.fr&(1<<i)))return;
  a.fr|=1<<i;qGot('Scouted '+W[d.w].z[zi]+' ('+qBits(a.fr)+'/'+qNeed(s)+')');
  if(qBits(a.fr)>=qNeed(s))say('Scouting done. Report to '+qNm(d,s.to)+'.','#e3b559',7000);
  saveSoon();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
/* ---- short objective line (tracker) and NPC marks ---- */
function qObjective(){ /* short: the tracker line is narrow */
  const a=qAny();
  if(!a){const d=QDEF[curWorld];return(d&&!qDone(d.w)&&P.lvl>=d.minLv)?d.tag+': talk to '+d.giver:''}
  const d=QDEF[a.w],s=qStep(a),n=d.tag+': ',done=qStepDone(s,a),back=n+'report to '+qNm(d,s.to);
  if(done)return back;
  switch(s.k){
    case 'collect':return n+(s.item?qPlu(s.item)+' ':'slay ')+a.tk+'/'+s.n;
    case 'frags':return n+(s.noun||'trophies')+' '+qBits(a.fr)+'/'+qNeed(s)+' (bosses)';
    case 'boss':return n+'slay '+W[d.w].b[s.boss][0];
    case 'scout':return n+'scout zones '+qBits(a.fr)+'/'+qNeed(s);
  }
  return back;
}
function qMark(n){ /* '!' = a quest to take, '?' = something to hand in / forge */
  const d=QDEF[curWorld];if(!d)return'';
  const a=qa(d.w);
  if(!a)return(n.k==='ren'&&!qDone(d.w)&&!qAny()&&P.lvl>=d.minLv)?'!':'';
  const s=qStep(a);return s.to===n.k&&qStepDone(s,a)?'?':'';
}
function qHud(){
  const hud=$('hud');if(!hud)return;
  let el=$('qTrack');
  if(!el){el=document.createElement('div');el.id='qTrack';el.className='tx';el.title='Quest log (J)';
    el.style.cssText='position:absolute;left:calc(10*var(--u));top:calc(118*var(--u));width:calc(214*var(--u));font:600 calc(10.5*var(--u)) var(--body,sans-serif);color:#e3b559;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;cursor:pointer;text-shadow:0 1px 2px #000';
    el.addEventListener('click',()=>qOpenDlg(null));hud.appendChild(el)}
  const t=qObjective();el.hidden=!t;el.textContent=t?'◆ '+t:'';
  let tg=$('qTag');const row=$('brow'),ti=qTitle();
  if(ti&&row){if(!tg){tg=document.createElement('span');tg.id='qTag';tg.className='rt';tg.style.color='#e3b559';row.appendChild(tg)}tg.textContent=ti;tg.title='Finished '+qList(Object.keys(qs().d).map(k=>QDEF[k]&&QDEF[k].name).filter(Boolean))}
  else if(tg)tg.remove();
}
/* ---- NPCs in the hub: click / tap ---- */
function qNpcAt(wx,wy,rad){if(!inTown())return null;for(const n of QNPC)if(dist(n.x,n.y,wx,wy)<rad)return n;return null}
function qTalk(n){if(!started||P.dead>0)return;if(dist(P.x,P.y,n.x,n.y)>190){say('Walk up to '+n.n+' to talk.','#8d9aa2');return}qOpenDlg(n.k)}
function qLabels3(){ /* 3D overlay: names + marks (called from the 3D frame after the Potion Merchant label) */
  if(!inTown())return;
  for(const n of QNPC){
    const s=proj3(n.x,n.y,62);if(!s)continue;
    ctx.fillStyle='#000';ctx.fillText(n.n,s.x+1,s.y+1);ctx.fillStyle='#e3b559';ctx.fillText(n.n,s.x,s.y);
    const mk=qMark(n);if(mk){ctx.font='700 20px Figtree,system-ui,sans-serif';ctx.fillStyle='#000';ctx.fillText(mk,s.x+1,s.y-13);ctx.fillStyle='#ffd23a';ctx.fillText(mk,s.x,s.y-14);ctx.font='600 11px Figtree,system-ui,sans-serif'}
  }
}
function qDraw2(ox,oy){ /* 2D view figures (same simple style as the Potion Merchant) */
  for(const n of QNPC){
    const nx=n.x+ox,ny=n.y+oy,ren=n.k==='ren';
    ctx.fillStyle=ren?'#2f6b57':'#6a4a3a';ctx.fillRect(nx-6,ny-20,12,22);circle(nx,ny-26,7,'#e9c9a4');
    ctx.fillStyle=ren?'#d9b24a':'#3a3a3e';ctx.beginPath();ctx.moveTo(nx-10,ny-30);ctx.lineTo(nx,ny-44);ctx.lineTo(nx+10,ny-30);ctx.fill();
    if(ren){ctx.fillStyle='#6b4a2e';ctx.fillRect(nx+11,ny-40,2,44)}else{ctx.fillStyle='#6b4a2e';ctx.fillRect(nx-13,ny-8,2,18);ctx.fillStyle='#8a8f94';ctx.fillRect(nx-17,ny-12,10,6)}
    ctx.textAlign='center';ctx.fillStyle='#e3b559';ctx.fillText(n.n,nx,ny+22);
    const mk=qMark(n);if(mk){ctx.font='700 20px Figtree,system-ui,sans-serif';ctx.fillStyle='#ffd23a';ctx.fillText(mk,nx,ny-50);ctx.font='600 11px Figtree,system-ui,sans-serif'}
    ctx.fillStyle='#e8e0ca';
  }
}
/* ---- text helpers ---- */
const qB=t=>'<b>'+t+'</b>';
function qFill(d,s,t){ /* {next} {mons} {zones} {bosses} {boss} {n} {items} {smith} {giver} in a line of dialog */
  const rep={next:qB(W[d.next]?W[d.next].n:''),smith:qB(d.smith),giver:qB(d.giver)};
  if(s){
    if(s.mons){rep.mons=qList(qMons(d,s).map(qB));rep.zones=qList([...new Set(qZones(d,s))].map(qB));rep.n=s.n;rep.items=s.item?qPlu(s.item):''}
    if(s.zones)rep.zones=qList(qZones(d,s).map(qB));
    if(s.bosses)rep.bosses=qList(qBosses(d,s).map(qB));
    if(s.k==='boss')rep.boss=W[d.w].b[s.boss][0];
  }
  return t.replace(/\{(\w+)\}/g,(m,k)=>rep[k]!==undefined?rep[k]:m);
}
function qSay(d,s){
  if(s.say)return qFill(d,s,s.say);
  switch(s.k){
    case 'collect':return qFill(d,s,s.item?'Bring me <b>{n} {items}</b> from {mons} ({zones}).':'Slay <b>{n}</b> of the {mons} ({zones}).');
    case 'frags':return qFill(d,s,'Win '+(s.need?'any '+s.need+' of ':'')+'the '+(s.noun||'trophies')+' from {bosses}.');
    case 'boss':return qFill(d,s,'Slay <b>{boss}</b> and bring me the '+s.item+'.');
    case 'scout':return qFill(d,s,'Scout {zones}.');
  }
  return 'The price is set.';
}
const qCostTxt=c=>[c.ore?c.ore+' darksteel ore':'',c.coins?c.coins.toLocaleString()+' coins':''].filter(Boolean).join(' + ');
function qBtnLabel(d,a,s){
  if(s.btn)return s.btn;
  if(a.st>=d.steps.length)return d.fin||'Finish the quest';
  switch(s.k){
    case 'collect':return s.item?'Hand in '+s.n+' '+qPlu(s.item):'Report the hunt';
    case 'frags':return s.make?(s.verb||'Forge')+' the '+s.make:'Hand in the '+(s.noun||'trophies');
    case 'boss':return 'Hand over the '+s.item;
    case 'scout':return 'Report what you saw';
  }
  return s.make?(s.verb||'Make')+' the '+s.make:'Continue';
}
/* the rows of one step in the quest log: [text, done, right-hand text] */
function qRows(d,s,a,i){
  const cur=a.st===i+1,past=a.st>i+1,out=[];
  if(s.k==='collect'){
    const mons=qList(qMons(d,s)),zn=[...new Set(qZones(d,s))].join(' / ');
    out.push([(s.item?qPlu(s.item)+' · ':'Slay · ')+mons+' ('+zn+')',past,past?'done':cur?a.tk+'/'+s.n:'0/'+s.n])
  }else if(s.k==='frags'){
    if(s.bosses.length>qNeed(s))out.push(['Any '+qNeed(s)+' of '+s.bosses.length+' '+(s.noun||'trophies'),past,past?'done':cur?qBits(a.fr)+'/'+qNeed(s):''])
    s.bosses.forEach((b,j)=>out.push([s.items[j]+' · '+W[d.w].b[b][0],past||(cur&&!!(a.fr&(1<<j))),past?'used':(cur&&(a.fr&(1<<j)))?'held':'—']))
  }else if(s.k==='boss')out.push([s.item+' · '+W[d.w].b[s.boss][0],past||(cur&&!!a.sg),past?'done':(cur&&a.sg)?'held':'—']);
  else if(s.k==='scout')s.zones.forEach((z,j)=>out.push(['Scout '+W[d.w].z[z],past||(cur&&!!(a.fr&(1<<j))),past?'done':(cur&&(a.fr&(1<<j)))?'seen':'—']));
  if(s.cost||s.k==='pay')out.push([(s.make||'Fee')+' · '+qNm(d,s.to),past,past?'paid':qCostTxt(s.cost||{coins:0})]);
  return out;
}
/* ---- dialog ---- */
let QUI=null;
function qUi(){
  if(QUI)return QUI;
  const md=document.createElement('div');md.className='modal';md.id='quest';md.hidden=true;md.style.zIndex=11;
  md.innerHTML='<div class="card panel" style="gap:10px"><div class="bagtop"><h2 id="qT"></h2></div><div id="qB" style="font-size:13px;line-height:1.45"></div><div class="bagbtns" id="qX"></div></div>';
  $('worlds').parentNode.appendChild(md);
  md.addEventListener('click',e=>{if(e.target===md)qClose()});
  QUI={el:md,title:md.querySelector('#qT'),body:md.querySelector('#qB'),btns:md.querySelector('#qX'),npc:null};
  return QUI;
}
function qClose(){if(QUI)QUI.el.hidden=true}
function qOpenDlg(k){if(!started)return;const u=qUi();u.npc=k;qRender();u.el.hidden=false}
function qNear(k){const n=QNPC.find(z=>z.k===k);return !n||dist(P.x,P.y,n.x,n.y)<=220||(say('Step closer to '+n.n+'.','#8d9aa2'),false)}
function qRender(){
  const u=qUi(),k=u.npc,body=u.body,B=u.btns;
  body.innerHTML='';B.innerHTML='';
  const para=t=>{const e=document.createElement('p');e.style.margin='0 0 8px';e.innerHTML=t;body.appendChild(e)};
  const row=(t,ok,r)=>{const e=document.createElement('div');e.style.cssText='display:flex;justify-content:space-between;gap:10px;padding:2px 0;color:'+(ok?'#8ff0c4':'#e8e0ca');e.innerHTML='<span>'+(ok?'✓ ':'○ ')+t+'</span><span>'+(r||'')+'</span>';body.appendChild(e)};
  const btn=(label,fn,pri,dis)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(pri?' pri':'');b.textContent=label;b.disabled=!!dis;b.addEventListener('click',fn);B.appendChild(b)};
  const progress=(d,a)=>{if(a)d.steps.forEach((s,i)=>qRows(d,s,a,i).forEach(r=>row(r[0],r[1],r[2])))};
  const dd=QDEF[curWorld],act=qAny(),home=act&&act.w===curWorld?act:null; /* the NPCs of this hub talk about this world's quest */
  if(k){
    const g=(dd||QEND),who=k==='ren'?g.giver:g.smith;u.title.textContent=who;u.title.style.color='#e3b559';
    if(!dd){ /* a world without a quest of its own (Arena, last world) */
      para(k==='ren'?'There is no seal beyond this world. The gate has nothing more to ask of you, hero.':'The forge is quiet. The last seal is behind you.');
    }else if(qDone(dd.w)){
      para(k==='ren'?qFill(dd,null,dd.outro):'The seal is broken and the road is open. The forge is yours, hero.');
    }else if(!home){
      if(act){para('You already carry another quest: <b>'+QDEF[act.w].name+'</b> ('+W[act.w].n+'). Finish it first, or open the quest log (J).')}
      else if(k!=='ren')para('I only work for those '+qB(dd.giver)+' has chosen. Speak to '+dd.giver+' at the World Gate first.');
      else if(P.lvl<dd.minLv){para('The way to '+qB(W[dd.next].n)+' is sealed. Only a proven hero can break the seal. Come back when you are stronger.');row('Reach level '+dd.minLv,false,'you are Lv '+P.lvl)}
      else{
        para(qFill(dd,null,dd.intro));
        dd.steps.forEach(s=>para('• '+qSay(dd,s)));
        btn('Accept: '+dd.name,()=>{if(!qNear('ren'))return;if(qAny())return;qs().a={w:dd.w,st:1,tk:0,fr:0,sg:0};say('Quest accepted: '+dd.name+'.','#e3b559',7000);save();qHud();qRender()},true)}
    }else{
      const s=qStep(home),done=qStepDone(s,home);
      if(s.to===k){
        para(done?(s.k==='collect'||s.k==='frags'||s.k==='scout'?'Good. That is what I needed.':'Ready when you are.'):qSay(dd,s));
        progress(dd,home);
        const c=s.cost;if(done&&c){
          if(c.ore)row('Darksteel ore',P.ore>=c.ore,P.ore.toLocaleString()+' / '+c.ore);
          if(c.coins)row('Coins',P.coins>=c.coins,P.coins.toLocaleString()+' / '+c.coins.toLocaleString());
        }
        if(done)btn(qBtnLabel(dd,home,s),()=>qHandIn(),true,!!(c&&(P.ore<(c.ore||0)||P.coins<(c.coins||0))));
      }else{
        para(done?'Not me. Go to '+qB(qNm(dd,s.to))+' with this.':'Not yet. '+qSay(dd,s));
        progress(dd,home);
      }
    }
  }else{ /* quest log */
    u.title.textContent='Quest log';u.title.style.color='#e3b559';
    const d=qCur(),a=qAny();
    if(!d)para('No quest in this world. Finished: <b>'+Object.keys(qs().d).length+'/'+QLAST+'</b>.');
    else{
      para('<b>'+d.name+'</b> · '+W[d.w].n+' → '+W[d.next].n);
      if(a)progress(d,a);
      else if(qDone(d.w))para('Finished. The World Gate to <b>'+W[d.next].n+'</b> is open.');
      else para(P.lvl>=d.minLv?'Speak to <b>'+d.giver+'</b> at the World Gate in the hub of '+W[d.w].n+'.':'Reach level '+d.minLv+', then speak to <b>'+d.giver+'</b> at the World Gate.');
      if(a){const s=qStep(a);para('<small style="color:#8d9aa2">'+(qStepDone(s,a)?'Next: speak to '+qNm(d,s.to)+'.':qSay(d,s).replace(/<[^>]+>/g,''))+'</small>')}
      const nxt=[...Array(W.length).keys()].find(i=>i>1&&!worldOpen(i));
      if(nxt)para('<small style="color:#8d9aa2">Next sealed world: '+W[nxt].n+'. Quests finished: '+Object.keys(qs().d).length+'/'+QLAST+'.</small>');
    }
  }
  btn('Close',qClose);
}
function qHandIn(){
  const a=qAny();if(!a||curWorld!==a.w)return;
  const d=QDEF[a.w],s=qStep(a);if(!s||!qNear(s.to)||!qStepDone(s,a))return;
  const c=s.cost;
  if(c){
    if(P.ore<(c.ore||0)||P.coins<(c.coins||0))return;
    P.ore-=c.ore||0;P.coins-=c.coins||0;
    ring(P.x,P.y,110,'#ffb04a');spark(P.x,P.y,'#ffb04a',30,220,.8,3,100);
    bagLog((s.make?'Made the '+s.make:'Paid')+' ('+(c.ore?'−'+c.ore+' ore':'')+(c.ore&&c.coins?', ':'')+(c.coins?'−'+c.coins.toLocaleString()+' coins':'')+')','#e3b559');
    refreshCurrencyUi();
  }
  if(a.st>=d.steps.length){qComplete();return}
  a.st++;a.tk=0;a.fr=0;a.sg=0;
  const ns=qStep(a);say('Next: '+qSay(d,ns).replace(/<[^>]+>/g,''),'#e3b559',9000);
  save();qHud();qRender();
}
function qComplete(){
  const q=qs(),a=q.a,d=QDEF[a.w],nx=W[d.next];
  q.d[a.w]=1;q.a=null;q.t=1;
  P.coins+=d.rCoins;P.ore+=d.rOre;lootIcon('c','&#9679;',d.rCoins,'#e3b559');lootIcon('o','&#9670;',d.rOre,'#7fe0ee');
  bagLog('+'+d.rCoins.toLocaleString()+' coins, +'+d.rOre+' darksteel ore (quest)','#e3b559');
  const g=GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(g,a.w,.9,Math.max(1,rollRarity()))); /* one piece, Rare or better */
  giveEgg(null);
  ring(P.x,P.y,120,'#ffffff');ring(P.x,P.y,80,nx.acc);spark(P.x,P.y,'#ffffff',40,260,1,3.4,110);
  say(d.name+' is complete! '+nx.n+' is open. You earned the title '+d.title+'.','#e3b559',10000);
  gainExp(Math.round(expNext()*.5));
  save();qHud();qRender();
}
/* ---- admin / testing helpers (chat commands /questskip, /questdone in 09_chat_ui.js): ignore level, distance, costs and drops ---- */
function qDevFill(a){const s=qStep(a);if(s.k==='collect')a.tk=s.n;else if(s.k==='frags')a.fr=(1<<s.bosses.length)-1;else if(s.k==='scout')a.fr=(1<<s.zones.length)-1;else if(s.k==='boss')a.sg=1}
function qDevSkip(fillOnly){
  let a=qAny();
  if(!a){ /* no quest in progress: start this world's quest (no level check) */
    const d=QDEF[curWorld];if(!d){say('No quest in this world.','#d9503f');return}
    if(qDone(d.w)){say(d.name+' is already finished.','#8d9aa2');return}
    a=qs().a={w:d.w,st:1,tk:0,fr:0,sg:0};say('[test] Started '+d.name+'.','#e3b559');
  }
  const d=QDEF[a.w],s=qStep(a);
  qDevFill(a);
  if(fillOnly){say('[test] Step '+a.st+'/'+d.steps.length+' filled: hand it in to '+qNm(d,s.to)+'.','#e3b559')}
  else if(a.st>=d.steps.length){say('[test] Finishing '+d.name+'.','#e3b559');qComplete();return}
  else{a.st++;a.tk=0;a.fr=0;a.sg=0;say('[test] Step skipped. Now: '+qSay(d,qStep(a)).replace(/<[^>]+>/g,''),'#e3b559',8000)}
  save();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
function qDevDone(arg){ /* /questdone [n|all]: quests 1..n finished without rewards (n = this world by default), so worlds up to n+1 open */
  const n=arg==='all'?QLAST:clamp((arg===undefined?curWorld:parseInt(arg,10))|0,0,QLAST),q=qs();
  for(let w=1;w<=n;w++)q.d[w]=1;
  if(q.a&&q.d[q.a.w])q.a=null;
  if(n>0)q.t=1;
  save();qHud();if(QUI&&!QUI.el.hidden)qRender();
  say('[test] Quests 1-'+n+' marked finished'+(n<QLAST?' (World '+(n+1)+' is open)':' (every world is open)')+'.','#e3b559');
}
