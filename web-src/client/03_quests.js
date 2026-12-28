/* ---------- QUESTS (v5_385): one seal quest per world, World 1 -> 14 (each one opens the next world) ----------
   The quest of world N has to be finished before world N+1 can be entered (World Gate, G). Quest N is given in the hub of world N by that world's
   Gatekeeper (key 'ren') and, when a step needs one, its Smith (key 'hua'); the NPC names change per world, the two spots in the hub do not.
   Every quest is a list of STEPS (QDEF[w].steps). A step is one of
     collect  kill monsters of the listed types (mons = indexes into W[w].m); each kill drops the quest item with chance p (no item = every kill counts: a slaying)
     frags    win trophies from bosses (bosses = indexes into W[w].b; fixed and random-wave bosses both count); need = how many of them are enough
     boss     slay one named boss (boss = index into W[w].b) - its item drops only while this step is the active one
     scout    walk into zones (zones = indexes into W[w].z); need = how many
     pay      pay a fee (cost) to the NPC, nothing to hunt
   v5_401 LEVEL RULE: every monster a quest asks you to kill must be at least the quest's level (minLv): the collect / hunt lists use monster types whose whole level range is >= minLv, and a boss only counts when its own level is >= minLv (the log shows "Lv N+").
   v5_394 NEW KINDS. Counters (a.tk, count while the step is the active one, in the quest's world): mine n = ore veins mined, egg n = Pet Eggs caught (boss drops),
     hatch n = eggs hatched in the Pet Nest (sp:1 = only eggs that hatch a special pet). Live checks (no counter: the hand-in looks at what you own / wear right now):
     pet cls = own a special pet (not a Chicken) of class cls or better (0 F .. 6 S), forge lv n = n gear slots tempered to +lv or more (Blade / Robe count),
     gear n r g lv = n worn pieces of rarity r (0 Common .. 3 Legendary) or better, grade g (= world number) or better, forge lv or better.
   v5_590 RAID STEPS: rift n = clear n Rift raids, dng n = clear n Dungeon raids (counters in a.tk). A raid counts when its boss level is at least the quest's boss level (qBossLo, "Lv N+") and you were rewarded in it (the boss fell).
     They are added to the seal quests of worlds 2-14 by qAddRaidSteps (table QRAID: [rifts, dungeons] per world), as the steps just before the final boss. Change the table to change the requirements.
   When a step is complete the NPC named in `to` ('ren' | 'hua') takes it (hand-in button); an optional cost {ore,coins} is paid there (the forge / the toll).
   The LAST step's hand-in finishes the quest: reward, next world opens, title.
   State: P.q = {d:{worldNo:1}, a:{w,st,tk,fr,sg}|null, t:0|1}, saved as "q" (client side like every other rule here).
     a.st = number of the step in progress (1-based)   a.tk = counter (collect)   a.fr = bit mask (frags / scout)   a.sg = 1 boss slain   P.q.t = a title was earned
   Quest items are counters (no bag slots, cannot be traded or sold). Drops are credited by rewardKill(), so everyone who hit the monster gets them. */
const QUEST_STRICT=false,QV=2;
const QCNT={collect:1,mine:1,egg:1,hatch:1,hunt:1,rift:1,dng:1}; /* v5_394 kinds that count up in a.tk */
const QSTATE={pet:1,forge:1,gear:1};          /* v5_394 kinds checked live against the hero (a.dv = 1 only by the /questskip test command) */
const QDEF={};
const SDEF={}; /* v5_392 story chains per world, filled in 03_quests_story.js */
const qCoins=(w,m)=>Math.round((2+2*(W[w].lo+.6*(W[w].hi-W[w].lo)))*80*m/500)*500; /* about 80 kills of coin drops at the level where the quest starts, times m */
const qOre=(w,m)=>Math.round((16+4*w)*m);
const qRewPots=d=>d.sq?(d.last?{hp:10,qi:10,ck:2}:{hp:5,qi:5,ck:1}):{hp:20,qi:20,ck:3}; /* v5_417 potions + Fried Chicken paid with every quest */
const qGivePots=d=>{const r=qRewPots(d);for(const k of ['hp','qi','ck'])addPot(k,r[k])};
const qc=(w,om,cm)=>({ore:qOre(w,om),coins:qCoins(w,cm)});
function Q(w,o){const b=W[w];QDEF[w]=Object.assign({w,next:w+1,minLv:Math.min(MAXLV,b.lo+Math.round(.6*(b.hi-b.lo))),rCoins:qCoins(w,.6)*10,rOre:(6+4*w)*10},o)}
Q(1,{tag:'Hollow Seal',name:'The Hollow Seal',giver:'Gatewarden Ren',smith:'Forgemaster Hua',title:'Sealbreaker',fin:'Break the seal',
 intro:'The Gate Key-Stone woke the old arch, but the Hollow Emperor’s seal still binds the Gate of Destiny, the World Gate to {next}. I can break the seal, but not alone.',
 outro:'The Hollow Seal is broken, hero. The way to {next} is open. Walk through the gate whenever you are ready.',
 talk:[['Gatewarden Ren','“The Gate Key-Stone woke the old arch, but the Hollow Emperor’s seal still binds the Gate of Destiny, the World Gate to {next}. I can break the seal, but not alone.”'],['Hero','“What do you need?”'],['Gatewarden Ren','“Strength that can hold these roads, the three fragments of the seal, and the Emperor himself. We begin with the roads.”']],
 steps:[
  {k:'collect',mons:[6],n:15,p:.3,item:'Road Token',to:'ren',done:[['Hero','“The roads are clear. Here are the Road Tokens.”'],['Gatewarden Ren','“The roads are ours again. Now the seal itself: its three fragments are held by the lords of this land. Forgemaster Hua will forge them into a key.”']],say:'With their king fallen, the {mons} of {zones} have claimed the high roads of his land. Prove you can hold them: bring me <b>{n} {items}</b>.'},
  {k:'frags',bosses:[0,1,2],noun:'fragments',items:['Mist Fang','Rho’s Seal','Gor’s Stone Heart'],to:'hua',cost:qc(1,1,1),make:'Hollow Key',verb:'Forge',done:[['Hero','“I have the three fragments.”'],['Forgemaster Hua','“Mist Fang, Rho’s Seal and Gor’s Stone Heart. Give me a moment at the anvil... There. The Hollow Key. It will carry you as far as the Emperor, and no further.”']],say:'Now the seal itself. Its three fragments are held by the three lords of this land: {bosses}. Hunt them (watch the minimap), even Rho, whose fragment is not the Key-Stone you already took, and take the fragments to {smith} at the Lotus Forge.'},
  {k:'boss',boss:3,item:'Emperor’s Sigil',to:'ren',done:[['Hero','“The Hollow Emperor has fallen. I have his sigil.”'],['Gatewarden Ren','“Then the seal is broken, hero. The way to {next} is open. Walk through the gate whenever you are ready.”']],say:'The key is forged. Cross to the far rim and slay <b>{boss}</b>. A Rift party of up to five is wise.'}]});
Q(2,{tag:'Warlord’s Tithe',name:'The Warlord’s Tithe',giver:'Marshal Kessa',smith:'Armorer Brann',title:'Tithebreaker',fin:'Claim the road',
 intro:'The warlords of this land keep the road to {next} shut and charge a tithe in blood. Break their hold and I will open it.',
 outro:'The tithe is paid in full and the warlords are broken. The road to {next} lies open.',
 talk:[['Marshal Kessa','“The Gate Warden sent word that you were coming. The Gate of Destiny stands awake in the pass, but the warlords of this land keep the road to {next} shut and charge a tithe in blood from anyone who tries to use it.”'],['Hero','“What do they charge?”'],['Marshal Kessa','“Whatever they please: coin, a cart, a son for their warbands. No one has ever paid it twice and walked away.”'],['Hero','“Then I will not pay it. How do we break their hold?”'],['Marshal Kessa','“Not with one blow. We learn where their camps stand, we make a banner they must respect, we humble their captains, and then we take the Regent’s crown. We begin with the camps.”']],
 steps:[
  {k:'scout',zones:[2,3,4],to:'ren',done:[['Hero','“I have scouted the war camps on Warlord Road, in the Scarlet Marsh and across the Ironbone Fields.”'],['Marshal Kessa','“Three camps, three captains, and a Regent behind them all. Good. Armorer Brann can sew captured banners into a Truce Standard that the warlords must respect. Bring him the banners from the Rime Wraiths and Siege Golems that carry them.”']],say:'Before we strike, I need eyes on the war camps. Scout {zones}, then report to me.'},
  {k:'collect',mons:[6,7],n:24,p:.3,item:'Warband Banner',to:'hua',cost:qc(2,0,.5),make:'Truce Standard',verb:'Stitch',done:[['Hero','“I have the Warband Banners.”'],['Armorer Brann','“Torn, bloodied, and sewn in three colours of thread. Give me a moment at the table... There. A Truce Standard. Any warlord who sees it must hear you out, or answer to every banner that has ever fallen. Carry it to the captains.”']],say:'Armorer Brann sews captured banners into a standard the warlords must respect. Tear <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'frags',bosses:[0,1,2],need:2,noun:'trophies',items:['Rustfang’s Pelt','Vask’s Warhorn','Matriarch’s Hide'],to:'ren',done:[['Hero','“The warlords have bent the knee. I have their trophies.”'],['Marshal Kessa','“Their captains have bowed, and their warbands will not move without them. Only the Crimson Regent remains, on the far rim. He will not bow. Prepare yourself, and take a party if you can.”']],say:'Three warlords hold the road. Humble any two of them: {bosses}.'},
  {k:'boss',boss:3,item:'Regent’s Crown',to:'ren',done:[['Hero','“The Crimson Regent has fallen. I have his crown.”'],['Marshal Kessa','“Then the tithe is paid in full, and not by us. The warlords are broken, and the road to {next} lies open. The Gate Warden is waiting for you at the pass.”'],['Gate Warden','“You entered this kingdom without a name, a title, or allies. You leave it knowing that strength is not measured only by what you can endure, but by what you choose to do for others.”'],['Hero','“I still do not know who I am. But I have learned that even a stranger can make a difference.”'],['Gate Warden','“Then step through. {next} awaits beyond the gate, and beyond it a kingdom at war.”']],say:'Only the Regent is left. Take his crown from <b>{boss}</b> on the far rim.'}]});
Q(3,{tag:'The Falling Star',name:'The Falling Star',giver:'Astromancer Lyra',smith:'Starsmith Oren',title:'Starcatcher',fin:'Call down the star bridge',minLv:150,
 intro:'The war has shattered the old sky-roads above the ruined fortress, and nothing can cross to {next} on them. A bridge of fallen starlight could carry you over, but it needs gathering.',
 talk:[['Astromancer Lyra','“The Fortress Commander sent word before the line fell. You protected the survivors, and that is why I will help you: the war shattered every sky-road above this realm.”'],['Hero','“Then how do I reach the next world?”'],['Astromancer Lyra','“A bridge of fallen starlight can be called down, if it is gathered. Starsmith Oren will grind the shards into a compass; the guardians’ relics and the Empress’s diadem will anchor it.”']],
 outro:'The star bridge burns bright. {next} awaits beyond it.',
 steps:[
  {k:'collect',mons:[7,8],n:60,p:.25,item:'Star Shard',to:'hua',cost:qc(3,1,0),make:'Star Compass',verb:'Forge',say:'Starsmith Oren can grind <b>{n} {items}</b> into a compass that finds the bridge. The shards fall from {mons} ({zones}).'},
  {k:'scout',zones:[5,6,7],to:'ren',say:'Walk the compass across the sky-roads of {zones} and let it taste the starlight.'},
  {k:'frags',bosses:[0,1,2],noun:'relics',items:['Moonfang’s Tooth','Lotus Blade Shard','Cairn-Eater’s Core'],to:'ren',say:'The bridge needs three anchors, one from each guardian: {bosses}.'},
  {k:'boss',boss:3,item:'Empress’s Diadem',to:'ren',say:'Last, the keystone: the diadem of <b>{boss}</b>.',done:[['Hero','“The Empress’s diadem. The bridge has its keystone.”'],['Astromancer Lyra','“Then the starlight will hold. Walk across, and {next} will be waiting. Carry what the war taught you.”']]}]});
Q(4,{tag:'Cooling the Throne',name:'The Cooling of the Throne',giver:'Cinderwarden Vex',smith:'Slagwright Dovan',title:'Flamequencher',fin:'Quench the gate',minLv:200,
 intro:'The city’s gates are open and the people are in the streets, but the Ember Sovereign still keeps the road to {next} molten shut. I can quench it, but the Throne demands payment first.',
 talk:[['Cinderwarden Vex','“The Valley Marshal says the city has opened its gates. Good. But the road beyond the city runs through the Throne, and the Ember Sovereign still keeps it molten.”'],['Hero','“Then the people are free, but the road is not.”'],['Cinderwarden Vex','“The Throne sells passage, not mercy. We pay its toll, cast a plug to cool the road, and take the Sovereign’s crown so no ruler sits there again.”']],
 outro:'The gate hisses and cools. {next} is open.',
 steps:[
  {k:'pay',to:'ren',cost:qc(4,0,1),make:'Ember Writ',btn:'Pay the Throne’s toll',say:'The Ember Throne sells passage, not mercy. Pay the toll at my table.'},
  {k:'collect',mons:[7,8],n:56,p:.4,item:'Slag Core',to:'hua',say:'Dovan needs slag cores to cast a cooling plug: <b>{n} {items}</b> from {mons} ({zones}).'},
  {k:'boss',boss:1,item:'Orrin’s Anvil',to:'hua',say:'The plug will not set without the anvil of <b>{boss}</b>. Bring it to Dovan.'},
  {k:'boss',boss:3,item:'Sovereign’s Crown',to:'ren',say:'Now cool the heart of it. Slay <b>{boss}</b> and bring the crown to me.',done:[['Hero','“The Sovereign’s crown. No ruler will sit on that throne again.”'],['Cinderwarden Vex','“Then the gate cools, and the road to {next} is open. The people will decide what to build in the valley behind you. Go, and carry what you have learned.”']]}]});
Q(5,{tag:'Nine Heavens Trial',name:'The Trial of Nine Heavens',giver:'Keeper Yun',smith:'Celestial Artisan Mei',title:'Heaven’s Chosen',fin:'Pass the trial',
 intro:'To leave the Sanctum for {next} you must pass the Trial of Nine Heavens. Each heaven tests a different thing.',
 outro:'The nine heavens have judged you worthy. {next} opens its gates.',
 talk:[['Keeper Yun','“The High Commander sent word ahead. The armies held, and the way to {next} is the only road left. But the Sanctum lets no one pass for free: nine heavens stand between you and the gate, and each one judges something different.”'],['Hero','“I held a line while others fell back. What more can the heavens ask of me?”'],['Keeper Yun','“Not what you did. What you are. Humility first, then strength, then endurance, and last the Eternal Emperor himself, who sits on the throne of the ninth heaven. Begin with the first.”']],
 steps:[
  {k:'scout',zones:[1,3,5],to:'ren',done:[['Hero','“I walked the Jade Terraces, the Gilded Lake and the Thunder Spire. From up there the armies looked like a handful of sparks.”'],['Keeper Yun','“That is the first heaven. Those who pass it stop thinking of themselves as the center of the war. The second asks for strength, and strength cannot be borrowed. Win a sigil from each of the three guardians, and Mei will forge them into a key.”']],say:'The first heaven is humility: walk {zones} and see how small you are.'},
  {k:'frags',bosses:[0,1,2],noun:'sigils',items:['Cloudfang Pearl','Warden’s Lantern','Colossus Heart'],to:'hua',cost:qc(5,1,1),make:'Heaven Key',verb:'Forge',done:[['Hero','“The Cloudfang Pearl, the Warden’s Lantern and the Colossus Heart. All three guardians have fallen.”'],['Celestial Artisan Mei','“Heavy things, all of them. Give me a moment at the anvil... There. The Heaven Key. It will open the doors of the first eight heavens. The ninth opens only for one who has earned it. Keeper Yun will tell you what the third heaven asks.”']],say:'The second heaven is strength. Win a sigil from each guardian ({bosses}) and Mei will forge them into a key.'},
  {k:'collect',mons:[6,7],n:35,to:'ren',done:[['Hero','“Thirty-five slain, and I did not stop to rest.”'],['Keeper Yun','“Endurance is the third heaven: to keep walking after the glory has faded. You have it. Lady Victory has been watching, so do not let her see you hesitate now. Only the last heaven remains, and its keeper does not bargain. The Eternal Emperor waits upon his throne. Bring a party, and bring me his seal.”']],say:'The third heaven is endurance. Slay <b>{n}</b> of the {mons} ({zones}) without stopping to rest on your laurels.'},
  {k:'boss',boss:3,item:'Eternal Seal',to:'ren',done:[['Hero','“The Eternal Emperor has fallen. I have his seal.”'],['Keeper Yun','“Then the nine heavens have judged you, and found you worthy.”'],['Lady Victory','“I told you I would be watching, hero. Few have stood where you stand now. Remember that the line you held was never held by you alone.”'],['Keeper Yun','“The gate of the Sanctum is open, and {next} awaits you. Carry what this war has taught you: courage is not the absence of fear, and a line holds because people stand together.”'],['Hero','“I will carry it with me.”'],['Keeper Yun','“Then go, and go well.”']],say:'The last heaven is the Emperor himself: <b>{boss}</b>. Bring me his seal.'}]});
Q(6,{tag:'The Drowned Tide',name:'The Drowned Tide',giver:'Harbormaster Coralie',smith:'Shellwright Tam',title:'Tidecaller',fin:'Turn the tide',
 intro:'The tide has swallowed the road to {next}. Turn it, and the harbor can sail again.',
 outro:'The tide turns and the road rises from the sea. {next} is open.',
 steps:[
  {k:'collect',mons:[6,7],n:40,p:.35,item:'Tide Pearl',to:'ren',say:'The sea answers to pearls. Take <b>{n} {items}</b> from the {mons} ({zones}).'},
  {k:'frags',bosses:[0,1,2],need:2,noun:'trophies',items:['Brinefang’s Tooth','Admiral’s Compass','Reef Heart'],to:'ren',say:'Any two of the three tide-lords will do: {bosses}.'},
  {k:'pay',to:'hua',cost:qc(6,1,0),make:'Tide Charm',verb:'Craft',btn:'Have Tam craft the Tide Charm',say:'Shellwright Tam crafts the charm from your pearls and trophies. Bring him the ore it needs.'},
  {k:'boss',boss:3,item:'Tidal Crown',to:'ren',say:'Wear the charm and break the heart of the storm: slay <b>{boss}</b>.'}]});
Q(7,{tag:'The Withering Gate',name:'The Withering Gate',giver:'Warden Sylva',smith:'Barkwright Moss',title:'Greenwarden',fin:'Heal the gate',
 intro:'The gate to {next} has withered and will not open. Something has poisoned its roots.',
 outro:'New leaves unfurl on the gate. The way to {next} is open.',
 steps:[
  {k:'boss',boss:0,item:'Thornfang’s Heartseed',to:'ren',say:'The poison began with <b>{boss}</b>. Take the heartseed from it.'},
  {k:'collect',mons:[6,7],n:26,p:.4,item:'Spore Sac',to:'hua',say:'Moss brews a cure from spores. Bring <b>{n} {items}</b> from {mons} ({zones}).'},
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
  {k:'collect',mons:[6,7],n:45,p:.3,item:'Moon Relic',to:'ren',say:'The rite starts with relics. Gather <b>{n} {items}</b> from the {mons} ({zones}).'},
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
  {k:'collect',mons:[6,7,8],n:50,p:.3,item:'Mirror Shard',to:'hua',cost:qc(11,1,0),make:'Mirror Key',verb:'Cast',say:'Vey casts a mirror-key from <b>{n} {items}</b>. The shards break off the {mons} ({zones}).'},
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
const qBase=w=>QDEF[w]||(SDEF[w]&&SDEF[w].npc)||QEND; /* v5_392 whose NPCs stand in the hub of world w (World 15 has a story chain but no seal quest) */
const QNPC=[{k:'ren',x:C-225,y:C+165,get n(){const d=qCur();return(d&&d.w===curWorld&&d.giver)||qBase(curWorld).giver}},{k:'hua',x:C+185,y:C+155,get n(){return qBase(curWorld).smith}}]; /* hub-local (-225,165) in front of the World Gate, (185,155) beside the anvil; keep equal to SOL3 / SOL2 below and the figures in web/models3d.js */
const qs=()=>{const q=P.q||(P.q={d:{},a:null,t:0});if(!q.s)q.s={};if(!q.si)q.si=[];return q};
const qa=w=>{const q=qs();return q.a&&q.a.w===w?q.a:null};
const qDone=w=>!!qs().d[w];
const qBits=n=>{let c=0;for(;n;n>>=1)c+=n&1;return c};
const qAny=()=>qs().a; /* the quest in progress (any world) */
const qCur=()=>{const a=qAny();return a?qDef(a):(qNextDef(curWorld)||QDEF[curWorld]||(SDEF[curWorld]&&SDEF[curWorld].q[SDEF[curWorld].q.length-1])||null)}; /* the quest the tracker / log talks about */
const qDef=a=>a.sq?SDEF[a.w].q[a.sq-1]:QDEF[a.w]; /* v5_392 the quest def of the quest in progress: a story quest (a.sq>0) or the world's seal quest */
const qSN=w=>qs().s[w]|0;                          /* story quests finished in world w */
const qChainDone=w=>!SDEF[w]||qSN(w)>=SDEF[w].q.length;
const qDDone=d=>d.sq?qSN(d.w)>=d.sq:qDone(d.w);
function qNextDef(w){ /* the quest the Gatekeeper of world w offers next: the next story quest, then the seal quest; null = nothing left */
  const sd=SDEF[w],i=qSN(w);if(sd&&i<sd.q.length)return sd.q[i];
  const d=QDEF[w];return d&&!qDone(w)?d:null;
}
const qStep=a=>qDef(a).steps[a.st-1];
const qPlu=s=>/s$/.test(s)?s:s+'s';
const qList=a=>a.length<2?a.join(''):a.slice(0,-1).join(', ')+' and '+a[a.length-1];
const qNeed=s=>s.k==='frags'?(s.need||s.bosses.length):s.k==='scout'?(s.need||s.zones.length):0;
/* v5_394 live progress of the new state kinds: [have, need] */
function qPetBest(){let b=-1;const o=petsObj();for(const k in o)if(o[k]>0){const p=petParse(k);if(p.s>0&&p.c>b)b=p.c}return b}
function qLive(s){
  if(s.k==='pet')return [qPetBest()+1,s.cls+1];
  let n=0;
  for(const g of GEAR){const o=P.gear[g.k];
    if(s.k==='forge'){const lv=g.core?P[g.core]|0:(o.g>0?o.lv|0:0);if(lv>=s.lv)n++}
    else if(o.g>0&&o.r>=(s.r|0)&&o.g>=(s.g|0)&&(o.lv|0)>=(s.lv|0))n++}
  return [Math.min(n,s.n),s.n];
}
const qMons=(d,s)=>s.mons.map(i=>W[d.w].m[i]),qZones=(d,s)=>(s.zones||s.mons).map(i=>W[d.w].z[i]),qBosses=(d,s)=>s.bosses.map(i=>W[d.w].b[i][0]);
/* v5_561 QUEST BOSS LEVEL RANGE: a quest boss must be between qBossLo(d) and the world's top level, never only the top level. It is the quest's level, but at least 20 levels below the world's top (World 3: Lv 130-150, not 150+; World 4: 180-200). The player's own level to start the quest (minLv) is unchanged. */
const qBossLo=d=>Math.max(W[d.w].lo,Math.min(d.minLv,W[d.w].hi-20));
const qBossTxt=d=>qBossLo(d)>=W[d.w].hi?'Lv '+W[d.w].hi:'Lv '+qBossLo(d)+'-'+W[d.w].hi;
/* v5_590 raid requirements of the seal quests: world -> [Rift raids, Dungeon raids] to clear. Early worlds ask for a Rift only (Dungeons need a big raid party and have 1 ticket a day),
   Dungeons start at World 6, the late worlds ask for 3 Rifts and 1-2 Dungeons. The steps go in just before the final boss step. */
const QRAID={2:[1,0],3:[1,0],4:[1,0],5:[2,0],6:[2,1],7:[2,1],8:[2,1],9:[2,1],10:[3,1],11:[3,1],12:[3,1],13:[3,2],14:[3,2]};
function qAddRaidSteps(){
  for(const k in QRAID){const d=QDEF[k|0];if(!d||d.rqN)continue;const r=QRAID[k],lo=qBossLo(d),add=[];
    if(r[0])add.push({k:'rift',n:r[0],to:'ren',say:'Raid the Rifts: clear <b>'+r[0]+' Rift raid'+(r[0]>1?'s':'')+'</b> whose boss is <b>Lv '+lo+'</b> or higher (Menu > Raids), then report back. A Rift costs 1 Rift Ticket.'});
    if(r[1])add.push({k:'dng',n:r[1],to:'ren',say:'Break a Dungeon: clear <b>'+r[1]+' Dungeon raid'+(r[1]>1?'s':'')+'</b> whose boss is <b>Lv '+lo+'</b> or higher (Menu > Raids, a big raid party), then report back. A Dungeon costs 1 Dungeon Ticket.'});
    d.steps.splice(d.steps.length-1,0,...add);d.rqN=add.length}
}
qAddRaidSteps();
const qNm=(d,k)=>k==='ren'?d.giver:d.smith;
function qStepDone(s,a){switch(s.k){case 'collect':case 'mine':case 'egg':case 'hatch':case 'rift':case 'dng':return a.tk>=s.n;case 'hunt':return a.tk>=s.n&&(a.tk2|0)>=s.m;case 'frags':case 'scout':return qBits(a.fr)>=qNeed(s);case 'boss':return !!a.sg;case 'pet':case 'forge':case 'gear':{if(a.dv)return true;const l=qLive(s);return l[0]>=l[1]}default:return true}}
const qTitle=()=>{let t='';for(let w=1;w<=QLAST+1;w++){const d=QDEF[w],sd=SDEF[w];if(d&&qDone(w))t=d.title;else if(sd&&qChainDone(w))t=sd.title}return t}; /* v5_392 chapter titles count too */
function qSave(){const q=qs();return {v:QV,w3:1,w4:1,w6s:1,rq:1,d:q.d,a:q.a,t:q.t,s:q.s,si:q.si}}
const qChainDoneIn=(q,w)=>!SDEF[w]||(q.s[w]|0)>=SDEF[w].q.length;
function qLoad(s){
  const o=s&&s.q,q={d:{},a:null,t:0,s:{},si:[]};
  if(o&&typeof o==='object'){
    if(!o.w3){ /* v5_424 World 3 got a new first quest (Arrival in the War-Torn Kingdom): an old save's story quests 1-3 are now 2-4, and a quest in progress moves with them */
      if(o.s&&typeof o.s==='object'&&(o.s[3]|0)>0)o.s[3]=(o.s[3]|0)+1;
      if(o.a&&typeof o.a==='object'&&(o.a.w|0)===3&&(o.a.sq|0)>0){o.a.sq=(o.a.sq|0)+1;o.a.st=1;o.a.tk=0;o.a.tk2=0;o.a.fr=0;o.a.sg=0}
    }
    if(!o.w4){ /* v5_425 World 4 got a new first quest too (A Kingdom Without Choice): the old story quests 1-4 are now 2-5, two of their story items were renamed */
      if(o.s&&typeof o.s==='object'&&(o.s[4]|0)>0)o.s[4]=(o.s[4]|0)+1;
      if(o.a&&typeof o.a==='object'&&(o.a.w|0)===4&&(o.a.sq|0)>0){o.a.sq=(o.a.sq|0)+1;o.a.st=1;o.a.tk=0;o.a.tk2=0;o.a.fr=0;o.a.sg=0}
      if(Array.isArray(o.si)){const rn={'Burned Banner':'Broken Shackle','Shieldmate’s Token':'Neighbour’s Token'};o.si=o.si.map(x=>rn[x]||x)}
    }
    if(!o.w6s){ /* v5_437 Worlds 6-15 got four side quests, one in each gap between their five hub quests (order: hub 1, side 1, hub 2, side 2 ...): hub quest c is now story quest 2c-1, so an old count of c finished quests becomes 2c-1, and a quest in progress moves with its hub quest and restarts at its first task */
      for(let w=6;w<=15;w++){
        if(o.s&&typeof o.s==='object'&&(o.s[w]|0)>0)o.s[w]=2*(o.s[w]|0)-1;
        if(o.a&&typeof o.a==='object'&&(o.a.w|0)===w&&(o.a.sq|0)>0){o.a.sq=2*(o.a.sq|0)-1;o.a.st=1;o.a.tk=0;o.a.tk2=0;o.a.fr=0;o.a.sg=0}
      }
    }
    if(o.d&&typeof o.d==='object')for(const k in o.d){const w=k|0;if(QDEF[w]&&o.d[k])q.d[w]=1}
    if(o.s&&typeof o.s==='object')for(const k in o.s){const w=k|0;if(SDEF[w])q.s[w]=clamp(o.s[k]|0,0,SDEF[w].q.length)} /* v5_392 story quests finished per world */
    if(Array.isArray(o.si)){const kn=new Set();for(const w in SDEF)for(const d of SDEF[w].q)kn.add(d.item);q.si=o.si.filter(x=>typeof x==='string'&&kn.has(x)).slice(0,200)} /* v5_412 only items a story quest still gives */
    if(o.a&&typeof o.a==='object'){
      const w=o.a.w|0,sq=o.a.sq|0,d=sq?(SDEF[w]&&SDEF[w].q[sq-1]):QDEF[w];
      if(d&&!(sq?(q.s[w]|0)>=sq:q.d[w])&&(sq||qChainDoneIn(q,w))){
        let st=o.a.st|0,sg=o.a.sg?1:0;
        if(!sq&&o.v!==QV&&w===1&&st===4){st=3;sg=1} /* v5_384 saves: stage 4 = Emperor's Sigil in hand = the last step done */
        if(!sq&&!o.rq&&d.rqN&&st===d.steps.length-d.rqN)st=d.steps.length; /* v5_590 a save from before the raid steps: a hero on the final boss step stays on it (the raid steps were inserted before it) */
        st=clamp(st,1,d.steps.length);const sp=d.steps[st-1];
        q.a={w,sq,st,tk:QCNT[sp.k]?clamp(o.a.tk|0,0,sp.n):0,tk2:sp.k==='hunt'?clamp(o.a.tk2|0,0,sp.m):0,fr:(sp.k==='frags'||sp.k==='scout')?clamp(o.a.fr|0,0,(1<<(sp.k==='frags'?sp.bosses.length:sp.zones.length))-1):0,sg:sp.k==='boss'?sg:0};
      }
    }
    q.t=o.t?1:0;
  }
  if(!o||o.v!==QV){ /* a save from before the quests (all of them), or from v5_384 (only World 1's quest existed): heroes who already reached the next world (or outgrew this one) keep their access */
    const wi0=(s&&s.wv!==2&&(s.wi|0)<=10)?(s.wi|0)+1:((s&&s.wi)|0),lv=(s&&s.lvl)|0;
    if(s)for(const k in QDEF){const w=k|0;if(!q.d[w]&&(!o||w>=2)&&(wi0>w||lv>=W[w].hi)){q.d[w]=1;q.t=1}}
  }
  for(const k in SDEF){const w=k|0;if(q.d[w])q.s[w]=SDEF[w].q.length} /* v5_392 a finished seal quest means its story chain was passed too (heroes from before the story) */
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
  const d=qDef(a),s=qStep(a);if(!s)return;
  if(m.boss&&(s.k==='frags'?qBosses(d,s).includes(m.name):s.k==='boss'&&m.name===W[d.w].b[s.boss][0])&&m.lvl<qBossLo(d)){ /* v5_401 / v5_561 a quest boss must be at least the quest's level (random-wave bosses come in every level of the world) */
    if(!(s.k==='frags'&&(a.fr&(1<<qBosses(d,s).indexOf(m.name))))&&!(s.k==='boss'&&a.sg))say(m.name+' (Lv '+m.lvl+') is too weak for this quest. Find one of '+qBossTxt(d)+'.','#ff9a6a',6000);
    return;
  }
  if(s.k==='collect'&&!m.boss&&a.tk<s.n&&qMons(d,s).includes(m.name)){
    if(s.item){
      if(rnd()>=(s.p||1))return;
      a.tk++;qGot('+1 '+s.item+' ('+a.tk+'/'+s.n+')');
    }else{a.tk++;pop(P.x,P.y-46,a.tk+'/'+s.n,'#9fe8c8',12)}
    if(a.tk>=s.n)say((s.item?'That is enough '+qPlu(s.item)+'. ':'That is enough. ')+'Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#ffc43d',7000);
  }else if(s.k==='hunt'&&!m.boss&&qMons(d,s).includes(m.name)&&(a.tk<s.n||(a.tk2|0)<s.m)){ /* v5_398 kill n AND collect m drops: kills count up to n, the item drops (chance p) until m are in hand */
    if(a.tk<s.n){a.tk++;pop(P.x,P.y-46,a.tk+'/'+s.n,'#9fe8c8',12)}
    if((a.tk2|0)<s.m&&rnd()<(s.p||.6)){a.tk2=(a.tk2|0)+1;qGot('+1 '+s.item+' ('+a.tk2+'/'+s.m+')')}
    if(qStepDone(s,a))say('That is enough. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#ffc43d',7000);
  }else if(s.k==='frags'&&m.boss){
    const i=qBosses(d,s).indexOf(m.name);
    if(i<0||(a.fr&(1<<i)))return;
    a.fr|=1<<i;qGot('+ '+s.items[i]+' ('+qBits(a.fr)+'/'+qNeed(s)+' '+(s.noun||'trophies')+')');
    if(qBits(a.fr)>=qNeed(s))say('You have enough '+(s.noun||'trophies')+'! Take them to '+qNm(d,s.to)+'.','#ffc43d',7000);
  }else if(s.k==='boss'&&m.boss&&!a.sg&&m.name===W[d.w].b[s.boss][0]){
    a.sg=1;qGot('+ '+s.item);say(m.name+' has fallen. Take the '+s.item+' to '+qNm(d,s.to)+'.','#ffc43d',8000);
  }else return;
  saveSoon();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
/* v5_559 QUEST BOSS WAIT: the boss types (bit mask, types 0-3) the current quest step still needs in this world and their level (the quest level, at most the world's top level): {m,lv} or null. Solo waves (spawnBossWave) and the server (net message 'qb') bring them first and soon. */
function qBossNeed(){
  const a=qAny();if(!a||a.w!==curWorld)return null;
  const d=qDef(a),s=qStep(a);if(!s)return null;
  let m=0;
  if(s.k==='boss'){if(!a.sg)m|=1<<s.boss}
  else if(s.k==='frags')s.bosses.forEach((b,i)=>{if(!(a.fr&(1<<i)))m|=1<<b});
  return m?{m,lv:Math.min(qBossLo(d),W[curWorld].hi)}:null}
let qbKey='';
function qbSend(force){const n=(MP&&NET.on&&NET.joined)?qBossNeed():null,k=n?n.m+':'+n.lv:'0';if(!force&&k===qbKey)return;qbKey=k;if(MP&&NET.on&&NET.joined)netSend({t:'qb',on:n?n.m:0,lv:n?n.lv:0})}
/* v5_402 a random boss wave never brings a quest boss below the quest's level: the lowest level a boss of type bi may spawn at while this world's quest hunts it (0 = no limit) */
function qBossMin(bi){
  const a=qAny();if(!a||a.w!==curWorld)return 0;
  const d=qDef(a),s=qStep(a);if(!s)return 0;
  const hit=s.k==='boss'?(s.boss===bi&&!a.sg):s.k==='frags'?(s.bosses.includes(bi)&&!(a.fr&(1<<s.bosses.indexOf(bi)))):false;
  return hit?Math.min(qBossLo(d),W[curWorld].hi):0;
}
/* v5_394 counters of the new kinds: qCount('mine'|'egg'|'hatch', n) from the mining code, giveEgg and hatchEggs. Mining and egg catching count in the quest's world only. */
function qCount(kind,n){
  const a=qAny();if(!a||P.dead>0)return;
  if((kind==='mine'||kind==='egg')&&curWorld!==a.w)return;
  const d=qDef(a),s=qStep(a);if(!s||s.k!==kind||a.tk>=s.n||!(n>0))return;
  a.tk=Math.min(s.n,a.tk+n);
  qGot(({mine:'Ore veins mined',egg:'Pet Eggs caught',hatch:'Eggs hatched'})[kind]+' '+a.tk+'/'+s.n);
  if(a.tk>=s.n)say('That is enough. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#ffc43d',7000);
  saveSoon();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
/* v5_590 a raid was cleared (server message "rfr" with ok, you were rewarded): counts for a 'rift' / 'dng' step when the boss level is high enough */
function qRaid(dg,lv){
  const a=qAny();if(!a)return;
  const d=qDef(a),s=qStep(a);if(!s||s.k!==(dg?'dng':'rift')||a.tk>=s.n||lv<qBossLo(d))return;
  a.tk=Math.min(s.n,a.tk+1);
  qGot((dg?'Dungeon raids cleared ':'Rift raids cleared ')+a.tk+'/'+s.n);
  if(a.tk>=s.n)say('That is enough. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#ffc43d',7000);
  saveSoon();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
/* scouting: a step of kind 'scout' ticks when you stand in one of its zones */
let qScoutT=0,qSig='';
function qTick(dt){
  qScoutT+=dt;if(qScoutT<.5)return;qScoutT=0;
  const a=qAny();if(!a||P.dead>0)return;
  const d=qDef(a),s=qStep(a);if(!s)return;
  if(QSTATE[s.k]){ /* v5_394 live kinds: refresh the tracker / marks / open log when what you own or wear changes */
    const l=qLive(s),sig=a.w+'/'+a.st+'/'+l[0]+'/'+(a.dv?1:0);
    if(sig!==qSig){const was=qSig!==''&&qSig.startsWith(a.w+'/'+a.st+'/');qSig=sig;
      if(qStepDone(s,a)&&was)say('Task complete. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#ffc43d',7000);
      qHud();if(QUI&&!QUI.el.hidden)qRender()}
    return;
  }
  if(curWorld!==a.w||s.k!=='scout')return;
  const zi=zoneIdxAt(P.x,P.y),i=s.zones.indexOf(zi);
  if(i<0||(a.fr&(1<<i)))return;
  a.fr|=1<<i;qGot('Scouted '+W[d.w].z[zi]+' ('+qBits(a.fr)+'/'+qNeed(s)+')');
  if(qBits(a.fr)>=qNeed(s))say('Scouting done. Report to '+qNm(d,s.to)+'.','#ffc43d',7000);
  saveSoon();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
/* ---- short objective line (tracker) and NPC marks ---- */
function qObjective(){ /* short: the tracker line is narrow */
  const a=qAny();
  if(!a){const d=qNextDef(curWorld);return(d&&P.lvl>=d.minLv)?d.tag+': talk to '+d.giver:''}
  const d=qDef(a),s=qStep(a),n=d.tag+': ',done=qStepDone(s,a),back=n+'report to '+qNm(d,s.to);
  if(done)return back;
  switch(s.k){
    case 'collect':return n+(s.item?qPlu(s.item)+' ':'slay ')+a.tk+'/'+s.n;
    case 'frags':return n+(s.noun||'trophies')+' '+qBits(a.fr)+'/'+qNeed(s)+' (bosses)';
    case 'boss':return n+'slay '+W[d.w].b[s.boss][0];
    case 'scout':return n+'scout zones '+qBits(a.fr)+'/'+qNeed(s);
    case 'hunt':return n+'kill '+a.tk+'/'+s.n+' · '+qPlu(s.item)+' '+(a.tk2|0)+'/'+s.m;
    case 'mine':return n+'mine ore veins '+a.tk+'/'+s.n;
    case 'egg':return n+'catch Pet Eggs '+a.tk+'/'+s.n;
    case 'hatch':return n+'hatch '+(s.sp?'special pets ':'eggs ')+a.tk+'/'+s.n;
    case 'rift':return n+'clear Rift raids '+a.tk+'/'+s.n;
    case 'dng':return n+'clear Dungeon raids '+a.tk+'/'+s.n;
    case 'pet':return n+'raise a pet to Class '+PET_CLS[s.cls];
    case 'forge':return n+'forge '+qLive(s).join('/')+' to +'+s.lv;
    case 'gear':return n+'wear '+qLive(s).join('/')+' '+qGearTxt(s);
  }
  return back;
}
function qMark(n){ /* '!' = a quest to take, '?' = something to hand in / forge */
  const d=qNextDef(curWorld),a0=qAny(),a=a0&&a0.w===curWorld?a0:null;
  if(!a)return(n.k==='ren'&&d&&!qAny()&&P.lvl>=d.minLv)?'!':'';
  const s=qStep(a);return s.to===n.k&&qStepDone(s,a)?'?':'';
}
function qHud(){
  const hud=$('hud');if(!hud)return;
  try{qbSend()}catch(e){}
  let el=$('qTrack');
  if(!el){el=document.createElement('div');el.id='qTrack';el.className='tx';el.title='Quest log (J)';
    el.style.cssText='position:absolute;left:calc(10*var(--u));top:calc(118*var(--u));width:calc(214*var(--u));font:600 calc(10.5*var(--u)) var(--body,sans-serif);color:#ffc43d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;cursor:pointer;text-shadow:0 1px 2px #000';
    el.addEventListener('click',()=>qOpenDlg(null));hud.appendChild(el)}
  const t=qObjective();el.hidden=!t;el.textContent=t?'◆ '+t:'';
  let tg=$('qTag');const row=$('ttl'),ti=qTitle(); /* v5_415 the quest title chip joins the realm chip under the hero's name */
  if(ti&&row){if(!tg){tg=document.createElement('span');tg.id='qTag';tg.className='rt';tg.style.color='#ffc43d';row.appendChild(tg)}tg.textContent=ti;tg.title='Finished '+qList(Object.keys(qs().d).map(k=>QDEF[k]&&QDEF[k].name).filter(Boolean))}
  else if(tg)tg.remove();
}
/* ---- NPCs in the hub: click / tap ---- */
function qNpcAt(wx,wy,rad){if(!inTown())return null;for(const n of QNPC)if(dist(n.x,n.y,wx,wy)<rad)return n;return null}
function qTalk(n){if(!started||P.dead>0)return;if(dist(P.x,P.y,n.x,n.y)>190){say('Walk up to '+n.n+' to talk.','#8d9aa2');return}qOpenDlg(n.k)}
function qLabels3(){ /* 3D overlay: names + marks (called from the 3D frame after the Potion Merchant label) */
  if(!inTown())return;
  for(const n of QNPC){
    const s=proj3(n.x,n.y,62);if(!s)continue;
    ctx.fillStyle='#000';ctx.fillText(n.n,s.x+1,s.y+1);ctx.fillStyle='#ffc43d';ctx.fillText(n.n,s.x,s.y);
    const mk=qMark(n);if(mk){ctx.font='700 20px Figtree,system-ui,sans-serif';ctx.fillStyle='#000';ctx.fillText(mk,s.x+1,s.y-13);ctx.fillStyle='#ffd23a';ctx.fillText(mk,s.x,s.y-14);ctx.font='600 11px Figtree,system-ui,sans-serif'}
  }
}
function qDraw2(ox,oy){ /* 2D view figures (same simple style as the Potion Merchant) */
  for(const n of QNPC){
    const nx=n.x+ox,ny=n.y+oy,ren=n.k==='ren';
    ctx.fillStyle=ren?'#2f6b57':'#6a4a3a';ctx.fillRect(nx-6,ny-20,12,22);circle(nx,ny-26,7,'#e9c9a4');
    ctx.fillStyle=ren?'#d9b24a':'#3a3a3e';ctx.beginPath();ctx.moveTo(nx-10,ny-30);ctx.lineTo(nx,ny-44);ctx.lineTo(nx+10,ny-30);ctx.fill();
    if(ren){ctx.fillStyle='#6b4a2e';ctx.fillRect(nx+11,ny-40,2,44)}else{ctx.fillStyle='#6b4a2e';ctx.fillRect(nx-13,ny-8,2,18);ctx.fillStyle='#8a8f94';ctx.fillRect(nx-17,ny-12,10,6)}
    ctx.textAlign='center';ctx.fillStyle='#ffc43d';ctx.fillText(n.n,nx,ny+22);
    const mk=qMark(n);if(mk){ctx.font='700 20px Figtree,system-ui,sans-serif';ctx.fillStyle='#ffd23a';ctx.fillText(mk,nx,ny-50);ctx.font='600 11px Figtree,system-ui,sans-serif'}
    ctx.fillStyle='#e8e0ca';
  }
}
/* ---- text helpers ---- */
const qGearTxt=s=>RAR[s.r|0].n+(s.r?' or better':'')+(s.g>1?', grade '+TIER[s.g-1]+'+':'')+(s.lv?', forged +'+s.lv+'+':'')+' pieces';
const qB=t=>'<b>'+t+'</b>';
function qSpk(n){ /* v5_423 the speaker 'Hero' in quest dialogue is shown as the player's own name */
  if(n!=='Hero')return n;const g=String(AUTH.ign||'').trim();return g?g.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])):n}
function qFill(d,s,t){ /* {next} {mons} {zones} {bosses} {boss} {n} {items} {smith} {giver} in a line of dialog */
  const rep={next:qB(W[d.next]?W[d.next].n:''),smith:qB(d.smith),giver:qB(d.giver)};
  if(s){
    if(s.mons){rep.mons=qList(qMons(d,s).map(qB));rep.zones=qList([...new Set(qZones(d,s))].map(qB));rep.n=s.n;rep.m=s.m;rep.items=s.item?qPlu(s.item):''}
    if(s.zones)rep.zones=qList(qZones(d,s).map(qB));
    if(s.bosses)rep.bosses=qList(qBosses(d,s).map(qB));
    if(s.k==='boss')rep.boss=W[d.w].b[s.boss][0];
  }
  return t.replace(/\{(\w+)\}/g,(m,k)=>rep[k]!==undefined?rep[k]:m);
}
function qSay(d,s){
  if(s.say)return qFill(d,s,s.say);
  return qFill(d,s,qDefSay(s))||'The price is set.';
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
    case 'hunt':return 'Hand in '+s.m+' '+qPlu(s.item);
    case 'mine':return 'Hand over the ore report';
    case 'egg':return 'Show the eggs you caught';
    case 'hatch':return 'Show the hatchlings';
    case 'rift':case 'dng':return 'Report the raid';
    case 'pet':return 'Present your pet';
    case 'forge':return 'Show your forged gear';
    case 'gear':return 'Show your gear';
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
    s.bosses.forEach((b,j)=>out.push([s.items[j]+' · '+W[d.w].b[b][0]+' ('+qBossTxt(d)+')',past||(cur&&!!(a.fr&(1<<j))),past?'used':(cur&&(a.fr&(1<<j)))?'held':'—']))
  }else if(s.k==='boss')out.push([s.item+' · '+W[d.w].b[s.boss][0]+' ('+qBossTxt(d)+')',past||(cur&&!!a.sg),past?'done':(cur&&a.sg)?'held':'—']);
  else if(s.k==='scout')s.zones.forEach((z,j)=>out.push(['Scout '+W[d.w].z[z],past||(cur&&!!(a.fr&(1<<j))),past?'done':(cur&&(a.fr&(1<<j)))?'seen':'—']));
  else if(s.k==='hunt'){const dn=past||(cur&&qStepDone(s,a));out.push(['Kill '+qList(qMons(d,s)),past||(cur&&a.tk>=s.n),past?'done':cur?a.tk+'/'+s.n:'0/'+s.n]);out.push(['Collect '+qPlu(s.item),past||(cur&&(a.tk2|0)>=s.m),past?'done':cur?(a.tk2|0)+'/'+s.m:'0/'+s.m])}
  else if(s.k==='mine'||s.k==='egg'||s.k==='hatch'||s.k==='rift'||s.k==='dng')out.push([({mine:'Mine ore veins',egg:'Catch Pet Eggs (boss drops)',hatch:s.sp?'Hatch special pets':'Hatch eggs in the Pet Nest',rift:'Clear Rift raids (boss Lv '+qBossLo(d)+'+)',dng:'Clear Dungeon raids (boss Lv '+qBossLo(d)+'+)'})[s.k],past,past?'done':cur?a.tk+'/'+s.n:'0/'+s.n]);
  else if(QSTATE[s.k]){
    const l=qLive(s),ok=past||(cur&&qStepDone(s,a));
    if(s.k==='pet')out.push(['Own a special pet of Class '+PET_CLS[s.cls]+' or better',ok,past?'done':cur?(l[0]?'best: Class '+PET_CLS[l[0]-1]:'none yet'):'—']);
    else if(s.k==='forge')out.push(['Temper '+(s.n>1?s.n+' pieces':'a piece')+' of gear to +'+s.lv,ok,past?'done':cur?l[0]+'/'+l[1]:'—']);
    else out.push(['Wear '+s.n+' '+qGearTxt(s),ok,past?'done':cur?l[0]+'/'+l[1]:'—']);
  }
  if((s.cost&&(s.cost.ore||s.cost.coins))||(s.k==='pay'&&s.make))out.push([(s.make||'Fee')+' · '+qNm(d,s.to),past,past?'paid':qCostTxt(s.cost||{coins:0})]);
  return out;
}
/* ---- v5_395 quest list per world (quest log, J): green = finished, gold = ongoing (or the next one you can take), grey = locked ---- */
const QCOL={done:'#8ff0c4',on:'#ffc43d',lock:'#6f7a80'};
function qStat(d){
  if(qDDone(d))return 'done';
  const a=qAny();if(a&&a.w===d.w&&(a.sq|0)===(d.sq|0))return 'on';
  if(!a&&worldOpen(d.w)&&qNextDef(d.w)===d)return 'on';
  return 'lock';
}
function qBrief(d,k){
  if(k==='lock')return 'Locked'; /* v5_417 the task of a locked quest is hidden in the quest log */
  if(!d.sq)return 'Seal quest · '+d.steps.length+' steps';
  if(d.steps.length>1)return d.steps.length+' tasks';
  const s=d.steps[0];
  switch(s.k){
    case 'collect':return s.item?'Collect '+s.n+' '+qPlu(s.item):'Slay '+s.n;
    case 'scout':return 'Scout '+s.zones.length+' zones';
    case 'boss':return 'Slay '+W[d.w].b[s.boss][0];
    case 'frags':return 'Boss trophies';
    case 'hunt':return 'Kill '+s.n+' + collect '+s.m;
    case 'mine':return 'Mine '+s.n+' ore veins';
    case 'egg':return 'Catch '+s.n+' Pet Egg'+(s.n>1?'s':'');
    case 'hatch':return 'Hatch '+s.n+(s.sp?' special pet':' egg')+(s.n>1?'s':'');
    case 'rift':return 'Clear '+s.n+' Rift raid'+(s.n>1?'s':'');
    case 'dng':return 'Clear '+s.n+' Dungeon raid'+(s.n>1?'s':'');
    case 'pet':return 'Pet to Class '+PET_CLS[s.cls];
    case 'forge':return 'Forge '+(s.n>1?s.n+' pieces':'gear')+' to +'+s.lv;
    case 'gear':return 'Wear '+s.n+' '+RAR[s.r|0].n+(s.r?'+':'')+' pieces';
    case 'pay':return s.cost&&(s.cost.coins||s.cost.ore)?'Pay a toll':'Hand-in';
  }
  return 'Hand-in';
}
/* v5_417 rewards as icons: qRewList gives [icon svg, count text, hover text] per reward; qRewards keeps the plain texts, qRewHtml draws the icon chips (the hover text is the title / alt text) */
const qSvgIc=(inner)=>'<svg viewBox="0 0 64 64">'+inner+'</svg>';
const QIC_STAR=qSvgIc('<polygon points="32,5 40,24 60,25 44,38 49,58 32,47 15,58 20,38 4,25 24,24" fill="#f6d27a" stroke="#7a5a10" stroke-width="2.5"/>'); /* exp */
const QIC_STAR_P=qSvgIc('<polygon points="32,5 40,24 60,25 44,38 49,58 32,47 15,58 20,38 4,25 24,24" fill="#8ff0b0" stroke="#1f6b3c" stroke-width="2.5"/>'); /* v5_456 green star = party share exp */
const QIC_SCROLL=qSvgIc('<rect x="14" y="8" width="36" height="48" rx="4" fill="#f1e4c3" stroke="#8a5a2b" stroke-width="2"/><path d="M22 20h20M22 29h20M22 38h14" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/>'); /* story item */
const QIC_TITLE=qSvgIc('<path d="M20 6h24v22c0 8-6 13-12 15-6-2-12-7-12-15z" fill="#ffc43d" stroke="#7a5a10" stroke-width="2.5"/><path d="M32 12l3.5 7 7.5 1-5.5 5 1.5 7.5-7-4-7 4 1.5-7.5-5.5-5 7.5-1z" fill="#fff6d6"/><rect x="26" y="46" width="12" height="6" fill="#b3302c"/><rect x="20" y="52" width="24" height="6" rx="2" fill="#8a5a2b"/>'); /* title */
const QIC_TIX=qSvgIc('<path d="M6 18h52v10a4 4 0 0 0 0 8v10H6V36a4 4 0 0 0 0-8z" fill="#9a7be0" stroke="#fff6d6" stroke-width="2.5"/><path d="M40 18v28" stroke="#fff6d6" stroke-width="2.5" stroke-dasharray="4 3"/><circle cx="23" cy="32" r="7" fill="none" stroke="#ffc43d" stroke-width="3"/><circle cx="23" cy="32" r="2.5" fill="#ffc43d"/>'); /* v5_589 raid ticket */
const QIC_GATE=qSvgIc('<path d="M10 58V26a22 22 0 0 1 44 0v32z" fill="#4a3a6a" stroke="#d2b4ff" stroke-width="3"/><path d="M20 58V28a12 12 0 0 1 24 0v30z" fill="#9a7be0" fill-opacity=".8"/><circle cx="32" cy="38" r="4" fill="#fff6d6"/>'); /* opens a world */
function qRewList(d){ /* [icon svg, count text, hover text, box class (same colours as the bag slots)] */
  const p=qRewPots(d),gr=(d.sq&&d.last)?2:1,ic=k=>ICONS[k]();
  const r=[[ic('coin'),qK(d.rCoins),d.rCoins.toLocaleString()+' coins','leg'],[ic('ore'),qK(d.rOre),d.rOre.toLocaleString()+' darksteel ore','leg']];
  if(d.sq&&d.item)r.push([QIC_SCROLL,'','story item: '+d.item,'pa']);
  r.push([ICONS.blade(RAR[gr].c),'1','1 piece of World '+d.w+' gear ('+RAR[gr].n+' or better)',RAR[gr].cls||'rare']);
  r.push([ICONS.egg(),String(qEggN(d.w)),qEggN(d.w)+' Pet Eggs','pu']);
  r.push([ic('hp'),String(p.hp),p.hp+' Health Potions','epic']);
  r.push([ic('qi'),String(p.qi),p.qi+' Mana Potions','']);
  r.push([ic('ck'),String(p.ck),p.ck+' Fried Chicken','epic']);
  {const tx=tixOf((d.sq?(d.last?'qc:':null):'qm:')+d.w);if(tx)r.push([QIC_TIX,'','Raid reward: '+tixTxt(tx),'pu'])} /* v5_589 */
  const xp=Math.round((d.sq?(d.last?.2:.05):.5)*100);r.push([QIC_STAR,xp+'%',xp+'% of the exp for your next level','leg']);
  if(d.sq&&d.last)r.push([QIC_TITLE,'','chapter title: '+d.title,'pa']);else if(!d.sq)r.push([QIC_TITLE,'','title: '+d.title,'pa']);
  if(!d.sq&&W[d.next])r.push([QIC_GATE,'','opens '+W[d.next].n,'pu']);
  return r}
const qRewards=d=>qRewList(d).map(r=>r[2]); /* what handing in this quest pays, as short texts (keep equal to qCompleteStory / qComplete) */
const qK=n=>n>=1e6?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n>=1e4?(n/1e3).toFixed(n>=1e5?0:1).replace(/\.0$/,'')+'K':String(n); /* short count for the small boxes */
const qEsc=t=>String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
function qRewHtml(d){ /* small bag-style boxes (class bslot): coloured box, icon, count bottom right; the title attribute is the hover text */
  return '<span style="display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;vertical-align:middle">'+qRewList(d).map(r=>
    '<span class="bslot rwb '+r[3]+'" title="'+qEsc(r[2])+'" aria-label="'+qEsc(r[2])+'" role="img" style="display:inline-block;width:22px;height:22px;aspect-ratio:auto;border-radius:5px;cursor:help;vertical-align:middle">'
    +r[0]+(r[1]?'<span class="q" style="font-size:8px;line-height:8px;font-weight:700;color:#fff;right:1px;bottom:0">'+qEsc(r[1])+'</span>':'')+'</span>').join('')+'</span>'}
/* v5_427 phone: tap a reward box (quest log, quest conversation) to read its name like the hover text on a PC; it fades after 2 s, a tap on another box moves it, a tap anywhere else closes it. A mouse keeps the normal hover title. */
(function(){let el=null,tm=0,cur=null;
  const off=()=>{clearTimeout(tm);if(el)el.classList.remove('on');cur=null};
  document.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')return;
    const b=e.target.closest&&e.target.closest('.rwb');
    if(!b){off();return}
    e.stopPropagation();if(cur===b){off();return}
    if(!el){el=document.createElement('div');el.id='rwtip';document.body.appendChild(el)}
    cur=b;el.textContent=b.getAttribute('aria-label')||b.title||'';
    const r=b.getBoundingClientRect();el.style.left='0px';el.style.top='0px';el.classList.add('on');
    const w=el.offsetWidth,h=el.offsetHeight;
    el.style.left=Math.max(4,Math.min(innerWidth-w-4,r.left+r.width/2-w/2))+'px';el.style.top=Math.max(4,r.top-h-6)+'px';
    clearTimeout(tm);tm=setTimeout(off,2000)},true);
})();
const qLogOpen={}; /* v5_414 which worlds / quests the player expanded in the quest log (kept while the log is re-drawn) */
function qLogBody(d,k,cur,act){ /* the storyline and the conversations of one quest that the hero has already had */
  const box=document.createElement('div');box.style.cssText='margin:2px 0 8px 16px;padding:4px 10px;border-left:2px solid '+QCOL[k]+';font-size:12px;line-height:1.45;color:#d9d2bd';
  const add=h=>{const e=document.createElement('div');e.style.margin='0 0 6px';e.innerHTML=h;box.appendChild(e)};
  const head=t=>add('<small style="color:#8d9aa2;text-transform:uppercase;letter-spacing:.08em">'+t+'</small>');
  const talk=L=>L.forEach(l=>add('<b style="color:'+(l[0]==='Hero'?'#9fe8c8':'#ffc43d')+';font-size:10.5px;letter-spacing:.04em">'+qSpk(l[0]).toUpperCase()+'</b><br>'+qFill(d,null,l[1])));
  add('<small style="color:#8d9aa2;text-transform:uppercase;letter-spacing:.08em">Reward'+(k==='done'?' · received':'')+'</small><br>'+qRewHtml(d));
  if(k!=='done'&&!cur){add('<i style="opacity:.7">Not started yet. The conversations appear here once you have had them.</i>');return box}
  head('Storyline');add('<i>'+qFill(d,null,d.intro)+'</i>');
  if(d.talk){head('Accepted');talk(d.talk)}
  const multi=d.steps.length>1,fin=k==='done',nS=fin?d.steps.length:Math.max(0,((act&&act.st)|0)-1);
  if(multi)for(let i=0;i<nS;i++){const s=d.steps[i];if(s.done){head('Step '+(i+1)+' of '+d.steps.length+' finished');talk(s.done)}}
  else if(fin){const L=d.done||d.steps[0].done;if(L){head('Finished');talk(L)}}
  if(fin&&!d.sq&&!d.steps.some(s=>s.done))add('<i>'+qFill(d,null,d.outro)+'</i>'); /* seal quests that have no conversations yet (Worlds 3-15) */
  if(!fin&&!d.talk&&!(multi&&nS))add('<i style="opacity:.7">No conversation yet: this quest is in progress.</i>');
  return box}
function qToggleLog(){if(!started)return;const u=qUi();if(!u.el.hidden&&u.npc===null){qClose();return}qOpenDlg(null)} /* the Quest button under Chat */
function qWorldList(body){
  const lbl={done:'finished',on:'ongoing',lock:'locked'},act=qAny();
  const lg=document.createElement('div');lg.style.cssText='margin:10px 0 4px;font-size:12px;display:flex;gap:12px;flex-wrap:wrap';
  lg.innerHTML=['done','on','lock'].map(k=>'<span style="color:'+QCOL[k]+'">&#9679; '+(k==='on'?'ongoing / available':lbl[k])+'</span>').join('');body.appendChild(lg);
  for(let w=1;w<W.length;w++){
    const list=[...(SDEF[w]?SDEF[w].q:[]),...(QDEF[w]?[QDEF[w]]:[])];if(!list.length)continue;
    const st=list.map(qStat),nd=st.filter(x=>x==='done').length,hasOn=st.includes('on'),col=nd===list.length?QCOL.done:hasOn?QCOL.on:QCOL.lock;
    const dt=document.createElement('details');dt.style.cssText='margin:3px 0;border:1px solid #2a3338;border-radius:6px;padding:3px 8px';
    dt.open=qLogOpen['w'+w]!==undefined?qLogOpen['w'+w]:(w===curWorld||!!(act&&act.w===w));
    const sm=document.createElement('summary');sm.style.cssText='cursor:pointer;font-weight:700;color:'+col;
    sm.textContent='World '+w+' · '+W[w].n+'  ('+nd+'/'+list.length+')'+(worldOpen(w)?'':'  🔒');dt.appendChild(sm);
    sm.addEventListener('click',()=>{qLogOpen['w'+w]=!dt.open});
    list.forEach((d,i)=>{ /* v5_414 every quest can be expanded: storyline + the conversations you have already had (accept, finished steps, hand-in) */
      const k=st[i],cur=act&&act.w===w&&(act.sq|0)===(d.sq|0),key='q'+w+'.'+(d.sq|0);
      const qd=document.createElement('details');qd.style.cssText='margin:0';qd.open=!!qLogOpen[key];
      const r=document.createElement('summary');r.style.cssText='cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:10px;padding:2px 0 2px 4px;color:'+QCOL[k]+';font-size:12.5px';
      const ar=document.createElement('span');ar.style.cssText='width:12px;flex:0 0 12px;opacity:.8';ar.textContent=qd.open?'▾':'▸';
      const tx=document.createElement('span');tx.style.flex='1 1 auto';
      tx.innerHTML=(k==='done'?'✓ ':k==='on'?'▶ ':'🔒 ')+(d.sq?d.sq+'. ':'★ ')+d.name+'<br><small style="opacity:.8">'+qBrief(d,k)+'</small>';
      const rt=document.createElement('span');rt.style.whiteSpace='nowrap';rt.textContent=k==='on'?(cur?'ongoing':'available'):lbl[k];
      r.append(ar,tx,rt);qd.appendChild(r);
      r.addEventListener('click',()=>{qLogOpen[key]=!qd.open;ar.textContent=qd.open?'▸':'▾'}); /* runs before the browser flips it */
      qd.appendChild(qLogBody(d,k,cur,act));
      dt.appendChild(qd)});
    body.appendChild(dt);
  }
}
/* ---- dialog ---- */
let QUI=null;
function qUi(){
  if(QUI)return QUI;
  const md=document.createElement('div');md.className='modal';md.id='quest';md.hidden=true;md.style.zIndex=11;
  md.innerHTML='<div class="card panel" style="gap:10px"><div class="bagtop"><h2 id="qT"></h2></div><div id="qB" style="font-size:13px;line-height:1.45;max-height:62vh;overflow-y:auto"></div><div class="bagbtns" id="qX"></div></div>';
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
  const talk=(L,d)=>L.forEach(l=>para('<b style="color:'+(l[0]==='Hero'?'#9fe8c8':'#ffc43d')+'">'+qSpk(l[0]).toUpperCase()+'</b><br>'+(d?qFill(d,null,l[1]):l[1]))); /* v5_398 multi-line dialogue: [[speaker, line], ...] */
  const progress=(d,a)=>{if(a)d.steps.forEach((s,i)=>qRows(d,s,a,i).forEach(r=>row(r[0],r[1],r[2])))};
  const dd=QDEF[curWorld],act=qAny(),home=act&&act.w===curWorld?act:null; /* the NPCs of this hub talk about this world's quest */
  if(k){
    const g=qBase(curWorld),cd0=home?qDef(home):(!act?qNextDef(curWorld):null),who=k==='ren'?((cd0&&cd0.w===curWorld&&cd0.giver)||g.giver):g.smith,sd=SDEF[curWorld],nd=qNextDef(curWorld); /* v5_398 a story quest can name its own NPC (Forest Scout, Gate Warden ...): the Ren spot wears that name */u.title.textContent=who;u.title.style.color='#ffc43d';
    if(!dd&&!sd){ /* a world without a quest of its own (Arena) */
      para(k==='ren'?'There is no seal beyond this world. The gate has nothing more to ask of you, hero.':'The forge is quiet. The last seal is behind you.');
    }else if(home){
      const ad=qDef(home),s=qStep(home),done=qStepDone(s,home);
      if(s.to===k){
        const dl=s.done||(ad.steps.length===1?ad.done:null);if(done&&dl)talk(dl,ad);else para(done?(s.k==='collect'||s.k==='frags'||s.k==='scout'||QCNT[s.k]||QSTATE[s.k]?'Good. That is what I needed.':'Ready when you are.'):qSay(ad,s));
        progress(ad,home);
        const c=s.cost;if(done&&c){
          if(c.ore)row('Darksteel ore',P.ore>=c.ore,P.ore.toLocaleString()+' / '+c.ore);
          if(c.coins)row('Coins',P.coins>=c.coins,P.coins.toLocaleString()+' / '+c.coins.toLocaleString());
        }
        if(done)btn(qBtnLabel(ad,home,s),()=>qHandIn(),true,!!(c&&(P.ore<(c.ore||0)||P.coins<(c.coins||0))));
      }else{
        para(done?'Not me. Go to '+qB(qNm(ad,s.to))+' with this.':'Not yet. '+qSay(ad,s));
        progress(ad,home);
      }
    }else if(act){
      para('You already carry another quest: <b>'+qDef(act).name+'</b> ('+W[act.w].n+'). Finish it first, or open the quest log (J).');
    }else if(nd){
      if(k!=='ren')para('I only work for those '+qB(nd.giver)+' has chosen. Speak to '+nd.giver+' at the World Gate first.');
      else if(P.lvl<nd.minLv){
        para(nd.sq?'Not yet, hero. This land still has things to teach you. Come back when you are stronger.':'The way to '+qB(W[nd.next].n)+' is sealed. Only a proven hero can break the seal. Come back when you are stronger.');
        row('Reach level '+nd.minLv,false,'you are Lv '+P.lvl)}
      else{
        if(nd.sq)para('<small style="color:#8d9aa2">'+SDEF[nd.w].chapter+' · quest '+nd.sq+' of '+nd.n+'</small>');
        if(nd.talk)talk(nd.talk,nd);else para(nd.sq?'<i>'+nd.intro+'</i>':qFill(nd,null,nd.intro));
        nd.steps.forEach(s=>para('• '+qSay(nd,s)));
        para('<small style="color:#8d9aa2">Reward: '+qRewHtml(nd)+'</small>');
        btn('Accept: '+nd.name,()=>{if(!qNear('ren'))return;if(qAny())return;qs().a={w:nd.w,sq:nd.sq||0,st:1,tk:0,fr:0,sg:0};say('Quest accepted: '+nd.name+'.','#ffc43d',7000);save();qHud();qRender()},true)}
    }else if(dd&&qDone(dd.w)){
      para(k==='ren'?qFill(dd,null,dd.outro):'The seal is broken and the road is open. The forge is yours, hero.');
    }else{ /* the story chain of a world with no seal quest is finished */
      para(k==='ren'?'The tapestry is complete, hero. Your thread will shine a little brighter than the rest.':'The forge is quiet. Your story is woven into eternity.');
    }
  }else{ /* quest log */
    u.title.textContent='Quest log';u.title.style.color='#ffc43d';
    const d=qCur(),a=qAny();
    if(!d)para('No quest in this world. Finished: <b>'+Object.keys(qs().d).length+'/'+QLAST+'</b> seal quests.');
    else{
      para('<b>'+d.name+'</b> · '+W[d.w].n+(d.sq?' · '+SDEF[d.w].chapter+' ('+d.sq+'/'+d.n+')':(W[d.next]?' → '+W[d.next].n:'')));
      if(!qDDone(d))para('<small style="color:#ffc43d">Reward: '+qRewHtml(d)+'</small>');
      if(a)progress(d,a);
      else if(qDDone(d))para(d.sq?'Finished.':(W[d.next]?'Finished. The World Gate to <b>'+W[d.next].n+'</b> is open.':'Finished.'));
      else para(P.lvl>=d.minLv?'Speak to <b>'+d.giver+'</b> at the World Gate in the hub of '+W[d.w].n+'.':'Reach level '+d.minLv+', then speak to <b>'+d.giver+'</b> at the World Gate.');
      if(a){const s=qStep(a);para('<small style="color:#8d9aa2">'+(qStepDone(s,a)?'Next: speak to '+qNm(d,s.to)+'.':qSay(d,s).replace(/<[^>]+>/g,''))+'</small>')}
      const nxt=[...Array(W.length).keys()].find(i=>i>1&&!worldOpen(i));
      if(nxt)para('<small style="color:#8d9aa2">Next sealed world: '+W[nxt].n+'. Seal quests finished: '+Object.keys(qs().d).length+'/'+QLAST+'.</small>');
    }
    const si=qs().si;
    para('<small style="color:#9fe8c8">Story items: <b>'+si.length+'/'+SQ_TOTAL+'</b>'+(si.length?' · latest: '+si[si.length-1]:'')+'</small>');
    qWorldList(body);
  }
  btn('Close',qClose);
}
function qHandIn(){
  const a=qAny();if(!a||curWorld!==a.w)return;
  const d=qDef(a),s=qStep(a);if(!s||!qNear(s.to)||!qStepDone(s,a))return;
  const c=s.cost;
  if(c){
    if(P.ore<(c.ore||0)||P.coins<(c.coins||0))return;
    P.ore-=c.ore||0;P.coins-=c.coins||0;
    ring(P.x,P.y,110,'#ffb04a');spark(P.x,P.y,'#ffb04a',30,220,.8,3,100);
    bagLog((s.make?'Made the '+s.make:'Paid')+' ('+(c.ore?'−'+c.ore+' ore':'')+(c.ore&&c.coins?', ':'')+(c.coins?'−'+c.coins.toLocaleString()+' coins':'')+')','#ffc43d');
    refreshCurrencyUi();
  }
  if(a.st>=d.steps.length){qComplete();return}
  a.st++;a.tk=0;a.tk2=0;a.fr=0;a.sg=0;a.dv=0;
  const ns=qStep(a);say('Next: '+qSay(d,ns).replace(/<[^>]+>/g,''),'#ffc43d',9000);
  save();qHud();qRender();
}
function qCompleteStory(){ /* v5_392 a story quest is finished: coins, ore, the story item; the last one of a chapter also gives the chapter title */
  const q=qs(),a=q.a,d=qDef(a),sd=SDEF[a.w];
  q.s[a.w]=Math.max(qSN(a.w),a.sq);q.a=null;q.t=1;if(d.last)tixGrant('qc:'+a.w); /* v5_589 the end of a story chapter pays a Rift Ticket */
  P.coins+=d.rCoins;P.ore+=d.rOre;lootIcon('c','&#9679;',d.rCoins,'#ffc43d');lootIcon('o','&#9670;',d.rOre,'#7fe0ee');
  bagLog('+'+d.rCoins.toLocaleString()+' coins, +'+d.rOre+' darksteel ore (story quest)','#ffc43d');
  if(d.item&&!q.si.includes(d.item))q.si.push(d.item);
  bagLog('Story item: '+d.item,'#9fe8c8');
  {const g=GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(g,a.w,.9,Math.max(d.last?2:1,rollRarity())))} /* v5_410 every story quest also gives one piece of gear of its world (Rare or better, the last quest of a chapter Epic or better) and a Pet Egg, like the seal quests */
  giveEgg(null,qEggN(d.w));qGivePots(d);
  ring(P.x,P.y,90,'#ffffff');spark(P.x,P.y,'#ffe9a8',26,200,.9,3,100);
  if(d.last){
    ring(P.x,P.y,120,'#ffc43d');spark(P.x,P.y,'#ffffff',40,260,1,3.4,110);
    say(sd.chapter+' is finished. You earned the title '+sd.title+(QDEF[d.w]?'. Speak to '+d.giver+' about the seal.':'. Your story is complete.'),'#ffc43d',10000);
    gainExp(Math.round(expNext()*.05));
  }else{
    say(d.name+' is complete. Story item: '+d.item+'.','#9fe8c8',7000);
    gainExp(Math.round(expNext()*.01));
  }
  save();qHud();qRender();
}
function qComplete(){
  if(qs().a&&qs().a.sq){qCompleteStory();return}
  const q=qs(),a=q.a,d=qDef(a),nx=W[d.next];
  q.d[a.w]=1;q.a=null;q.t=1;tixGrant('qm:'+a.w); /* v5_589 Rift Ticket (+ Dungeon Ticket in every 3rd world) */
  P.coins+=d.rCoins;P.ore+=d.rOre;lootIcon('c','&#9679;',d.rCoins,'#ffc43d');lootIcon('o','&#9670;',d.rOre,'#7fe0ee');
  bagLog('+'+d.rCoins.toLocaleString()+' coins, +'+d.rOre+' darksteel ore (quest)','#ffc43d');
  const g=GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(g,a.w,.9,Math.max(1,rollRarity()))); /* one piece, Rare or better */
  giveEgg(null,qEggN(d.w));qGivePots(d);
  ring(P.x,P.y,120,'#ffffff');ring(P.x,P.y,80,nx.acc);spark(P.x,P.y,'#ffffff',40,260,1,3.4,110);
  say(d.name+' is complete! '+nx.n+' is open. You earned the title '+d.title+'.','#ffc43d',10000);
  gainExp(Math.round(expNext()*.1));
  save();qHud();qRender();
}
/* ---- admin / testing helpers (chat commands /questskip, /questdone in 09_chat_ui.js): ignore level, distance, costs and drops ---- */
function qDevFill(a){const s=qStep(a);if(s.k==='hunt'){a.tk=s.n;a.tk2=s.m}else if(QCNT[s.k])a.tk=s.n;else if(QSTATE[s.k])a.dv=1;else if(s.k==='frags')a.fr=(1<<s.bosses.length)-1;else if(s.k==='scout')a.fr=(1<<s.zones.length)-1;else if(s.k==='boss')a.sg=1}
function qDevSkip(fillOnly){
  let a=qAny();
  if(!a){ /* no quest in progress: start this world's quest (no level check) */
    const d=qNextDef(curWorld);if(!d){say('No quest left in this world.','#ff4b38');return}
    a=qs().a={w:d.w,sq:d.sq||0,st:1,tk:0,fr:0,sg:0};say('[test] Started '+d.name+'.','#ffc43d');
  }
  const d=qDef(a),s=qStep(a);
  qDevFill(a);
  if(fillOnly){say('[test] Step '+a.st+'/'+d.steps.length+' filled: hand it in to '+qNm(d,s.to)+'.','#ffc43d')}
  else if(a.st>=d.steps.length){say('[test] Finishing '+d.name+'.','#ffc43d');qComplete();return}
  else{a.st++;a.tk=0;a.tk2=0;a.fr=0;a.sg=0;a.dv=0;say('[test] Step skipped. Now: '+qSay(d,qStep(a)).replace(/<[^>]+>/g,''),'#ffc43d',8000)}
  save();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
function qDevDone(arg){ /* /questdone [n|all]: quests 1..n finished without rewards (n = this world by default), so worlds up to n+1 open */
  const n=arg==='all'?QLAST:clamp((arg===undefined?curWorld:parseInt(arg,10))|0,0,QLAST),q=qs();
  for(let w=1;w<=n;w++){q.d[w]=1;if(SDEF[w])q.s[w]=SDEF[w].q.length}
  if(arg==='all'&&SDEF[15])q.s[15]=SDEF[15].q.length;
  if(q.a&&(q.a.sq?qSN(q.a.w)>=q.a.sq:q.d[q.a.w]))q.a=null;
  if(n>0)q.t=1;
  save();qHud();if(QUI&&!QUI.el.hidden)qRender();
  say('[test] Quests 1-'+n+' marked finished'+(n<QLAST?' (World '+(n+1)+' is open)':' (every world is open)')+'.','#ffc43d');
}
