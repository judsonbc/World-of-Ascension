(function(){
'use strict';
/* v5_217: the browser's right-click menu is disabled everywhere on the page (capture phase, so it also covers overlays, chat, and the login screen). It only cancels the default menu: the game's own right-click handlers (PvP select/attack, camera drag) still run. To allow the menu again, delete this line. */
document.addEventListener('contextmenu',e=>e.preventDefault(),true);
const $=id=>document.getElementById(id);
const LK=window.T3_LIGHT_K||1; /* v5_173 light-intensity factor: 1 on Three r128 (default), PI on r155+ (set by three-compat.js) so a newer Three.js looks the same */
const stage=$('stage'),cv=$('game'),mm=$('mm'),mctx=mm.getContext('2d');let ctx=cv.getContext('2d');
let VW=800,VH=600;
/* PHONE PERFORMANCE MODE: auto-on for touch devices. Override: open the page with ?hq=1 (full quality) or ?lq=1 (force low). */
const PHONE=matchMedia('(pointer:coarse)').matches||/Android|iPhone|iPad|Mobi/i.test(navigator.userAgent);if(PHONE)document.documentElement.classList.add('phone');
/* v5_103 PERFORMANCE MODE (Bag > Options): auto = decide by device (as before), low / medium = lightweight 3D on any device, high = full quality. Saved in this browser; changing it reloads the page. */
const PERF=(()=>{try{const v=localStorage.getItem('alperf');return v==='vlow'||v==='low'||v==='med'||v==='high'?v:'auto'}catch(e){return 'auto'}})();
const LOW=(()=>{const q=location.search;if(/[?&]hq=1/.test(q))return false;if(/[?&]lq=1/.test(q))return true;if(PERF==='high')return false;if(PERF==='vlow'||PERF==='low'||PERF==='med')return true;return matchMedia('(pointer:coarse)').matches||/Android|iPhone|iPad|Mobi/i.test(navigator.userAgent)})();
/* quality knobs: lv = starting / maximum render-scale step (index into PRS), parts = max spark particles, rings = max effect rings, mon = monster draw-range factor,
   mini = minimap redraw every N frames, peers = max other players drawn, aa = antialiasing, terr = terrain mesh detail,
   am (v5_331) = animation stride of far-away players / monsters / pets (pose every Nth frame; 1 = every frame; walking and idling only, attacks and hits are never thinned). 'auto' / 'high' keep the previous values. */
const ALOD=!/[?&]alod=0(&|$)/.test(location.search);   /* v5_331 animation level of detail on / off (?alod=0 = every avatar, monster and pet is posed every frame, as before) */
const PQ=PERF==='vlow'?{lv:0,rs:.5,parts:60,rings:6,mon:.55,mini:12,peers:2,aa:false,terr:70,am:3,lock:true}:PERF==='low'?{lv:0,parts:150,rings:12,mon:.75,mini:6,peers:4,aa:false,terr:100,am:2,lock:true}:PERF==='med'?{lv:1,parts:300,rings:24,mon:.9,mini:4,peers:6,aa:false,terr:130,am:2,lock:true}:{lv:3,parts:350,rings:40,mon:1,mini:4,peers:6,aa:true,terr:150,am:1,lock:false};
function resize(){
  const d=LOW?Math.min(1.5,Math.max(1,window.devicePixelRatio||1)):Math.min(2,window.devicePixelRatio||1);
  VW=stage.clientWidth;VH=stage.clientHeight;
  cv.width=Math.round(VW*d);cv.height=Math.round(VH*d);
  cv.style.width='100%';cv.style.height='100%';
  ctx.setTransform(d,0,0,d,0,0);
}
window.addEventListener('resize',resize);resize();
/* iOS Safari reports stale sizes right after rotating (the resize event fires before layout settles), which left the canvas at the old aspect and squashed the picture. Re-measure on every signal that can follow a rotation. */
function resizeSoon(){resize();if(window.fitHud)fitHud();[60,200,500,1000].forEach(t=>setTimeout(()=>{resize();if(window.fitHud)fitHud()},t))}
window.addEventListener('orientationchange',resizeSoon);
try{screen.orientation&&screen.orientation.addEventListener('change',resizeSoon)}catch(e){}
try{window.visualViewport&&window.visualViewport.addEventListener('resize',()=>{resize();if(window.fitHud)fitHud()})}catch(e){}
try{if(window.ResizeObserver)new ResizeObserver(()=>{if(stage.clientWidth!==VW||stage.clientHeight!==VH)resize()}).observe(stage)}catch(e){}

/* ---------- constants ---------- */
/* MAP_K = map size multiplier (linear). Must equal mapK in game.go. Monsters, ore and scenery scale with it too. */
const SCENERY_BIG=30; /* percent of scenery props that are the BIG size (v5_258) */
const SCENERY_N=1950*5; /* scatter props per world (1500*MAP_K before v5_257); MAP_K is 5 */
const RING_MONS=[300,400,500,600,700,800,900,1000,300]; /* monsters per ring 1-9; must equal ringMons in game.go */
const MAP_K=5,WORLD=6400*MAP_K,C=WORLD/2,TOWN=400,MAXLV=1000,FORGE_MAX=100;
let RIM=3080*MAP_K; /* current map radius: the Colosseum swaps in ARENA_R */
const NW=16,ARENA=0,ARENA_R=2250,ARENA_PROPS=600; /* World 0 (Arena) is the PvP arena, worlds 1-15 are the hunting worlds; keep equal to arenaWi / arenaR in game.go */
const WORLDS=[
 {n:'Ashen Reach',hub:'Lotus Sanctum',lo:1,hi:50,acc:'#e3b559',blurb:'Mist, bandits and the first rim.',
  z:['Mistfall Meadow','Hollow Pass','Stoneback Ridge','Jadewater Marsh','The Ashen Rim','Cinderfall Dunes','Frostveil Peaks','Obsidian Abyss','Celestial Ruin'],
  f:['#2f3d2e','#35382a','#3a3629','#233a35','#2a2638','#4a2c22','#2a3d4d','#1d1b25','#3a2f4a'],
  m:['Mist Wolf','Hill Bandit','Stone Boar','Jade Serpent','Ashen Wraith','Flame Tiger','Frost Revenant','Abyss Titan','Void Qilin'],
  c:['#8fa3b3','#b5835a','#a89a7c','#3fae7a','#8a6fc4','#e0742f','#9fd4f2','#6a5f78','#c9a8ff'],
  b:[['Mist Matriarch','#cfe3f0'],['Bandit King Rho','#d08a4a'],['Stonebreaker Gor','#c9b78a'],['The Hollow Emperor','#a98cf0']],bt:[0,1,2,4]},
 {n:'Crimson Dominion',hub:'Jade Citadel',lo:51,hi:100,acc:'#ff7a5a',blurb:'Warlords and blood-soaked marshes.',
  z:['Rustleaf Gorge','Bloodmoss Hollow','Warlord Road','Scarlet Marsh','Ironbone Fields','Smoldering Plain','Ashen Glacier','Ruin of Kings','Throne of Embers'],
  f:['#3d2a2a','#432d27','#46352a','#3a2a32','#342a2a','#4f2a1f','#3a3440','#241c22','#4a2630'],
  m:['Rust Wolf','Crimson Raider','Ironhide Boar','Blood Serpent','Grave Specter','Magma Tiger','Rime Wraith','Siege Golem','Dread Qilin'],
  c:['#b3705a','#c4503c','#8e6a52','#b8362f','#b07acb','#ff6a2a','#8fb6d6','#7a5a5a','#e08aa8'],
  b:[['Rustfang Alpha','#d9835e'],['Warlord Vask','#e0553c'],['Ironhide Matriarch','#a07a5a'],['The Crimson Regent','#ff7a8a']],bt:[0,1,2,8]},
 {n:'Starfall Expanse',hub:'Skyfall Bastion',lo:101,hi:150,acc:'#7fb6ff',blurb:'Moonlit plains under a falling sky.',
  z:['Moonlit Reach','Silvergrass Vale','Dreaming Lake','Starlit Cairns','Comet Barrens','Aurora Steppe','Nebula Cliffs','Voidglass Desert','Heart of Stars'],
  f:['#1f2f45','#223a4a','#1e3b45','#26304f','#2b2c4f','#1f4a4a','#33305a','#17142a','#3a3a66'],
  m:['Star Wolf','Night Assassin','Cairn Boar','Comet Serpent','Dream Wraith','Aurora Tiger','Glass Revenant','Cosmic Titan','Starborn Qilin'],
  c:['#9fc4ff','#6a7fb8','#8aa0c0','#6fe0ff','#b79cff','#6ff0c0','#c0d8ff','#7a78b0','#ffe9a8'],
  b:[['Moonfang','#cfe0ff'],['Silent Lotus Blade','#8a9cff'],['Cairn-Eater','#9ab4d6'],['The Starfall Empress','#fff0b0']],bt:[0,1,7,8]},
 {n:'Ember Throne',hub:'Starforge Haven',lo:151,hi:200,acc:'#ff9a3c',blurb:'Lava deltas and the molten crater.',
  z:['Cooling Shore','Slagfield','Lava Delta','Brimstone Wood','Cinder Highlands','Molten Crater','Black Glass Lake','Ashfall Citadel','The Ember Throne'],
  f:['#3a2a22','#4a2a1c','#5a2a18','#3a2a1f','#46301f','#602512','#221a1a','#2c1f24','#5a1f1a'],
  m:['Ash Hound','Slag Brigand','Basalt Boar','Magma Serpent','Cinder Specter','Inferno Tiger','Obsidian Revenant','Forge Colossus','Phoenix Qilin'],
  c:['#9a8a80','#c0763a','#6b5a52','#ff6a2a','#d9a07a','#ff8a2a','#4a4658','#8a4a3a','#ffb04a'],
  b:[['Hellhound Prime','#ff9a5a'],['Slagmaster Orrin','#e0762a'],['Basalt Behemoth','#8a6a5a'],['The Ember Sovereign','#ffb04a']],bt:[0,1,7,8]},
 {n:'Heavenfall Sanctum',hub:'Eternity Gate',lo:201,hi:300,acc:'#e8d9ff',blurb:'The summit realm above the clouds.',
  z:['Cloudstep Garden','Jade Terraces','Sunlit Colonnade','Gilded Lake','Moonwell Plateau','Thunder Spire','Dao Library Ruins','Rift of Ages','The Eternal Throne'],
  f:['#3a4a5a','#3a5a52','#5a5a46','#3a4a66','#44445f','#4a3a66','#2f2a44','#1a1426','#5a4a70'],
  m:['Cloud Wolf','Heaven Warden','Gilded Boar','Dao Serpent','Karma Wraith','Thunder Tiger','Time Revenant','Celestial Titan','Eternal Qilin'],
  c:['#dfe9f5','#e0c068','#d8c48a','#8ae0d0','#c8b0f0','#ffe05a','#a0a8ff','#e8e0ff','#ffffff'],
  b:[['Cloudfang Sovereign','#eaf2ff'],['Warden of Nine Heavens','#ffe08a'],['Celestial Colossus','#d6c8ff'],['The Eternal Emperor','#ffffff']],bt:[0,1,7,8]}];
const W=WORLDS;let curWorld=1;
{const hs=(h,s,l)=>'hsl('+((h+360)%360)+','+s+'%,'+l+'%)',N=['Wolf','Raider','Boar','Serpent','Wraith','Tiger','Revenant','Colossus','Qilin'],sp=t=>t.split(',');
[['Tideglass Archipelago','Pearlspire Port',301,190,'Brine and drowned temples.','Shellglass Shore,Kelp Maze,Coral Citadel,Stormwake Strait,Drowned Temple,Leviathan Trench,Abyssal Garden,Sunken Hall,The Tidal Heart','Brine,Corsair,Reef,Kelp,Drowned,Stormray,Pearl,Leviathan,Tideborn','Brinefang Alpha,Admiral Vael,Reef Behemoth,The Tidal Sovereign'],
['Verdant Eternity','Rootheart Grove',401,125,'Primeval forest and the World Tree.','Seedling Glade,Mossback Hollow,Canopy Bridges,Venom Bloom Fen,Elder Root Maze,Spore Cathedral,Heartwood Citadel,Withering Gate,World Tree Crown','Thorn,Woodland,Rootback,Vine,Blight,Bloom,Heartwood,Elder,Worldtree','Thornfang Prime,Warden Sylvara,Elder Rootmother,The Worldtree Avatar'],
['Stormcrown Dominion','Tempest Keep',501,255,'Thunder peaks above the clouds.','Thunderhead Moor,Static Plains,Rumbling Tors,Lightning Fields,Cyclone Ridge,Tempest Citadel,Skyforge Peaks,Eye of the Storm,Crown of Thunder','Gale,Storm,Thunderhide,Bolt,Static,Tempest,Cloudsplit,Skyforge,Stormborn','Galefang Prime,Stormlord Aeran,Thunderhide Titan,The Stormcrown Emperor'],
['Bloodmoon Necropolis','Crimson Vigil',601,350,'Crypts under a red moon.','Ashen Cemetery,Weeping Crypts,Bone Orchard,Bloodmoon Lake,Ossuary Fields,Wailing Cathedral,Coffin Citadel,Hollow Throne,Heart of the Bloodmoon','Grave,Crypt,Bonetusk,Gravewyrm,Banshee,Nightmare,Lich,Ossuary,Bloodmoon','Gravefang Prime,Crypt King Mortrex,Ossuary Behemoth,The Bloodmoon Sovereign'],
['Sunforged Wastes','Golden Bastion',701,42,'Endless gilded dunes.','Gilded Dunes,Brass Canyons,Mirage Flats,Sunken Oasis,Glass Dune Sea,Solar Obelisks,Pharaoh Rise,Sunscar Citadel,The Sun Throne','Dune,Sandstorm,Sunhide,Sand,Mirage,Solar,Mummified,Obelisk,Sunborn','Duneripper Prime,Sultan Khaldar,Obelisk Behemoth,The Sun Emperor'],
['Mirrorveil Labyrinth','Looking-Glass Haven',801,310,'Shards, echoes and false skies.','Shardlight Court,Reflecting Pools,Echo Corridors,Glass Orchard,Illusion Steppe,Prism Cathedral,Hall of Selves,Shattered Sky,The Mirror Throne','Shard,Mirage,Prism,Glass,Echo,Kaleido,Reflection,Prism,Mirrorborn','Shardfang Prime,The Hundred-Faced Blade,Prism Behemoth,The Mirror Emperor'],
['Arena','Genesis Gate',901,215,'Where all cultivation began.','First Dawn Shore,Primordial Mist,Chaos Meadows,Creation Forge,Rift of Origin,Pillars of Law,Library of Fates,Edge of Nothing,The Dao Origin','Chaos,Fate,Primordial,Law,Fate,Origin,Eon,Genesis,Dao','Chaosfang Prime,Fatebreaker Zhen,Primordial Behemoth,The Dao Origin'],
['Voidmaw Frontier','Hollowstar Bastion',1001,275,'The edge where the world is eaten.','Fraying Shore,Hollow Fields,Maw Gate,Starless Marsh,Gravity Wells,Eclipse Citadel,Devoured Spire,Event Horizon,The Voidmaw','Void,Hollow,Maw,Null,Eclipse,Gravity,Devourer,Horizon,Voidborn','Voidfang Prime,Maw Warden Kael,Hollow Behemoth,The Voidmaw Sovereign'],
['Dragonbone Summit','Wyrmrest Keep',1101,8,'Peaks built from the bones of elder dragons.','Scaleglade Foothills,Wyrmbone Pass,Fangtooth Ridge,Cinderwing Vale,Skull Terraces,Dragonfire Spine,Roost of Ages,Ashen Maw,The Dragon Throne','Wyrm,Drake,Fangtusk,Basilisk,Dragonshade,Pyrefang,Scaleguard,Elder,Draconic','Wyrmfang Prime,Dragonlord Ashkar,Elder Bone Behemoth,The Dragon Emperor'],
['Chronos Spiral','Hourglass Citadel',1201,50,'Broken time folds over itself.','Ticking Meadow,Sandfall Steps,Clockwork Bazaar,Paradox Garden,Echo of Hours,Gear Cathedral,Fractured Epoch,Stillness Gate,The Final Hour','Epoch,Clockwork,Paradox,Sandfall,Chrono,Temporal,Aeon,Hourglass,Timeborn','Epochfang Prime,Timeweaver Ixen,Clockwork Behemoth,The Chronos Sovereign'],
['Heaven-Sundering Throne','Apex Ascendancy',1301,340,'Beyond the summit, where gods are tested.','Gate of Trials,Shattered Clouds,Godfall Steps,Judgement Plain,Sundered Pillars,Tribulation Core,Throne Approach,Heavenfall Rift,The Sundering Throne','Tribulation,Judge,Godhide,Sunder,Wrath,Ascendant,Heavensplit,Empyrean,Godborn','Sunderfang Prime,Tribulation Lord Zeph,Godhide Behemoth,The Heaven Sundering Emperor']
].forEach(([n,hub,lo,h,blurb,z,pr,b])=>{pr=sp(pr);WORLDS.push({n,hub,lo,hi:lo+99,acc:hs(h,70,70),blurb,z:sp(z),
 f:pr.map((_,k)=>hs(h+k*5-20,30,[19,20,21,18,17,16,16,10,14][k])),m:pr.map((p,k)=>p+' '+N[k]),
 c:pr.map((_,k)=>hs(h+[0,25,-20,40,-40,15,60,-60,30][k],55,[66,60,58,62,72,60,76,64,80][k])),
 b:sp(b).map((nm,k)=>[nm,hs(h+[0,20,-15,10][k],65,[72,66,64,84][k])]),bt:[0,1,7,8],dp:[hs(h,30,13),hs(h,30,18),hs(h,10,30),hs(h,10,38)]})})}
Object.assign(WORLDS[11],{arena:true,blurb:'THE PvP ARENA: players only, no monsters. Your PvP mode decides who you can attack (open the PvP panel: Lawful, Hostile or Carnal). Death costs nothing.'});
WORLDS.unshift(WORLDS.splice(11,1)[0]); /* the Arena is World 0, the hunting worlds are Worlds 1-15 */
const REALMS=['Mortal Body','Qi Gathering','Foundation','Golden Core','Nascent Soul','Soul Severing','Void Walker','Dao Seeker','Immortal Ascendant','Celestial Sovereign','Heavenly Monarch','Primordial Lord','Eon Walker','Chaos Sage','Karma Emperor','Samsara Breaker','Origin Seeker','Dao Paragon','Genesis Ascendant','Eternal Emperor'];
const ZD=[600,900,1200,1450,1800,2200,2600,3000,9999].map(d=>d<9999?d*MAP_K:d);
let ZONES=[];
const BASE=[{r:13,s:78},{r:14,s:70},{r:17,s:66},{r:15,s:86},{r:15,s:92},{r:17,s:98},{r:16,s:96},{r:24,s:72},{r:21,s:112}];
let TYPES=[];
let BOSSES=[];
const TIER=['Jade','Azure','Golden','Crimson','Violet','Frost','Thunder','Void','Celestial','Starfall','Primal','Eternal','Dao','Ashen','Lotus','Phantom','Sovereign','Immortal','Mythic','Boundless','Heavenly','Radiant','Abyssal','Astral','Supreme'];
const STY=[['pierce','Piercing Ray',3.4,16,2],['fan','Blossom Volley',1.5,20,3],['nova','Qi Burst',3,26,5],['meteor','Falling Star',4.5,32,7],['chain','Storm Chain',2.2,24,4],['drain','Soul Siphon',2.4,28,8],['might','Titan Might',0,30,22],['mend','Lotus Ward',0,36,14]];
const TCOL=['#9fe8c8','#8fd0ff','#ffd27a','#ff8a6a','#c9a6ff','#9fe0ff','#fff08a','#b08aff','#ffe9a8','#ffb0e0','#ff9a6a','#fff6d6','#ffffff','#c8c8c8','#ff7fa8','#7fffd4','#ffc04d','#a0b8ff','#ff6f61','#d4ff7a','#f0a0ff','#80e8ff','#ff8f40','#b5a0ff','#ffffff'];
const TL={pierce:'Piercing bolt',fan:'Bolt volley',nova:'Burst',meteor:'Meteor',chain:'Chain lightning',drain:'Life drain',might:'ATK buff (half shared with nearby party)',mend:'Heal + ward (heals nearby party for half)',heal:'Heal (heals nearby party for half)',strike:'Melee strike',cleave:'Melee arc cleave',leap:'Melee leap strike',flurry:'Melee flurry',kunai:'Dagger volley',shadowstep:'Teleport behind + backstab',venom:'Poison (damage over time)',bladestorm:'Spinning blades',smoke:'Speed + ATK buff, brief invulnerability',execute:'Bonus damage on wounded foes',siphon:'Melee strike that heals you',rush:'Dash that cuts through everything',
 charge:'Rush to a target up to 400 away, hit it + short shield',bash:'Melee hit + small shield',quake:'Ground slam with aftershocks',bulwark:'Big shield + damage reduction',roar:'Shout: area damage, ATK buff (shared with party) + taunts nearby monsters',counter:'Area hit, stronger when wounded',hammer:'Heavy smash with splash',ironskin:'Heavy damage reduction + heal',shockwave:'Wide shockwave in a line',
 arrow:'Long-range piercing arrow',volley:'Wide arrow volley',rain:'Arrow rain (3 waves)',blast:'Explosive arrow with splash',eagle:'+25% crit chance + ATK buff',gale:'Leap back + speed + arrows',trap:'Thunder zone (6 pulses)',stormarrow:'Arrow that jumps between foes',
 wolves:'Summon spirit wolves that fight for you',soulburst:'Soul blast, restores Qi',wail:'Double area wail',chains:'Chains hit up to 4 nearby foes',soulheal:'Heal + Qi (heals nearby party for half)',harvest:'Area damage that heals you',guardian:'Shield + a guardian spirit',spiritbomb:'Delayed huge blast'};
/* v5_136 Qi cost of every level-unlocked skill = old cost + 25% of its unlock level (starters at level 1 unchanged) */
const QI_LV_ADD=.25;
/* v5_137 every cast costs an extra 10% of the player's current level in Qi, on top of the skill's own cost (read everywhere through skCost) */
const QI_PLVL_ADD=.1;
const QI_COST_MUL=.891; /* v5_188 another -10% (.99 x .9) */
/* history: v5_140 final Qi cost reduced by 10% (x.9); v5_162 then +10% on every skill of every class (x.9 x1.1 = x.99) */
const skCostAt=(s,l)=>Math.max(1,Math.round((s.cost+Math.round(l*QI_PLVL_ADD))*QI_COST_MUL));
const skCost=s=>skCostAt(s,typeof P!=='undefined'&&P&&P.lvl?P.lvl:1);
/* v5_229 COST RULE: a skill that heals HP (with or without giving Qi back) is paid with Qi; a skill that gives Qi back and does NOT heal HP is paid with HP (QI_REGEN_T). Today that is only soulburst (Soul Burst line).
   soulheal, mend, sg_c25, sg_s25 and sg_s300 also heal HP, so they went back to a Qi cost. Add a type to QI_REGEN_T only if it restores Qi and never heals HP.
   v5_188 Qi-REGEN skills were paid with HP instead of Qi (history: soulburst, soulheal, mend + signature sg_c25 / sg_s25 / sg_s300).
   v5_188e HP price = a FIXED % of your MAX HP per skill (it does not change as you level). The % is the skill's Qi cost as a share of the class's max Qi, both taken at the skill's own unlock level (skHpPct, cached in s._hp).
   A cast needs remaining HP >= QI_REGEN_SAFE (2) x the HP price, otherwise it does not cast. */
const QI_REGEN_T={soulburst:1};
const QI_REGEN_SAFE=2;
const skHp=s=>!!QI_REGEN_T[s.t];
const skHpPct=s=>{if(s._hp==null){const l=Math.max(1,s.lv|0),c=s.c||0;s._hp=skCostAt(s,l)/Math.round((60+l*4)*(CLB[c].qi||1)*QI_MUL)}return s._hp};
const skHpCost=s=>Math.max(1,Math.round(maxHp()*skHpPct(s)));
const skCanPay=s=>skHp(s)?P.hp>=skHpCost(s)*QI_REGEN_SAFE:P.qi>=skCost(s);
const skPay=(s,hpc)=>{if(skHp(s))P.hp=Math.max(1,P.hp-(hpc==null?skHpCost(s):hpc));else P.qi-=skCost(s)};
const skCostLbl=s=>skHp(s)?(Math.round(skHpPct(s)*1000)/10)+'% of max HP (needs HP \u2265 2x cost)':skCost(s)+' Qi';
const SKILLS=[{n:'Sword Wave',t:'pierce',m:2.2,cost:10,cd:1.2,lv:1,col:'#cfe8ff',tier:0},{n:'Whirling Blade',t:'nova',m:2.6,cost:22,cd:4,lv:1,col:'#ff8c6e',tier:-1},{n:'Lotus Mend',t:'heal',m:.35,cost:30,cd:10,lv:1,col:'#5fd3a5',tier:0}];
/* a new skill every 5 levels (k = 1..200 -> level k*5). kk keeps each skill as strong as the old every-10-levels skill of the same level */
for(let k=1;k<=200;k++){const y=STY[(k-1)%8],tr=Math.floor((k-1)/8),kk=k/2;SKILLS.push({n:TIER[tr]+' '+y[1],t:y[0],m:y[2]*(1+kk*.06),cost:Math.round(y[3]*(1+kk*.05))+Math.round(k*5*QI_LV_ADD),cd:y[4],lv:k*5,col:TCOL[tr],tier:tr>>1,k:kk})}
/* MELEE skills (strike / cleave / leap / flurry): appended after the ranged ones so saved skill ids stay valid. A starter at level 1, then one every 10 levels
   (level 10..1000), cycling the 4 types through the 25 tiers. They need an enemy within ~170 (leap: 360) and spend nothing when there is none. */
const MST=[['strike','Heavy Strike',4.4,16,2.5],['cleave','Crescent Cleave',3.4,24,4],['leap','Leaping Slash',5.2,30,6],['flurry','Hundred Cuts',4.0,26,4]],MELEE=[SKILLS.length];
SKILLS.push({n:'Heavy Strike',t:'strike',m:3.4,cost:14,cd:2.5,lv:1,col:'#ffb37a',tier:0});
for(let k=1;k<=100;k++){const y=MST[(k-1)%4],tr=Math.floor((k-1)/4);MELEE.push(SKILLS.length);SKILLS.push({n:TIER[tr]+' '+y[1],t:y[0],m:y[2]*(1+k*.06),cost:Math.round(y[3]*(1+k*.05))+Math.round(k*10*QI_LV_ADD),cd:y[4],lv:k*10,col:TCOL[tr],tier:tr>>1,k:k})}
/* ---------- CLASSES ----------
   Class 0 = Cultivator (every skill above; they have no .c field). Class 1 = Night Blade: its own skills, marked c:1, appended here so old
   saved skill ids stay valid. Night Blade: +10% crit chance, -10% max HP. A new Night Blade skill every 5 levels (200), cycling the 8 types
   through the tiers like the Cultivator; three starters at level 1. Switch class in the Skill Book (K); each class keeps its own slot layout. */
const CLASSES=[
 {n:'Cultivator',d:'Ranged qi spells, heals and melee strikes. The all-rounder: +5% crit chance, +20% max Qi, +10% DEF.'},
 {n:'Night Blade',d:'Shadow assassin: teleport strikes, poison, blade storms and speed. +10% crit chance, -10% max HP.'},
 {n:'Iron Guardian',d:'Armored bruiser: shields, damage reduction and ground-shaking slams. +25% max HP, +40% DEF, +10% move speed, -35% PvP damage from enemies in melee range. Iron Charge closes the gap on enemies that run away.'},
 {n:'Storm Archer',d:'Long-range marksman: piercing arrows, volleys, traps and speed. Gale Step empowers your next arrows (+40%). +15% crit chance, +10% move speed.'},
 {n:'Spirit Summoner',d:'Spirit caller: wolves (up to 3) and a guardian spirit that focus your target, soul blasts and soul healing. +62.5% max Qi, -5% max HP.'}];
/* passive class bonuses: crit = extra crit chance, hp / def / qi / spd = multipliers */
const CLB=[{crit:.05,qi:1.2,def:1.1},{crit:.10,hp:.9},{hp:1.25,def:1.4,spd:1.1},{crit:.15,spd:1.1},{qi:1.625,hp:.95}];

/* ---------- PET STATS FOR THE OWNER (v5_219, per species since v5_220) ----------
   The summoned pet gives its owner TWO stats, fixed by the pet's SPECIES (PET_PAIR, indexed by species: 0 Chicken, 1 Dragon, 2 Fairy, 3 Phoenix, 4 Tiger, 5 Wolf), whatever class the owner is:
   Dragon ATK + DEF (powerful, armoured) | Fairy DEF + accuracy (protective, precise magic) | Phoenix HP + evasion (rebirth, hard to catch) | Tiger ATK + evasion (fierce, agile) | Wolf HP + accuracy (tireless hunter) |
   Chicken HP + evasion (it runs away; it is weak anyway). Each of ATK / HP / DEF / accuracy / evasion is given by exactly two of the five special pets.
   The size comes from the pet's class F..S (PET_GF = fraction of the S value). A Chicken counts as a Class F pet at half strength.
   PET_STAT_S = value at class S: ATK / HP / DEF in % of the owner's own value, ACC in points, EVA in %-points. Tune here. */
const PET_GF=[.2,.3,.42,.56,.72,.88,1],PET_CHICKEN_K=.5;
const PET_STAT_S={atk:10,hp:12,def:12,acc:8,eva:4};
const PET_PAIR=[['hp','eva'],['atk','def'],['def','acc'],['hp','eva'],['atk','eva'],['hp','acc']];
const PET_FLAT={acc:1,eva:1}; /* these two are added as points; ATK / HP / DEF are multipliers (1 + pct/100) */
let _pcK='',_pcV={};
/* the owner's bonus from the summoned pet for one stat: a fraction for atk / hp / def (0.1 = +10%), points for acc / eva; 0 when no pet or the stat is not in the pet's pair */
function petPct(k){
  const pk=P.pet;if(!pk)return 0;
  if(pk!==_pcK){
    _pcK=pk;_pcV={};const a=pk.split(':'),s=a[0]|0,c=a[1]|0,g=PET_GF[Math.max(0,Math.min(6,c))]*(s===0?PET_CHICKEN_K:1);
    for(const st of (PET_PAIR[s]||[]))_pcV[st]=PET_STAT_S[st]*g*(PET_FLAT[st]?1:.01);
  }
  return _pcV[k]||0;
}
const CLS_ORDER=[[['pierce'],['nova'],['mend','heal'],['meteor'],['chain'],['might'],['drain'],['fan'],['strike'],['cleave'],['leap'],['flurry']],
 [['kunai'],['shadowstep'],['venom'],['bladestorm'],['smoke'],['execute'],['siphon'],['rush']],
 [['bash'],['bulwark'],['quake'],['charge'],['roar'],['counter'],['hammer'],['ironskin'],['shockwave']],
 [['arrow'],['volley'],['eagle'],['rain'],['blast'],['stormarrow'],['trap'],['gale']],
 [['wolves'],['soulburst'],['soulheal'],['wail'],['chains'],['harvest'],['guardian'],['spiritbomb']]];
const NB_T=[['kunai','Phantom Kunai',1.7,14,1.6],['shadowstep','Shadow Step',4.6,22,5],['venom','Venom Needle',1.3,20,3.5],['bladestorm','Blade Dance',1.1,34,6],['smoke','Smoke Veil',0,28,14],['execute',"Reaper's Mark",4.0,26,5],['siphon','Blood Fang',3.6,24,4],['rush','Umbral Rush',3.2,28,5]],NBK=[];
const hsl2hex=(h,s,l)=>{s/=100;l/=100;const a=s*Math.min(l,1-l),f=n=>{const k=(n+h/30)%12;return Math.round(255*(l-a*Math.max(-1,Math.min(k-3,9-k,1))))};return '#'+[f(0),f(8),f(4)].map(v=>v.toString(16).padStart(2,'0')).join('')};
SKILLS.push({n:'Phantom Kunai',t:'kunai',m:1.5,cost:12,cd:1.4,lv:1,col:'#c7a8ff',tier:0,c:1},{n:'Shadow Step',t:'shadowstep',m:3.6,cost:20,cd:5,lv:1,col:'#a98cf0',tier:0,c:1},{n:'Smoke Veil',t:'smoke',m:0,cost:26,cd:14,lv:1,col:'#9aa6c8',tier:0,c:1});
for(let k=1;k<=200;k++){const y=NB_T[(k-1)%8],tr=Math.floor((k-1)/8),kk=k/2;NBK[k]=SKILLS.length;SKILLS.push({n:TIER[tr]+' '+y[1],t:y[0],m:y[2]*(1+kk*.06),cost:Math.round(y[3]*(1+kk*.05))+Math.round(k*5*QI_LV_ADD),cd:y[4],lv:k*5,col:hsl2hex((262+tr*11)%360,75,70),tier:tr>>1,k:kk,c:1})}
const CLS_STORE=new Array(CLASSES.length).fill(null); /* saved slot layouts of the classes that are NOT in use */
/* classes 2-4: same scheme as the Night Blade (3 starters at level 1, then 200 skills, one every 5 levels, 8 types cycling through the tiers).
   Rows: [type, name, damage x ATK, Qi cost, cooldown]. Starters: [type, name, damage, cost, cooldown, colour]. */
/* v5_86 Iron Guardian attack skills hit 60% harder: DEF/HP raise its power rating but it could not out-damage the Night Blade's burst + mobility */
const IG_DMG_MUL=1.6;
/* v5_87 Iron Guardian melee guard: PvP hits from an attacker within IG_GUARD_R units are reduced by IG_GUARD (fades against a much higher level attacker) */
const IG_GUARD=.35,IG_GUARD_R=300;
const CLS_GEN=[
 {c:2,hue:28,t:[['bash','Shield Bash',3.2,14,2.5],['quake','Earthquake',2.4,26,5],['bulwark','Bulwark',0,28,12],['roar','War Cry',1.6,30,10],['counter','Retaliation',2.2,24,6],['hammer','Hammer Smash',4.4,26,5],['ironskin','Iron Skin',0,26,16],['shockwave','Seismic Wave',2.6,28,5]],
  st:[['bash','Shield Bash',3.0,12,2.5,'#ffcf8a'],['bulwark','Bulwark',0,26,12,'#e3b559'],['quake','Earthquake',2.2,24,5,'#d9a066'],['charge','Iron Charge',1.6,18,7,'#ffb36b']]},
 {c:3,hue:135,t:[['arrow','Piercing Arrow',3.0,14,1.8],['volley','Arrow Volley',1.4,24,4],['rain','Arrow Rain',1.4,32,8],['blast','Explosive Arrow',3.4,24,4],['eagle','Eagle Eye',0,26,16],['gale','Gale Step',1.2,22,8],['trap','Thunder Trap',1.3,28,10],['stormarrow','Storm Arrow',2.4,28,5]],
  st:[['arrow','Piercing Arrow',2.6,12,1.8,'#9fe8c8'],['volley','Arrow Volley',1.2,22,4,'#7fe0b0'],['eagle','Eagle Eye',0,24,16,'#ffe27a']]},
 {c:4,hue:190,t:[['wolves','Spirit Wolves',1.6,30,12],['soulburst','Soul Burst',2.6,24,4],['wail','Wraith Wail',2.0,32,7],['chains','Ghost Chains',2.0,26,5],['soulheal','Soul Mend',.25,28,10],['harvest','Soul Harvest',2.4,30,6],['guardian','Phantom Guardian',.8,28,14],['spiritbomb','Spirit Bomb',5.0,36,8]],
  st:[['wolves','Spirit Wolves',1.4,28,12,'#9fe0ff'],['soulburst','Soul Burst',2.3,22,4,'#80e8ff'],['soulheal','Soul Mend',.25,26,10,'#8ff0c4']]}];
const CLK=[null,NBK,[],[],[]]; /* CLK[class][k] = skill id learned at level k*5 */
for(const g of CLS_GEN){
  const gm=g.c===2?IG_DMG_MUL:1;
  for(const y of g.st)SKILLS.push({n:y[1],t:y[0],m:y[2]*gm,cost:y[3],cd:y[4],lv:1,col:y[5],tier:0,c:g.c});
  for(let k=1;k<=200;k++){const y=g.t[(k-1)%8],tr=Math.floor((k-1)/8),kk=k/2;CLK[g.c][k]=SKILLS.length;
    SKILLS.push({n:TIER[tr]+' '+y[1],t:y[0],m:y[2]*gm*(1+kk*.06),cost:Math.round(y[3]*(1+kk*.05))+Math.round(k*5*QI_LV_ADD),cd:y[4],lv:k*5,col:hsl2hex((g.hue+tr*11)%360,75,70),tier:tr>>1,k:kk,c:g.c})}
}
/* ---------- v5_160 SIGNATURE SKILLS ----------
   One UNIQUE skill per class at each milestone level (Lv 25 / 50 / 100 / 200 / 300 / 500 / 750 / 1000), 40 in all. They are extra: the normal skill of that level is still learned.
   Appended after every older skill so saved skill ids stay valid. Each has its own type (sg_*), handled by SIGF (after useSkill).
   Row = [type, name, damage x ATK (base, grows with level like every skill), Qi cost, cooldown, description, glyph, sound family]. m = 0 -> a buff / utility skill (no reach check). */
const SIG_LV=[25,50,100,200,300,500,750,1000],SIG_HUE=[150,262,28,135,190];
const SIGD=[
 [['sg_c25','Heaven’s Breath',0,30,22,'Restores 35% Qi, heals you (nearby party for half) and +12% ATK for 8 s','❀','heal'],
  ['sg_c50','Mirror of the Dao',0,36,28,'8 s: reflects 50% of damage taken back to the attacker, plus 20% less damage taken','⬡','buff'],
  ['sg_c100','Lotus Domain',2.2,48,34,'Blooms a 250 radius lotus field: 6 pulses (1 s apart) that damage foes and heal you while you stand in it (per pulse)','✿','aoe'],
  ['sg_c200','Ten Thousand Swords',2.2,60,42,'24 spirit swords rain on the target area over 2.4 s, each one a small blast (per sword)','†','aoe'],
  ['sg_c300','Five Elements Cycle',2.4,70,46,'Five strikes, 0.6 s apart: Fire burst, Water burst + heal, Wood shield, Metal line, Earth quake (per strike base)','✵','explosion'],
  ['sg_c500','Dao Clone',2.2,80,52,'A clone of yourself fights for 12 s, striking your target every 0.55 s (per strike)','⚇','buff'],
  ['sg_c750','Heaven-Splitting Blade',16,95,58,'Marks a 720 long line, 1.1 s later a sword of light splits it for huge damage to everything inside','⚔','explosion'],
  ['sg_c1000','Immortal Ascension',0,120,76,'15 s Immortal Form: +40% ATK (half shared with party), +25% crit, -30% damage taken, 8% lifesteal and 3% HP regeneration every second','☀','buff']],
 [['sg_n25','Afterimage',0,28,20,'1.5 s untouchable, then 6 s of speed, +25% crit and +10% ATK','✵','dash'],
  ['sg_n50','Vampiric Edge',0,34,28,'8 s: every hit you land heals you for 20% of the damage (max 5% HP per hit), +10% ATK','♥','buff'],
  ['sg_n100','Death Mark',4,46,32,'Marks a foe for 5 s; all damage you deal to it is stored and released as a detonation (90% of it, capped) when the mark ends','☠','slash'],
  ['sg_n200','Thousand Needles',0.9,58,40,'30 needles in 3 s, each at a random enemy within 300 (per needle)','✴','proj'],
  ['sg_n300','Nightshade Bloom',0.7,68,44,'A poison cloud (230 radius) at the target: 10 pulses 0.5 s apart, each 15% stronger than the last (per pulse base)','❀','aoe'],
  ['sg_n500','Reaper’s Verdict',10,78,50,'Teleport behind a foe and execute it: more damage the lower its HP. If it dies, EVERY other cooldown resets','⚔','dash'],
  ['sg_n750','Eclipse Cross',6,92,56,'Two crossing blade lines (660 long) carve an X at the target after 0.7 s; the centre is hit by both plus a blast','✖','slash'],
  ['sg_n1000','Shadowless Massacre',3,110,72,'3 s untouchable: 10 teleport strikes on random enemies within 520, then a 260 radius finale (per strike; finale 3.5x)','❂','dash']],
 [['sg_g25','Stoneskin Oath',0,32,24,'Shield worth 25% max HP for 8 s and 25% less damage taken for 6 s','◆','buff'],
  ['sg_g50','Thorned Bulwark',0,38,30,'8 s: reflects 80% of the damage monsters deal to you and 30% less damage taken','⬢','buff'],
  ['sg_g100','Juggernaut Rush',5,50,32,'Barrel 420 forward in a crushing line (110 wide), damaging everything in it and gaining a 10% max HP shield','⇒','dash'],
  ['sg_g200','Unyielding Vessel',2.5,62,42,'6 s: absorbs all damage taken (up to 80% of max HP), then releases 150% of it as a 300 radius shockwave plus a hit','◎','smash'],
  ['sg_g300','Iron Banner',1,72,48,'Plants a 280 radius banner for 10 s: you take 20% less damage and regain HP inside it, monsters are taunted and it pulses damage (per pulse)','⚑','buff'],
  ['sg_g500','Mountain Crash',11,84,54,'1 s untouchable wind-up, then slams down in a 300 radius crater for huge damage and a 20% max HP shield','⛰','smash'],
  ['sg_g750','Stone Sentinels',1,94,58,'Four stone sentinels fight beside you for 12 s (per strike) and you gain a 15% max HP shield','♖','buff'],
  ['sg_g1000','Avatar of the Mountain',1.8,115,78,'15 s: 50% max HP shield, -45% damage taken, reflect 50%, +30% ATK, and a ground pulse every 1.5 s (per pulse)','♔','buff']],
 [['sg_a25','Windrunner',0,26,20,'6 s: +35% speed, +25% crit and +40% damage on Piercing / Volley arrows','⇠','dash'],
  ['sg_a50','Phoenix Arrow',5,38,30,'A flaming arrow (720 range) that leaves burning ground for 4 s (burn = 30% per second)','✹','explosion'],
  ['sg_a100','Skyfall Volley',0.5,50,34,'Three waves of nine arrows, 0.25 s apart (per arrow)','⤗','proj'],
  ['sg_a200','Trap Field',3,60,40,'Three hidden traps around the target blast together after 1 s, then a big centre blast (traps 1x, centre 1.5x)','⌖','lightning'],
  ['sg_a300','Ricochet Frenzy',3.2,70,44,'An arrow ricochets up to 8 times between nearby foes, hitting 12% harder with every bounce','↻','lightning'],
  ['sg_a500','Dragon Sniper',18,82,52,'0.8 s aim, then one guaranteed-crit shot (900 range) of huge damage','⌖','proj'],
  ['sg_a750','Starfall Barrage',1.8,94,58,'16 falling stars over 3.2 s crash around the target area (per star)','★','explosion'],
  ['sg_a1000','Tempest Ascendant',0.4,112,76,'12 s: +35% ATK, +25% crit, speed, and a piercing arrow flies at the nearest enemy every 0.4 s (per arrow)','⚝','lightning']],
 [['sg_s25','Soul Lantern',0,30,22,'A lantern heals you (nearby party for half) and restores Qi every 2 s for 12 s','❂','heal'],
  ['sg_s50','Pack Frenzy',0.8,40,28,'Fills your wolf pack to 3 and makes every spirit strike twice as fast and 50% harder, +3 s','♘','buff'],
  ['sg_s100','Phantom Procession',1.4,52,34,'Two waves of 12 ghosts fly outward in a ring (per ghost)','✵','proj'],
  ['sg_s200','Soul Web',0,62,40,'Links up to 6 nearby monsters for 8 s: 40% of the damage dealt to one is shared with the others','⛓','lightning'],
  ['sg_s300','Ancestral Chorus',0,72,44,'You and your party: +25% ATK for 10 s (party gets half), heals 15% and restores Qi','♪','buff'],
  ['sg_s500','Spectral Dragon',4.5,84,50,'A dragon sweeps a 760 long line out and back (two hits, per pass)','❧','aoe'],
  ['sg_s750','Phantom Legion',.9,96,56,'Calls three extra wolves (up to 6) and a guardian spirit with a 20% max HP shield, for 12 s (per strike)','♘','buff'],
  ['sg_s1000','Netherworld Gate',0.9,116,72,'Opens a 340 radius gate for 6 s: 12 pulses that damage foes and heal you, then a huge collapse (per pulse; collapse 6x)','❂','explosion']]];
const SIGK=[{},{},{},{},{}]; /* SIGK[class][level] = skill id */
const SIGR={sg_c100:260,sg_c200:520,sg_c300:520,sg_c500:420,sg_c750:700,sg_n100:460,sg_n200:300,sg_n300:420,sg_n500:460,sg_n750:420,sg_n1000:520,
 sg_g100:420,sg_g200:300,sg_g300:280,sg_g500:300,sg_g750:240,sg_g1000:240,sg_a50:720,sg_a100:600,sg_a200:520,sg_a300:520,sg_a500:900,sg_a750:520,sg_a1000:700,
 sg_s50:480,sg_s100:440,sg_s500:700,sg_s750:480,sg_s1000:520}; /* reach of every attack-type signature skill (attack mode and auto-cast only fire with a target inside it) */
for(let c=0;c<SIGD.length;c++)SIGD[c].forEach((y,i)=>{const lv=SIG_LV[i],kk=lv/10;SIGK[c][lv]=SKILLS.length;TL[y[0]]=y[5];
  SKILLS.push({n:y[1],t:y[0],m:y[2]*(1+kk*.06),cost:Math.round(y[3]*(1+kk*.05))+Math.round(lv*QI_LV_ADD),cd:y[4],lv,col:hsl2hex((SIG_HUE[c]+i*14)%360,80,68),tier:Math.floor(lv/80),k:kk,c,sig:1})});
/* v5_77: skills that heal you (all classes: Lotus Mend, Lotus Ward, Soul Siphon, Iron Skin, Soul Mend, Soul Harvest, Blood Fang) heal HEAL 50% less and have a 2x cooldown */
const SKILL_HEAL_MUL=.5,HEAL_CD_MUL=2,HEAL_SKILL_T={heal:1,mend:1,drain:1,siphon:1,ironskin:1,soulheal:1,harvest:1};
for(const q of SKILLS)if(HEAL_SKILL_T[q.t])q.cd*=HEAL_CD_MUL;
const SKILL_CD_ADD=6; /* v5_123 +3 s, v5_133 +3 s more (total +6 s): every skill of every class has this much extra cooldown (skill book, cooldown overlay and casting all read q.cd) */
for(const q of SKILLS)q.cd+=SKILL_CD_ADD;
/* v5_149 Spirit Summoner (class 4): every skill (attack, heal, summon) has half the final cooldown, so it is the fastest class (avg ~8.2 s; others 12-15.6 s). 1 = same as the other classes. */
const SUMMONER_CD_MUL=.5;
for(const q of SKILLS)if(q.c===4)q.cd=Math.round(q.cd*SUMMONER_CD_MUL*10)/10;
const NSLOT=14,AUTO_SLOTS=12, /* slots 1-12 can auto-cast; R and T (13, 14) never do */
  SCD=new Array(SKILLS.length).fill(0),EQ=[0,1,2,MELEE[0],-1,-1,-1,-1,-1,-1,-1,-1,-1,-1];
/* per-slot auto-cast switch (used while auto-hunting). Drag a skill slot upward to flip it. */
const AUTOSK=new Array(NSLOT).fill(true);
/* slot hotkeys: 12 round slots, then the two large ones */
const SLOTKEYS=['1','2','3','4','5','6','7','8','9','0','-','=','r','t'];
/* v5_277 UNIQUE (signature) skills live ONLY in the large R and T slots (12, 13). Anything of that kind found in a round slot is moved to a free R / T slot, or unequipped. */
const isSigSlot=i=>i>=AUTO_SLOTS;
function fixSig(){for(let i=0;i<AUTO_SLOTS;i++){const q=SKILLS[EQ[i]];if(!q||!q.sig)continue;const e=EQ.findIndex((v,j)=>isSigSlot(j)&&v<0);if(e>=0){EQ[e]=EQ[i];AUTOSK[e]=true}EQ[i]=-1}}
/* potion cooldowns (5s) */
const pot={hp:0,qi:0,tp:0,ck:0};


function rngSeed(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const R=rngSeed(20261101);
const rnd=()=>Math.random();
const dist=(ax,ay,bx,by)=>Math.hypot(ax-bx,ay-by);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

/* ---------- accessory gear: dropped by bosses, tempered at the forge ----------
   Each boss kill drops one piece. Its GRADE is the world it came from (1-12): higher grade = bigger base stats.
   Drops go into the bag; equip them yourself (the old piece goes to the bag and the slot keeps its forge level).
   st = { stat: [bonus per grade, bonus per forge level] }. Tune freely. */
const GEAR_DROP_CHANCE=1;
const GEAR=[
 {k:'ear',n:'Earrings',ic:'E',st:{crit:[1,.4],cdb:[2,.3],pab:[1.5,.25],bsa:[1.5,.25]}},
 {k:'ring',n:'Ring',ic:'R',st:{atk:[8,5],acc:[.8,.25],bab:[2,.3],mab:[1.5,.25],qrg:[.05,.01]}},
 {k:'neck',n:'Necklace',ic:'N',st:{hp:[50,30],cdr:[1,.3],bdr:[1,.3],mdr:[.8,.25],qrg:[.05,.01]}},
 {k:'glove',n:'Gloves',ic:'G',st:{aspd:[.5,.5],acc:[1,.4],bab:[1.5,.3],bsd:[.8,.25]}},
 {k:'boot',n:'Boots',ic:'B',st:{def:[3,2],spd:[.1,.15],eva:[.6,.2],pdr:[.8,.25]}},
 {k:'legs',n:'Legguards',ic:'L',st:{def:[4,2.5],hp:[20,12],eva:[.5,.15],mdr:[.8,.25]}},
 {k:'brace',n:'Bracelet',ic:'W',st:{atk:[4,3],crit:[.5,.25],cdb:[1.5,.25],bsa:[1.2,.2]}},
 {k:'belt',n:'Belt',ic:'T',st:{hp:[35,20],def:[1.5,1],cev:[.8,.25],pdr:[.8,.25],bsd:[.8,.25]}},
 /* Primary weapon and robe replace the old fixed Blade / Robe. core = the forge level lives in P.wlv / P.alv (so old saves keep their level and the
    forge bonus is applied in atkVal / maxHp / defVal). With nothing equipped you still wield the plain Blade / Robe and can forge it. */
 {k:'wpn',n:'Primary Weapon',ic:'P',st:{atk:[12,7],acc:[.8,.25],cdb:[1.5,.25],mab:[1.2,.2]},core:'wlv'},
 {k:'wpn2',n:'Secondary Weapon',ic:'S',st:{atk:[5,3],aspd:[.3,.25],cev:[.6,.2],pab:[1.5,.25]}},
 {k:'robe',n:'Robe',ic:'O',st:{def:[5,6],hp:[40,40],cdr:[1,.3],bdr:[1,.3]},core:'alv'}];
const STAT_LBL={crit:'% crit chance',atk:' ATK',hp:' HP',aspd:'% attack speed',def:' DEF',spd:'% move speed',eva:'% evasion',acc:' accuracy',cev:'% crit EVA',cdb:'% crit ATK DMG',cdr:'% crit DMG reduction',bab:'% bash ATK DMG',bdr:'% bash DMG reduction',pab:'% PvP ATK DMG',pdr:'% PvP DMG reduction',mab:'% monster ATK DMG',mdr:'% monster DMG reduction',bsa:'% boss ATK DMG',bsd:'% boss DMG reduction',qrg:'% Qi regen / sec'};
/* Boss gear is RANDOM. Rarity decides how many stats an item has and how strong the rolls are:
   Common = slot stat only, low roll | Rare = +1 random stat | Epic = +2 | Legendary = +3 and the best rolls.
   lo/hi = roll multiplier range, ex = extra random stats, w = drop weight (%), cls = bag colour class.
   Every stat is  grade x per-grade value x roll  (x a small boss-level bonus). Tune freely. */
const RAR=[
 {n:'Common',c:'#c4cdd2',cls:'cm',lo:.6,hi:.9,ex:0,w:55},
 {n:'Rare',c:'#5aa9ff',cls:'',lo:.9,hi:1.2,ex:1,w:28},
 {n:'Epic',c:'#c07bff',cls:'pu',lo:1.2,hi:1.6,ex:2,w:13},
 {n:'Legendary',c:'#ffb02e',cls:'leg',lo:1.6,hi:2.2,ex:3,w:4}];
/* v5_143 SPECIAL stat: Qi regen (% of max Qi per second), Ring + Necklace only. Value per grade; not in STATBASE so it never rolls as a random extra on other gear.
   Not touched by the global gear / forge multipliers (the numbers in GEAR are the real ones). Total from gear is capped at QRG_CAP. */
const SPECIAL={qrg:.05},QRG_CAP=6;
const STATBASE={crit:1,atk:8,hp:50,aspd:.5,def:3,spd:.1,eva:.8,acc:1.2,cev:.8,cdb:2,cdr:1,bab:2,bdr:1,pab:1.5,pdr:1,mab:1.5,mdr:.8,bsa:1.2,bsd:.8}; /* value per grade of an extra stat (before the .7 extra-stat factor) */
/* ---------- STAT BALANCE (tune here) ----------
   Power now comes from three sources that should stay in proportion at any stage: LEVEL ~55%, GEAR ~25%, FORGE ~20%
   (measured for ATK / HP / DEF with forge level ~ level/8). Before this pass gear was only ~9% and forge ~35%.
   GEAR_MULT_FLAT  scales the per-grade base of flat stats (ATK, HP, DEF) so a better-grade drop really matters.
   GEAR_MULT_PCT   same for % stats (milder: they hit caps).
   FORGE_MULT      scales every forge-per-level bonus (gear, Blade and Robe). */
const GEAR_MULT_FLAT=.5,GEAR_MULT_PCT=.2,FORGE_MULT=.18,FORGE_MULT_PCT=.08,FLAT_STATS={atk:1,hp:1,def:1},GEAR_VER=5; /* v5_73: lowered again (flat .8->.5, % .35->.2, flat forge .3->.18, % forge .15->.08). v5_71: gear roughly halved (flat 1.6->.8, % 0.7->.35, flat forge .6->.3, % forge .3->.15). v5_69: 2.8->1.6, 1.8->.7 */
const GEAR_OLD={3:[1.6,.7],4:[.8,.35]}; /* [flat, %] item scale of each earlier gear version: a save with that gv holds rolled stats on it and is scaled by new/old */
const gearMul=k=>SPECIAL[k]?1:FLAT_STATS[k]?GEAR_MULT_FLAT:GEAR_MULT_PCT;
const gearMulFrom=v=>k=>SPECIAL[k]?1:FLAT_STATS[k]?GEAR_MULT_FLAT/GEAR_OLD[v][0]:GEAR_MULT_PCT/GEAR_OLD[v][1];
const r2=v=>Math.round(v*100)/100;
for(const q of GEAR)for(const k in q.st)q.st[k]=[r2(q.st[k][0]*gearMul(k)),r2(q.st[k][1]*(SPECIAL[k]?1:FLAT_STATS[k]?FORGE_MULT:FORGE_MULT_PCT))];
for(const k in STATBASE)STATBASE[k]=r2(STATBASE[k]*gearMul(k));
const BLADE_ATK=7*FORGE_MULT,ROBE_DEF=6*FORGE_MULT,ROBE_HP=40*FORGE_MULT; /* Blade / Robe forge bonus per level */
const rd1=v=>Math.max(.1,Math.round(v*10)/10);
function rollRarity(){let t=rnd()*100;for(let i=0;i<RAR.length;i++){t-=RAR[i].w;if(t<0)return i}return 0}
function rollGear(q,g,f,r){
  const A=RAR[r],st={},lf=.85+.3*clamp(f,0,1),roll=()=>(A.lo+rnd()*(A.hi-A.lo))*lf;
  for(const k of Object.keys(q.st))st[k]=SPECIAL[k]?r2(Math.max(.01,g*q.st[k][0]*roll())):rd1(g*q.st[k][0]*roll());
  const pool=Object.keys(STATBASE).filter(k=>!(k in st));
  for(let i=0;i<A.ex&&pool.length;i++){const k=pool.splice(Math.floor(rnd()*pool.length),1)[0];st[k]=rd1(g*STATBASE[k]*.7*roll())}
  return {slot:q.k,g,r,st,col:A.c};
}
const gearScore=o=>{let v=0;for(const k in o.st)v+=o.st[k]/(STATBASE[k]||SPECIAL[k]||1);return v};
/* old saves have no rolled stats: they become Common items with the old fixed stats */
function fixGear(o,q){if(o.g>0&&(!o.st||typeof o.st!=='object')){o.r=0;o.st={};for(const k of Object.keys(q.st))o.st[k]=o.g*q.st[k][0]}if(!(o.r>=0&&o.r<RAR.length))o.r=0;if(!o.st)o.st={};addQrg(o,q)}
/* v5_143 old rings / necklaces have no Qi regen: give them the mid roll of their rarity for their grade (forge level adds on top by itself) */
function addQrg(o,q){if(o.g>0&&q&&q.st.qrg&&!('qrg' in o.st)){const A=RAR[o.r|0];o.st.qrg=r2(Math.max(.01,o.g*q.st.qrg[0]*(A.lo+A.hi)/2))}}

/* ---------- player ---------- */
const P={x:C,y:C+110,r:14,lvl:1,exp:0,hp:100,qi:60,coins:0,gold:0,ore:0,wlv:0,alv:0,
  face:0,anim:0,mvAmt:0,dir:1,atkCd:0,bf:0,bfT:0,sh:0,shT:0,inv:0,hurt:0,dead:0,swing:0,target:null,mv:null,task:null,mine:0,qiT:0,pvpT:0,pvpKills:0};
let PVPLVL=0,PVPMODE=false; /* v5_158 PvP mode 0 Peaceful / 1 Lawful / 2 Hostile / 3 Carnal (saved, sent to the server), and the 'ATK Players Only' toggle */
P.gear={};for(const g of GEAR){P.gear[g.k]={g:0,lv:0,r:0,st:{}};if(g.core)Object.defineProperty(P.gear[g.k],'lv',{enumerable:true,get:()=>P[g.core],set:v=>{P[g.core]=v}})}
P.cls=0;P.rsv=-1;P.rsvT=0;P.rsvA=-1;P.vlT=0;P.drT=0;P.dr=0;P.ceT=0;P.spirits=[];P.dcd=0;P.dashT=0;P.dvx=0;P.dvy=0;P.pots={hp:0,qi:0,tp:0,ck:0};P.tp=0;P.tpx=0;P.tpy=0;P.autoPot=true;P.apHp=35;P.apQi=20;P.fightBack=true;P.tapMove=true;P.joySmall=false;P.recent=[];
/* the core slots (weapon / robe) already add their ATK / DEF / HP forge bonus in atkVal / defVal / maxHp; every other stat gets it here */
const CORE_FORGED={atk:1,def:1,hp:1};
/* v5_148 PERCENT FORGE (replaces the v5_143 exponential flat forge). The forge no longer adds a flat amount of ATK / HP / DEF: that was huge at level 1 (+100 gave x200 power)
   and still too strong at level 1000. Now the bonus is a PERCENTAGE of the character's level + gear stats, so it is the same at any character level, and it follows a curve:
   fraction(forge) = (forge / 100) ^ FORGE_CURVE.  A full set at +100 gives +FORGE_MAX_PCT (40%) ATK, DEF and HP; the Blade / Robe / each slot gets its share (its old per-level weight).
   Example (curve 2, 40% for a full set): +10 = 0.4% | +30 = 3.6% | +50 = 10% | +70 = 19.6% | +90 = 32.4% | +100 = 40%. Low forge adds little, high forge adds more.
   % stats (crit, attack speed, damage boosts ...) use the same curve: forgeEff(lv) = fraction x FORGE_PCT_REF 'steps' of their per-level value (+100 = FORGE_PCT_REF steps; was 871).
   Tune FORGE_MAX_PCT, FORGE_CURVE (1 = linear, higher = more back-loaded) and FORGE_PCT_REF here. */
const fg2=v=>Math.round(v*100)/100;
const FORGE_MAX_PCT=.40,FORGE_CURVE=2,FORGE_PCT_REF=140;
/* v5_396 FORGE BASELINE: on top of the % forge bonus, every forge level adds a flat amount of ATK / DEF / HP (forge level x FORGE_BASE) to each slot that has that stat
   (e.g. +10 on a piece with ATK = +20 ATK; a piece without ATK / DEF / HP gets nothing for that stat). The Blade / Robe always count (their stats are ATK / DEF + HP). It is added before
   the % multipliers, like the gear's own flat stats. Tune FORGE_BASE here. */
const FORGE_BASE={atk:2,def:.5,hp:3};
const forgeBase=(q,k,lv)=>q.st[k]&&FORGE_BASE[k]?FORGE_BASE[k]*clamp(lv|0,0,FORGE_MAX):0;
const forgeFrac=lv=>Math.pow(clamp(lv|0,0,FORGE_MAX)/FORGE_MAX,FORGE_CURVE); /* 0..1 along the forge curve */
const forgeEff=lv=>forgeFrac(lv)*FORGE_PCT_REF; /* 'steps' of per-level bonus for the % stats */
const forgeGain=lv=>forgeFrac(lv+1)-forgeFrac(lv); /* fraction of the curve the NEXT forge level adds */
const FLAT_W={};for(const k in FLAT_STATS){FLAT_W[k]=0;for(const q of GEAR)if(q.st[k])FLAT_W[k]+=q.st[k][1]} /* total per-level weight of every slot for ATK / HP / DEF */
const slotFlatPctF=(q,k,fr)=>q.st[k]?FORGE_MAX_PCT*q.st[k][1]/FLAT_W[k]*fr:0; /* this slot's share of the % bonus for a curve fraction */
const slotFlatPct=(q,k,lv)=>slotFlatPctF(q,k,forgeFrac(lv));
function flatForgePct(k,slot){let t=0;for(const q of GEAR){const o=slot(q);if(o&&(q.core||o.g>0))t+=slotFlatPct(q,k,o.lv)}return t} /* total % bonus (0.4 = +40%) of ATK / HP / DEF; the Blade / Robe slots always count */
const forgeP=k=>flatForgePct(k,q=>P.gear[q.k]);
const GQ={};for(const q of GEAR)GQ[q.k]=q;
/* forge % text of the Blade / Robe (core slots) for a curve fraction */
const corePctArr=(q,fr,lv)=>{const b=k=>lv==null?'':'+'+fg2(forgeBase(q,k,lv))+' '+k.toUpperCase()+', ';return q.k==='wpn'?[b('atk')+'+'+fg2(slotFlatPctF(q,'atk',fr)*100)+'% ATK']:[b('def')+'+'+fg2(slotFlatPctF(q,'def',fr)*100)+'% DEF',b('hp')+'+'+fg2(slotFlatPctF(q,'hp',fr)*100)+'% HP']}; /* lv given: also the flat forge baseline */
function gearStat(key){let v=0;for(const q of GEAR){const o=P.gear[q.k],a=q.st[key];if(q.core||o.g>0)v+=forgeBase(q,key,o.lv);if(o.g>0){v+=o.st[key]||0;if(a&&!FLAT_STATS[key])v+=forgeEff(o.lv)*a[1]}}return v} /* v5_148 ATK / HP / DEF forge is a % (forgeP), the other stats keep a per-level add */
const gearName=(q,o)=>RAR[o.r|0].n+' '+TIER[o.g-1]+' '+q.n;
const critChance=()=>Math.min(.75,.15+P.lvl*.0001+gearStat('crit')/100+(CLB[P.cls].crit||0)+(P.ceT>0?.25:0));
const atkCd=()=>.55/(1+Math.min(60,gearStat('aspd'))/100);
const moveSpd=()=>200*(1+Math.min(25,gearStat('spd'))/100)*(P.spdMul||1)*(P.vlT>0?1.35:1)*(CLB[P.cls].spd||1)*(P.slowT>0?SLOW_HIT_MUL:1)*(P.sprT>0?SPRINT_MUL:1);
/* v5_277 getting hit (monster or player) slows you 10% for SLOW_HIT_T s (refreshed, never stacks); the Sprint button gives +30% while you keep tapping it (each tap = SPRINT_T s) */
const SLOW_HIT_MUL=.9,SLOW_HIT_T=2,SPRINT_MUL=1.3,SPRINT_T=3,SPRINT_SHOW_T=3; /* v5_279 the Sprint button appears after SPRINT_SHOW_T s of running (was 5); getting hit hides it and slows you 10% */
const SPRINT_ICO='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAQd0lEQVR42u2deZRcVRHGf6+7Z0PUEBVlERWVRYmoAT0sKphAUJFARKMoRgSjsgoKQXDnuODCsAkuhCBgQAUURBJAATVqJAi4gCKEPQiiMIGYZGZ68Y/71Xk1j+6eXl73dGbmndNnet68bapuVX31Vd37ov6BZbRgywF5fd8V2Bt4LTAVKAEPAzcDS4G7dFwWKDDBtlzK14v0Mw/sA5wA7A50lTn2IOAp4KfAV6WILFCUkibElklZ+JGEfRawBNizgvBtezYwD7gF+LAsIOcUOWkBdSgy0s/FwLuAQaAHGAauB34NPAB0A9sBewE76/xeYCEwBThtIrmjNBWQB74l4a8D+oDrgAXA7WXO+QywnwS+NTCk8/8JXD1RlJCGC8pK+G8BjpEg+4DzFAdu1zG5xCcCrgTeBPxZllEAvq1gXZwIrigNBVjAPFk/u4HfAB9NoJt84lPUsY/Iap7Qvq2Aw3Td7KQCRj+/CGyvgFuUz/+UvmdGcSNDCtIrgW/qe0kIKTfpgmo/fw8JLAMsB1bU4cMLcjUXA2v0/VXAK6SMzKQCRt9e5b7/LpETjLaZr38YuFP7uqSAeq4zIRVg/n8Tt++RJp7jUbdv6qQCat+G3ffeBoRW0qcvER8m84AaqYeHJMBIAblUJ51QlOJe7vY9qucbz0iokFYidrNTxgzgWUrGohoUYfzPzsDLtO9h4CbHK01aQBUEg3D/v4AXCsd/TFlt9yiuJHJoaYFT2Brgkzp/PBJzGWAtcHmUAh1tAvwi8DnFg0HlBbcI0RQZyXKa4Es69xjgdJ1bcpB2vG/LMwlBZh1tUKsALOE6HbhP5/aJz5khoRZcjLCgm9f+45zwuzTqJ4LwATbx1G+hgqlknAArIZgM8CTwAeBXEuLzCWTcQn3+KrMDeB6wG3AUMBNYryB8p3x/txQ7ntHn/4CFUf/AsoyEeDDwdo3em4GfAXckToqoXDAxWuJtwCXAczXKLc7cB/xbFrYVsKlTfBb4vTihR5lAW9Q/sKwbuBCYW4an+R3wY+DnwKpE8C6VUYaVIneQW5lR5d6mnEHgu8CnZSHjffSPcN9R/8CyE4BTJfDuCgc+AdwI/Egu5omE0ItOaJ4D2p9Q8dpBENOU1i2f/x0Cbf0X4opacaJZwJ3Atvr9IgJ/fyDwxgow9SHgF7KMZS4L9vEicgEaKfgEp+TVihdXJ3KBEhNsi/oHlq0CNpPQdpfbyQKvAWYDc4BpFc6/Q7HiMkZWvcwVdQFnA/NdoL1fCv4TccmymVEfdXi2XA3AEPUPLLtBmH1YQXIB8MOEMHeT0PZTAC3nz5dLEVcp4D5bsWV/4vrwCuDdhNpwbrxnubVawEzBxchh9csUFO9x6AbgOQqscwm9PpuUueYaXW9L4A3E9eGrhLSekmUMp8BDlYSm9nXAoBPYU4Pm6wRgnqxEy1gm/F65iuc5P/1fZbbn6sQejWTbNhdsnUuo6/aUeRBLrs4R5i+SXrE9ktB/Cby5gwf51XLllHO1GQnkUmAn4CcOCU0hFMivA3aU8DMSdI7A+59HaC95LXAScGvi+l2ypCPc/Qo1CDVb4+jPMZJB7cTt5VQhJc0CvD9+j1DLS90IXgt8hVC3HXQ8TjIxywo9vQt4HfA9KXc0lBPVoJxKid8MQhE/14HCXy8PsrySBXgyLuMOegFwCnFngyVNK4DjCU1WXnEGQfNVyLpKQozc3zdTsH+Q0LIyGp1dC93dEbF2NAuoJLC9gW8Ikg47ZvNM4AvC89kyVoCzkEINgn+J3NQ8R1HMVNI3WszI0Nlly1I1mJ2pgFsNW18H7EJoni05a/iE+KLZDufm3PkF3bRQIebY37YDziA0Zh3vhE+FoF42nXf37MRPcTQ/Wklr1ii7VgF2d2W+xtVsoyTsQmAL54qyFRKljBPWjsD3lYwdrZzBtpWyhqVVLGhc0aKMQpiZAFcQ+n+OA552hN3B+ts8J2BDMlknxKIC9GJZz2HKjO05/gZ8XIjqnDqoiYiRtYxWflJ3dfVUxLyv31ax4Z3OxDLCvMcD/0icuweh6jU7kfBBqJqdIQg8WEPgHneZcL3neMj6IeDLSsosSK8W/Py9Erv3KJjjLCGSOztbaCffAClnipwiKqVVmbBdc0hJ3//SRF+N1oQ9ZN1CSpjn9mXKBPZsQgnTCVUy76bq+afM9VwNzGrTgP0x8L5KmL4VMaAa8ihq1K2SJcwG/l7hmllCLeFPxLNoTmLklKZ6hV/Sdaa30WNM1/+XWu7RbPaYdzj8KuAGsZ17iYxbRyi2XK5scB/C1KWCsuVpzgoKdboFI7s+AhxO6wv5Q4TJJPk0lRClOEtyNCFaEnejIG0kmuJ9TQTdDSUTTt0FUSWByzm/niFucbHc4iuOQzpQOUGxwWcpORqkXZ+OVYAJJO8CapF4NoyZ7rVCQKasE5tEL8U2fzpaAbW6DLOCPHCAs4JxPyVprBVQ0D2XAr+VwHuEiEpNKLXjM95OUYC3gq+6WDBHFEShgWcqtYBAa1tgH4sihnFFSwjtLe+Q0E8UIorqVGQvofacS0lwBdEja9uBssZCATaveGMJzyZz7E0o3tfzj2cJvUwHpvyMVyqfyY83F2R4fyqhW2CGEpwMoYF3XY1JjimoR0lf2ttMNzii8WIBRuK9UMLfmbhZ6zQCi5qpEeoZ/l8LHEnouIjcp1EIbT/PJVDutT5PxyvA3M6LRZ69xgn/y4R1I7J1/rPGql6sTyvAQrEdo7JdI/8VEv62xM1aJysnaLQ3tNSA4mp1zYV2uYV2CP/VwDWEtkZbzOM4oJ/mG3NbIai2FYNybRD+dPn8zYh7ROcTasITvj+0VQqw3s83EQr3U/V7Dng/oS7cSuE3E4wbCd6lTlJATsKeAVxB6HgwQu692tdq4TcllCbuOeYKsJH/TgLX36MHGyQUYK4lnc7o0QQxhbAKVysXfTIA8CDweKNKyLVg5M8VLLR6wIC4npvcMa1KKkuEntZrCX1L7dgeJrTH/6WRvCGT4sjPE2rDi93oeJwwa/Imd0wtz+T7inyBp5bRv6OEP8QobYEpbVsS1kZtaG2jNCwgq1F9OKGd3eYXrNLIuL3Gke/7RYtVjilWScwyhLr0rcDrdc8sYcZOnrirOy0XlCFM07qi0dwhl4LbyROWKPuGg5krCSznXTUE3IxTIsoZ9tVI7iNMZ7qeUEMoULl+bAJ5GjiE0JfULaXeIgDQm7ILtH6hhgNxM0V5E8RRhG5poxbuUBC+j+rF9mwi6dlZ13o3ccui35YTekZvHUWp9rf5hPnH9lxHykLT5neiBJfUFgVYwJum0WVx4DYJf1UV4WcTvnkXQtviHOLOiUwF97KaMFHwNzUqYTGhxmDrVeyqZ7S/Rym5oqaQQzMKOFpCM184q4rw/TziIqFf9Eq5irmJ4/5IYEcPAy4grno9R+e8gZHLIJSjEjIa9St1XC/wA8JaRqVEvtDMh3YrwIrp3YT+HkM8Jwv1dFUY+dZVYM1ZN2o0F50F3UjosNuVMB1qofz5vgTquUhYg+LnihF5yhfyLR48IWSWV3yaRqC+C3RIA0AzMHQKofk2IrCbtznllEM32wqhLJESfFf1ElnPWwkddqaQnBS9VImcLfq6KaGcuR1xiTO52UTxZYTZnj16zvlyS3k6YF5ZMwpY74TdRSgxluNgzF19ntDFPKjz1kvYexKmu17HyBk0wzpuSIK63rmqIUJT8FLCLMRKlmD806k6tk/7zgVeSdyrtEEpwPzn0/KvNj3pEOKG3XLbbe58E8psJWnJqUuVRvOVxKvqDhHmll2jZKiSWzFLO5SwFE4kN7aIeA3raEOzAEMyl+jh1wPHyt/acsTJgHiaXFCvBHqoaIMkHK202Wi+TPfp1n23kQt7UQUlGIJ6RPfM6bzdCDNBxzQeNKoAE+r5hOlJvfpHFwEfJJ6s4WFaQQL4j/ZtpSAb1fEc5rcvInRF90qYOygmPJ/yvUUWJ65RcO+VK1wg95cfKyU0qgAT6jrCDJh7JfBBQb15TglWW+0irJTyMXfsW4We6gmI5o7OU/7Qq+d4vWLKFMq3ORYcWvuDgnKBMJtncxpvEB6zIGwPfD+hp+de4uVnLihjCeZCLldG2qPR+1nlBPUowa51JqGhq0/X2kW8zLPKCNRw+7AGyADxDJ+Fiax2g1AALuiudEroUhwwSxhylmCj8ARRCrbM8fnOfUR1uqNTCZPGe5Ur7EmY8NfFM99BYM97t2iPblmPvXCoQPV33nScArwgTAkriRdsvcC5o5wbhWsVSNfqn34Z8aosmTrvnSWsWfp1YCMJ1BYO9GtaJK3nYrmxPrnDUxSYh9sZD9LyeV4J+8gSyimh243Cvwo52WIgByo+1ItK7HoL5JL6pIQ5jsZILmdg7ulYwry2bt1zkWJImrJpiwK8Eu5x7siUYOhoyFEV3QqAizVy83InW9cZEEtOaccQui36CNNJ36/fCwklWG6wxrnJYSVn324nNE1by94SZjl3lFdM8IHZ2MgjCZx/JLLts9T//piSU9p8wvIJtoD4oYT5yMl3lJnl2AowtiDVQYK4bXFFrTAzg4n3OHdksPMCN+Ks3PgkoaBj7YtzxfEM1/l8JeduDlHCZpZwhBJBE2qUyA/OEjrr0bP1K7douSW0ys8NO3c0y0HUfCImGEV9BfF7Z/pkKY08n6eHDyK0QpolHKtAm08kiWY5H5clZnXOhXKNLYWnrQw0+TJK6EoEZithFgmLuBpHvz+1F/ErcT95QnXteuJ5B5/RZ8i5I1PA44TXKWb0XK8Tsiq0kjVtdaSvFJh9srZOo24JYUVFo663b+IZi46jmkOooG2k308hvJvAW4I95w3Alxx1fYRo8JbFg3ZArXKBOZmsFYDHHGOa0Qhs5hltZK+RRS13HNA35XLKJYlfkiL69OzfEWnYknjQLu7DB+ZZiWRtkZBKkZGrtW+fwn2LLtDvR1iZy9DOOQrWwy5hs8+HRRqiDH1hq6jrdpJPwwlL8O7oPAlohTt+szKBtVHlW5PYO5R4Gdo5n7g61u1IvAcERXOONDyRFhRw2s3+5aso4RJC747VBTZO8b7G8awSTWEWOCi0c0AiSewidHWf5QjGkwi1h1Rd0ViU4yqhox79Xkxp5FeywAekhAeJFwa8VPt8kpgVvfE3yalPmXaqsHSs6qHl0FGWkW9cWt3CWHQ3oRDzGPFiIj8hnrVp+9YJNVmMmCOuKK2eojEtSCdZVO+OCsRv7IhaZAl3aNT/xyWAPyW0xAy7+15D6ICOCGXP6WnKbqzfVlQOom4kgdzahvtaJ99qjfCNCVW16bKEHsHYP7pzp6U5MDrhdVHeHc0kvLvgixp5rVw31NzRcgXhQcWfqaIwdiBesPwed97mGzIKqiYMK29+gFDhGqL1U43MHd1EqEdYL9KLlJlvzzPXCeoajwrwmWuW9nYo5OVqlggGZ6SILWWFmzLy5UYD41UBpoQC7V+0dZC48etgYvr8pYR2l12cJT6U5o07cc39sdosB7hEnNH52reTS+ayTgGl8WgBnaKERYQpV0Ya+pk5/5pUQHtQ2bmE5RS6XSB+SpxSagqYdEHP3EoOovZLAV/T31YRXm4UTSqgPZaQJXRq5EVdnErKK+f+HyrUdniINHprAAAAAElFTkSuQmCC';
const realmIdx=()=>Math.floor((P.lvl-1)/10);
const realmName=i=>i<REALMS.length?REALMS[i]:'Sovereign Tier '+(i-REALMS.length+1);
const maxHp=()=>Math.round((100+P.lvl*32+gearStat('hp'))*(1+forgeP('hp'))*(1+realmIdx()*.1)*(CLB[P.cls].hp||1)*(1+petPct('hp')));
const qrgVal=()=>Math.min(QRG_CAP,gearStat('qrg')); /* v5_143 gear Qi regen, % of max Qi per second */
const QI_MUL=1.5; /* v5_143: max Qi reduced by 25% (was 2 since v5_123 = 2x max Qi). 1 = base pool, 2 = the old doubled pool */
const maxQi=()=>Math.round((60+P.lvl*4)*(CLB[P.cls].qi||1)*QI_MUL);
const atkVal=()=>Math.round((10+P.lvl*3.5+gearStat('atk'))*(1+forgeP('atk'))*(1+realmIdx()*.12)*(1+(P.bfT>0?P.bf:0))*(1+petPct('atk')));
/* DEF now grows with level (3 per level, +4% per realm) and armor level. Shared defense curve (keep equal to pDef* in game.go):
   reduction = def / (def + PDEF_K + attackerLevel*PDEF_K_LV), capped at PDEF_CAP. The ATTACKER's level is in the formula, so
   the same DEF protects less against a higher-level monster or player. */
const PDEF_K=10,PDEF_K_LV=3,PDEF_CAP=.75;
const defRedAt=(def,atkLv)=>Math.min(PDEF_CAP,Math.max(0,def)/(Math.max(0,def)+PDEF_K+atkLv*PDEF_K_LV));
/* level gap, monster hitting a player: monster above you hits up to +60% harder, far below you hits down to 40% */
/* v5_91 monster attack: x3 base (MON_ATK_MUL), and a monster above your level hits harder the bigger the gap: +3% per level, up to +300% (was +1%/level, max +60%). Below you: unchanged (down to x0.4) */
const MON_ATK_MUL=3;
const monGap=(mLv,pLv)=>{const g=mLv-pLv;return g>=0?1+Math.min(3,g*.03):Math.max(.4,1+g*.01)};
/* level gap, you hitting a monster: monsters above your level shrug off more damage (x1/(1+0.03*gap), down to x0.2) */
const atkGap=(mLv,pLv)=>{const g=mLv-pLv;return g>0?Math.max(.2,1/(1+g*.03)):1};
const defVal=()=>Math.round((P.lvl*3+gearStat('def'))*(1+forgeP('def'))*(1+realmIdx()*.04)*(CLB[P.cls].def||1)*(1+petPct('def')));
/* ---------- EVASION + ACCURACY ----------
   Evasion: % chance to dodge a monster / player hit completely (base 5% + gear, capped at EVA_CAP). An attacker above your level pierces it:
   -EVA_LV_PEN %-points of dodge per level above you.
   Accuracy: base 100 + gear. Your hit chance on a monster = (Accuracy - monster evasion) / 100, never below ACC_MIN_HIT, never above 100%.
   Monster evasion = 4% (8% for bosses) + 1.5% per level the monster is above you (max +30%). A miss deals no damage but still pulls aggro.
   Equipment: Gloves roll accuracy, Boots roll evasion, and any Rare+ piece can roll either as an extra stat. Tune the constants below. */
const EVA_BASE=5,EVA_CAP=50,EVA_LV_PEN=.4,ACC_BASE=100,ACC_MIN_HIT=.2;
const EVA_PER_LV=.02,ACC_PER_LV=.04; /* level scaling: +0.02% evasion, +0.04 accuracy per level */
const evaVal=()=>Math.min(EVA_CAP,EVA_BASE+P.lvl*EVA_PER_LV+gearStat('eva')+petPct('eva'));
const accVal=()=>ACC_BASE+P.lvl*ACC_PER_LV+gearStat('acc')+petPct('acc');
/* ---------- CRIT STATS (all in %, each = level part + gear + forge) ----------
   Crit chance      15% base +0.01% per level + gear (cap 75%).
   Crit ATK DMG boost  added to the 180% crit multiplier: +0.05% per level + gear.   crit multiplier = 180% + boost.
   Crit EVA         lowers the chance that a monster's hit is a crit: monster crit chance = MON_CRIT (12%, +8% bosses, +0.5% per level it is above you, max +15%) - Crit EVA.
                    +0.03% per level + gear, capped at CEV_CAP. Also gives a chance to turn a crit from another player into a normal hit.
   Crit DMG reduction  cuts the extra damage of a crit you take (a monster crit is x1.5, a player crit loses part of its bonus): +0.03% per level + gear, capped at CDR_CAP. */
const CDB_PER_LV=.05,CEV_PER_LV=.03,CDR_PER_LV=.03,CEV_CAP=75,CDR_CAP=90,MON_CRIT=12,MON_CRIT_MUL=1.5;
const cdbVal=()=>P.lvl*CDB_PER_LV+gearStat('cdb');
const cevVal=()=>Math.min(CEV_CAP,P.lvl*CEV_PER_LV+gearStat('cev'));
const cdrVal=()=>Math.min(CDR_CAP,P.lvl*CDR_PER_LV+gearStat('cdr'));
const critMul=()=>CRIT_MUL+cdbVal()/100;
/* ---------- BASH + PVP STATS (all in %, level part + gear + forge) ----------
   Bash = your basic attack (the auto-attack swing, not skills).
   Bash ATK DMG boost  +% damage on basic attacks (+0.05% per level).
   Bash DMG reduction  -% damage from monster hits - monsters strike with basic attacks (+0.03% per level, cap BDR_CAP).
   PvP ATK DMG boost   +% damage you deal to players, basic attacks and skills (+0.03% per level).
   PvP DMG reduction   -% damage you take from players (+0.03% per level, cap PDR_CAP). The server still caps a single PvP hit at 10% of max HP. */
const BAB_PER_LV=.05,BDR_PER_LV=.03,PAB_PER_LV=.03,PDR_PER_LV=.03,BDR_CAP=75,PDR_CAP=75; /* v5_96 BDR_CAP 75 */
const babVal=()=>P.lvl*BAB_PER_LV+gearStat('bab');
const bdrVal=()=>Math.min(BDR_CAP,P.lvl*BDR_PER_LV+gearStat('bdr'));
const pabVal=()=>P.lvl*PAB_PER_LV+gearStat('pab');
const pdrVal=()=>Math.min(PDR_CAP,P.lvl*PDR_PER_LV+gearStat('pdr'));
/* ---------- MONSTER + BOSS STATS (all in %, level part + gear + forge) ----------
   Monster ATK DMG boost  +% damage to normal monsters (+0.04% per level).   Boss ATK DMG boost  +% damage to bosses (+0.04% per level).
   Monster DMG reduction  -% damage from normal monsters (+0.03% per level, cap MDR_CAP).   Boss DMG reduction  -% damage from bosses (+0.03% per level, cap BSD_CAP).
   They stack (multiplied) with Bash DMG reduction on monster hits. */
const MAB_PER_LV=.04,BSA_PER_LV=.04,MDR_PER_LV=.03,BSD_PER_LV=.03,MDR_CAP=75,BSD_CAP=75; /* v5_96 MDR_CAP 75 */
/* v5_93 level-gap dominance for monster hits: Bash / Monster / Boss DMG reduction count x(1-D), D=clamp((monsterLv-yourLv)/MON_DOM_GAP,0,1) - a monster far above you ignores them (same idea as PvP) */
const MON_DOM_GAP=400,monDom=lv=>clamp(((lv||0)-P.lvl)/MON_DOM_GAP,0,1);
const mabVal=()=>P.lvl*MAB_PER_LV+gearStat('mab');
const bsaVal=()=>P.lvl*BSA_PER_LV+gearStat('bsa');
const mdrVal=()=>Math.min(MDR_CAP,P.lvl*MDR_PER_LV+gearStat('mdr'));
const bsdVal=()=>Math.min(BSD_CAP,P.lvl*BSD_PER_LV+gearStat('bsd'));
const monCritChance=(lv,boss)=>Math.max(0,MON_CRIT+(boss?8:0)+Math.min(15,Math.max(0,(lv||0)-P.lvl)*.5)-cevVal())/100;
const evaChance=atkLv=>Math.max(0,evaVal()-Math.max(0,(atkLv||0)-P.lvl)*EVA_LV_PEN)/100;
const monEva=m=>(m.boss?8:4)+Math.min(30,Math.max(0,m.lvl-P.lvl)*1.5);
const hitChance=m=>clamp((accVal()-monEva(m))/100,ACC_MIN_HIT,1);
const EXP_LV_MULT=2; /* base EXP is multiplied by level x this value (set to 0 for the original curve) */
const EXP_NEED_K=.5; /* EXP needed per level is multiplied by this (1 = previous curve, .5 = half) */
const expNext=()=>Math.max(1,Math.round(EXP_NEED_K*(EXP_LV_MULT?P.lvl*EXP_LV_MULT:1)*40*Math.pow(P.lvl,1.45)*(1+Math.max(0,P.lvl-100)/150)));
P.hp=maxHp();

let auto=false,started=false,time=0;
/* ---------- multiplayer state (see the multiplayer client section further down) ---------- */
const NET={ws:null,on:false,joined:false,id:0,name:'Wanderer',peers:new Map(),online:0,counts:[],pendingEnter:-1,sendT:0,infoT:0,infoKey:'',fails:0,giveUp:false,rt:0,lastMsg:0,olKey:''};
let MP=false; /* true while the shared server world is loaded; false = classic solo simulation */
/* character LOOK: one integer (see AL3D.look in models3d.js) = palette + hair + outfit + headwear + aura.
   It is saved with the character (browser + account) and in its own backup key, so it survives logout, and it is
   re-applied to the 3D model every frame if the model ever disagrees (the model is built before you log in). */
let SKIN=0;const LOOKS=[0,0,0,0,0]; /* one wardrobe look per class (LOOKS[P.cls] is kept in SKIN while that class is active) */
const DEFSKIN={n:'Wanderer',skin:'#e9c9a4',hair:'#14181c',robe:'#2f4a5a',trim:'#e3b559',sash:'#e3b559',boot:'#1d2830',hs:0,ot:0,hw:0,au:0,pi:0,ge:0};
const _skc=new Map();
function skinOf(i){
  i=i|0;if(!window.AL3D)return DEFSKIN;
  let r=_skc.get(i);
  if(!r){const A=AL3D,l=A.look(i),pal=A.SKINS[l.p%A.SKINS.length];
    r=Object.assign({},pal,{pi:l.p%A.SKINS.length,hs:l.h%A.HAIRS.length,ot:l.o%A.OUTFITS.length,hw:0,au:l.a%A.AURAS.length,ge:l.g&1,ar:l.r%A.ARMORS.length,ax:0});_skc.set(i,r)}
  return r;
}
const SK=()=>skinOf(SKIN);
/* look value + class bits (21-23): this is what the 3D rig and other players receive, so class gear shows for everyone */
const SKW=()=>(SKIN|((P.cls&7)<<21))>>>0;
function mixc(a,b,f){const A=parseInt(a.slice(1),16),B=parseInt(b.slice(1),16),m=(x,y)=>Math.round(x+(y-x)*f);return '#'+((1<<24)|(m(A>>16,B>>16)<<16)|(m((A>>8)&255,(B>>8)&255)<<8)|m(A&255,B&255)).toString(16).slice(1)}
function normLook(v){
  v=v|0;if(!window.AL3D)return v>>>0;
  const A=AL3D,l=A.look(v);l.p%=A.SKINS.length;l.h%=A.HAIRS.length;l.o%=A.OUTFITS.length;l.w=0;l.a%=A.AURAS.length;l.g&=1;l.r%=A.ARMORS.length;l.x=0;   /* v5_298 no Accent option any more: saved / other players' accents are ignored */
  return A.packLook(l);
}
const lookKey=()=>'al_look_'+(AUTH.email||'');
function applyLook(sk){
  SKIN=normLook(sk);
  if(window.AL3D&&T3.rig&&T3.rig.skin!==SKW())AL3D.setSkin(T3.rig,SKW());
  try{localStorage.setItem(lookKey(),String(SKIN))}catch(e){}
}
/* a change from the wardrobe: apply, save to browser + account right now (not after the 4 s delay) and tell other players */
function setLook(sk){applyLook(sk);save();cloudFlush();netInfo(true);wdRender()}
function cycleSkin(){toggleWardrobe()}
/* a class starts from the cultivator's skin tone, gender and aura with default armor colours (hair Shaven = the original class silhouette) */
function classBase(sk){if(!window.AL3D)return sk|0;const l=AL3D.look(sk|0);return AL3D.packLook({p:l.p,h:7,o:0,w:0,a:l.a,g:l.g,r:0,x:0})}
/* saves before v5_53 (no "lkv") stored a class look with hair = accent colour and outfit = armor scheme of that class: convert them to the shared layout */
function migrateLook(v,c){
  if(!window.AL3D||c<1)return v|0;const l=AL3D.look(v|0);
  return AL3D.packLook({p:l.p,h:7,o:0,w:0,a:l.a,g:l.g,r:l.o>0?(c-1)*7+l.o+1:0,x:l.h&7});
}
function loadLooks(s){
  const cur=SKIN,has=Array.isArray(s.lk)&&s.lk.length>=CLASSES.length;
  if(has)for(let c=0;c<CLASSES.length;c++)LOOKS[c]=normLook(s.lkv>=2?(s.lk[c]|0):migrateLook(s.lk[c]|0,c));
  else for(let c=0;c<CLASSES.length;c++)LOOKS[c]=c===0?cur:classBase(cur); /* old saves: the stored look was the cultivator's */
  applyLook(LOOKS[P.cls]);
}

/* ---------- world ---------- */
const mons=[],ores=[],items=[],projs=[],fx=[],tele=[],texts=[],deco=[],delayed=[],bld=[];
/* v5_168 spatial grid of the scenery (trees, rocks, crystals, ruin blocks ...) so the player can collide with it: cell -> list of indexes into deco */
let DG=new Map();
/* v5_171 VILLAGES: every world has villages of houses, halls and watchtowers (bld). b = {x,y,hw,hh (half sizes), t (0 house, 1 hall, 2 watchtower), wh (wall height drawn),
   H (top height for collision / standing: Infinity = a pitched roof you cannot stand on; a watchtower has a flat top you can jump onto), wc / rc (wall / roof colour), fx,fy (door side)}.
   BG = grid cell -> buildings covering that cell (a building is listed in every 256-unit cell its footprint touches). */
let BG=new Map();
function buildBldGrid(){BG=new Map();for(const b of bld){const x0=((b.x-b.hw-14)/256)|0,x1=((b.x+b.hw+14)/256)|0,y0=((b.y-b.hh-14)/256)|0,y1=((b.y+b.hh+14)/256)|0;
  for(let gx=x0;gx<=x1;gx++)for(let gy=y0;gy<=y1;gy++){const k=gx*512+gy;let a=BG.get(k);if(!a)BG.set(k,a=[]);a.push(b)}}}
function bldWet(i,x,y,r){ /* v5_272 NOTHING IN THE WATER: the footprint (centre + 2 rings of 8 points out to radius r) must stay on dry ground, a little above the real water level of the world (worldWL, the same level the water surface is drawn at). Before, only the centre of a building was checked, only on island worlds, against height 2. */
  try{const f=mkH(i),wl=worldWL(i);if(wl<-1e4)return false;const lim=wl+10,cx=x-C,cy=y-C;r=r||0;
    if(f(cx,cy)<lim)return true;
    if(r>0)for(let q=0;q<8;q++){const a=q*.7854,ca=Math.cos(a),sa=Math.sin(a);for(const k of[.5,1])if(f(cx+ca*r*k,cy+sa*r*k)<lim)return true}
    return false}catch(e){return false}} /* WMAP / GKIT do not exist yet while World 1 is built at start-up (it is rebuilt right after): no check then */
/* v5_172 CULTURES: every world has its own architecture. Kinds: 0 cottage, 1 hall, 2 watchtower (flat top, standable), 3 pagoda, 4 skyscraper, 5 domed temple, 6 round tower, 7 yurt,
   8 obelisk, 9 ziggurat (3 standable tiers), 10 windmill, 11 crystal spire, 12 longhouse, 13 lighthouse, 14 well.
   home = [kind, weight] used for ordinary village buildings, land = tall / grand landmarks (lone, or the centre of a village, or a 'downtown' cluster).
   pal = [wallH,wallS,wallL, roofH,roofS,roofL, accentH,accentS,accentL]. */
const CUL=[
 {home:[[2,3],[22,3],[0,1],[14,1],[15,2]],land:[[35,3],[40,1],[9,3],[8,2],[18,3],[22,3],[6,2],[15,2]],pal:[35,12,48,20,20,30,45,70,60]}, /* Arena: ruined sandstone, henge, pyramids */
 {home:[[0,4],[29,3],[17,1],[7,1],[1,2]],land:[[36,4],[35,3],[37,3],[39,2],[38,2],[40,2],[41,3],[3,5],[29,4],[2,1],[10,1]],pal:[40,25,70,5,55,32,45,80,58]}, /* Ashen Reach: lacquered pagodas, torii shrines */
 {home:[[12,3],[0,2],[2,3],[25,3],[1,1]],land:[[6,3],[9,2],[32,3],[25,2],[4,1]],pal:[10,18,42,0,60,28,40,70,55]}, /* Crimson Dominion: war forts, smelters, beacons */
 {home:[[5,3],[16,3],[7,1],[0,2],[14,1]],land:[[11,4],[8,2],[28,3],[20,3],[4,2]],pal:[225,25,66,250,35,40,190,80,75]}, /* Starfall: observatories, mushrooms, storm rods, monoliths */
 {home:[[25,4],[12,2],[0,2],[2,2]],land:[[9,4],[32,3],[25,3],[4,1],[24,3]],pal:[15,15,28,10,70,34,28,100,55]}, /* Ember Throne: smelters, forge ziggurats, shard spires */
 {home:[[0,2],[5,3],[26,3],[7,1]],land:[[36,1],[41,1],[3,3],[26,4],[20,3],[4,3],[11,1]],pal:[50,20,82,195,45,48,48,90,62]}, /* Heavenfall: sky temples, celestial spires */
 {home:[[17,4],[0,3],[27,3],[14,2],[12,1]],land:[[38,1],[40,2],[13,5],[27,2],[5,2],[10,1],[3,1]],pal:[190,30,72,205,50,35,15,70,58]}, /* Tideglass: stilt harbour, shell domes, lighthouses */
 {home:[[16,4],[7,3],[17,2],[0,2],[10,1]],land:[[35,2],[36,2],[41,2],[37,1],[10,3],[15,3],[16,2],[3,1],[2,1]],pal:[30,32,45,110,40,30,85,60,55]}, /* Verdant: mushroom homes, stilt houses, windmills, henges */
 {home:[[2,3],[0,2],[26,2],[12,1]],land:[[28,4],[4,3],[26,3],[8,2],[24,2]],pal:[215,12,54,225,25,28,55,95,60]}, /* Stormcrown: storm rods, sky fortresses */
 {home:[[0,3],[30,2],[22,2],[1,1],[14,1]],land:[[23,5],[8,3],[6,2],[30,2],[5,1]],pal:[340,10,30,350,50,22,355,80,50]}, /* Bloodmoon: cathedrals, ruins, skull gates */
 {home:[[0,4],[7,3],[31,2],[14,2],[5,1]],land:[[36,1],[18,5],[9,3],[31,3],[8,2],[10,1]],pal:[38,50,66,30,60,45,45,95,58]}, /* Sunforged: pyramids, sundials, domes */
 {home:[[0,2],[24,3],[5,2],[20,2],[7,1]],land:[[11,4],[20,4],[24,3],[4,3],[8,1]],pal:[290,20,76,270,30,44,180,70,70]}, /* Mirrorveil: glass towers, monoliths, shards */
 {home:[[24,3],[2,3],[0,2],[6,1]],land:[[23,3],[20,2],[8,3],[24,3],[9,1]],pal:[265,15,24,275,35,20,285,80,58]}, /* Voidmaw: obsidian cathedrals, shard spires */
 {home:[[12,3],[30,2],[0,2],[15,1],[1,2]],land:[[19,5],[30,3],[6,2],[9,2]],pal:[45,22,74,20,40,36,10,80,52]}, /* Dragonbone: rib arches, skull gates, bone halls */
 {home:[[0,2],[31,3],[10,2],[7,1],[29,2],[14,1]],land:[[40,1],[21,5],[31,2],[4,3],[6,2],[10,2]],pal:[30,28,50,35,60,36,45,90,60]}, /* Chronos: clock towers, sundials, clockwork */
 {home:[[1,3],[26,2],[29,3],[5,2],[2,1]],land:[[4,3],[26,4],[20,3],[32,3],[8,2],[9,1]],pal:[55,10,84,45,40,40,48,100,64]}]; /* Heaven-Sundering: monuments, sky temples, beacons */
const KROUND=[6,7,10,13,14,15,16,20,24,27,28,31,32,38,40,41]; /* kinds with a circular footprint (hw = radius). v5_253 new kinds 15-32 (v5_262 PHILIPPINES: 33 bahay kubo, 34 bahay na bato, 35 The Ruins, 36 cathedral, 37 sugar mill, 38 Masskara monument, 39 capitol, 40 Spanish watchtower, 41 Mt. Kanlaon): 15 henge, 16 mushroom house, 17 stilt house, 18 pyramid, 19 rib arch, 20 crystal monolith, 21 clock tower, 22 ruins, 23 cathedral, 24 shard spire, 25 smelter, 26 sky temple, 27 shell dome, 28 storm rod, 29 torii shrine, 30 skull gate, 31 sundial, 32 beacon */
function genVillages(i,R2){
  bld.length=0;
  const arena=i===ARENA,cu=CUL[arena?0:Math.min(i,15)],P9=cu.pal,rr=(a,b)=>a+R2()*(b-a),pick=l=>{let t=0;for(const e of l)t+=e[1];let r=R2()*t;for(const e of l){r-=e[1];if(r<=0)return e[0]}return l[0][0]};
  const H=(h,sa,l)=>'hsl('+(((Math.round(h)%360)+360)%360)+','+Math.round(Math.max(0,Math.min(100,sa)))+'%,'+Math.round(Math.max(4,Math.min(96,l)))+'%)'; /* whole numbers only: three.js r128 cannot parse decimals in hsl() */
  const hm=()=>{let k=pick(cu.home);if(k===14&&R2()<.8)k=pick(cu.home.filter(e=>e[0]!==14));return k}; /* wells are rare */
  const sites=[],lo=arena?Math.round(RIM*.6):TOWN+700,hi=arena?RIM-200:RIM-380; /* arena: landmarks only in the outer ring (60%-RIM-200 of the radius), the middle stays open */
  /* v5_184 FLAT GROUND ONLY: a building site must be on gentle, even ground. relief = highest minus lowest terrain height over the site (centre + 2 rings of 8 points); sites on mountain flanks are rejected, so nothing hangs on a slope or sits on a peak */
  let hf=null;try{hf=mkH(i)}catch(e){} /* WMAP does not exist yet while World 1 is built at start-up: that world is plain low hills, no check */
  const relief=(x,y,r)=>{if(!hf)return 0;let lo2=1e9,hi2=-1e9;const s=(dx,dy)=>{const h=hf(x-C+dx,y-C+dy);if(h<lo2)lo2=h;if(h>hi2)hi2=h};s(0,0);for(let q=0;q<8;q++){const a=q*.7854;for(const f of[.5,1])s(Math.cos(a)*r*f,Math.sin(a)*r*f)}return hi2-lo2};
  const findSite=(r,fa,fd)=>{let best=null,bestR=1e9;const rr2=Math.min(r,230),lim=22+rr2*.12; /* allowed relief: ~35-50 units over the footprint */
    for(let t=0;t<110;t++){const a=fa!=null?fa+(R2()-.5)*.3:R2()*Math.PI*2,d=fa!=null?Math.max(lo,Math.min(hi,fd+(R2()-.5)*160)):lo+Math.sqrt(R2())*(hi-lo),x=C+Math.cos(a)*d,y=C+Math.sin(a)*d;
      if(sites.some(q=>Math.hypot(q.x-x,q.y-y)<q.r+r+130)||bldWet(i,x,y,Math.min(r,230)))continue;
      const rl=relief(x,y,rr2);if(rl<bestR){bestR=rl;best={x,y}}if(rl>lim)continue;const q={x,y,r};sites.push(q);return q}
    if(best&&bestR<=lim*1.6){const q={x:best.x,y:best.y,r};sites.push(q);return q}return null};
  let placed=[];
  const dims=(k)=>{ /* [hw, hh, wh, extra] */
    switch(k){
      case 0:return [rr(46,72),rr(40,62),rr(54,84)];case 1:return [rr(85,120),rr(56,78),rr(78,100)];case 2:{const w=rr(38,50);return [w,w,64]}
      case 3:{const w=rr(54,80),n=3+Math.floor(R2()*3);return [w,w,12+n*48+70,n]}
      case 4:{const v=Math.floor(R2()*3);if(v===2){const r=rr(48,66);return [r,r,rr(250,480),v]}return [rr(44,72),rr(44,72),rr(250,520),v]}
      case 5:{const w=rr(58,80);return [w,w*rr(.8,1.1),rr(70,90)+w*.9]}
      case 6:{const r=rr(36,52);return [r,r,rr(170,300)]}case 7:{const r=rr(34,46);return [r,r,78]}
      case 8:{const w=rr(22,30);return [w,w,rr(280,440)]}case 9:{const w=rr(110,150);return [w,w,78]}
      case 10:{const r=rr(34,44);return [r,r,rr(150,210)]}case 11:{const w=rr(30,44);return [w,w,rr(140,320)]}
      case 12:return [rr(100,140),rr(44,58),rr(52,70)];case 13:{const r=rr(34,46);return [r,r,rr(220,330)]}
      case 15:{const r=rr(70,100);return [r,r,rr(60,90)]}case 16:{const r=rr(36,56);return [r,r,rr(110,190)]}
      case 17:return [rr(50,70),rr(44,60),rr(90,120)];case 18:{const w=rr(90,140);return [w,w,rr(160,260)]}
      case 19:return [rr(70,100),rr(30,40),rr(180,260)];case 20:{const r=rr(30,44);return [r,r,rr(220,420)]}
      case 21:{const w=rr(34,46);return [w,w,rr(340,520)]}case 22:return [rr(80,120),rr(40,60),rr(90,170)];
      case 23:return [rr(60,80),rr(100,140),rr(200,320)];case 24:{const r=rr(46,70);return [r,r,rr(180,340)]}
      case 25:return [rr(60,84),rr(50,70),rr(150,230)];case 26:return [rr(70,100),rr(70,100),rr(140,220)];
      case 27:{const r=rr(44,66);return [r,r,rr(100,170)]}case 28:{const r=rr(22,30);return [r,r,rr(360,560)]}
      case 29:return [rr(40,56),rr(40,56),rr(100,140)];case 30:return [rr(70,96),rr(34,46),rr(160,230)];
      case 31:{const r=rr(60,90);return [r,r,rr(70,120)]}case 32:{const r=rr(26,36);return [r,r,rr(180,300)]}
      case 33:return [rr(40,54),rr(36,48),rr(72,92)];case 34:return [rr(76,100),rr(54,70),rr(104,132)];
      case 35:return [rr(92,122),rr(62,82),rr(130,190)];case 36:return [rr(60,80),rr(100,130),rr(210,300)];
      case 37:return [rr(72,92),rr(50,64),rr(300,440)];case 38:{const r=rr(38,50);return [r,r,rr(200,300)]}
      case 39:return [rr(104,132),rr(60,76),rr(150,220)];case 40:{const r=rr(34,46);return [r,r,rr(220,320)]}
      case 41:{const r=rr(120,165);return [r,r,rr(300,440)]}
      default:return [17,17,22]}};
  const colors=()=>{const rh=P9[3]+(R2()<.4?(R2()<.5?36:-36):0);return {wc:H(P9[0]+rr(-9,9),P9[1],P9[2]+rr(-8,8)),rc:H(rh,P9[4],P9[5]+rr(-6,6)),ac:H(P9[6],P9[7],P9[8]),tc:H(P9[0]+rr(-6,6),P9[1]*.7,P9[2]*.55),gc:H(P9[6]+rr(-10,10),55,76)}};
  /* put one building (a ziggurat adds 3 nested records). (tx,ty) = the point its door faces. Returns the record or null. */
  const put=(k,x,y,tx,ty,site,keepList)=>{
    const d=dims(k),hw=d[0],hh=d[1],wh=d[2],rd=KROUND.includes(k),m=Math.max(hw,hh);
    if(Math.hypot(x-C,y-C)>RIM-70-m||Math.hypot(x-C,y-C)<TOWN+140+m)return null;
    for(const q of keepList)if(Math.abs(q.x-x)<q.hw+hw+(k===14?24:46)&&Math.abs(q.y-y)<q.hh+hh+(k===14?24:46))return null;
    if(bldWet(i,x,y,m+30))return null;
    const dx=tx-x,dy=ty-y,sd=Math.abs(dx)>Math.abs(dy)?[dx>0?1:-1,0]:[0,dy>0?1:-1],col=colors();
    const mk=(extra)=>{const b=Object.assign({x,y,hw,hh,sy:y+hh,k,rd,wh,H:Infinity,fx:sd[0],fy:sd[1],sd:Math.floor(R2()*1e6),v:0,n:d[3]||0},col,extra);bld.push(b);return b};
    let b;
    if(k===9){ /* three nested tiers you can climb with jumps */
      const hs=[26,52,78],ws=[1,.7,.42];let top=null;
      for(let t=0;t<3;t++){const w=hw*ws[t];top=mk({hw:w,hh:w,wh:hs[t],H:hs[t],zt:t,sy:y+hw})}
      b=top;
    }else{
      b=mk(k===2?{H:72}:k===14?{H:22}:k===4?{v:d[3]}:{});
      if(k===4&&d[3]===2)b.rd=true;
      if(k===0)b.v=Math.floor(R2()*4);
      if(k===0&&b.v===3)b.wh=wh*1.45;
    }
    keepList.push({x,y,hw:Math.max(hw,k===9?hw:0),hh:Math.max(hh,k===9?hh:0)});
    if(site)site.r=Math.max(site.r,Math.hypot(x-site.x,y-site.y)+m);
    return b};
  const nSet=arena?0:8*MAP_K,nHam=arena?0:10*MAP_K,nLand=arena?6:14*MAP_K; /* v5_175 the PvP arena keeps a few lone landmarks near the rim: open ground to fight and run. v5_177: 3 -> 6, spaced evenly around the ring */
  /* ---- villages: ring, street, grid, scatter; with a landmark or a well in the middle ---- */
  for(let n=0;n<nSet;n++){
    const lay=Math.floor(R2()*4),cnt=lay===3?5+Math.floor(R2()*5):4+Math.floor(R2()*6),site=findSite(150+cnt*34);if(!site)continue;
    const kl=[],vx=site.x,vy=site.y;site.r=60;
    const centre=R2()<.55?pick(cu.land.filter(e=>e[0]!==9)):14;
    put(centre,vx,vy,vx,vy+1,site,kl);
    const homes=hm;
    if(lay===0||lay===3){ /* ring (all doors face the middle) / scatter */
      const base=Math.max(210,110+cnt*30);
      for(let q=0;q<cnt;q++){for(let t=0;t<10;t++){const a=(lay===0?q/cnt*Math.PI*2+rr(-.12,.12):R2()*Math.PI*2),r=lay===0?base+rr(-20,30):rr(180,420);put(homes(),vx+Math.cos(a)*r,vy+Math.sin(a)*r,vx,vy,site,kl)&&(t=99)}}
    }else if(lay===1){ /* street: two rows along an axis-aligned road, doors face the road */
      const horiz=R2()<.5,m=Math.ceil(cnt/2)+1;
      for(let q=0;q<m;q++)for(const sg of[-1,1]){if(R2()<.15)continue;const off=(q-(m-1)/2)*rr(150,175),side=rr(105,125)*sg;
        const x=horiz?vx+off:vx+side,y=horiz?vy+side:vy+off,tx=horiz?x:vx,ty=horiz?vy:y;put(homes(),x,y,tx,ty,site,kl)}
    }else{ /* grid of blocks around a plaza */
      const g=2+Math.floor(R2()*2);
      for(let a=-g;a<=g;a++)for(let b=-g;b<=g;b++){if(!a&&!b)continue;if(R2()<.45||Math.max(Math.abs(a),Math.abs(b))<1)continue;put(homes(),vx+a*rr(165,190),vy+b*rr(165,190),vx,vy,site,kl)}
    }
    placed=placed.concat(kl);
  }
  /* ---- hamlets and farmsteads: 2-3 buildings (windmills, longhouses, yurts ...) ---- */
  for(let n=0;n<nHam;n++){
    const site=findSite(210);if(!site)continue;const kl=[];site.r=60;
    const cnt=2+Math.floor(R2()*2),first=pick(R2()<.35?cu.land.filter(e=>![9,4].includes(e[0])):cu.home);
    put(first,site.x,site.y,site.x,site.y+1,site,kl);
    for(let q=0;q<cnt;q++){for(let t=0;t<8;t++){const a=R2()*Math.PI*2,r=rr(130,230);put(hm(),site.x+Math.cos(a)*r,site.y+Math.sin(a)*r,site.x,site.y,site,kl)&&(t=99)}}
  }
  /* ---- lone landmarks: tall and grand buildings scattered over the whole map, some as twins, some as a 'downtown' ---- */
  for(let n=0;n<nLand;n++){
    const k=pick(cu.land),dt=!arena&&(k===4||k===11||k===3)&&R2()<.45,site=arena?findSite(140,n/nLand*Math.PI*2+Math.PI/6,n%2?lo+(hi-lo)*.8:lo+(hi-lo)*.25):findSite(dt?480:140);if(!site)continue; /* arena: 6 landmarks 60 degrees apart, alternating inner and outer ring */const kl=[];site.r=60;
    if(dt){ /* downtown: a cluster of tall towers of one kind with different heights */
      const m=4+Math.floor(R2()*4);
      for(let q=0;q<m;q++){for(let t=0;t<10;t++){const a=R2()*Math.PI*2,r=q?rr(110,300):0;put(R2()<.8?k:pick(cu.land.filter(e=>e[0]!==9)),site.x+Math.cos(a)*r,site.y+Math.sin(a)*r,site.x,site.y,site,kl)&&(t=99)}}
    }else{
      put(k,site.x,site.y,site.x+rr(-1,1),site.y+(R2()<.5?1:-1)*rr(.3,1),site,kl);
      if(!arena&&R2()<.3&&k!==9)put(k,site.x+(R2()<.5?-1:1)*rr(190,260),site.y+rr(-60,60),site.x,site.y,site,kl); /* twin */
      if(!arena&&R2()<.35)for(let q=0;q<2;q++)for(let t=0;t<8;t++){const a=R2()*Math.PI*2,r=rr(170,260);put(hm(),site.x+Math.cos(a)*r,site.y+Math.sin(a)*r,site.x,site.y,site,kl)&&(t=99)} /* a few homes around it */
    }
  }
  /* clear scenery under the buildings */
  const keep=deco.filter(d=>{for(const b of bld){const m=Math.max(b.hw,b.hh)+55;if(Math.abs(d.x-b.x)<m&&Math.abs(d.y-b.y)<m)return false}return true});
  deco.length=0;for(const d of keep)deco.push(d);
  bld.sort((a,b)=>a.sy-b.sy||a.H-b.H);
}
function buildDecoGrid(){DG=new Map();for(let i=0;i<deco.length;i++){const d=deco[i],key=((d.x/256)|0)*512+((d.y/256)|0);let a=DG.get(key);if(!a)DG.set(key,a=[]);a.push(i)}}
const parts=[],beams=[],motes=[],mist=[];let shake=0;
const lm=document.createElement('canvas'),lctx=lm.getContext('2d');
const mistSpr=document.createElement('canvas');mistSpr.width=mistSpr.height=256;
{const g=mistSpr.getContext('2d'),gr=g.createRadialGradient(128,128,0,128,128,128);gr.addColorStop(0,'rgba(255,255,255,.9)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,256,256)}
for(let i=0;i<30*MAP_K;i++)mist.push({x:Math.random()*WORLD,y:Math.random()*WORLD,s:260+Math.random()*300,sp:6+Math.random()*10,a:.08+Math.random()*.1});
for(let i=0;i<64;i++)motes.push({x:Math.random(),y:Math.random(),ph:Math.random()*6.28,sp:.4+Math.random()*.8});

/* Monster scaling per level (all tunable):
   HP  : old base (28+24*lvl) is multiplied by (1 + lvl*MON_HP_PER_LV)  -> +0.5% per level
   DEF : (MON_DEF_BASE + lvl*MON_DEF_PER_LV), bosses x BOSS_DEF_MUL. Damage taken = dmg * (1 - def/(def + MON_DEF_K + YOUR level*MON_DEF_K_PER_LV)) * level-gap factor */
const MON_ATK_BIG_LV=100,MON_ATK_BIG_MUL=1.5; /* v5_390 monsters / bosses of level 100+ hit 50% harder (keep equal to monAtkBigLv / monAtkBigMul in game.go) */
const MON_HP_PER_LV=.005,MON_DEF_BASE=6,MON_DEF_PER_LV=2.6,BOSS_DEF_MUL=1.5,MON_DEF_K=150,MON_DEF_K_PER_LV=3;
/* monster DEF vs YOUR level (stronger monsters resist more, weaker players pierce less) x level-gap penalty when the monster is above you */
/* LEVEL GAP DEFENSE: a monster above your level gets +5% DEF per level of gap (up to x4); one below you loses 1% per level (down to x0.6).
   effMonDef() is also what the DEF label above monsters shows. */
const monGapDef=g=>g>0?1+Math.min(3,g*.05):Math.max(.6,1+g*.01);
const effMonDef=m=>Math.round(m.def*monGapDef(m.lvl-P.lvl));
const monRed=m=>{const d=effMonDef(m);return d/(d+MON_DEF_K+P.lvl*MON_DEF_K_PER_LV)};
function monsterAt(x,y,boss,blv){
  const d=dist(x,y,C,C);
  let z=0;while(z<8&&d>=ZD[z])z++; /* v5_403 ring by the scaled ring distances (was the unscaled 600/900/..., which put every monster past 3000 units in the last ring); same as newMon in game.go */
  const t=TYPES[boss?(boss.ti!==undefined?boss.ti:BOSSES.indexOf(boss)):z];
  const lvl=boss?(blv||boss.lvl):levelAt(d);
  const k=(boss?12:1)*(lvl>300?1+(lvl-300)*.02:1);
  return {x,y,hx:x,hy:y,t,lvl,boss:!!boss,name:boss?boss.n:t.n,col:boss?boss.c:t.c,
    r:boss?30:t.r,spd:boss?t.s*.8:t.s,
    hp:Math.round((28+lvl*24)*k*(1+lvl*MON_HP_PER_LV)),maxhp:Math.round((28+lvl*24)*k*(1+lvl*MON_HP_PER_LV)),def:Math.round((MON_DEF_BASE+lvl*MON_DEF_PER_LV)*(boss?BOSS_DEF_MUL:1)),
    atk:(3+lvl*2.1)*(boss?1.6:1)*(lvl>300?1+(lvl-300)*.02:1)*(lvl>=MON_ATK_BIG_LV?MON_ATK_BIG_MUL:1),exp:Math.round((8+lvl*5)*(1+Math.max(0,lvl-30)*.08)*(boss?12:1)),
    aggro:boss?300:190,dead:false,respawn:0,cd:0,state:'idle',wt:rnd()*3,wx:0,wy:0,flash:0};
}
function levelAt(d){const w=W[curWorld],f=clamp((d-300)/(RIM-340),0,1);return w.lo+Math.round(f*(w.hi-w.lo))}
function setWorld(i){
  const w=W[i];curWorld=i;RIM=i===ARENA?ARENA_R:3080*MAP_K;
  TYPES=BASE.map((t,k)=>({n:w.m[k],c:w.c[k],r:t.r,s:t.s*(1+i*.05)}));
  ZONES=ZD.map((d,k)=>({n:w.z[k],d,lv:levelAt(k?ZD[k-1]:300),fill:w.f[k]}));
  const fr=[.3,.5,.75,.98],bd=[1300,1900,2500,3000].map(d=>d*MAP_K),ba=[-2.36,-.78,.78,2.36];
  BOSSES=w.b.map((b,k)=>({n:b[0],c:b[1],a:ba[k],d:bd[k],lvl:(i===NW-1&&k===3)?w.hi:w.lo+Math.round((w.hi-w.lo)*fr[k]),ti:w.bt[k]}));
}
/* ---------- random boss waves: random time, level, location. At most BOSS_MAX per wave (and alive at once). The server runs the same rules in shared worlds. ---------- */
const BOSS_MAX=5,BOSS_WAIT_MIN=60,BOSS_WAIT_MAX=240,BOSS_LIFE=1200;
let bossWaveT=0;
function announceBosses(list){
  if(!list.length)return;
  say((list.length>1?list.length+' bosses have':'A boss has')+' appeared in '+W[curWorld].n+'! Watch the minimap (red dots).','#ff9a6a',9000);
  for(const m of list)say('  '+m.name+' \u00b7 Lv '+m.lvl,'#e3b559',9000);
}
function spawnBossWave(){
  const alive=mons.filter(m=>m.boss&&!m.dead).length,n=Math.min(1+Math.floor(rnd()*BOSS_MAX),BOSS_MAX-alive),w=W[curWorld],out=[];
  for(let k=0;k<n;k++){
    const a=rnd()*Math.PI*2,d=700+rnd()*(RIM-340-700),bi=Math.floor(rnd()*BOSSES.length),lo=Math.max(w.lo,qBossMin(bi)),lv=lo+Math.floor(rnd()*(w.hi-lo+1));
    const m=monsterAt(C+Math.cos(a)*d,C+Math.sin(a)*d,BOSSES[bi],lv);
    m.life=BOSS_LIFE;mons.push(m);out.push(m);
  }
  announceBosses(out);
}
/* v5_231 worldGen counts every buildWorld(): the 3D scene is rebuilt whenever it changes (not only when the world number changes), so what is drawn always matches the solids you collide with */
/* v5_281 PACKS: every normal monster belongs to a pack of PACK_SIZE (3). Hit one and the whole pack attacks you. Spawn spots are not changed, only grouped.
   A monster takes the 2 nearest monsters that have no pack yet; a ring whose count is not a multiple of 3 ends with one pack of 1 or 2. Same rule as groupMons() in game.go (the server does it in shared worlds). */
const PACK_SIZE=3;
function groupMonsters(list){
  const free=list.slice();
  while(free.length){
    const a=free.shift(),pack=[a];
    for(let k=0;k<PACK_SIZE-1&&free.length;k++){
      let bi=0,bd=Infinity;
      for(let i=0;i<free.length;i++){const o=free[i],d=(o.hx-a.hx)*(o.hx-a.hx)+(o.hy-a.hy)*(o.hy-a.hy);if(d<bd){bd=d;bi=i}}
      pack.push(free[bi]);free[bi]=free[free.length-1];free.pop();
    }
    for(const m of pack)m.grp=pack;
  }
}
function pullPack(m){for(const o of (m.grp||[]))if(o!==m&&!o.dead&&o.state==='idle')o.state='chase'}
let worldGen=0;
function buildWorld(i,spawn){
  worldGen++;P.sel=null;
  setWorld(i);
  mons.length=0;ores.length=0;items.length=0;projs.length=0;fx.length=0;tele.length=0;P.pend=null;texts.length=0;deco.length=0;parts.length=0;beams.length=0;delayed.length=0;
  const R2=rngSeed(20261101+i*7919);
  for(let k=0;k<9;k++){ /* fixed monster count per ring, even per AREA inside each ring (keep equal to ringMons in game.go) */
    const lo=k?ZD[k-1]:500,hi=k<8?ZD[k]:RIM-40;
    const ringFirst=mons.length;
    for(let n=0;n<RING_MONS[k];n++){
      const a=R2()*Math.PI*2,d=Math.sqrt(lo*lo+R2()*Math.max(0,hi*hi-lo*lo));
      if(!spawn&&i!==ARENA)mons.push(monsterAt(C+Math.cos(a)*d,C+Math.sin(a)*d,null)); /* still draws the same random numbers so ore and scenery stay identical */
    }
    if(!spawn&&i!==ARENA)groupMonsters(mons.slice(ringFirst)); /* v5_281 packs of 3 (spawn spots are not touched) */
  }
  if(spawn){
    /* shared world: the server owns every monster. [id, x, y, bossIdx, maxHp, def, radius, hp, dead] */
    for(const e of (i===ARENA?[]:spawn)){ /* the Colosseum is players-only: ignore any monster a server sends for it */
      const b=e[3]>=0?BOSSES[e[3]]:null,m=monsterAt(e[1],e[2],b,e[9]);
      m.id=e[0];m.maxhp=e[4];m.hp=e[7];m.def=e[5];m.r=e[6];m.tx=m.x;m.ty=m.y;
      if(e[8]){m.dead=true;m.dieT=0;m.respawn=1e9}
      mons.push(m);
    }
  }else if(i!==ARENA)bossWaveT=4+rnd()*16; /* solo: bosses arrive in random waves (see spawnBossWave) */
  for(let n=0;n<80*MAP_K;n++){
    const a=R2()*Math.PI*2,d=400+R2()*(RIM-500);
    if(i!==ARENA)ores.push({x:C+Math.cos(a)*d,y:C+Math.sin(a)*d,cd:0});
  }
  let arenaKept=0; /* v5_260 the Arena is capped at ARENA_PROPS scatter props */
  for(let n=0;n<SCENERY_N;n++){ /* v5_257 scenery density +30%: 1500 -> 1950 per map-k. Nothing else draws from R2() after this loop, so every old prop keeps its place and the extra 30% are appended */
    const a=R2()*Math.PI*2,d=Math.sqrt(R2())*RIM;
    if(d<TOWN+40||(i===ARENA&&(n%12||arenaKept>=ARENA_PROPS)))continue; /* v5_260 the Arena keeps exactly ARENA_PROPS (600) props: every 12th candidate until the cap (v5_259 kept 1 in 8, about 1,200) */
    if(i===ARENA)arenaKept++;
    const k=Math.floor(R2()*54),x=C+Math.cos(a)*d,y=C+Math.sin(a)*d,r=R2(); /* same 4 draws as before */
    const big=(Math.imul(n,2654435761)>>>0)%100<SCENERY_BIG;
    if(big&&d<TOWN+360)continue; /* v5_407 no BIG props (trees, boulders ...) within 360 of the hub's edge: a giant tree could stand right between the start camera and the hub. The 4 draws above are already made, so every other prop keeps its place. */
    deco.push({k,x,y,s:big?1.6+r*.6:.7+r*.4}); /* v5_258 two sizes: SMALL .7-1.1, BIG 1.6-2.2 (about double), picked by a hash of n so no extra random draw */
  }
  genVillages(i,rngSeed(55555+i*104729));
  buildDecoGrid();buildBldGrid();
}
buildWorld(1);

/* ---------- helpers ---------- */
var CP={log:[],cur:'all',th:new Map(),un:{world:0,sys:0,party:0},who:new Map(),raf:0,stick:true};
/* feed(): the floating text over the game. say(): feed + a line in the chat window's System tab. */
function feed(t,col,ms){
  ms=ms||6000;
  const el=document.createElement('div');el.textContent=t;if(col)el.style.color=col;
  if(ms!==6000)el.style.animationDuration=(ms/1000)+'s';
  const log=$('log');log.appendChild(el);
  while(log.children.length>6)log.removeChild(log.firstChild);
  setTimeout(()=>{if(el.parentNode)el.parentNode.removeChild(el)},ms);
}
function say(t,col,ms){feed(t,col,ms);cpPush({k:'sys',m:String(t),col:col||''})}
function pop(x,y,txt,col,size){texts.push({x,y,txt,col:col||'#fff',size:size||13,t:0})}
function ring(x,y,r,col,kind){fx.push({x,y,r,col,kind,t:0,max:kind==='whirl'?.5:.35})}
let SPK_T=0; /* v5_185 3D mode draws HALF the sprites (every other spawn is skipped, also for single-sprite calls) and each one is bigger (point size 9 -> 13) */
function spark(x,y,col,n,spd,life,size,up){
  if(parts.length>600)parts.splice(0,120);
  let half=false;try{half=MODE3D}catch(e){}
  for(let i=0;i<n;i++){if(half){SPK_T^=1;if(SPK_T)continue}const a=rnd()*6.2832,s=spd*(.3+rnd()*.7);parts.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-(up||0),life:life*(.6+rnd()*.4),max:life,col,size:size*(.6+rnd()*.8)})}
}
function hexRgb(h){const n=parseInt(h.slice(1),16);return (n>>16)+','+((n>>8)&255)+','+(n&255)}
function daylight(){const ph=((time/240)+.5)%1;return .5+.5*Math.sin(ph*6.2832-1.5708)}
function phaseName(){const ph=((time/240)+.5)%1,L=daylight();return L>.72?'Day':L<.28?'Night':(ph<.5?'Dawn':'Dusk')}
const inTown=()=>dist(P.x,P.y,C,C)<TOWN;
/* ---------- sound: combat state + effect helpers (the synth engine itself is web/audio.js) ---------- */
let combatT=0; /* seconds of "in combat" left; refreshed by hits given/taken and by monsters chasing you */
const SFX=n=>{try{if(window.SND)SND.play(n)}catch(e){}};
const combatPing=s=>{combatT=Math.max(combatT,s||6)};
const SKFAM={pierce:'proj',fan:'proj',kunai:'proj',arrow:'proj',volley:'proj',stormarrow:'lightning',eagle:'proj',
  strike:'slash',cleave:'slash',flurry:'slash',execute:'slash',venom:'slash',siphon:'slash',counter:'slash',bladestorm:'slash',
  bash:'smash',hammer:'smash',quake:'smash',shockwave:'smash',leap:'smash',
  shadowstep:'dash',rush:'dash',gale:'dash',charge:'dash',
  heal:'heal',mend:'heal',soulheal:'heal',
  might:'buff',ironskin:'buff',bulwark:'buff',guardian:'buff',roar:'buff',smoke:'buff',
  nova:'aoe',blast:'explosion',meteor:'explosion',soulburst:'aoe',spiritbomb:'explosion',rain:'aoe',wail:'aoe',harvest:'aoe',trap:'lightning',chain:'lightning',chains:'lightning'};
const sfxSkill=t=>SFX('cast_'+(SKFAM[t]||'magic'));
function combatNow(dt){
  if(inTown()||P.dead>0){combatT=0;return false}
  for(const m of mons){if(m&&!m.dead&&m.state==='chase'&&Math.abs(m.x-P.x)<520&&Math.abs(m.y-P.y)<520){combatT=Math.max(combatT,5);break}}
  combatT-=dt;return combatT>0;
}
function zoneName(){
  if(inTown())return W[curWorld].hub+' · safe';
  if(curWorld===ARENA)return 'Arena Grounds \u00b7 PvP';
  const d=dist(P.x,P.y,C,C);
  for(const z of ZONES)if(d<z.d)return z.n+' \u00b7 Lv '+z.lv+'+';
  return ZONES[8].n;
}

/* ---------- save ---------- */
const AUTH={token:'',email:'',ign:'',ok:false,ver:null}; /* ver = the server save version this page is based on (null = not loaded yet) */
const SID=Math.random().toString(36).slice(2)+Date.now().toString(36); /* v5_186 one id per page load: lets the server tell a stale device from the live one */
/* v5_79 two accounts in one browser: the login (token + email + name) is kept PER TAB in sessionStorage (survives a refresh of that tab) and
   also in localStorage as 'last login', which only a NEW tab uses. Before, every tab shared one localStorage slot, so logging in with a second account
   in another tab replaced the first tab's login and a refresh there showed the other account. */
const authGet=k=>{try{const v=sessionStorage.getItem(k);if(v!==null)return v}catch(e){}try{return localStorage.getItem(k)}catch(e){return null}};
const authSet=(k,v)=>{try{sessionStorage.setItem(k,v)}catch(e){}try{localStorage.setItem(k,v)}catch(e){}};
const authForget=()=>{const t=AUTH.token; /* this tab's login is dropped; the shared 'last login' only if it is still ours */
  try{sessionStorage.removeItem('al_token');sessionStorage.removeItem('al_email')}catch(e){}
  try{if(!t||localStorage.getItem('al_token')===t){localStorage.removeItem('al_token');localStorage.removeItem('al_email')}}catch(e){}};
try{AUTH.token=authGet('al_token')||'';AUTH.email=authGet('al_email')||''}catch(e){}
const saveKey=()=>'ashenlotus_'+String(AUTH.email||'').toLowerCase();   /* one local save slot PER account, so two accounts in the same browser can never overwrite each other */
let cloudT=0,cloudStr=null,cloudBusy=false,cloudRetryT=0,cloudWarnAt=0;
function cloudPush(str){if(!AUTH.ok)return;cloudStr=str;if(!cloudT)cloudT=setTimeout(cloudFlush,2000)}
/* v5_186 CLOUD SAVE: one request in flight at a time (its completion sends the newest state), a failed save is KEPT and retried every 5 s (it used to be dropped),
   a refused save (another device holds newer progress) reloads this page from the account instead of overwriting it. force = closing / being signed out: send now even if one is in flight. */
function cloudFlush(force){
  if(cloudT){clearTimeout(cloudT);cloudT=0}
  if(!AUTH.ok||cloudStr===null)return;
  if(cloudBusy&&!force)return;
  const b=cloudStr;cloudStr=null;cloudBusy=true;
  const h={'Content-Type':'application/json',Authorization:'Bearer '+AUTH.token,'X-Sid':SID};if(AUTH.ver!==null)h['X-Base-Ver']=String(AUTH.ver);
  fetch('/api/save',{method:'POST',keepalive:b.length<60000,headers:h,body:b}).then(r=>r.json().catch(()=>({})).then(j=>{
    cloudBusy=false;
    if(r.ok){if(j&&j.ver!==undefined)AUTH.ver=j.ver|0;cloudWarnAt=0;if(cloudStr!==null)cloudFlush();return}
    if(r.status===409){cloudConflict();return}
    if(r.status===401){if(!cloudWarnAt){cloudWarnAt=Date.now();try{say('Your login expired: the progress is kept in this browser. Log out and log in again to sync it.','#ff9a6a',12000)}catch(e){}}return}
    cloudRetry(b)})).catch(()=>{cloudBusy=false;cloudRetry(b)});
}
function cloudRetry(b){
  if(cloudStr===null)cloudStr=b; /* a newer state may already be waiting: keep that one */
  if(!cloudWarnAt||Date.now()-cloudWarnAt>60000){cloudWarnAt=Date.now();try{say('Could not reach the server to save your progress: retrying (it is also stored in this browser).','#ff9a6a',8000)}catch(e){}}
  if(!cloudRetryT)cloudRetryT=setTimeout(()=>{cloudRetryT=0;cloudFlush()},5000);
}
/* the account is now played on ANOTHER device (this page is stale: it was signed out, or woke up from sleep): never overwrite that progress. The server keeps this page's save as a backup;
   this page signs out (it must not log in again by itself: that would sign the live device out). The browser copy is kept: on the next login the newer account save wins over it (its 'sv' is older). */
function cloudConflict(){
  if(!AUTH.ok)return; /* already signed out / being kicked: that path handles it */
  AUTH.ok=false;try{NET.giveUp=true}catch(e){}
  if(cloudT){clearTimeout(cloudT);cloudT=0}if(cloudRetryT){clearTimeout(cloudRetryT);cloudRetryT=0}cloudStr=null;
  authForget();
  try{if(NET.ws)NET.ws.close()}catch(e){}
  setTimeout(()=>{alert('This account is now being played on another device, so this page was signed out. Log in again to continue with the latest save.');location.reload()},50);
}
/* closing the tab / browser without Logout: write the CURRENT state (not the last timer save) to the browser and the account */
function saveNow(){if(started&&AUTH.ok){try{save()}catch(e){}}cloudFlush(true)}
let saveSoonT=0;function saveSoon(){if(saveSoonT||!started)return;saveSoonT=setTimeout(()=>{saveSoonT=0;try{save()}catch(e){}},1200)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveNow()});
window.addEventListener('pagehide',saveNow);window.addEventListener('beforeunload',saveNow);
function save(){
  if(!AUTH.ok)return;
  const str=JSON.stringify({v:2,pm:PVPLVL,ts:Date.now(),gv:GEAR_VER,sv:AUTH.ver===null?undefined:AUTH.ver,lvl:P.lvl,exp:P.exp,coins:P.coins,ore:P.ore,wlv:P.wlv,alv:P.alv,wv:2,wi:curWorld===ARENA?1:curWorld,eq:EQ,as:AUTOSK.map(x=>x?1:0),sk:SKIN,lkv:2,lk:LOOKS.map((v,i)=>i===P.cls?SKIN:v),gear:P.gear,bag:bagArr(),pots:P.pots,wh:whArr(),eg:P.eggs|0,pt:P.pets,sp:P.pet||'',fb:P.fightBack?1:0,tm:P.tapMove?1:0,js:P.joySmall?1:0,mk:1,sg:1,q:qSave(),cl:P.cls,cs:CLS_STORE.map(x=>x?{e:x.e,a:x.a.map(y=>y?1:0)}:null),ap:P.autoPot?1:0,ah:P.apHp,aq:P.apQi});
  try{localStorage.setItem(saveKey(),str)}catch(e){}
  cloudPush(str);
  netInfo();
}
function load(){
  try{
    const s=JSON.parse(localStorage.getItem(saveKey())||'null');
    if(!s)return false;
    P.lvl=Math.min(MAXLV,Math.max(1,s.lvl|0));P.exp=s.exp|0;P.coins=s.coins|0;P.ore=s.ore|0;P.wlv=s.wlv|0;P.alv=s.alv|0;applyLook(s.sk===undefined?(parseInt(localStorage.getItem(lookKey())||'0',10)||0):s.sk);
    const gm=s.gv===GEAR_VER?()=>1:GEAR_OLD[s.gv]?gearMulFrom(s.gv):gearMul; /* older saves: rolled stats were on the old scale, bring them to the new one (v3 saves are already scaled, so only the ratio is applied) */
    if(s.gear&&typeof s.gear==='object')for(const q of GEAR){const o=s.gear[q.k];if(o){const t=P.gear[q.k];t.g=clamp(o.g|0,0,NW);t.lv=clamp(o.lv|0,0,FORGE_MAX);t.r=clamp(o.r|0,0,RAR.length-1);t.st={};if(o.st&&typeof o.st==='object')for(const k in o.st)if(k in STATBASE||k in SPECIAL){const v=+o.st[k];if(v>=0&&v<1e6)t.st[k]=r2(v*gm(k))}fixGear(t,q)}}
    const parseGear=(arr,cap)=>{const out=[];if(Array.isArray(arr))for(const o of arr.slice(0,cap)){const q=o&&GEAR.find(z=>z.k===o.slot);if(!q)continue;const it={slot:q.k,g:clamp(o.g|0,1,NW),r:clamp(o.r|0,0,RAR.length-1),st:{}};if(o.st&&typeof o.st==='object')for(const k in o.st)if(k in STATBASE||k in SPECIAL){const v=+o.st[k];if(v>=0&&v<1e6)it.st[k]=r2(v*gm(k))}addQrg(it,q);it.col=RAR[it.r].c;it.u=bagUid++;out.push(it)}return out};
    P.bag=parseGear(s.bag,200);P.wh=parseGear(s.wh,WH_CAP);P.eggs=clamp(s.eg|0,0,99999);P.pets=parsePets(s.pt);P.pet=petLoad(s.sp);P.pf=null;
    PVPLVL=clamp(s.pm|0,0,3);
    if(s.pots)P.pots={hp:clamp(s.pots.hp|0,0,9999),qi:clamp(s.pots.qi|0,0,9999),tp:clamp(s.pots.tp|0,0,9999),ck:clamp(s.pots.ck|0,0,9999)};P.autoPot=s.ap!==0;P.apHp=clamp((s.ah|0)||35,5,95);P.apQi=clamp((s.aq|0)||20,5,95);P.fightBack=s.fb!==0;P.tapMove=s.tm!==0;P.joySmall=s.js===1;applyJoySize();
    qLoad(s); /* v5_384 quests: before the saved world is checked against the world locks */
    let wi=s.wi|0;if(s.wv!==2&&wi<=10)wi++; /* older saves: world numbers started at 0 for Ashen Reach */
    wi=clamp(wi,0,NW-1);if(wi===ARENA)wi=1;if(!worldOpen(wi))wi=1;if(wi!==curWorld)buildWorld(wi);
    P.cls=clamp(s.cl|0,0,CLASSES.length-1);loadLooks(s);CLS_STORE.fill(null);
    if(Array.isArray(s.cs))for(let c=0;c<CLASSES.length;c++){const o=s.cs[c];if(o&&Array.isArray(o.e)&&c!==P.cls)CLS_STORE[c]={e:o.e.slice(0,NSLOT).map(v=>v|0),a:o.e.slice(0,NSLOT).map((_,i)=>!Array.isArray(o.a)||o.a[i]!==0)}}
    if(s.v===2&&Array.isArray(s.eq)&&s.eq.length<=NSLOT){for(let i=0;i<NSLOT;i++){const q=SKILLS[s.eq[i]];EQ[i]=q&&P.lvl>=q.lv&&(q.c||0)===P.cls?s.eq[i]:-1}}else autoArrange();
    for(let i=0;i<NSLOT;i++)AUTOSK[i]=!Array.isArray(s.as)||s.as[i]!==0;
    if(s.mk!==1&&P.cls===0)giveMelee();
    fixSig();if(s.sg!==1)giveSig();
    buildBar();
    P.hp=maxHp();P.qi=maxQi();return true;
  }catch(e){return false}
}

/* v5_363 FLASH BLINK: every blink skill (Shadow Step, Leaping Slash, Umbral Rush, Iron Charge, Gale Step, Reaper's Verdict, Shadowless Massacre, Juggernaut Rush) no longer pops you to the new spot.
   The skill code still decides the destination and the hit at once; blinkStart(sx,sy,col) is then called at the END of the skill: it puts you back on the start point and glides you to the destination in ~.13-.22 s
   (ease in / out, so it reads as one smooth streak), and leaves a trail behind: a glowing streak, forking lightning, speed lines, smeared afterimages, a flash at both ends and a spray of sparks.
   The same trail is drawn for other players (net message 'bk') and in 3D mode (glow sprites, see fx3d.js: FXC.blk). BLK_TR = the live trails. */
const BLK_TR=[],BLK_MAX=.62;
const blkEase=u=>u<.5?4*u*u*u:1-Math.pow(-2*u+2,3)/2;                  /* easeInOutCubic */
function blkInv(f){let a=0,b=1;for(let i=0;i<14;i++){const m=(a+b)/2;if(blkEase(m)<f)a=m;else b=m}return(a+b)/2}
const blkDur=d=>clamp(.11+d/2300,.13,.22);
function blkMake(sx,sy,ex,ey,col,own){
  const d=Math.hypot(ex-sx,ey-sy);if(!(d>=20)||!isFinite(d))return null;
  while(BLK_TR.length>=10)BLK_TR.shift();
  const dur=blkDur(d),gh=[];for(let i=1;i<=6;i++){const f=i/7;gh.push({f,tr:blkInv(f)*dur})}
  const tr={sx,sy,ex,ey,col,own:!!own,t:0,dur,max:BLK_MAX+dur,sd:(rnd()*9999)|0,gh,ang:Math.atan2(ey-sy,ex-sx),d,hp:0,tp:0,al:1};
  BLK_TR.push(tr);
  ring(sx,sy,46,col);ring(sx,sy,84,'#ffffff');spark(sx,sy,col,16,230,.45,3);spark(sx,sy,'#ffffff',8,160,.3,2.4);spark(sx,sy,'#ffe27a',8,200,.35,2.4);
  return tr}
/* called by a blink skill AFTER it moved you to the destination (P.x / P.y) and did everything that needs the destination */
function blinkStart(sx,sy,col){
  col=/^#[0-9a-f]{6}$/i.test(col)?col:'#cfe8ff';
  const ex=P.x,ey=P.y,tr=blkMake(sx,sy,ex,ey,col,true);if(!tr)return;
  P.x=sx;P.y=sy;P.bk={sx,sy,ex,ey,t:0,dur:tr.dur,tr};
  shake=Math.max(shake,.15);
  try{fxs({k:'bk',p:[Math.round(sx),Math.round(sy),Math.round(ex),Math.round(ey)],c:col})}catch(e){}
}
let blkNetT=-9; /* time of the last 'bk' message from another player: peerBlinkFx stays quiet then (one trail, not two) */
function blinkRemote(p,col){
  if(!Array.isArray(p)||p.length<4)return;const v=p.slice(0,4).map(Number);if(v.some(q=>!isFinite(q)))return;
  col=/^#[0-9a-f]{6}$/i.test(col)?col:'#cfe8ff';blkNetT=time;blkMake(v[0],v[1],v[2],v[3],col,false)}
function blinkTick(dt){
  const b=P.bk;
  if(b){
    if(P.dead>0){P.bk=null}
    else{
      b.t+=dt;const u=Math.min(1,b.t/b.dur),p=blkEase(u),tr=b.tr,dx=Math.cos(tr.ang),dy=Math.sin(tr.ang);
      P.x=b.sx+(b.ex-b.sx)*p;P.y=b.sy+(b.ey-b.sy)*p;
      spark(P.x,P.y,tr.col,4,60,.35,3.4);spark(P.x,P.y,'#ffffff',2,40,.25,2.6);spark(P.x,P.y,'#ffe27a',2,130,.3,2.2);spark(P.x-dx*30,P.y-dy*30,tr.col,3,90,.4,2.6);
      if(u>=1){P.bk=null;P.x=b.ex;P.y=b.ey;ring(P.x,P.y,62,tr.col,'whirl');ring(P.x,P.y,104,'#ffffff');spark(P.x,P.y,tr.col,20,260,.5,3.2);spark(P.x,P.y,'#ffffff',10,200,.35,2.6);spark(P.x,P.y,'#ffe27a',10,240,.4,2.6);shake=Math.max(shake,.25)}
    }
  }
  for(let i=BLK_TR.length-1;i>=0;i--){
    const t=BLK_TR[i];t.t+=dt;if(t.t>=t.max){BLK_TR.splice(i,1);continue}
    const u=Math.min(1,t.t/t.dur);t.hp=blkEase(u);
    const tf=clamp((t.t-t.dur*.45)/(t.max-t.dur*.45),0,1);t.tp=Math.min(t.hp,Math.pow(tf,1.6));      /* the tail of the streak catches up with the head */
    t.al=1-Math.max(0,(t.t-t.dur)/(t.max-t.dur));
    if(!t.own&&u<1){const hx=t.sx+(t.ex-t.sx)*t.hp,hy=t.sy+(t.ey-t.sy)*t.hp;spark(hx,hy,t.col,3,60,.35,3.2);spark(hx,hy,'#ffffff',1,40,.25,2.4)}
  }
}
/* 2D drawing (called inside drawFx, additive blending is already on) */
function drawBlink(ox,oy){
  for(const t of BLK_TR){
    const a=t.al;if(a<=.02)continue;
    const dxp=t.ex-t.sx,dyp=t.ey-t.sy,hx=t.sx+dxp*t.hp+ox,hy=t.sy+dyp*t.hp+oy-20,tx=t.sx+dxp*t.tp+ox,ty=t.sy+dyp*t.tp+oy-20;
    const L=Math.hypot(hx-tx,hy-ty),ux=Math.cos(t.ang),uy=Math.sin(t.ang),nx=-uy,ny=ux,rg=hexRgb(t.col);
    const rr=n=>{const q=Math.sin(n*127.1+t.sd*.37)*43758.5453;return q-Math.floor(q)};
    ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    /* smeared afterimages left on the path */
    for(const g of t.gh){
      if(t.t<g.tr)continue;const age=(t.t-g.tr)/Math.max(.05,t.max-g.tr),ga=Math.max(0,1-age*1.5)*.6;if(ga<=.02)continue;
      const gx=t.sx+dxp*g.f+ox,gy=t.sy+dyp*g.f+oy;
      for(let s=0;s<3;s++){const k=s/3,px=gx-ux*k*28,py=gy-uy*k*28;ctx.globalAlpha=ga*(1-k*.55);ctx.strokeStyle='rgba('+rg+',1)';ctx.fillStyle='rgba('+rg+',1)';
        ctx.lineWidth=16-k*5;ctx.beginPath();ctx.moveTo(px,py-8);ctx.lineTo(px,py-30);ctx.stroke();ctx.beginPath();ctx.arc(px,py-43,7.5-k*2,0,6.2832);ctx.fill()}
      ctx.globalAlpha=ga*.85;ctx.strokeStyle='#ffffff';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(gx,gy-10);ctx.lineTo(gx,gy-30);ctx.stroke();
    }
    if(L>2){
      /* the streak: wide soft glow, bright body, white core */
      ctx.strokeStyle='rgba('+rg+',1)';ctx.globalAlpha=a*.28;ctx.lineWidth=36*a+8;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(hx,hy);ctx.stroke();
      ctx.globalAlpha=a*.6;ctx.lineWidth=16*a+4;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(hx,hy);ctx.stroke();
      ctx.strokeStyle='#ffffff';ctx.globalAlpha=a*.95;ctx.lineWidth=5*a+1.5;ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(hx,hy);ctx.stroke();
      /* speed lines */
      for(let i=0;i<8;i++){
        const off=(rr(i*7.3+1)-.5)*70,ln=L*(.3+.55*rr(i*3.1+2)),f0=rr(i*5.7+3)*Math.max(0,1-ln/L);
        const x0=tx+(hx-tx)*f0+nx*off,y0=ty+(hy-ty)*f0+ny*off,x1=x0+(hx-tx)/L*ln,y1=y0+(hy-ty)/L*ln;
        ctx.globalAlpha=a*.7;ctx.strokeStyle=i&1?'#ffffff':'rgba('+rg+',1)';ctx.lineWidth=1.4+rr(i+9)*1.4;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();
      }
      /* forking lightning around the streak: re-rolled ~30 times a second so it crackles */
      const fr=Math.floor(t.t*30),N=Math.max(4,Math.round(L/20));
      for(let b=0;b<4;b++){
        const sd=fr*97+b*31,amp=11+b*5,pts=[];
        for(let i=0;i<=N;i++){const f=i/N,env=Math.sin(f*Math.PI)*.85+.15,off=(rr(sd+i*1.7)-.5)*2*amp*env;pts.push([tx+(hx-tx)*f+nx*off,ty+(hy-ty)*f+ny*off])}
        ctx.globalAlpha=a*.85;ctx.strokeStyle='#ffe27a';ctx.lineWidth=3.2;ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.stroke();
        ctx.globalAlpha=a;ctx.strokeStyle='#ffffff';ctx.lineWidth=1.3;ctx.beginPath();pts.forEach((q,i)=>i?ctx.lineTo(q[0],q[1]):ctx.moveTo(q[0],q[1]));ctx.stroke();
        for(let k=0;k<2;k++){const j=1+((rr(sd+k*5.3)*(N-1))|0),q=pts[Math.min(N,j)],an=t.ang+(rr(sd+k*2.9)<.5?-1:1)*(.6+rr(sd+k)*.7),ln=18+rr(sd+k*8.1)*26;
          ctx.globalAlpha=a*.8;ctx.strokeStyle='#ffe27a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(q[0],q[1]);ctx.lineTo(q[0]+Math.cos(an)*ln*.55+(rr(sd+k*4.4)-.5)*8,q[1]+Math.sin(an)*ln*.55);ctx.lineTo(q[0]+Math.cos(an)*ln,q[1]+Math.sin(an)*ln);ctx.stroke()}
      }
    }
    /* flash at the head while it travels, and at the start point right after the cast */
    if(t.t<t.dur+.12){const k=Math.max(0,1-Math.max(0,t.t-t.dur)/.12),g=ctx.createRadialGradient(hx,hy,0,hx,hy,58);g.addColorStop(0,'rgba(255,255,255,'+(.85*k)+')');g.addColorStop(.4,'rgba('+rg+','+(.45*k)+')');g.addColorStop(1,'rgba('+rg+',0)');ctx.globalAlpha=1;ctx.fillStyle=g;ctx.beginPath();ctx.arc(hx,hy,58,0,6.2832);ctx.fill()}
    if(t.t<.2){const k=1-t.t/.2,sx=t.sx+ox,sy=t.sy+oy-20,g=ctx.createRadialGradient(sx,sy,0,sx,sy,50+30*(1-k));g.addColorStop(0,'rgba(255,255,255,'+(.8*k)+')');g.addColorStop(1,'rgba('+rg+',0)');ctx.globalAlpha=1;ctx.fillStyle=g;ctx.beginPath();ctx.arc(sx,sy,80,0,6.2832);ctx.fill()}
    ctx.restore();
  }
}
/* ---------- combat ---------- */
let lvUpT=0,lvUpT2=0;
function lvBanner(lv,gained,realm){
  const b=$('lvUp');if(!b)return;
  b.innerHTML='';b.className='';
  b.appendChild(document.createElement('b')).textContent='LEVEL UP!';
  b.appendChild(document.createElement('small')).textContent='You reached level '+lv+(gained>1?' (+'+gained+' levels)':'')+(realm?' \u00b7 Breakthrough: '+realm+' realm':'')+' \u00b7 HP & Qi restored';
  b.hidden=false;b.style.animation='none';void b.offsetWidth;b.style.animation='';
  clearTimeout(lvUpT);clearTimeout(lvUpT2);lvUpT=setTimeout(()=>{b.className='fade'},1900);lvUpT2=setTimeout(()=>{b.hidden=true;b.className=''},2450);
}
function gainExp(n){
  if(P.lvl>=MAXLV)return;
  P.exp+=n;if(SV.on)SV.exp+=n;let gained=0,bt=null;
  while(P.lvl<MAXLV&&P.exp>=expNext()){
    P.exp-=expNext();
    const before=realmIdx();P.lvl++;
    P.hp=maxHp();P.qi=maxQi();
    gained++;ring(P.x,P.y,90,'#e3b559');ring(P.x,P.y,150,'#fff3c4','whirl');ring(P.x,P.y,210,'#ffd98a');beams.push({x:P.x,y:P.y,t:0,max:1.1});beams.push({x:P.x,y:P.y,t:0,max:1.6});spark(P.x,P.y,'#ffd98a',60,260,1.1,3,120);spark(P.x,P.y,'#ffffff',24,140,.8,2.4,160);
    pop(P.x,P.y-40,'LEVEL '+P.lvl,'#e3b559',18);
    say('You reached level '+P.lvl+'.','#e3b559');SFX('levelup');fxs({k:'ri',x:P.x,y:P.y,r:90,c:'#e3b559',s:1});
    if(P.lvl%5===0){unlock(P.lvl/5);for(const ck of CLK)if(ck&&ck[P.lvl/5]!==undefined)unlockId(ck[P.lvl/5]);for(const sk of SIGK)if(sk[P.lvl]!==undefined){unlockId(sk[P.lvl]);pop(P.x,P.y-70,'SIGNATURE SKILL','#ffe27a',16)}}
    for(const id of MELEE)if(P.lvl>1&&SKILLS[id].lv===P.lvl)unlockId(id);
    if(realmIdx()>before){bt=realmName(realmIdx());say('Breakthrough! You enter the '+realmName(realmIdx())+' realm.','#5fd3a5')}
    save();
  }
  if(gained)lvBanner(P.lvl,gained,bt);
}
/* v5_380 MONSTER HIT REACTION: every hit that lands makes the monster jolt away from the attacker, squash a little and lean back, then settle (about .26 s, .34 s on a crit).
   m.hitT counts down from m.hitT0; m.hitK = strength (crit 1.5, burn tick .45); (m.hitDx,m.hitDy) = unit vector from the attacker to the monster. Drawn in updMon (06_render3d.js) and the 2D monster draw (05_render2d.js). */
function monHitFx(m,crit,weak,sx,sy){
  let dx=m.x-sx,dy=m.y-sy;const l=Math.hypot(dx,dy);if(l<.5){const a=rnd()*6.2832;dx=Math.cos(a);dy=Math.sin(a)}else{dx/=l;dy/=l}
  m.hitDx=dx;m.hitDy=dy;m.hitK=crit?1.5:weak?.45:1;m.hitT0=m.hitT=crit?.34:.26;
}
function hitMonster(m,dmg,crit,sure){ /* sure (v5_219): skip the accuracy roll, used for pet burn ticks */
  if(P.teleOn&&!teleCovers(m))return 0; /* v5_349 the hit of a telegraphed skill only lands inside the shown area: step out = dodged */
  if(m.dead||m.pend||pvpOnly()||inTown())return 0; /* v5_90 no attacking inside the safe hub */
  if(!sure&&rnd()>hitChance(m)){ /* missed: no damage, but the monster still notices you */
    if(m.state==='idle'&&!inTown())m.state='chase';
    if(!MP&&!inTown())pullPack(m);
    pop(m.x,m.y-m.r-8,'MISS','#9aa7ad',12);SFX('miss');combatPing();return 0;
  }
  dmg=Math.max(1,Math.round(dmg*(1-monRed(m))*atkGap(m.lvl,P.lvl)*(1+(m.boss?bsaVal():mabVal())/100)));
  m.hp-=dmg;m.flash=.12;monHitFx(m,crit,sure,P.x,P.y);
  if(P.lsT>0||P.markT>0||P.linkT>0)sigOnHit(m,dmg); /* v5_160 lifesteal / death mark / soul web */
  spark(m.x,m.y,crit?'#ffd36b':'#ffd9a0',crit?12:6,170,.35,2.6);if(crit)shake=Math.max(shake,.5);
  if(m.state==='idle'&&!inTown())m.state='chase';
  if(!MP&&!inTown())pullPack(m); /* v5_281 solo: the whole pack joins in (shared worlds: the server does it) */
  pop(m.x,m.y-m.r-8,String(dmg)+(crit?'!':''),crit?'#ffd36b':'#fff',crit?17:13);SFX(crit?'crit':'hit');combatPing();
  if(MP){
    /* the server applies the damage and decides the kill; we only predict the health bar */
    netSend({t:'hit',i:m.id,d:dmg,cr:crit?1:0});m.predT=.35;
    if(m.hp<=0){m.hp=0;m.pend=true}
    return dmg;
  }
  if(m.hp<=0)killMonster(m);
  return dmg;
}
function killMonster(m,noReward){
  m.dead=true;m.dieT=.5;m.pend=false;m.respawn=MP?1e9:(m.boss?90:14+rnd()*8);
  if(dist(m.x,m.y,P.x,P.y)<800)SFX(m.boss?'boss':'kill');
  spark(m.x,m.y,m.col,m.boss?40:18,220,.7,3.2);if(m.boss)shake=1;
  if(P.target===m)P.target=null;
  if(P.sel===m)P.sel=null;
  if(m.boss)say(m.name+' has fallen.','#e3b559');
  if(!noReward)rewardKill(m);
}
/* experience and loot are personal: everyone who damaged the monster gets their own */
function rewardKill(m,noLoot){
  qKill(m); /* v5_384 quest drops go to everyone who hit it, also when someone else landed a boss's last hit */
  gainExp(Math.max(1,Math.round(m.exp*Math.max(.1,Math.min(1,1-(P.lvl-m.lvl)*.04)))));
  if(noLoot){say(m.name+' fell to another fighter\u2019s last hit. Its loot goes to them.','#8d9aa2');return}  /* boss loot: last hit only */
  /* every drop goes straight into the bag */
  const coin=Math.round((2+m.lvl*2)*(m.boss?15:1)*(.7+rnd()*.6));
  P.coins+=coin;lootIcon('c','&#9679;',coin,'#e3b559');pop(P.x,P.y-30,'+'+coin,'#e3b559',12);bagLog('+'+coin.toLocaleString()+' coins','#e3b559');
  if(m.boss||rnd()<.12){const o=m.boss?4+Math.floor(m.lvl/100):1;P.ore+=o;lootIcon('o','&#9670;',o,'#7fe0ee');pop(P.x+14,P.y-44,'+'+o+' ore','#7fe0ee',12);bagLog('+'+o+' darksteel ore','#7fe0ee')}
  addPot('hp',m.boss?3+Math.floor(rnd()*4):(rnd()<POT_DROP?1:0));
  addPot('qi',m.boss?3+Math.floor(rnd()*4):(rnd()<POT_DROP?1:0));
  addPot('tp',m.boss?1+Math.floor(rnd()*2):(rnd()<TP_DROP?1:0));
  if(m.boss&&rnd()<GEAR_DROP_CHANCE)dropGear(m);
  if(m.boss&&rnd()<EGG_DROP_CHANCE)giveEgg(m);
}
function dropGear(m){
  /* 1-3 random pieces per boss: random slot, random rarity, random stat rolls */
  const t=rnd(),n=t<.55?1:t<.88?2:3,w=W[curWorld],f=(m.lvl-w.lo)/Math.max(1,w.hi-w.lo);
  for(let i=0;i<n;i++){
    const miss=GEAR.filter(q=>P.gear[q.k].g===0),pool=miss.length&&rnd()<.5?miss:GEAR;
    const q=pool[Math.floor(rnd()*pool.length)],it=rollGear(q,curWorld,f,rollRarity());
    say(m.name+' dropped '+gearName(q,it)+'!',it.col);
    takeGear(it);
  }
}
const fmtSt=(k,v)=>SPECIAL[k]?Math.round(v*100)/100:Math.round(v*10)/10;
function statArr(st,lv,q){const a=[];for(const k of Object.keys(st)){const f=q&&q.st[k];if(f&&FLAT_STATS[k]){a.push('+'+fmtSt(k,st[k])+STAT_LBL[k]);const p=slotFlatPct(q,k,lv)*100;if(p>0)a.push('+'+fg2(p)+'% '+STAT_LBL[k].trim()+' (forge)');const fb=forgeBase(q,k,lv);if(fb>0)a.push('+'+fg2(fb)+STAT_LBL[k]+' (forge base)')}else a.push('+'+fmtSt(k,st[k]+(f?forgeEff(lv)*f[1]:0))+STAT_LBL[k])}return a}
function statTxt(st,lv,q){return statArr(st,lv,q).join(', ')}
const BAG_CAP=100,WH_CAP=100;let bagUid=1; /* v5_232 bag holds 100 slots (was 50); the hub Warehouse holds 100 spare gear pieces */
const bagArr=()=>P.bag||(P.bag=[]);
const whArr=()=>P.wh||(P.wh=[]);
const oreOf=it=>(2+it.g*2)*(1+it.r);
function bagCount(){let n=(P.coins>0)+(P.ore>0)+(P.wlv>0&&P.gear.wpn.g===0)+(P.alv>0&&P.gear.robe.g===0)+(P.eggs>0)+petStacks()+bagArr().length;for(const k of ['hp','ck','qi','tp'])if(P.pots[k]>0)n++;for(const q of GEAR)if(P.gear[q.k].g>0)n++;return n}
/* the bag used to hold 100: anything over the cap moves to the warehouse (up to its 100 slots) */
function fixBagOverflow(){const A=bagArr(),W=whArr();let n=0;while(bagCount()>BAG_CAP&&A.length&&W.length<WH_CAP){W.push(A.pop());n++}if(n){bagLog(n+' spare piece'+(n>1?'s':'')+' moved to the Warehouse (bag is now '+BAG_CAP+' slots)','#8d9aa2');save()}}
function takeGear(it){
  const q=GEAR.find(z=>z.k===it.slot),o=P.gear[q.k],nm=gearName(q,it),A=RAR[it.r];
  if(bagCount()<BAG_CAP){
    it.u=bagUid++;bagArr().push(it);lootIcon('g'+q.k+it.r,'&#10022;',1,it.col);
    say('Stored '+nm+' in your bag ('+statTxt(it.st,0,null)+'). Open the bag to equip it.',it.col);bagLog('Stored '+nm,it.col);pop(P.x,P.y-36,nm,it.col,15);
  }else{
    const ore=oreOf(it);P.ore+=ore;lootIcon('o','&#9670;',ore,'#7fe0ee');
    say('Bag full. Sold '+nm+' for '+ore+' ore.','#7fe0ee');bagLog('Bag full: sold '+nm+' \u2192 '+ore+' ore','#7fe0ee');
  }
  save();if(!$('forge').hidden)renderForge();
}
/* Ranged balance: damage falls off with distance (RANGE_FALL = loss at max range) and one ranged hit can never take more than
   RANGED_CAP of a normal monster's max HP, so long-range skills no longer one-shot. Bosses are not capped. Tune these two numbers. */
const RANGE_FALL=.5,RANGED_CAP=.5;
/* v5_80 NORMAL ATTACK RANGE per class [Cultivator, Night Blade, Iron Guardian, Storm Archer, Spirit Summoner]: 0 = melee (body size + 30), otherwise the attack
   reaches that many units. Ranged normal attacks lose up to BASIC_FALL of their damage at full range and you stand at BASIC_STAND of the range from the target. */
const BASIC_RANGE=[0,0,0,460,380],BASIC_FALL=.25,BASIC_STAND=.75,BASIC_COL=['','','','#9fe8c8','#9fe0ff'],BASIC_PSPD=1500,BASIC_PSC=.5,MELEE_BASIC_COL=['#cfe8ff','#c7a8ff','#ffcf8a'];let basicSwN=0; /* BASIC_PSC = size of the ranged normal attack bolt (1 = the size of a skill projectile). v5_343 MELEE_BASIC_COL = tint of the small slash of the melee normal attack (Cultivator, Night Blade, Iron Guardian); basicSwN alternates its side */ /* v5_343 BASIC_PSPD = speed of the visible bolt of the ranged normal attack (Storm Archer / Spirit Summoner); cosmetic only, the damage is still instant */
function rangedDmg(m,d,fr){d=Math.round(d*(1-RANGE_FALL*clamp(fr,0,1)));if(!m.boss)d=Math.min(d,Math.max(1,Math.round(m.maxhp*RANGED_CAP)));return d}
const CRIT_MUL=1.8;
const SKILL_WIND=.6; /* v5_349 TELEGRAPH FIRST, DAMAGE AFTER: a damaging skill shows its ground area for SKILL_WIND seconds (you are rooted and play the move), then the hit lands - only on what is still inside the area, so enemies / players can step out. 0 = old instant hits */
const SKILL_ATK_BLOCK=1; /* v5_362 the normal attack is paused this many seconds after a skill cast starts (shorter than SKILL_GCD) */
const SKILL_GCD=1.5; /* seconds between two skill casts (manual or auto); v5_190: 0.45 -> 1; v5_192: 2; v5_193: back to 1; v5_344: 1.5 (skill poses and effects are stretched to this length, see SKILL_T in anim3d.js / SKILL_FX_T in skillfx3d.js) */
function sd(m,x,fr){const c=rnd()<critChance();let d=Math.round(atkVal()*x*(c?critMul():1)*(.9+rnd()*.2));if(fr!==undefined)d=rangedDmg(m,d,fr);return hitMonster(m,d,c)}
/* the thing skills aim at: the attack target, else the selected monster (or selected player while PvP-flagged) */
function aimT(){const t=P.target&&!P.target.dead?P.target:null;if(t)return t;const q=P.sel;return q&&!q.dead&&(!q.isPl||pvpOk(q))?q:null}
/* v5_81 melee classes (Cultivator, Night Blade, Iron Guardian) are close-range fighters: their ranged-type skills only work on a target within MELEE_SKILL_RANGE
   (nothing is spent otherwise), and their projectiles stop there. Ranged classes (Storm Archer, Spirit Summoner) are unchanged. */
/* v5_82 Iron Guardian: all its attack skills and buffs only fire when the target is in real melee reach (body sizes + IG_PAD), the same reach as the normal attack,
   by hand and in auto-hunt. Before, Bash / Hammer reached 170-200 units and Earthquake / War Cry / Seismic Wave / the buffs triggered on enemies much farther away. */
const IG_PAD=40,IG_DMG_T={bash:1,hammer:1,quake:1,roar:1,counter:1,shockwave:1},IG_AUTO_T={bash:1,hammer:1,quake:1,roar:1,counter:1,shockwave:1,bulwark:1,ironskin:1};
const CAST_T=.3,CAST_T_LONG=.5, /* v5_155 cast pose halved (was .6 / 1.0) */ CAST_NOROOT={charge:1,shadowstep:1,rush:1,gale:1,leap:1},CAST_LONG={meteor:1,spiritbomb:1,rain:1,quake:1,hammer:1,wail:1,wolves:1,guardian:1,roar:1,eagle:1,bulwark:1,volley:1};
const BOSS_LEASH=4500,BOSS_LOSE=1500,MON_LEASH=800,MON_LOSE=1000; /* v5_157 leash enlarged (keep equal to monLeash / monLose / bossLeash / bossLose in game.go): was boss 3000 / 2400, monster 520 / 650; boss lose later set to 1500 */
const MELEE_SKILL_RANGE=200,MELEE_RANGED_T={pierce:1,fan:1,meteor:1,chain:1,drain:1,kunai:1,venom:1};
const AIM_REACH={charge:400,shadowstep:420,rush:420,shockwave:420,execute:200,siphon:170,bash:170,hammer:200}; /* v5_122 reach used to pick a target for a skill cast with no target */
/* v5_122 manual casts never need a target in range: nothing in reach -> the skill still fires (toward where you face; dashes move you forward) and costs Qi / starts its cooldown.
   Auto-hunt (useSkill(i,true)) keeps the old range checks so it does not waste Qi on far targets. */
const WHIFF_R={shadowstep:420,execute:200,siphon:170,venom:1,bash:170,hammer:200,blast:520,stormarrow:520,chains:400,strike:170,flurry:170,cleave:200,leap:360,chain:420};
function hasFoeFor(t,tg0,mel,mr){
  const r=t==='venom'?(mel?mr:460):WHIFF_R[t],ok=q=>q&&!q.dead&&(!q.isPl||pvpOk(q))&&dist(q.x,q.y,P.x,P.y)<=r;
  if(ok(tg0)||nearest(r))return true;
  if(t==='chain'&&tg0&&!tg0.dead&&dist(tg0.x,tg0.y,P.x,P.y)<600)return true;
  if(t==='chains'&&foes().some(q=>dist(q.x,q.y,P.x,P.y)<400))return true;
  return false}
function whiffCast(t,s){
  const a=P.face,cx=Math.cos(a),cy=Math.sin(a);
  if(t==='shadowstep'||t==='leap'){const L=t==='shadowstep'?260:200,sx=P.x,sy=P.y;
    for(let j=0;j<12;j++)spark(sx+cx*L*j/12,sy+cy*L*j/12,s.col,2,60,.4,2.4);
    P.x=sx+cx*L;P.y=sy+cy*L;P.inv=Math.max(P.inv,.3);ring(P.x,P.y,50,s.col,'whirl');fxs({k:'ri',x:P.x,y:P.y,r:50,c:s.col,q:'whirl',s:1});blinkStart(sx,sy,s.col);return}
  const D=({blast:200,stormarrow:260,chain:200,chains:160})[t]||90,x=P.x+cx*D,y=P.y+cy*D;
  for(let j=1;j<=6;j++)spark(P.x+cx*D*j/6,P.y+cy*D*j/6,s.col,1,40,.35,2.4);
  ring(x,y,45,s.col);spark(x,y,s.col,14,160,.4,2.4);fxs({k:'ri',x:Math.round(x),y:Math.round(y),r:45,c:s.col})}
/* v5_130 real reach of every attack skill type = [distance from you, 1 if the target's body radius counts]. Mirrors the radius / length used by useSkill itself. */
function skillReach(t,tr,mel,mr){if(SIGR[t])return[SIGR[t],0];switch(t){
  case 'nova':return [tr<0?120:150+tr*14,1];case 'drain':return [170,1];case 'bladestorm':return [120+tr*8,1];
  case 'quake':return [160+tr*12,1];case 'roar':return [240,1];case 'counter':return [150+tr*8,1];
  case 'soulburst':return [140+tr*10,1];case 'wail':return [240,1];case 'harvest':return [200,1];
  case 'chains':return [400,0];case 'shockwave':return [420,1];case 'rush':return [280+tr*10,1];
  case 'shadowstep':return [420,0];case 'execute':return [200,0];case 'siphon':return [170,0];case 'venom':return [mel?mr:460,0];
  case 'charge':return [400,0];case 'bash':case 'strike':case 'flurry':return [170,0];case 'hammer':case 'cleave':return [200,0];case 'leap':return [360,0];
  case 'pierce':case 'fan':return [mel?mr+40:364,1];case 'kunai':return [mel?mr+40:418,1];case 'arrow':return [720,1];case 'volley':return [490,1];
  case 'blast':case 'stormarrow':case 'rain':case 'trap':case 'spiritbomb':return [520,0];case 'meteor':return [450,0];case 'chain':return [600,0];
}return null}
/* v5_345 TELEGRAPH: while a skill is being cast (the whole global lock, SKILL_GCD) its ground area flashes, so you can see where it can deal damage.
   skTeleSpec(...) returns the shapes the skill really uses (same numbers as useSkill / sigCast): {k:'c',x,y,r} circle, {k:'l',x,y,ang,L,w} lane (w = half width),
   {k:'a',x,y,ang,r,h} fan (h = half angle). useSkill pushes them into tele[] when the cast succeeds; drawn in 2D (draw loop) and 3D (T3.tl pool). Off switch: localStorage woa_tele='0'. */
const TELE_ON=(()=>{try{return localStorage.getItem('woa_tele')!=='0'}catch(e){return true}})();
/* v5_349 is unit q (monster / player) inside one of the shown shapes (circle / lane / fan), counting its radius? */
function teleClearOwn(){for(let i=tele.length-1;i>=0;i--)if(tele[i].own)tele.splice(i,1)} /* v5_352 tele[] also holds other players' areas: a cast / dodge / death only clears MY entries */
function teleCovers(q){const S=P.teleOn;if(!S)return true;
  for(const e of S){
    if(e.k==='c'){if(dist(q.x,q.y,e.x,e.y)<e.r+q.r)return true}
    else if(e.k==='l'){if(sigInLine(q,e.x,e.y,e.ang,e.L,e.w))return true}
    else{const d=dist(q.x,q.y,e.x,e.y);if(d<e.r+q.r){let da=Math.abs(Math.atan2(q.y-e.y,q.x-e.x)-e.ang);if(da>Math.PI)da=Math.PI*2-da;if(da<=e.h+Math.atan2(q.r,Math.max(d,1)))return true}}
  }return false}
function skTeleSpec(t,tr,mel,mr,a,tg0){
  const at=(rng,fd)=>{const n=tg0&&!tg0.dead&&(!tg0.isPl||pvpOk(tg0))?tg0:nearest(rng);return n?{x:n.x,y:n.y}:{x:P.x+Math.cos(P.face)*fd,y:P.y+Math.sin(P.face)*fd}};
  const C=(x,y,r)=>({k:'c',x,y,r}),Ln=(len,w)=>({k:'l',x:P.x,y:P.y,ang:a,L:len,w}),F=(r,h)=>({k:'a',x:P.x,y:P.y,ang:a,r,h});
  const self=r=>[C(P.x,P.y,r)],one=(rng,r)=>{const n=(tg0&&!tg0.dead&&(!tg0.isPl||pvpOk(tg0)))?tg0:nearest(rng);return n?[C(n.x,n.y,r)]:null},grd=(rng,fd,r)=>{const n=at(rng,fd);return [C(n.x,n.y,r)]};
  if(SIGTL[t])return SIGTL[t](self,one,grd,Ln,F,at,C);
  switch(t){
    case 'nova':return self(tr<0?120:150+tr*14);case 'drain':return self(170);case 'bladestorm':return self(120+tr*8);
    case 'quake':return self(160+tr*12);case 'roar':return self(240);case 'counter':return self(150+tr*8);
    case 'soulburst':return self(140+tr*10);case 'wail':return self(240);case 'harvest':return self(200);case 'chains':return self(400);
    case 'rush':return [Ln(280+tr*10,45)];case 'shockwave':return [Ln(420,70)];
    case 'cleave':return [F(150+tr*10,1.25)];
    case 'hammer':return one(200,100+tr*6);case 'bash':return one(170,50);case 'strike':return one(170,50);case 'flurry':return one(170,40);
    case 'execute':return one(200,55);case 'siphon':return one(170,45);case 'venom':return one(mel?mr:460,36);
    case 'leap':return one(360,70);case 'charge':return one(400,70);case 'shadowstep':return one(420,60);
    case 'pierce':return [Ln(mel?Math.min(364,mr+40):364,26)];
    case 'fan':{const n=3+Math.floor(tr/2);return [F(mel?Math.min(364,mr+40):364,(n-1)/2*.17+.08)]}
    case 'kunai':{const n=3+Math.floor(tr/3);return [F(mel?Math.min(418,mr+40):418,(n-1)/2*.08+.06)]}
    case 'arrow':return [Ln(720,22)];
    case 'volley':{const n=5+Math.floor(tr/2);return [F(490,(n-1)/2*.13+.08)]}
    case 'rain':return grd(520,240,110+tr*6);case 'trap':return grd(520,240,100+tr*5);case 'blast':return one(520,110+tr*5);
    case 'spiritbomb':return grd(520,240,160+tr*12);case 'meteor':return grd(450,220,110+tr*10);
    case 'stormarrow':case 'chain':return one(600,40);
  }
  return null}
const SIGTL={ /* signature skills that damage: [shapes] from the numbers in their SIGF entries */
  sg_c100:(S)=>S(250),sg_n200:(S)=>S(300),sg_n1000:(S)=>S(520),sg_g300:(S)=>S(280),sg_g500:(S)=>S(300),sg_s100:(S)=>S(440),
  sg_c200:(S,O,G)=>G(520,260,280),sg_c300:(S,O,G)=>G(520,240,150),sg_a200:(S,O,G)=>G(520,260,200),sg_a750:(S,O,G)=>G(520,260,330),sg_s1000:(S,O,G)=>G(520,260,340),
  sg_n300:(S,O)=>O(420,230),sg_n100:(S,O)=>O(460,80),sg_n500:(S,O)=>O(460,80),sg_a50:(S,O)=>O(720,80),sg_a500:(S,O)=>O(900,80),sg_a300:(S,O)=>O(520,60),
  sg_c750:(S,O,G,Ln)=>[Ln(720,130)],sg_g100:(S,O,G,Ln)=>[Ln(420,110)],sg_s500:(S,O,G,Ln)=>[Ln(760,130)],sg_a100:(S,O,G,Ln,F)=>[F(570,.48)],
  sg_n750:(S,O,G,Ln,F,at,C)=>{const n=at(420,260),b=Math.atan2(n.y-P.y,n.x-P.x),H=330,o=[];for(const an of [b+Math.PI/4,b-Math.PI/4])o.push({k:'l',x:n.x-Math.cos(an)*H,y:n.y-Math.sin(an)*H,ang:an,L:H*2,w:55});return o}
};
/* v5_189 RESERVED SKILL: a skill pressed / tapped while it (or the global lock) is not ready is RESERVED and cast the moment it is ready; pressing another skill replaces the reservation.
   With no manual reservation the HUD shows the auto-cast skill that will fire next, also labelled Reserved. A reservation expires after RSV_MAX seconds. */
const RSV_MAX=10;
/* v5_397 RESERVED SKILL OUT OF RANGE: a damaging skill whose target (the attack target, or else the selected monster / player) is outside THAT skill's reach is no longer dropped.
   It stays reserved and the hero WALKS toward the target (stopping at 90% of the reach) and casts the moment it is in range. skOor(id) = {t,stop} while out of range, else null.
   Steering by hand (WASD / joystick) cancels it; so do the reservation timeout (RSV_MAX), a dead target, no Qi / cooldown, a cast in progress is waited for. */
function skOor(id){
  const s=SKILLS[id];if(!s||!(s.m>0)||HEAL_SKILL_T[s.t]||inTown())return null;
  const tg=aimT();if(!tg)return null;
  const rc=skillReach(s.t,s.tier,P.cls<3,MELEE_SKILL_RANGE);if(!rc)return null;
  if(dist(tg.x,tg.y,P.x,P.y)<=rc[0]+(rc[1]?tg.r:0))return null;
  return {t:tg,stop:Math.max(20,rc[0]*.9)};
}
function manualSkill(i){
  const id=EQ[i],old=P.rsv,oldT=P.rsvT;P.rsv=-1; /* a manual press that casts or reserves replaces the reserved skill; one that does nothing leaves it alone */
  if(id<0||useSkill(i))return;
  P.rsv=old;P.rsvT=oldT;
  if(P.dead>0||!started)return;
  /* v5_191 only a READY skill (off cooldown, Qi / HP paid) can be reserved; it then waits only for the 1 s lock between casts. A skill on cooldown or without Qi / HP cannot be clicked at all. */
  if(SCD[id]<=0&&skCanPay(SKILLS[id])&&((P.skLock>0&&i<AUTO_SLOTS)||skOor(id))){P.rsv=i;P.rsvT=RSV_MAX} /* v5_397 also reserved when the target is out of this skill's range: the hero walks into range */
}
function useSkill(i,auto,res){ /* res (v5_349) = the second half of a telegraphed cast: the hit itself, called by the wind-up timer */
  if(P.dead>0||!started)return false;
  if(auto&&trOpen())return false; /* v5_368 no auto skills while a trade window is open; casting by hand cancels the trade */
  const id=EQ[i];if(id<0){say('Empty slot. Press K to equip a skill.','#8d9aa2');return false}
  /* v5_84 ranged classes (Storm Archer, Spirit Summoner) cannot cast any skill inside the safe hub (manual, hotkey or auto-hunt). Nothing is spent. */
  const s=SKILLS[id],t=s.t,tr=s.tier;
  /* v5_90 no attacking in the safe hub: ranged classes cannot cast anything; every class loses its damaging skills (heals / shields / buffs still work) */
  /* v5_388 HUB CASTING: every class can cast every skill by hand in the safe hub (effects play, Qi / cooldown are spent) but nothing takes damage: hitMonster / hitPeer / foes() all refuse inside the hub.
     Auto-hunt still never casts in the hub (it would only burn Qi and cooldowns). */
  if(inTown()){if(auto)return false;if(s.m>0&&!HEAL_SKILL_T[t]&&!(P.hubSkMsg>0)){say('Safe hub: skills can be cast here but deal no damage.','#8d9aa2');P.hubSkMsg=2}}
  const prio=!auto&&i>=AUTO_SLOTS; /* v5_156 slots R and T (13, 14) are PRIORITY skills: pressed / clicked / tapped by hand they cast at any moment - they ignore the short global lock and interrupt a cast pose in progress */
  if(SCD[id]>0||!skCanPay(s)||(P.skLock>0&&!prio&&!res))return false;if(prio)P.cast=0; /* one skill at a time: short global lock after any cast; the basic attack IS blocked by it (v5_361) */
  const hpc=skHp(s)?skHpCost(s):0; /* v5_188b HP price fixed BEFORE the heal below */
  const _fx0=fx.length; /* v5_344 rings made by this cast are stretched to the global lock below */
  /* v5_122 skills work outside attack mode too: when nothing is targeted or selected and a monster is inside THIS skill's reach, the nearest one is selected
     (target frame shows it, you do not start auto-attacking) and the skill aims at it. Heals / buffs and the hub rules are unchanged. */
  if(!aimT()&&s.m>0&&!HEAL_SKILL_T[t]&&!inTown()){const e=nearest(AIM_REACH[t]||(P.cls<3?MELEE_SKILL_RANGE:520));if(e&&!e.dead&&!e.isPl)P.sel=e}
  const tg0=aimT(),a=tg0?Math.atan2(tg0.y-P.y,tg0.x-P.x):P.face,A=atkVal();
  const mel=P.cls<3,mr=MELEE_SKILL_RANGE;
  let _tl=null;if(TELE_ON&&!res&&((s.m>0&&!HEAL_SKILL_T[t])||SIGTL[t])){try{_tl=skTeleSpec(t,tr,mel,mr,a,tg0)}catch(e){_tl=null}} /* v5_345 ground area of this cast, taken BEFORE a dash moves you */
  if(auto&&P.cls===2&&IG_DMG_T[t]){const e=tg0||nearest(IG_PAD+80);if(!e||dist(e.x,e.y,P.x,P.y)>P.r+e.r+IG_PAD)return false}
  if(auto&&mel&&MELEE_RANGED_T[t]){const e=tg0?(dist(tg0.x,tg0.y,P.x,P.y)<=mr+tg0.r?tg0:null):nearest(mr);if(!e)return false}
  const pr=(g,dm)=>projs.push({x:P.x,y:P.y,vx:Math.cos(g)*520,vy:Math.sin(g)*520,life:mel?Math.min(.7,(mr+40)/520):.7,l0:mel?Math.min(.7,(mr+40)/520):.7,dmg:dm,hit:new Set(),ang:g,col:s.col});
  /* v5_130 IN ATTACK MODE (auto-hunt / F / a target is set) an attack skill is NOT cast when the target is outside THAT skill's real reach: nothing is spent, no cooldown.
     Reach = the radius / length / flight distance the skill really uses below (skillReach). Outside attack mode manual casts keep the v5_122 behaviour (whiff toward where you face). */
  if((auto||P.fatk||(P.target&&!P.target.dead))&&s.m>0&&!HEAL_SKILL_T[t]){
    const rc=skillReach(t,tr,mel,mr);
    if(rc){const ok=tg0?dist(tg0.x,tg0.y,P.x,P.y)<=rc[0]+(rc[1]?tg0.r:0):!!nearest(rc[0]);
      if(!ok){if(!auto&&!(P.rngMsg>0)){say(s.n+(SCD[id]<=0&&skCanPay(s)?': target is out of range, moving closer.':': target is out of range.'),'#8d9aa2');P.rngMsg=1.5}return false}}
  }
  if(_tl&&!res&&!prio&&SKILL_WIND>0){ /* v5_349 first half: show the area, root + play the move, lock the skills; the hit comes from the timer in the update loop (P.pend) */
    teleClearOwn();for(const q of _tl)if(tele.length<12)tele.push(Object.assign({col:s.col,t:0,max:SKILL_WIND+.3,own:1},q));
    {const r0=Math.round,r2=v=>Math.round(v*100)/100;fxs({k:'tl',a:_tl.slice(0,6).map(q=>q.k==='c'?['c',r0(q.x),r0(q.y),r0(q.r)]:q.k==='l'?['l',r0(q.x),r0(q.y),r2(q.ang),r0(q.L),r0(q.w)]:['a',r0(q.x),r0(q.y),r2(q.ang),r0(q.r),r2(q.h)])})} /* v5_352 other players see the area too (cosmetic fx message, the server relays it to nearby players) */
    P.pend={i,auto,t:0,D:SKILL_WIND,spec:_tl};if(tg0)P.face=a;
    P.skT=t;P.skTi=(P.skTi|0)+1;P.swing=.2;P.skLock=SKILL_GCD;P.atkBlk=SKILL_ATK_BLOCK;P.cast=SKILL_WIND;P.castMax=SKILL_WIND;P.mv=null;
    return true}
  if(s.sig){if(sigCast(s,id,tg0,a,A,auto)===false)return false} /* v5_160 signature skills */
  else if(!auto&&WHIFF_R[t]&&!hasFoeFor(t,tg0,mel,mr))whiffCast(t,s);
  else if(t==='pierce'){P.face=a;pr(a,A*s.m);fxs({k:'pr',x:P.x,y:P.y,a:[+a.toFixed(2)],c:s.col})}
  else if(t==='fan'){const n=3+Math.floor(tr/2),an=[];P.face=a;for(let j=0;j<n;j++){const g=a+(j-(n-1)/2)*.17;an.push(+g.toFixed(2));pr(g,A*s.m)}fxs({k:'pr',x:P.x,y:P.y,a:an,c:s.col})}
  else if(t==='kunai'){
    const n=3+Math.floor(tr/3),an=[];P.face=a;
    for(let j=0;j<n;j++){const g=a+(j-(n-1)/2)*.08;an.push(+g.toFixed(2));projs.push({x:P.x,y:P.y,vx:Math.cos(g)*760,vy:Math.sin(g)*760,life:mel?Math.min(.55,(mr+40)/760):.55,l0:mel?Math.min(.55,(mr+40)/760):.55,dmg:A*s.m,hit:new Set(),ang:g,col:s.col})}
    fxs({k:'pr',x:P.x,y:P.y,a:an,c:s.col})}
  else if(t==='shadowstep'||t==='execute'||t==='siphon'||t==='venom'){
    /* NIGHT BLADE single-target skills: nothing is spent when there is no enemy in range */
    const rng=t==='shadowstep'?420:t==='venom'?(mel?mr:460):t==='execute'?200:170,ok=q=>q&&!q.dead&&(!q.isPl||pvpOk(q))&&dist(q.x,q.y,P.x,P.y)<=rng;
    const c=ok(tg0)?tg0:nearest(rng);
    if(!c)return false;
    const hit=(q,x,f)=>q.isPl?sdp(q,x,f):sd(q,x,f),ma=Math.atan2(c.y-P.y,c.x-P.x);
    P.face=ma;P.target=c;P.task=null;P.mv=null;
    if(t==='shadowstep'){
      const gap=P.r+c.r+18,bx0=P.x,by0=P.y;
      for(let j=0;j<12;j++)spark(P.x+(c.x-P.x)*j/12,P.y+(c.y-P.y)*j/12,s.col,2,60,.4,2.4);
      P.x=c.x+Math.cos(ma)*gap;P.y=c.y+Math.sin(ma)*gap;P.face=ma+Math.PI;P.inv=Math.max(P.inv,.3);
      hit(c,s.m*1.35);ring(c.x,c.y,60,s.col,'whirl');spark(c.x,c.y,s.col,24,240,.5,2.8);shake=Math.max(shake,.4);
      fxs({k:'ri',x:c.x,y:c.y,r:60,c:s.col,q:'whirl',s:1});blinkStart(bx0,by0,s.col)}
    else if(t==='execute'){
      const f=c.maxhp>0?clamp(c.hp/c.maxhp,0,1):1;
      hit(c,s.m*(1+(1-f)*1.2));ring(c.x,c.y,55,s.col);spark(c.x,c.y,s.col,22,220,.5,2.8);shake=Math.max(shake,.35);
      fxs({k:'ri',x:c.x,y:c.y,r:55,c:s.col,s:1})}
    else if(t==='siphon'){
      const dmg=hit(c,s.m)||0,h=healS(Math.round(Math.min(maxHp()*.2,dmg*.5)));
      if(h>0){P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#ff7a9a',15)}
      ring(c.x,c.y,45,s.col);spark(c.x,c.y,'#ff5a7a',16,180,.45,2.6);fxs({k:'ri',x:c.x,y:c.y,r:45,c:s.col})}
    else{
      const vs=[c];for(const m of mons){if(vs.length>=3)break;if(m!==c&&!m.dead&&dist(m.x,m.y,c.x,c.y)<180)vs.push(m)}
      const tick=s.m*.3,pts=[];
      for(const q of vs){
        hit(q,s.m*.4,dist(q.x,q.y,P.x,P.y)/460);ring(q.x,q.y,36,s.col);
        for(let j=1;j<=5;j++)delayed.push({t:.8*j,f:()=>{if(!q.dead&&(!q.isPl||pvpOk(q))){hit(q,tick);spark(q.x,q.y,s.col,5,60,.5,2.4)}}});
        pts.push(Math.round(P.x),Math.round(P.y),Math.round(q.x),Math.round(q.y))}
      fxs({k:'ch',p:pts,c:s.col})}
  }
  else if(t==='bladestorm'){
    const r=120+tr*8;P.inv=Math.max(P.inv,1);
    for(let j=0;j<4;j++)delayed.push({t:.25*j,f:()=>{if(P.dead>0)return;
      for(const m of mons)if(!m.dead&&dist(m.x,m.y,P.x,P.y)<r+m.r)sd(m,s.m);
      for(const q of foes())if(dist(q.x,q.y,P.x,P.y)<r+q.r)sdp(q,s.m);
      ring(P.x,P.y,r*(.6+.13*j),s.col,'whirl');spark(P.x,P.y,s.col,14,r*1.6,.4,2.6);shake=Math.max(shake,.25)}});
    fxs({k:'ri',x:P.x,y:P.y,r,c:s.col,q:'whirl',s:1})}
  else if(t==='smoke'){
    P.vlT=Math.max(P.vlT,6+tr*.5);P.bf=Math.max(P.bfT>0?P.bf:0,.2+(s.k||0)*.006);P.bfT=Math.max(P.bfT,P.vlT);P.inv=Math.max(P.inv,1.2);
    ring(P.x,P.y,100,s.col,'whirl');spark(P.x,P.y,s.col,30,200,.8,3);pop(P.x,P.y-34,'VEIL','#c7a8ff',15);fxs({k:'ri',x:P.x,y:P.y,r:100,c:s.col,q:'whirl',s:1})}
  else if(t==='rush'){
    const L=280+tr*10,sx=P.x,sy=P.y,cx=Math.cos(a),cy=Math.sin(a),ex=sx+cx*L,ey=sy+cy*L;
    const inLine=q=>{const dx=q.x-sx,dy=q.y-sy,u=dx*cx+dy*cy,v=Math.abs(-dx*cy+dy*cx);return u>-q.r&&u<L+q.r&&v<45+q.r};
    for(const m of mons)if(!m.dead&&inLine(m))sd(m,s.m);
    for(const q of foes())if(inLine(q))sdp(q,s.m);
    for(let j=0;j<14;j++)spark(sx+(ex-sx)*j/14,sy+(ey-sy)*j/14,s.col,3,70,.4,2.6);
    P.face=a;P.x=ex;P.y=ey;P.inv=Math.max(P.inv,.4);shake=Math.max(shake,.4);ring(ex,ey,60,s.col,'whirl');
    fxs({k:'ch',p:[Math.round(sx),Math.round(sy),Math.round(ex),Math.round(ey)],c:s.col});blinkStart(sx,sy,s.col)}
  /* ===== IRON GUARDIAN ===== */
  else if(t==='bash'||t==='hammer'){
    const rng=t==='hammer'?200:170,ok=q=>q&&!q.dead&&(!q.isPl||pvpOk(q))&&dist(q.x,q.y,P.x,P.y)<=rng;
    const c=ok(tg0)?tg0:nearest(rng);if(!c)return false;
    P.face=Math.atan2(c.y-P.y,c.x-P.x);P.target=c;P.task=null;P.mv=null;hitAny(c,s.m);
    if(t==='bash'){P.sh=Math.max(P.sh,Math.round(maxHp()*(.05+tr*.01)));P.shT=Math.max(P.shT||0,6);ring(c.x,c.y,50,s.col);spark(c.x,c.y,s.col,18,200,.4,2.6);shake=Math.max(shake,.3);fxs({k:'ri',x:c.x,y:c.y,r:50,c:s.col})}
    else{const r=100+tr*6;for(const q of mons)if(q!==c&&!q.dead&&dist(q.x,q.y,c.x,c.y)<r+q.r)sd(q,s.m*.5);for(const q of foes())if(q!==c&&dist(q.x,q.y,c.x,c.y)<r+q.r)sdp(q,s.m*.5);
      ring(c.x,c.y,r,s.col,'whirl');spark(c.x,c.y,s.col,30,260,.6,3);shake=Math.max(shake,.55);fxs({k:'ri',x:c.x,y:c.y,r,c:s.col,q:'whirl',s:1})}}
  else if(t==='charge'){
    /* v5_159 IRON GUARDIAN gap-closer: rush to a target up to 400 away (in front of it, not behind), hit it and gain a short shield.
       It is the answer to kiting Storm Archers / Summoners; it does nothing when no enemy is in reach (nothing is spent). */
    const rng=400,ok=q=>q&&!q.dead&&(!q.isPl||pvpOk(q))&&dist(q.x,q.y,P.x,P.y)<=rng;
    const c=ok(tg0)?tg0:nearest(rng);if(!c)return false;
    const ma=Math.atan2(c.y-P.y,c.x-P.x),gap=P.r+c.r+24,bx0=P.x,by0=P.y;
    for(let j=0;j<12;j++)spark(P.x+(c.x-P.x)*j/12,P.y+(c.y-P.y)*j/12,s.col,2,60,.4,2.4);
    P.x=c.x-Math.cos(ma)*gap;P.y=c.y-Math.sin(ma)*gap;P.face=ma;P.target=c;P.task=null;P.mv=null;P.inv=Math.max(P.inv,.3);
    hitAny(c,s.m);
    P.sh=Math.max(P.sh,Math.round(maxHp()*(.04+tr*.008)));P.shT=Math.max(P.shT||0,5);
    ring(c.x,c.y,70,s.col,'whirl');spark(c.x,c.y,s.col,24,240,.5,2.8);shake=Math.max(shake,.4);
    fxs({k:'ri',x:c.x,y:c.y,r:70,c:s.col,q:'whirl',s:1});blinkStart(bx0,by0,s.col)}
  else if(t==='quake'||t==='roar'||t==='counter'){
    const r=t==='quake'?160+tr*12:t==='roar'?240:150+tr*8;
    if(auto&&!mons.some(m=>!m.dead&&dist(m.x,m.y,P.x,P.y)<r+m.r)&&!foes().some(q=>dist(q.x,q.y,P.x,P.y)<r+q.r))return false;
    const f=clamp(P.hp/maxHp(),0,1);aoeHit(P.x,P.y,r,t==='counter'?s.m*(1+(1-f)*1.5):s.m);
    ring(P.x,P.y,r,s.col,'whirl');spark(P.x,P.y,s.col,28,r*1.8,.5,2.8);shake=Math.max(shake,.45);
    if(t==='quake')for(let j=1;j<=2;j++)delayed.push({t:.3*j,f:()=>{if(P.dead>0)return;aoeHit(P.x,P.y,r,s.m*.35);ring(P.x,P.y,r*(1+.1*j),s.col)}});
    if(t==='roar'){P.bf=Math.max(P.bfT>0?P.bf:0,.15+(s.k||0)*.004);P.bfT=Math.max(P.bfT,8);pop(P.x,P.y-34,'ROAR','#ffb070',15);partyShare('atk',P.bf*.5);if(MP)netSend({t:'taunt'})}
    fxs({k:'ri',x:P.x,y:P.y,r,c:s.col,q:'whirl',s:1})}
  else if(t==='bulwark'||t==='ironskin'){
    if(t==='bulwark'){P.sh=Math.round(maxHp()*(.2+tr*.03));P.shT=10;P.dr=Math.max(P.drT>0?P.dr:0,.2);P.drT=Math.max(P.drT,6)}
    else{P.dr=.35+Math.min(.25,tr*.02);P.drT=10;const h=healS(Math.round(maxHp()*.1));P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#5fd3a5',15)}
    ring(P.x,P.y,80,s.col);spark(P.x,P.y,s.col,24,120,.8,3);pop(P.x,P.y-44,t==='bulwark'?'BULWARK':'IRON SKIN','#ffd27a',14);fxs({k:'ri',x:P.x,y:P.y,r:80,c:s.col})}
  else if(t==='shockwave'){
    const L=420,cx=Math.cos(a),cy=Math.sin(a),inLine=q=>{const dx=q.x-P.x,dy=q.y-P.y,u=dx*cx+dy*cy,v=Math.abs(-dx*cy+dy*cx);return u>-q.r&&u<L+q.r&&v<70+q.r};
    P.face=a;for(const m of mons)if(!m.dead&&inLine(m))sd(m,s.m);for(const q of foes())if(inLine(q))sdp(q,s.m);
    for(let j=0;j<16;j++)spark(P.x+cx*L*j/16,P.y+cy*L*j/16,s.col,3,90,.45,2.8);ring(P.x+cx*L*.5,P.y+cy*L*.5,70,s.col,'whirl');shake=Math.max(shake,.4);
    fxs({k:'ch',p:[Math.round(P.x),Math.round(P.y),Math.round(P.x+cx*L),Math.round(P.y+cy*L)],c:s.col})}
  /* ===== STORM ARCHER ===== */
  else if(t==='arrow'){P.face=a;projs.push({x:P.x,y:P.y,vx:Math.cos(a)*900,vy:Math.sin(a)*900,life:.8,l0:.8,dmg:A*s.m*(P.gsT>0?1.4:1),hit:new Set(),ang:a,col:s.col});fxs({k:'pr',x:P.x,y:P.y,a:[+a.toFixed(2)],c:s.col})}
  else if(t==='volley'){const n=5+Math.floor(tr/2),an=[];P.face=a;for(let j=0;j<n;j++){const g=a+(j-(n-1)/2)*.13;an.push(+g.toFixed(2));projs.push({x:P.x,y:P.y,vx:Math.cos(g)*700,vy:Math.sin(g)*700,life:.7,l0:.7,dmg:A*s.m*(P.gsT>0?1.4:1),hit:new Set(),ang:g,col:s.col})}fxs({k:'pr',x:P.x,y:P.y,a:an,c:s.col})}
  else if(t==='rain'||t==='trap'){
    const n=tg0||nearest(520),x=n?n.x:P.x+Math.cos(P.face)*240,y=n?n.y:P.y+Math.sin(P.face)*240,r=t==='rain'?110+tr*6:100+tr*5;
    if(n)P.face=Math.atan2(n.y-P.y,n.x-P.x);
    ring(x,y,r,s.col);ring(x,y,r*.6,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r,c:s.col});
    const waves=t==='rain'?3:6,iv=t==='rain'?.45:.8,per=t==='rain'?s.m:s.m*.55;
    for(let j=1;j<=waves;j++)delayed.push({t:iv*j,f:()=>{aoeHit(x,y,r,per,dist(x,y,P.x,P.y)/520);ring(x,y,r*.7,s.col,'whirl');spark(x,y,s.col,16,r*1.4,.4,2.6)}})}
  else if(t==='blast'||t==='stormarrow'){
    const rng=520,c=(tg0&&!tg0.dead&&(!tg0.isPl||pvpOk(tg0))&&dist(tg0.x,tg0.y,P.x,P.y)<=rng)?tg0:nearest(rng);if(!c)return false;
    P.face=Math.atan2(c.y-P.y,c.x-P.x);P.target=c;
    if(t==='blast'){const r=110+tr*5;hitAny(c,s.m,dist(c.x,c.y,P.x,P.y)/rng);
      for(const q of mons)if(q!==c&&!q.dead&&dist(q.x,q.y,c.x,c.y)<r+q.r)sd(q,s.m*.65,dist(c.x,c.y,P.x,P.y)/rng);
      for(const q of foes())if(q!==c&&dist(q.x,q.y,c.x,c.y)<r+q.r)sdp(q,s.m*.65,dist(c.x,c.y,P.x,P.y)/rng);
      ring(c.x,c.y,r,s.col,'whirl');spark(c.x,c.y,s.col,30,280,.6,3.2);shake=Math.max(shake,.45);fxs({k:'ri',x:c.x,y:c.y,r,c:s.col,q:'whirl',s:1})}
    else{const hit=new Set(),pts=[];let px=P.x,py=P.y,cc=c;
      for(let j=0;j<3+Math.ceil(tr/2)&&cc;j++){hit.add(cc);hitAny(cc,s.m*(1-j*.04),dist(cc.x,cc.y,P.x,P.y)/rng);
        for(let q=0;q<7;q++)spark(px+(cc.x-px)*q/7,py+(cc.y-py)*q/7,s.col,1,40,.35,2.4);ring(cc.x,cc.y,36,s.col);
        pts.push(Math.round(px),Math.round(py),Math.round(cc.x),Math.round(cc.y));px=cc.x;py=cc.y;
        let bb=null,bd=260;for(const m of mons){if(m.dead||hit.has(m))continue;const d=dist(m.x,m.y,px,py);if(d<bd){bd=d;bb=m}}for(const m of foes()){if(hit.has(m))continue;const d=dist(m.x,m.y,px,py);if(d<bd){bd=d;bb=m}}cc=bb}
      fxs({k:'ch',p:pts,c:s.col})}}
  else if(t==='eagle'){P.ceT=8+tr*.5;P.bf=Math.max(P.bfT>0?P.bf:0,.12);P.bfT=Math.max(P.bfT,P.ceT);ring(P.x,P.y,90,s.col);pop(P.x,P.y-34,'EAGLE EYE','#ffe27a',15);fxs({k:'ri',x:P.x,y:P.y,r:90,c:s.col})}
  else if(t==='gale'){
    const c=tg0||nearest(520),ba=c?Math.atan2(P.y-c.y,P.x-c.x):P.face+Math.PI,sx=P.x,sy=P.y;
    P.x+=Math.cos(ba)*240;P.y+=Math.sin(ba)*240;P.galeLock=30;P.vlT=Math.max(P.vlT,4);P.inv=Math.max(P.inv,.3);P.gsT=4;
    for(let j=0;j<12;j++)spark(sx+(P.x-sx)*j/12,sy+(P.y-sy)*j/12,s.col,2,60,.4,2.4);ring(P.x,P.y,60,s.col,'whirl');
    if(c){const fa=Math.atan2(c.y-P.y,c.x-P.x),an=[];P.face=fa;for(let j=0;j<3;j++){const g=fa+(j-1)*.1;an.push(+g.toFixed(2));projs.push({x:P.x,y:P.y,vx:Math.cos(g)*760,vy:Math.sin(g)*760,life:.6,l0:.6,dmg:A*s.m,hit:new Set(),ang:g,col:s.col})}fxs({k:'pr',x:P.x,y:P.y,a:an,c:s.col})}
    else fxs({k:'ri',x:P.x,y:P.y,r:60,c:s.col,q:'whirl',s:1});blinkStart(sx,sy,s.col)}
  /* ===== SPIRIT SUMMONER ===== */
  else if(t==='wolves'||t==='guardian'){
    if(t==='guardian'){P.sh=Math.round(maxHp()*(.15+tr*.03));P.shT=10}
    const sk=t==='wolves'?1:2;P.spirits.push({k:sk,t:t==='wolves'?7+tr*.5:10,iv:t==='wolves'?.7:1,cd:0,dmg:s.m,col:s.col,r:t==='wolves'?320:260});
    {const same=P.spirits.filter(q=>q.k===sk);if(same.length>(sk===1?3:1))P.spirits.splice(P.spirits.indexOf(same[0]),1)}
    ring(P.x,P.y,70,s.col,'whirl');spark(P.x,P.y,s.col,24,140,.8,3);pop(P.x,P.y-40,t==='wolves'?'SPIRIT WOLF':'GUARDIAN','#9fe0ff',14);fxs({k:'ri',x:P.x,y:P.y,r:70,c:s.col,q:'whirl',s:1})}
  else if(t==='soulburst'||t==='wail'||t==='harvest'){
    const r=t==='soulburst'?140+tr*10:t==='wail'?240:200;
    const tot=aoeHit(P.x,P.y,r,s.m);
    if(t==='wail')delayed.push({t:.35,f:()=>{if(P.dead>0)return;aoeHit(P.x,P.y,r,s.m);ring(P.x,P.y,r*1.1,s.col,'whirl');shake=Math.max(shake,.4)}});
    if(t==='soulburst')P.qi=Math.min(maxQi(),P.qi+maxQi()*.08);
    if(t==='harvest'&&tot){const h=healS(Math.round(Math.min(maxHp()*.25,tot*.35)));P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#5fd3a5',15)}
    ring(P.x,P.y,r,s.col,'whirl');spark(P.x,P.y,s.col,28,r*1.8,.5,2.8);shake=Math.max(shake,.35);fxs({k:'ri',x:P.x,y:P.y,r,c:s.col,q:'whirl',s:1})}
  else if(t==='chains'){
    const L=[];for(const m of mons)if(!m.dead&&!m.pend){const d=dist(m.x,m.y,P.x,P.y);if(d<400)L.push([d,m])}
    for(const q of foes()){const d=dist(q.x,q.y,P.x,P.y);if(d<400)L.push([d,q])}
    if(!L.length)return false;L.sort((x,y)=>x[0]-y[0]);const pts=[];
    for(const [d,q] of L.slice(0,4)){hitAny(q,s.m,d/400);for(let j=0;j<7;j++)spark(P.x+(q.x-P.x)*j/7,P.y+(q.y-P.y)*j/7,s.col,1,40,.35,2.4);ring(q.x,q.y,36,s.col);pts.push(Math.round(P.x),Math.round(P.y),Math.round(q.x),Math.round(q.y))}
    fxs({k:'ch',p:pts,c:s.col})}
  else if(t==='soulheal'){
    const h=healS(Math.round(maxHp()*(.25+tr*.02)));P.hp=Math.min(maxHp(),P.hp+h);P.qi=Math.min(maxQi(),P.qi+maxQi()*.1);partyShare('heal',h/maxHp()*.5);
    ring(P.x,P.y,70,s.col);spark(P.x,P.y,s.col,18,90,1,3,60);pop(P.x,P.y-30,'+'+h,'#5fd3a5',15);fxs({k:'ri',x:P.x,y:P.y,r:70,c:s.col})}
  else if(t==='spiritbomb'){
    const n=tg0||nearest(520),x=n?n.x:P.x+Math.cos(P.face)*240,y=n?n.y:P.y+Math.sin(P.face)*240,r=160+tr*12;
    if(n)P.face=Math.atan2(n.y-P.y,n.x-P.x);
    ring(x,y,r,s.col);ring(x,y,r*.5,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r,c:s.col});
    delayed.push({t:.9,f:()=>{ring(x,y,r,s.col,'whirl');spark(x,y,s.col,44,320,.7,3.4);shake=Math.max(shake,.9);aoeHit(x,y,r,s.m,dist(x,y,P.x,P.y)/520)}})}
  else if(t==='strike'||t==='flurry'||t==='cleave'||t==='leap'){
    /* MELEE: needs an enemy close by (leap: up to 360 away). Nothing is spent when there is none. */
    const rng=t==='leap'?360:t==='cleave'?200:170,ok=q=>q&&!q.dead&&(!q.isPl||pvpOk(q))&&dist(q.x,q.y,P.x,P.y)<=rng;
    const c=ok(tg0)?tg0:nearest(rng);
    if(!c)return false;
    const ma=Math.atan2(c.y-P.y,c.x-P.x),hit=(q,x)=>q.isPl?sdp(q,x):sd(q,x);
    P.face=ma;P.target=c;P.task=null;P.mv=null;
    if(t==='strike'){hit(c,s.m);ring(c.x,c.y,50,s.col);spark(c.x,c.y,s.col,18,200,.4,2.6);shake=Math.max(shake,.25);fxs({k:'ri',x:c.x,y:c.y,r:50,c:s.col})}
    else if(t==='flurry'){const n=3+Math.floor(tr/3),w=s.m*1.25/n;
      for(let j=0;j<n;j++)delayed.push({t:.11*j,f:()=>{if(!c.dead&&dist(c.x,c.y,P.x,P.y)<400){hit(c,w);spark(c.x,c.y,s.col,6,160,.3,2.2)}}});
      ring(c.x,c.y,40,s.col);fxs({k:'ri',x:c.x,y:c.y,r:40,c:s.col})}
    else if(t==='cleave'){
      const r=150+tr*10,inArc=q=>{if(dist(q.x,q.y,P.x,P.y)>r+q.r)return false;let da=Math.atan2(q.y-P.y,q.x-P.x)-ma;da=Math.atan2(Math.sin(da),Math.cos(da));return Math.abs(da)<=1.25};
      for(const q of mons)if(!q.dead&&inArc(q))sd(q,s.m);
      for(const q of foes())if(inArc(q))sdp(q,s.m);
      ring(P.x+Math.cos(ma)*r*.5,P.y+Math.sin(ma)*r*.5,r*.6,s.col,'whirl');
      for(let j=-3;j<=3;j++){const g=ma+j*.38;spark(P.x+Math.cos(g)*r*.7,P.y+Math.sin(g)*r*.7,s.col,5,140,.35,2.6)}
      shake=Math.max(shake,.3);fxs({k:'ri',x:P.x,y:P.y,r:r*.8,c:s.col,q:'whirl',s:1})}
    else{
      const gap=P.r+c.r+26,d0=dist(c.x,c.y,P.x,P.y),bx0=P.x,by0=P.y;
      if(d0>gap){const nx=c.x+(P.x-c.x)/d0*gap,ny=c.y+(P.y-c.y)/d0*gap;for(let j=0;j<10;j++)spark(P.x+(nx-P.x)*j/10,P.y+(ny-P.y)*j/10,s.col,2,60,.35,2.4);P.x=nx;P.y=ny}
      hit(c,s.m);ring(c.x,c.y,70,s.col,'whirl');spark(c.x,c.y,s.col,24,240,.5,2.8);shake=Math.max(shake,.45);P.inv=Math.max(P.inv,.25);
      fxs({k:'ri',x:c.x,y:c.y,r:70,c:s.col,q:'whirl',s:1});blinkStart(bx0,by0,s.col)}
  }
  else if(t==='nova'||t==='drain'){
    const r=t==='drain'?170:(tr<0?120:150+tr*14);let tot=0;
    ring(P.x,P.y,r,s.col,tr<0?'whirl':0);spark(P.x,P.y,s.col,26,260,.5,2.6);shake=Math.max(shake,.35);fxs({k:'ri',x:P.x,y:P.y,r,c:s.col,q:tr<0?'whirl':'',s:1});
    for(const m of mons){if(m.dead||dist(m.x,m.y,P.x,P.y)>r+m.r)continue;tot+=sd(m,s.m)}
    for(const q of foes()){if(dist(q.x,q.y,P.x,P.y)>r+q.r)continue;tot+=sdp(q,s.m)}
    if(t==='drain'&&tot){const h=healS(Math.round(Math.min(maxHp()*.25,tot*.35)));P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#5fd3a5',15)}
  }else if(t==='meteor'){
    const n=tg0||nearest(450),x=n?n.x:P.x+Math.cos(P.face)*220,y=n?n.y:P.y+Math.sin(P.face)*220,r=110+tr*10;
    ring(x,y,r,s.col);ring(x,y,r*.6,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r,c:s.col});
    delayed.push({t:.7,f:()=>{ring(x,y,r,s.col,'whirl');spark(x,y,s.col,40,300,.7,3.2);shake=1;for(const m of mons)if(!m.dead&&dist(m.x,m.y,x,y)<r+m.r)sd(m,s.m,dist(x,y,P.x,P.y)/450);for(const q of foes())if(dist(q.x,q.y,x,y)<r+q.r)sdp(q,s.m,dist(x,y,P.x,P.y)/450)}});
  }else if(t==='chain'){
    let c=(tg0&&dist(tg0.x,tg0.y,P.x,P.y)<600)?tg0:nearest(420);
    if(!c)return false;
    const hit=new Set(),pts=[];let px=P.x,py=P.y;
    for(let j=0;j<4+tr&&c;j++){
      hit.add(c);if(c.isPl)sdp(c,s.m*(1-j*.03),dist(c.x,c.y,P.x,P.y)/600);else sd(c,s.m*(1-j*.03),dist(c.x,c.y,P.x,P.y)/600);
      for(let q=0;q<7;q++)spark(px+(c.x-px)*q/7,py+(c.y-py)*q/7,s.col,1,40,.35,2.4);
      ring(c.x,c.y,40,s.col);pts.push(Math.round(px),Math.round(py),Math.round(c.x),Math.round(c.y));px=c.x;py=c.y;
      let bb=null,bd=210;for(const m of mons){if(m.dead||hit.has(m))continue;const d=dist(m.x,m.y,px,py);if(d<bd){bd=d;bb=m}}for(const m of foes()){if(hit.has(m))continue;const d=dist(m.x,m.y,px,py);if(d<bd){bd=d;bb=m}}c=bb;
    }
    fxs({k:'ch',p:pts,c:s.col});
  }else if(t==='might'){P.bf=.25+s.k*.008;P.bfT=8+tr;partyShare('atk',P.bf*.5);ring(P.x,P.y,90,s.col);pop(P.x,P.y-34,'MIGHT','#ffd36b',15);fxs({k:'ri',x:P.x,y:P.y,r:90,c:s.col})}
  else{
    const h=healS(Math.round(maxHp()*(t==='heal'?s.m:.25+tr*.025)));
    P.hp=Math.min(maxHp(),P.hp+h);partyShare('heal',h/maxHp()*.5);
    if(t==='mend'){P.sh=Math.round(maxHp()*(.1+tr*.03));P.shT=8;P.qi=Math.min(maxQi(),P.qi+maxQi()*.1)}
    ring(P.x,P.y,70,'#5fd3a5');fxs({k:'ri',x:P.x,y:P.y,r:70,c:'#5fd3a5'});pop(P.x,P.y-30,'+'+h,'#5fd3a5',15);spark(P.x,P.y,'#f4b3c8',14,70,1,3,60);spark(P.x,P.y,'#8ff0c4',10,60,1,2.4,50);
  }
  if(_tl){teleClearOwn();for(const q of _tl)if(tele.length<12)tele.push(Object.assign({col:s.col,t:0,max:SKILL_GCD,own:1},q))} /* v5_345 flash the area for the whole lock */
  {const RS=res?SKILL_GCD-SKILL_WIND:SKILL_GCD;for(let q=_fx0;q<fx.length;q++)if(fx[q].max<RS)fx[q].max=RS} /* v5_344 2D rings of this skill play over the whole lock */
  skPay(s,hpc);SCD[id]=s.cd;if(!res){P.skT=t;P.skTi=(P.skTi|0)+1;P.skLock=SKILL_GCD;P.atkBlk=SKILL_ATK_BLOCK}fxs({k:'an',s:t});P.swing=.2;sfxSkill(t);
  {const rc=skillReach(t,tr,mel,mr),tp=aimT();skfxCast({t,cls:P.cls,x:P.x,y:P.y,face:P.face,tx:tp?tp.x:null,ty:tp?tp.y:null,r:rc?rc[0]:150,col:s.col})} /* v5_327 spell sprites + slash meshes of the skill (web/skillfx3d.js) */
  /* v5_109 CASTING: casting a skill stops you for a moment and plays a cast pose (arms raised). Dash skills (CAST_NOROOT) keep moving you instead. Tune CAST_T / CAST_T_LONG. */
  if(!CAST_NOROOT[t]&&!res){const ct=CAST_LONG[t]?CAST_T_LONG:CAST_T;P.cast=ct;P.castMax=ct;P.mv=null} /* v5_153 casting roots you again (v5_152 removed the root while moving); v5_154 a move input does NOT cancel it, you move when the pose ends */
  return true;
}
/* ---------- v5_160 SIGNATURE SKILL CASTING ----------
   sigCast(s,id,tg0,a,A,auto) runs the handler of a signature skill (SIGF[type]). A handler returns false when it must not be cast (no enemy in reach): nothing is spent then.
   New short-lived player states (all cleared by sigReset on death / class switch): ls/lsT lifesteal, rf/rfT reflect (monster hits), abs/absT damage vessel, mark/markT death mark, link/linkT soul web. */
const SIG_ABS_CAP=.8;let sigBusy=false;
/* v5_164 timed HUD-only buffs: ground fields and heal-over-time skills that have no player timer of their own (key -> [icon,colour,name,text,expiry]) */
const HB={};let HBCLK=0; /* v5_177 game clock (advances by the same capped dt as every other timer) so signature-buff icons stay in step with the real effect */
function fmtT(t){const r=Math.max(.1,Math.ceil(t*10)/10);return r>=10?String(Math.ceil(t)):r.toFixed(1)} /* v5_177 remaining-time label: whole seconds from 10 s up, tenths below, so the last second never reads "1" */
const SIGHUD={sg_c100:[6,'\u273f','Lotus Domain','Lotus field: damages foes and heals you while you stand in it.'],sg_g300:[10,'\u2691','Iron Banner','Banner field: 20% less damage taken and HP regen inside it, foes are taunted.'],sg_s25:[12,'\u2742','Soul Lantern','Heals you (party for half) and restores Qi every 2 s.'],sg_n300:[5,'\u2740','Nightshade Bloom','Poison cloud pulsing on the target area.'],sg_s1000:[6,'\u2742','Netherworld Gate','Gate pulses damage foes and heal you, then it collapses.']};
function sigReset(){for(const k in HB)delete HB[k];P.lsT=0;P.rfT=0;P.absT=0;P.abs=0;P.markT=0;P.mark=null;P.linkT=0;P.link=null}
const sigFoes=(x,y,r)=>{const o=[];for(const q of mons)if(!q.dead&&!q.pend&&dist(q.x,q.y,x,y)<r+q.r)o.push(q);for(const q of foes())if(dist(q.x,q.y,x,y)<r+q.r)o.push(q);return o};
const sigTarget=(tg0,rng)=>{const ok=q=>q&&!q.dead&&!q.pend&&(!q.isPl||pvpOk(q))&&dist(q.x,q.y,P.x,P.y)<=rng;return ok(tg0)?tg0:nearest(rng)};
const sigFixed=(q,d,crit)=>q.isPl?hitPeer(q,Math.round(d),crit):hitMonster(q,Math.round(d),crit);
const sigFx=(x,y,r,col,whirl)=>{ring(x,y,r,col,whirl?'whirl':0);fxs({k:'ri',x:Math.round(x),y:Math.round(y),r:Math.min(400,Math.round(r)),c:col,q:whirl?'whirl':'',s:1})};
const sigLine=(x1,y1,x2,y2,col,n)=>{for(let j=0;j<=(n||10);j++)spark(x1+(x2-x1)*j/(n||10),y1+(y2-y1)*j/(n||10),col,1,50,.4,2.6)};
const sigInLine=(q,sx,sy,an,L,W)=>{const cx=Math.cos(an),cy=Math.sin(an),dx=q.x-sx,dy=q.y-sy,u=dx*cx+dy*cy,v=Math.abs(-dx*cy+dy*cx);return u>-q.r&&u<L+q.r&&v<W+q.r};
const sigHealSelf=(f,col)=>{const h=healS(Math.round(maxHp()*f));if(h>0){P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,col||'#5fd3a5',14)}return h};
const sigBuff=(bf,T)=>{P.bf=Math.max(P.bfT>0?P.bf:0,bf);P.bfT=Math.max(P.bfT,T)};
const sigDR=(dr,T)=>{P.dr=Math.max(P.drT>0?P.dr:0,dr);P.drT=Math.max(P.drT,T)};
const sigShield=(f,T)=>{P.sh=Math.max(P.sh,Math.round(maxHp()*f));P.shT=Math.max(P.shT||0,T)};
const sigLater=(t,f)=>delayed.push({t,f:()=>{if(P.dead>0)return;f()}});
/* called from hitMonster for every point of damage the player deals to a monster: lifesteal, death mark, soul web */
function sigOnHit(m,d){
  if(sigBusy)return;
  if(P.lsT>0)sigLeech(d);
  if(P.markT>0&&P.mark&&P.mark.m===m)P.mark.acc+=d;
  if(P.linkT>0&&P.link&&P.link.has(m)){sigBusy=true;try{const sp=Math.round(d*.4);for(const q of P.link)if(q!==m&&!q.dead&&!q.pend)hitMonster(q,sp,false)}finally{sigBusy=false}}
}
function sigLeech(d){const h=healS(Math.max(1,Math.round(Math.min(maxHp()*.05,d*(P.ls||.1)))));if(h>0&&P.hp<maxHp()){P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#ff7a9a',13)}}
/* auto-cast rules of the signature skills (called from clsAuto). Attack skills: only with the target inside their reach; buffs: only when useful and not already running. */
function sigAuto(ty,d,t,near){
  const hurt=P.hp<maxHp()*.6,boss=!!(t&&t.boss),R=SIGR[ty];
  switch(ty){
    case 'sg_c25':return hurt||P.qi<maxQi()*.35;case 'sg_c50':return near>=2&&!(P.rfT>0);case 'sg_c1000':return(boss||near>=3)&&!(P.bfT>0);
    case 'sg_n25':return P.hp<maxHp()*.5&&near>=1;case 'sg_n50':return d<=250&&!(P.lsT>0);
    case 'sg_g25':return near>=1&&!(P.shT>0);case 'sg_g50':return near>=1&&!(P.rfT>0);case 'sg_g200':return near>=2&&P.hp<maxHp()*.75&&!(P.absT>0);
    case 'sg_g300':return near>=2||boss;case 'sg_g750':return P.spirits.filter(q=>q.k===4).length<3&&d<=240;case 'sg_g1000':return(boss||near>=3)&&!(P.shT>0);
    case 'sg_a25':return d<520&&!(P.gsT>0);case 'sg_a1000':return(boss||near>=2)&&!(P.bfT>0)&&d<=700;
    case 'sg_s25':return hurt||P.qi<maxQi()*.3;case 'sg_s50':return P.spirits.length>0&&d<=480;case 'sg_s200':return !(P.linkT>0)&&d<=450&&mons.filter(q=>!q.dead&&dist(q.x,q.y,P.x,P.y)<450).length>=2;
    case 'sg_s300':return d<480&&!(P.bfT>0);case 'sg_s750':return P.spirits.filter(q=>q.k===1).length<3&&d<=480;
    case 'sg_n100':return !(P.markT>0)&&d<=460&&!!t&&!t.isPl;
    case 'sg_n500':return !!t&&d<=460&&t.maxhp>0&&t.hp<t.maxhp*.5; /* the execute: only on a wounded foe, so the cooldown reset is likely */
  }
  return d<=(R||420)}
function sigCast(s,id,tg0,a,A,auto){const f=SIGF[s.t];if(!f)return false;
  const r=f({s,id,tg0,a,A,auto,tr:s.tier});
  if(r!==false&&SIGHUD[s.t]){const h=SIGHUD[s.t];HB[s.t]=[h[1],s.col,h[2],h[3],HBCLK+h[0]]}
  if(r===false&&!auto&&!(P.rngMsg>0)){say(s.n+': no target in reach.','#8d9aa2');P.rngMsg=1.5}
  return r}
const SIGF={
/* ===== CULTIVATOR ===== */
sg_c25:({s})=>{P.qi=Math.min(maxQi(),P.qi+maxQi()*.35);const h=sigHealSelf(.3);partyShare('heal',h/maxHp()*.5);sigBuff(.12,8);sigFx(P.x,P.y,110,s.col,1);spark(P.x,P.y,s.col,30,160,.9,3,60);pop(P.x,P.y-46,'HEAVEN’S BREATH',s.col,13)},
sg_c50:({s})=>{P.rf=.5;P.rfT=8;sigDR(.2,8);sigFx(P.x,P.y,90,s.col);spark(P.x,P.y,'#ffffff',22,140,.7,2.8);pop(P.x,P.y-46,'MIRROR',s.col,14)},
sg_c100:({s})=>{const x=P.x,y=P.y,R=250;sigFx(x,y,R,s.col,1);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r:R,c:s.col});
  for(let j=1;j<=6;j++)sigLater(j,()=>{aoeHit(x,y,R,s.m);sigFx(x,y,R*(.5+.08*j),s.col,1);spark(x,y,s.col,18,R*1.4,.6,2.8);if(dist(P.x,P.y,x,y)<R){const h=sigHealSelf(.04);partyShare('heal',h/maxHp()*.5)}})},
sg_c200:({s,tg0})=>{const n=sigTarget(tg0,520),R=280,x=n?n.x:P.x+Math.cos(P.face)*260,y=n?n.y:P.y+Math.sin(P.face)*260;if(n)P.face=Math.atan2(n.y-P.y,n.x-P.x);
  ring(x,y,R,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r:R,c:s.col});
  for(let j=0;j<24;j++){const an=rnd()*6.283,d=Math.sqrt(rnd())*R,sx=x+Math.cos(an)*d,sy=y+Math.sin(an)*d;
    sigLater(.1*(j+1),()=>{aoeHit(sx,sy,110,s.m,dist(sx,sy,P.x,P.y)/520);ring(sx,sy,90,s.col);spark(sx,sy,s.col,8,120,.3,2.4);sigLine(sx,sy-160,sx,sy,s.col,6)})}},
sg_c300:({s,tg0})=>{const n=sigTarget(tg0,520),x=n?n.x:P.x+Math.cos(P.face)*240,y=n?n.y:P.y+Math.sin(P.face)*240,an=n?Math.atan2(n.y-P.y,n.x-P.x):P.face;P.face=an;
  const E=['#ff6a3d','#4fb3ff','#3ddc84','#dcdcdc','#c9a15a'];
  sigLater(0,()=>{aoeHit(x,y,140,s.m);sigFx(x,y,140,E[0],1);spark(x,y,E[0],26,260,.6,3);pop(x,y-30,'FIRE',E[0],13)});
  sigLater(.6,()=>{aoeHit(x,y,150,s.m*.7);sigHealSelf(.08);sigFx(x,y,150,E[1],1);spark(x,y,E[1],26,260,.6,3);pop(x,y-30,'WATER',E[1],13)});
  sigLater(1.2,()=>{sigShield(.1,8);sigFx(P.x,P.y,90,E[2],1);spark(P.x,P.y,E[2],26,140,.8,3);pop(P.x,P.y-46,'WOOD',E[2],13)});
  sigLater(1.8,()=>{const L=420,sx=P.x,sy=P.y;for(const q of sigFoes(sx,sy,L))if(sigInLine(q,sx,sy,an,L,60))hitAny(q,s.m*1.3);sigLine(sx,sy,sx+Math.cos(an)*L,sy+Math.sin(an)*L,E[3],16);fxs({k:'ch',p:[Math.round(sx),Math.round(sy),Math.round(sx+Math.cos(an)*L),Math.round(sy+Math.sin(an)*L)],c:E[3]});pop(sx,sy-40,'METAL',E[3],13)});
  sigLater(2.4,()=>{aoeHit(x,y,230,s.m*2);sigFx(x,y,230,E[4],1);spark(x,y,E[4],40,320,.7,3.4);shake=Math.max(shake,.7);pop(x,y-30,'EARTH',E[4],14)})},
sg_c500:({s})=>{P.spirits.push({k:3,t:12,iv:.55,cd:0,dmg:s.m,col:s.col,r:420});const same=P.spirits.filter(q=>q.k===3);if(same.length>1)P.spirits.splice(P.spirits.indexOf(same[0]),1);sigFx(P.x,P.y,80,s.col,1);spark(P.x,P.y,s.col,28,150,.8,3);pop(P.x,P.y-46,'DAO CLONE',s.col,14)},
sg_c750:({s,tg0})=>{const n=tg0&&!tg0.dead?tg0:null,an=n?Math.atan2(n.y-P.y,n.x-P.x):P.face,L=720,W=130,sx=P.x,sy=P.y,ex=sx+Math.cos(an)*L,ey=sy+Math.sin(an)*L;P.face=an;
  for(let j=0;j<=9;j++)ring(sx+(ex-sx)*j/9,sy+(ey-sy)*j/9,W*.55,s.col);fxs({k:'ch',p:[Math.round(sx),Math.round(sy),Math.round(ex),Math.round(ey)],c:s.col});
  sigLater(1.1,()=>{for(const q of sigFoes((sx+ex)/2,(sy+ey)/2,L*.6))if(sigInLine(q,sx,sy,an,L,W))hitAny(q,s.m);sigLine(sx,sy,ex,ey,'#ffffff',30);for(let j=0;j<=9;j++){const px=sx+(ex-sx)*j/9,py=sy+(ey-sy)*j/9;ring(px,py,W*.7,s.col,'whirl');spark(px,py,s.col,10,200,.5,3)}shake=Math.max(shake,1);fxs({k:'ch',p:[Math.round(sx),Math.round(sy),Math.round(ex),Math.round(ey)],c:'#ffffff'})})},
sg_c1000:({s})=>{const T=15;sigBuff(.4,T);P.ceT=Math.max(P.ceT,T);sigDR(.3,T);P.ls=.08;P.lsT=Math.max(P.lsT,T);partyShare('atk',.2);
  sigFx(P.x,P.y,160,s.col,1);sigFx(P.x,P.y,240,'#ffe9a8');spark(P.x,P.y,'#ffe9a8',60,300,1.2,3.4,120);pop(P.x,P.y-50,'IMMORTAL FORM',s.col,16);shake=Math.max(shake,.6);
  for(let j=1;j<=T;j++)sigLater(j,()=>{sigHealSelf(.03);spark(P.x,P.y,s.col,6,60,.8,2.6,50)})},
/* ===== NIGHT BLADE ===== */
sg_n25:({s})=>{const sx=P.x,sy=P.y;P.inv=Math.max(P.inv,1.5);P.vlT=Math.max(P.vlT,6);P.ceT=Math.max(P.ceT,6);sigBuff(.1,6);sigFx(sx,sy,70,s.col,1);spark(sx,sy,s.col,30,160,.9,3);pop(P.x,P.y-46,'AFTERIMAGE',s.col,13)},
sg_n50:({s})=>{P.ls=.2;P.lsT=8;sigBuff(.1,8);sigFx(P.x,P.y,80,'#ff5a7a');spark(P.x,P.y,'#ff5a7a',24,120,.8,3);pop(P.x,P.y-46,'VAMPIRIC',s.col,14)},
sg_n100:({s,tg0,A})=>{const c=(tg0&&!tg0.dead&&!tg0.pend&&!tg0.isPl&&dist(tg0.x,tg0.y,P.x,P.y)<=460)?tg0:nearest(460);if(!c||c.isPl)return false;
  P.mark={m:c,acc:0};P.markT=5;P.face=Math.atan2(c.y-P.y,c.x-P.x);P.target=c;sigFx(c.x,c.y,60,s.col);pop(c.x,c.y-c.r-30,'MARKED','#ff5a7a',14);
  for(let j=1;j<=4;j++)sigLater(j,()=>{if(!c.dead)sigFx(c.x,c.y,40+j*8,'#ff5a7a')});
  sigLater(5,()=>{const mk=P.mark;if(mk&&mk.m===c&&!c.dead&&!c.pend){const d=Math.min(mk.acc*.9,A*s.m*10)+A*s.m;sigBusy=true;try{hitMonster(c,Math.round(d),true)}finally{sigBusy=false}sigFx(c.x,c.y,110,s.col,1);spark(c.x,c.y,'#ff5a7a',40,320,.7,3.4);shake=Math.max(shake,.7);pop(c.x,c.y-c.r-44,'DETONATE','#ff5a7a',15)}P.mark=null;P.markT=0})},
sg_n200:({s})=>{const R=300;if(!sigFoes(P.x,P.y,R).length)return false;
  for(let j=0;j<30;j++)sigLater(.1*(j+1),()=>{const L=sigFoes(P.x,P.y,R);if(!L.length)return;const q=L[(rnd()*L.length)|0];hitAny(q,s.m,dist(q.x,q.y,P.x,P.y)/R);sigLine(P.x,P.y,q.x,q.y,s.col,6);spark(q.x,q.y,s.col,4,100,.25,2.2)});
  sigFx(P.x,P.y,60,s.col,1)},
sg_n300:({s,tg0})=>{const c=sigTarget(tg0,420);if(!c)return false;const x=c.x,y=c.y,R=230;P.face=Math.atan2(y-P.y,x-P.x);ring(x,y,R,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r:R,c:s.col});
  for(let j=0;j<10;j++)sigLater(.5*(j+1),()=>{aoeHit(x,y,R,s.m*(1+j*.15));ring(x,y,R*(.4+.06*j),s.col,'whirl');spark(x,y,s.col,12,R*1.2,.6,2.6)})},
sg_n500:({s,id,tg0})=>{const c=sigTarget(tg0,460);if(!c)return false;const ma=Math.atan2(c.y-P.y,c.x-P.x),gap=P.r+c.r+18;
  const bx0=P.x,by0=P.y;sigLine(P.x,P.y,c.x,c.y,s.col,12);P.x=c.x+Math.cos(ma)*gap;P.y=c.y+Math.sin(ma)*gap;P.face=ma+Math.PI;P.inv=Math.max(P.inv,.4);P.target=c;P.task=null;P.mv=null;blinkStart(bx0,by0,s.col);
  const f=c.maxhp>0?clamp(c.hp/c.maxhp,0,1):1;hitAny(c,s.m*(1+(1-f)*2.5));sigFx(c.x,c.y,70,s.col,1);spark(c.x,c.y,s.col,30,260,.6,3);shake=Math.max(shake,.5);
  if(c.dead||c.pend||c.hp<=0){for(let j=0;j<SCD.length;j++)if(j!==id)SCD[j]=0;pop(c.x,c.y-50,'VERDICT: COOLDOWNS RESET','#ffe27a',14);sigFx(c.x,c.y,120,'#ffe27a',1)}},
sg_n750:({s,tg0})=>{const c=sigTarget(tg0,420),x=c?c.x:P.x+Math.cos(P.face)*260,y=c?c.y:P.y+Math.sin(P.face)*260,base=c?Math.atan2(c.y-P.y,c.x-P.x):P.face,H=330,W=55;P.face=base;
  const ang=[base+Math.PI/4,base-Math.PI/4];
  for(const an of ang){sigLine(x-Math.cos(an)*H,y-Math.sin(an)*H,x+Math.cos(an)*H,y+Math.sin(an)*H,s.col,20);for(let j=-3;j<=3;j++)ring(x+Math.cos(an)*H*j/3,y+Math.sin(an)*H*j/3,30,s.col)}
  sigLater(.7,()=>{for(const an of ang){const sx=x-Math.cos(an)*H,sy=y-Math.sin(an)*H;for(const q of sigFoes(x,y,H+60))if(sigInLine(q,sx,sy,an,H*2,W))hitAny(q,s.m*.6);
      sigLine(sx,sy,x+Math.cos(an)*H,y+Math.sin(an)*H,'#ffffff',30);fxs({k:'ch',p:[Math.round(sx),Math.round(sy),Math.round(x+Math.cos(an)*H),Math.round(y+Math.sin(an)*H)],c:s.col})}
    aoeHit(x,y,75,s.m);sigFx(x,y,90,s.col,1);spark(x,y,s.col,40,300,.7,3.2);shake=Math.max(shake,.8)})},
sg_n1000:({s})=>{const R=520;if(!sigFoes(P.x,P.y,R).length)return false;P.inv=Math.max(P.inv,3);pop(P.x,P.y-50,'SHADOWLESS',s.col,15);
  for(let j=0;j<10;j++)sigLater(.25*j,()=>{const L=sigFoes(P.x,P.y,R);if(!L.length)return;const q=L[(rnd()*L.length)|0],ma=Math.atan2(q.y-P.y,q.x-P.x),gap=P.r+q.r+16;
    const bx0=P.x,by0=P.y;sigLine(P.x,P.y,q.x,q.y,s.col,8);P.x=q.x-Math.cos(ma)*gap;P.y=q.y-Math.sin(ma)*gap;P.face=ma;P.inv=Math.max(P.inv,.4);blinkStart(bx0,by0,s.col);hitAny(q,s.m);ring(q.x,q.y,50,s.col,'whirl');spark(q.x,q.y,s.col,14,220,.4,2.8);shake=Math.max(shake,.3)});
  sigLater(2.6,()=>{aoeHit(P.x,P.y,260,s.m*3.5);sigFx(P.x,P.y,260,s.col,1);spark(P.x,P.y,s.col,50,320,.8,3.4);shake=Math.max(shake,.9)})},
/* ===== IRON GUARDIAN ===== */
sg_g25:({s})=>{sigShield(.25,8);sigDR(.25,6);sigFx(P.x,P.y,90,s.col);spark(P.x,P.y,s.col,24,120,.8,3);pop(P.x,P.y-46,'STONESKIN',s.col,14)},
sg_g50:({s})=>{P.rf=.8;P.rfT=8;sigDR(.3,8);sigFx(P.x,P.y,90,s.col,1);spark(P.x,P.y,'#ffffff',22,140,.7,2.8);pop(P.x,P.y-46,'THORNS',s.col,14)},
sg_g100:({s,tg0,a})=>{const c=tg0&&!tg0.dead?tg0:null,an=c?Math.atan2(c.y-P.y,c.x-P.x):a,L=420,sx=P.x,sy=P.y,cx=Math.cos(an),cy=Math.sin(an),ex=sx+cx*L,ey=sy+cy*L;
  for(const q of sigFoes((sx+ex)/2,(sy+ey)/2,L*.6))if(sigInLine(q,sx,sy,an,L,110))hitAny(q,s.m);
  sigLine(sx,sy,ex,ey,s.col,18);P.face=an;P.x=ex;P.y=ey;blinkStart(sx,sy,s.col);P.inv=Math.max(P.inv,.5);sigShield(.1,5);shake=Math.max(shake,.5);sigFx(ex,ey,90,s.col,1);fxs({k:'ch',p:[Math.round(sx),Math.round(sy),Math.round(ex),Math.round(ey)],c:s.col})},
sg_g200:({s,A})=>{const T=6;P.abs=0;P.absT=T;sigFx(P.x,P.y,90,s.col);pop(P.x,P.y-46,'VESSEL',s.col,14);
  delayed.push({t:T,f:()=>{const dm=P.abs||0;P.abs=0;P.absT=0;if(P.dead>0)return;const R=300,d=Math.min(dm*1.5,maxHp()*3)+A*s.m;
    for(const q of sigFoes(P.x,P.y,R))sigFixed(q,d,false);sigFx(P.x,P.y,R,s.col,1);sigFx(P.x,P.y,R*.6,'#ffffff');spark(P.x,P.y,s.col,44,R*1.8,.7,3.2);shake=Math.max(shake,.8);pop(P.x,P.y-50,'RELEASE','#ffd27a',15)}})},
sg_g300:({s})=>{const x=P.x,y=P.y,R=280;sigFx(x,y,R,s.col,1);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r:R,c:s.col});if(MP)netSend({t:'taunt'});pop(x,y-50,'IRON BANNER',s.col,14);
  for(let j=1;j<=10;j++)sigLater(j,()=>{if(dist(P.x,P.y,x,y)<R){sigDR(.2,1.6);sigHealSelf(.02)}aoeHit(x,y,R,s.m);ring(x,y,R*.6,s.col);spark(x,y,s.col,10,R,.5,2.6);if(MP&&j%3===0)netSend({t:'taunt'})})},
sg_g500:({s})=>{P.inv=Math.max(P.inv,1.1);P.mv=null;const R=300;sigFx(P.x,P.y,R,s.col);sigFx(P.x,P.y,R*.5,s.col);pop(P.x,P.y-50,'MOUNTAIN',s.col,15);
  sigLater(1,()=>{aoeHit(P.x,P.y,R,s.m);sigShield(.2,8);sigFx(P.x,P.y,R,s.col,1);sigFx(P.x,P.y,R*.7,'#ffffff',1);spark(P.x,P.y,s.col,60,R*2,.9,3.6);shake=1})},
sg_g750:({s})=>{for(let j=0;j<4;j++)P.spirits.push({k:4,t:12,iv:.8,cd:j*.2,dmg:s.m,col:s.col,r:240});const same=P.spirits.filter(q=>q.k===4);while(same.length>4)P.spirits.splice(P.spirits.indexOf(same.shift()),1);
  sigShield(.15,10);sigFx(P.x,P.y,90,s.col,1);spark(P.x,P.y,s.col,30,150,.8,3);pop(P.x,P.y-46,'SENTINELS',s.col,14)},
sg_g1000:({s})=>{const T=15;sigShield(.5,T);sigDR(.45,T);P.rf=.5;P.rfT=Math.max(P.rfT,T);sigBuff(.3,T);partyShare('atk',.15);if(MP)netSend({t:'taunt'});
  sigFx(P.x,P.y,170,s.col,1);sigFx(P.x,P.y,260,'#ffe9a8');spark(P.x,P.y,'#ffe9a8',60,300,1.2,3.4,120);pop(P.x,P.y-50,'AVATAR',s.col,16);shake=Math.max(shake,.7);
  for(let j=1;j<=10;j++)sigLater(1.5*j,()=>{aoeHit(P.x,P.y,240,s.m);sigFx(P.x,P.y,240,s.col,1);spark(P.x,P.y,s.col,24,300,.6,3);shake=Math.max(shake,.4)})},
/* ===== STORM ARCHER ===== */
sg_a25:({s})=>{P.vlT=Math.max(P.vlT,6);P.gsT=Math.max(P.gsT||0,6);P.ceT=Math.max(P.ceT,6);sigFx(P.x,P.y,80,s.col,1);spark(P.x,P.y,s.col,26,140,.8,3);pop(P.x,P.y-46,'WINDRUNNER',s.col,14)},
sg_a50:({s,tg0})=>{const c=sigTarget(tg0,720);if(!c)return false;const d0=dist(c.x,c.y,P.x,P.y),x=c.x,y=c.y;P.face=Math.atan2(y-P.y,x-P.x);P.target=c;
  hitAny(c,s.m*(P.gsT>0?1.4:1),d0/720);sigLine(P.x,P.y,x,y,'#ff9a3d',24);fxs({k:'ch',p:[Math.round(P.x),Math.round(P.y),Math.round(x),Math.round(y)],c:s.col});sigFx(x,y,130,'#ff7a2d',1);spark(x,y,'#ff7a2d',34,260,.7,3.2);
  for(let j=1;j<=4;j++)sigLater(j,()=>{aoeHit(x,y,130,s.m*.3);ring(x,y,110,'#ff7a2d');spark(x,y,'#ffb347',12,90,.7,2.8,40)})},
sg_a100:({s,a,A})=>{P.face=a;for(let w=0;w<3;w++)sigLater(.25*w,()=>{const an=[];for(let j=0;j<9;j++){const g=a+(j-4)*.1;an.push(+g.toFixed(2));projs.push({x:P.x,y:P.y,vx:Math.cos(g)*760,vy:Math.sin(g)*760,life:.75,l0:.75,dmg:A*s.m*(P.gsT>0?1.4:1),hit:new Set(),ang:g,col:s.col})}fxs({k:'pr',x:Math.round(P.x),y:Math.round(P.y),a:an,c:s.col});spark(P.x,P.y,s.col,10,120,.3,2.4)})},
sg_a200:({s,tg0})=>{const c=sigTarget(tg0,520),cx=c?c.x:P.x+Math.cos(P.face)*260,cy=c?c.y:P.y+Math.sin(P.face)*260;if(c)P.face=Math.atan2(c.y-P.y,c.x-P.x);
  const pos=[0,1,2].map(i=>[cx+Math.cos(i*2.094+.5)*130,cy+Math.sin(i*2.094+.5)*130]);
  for(const p of pos){ring(p[0],p[1],40,s.col);spark(p[0],p[1],s.col,8,60,.6,2.6)}fxs({k:'mt',x:Math.round(cx),y:Math.round(cy),r:150,c:s.col});
  sigLater(1,()=>{for(const p of pos){aoeHit(p[0],p[1],130,s.m,dist(p[0],p[1],P.x,P.y)/520);ring(p[0],p[1],130,s.col,'whirl');spark(p[0],p[1],s.col,24,220,.5,3)}shake=Math.max(shake,.5)});
  sigLater(1.6,()=>{aoeHit(cx,cy,200,s.m*1.5,dist(cx,cy,P.x,P.y)/520);sigFx(cx,cy,200,s.col,1);spark(cx,cy,s.col,44,320,.7,3.4);shake=Math.max(shake,.8)})},
sg_a300:({s,tg0})=>{const c=sigTarget(tg0,520);if(!c)return false;const pts=[];let px=P.x,py=P.y,cc=c;
  for(let j=0;j<8&&cc;j++){hitAny(cc,s.m*(1+j*.12),dist(cc.x,cc.y,P.x,P.y)/520);sigLine(px,py,cc.x,cc.y,s.col,7);ring(cc.x,cc.y,36,s.col);pts.push(Math.round(px),Math.round(py),Math.round(cc.x),Math.round(cc.y));px=cc.x;py=cc.y;
    let bb=null,bd=330;for(const q of sigFoes(px,py,330)){if(q===cc)continue;const d=dist(q.x,q.y,px,py);if(d<bd){bd=d;bb=q}}cc=bb}
  P.face=Math.atan2(c.y-P.y,c.x-P.x);P.target=c;fxs({k:'ch',p:pts.slice(0,40),c:s.col})},
sg_a500:({s,tg0,A})=>{const c=sigTarget(tg0,900);if(!c)return false;P.face=Math.atan2(c.y-P.y,c.x-P.x);P.target=c;P.mv=null;
  sigLine(P.x,P.y,c.x,c.y,'#ff4d4d',30);ring(c.x,c.y,50,'#ff4d4d');ring(c.x,c.y,26,'#ff4d4d');pop(c.x,c.y-c.r-30,'LOCKED','#ff4d4d',14);
  sigLater(.8,()=>{if(c.dead||c.pend)return;const fr=dist(c.x,c.y,P.x,P.y)/900,d=A*s.m*critMul()*(.9+rnd()*.2);
    if(c.isPl)hitPeer(c,Math.round(d*(1-RANGE_FALL*fr)),true);else hitMonster(c,rangedDmg(c,Math.round(d),fr),true);
    sigLine(P.x,P.y,c.x,c.y,'#ffffff',36);fxs({k:'ch',p:[Math.round(P.x),Math.round(P.y),Math.round(c.x),Math.round(c.y)],c:s.col});sigFx(c.x,c.y,80,s.col,1);spark(c.x,c.y,'#ffffff',30,280,.6,3.2);shake=Math.max(shake,.7)})},
sg_a750:({s,tg0})=>{const c=sigTarget(tg0,520),x=c?c.x:P.x+Math.cos(P.face)*260,y=c?c.y:P.y+Math.sin(P.face)*260,R=330;if(c)P.face=Math.atan2(c.y-P.y,c.x-P.x);ring(x,y,R,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r:R,c:s.col});
  for(let j=0;j<16;j++){const an=rnd()*6.283,d=Math.sqrt(rnd())*R,sx=x+Math.cos(an)*d,sy=y+Math.sin(an)*d;
    sigLater(.2*(j+1),()=>{sigLine(sx-80,sy-300,sx,sy,'#fff6d6',10);aoeHit(sx,sy,100,s.m,dist(sx,sy,P.x,P.y)/520);ring(sx,sy,90,s.col,'whirl');spark(sx,sy,s.col,16,180,.5,3);shake=Math.max(shake,.25)})}},
sg_a1000:({s,A})=>{const T=12;sigBuff(.35,T);P.ceT=Math.max(P.ceT,T);P.gsT=Math.max(P.gsT||0,T);P.vlT=Math.max(P.vlT,T);partyShare('atk',.15);
  sigFx(P.x,P.y,150,s.col,1);sigFx(P.x,P.y,230,'#fff08a');spark(P.x,P.y,'#fff08a',60,300,1.2,3.4,120);pop(P.x,P.y-50,'TEMPEST',s.col,16);shake=Math.max(shake,.6);
  for(let j=1;j<=30;j++)sigLater(.4*j,()=>{const q=nearest(700);if(!q)return;const g=Math.atan2(q.y-P.y,q.x-P.x);P.face=g;projs.push({x:P.x,y:P.y,vx:Math.cos(g)*900,vy:Math.sin(g)*900,life:.85,l0:.85,dmg:atkVal()*s.m*1.4,hit:new Set(),ang:g,col:s.col});fxs({k:'pr',x:Math.round(P.x),y:Math.round(P.y),a:[+g.toFixed(2)],c:s.col});spark(P.x,P.y,s.col,5,80,.25,2.4)})},
/* ===== SPIRIT SUMMONER ===== */
sg_s25:({s})=>{sigFx(P.x,P.y,80,s.col,1);spark(P.x,P.y,s.col,24,100,1,3,60);pop(P.x,P.y-46,'SOUL LANTERN',s.col,13);
  for(let j=0;j<6;j++)sigLater(2*j,()=>{const h=sigHealSelf(.08);partyShare('heal',h/maxHp()*.5);P.qi=Math.min(maxQi(),P.qi+maxQi()*.04);sigFx(P.x,P.y,60,s.col);spark(P.x,P.y,s.col,12,70,.9,2.8,50)})},
sg_s50:({s})=>{let w=P.spirits.filter(q=>q.k===1).length;while(w<3){P.spirits.push({k:1,t:9,iv:.7,cd:0,dmg:s.m,col:s.col,r:320});w++}
  for(const sp of P.spirits)if(!sp.fz){sp.fz=1;sp.iv=Math.max(.25,sp.iv*.5);sp.dmg*=1.5;sp.t+=3}else sp.t=Math.max(sp.t,6);
  sigFx(P.x,P.y,100,s.col,1);spark(P.x,P.y,s.col,34,200,.9,3);pop(P.x,P.y-46,'PACK FRENZY',s.col,14)},
sg_s100:({s,A})=>{for(let w=0;w<2;w++)sigLater(.5*w,()=>{const an=[];for(let j=0;j<12;j++){const g=j/12*6.283+w*.26;an.push(+g.toFixed(2));projs.push({x:P.x,y:P.y,vx:Math.cos(g)*440,vy:Math.sin(g)*440,life:1,l0:1,dmg:A*s.m,hit:new Set(),ang:g,col:s.col})}fxs({k:'pr',x:Math.round(P.x),y:Math.round(P.y),a:an.slice(0,9),c:s.col});sigFx(P.x,P.y,70,s.col,1)})},
sg_s200:({s})=>{const L=mons.filter(q=>!q.dead&&!q.pend&&dist(q.x,q.y,P.x,P.y)<450).sort((x,y)=>dist(x.x,x.y,P.x,P.y)-dist(y.x,y.y,P.x,P.y)).slice(0,6);if(L.length<2)return false;
  P.link=new Set(L);P.linkT=8;const pts=[];for(let i=0;i<L.length;i++){ring(L[i].x,L[i].y,40,s.col);const n=L[(i+1)%L.length];pts.push(Math.round(L[i].x),Math.round(L[i].y),Math.round(n.x),Math.round(n.y));sigLine(L[i].x,L[i].y,n.x,n.y,s.col,8)}
  fxs({k:'ch',p:pts.slice(0,40),c:s.col});pop(P.x,P.y-46,'SOUL WEB',s.col,14)},
sg_s300:({s})=>{sigBuff(.25,10);partyShare('atk',.125);const h=sigHealSelf(.3);partyShare('heal',h/maxHp()*.5);P.qi=Math.min(maxQi(),P.qi+maxQi()*.15);sigFx(P.x,P.y,120,s.col,1);sigFx(P.x,P.y,180,s.col);spark(P.x,P.y,s.col,40,200,1,3,80);pop(P.x,P.y-46,'CHORUS',s.col,14)},
sg_s500:({s,tg0,a})=>{const n=tg0&&!tg0.dead?tg0:null,an=n?Math.atan2(n.y-P.y,n.x-P.x):a,L=760,W=130,sx=P.x,sy=P.y,ex=sx+Math.cos(an)*L,ey=sy+Math.sin(an)*L;P.face=an;
  const pass=(fx,fy,tx,ty)=>{for(const q of sigFoes((sx+ex)/2,(sy+ey)/2,L*.6))if(sigInLine(q,sx,sy,an,L,W))hitAny(q,s.m);sigLine(fx,fy,tx,ty,s.col,30);for(let j=0;j<=8;j++){const px=fx+(tx-fx)*j/8,py=fy+(ty-fy)*j/8;ring(px,py,W*.6,s.col,'whirl');spark(px,py,s.col,8,160,.5,3)}shake=Math.max(shake,.5);fxs({k:'ch',p:[Math.round(fx),Math.round(fy),Math.round(tx),Math.round(ty)],c:s.col})};
  sigLater(.3,()=>pass(sx,sy,ex,ey));sigLater(1,()=>pass(ex,ey,P.x,P.y));pop(P.x,P.y-46,'DRAGON',s.col,14)},
sg_s750:({s})=>{for(let j=0;j<3;j++)P.spirits.push({k:1,t:12,iv:.7,cd:j*.15,dmg:s.m,col:s.col,r:320});const w=P.spirits.filter(q=>q.k===1);while(w.length>6)P.spirits.splice(P.spirits.indexOf(w.shift()),1);
  P.spirits.push({k:2,t:12,iv:1,cd:0,dmg:s.m,col:s.col,r:260});const g=P.spirits.filter(q=>q.k===2);while(g.length>1)P.spirits.splice(P.spirits.indexOf(g.shift()),1);
  sigShield(.2,12);sigFx(P.x,P.y,110,s.col,1);spark(P.x,P.y,s.col,40,200,.9,3);pop(P.x,P.y-46,'LEGION',s.col,15)},
sg_s1000:({s,tg0})=>{const c=sigTarget(tg0,520),x=c?c.x:P.x+Math.cos(P.face)*260,y=c?c.y:P.y+Math.sin(P.face)*260,R=340;if(c)P.face=Math.atan2(c.y-P.y,c.x-P.x);ring(x,y,R,s.col);ring(x,y,R*.5,s.col);fxs({k:'mt',x:Math.round(x),y:Math.round(y),r:R,c:s.col});pop(x,y-50,'NETHERWORLD GATE',s.col,15);
  for(let j=1;j<=12;j++)sigLater(.5*j,()=>{const t=aoeHit(x,y,R,s.m);if(t>0)sigHealSelf(.01);ring(x,y,R*(.5+.04*j),s.col,'whirl');spark(x,y,s.col,14,R*1.2,.6,2.8)});
  sigLater(6.2,()=>{aoeHit(x,y,R*1.15,s.m*6);sigFx(x,y,R*1.15,s.col,1);sigFx(x,y,R*.6,'#ffffff');spark(x,y,s.col,70,R*2,1,3.6);shake=1})}
};
for(const c of SIGD)for(const y of c)SKFAM[y[0]]=y[7];
Object.assign(CAST_LONG,{sg_c750:1,sg_c1000:1,sg_g500:1,sg_g1000:1,sg_a500:1,sg_a1000:1,sg_s1000:1,sg_s750:1,sg_c300:1});
Object.assign(CAST_NOROOT,{sg_g100:1,sg_n500:1,sg_n1000:1});
/* older saves / characters already past a milestone: put the signature skills of the CURRENT class into EMPTY slots, once (nothing is replaced) */
function giveSig(){for(const lv of SIG_LV){const id=SIGK[P.cls][lv];if(id===undefined||P.lvl<SKILLS[id].lv||EQ.includes(id))continue;const e=EQ.findIndex((v,j)=>isSigSlot(j)&&v<0);if(e<0)break;EQ[e]=id}} /* v5_277 only R / T */
function unlock(k){unlockId(2+k)}
function unlockId(id){const s=SKILLS[id];if(!s||(s.c||0)!==P.cls)return;const e=s.sig?EQ.findIndex((v,j)=>isSigSlot(j)&&v<0):EQ.indexOf(-1);if(e>=0){EQ[e]=id;buildBar()}
  say('New skill: '+s.n+(e>=0?' (slot '+SLOTKEYS[e].toUpperCase()+')':s.sig?'. Unique skills go in R or T: press K to equip':'. Press K to equip')+'.',s.col)}
/* older saves have no melee skills equipped: put the best available one of each melee type into EMPTY slots (nothing is replaced), once */
function giveMelee(){
  for(const ty of ['strike','cleave','leap','flurry']){
    let b=-1;for(const id of MELEE)if(SKILLS[id].t===ty&&P.lvl>=SKILLS[id].lv)b=id;
    if(b<0||EQ.includes(b))continue;const e=EQ.indexOf(-1);if(e<0)break;EQ[e]=b;AUTOSK[e]=true;
  }
}
/* best layout for class c: pass 1 = the best unlocked skill of each type (CLS_ORDER), pass 2 = the 2nd best of each type, pass 3 = the 3rd ... until all NSLOT slots are full
   (or the class has no more unlocked skills). Higher ids of a type are always the stronger / later ones. */
function arrangeFor(c){
  const cand=CLS_ORDER[c].map(ts=>{const a=[];for(let i=SKILLS.length-1;i>=0;i--)if((SKILLS[i].c||0)===c&&P.lvl>=SKILLS[i].lv&&ts.includes(SKILLS[i].t))a.push(i);return a}),o=[];
  for(let pass=0;o.length<NSLOT;pass++){
    let any=false;
    for(const a of cand){if(pass<a.length){any=true;if(!o.includes(a[pass])){o.push(a[pass]);if(o.length>=NSLOT)break}}}
    if(!any)break;
  }
  const r=[];for(let i=0;i<NSLOT;i++)r.push(o[i]===undefined?-1:o[i]);
  /* v5_160 the two highest signature skills go to R and T (manual priority slots; the long cooldown ones suit a hand-fired button) */
  const sg=SKILLS.map((q,i)=>i).filter(i=>SKILLS[i].sig&&SKILLS[i].c===c&&P.lvl>=SKILLS[i].lv).sort((x,y)=>SKILLS[y].lv-SKILLS[x].lv).slice(0,2);
  sg.forEach((id,j)=>{const slot=NSLOT-1-j;const old=r[slot];r[slot]=id;if(old>=0&&r.indexOf(old)<0){const e=r.indexOf(-1);if(e>=0)r[e]=old}});
  return r;
}
function autoArrange(){const r=arrangeFor(P.cls);for(let i=0;i<NSLOT;i++)EQ[i]=r[i]}
/* v5_59: the skill book button arranges EVERY class: the one in use now, and the saved layouts of all the others (their auto-cast switches stay on) */
function autoArrangeAll(){
  autoArrange();
  for(let c=0;c<CLASSES.length;c++)if(c!==P.cls)CLS_STORE[c]={e:arrangeFor(c),a:new Array(NSLOT).fill(true)};
}
const hitAny=(q,x,f)=>q.isPl?sdp(q,x,f):sd(q,x,f);
/* damage everything (monsters, and flagged players in PvP) inside a circle; returns the total dealt */
function aoeHit(x,y,r,m,fr){let tot=0;for(const q of mons)if(!q.dead&&dist(q.x,q.y,x,y)<r+q.r)tot+=sd(q,m,fr)||0;for(const q of foes())if(dist(q.x,q.y,x,y)<r+q.r)tot+=sdp(q,m,fr)||0;return tot}
/* auto-hunt rules of the class skills (undefined = not a class skill type) */
/* v5_123 AUTO-CAST = "cast it as soon as it is ready". The only things that hold an auto skill back now: its own range (so Qi is not wasted on far targets),
   a buff that is still running, healing skills at (almost) full HP, and Gale (it throws you back, so it stays an emergency-only escape). No more minimum
   distances, enemy counts or boss-only rules. useSkill(i,true) still checks cooldown, Qi and that a real enemy is inside the skill's reach. */
function clsAuto(ty,d,t,near){
  if(ty.startsWith('sg_'))return sigAuto(ty,d,t,near);
  if(P.cls===2&&IG_AUTO_T[ty]&&t&&d>P.r+t.r+IG_PAD)return false;
  switch(ty){
    case 'heal':case 'mend':case 'soulheal':return P.hp<maxHp()*.9;
    case 'might':return !(P.bfT>0);case 'smoke':return !(P.vlT>0);
    case 'bulwark':case 'guardian':return !(P.shT>0);case 'ironskin':return !(P.drT>0);
    case 'eagle':return !(P.ceT>0)&&d<480;
    case 'wolves':return P.spirits.filter(q=>q.k===1).length<3&&d<480;
    case 'gale':return near>=3&&P.hp<maxHp()*.3&&!(P.gsT>0)&&!(P.galeLock>0); /* emergency escape only (30% HP, 3+ enemies close): it throws you 240 back */
    case 'nova':case 'bladestorm':case 'soulburst':case 'wail':case 'drain':case 'harvest':case 'chains':return d<=300;
    case 'bash':case 'hammer':case 'quake':case 'roar':case 'counter':return true; /* useSkill checks the melee reach itself */
    case 'shockwave':return d<420;
    case 'charge':return !!t&&d>P.r+t.r+IG_PAD+40&&d<=400; /* gap-closer only: never wasted on a target that is already in melee reach */
  }
  return d<(P.cls>=3?480:420)}
/* v5_189 the auto-cast condition of one skill type (was inline in the main loop; also used to show the next auto skill as Reserved) */
function autoWants(ty,d,t,near){const cu=clsAuto(ty,d,t,near);return cu!==undefined?cu:ty==='heal'||ty==='mend'?P.hp<maxHp()*.5:ty==='nova'?near>=2||(d<=90&&t.boss):ty==='drain'?near>=2||(near&&P.hp<maxHp()*.8):ty==='might'?(t.boss||near>=3)&&P.bfT<=0:ty==='shadowstep'?d>120&&d<420:ty==='bladestorm'?near>=2||d<=130:ty==='smoke'?(t.boss||near>=3)&&P.vlT<=0:ty==='execute'?d<=200:ty==='siphon'?d<=170&&P.hp<maxHp()*.9:ty==='rush'?d>150&&d<380:ty==='strike'||ty==='flurry'?d<=170:ty==='cleave'?d<=200:ty==='leap'?d>170&&d<360:ty==='meteor'||ty==='chain'?d<420:d<420}
function switchClass(c){
  if(c===P.cls||c<0||c>=CLASSES.length)return;
  P.rsv=-1;P.rsvA=-1;CLS_STORE[P.cls]={e:EQ.slice(),a:AUTOSK.slice()};LOOKS[P.cls]=SKIN;P.cls=c;applyLook(LOOKS[c]);WD.tab=0;if(!$('wardrobe').hidden)wdRender();
  const st=CLS_STORE[c];CLS_STORE[c]=null;
  if(st){for(let i=0;i<NSLOT;i++){const q=SKILLS[st.e[i]];EQ[i]=q&&P.lvl>=q.lv&&(q.c||0)===c?st.e[i]:-1;AUTOSK[i]=st.a[i]!==false}}
  else{autoArrange();AUTOSK.fill(true)}
  fixSig();
  P.hp=Math.min(P.hp,maxHp());P.qi=Math.min(P.qi,maxQi());P.vlT=0;P.drT=0;P.ceT=0;P.spirits=[];sigReset();
  buildBar();renderBook();save();cloudFlush();netInfo(true);
  say('You are now a '+CLASSES[c].n+'.','#c7a8ff');
}
/* v5_283 AUTO-HUNT REALM LIMIT. The "realms" here are the 9 zones of a world (ZONES, rings of distance from the hub; the hub itself counts as zone 0).
   The zone you are in when you switch Auto-hunt on is the ANCHOR; while it is on you may only be in the anchor zone, one zone above it or one zone below it (AUTO_REALM_SPAN = 1).
   Auto-hunt never ends because of this: if you end up outside (you walked, dashed, chased, got pushed), you are put back at the nearest edge of the allowed range (autoRealmClamp, called from updatePlayer),
   and auto-hunt / F / skills do not pick monsters outside the range (nearest below). Switching Auto-hunt off and on again sets a new anchor; arriving in another world also sets a new one.
   v5_311: moving by hand (keys / joystick / tap to move) while auto-hunt is on is free; the zone where you stop becomes the new anchor (no prompt). */
const AUTO_REALM_SPAN=1;let autoAnc=null; /* {w:world, z:zone index} while auto-hunt is on */
function zoneIdxAt(x,y){const d=dist(x,y,C,C);for(let k=0;k<ZONES.length-1;k++)if(d<ZONES[k].d)return k;return ZONES.length-1}
function autoAnchorNow(){autoAnc={w:curWorld,z:zoneIdxAt(P.x,P.y),x:P.x,y:P.y}} /* v5_335 x,y = the spot where the anchor was set: after a death the player RUNS back to it (P.arRun, see respawn) */
function autoRealmLimits(){ /* [lowest, highest] allowed zone index, or null = no limit (auto-hunt off, or the Arena which has no zones) */
  if(!auto||curWorld===ARENA||!ZONES.length)return null;
  if(!autoAnc||autoAnc.w!==curWorld)autoAnchorNow();
  return [Math.max(0,autoAnc.z-AUTO_REALM_SPAN),Math.min(ZONES.length-1,autoAnc.z+AUTO_REALM_SPAN)];
}
function autoRealmClamp(){
  if(P.arMoving||P.arRun)return; /* v5_335 P.arRun = running back to the anchor after a death: no teleport. */ /* v5_311 walking by hand: free until you stop, then autoAnchorNow() sets the new starting realm (05_render2d.js) */
  const L=autoRealmLimits();if(!L)return;
  const z=zoneIdxAt(P.x,P.y);if(z>=L[0]&&z<=L[1])return;
  const d=dist(P.x,P.y,C,C),a=d>1?Math.atan2(P.y-C,P.x-C):0;
  const nd=z<L[0]?(L[0]?ZONES[L[0]-1].d:0)+6:(L[1]<ZONES.length-1?ZONES[L[1]].d:RIM-20)-6; /* just inside the nearest allowed edge */
  P.x=C+Math.cos(a)*nd;P.y=C+Math.sin(a)*nd;P.mv=null;
  if(P.target&&!P.target.isPl){const tz=zoneIdxAt(P.target.x,P.target.y);if(tz<L[0]||tz>L[1])P.target=null}
  if(time-(P.arMsgAt===undefined?-99:P.arMsgAt)>4){P.arMsgAt=time;say('Auto-hunt: you can only go 1 zone up or down from where you started it ('+ZONES[autoAnc.z].n+'). You were sent back.','#8d9aa2',4000)}
}
function nearest(maxd){
  let best=null,bd=maxd;
  if(pvpOnly()){for(const q of foes()){const d=dist(q.x,q.y,P.x,P.y);if(d<bd){bd=d;best=q}}return best}
  const L=autoRealmLimits();
  for(const m of mons){
    if(m.dead||m.pend)continue;
    if(m===P.skipM&&P.skipT>0)continue; /* v5_315 the stuck-target watchdog skips a monster that took no damage for 5 s */
    if(L){const z=zoneIdxAt(m.x,m.y);if(z<L[0]||z>L[1])continue} /* v5_283 auto-hunt: only monsters inside the allowed zones */
    const d=dist(m.x,m.y,P.x,P.y);
    if(d<bd){bd=d;best=m}
  }
  return best;
}
/* FIGHT BACK: when a monster hits you and you have no live target, you turn on it and attack with the normal attack (auto-hunt then uses your skills as usual).
   It never overrides a target you chose, a click-to-move destination, or joystick/keyboard movement (those win), and it is off in the hub and in PvP-only mode. Toggle: Bag > Fight back. */
function retaliate(m){
  if(!P.fightBack||!m||m.dead||m.isPl||P.dead>0||P.tp>0||inTown()||pvpOnly())return;
  if((P.target&&!P.target.dead)||P.mv)return;
  P.target=m;P.task=null;P.mine=0;
}
function hurtPlayer(dmg,byPlayer,atkLv,mon,pvpCrit){
  if(P.inv>0||P.god)return;
  trHit(); /* v5_368 being attacked ends an open trade */
  if(byPlayer){P.pvHitT=performance.now()/1000;P.pvHitLv=atkLv||0} /* v5_74: remembered for healP */
  const D=byPlayer?pvpDom(atkLv):0; /* v5_70 gap dominance: a far higher level player ignores your dodge / reductions / shield */
  if(atkLv!==undefined&&rnd()<evaChance(atkLv)*(1-D)){spark(P.x,P.y,'#bfe6ff',6,120,.3,2.4);pop(P.x,P.y-24,'DODGE','#bfe6ff',14);SFX('dodge');combatPing();return}
  let tCrit=false;
  if(byPlayer){ /* player crit (the server tells us it was one): Crit EVA can turn it into a normal hit, otherwise Crit DMG reduction trims the bonus */
    if(pvpCrit){tCrit=true;if(rnd()<cevVal()/100*(1-D)){dmg=Math.max(1,Math.round(dmg/CRIT_MUL));tCrit=false}else dmg=Math.max(1,Math.round(dmg*(1-(1-1/CRIT_MUL)*cdrVal()/100*(1-D))))}
  }else if(atkLv!==undefined&&rnd()<monCritChance(atkLv,mon&&mon.boss)){tCrit=true;dmg=Math.max(1,Math.round(dmg*(1+(MON_CRIT_MUL-1)*(1-cdrVal()/100))))}
  {const MD=byPlayer?0:monDom(atkLv);dmg=Math.max(1,Math.round(dmg*(1-(byPlayer?pdrVal()*(1-D):bdrVal()*(1-MD))/100)*(byPlayer?1:1-(mon&&mon.boss?bsdVal():mdrVal())*(1-MD)/100)))} /* PvP DMG reduction vs players, Bash DMG reduction vs monsters */
  if(P.drT>0)dmg=Math.max(1,Math.round(dmg*(1-P.dr*(1-D))));
  if(P.rfT>0&&mon&&!mon.dead&&!byPlayer){const rd=Math.round(dmg*P.rf);if(rd>0){sigBusy=true;try{hitMonster(mon,rd,false)}finally{sigBusy=false}}} /* v5_160 reflect */
  if(P.sh>0&&D<1){const b=Math.min(P.sh*(1-D),dmg);P.sh-=b;dmg-=b;if(dmg<=0){spark(P.x,P.y,'#a9b8ff',6,120,.3,2.4);SFX('block');combatPing();return}}
  if(P.absT>0&&D<1){const room=Math.max(0,maxHp()*SIG_ABS_CAP-P.abs),b=Math.min(room*(1-D),dmg);if(b>0){P.abs+=b;dmg-=b;spark(P.x,P.y,'#c8d4dc',6,120,.3,2.4);if(dmg<=0){pop(P.x,P.y-24,'ABSORBED','#c8d4dc',13);SFX('block');combatPing();return}}} /* v5_160 Unyielding Vessel */
  P.hp-=dmg;P.slowT=SLOW_HIT_T;P.sprT=0;P.runT=0; /* v5_279 a hit ends the sprint, hides the Sprint button until you run 3 s again, and slows you 10% */ P.hurt=.25;P.task=null;P.mine=0;combatPing();SFX(P.hp<=0?'die':'hurt'); /* home scroll keeps channelling when hit */
  spark(P.x,P.y,'#ff6a5a',8,150,.35,2.4);shake=Math.max(shake,.3);
  pop(P.x,P.y-24,'-'+dmg+(tCrit?'!':''),tCrit?'#ffb02e':'#ff7a6a',tCrit?17:14);
  if(P.hp<=0){
    sigReset();P.hp=0;P.dead=2.5;P.target=null;P.mv=null;P.task=null;P.tp=0;stopMine();
    if(byPlayer&&auto){auto=false;$('bAuto').classList.remove('on');say('Auto-hunt turned off: you were defeated by a player.','#d9503f')}
    const lost=curWorld===ARENA?0:Math.floor(P.coins*.1);P.coins-=lost;
    say('You fell. '+(lost?lost+' coins were lost. ':'')+'Returning to the Sanctum…','#d9503f');
  }
}

/* ---------- PvP ----------
   Right-click another player to flag yourself for PvP (the server owns the flag: 30s, refreshed by every PvP hit given or taken).
   While flagged you can attack players with the normal attack, skills and auto-skills. The safe hub is a no-PvP zone for everyone.
   The server applies defence, the PVP_MULT scaling and a per-hit cap, and credits kills. PVP_MULT must equal pvpMult in game.go. */
const PVP_MULT=.5,PVP_FLAG=30,PVP_BOUNTY=10;
const PVP_CAP_GAP=400; /* keep equal to pvpCapGap in game.go. v5_70: gap dominance D = clamp((attackerLv - yourLv)/PVP_CAP_GAP,0,1): your PvP defences count x(1-D) against a far higher level player */
const PVP_MAX_GAP=100; /* v5_159 level compression, keep equal to pvpMaxGap in game.go: a level lead counts for at most this many levels in PvP */
const pvpDom=atkLv=>clamp(Math.min((atkLv||0)-P.lvl,PVP_MAX_GAP)/PVP_CAP_GAP,0,1);
/* v5_74 PvP healing: for PVP_HEAL_WIN seconds after a player hit you, ALL your self-heals (potion, Mend, Soul Mend, Iron Skin, Drain, Harvest, Siphon)
   work at PVP_HEAL (50%) strength, and against a higher level attacker they fade out further x(1-D), so a level lead cannot be out-healed. */
const PVP_HEAL=.5,PVP_HEAL_WIN=8;
const healMul=()=>(performance.now()/1000-(P.pvHitT||-1e9)<PVP_HEAL_WIN)?PVP_HEAL*(1-pvpDom(P.pvHitLv)):1;
const healP=h=>Math.max(0,Math.round(h*healMul()));
const healS=h=>healP(h*SKILL_HEAL_MUL); /* v5_77: every self-heal SKILL heals SKILL_HEAL_MUL of its old amount (potions use healP directly) */
const inHubAt=(x,y)=>dist(x,y,C,C)<TOWN;
/* ---------- v5_158 PVP MODES (replace the old right-click flag) ----------
   Peaceful: attack no player.   Lawful: only players in Hostile / Carnal mode, never friends or party.
   Hostile: any player except friends and party.   Carnal: any player except party.   (Peaceful players CAN be attacked by Hostile / Carnal.)
   The safe hub is still no-PvP. No cooldown, penalty, zone or clan rules yet. The server checks every hit with the same table (pvpCanHit in game.go).
   'ATK Players Only' (P key): monsters are ignored and auto-target / auto-skills / area skills only pick players your mode lets you attack. When it is OFF, auto-target and area skills ignore
   players; you can still click a player to target him and attack (area skills then include players while he is your target). In the Arena (no monsters) players are always auto-targeted. */
const PVP_NAMES=['Peaceful','Lawful','Hostile','Carnal'],PVP_COL=['#6dde73','#7cc8ff','#ffa85c','#ff5a50'];
const PVP_INFO=['You cannot attack players.','You may attack only Hostile and Carnal players (never friends or party).','You may attack anyone except your friends and party.','You may attack anyone except your party. Peaceful players are fair game too.'];
const pvpOnly=()=>PVPMODE&&MP;
function pvpRule(q){ /* may I (in my mode) attack this player? keep equal to pvpCanHit() in game.go */
  if(PVPLVL<=0||PARTY.ids.has(q.id))return false;
  if(PVPLVL>=3)return true;
  if(frIs(q.name))return false;
  if(PVPLVL===1)return (q.pm|0)>=2;
  return true;
}
function pvpWhy(q){
  if(PVPLVL<=0)return 'You are in Peaceful mode — open the PvP panel and pick Lawful, Hostile or Carnal to attack players.';
  if(PARTY.ids.has(q.id))return q.name+' is in your party.';
  if(PVPLVL<3&&frIs(q.name))return q.name+' is your friend.';
  if(PVPLVL===1&&(q.pm|0)<2)return 'Lawful: you can only attack Hostile or Carnal players.';
  return 'You cannot attack '+q.name+'.';
}
function setPvpLvl(n,quiet){
  n=clamp(n|0,0,3);if(n===PVPLVL&&!quiet)return;
  PVPLVL=n;if(MP)netSend({t:'pvpm',on:PVPLVL});
  if(PVPLVL<=0&&PVPMODE)PVPMODE=false;
  if(P.target&&P.target.isPl&&!pvpOk(P.target))P.target=null;
  pvpUI(true);if(!quiet){say('PvP mode: '+PVP_NAMES[n]+' — '+PVP_INFO[n],PVP_COL[n],7000);if(!MP)say('PvP needs the multiplayer server.','#8d9aa2');save()}
}
function togglePvpMode(){ /* the 'ATK Players Only' switch (P key) */
  if(!started)return;
  if(!MP){say('PvP needs the multiplayer server.','#8d9aa2');return}
  if(!PVPMODE&&PVPLVL<=0){say('ATK Players Only needs a PvP mode — in Peaceful you cannot attack players. Pick Lawful, Hostile or Carnal.','#8d9aa2',6000);return}
  PVPMODE=!PVPMODE;pvpUI(true);
  if(PVPMODE){
    if(P.target&&!P.target.isPl)P.target=null;
    say(inTown()?'ATK Players Only ON — it works when you leave the safe hub. You only target players your mode allows.':'ATK Players Only ON — you only target players your mode allows.',PVP_COL[PVPLVL],6000);
  }else{
    if(P.target&&P.target.isPl&&!pvpOk(P.target))P.target=null;
    say('ATK Players Only OFF — you attack monsters again.','#8d9aa2');
  }
}
let pvpUIKey='',pvpPanelEl=null;
function pvpUI(force){
  const k=PVPLVL+':'+(PVPMODE?1:0);if(!force&&k===pvpUIKey)return;pvpUIKey=k;
  const b=$('bPvp');
  if(b){b.classList.toggle('on',PVPMODE);b.style.borderColor=PVPLVL>0?PVP_COL[PVPLVL]:'';b.style.boxShadow=PVPLVL>0?'0 0 6px '+PVP_COL[PVPLVL]:'';$('pvpLb').textContent=PVPMODE?'ATK':PVP_NAMES[PVPLVL].slice(0,5);b.title='PvP mode: '+PVP_NAMES[PVPLVL]+' (click to change; P toggles ATK Players Only)'}
  if(pvpPanelEl){
    pvpPanelEl.querySelectorAll('.pm').forEach((e,i)=>e.classList.toggle('sel',i===PVPLVL));
    pvpPanelEl.querySelector('.atk').classList.toggle('on',PVPMODE);
    pvpPanelEl.querySelector('.pi').textContent=PVP_INFO[PVPLVL];
  }
}
function pvpPanelBuild(){
  const el=document.createElement('div');el.id='pvpPanel';
  const h=document.createElement('div');h.className='ph';h.innerHTML='<span class="pic">i</span><span>PvP Mode</span>';el.appendChild(h);
  PVP_NAMES.forEach((n,i)=>{
    const b=document.createElement('button');b.type='button';b.className='pm';b.style.setProperty('--c',PVP_COL[i]);
    b.innerHTML='<i></i><span>'+n+'</span>';b.title=PVP_INFO[i];
    b.addEventListener('click',()=>setPvpLvl(i));el.appendChild(b);
  });
  const pi=document.createElement('div');pi.className='pi';el.appendChild(pi);
  const ak=document.createElement('button');ak.type='button';ak.className='atk';ak.innerHTML='<span>ATK Players Only</span><b class="sw"><u></u></b>';
  ak.title='Monsters are ignored; auto-target and area skills only pick players your mode lets you attack (P key)';
  ak.addEventListener('click',togglePvpMode);el.appendChild(ak);
  ($('hud')||document.body).appendChild(el);pvpPanelEl=el; /* inside #hud so it gets the --u scale */
  document.addEventListener('pointerdown',e=>{if(pvpPanelEl.classList.contains('open')&&!pvpPanelEl.contains(e.target)&&!e.target.closest('#bPvp'))pvpPanelEl.classList.remove('open')},true);
}
function togglePvpPanel(){
  if(!started)return;
  if(!pvpPanelEl)pvpPanelBuild();
  const open=!pvpPanelEl.classList.contains('open');pvpPanelEl.classList.toggle('open',open);
  if(open){pvpUI(true);const bb=$('bPvp').getBoundingClientRect(),w=pvpPanelEl.offsetWidth,h=pvpPanelEl.offsetHeight;let x=clamp(bb.right-w,6,innerWidth-w-6),y=bb.top-h-8;if(y<6)y=Math.min(Math.max(6,innerHeight-h-6),bb.bottom+8);pvpPanelEl.style.left=x+'px';pvpPanelEl.style.top=y+'px'}
}
const pvpOk=q=>MP&&P.dead<=0&&!q.dead&&!inTown()&&!inHubAt(q.x,q.y)&&pvpRule(q);
function foes(){ /* players I may hit right now: needs ATK Players Only, the Arena, or a player I explicitly targeted */
  const a=[];if(!MP||P.dead>0||inTown()||PVPLVL<=0)return a;
  if(!(PVPMODE||curWorld===ARENA||(P.target&&P.target.isPl)))return a;
  for(const q of NET.peers.values())if(pvpOk(q))a.push(q);return a}
function hitPeer(q,dmg,crit){
  if(P.teleOn&&!teleCovers(q))return 0; /* v5_349 see hitMonster */
  if(!pvpOk(q))return 0;
  dmg=Math.max(1,Math.round(dmg*(1+pabVal()/100)));
  netSend({t:'phit',i:q.id,d:dmg,cr:crit?1:0});
  spark(q.x,q.y,crit?'#ffd36b':'#ffb0a0',crit?10:5,160,.3,2.4);if(crit)shake=Math.max(shake,.4);SFX(crit?'crit':'hit');combatPing();
  const est=Math.max(1,Math.round(dmg*PVP_MULT));if(P.lsT>0&&!sigBusy)sigLeech(est);
  return est; /* estimate (drain heal); the real number comes back from the server */
}
function sdp(q,x,fr){
  const c=rnd()<critChance();let d=Math.round(atkVal()*x*(c?critMul():1)*(.9+rnd()*.2));
  if(fr!==undefined)d=Math.round(d*(1-RANGE_FALL*clamp(fr,0,1)));
  return hitPeer(q,d,c);
}
function startPvp(q){
  if(!MP||P.dead>0||!q)return;
  if(inTown()){say('PvP is not allowed inside the safe hub.','#8d9aa2');return}
  if(inHubAt(q.x,q.y)){say(q.name+' is standing in the safe hub.','#8d9aa2');return}
  if(q.dead)return;
  if(!pvpRule(q)){say(pvpWhy(q),'#8d9aa2');return}
  P.target=q;P.task=null;P.mv=null;
}
/* v5_109 SCREEN-SPACE PICKING: in 3D a monster / player is tall and the click lands on its body, not on the ground under its feet. Pick the candidate whose body or feet is nearest
   to the click on the SCREEN, within SCR_PICK css pixels (a generous, finger-sized radius), instead of testing a small circle on the ground. */
const SCR_PICK=PHONE?54:40;
function scrPick(e,list){
  if(!(MODE3D&&T3.r))return null;
  const r=cv.getBoundingClientRect();if(!r.width)return null;
  const k=r.width/VW,cx=e.clientX-r.left,cy=e.clientY-r.top;let best=null,bd=SCR_PICK*SCR_PICK;
  for(const o of list){
    if(dist(o.x,o.y,P.x,P.y)>1600)continue;
    const a=proj3(o.x,o.y,(o.r||20)*1.5),b=proj3(o.x,o.y,6);
    for(const sp of [a,b]){if(!sp)continue;const dx=sp.x*k-cx,dy=sp.y*k-cy,d=dx*dx+dy*dy;if(d<bd){bd=d;best=o}}
  }
  return best;
}
function peerAt(wx,wy,ex){
  let best=null,bd=1e9;
  for(const q of NET.peers.values()){if(q.dead)continue;const d=dist(q.x,q.y,wx,wy);if(d<q.r+60+ex&&d<bd){bd=d;best=q}} /* v5_109 bigger click area */
  return best;
}
function respawn(){
  P.dashT=0;P.dg=0;
  P.x=C;P.y=C+110;P.hp=maxHp();P.qi=maxQi();P.dead=0;P.bfT=0;P.sh=0;
  P.fol=null; /* v5_338 a death ends 'follow the leader' */
  /* v5_335 auto-hunt still on after a death: run from the hub back to where auto-hunt was started instead of being teleported by autoRealmClamp (05_render2d.js) */
  P.arRun=(auto&&autoAnc&&autoAnc.w===curWorld&&curWorld!==ARENA&&autoAnc.x!==undefined)?{x:autoAnc.x,y:autoAnc.y,t:0}:null;
}

/* ---------- forge ---------- */
/* success chance: -9% per level down to 30% at +8, then a gradual linear decline to 5% at +75 (floor 5%) */
function forgeChance(lv){
  if(lv<8)return 100-lv*9;
  if(lv>=75)return 5;
  return Math.round((30-(lv-8)*25/67)*10)/10;
}
function forgeCost(lv,armor){
  return {ore:2+lv*2+(armor?1:0),coins:Math.round(40*Math.pow(lv+1,1.4)*(armor?1.2:1)),chance:forgeChance(lv)};
}
function gearDesc(q,o){
  const ks=Object.keys(q.st);
  return RAR[o.r].n+' \u00b7 Grade '+o.g+' \u00b7 now '+statTxt(o.st,o.lv,q)+' \u00b7 forge at +'+FORGE_MAX+': '+ks.map(k=>FLAT_STATS[k]?(forgeBase(q,k,1)?'+'+fg2(forgeBase(q,k,FORGE_MAX))+' '+STAT_LBL[k].trim()+', ':'')+'+'+fg2(slotFlatPctF(q,k,1)*100)+'% '+STAT_LBL[k].trim():'+'+fg2(q.st[k][1]*FORGE_PCT_REF)+STAT_LBL[k]).join(', ');
}
let frT=0;
function forgePop(ok,nm,lv){ /* big SUCCESS / FAILED popup over the forge window; does not block clicks and fades after ~1.7 s */
  const e=$('forgeRes');if(!e)return;
  e.className=ok?'ok':'bad';e.firstChild.textContent=ok?'SUCCESS':'FAILED';
  e.lastChild.textContent=ok?nm+' tempered to +'+lv:nm+' stays +'+lv+' \u00b7 materials lost';
  e.hidden=false;e.style.animation='none';void e.offsetWidth;e.style.animation='';
  clearTimeout(frT);frT=setTimeout(()=>{e.hidden=true},1700);
}
/* v5_131 Forge window = bag layout: the avatar with the equipped gear around it; tap a piece and its stats + Forge button show on the right. */
let fgSel='wpn';
/* v5_227 ARMOR FIRE TIER = the LOWEST forge tier of ALL gear slots (weapon, secondary weapon, gloves, bracelet, ring, belt, earrings, necklace, robe, legguards, boots).
   tier = floor(forge level / 10), 1..10 (tier 10 = rainbow fire). An empty slot (nothing equipped) counts as tier 0, so every slot must hold a piece at that level.
   The starting weapon / robe count with their core forge level (wlv / alv). src = P (yours) or a peer (its equipment comes from the network, q.eq). */
function armorFireTier(src){
  let m=10;
  for(const s of GEAR){
    let lv=0;
    if(s.core)lv=s.core==='wlv'?src.wlv:src.alv;
    else{const o=src===P?P.gear[s.k]:(src.eq&&src.eq[s.k]);if(o&&o.g>0)lv=o.lv}
    lv|=0;m=Math.min(m,lv>=10?Math.min(10,Math.floor(lv/10)):0);
    if(!m)return 0}
  return m}
const FG_L=['wpn','wpn2','glove','brace','ring','belt'],FG_R=['ear','neck','robe','legs','boot'];
function fgTarget(k){ /* what the forge levels for this slot, or null when the slot is empty */
  const q=GEAR.find(z=>z.k===k),o=P.gear[k];if(!q)return null;
  if(o.g>0)return {k,q,o,nm:gearName(q,o),obj:o,key:'lv',armor:k!=='wpn',r:RAR[o.r].cls||'rare',ic:ICONS[k](RAR[o.r].c),gear:1};
  if(k==='wpn')return {k,q,o,nm:'Blade',title:'Primary Weapon (Blade)',obj:P,key:'wlv',armor:false,r:'epic',ic:ICONS.blade('#e3b559')};
  if(k==='robe')return {k,q,o,nm:'Robe',title:'Robe',obj:P,key:'alv',armor:true,r:'epic',ic:ICONS.robe(skinOf(SKIN).robe)};
  return null;
}
let fgBusy=null; /* {k,t0}: a strike in progress (1 s bar); the result is rolled and the materials are spent when the bar is full */
const FG_TIME=1000;
function fgDo(t){
  if(fgBusy)return;
  const lv=t.obj[t.key];if(lv>=FORGE_MAX)return;
  const c=forgeCost(lv,t.armor);if(P.ore<c.ore||P.coins<c.coins)return;
  fgBusy={k:t.k,t0:performance.now()};renderForge();
  setTimeout(()=>{
    const k=fgBusy&&fgBusy.k;fgBusy=null;
    const t2=k&&fgTarget(k);if(!t2){renderForge();return}
    const lv2=t2.obj[t2.key];if(lv2>=FORGE_MAX){renderForge();return}
    const c2=forgeCost(lv2,t2.armor);if(P.ore<c2.ore||P.coins<c2.coins){renderForge();return}
    P.ore-=c2.ore;P.coins-=c2.coins;
    if(rnd()*100<c2.chance){t2.obj[t2.key]++;say(t2.nm+' tempered to +'+t2.obj[t2.key]+'.','#e3b559');forgePop(true,t2.nm,t2.obj[t2.key])}
    else{say('The strike failed. Materials lost.','#d9503f');forgePop(false,t2.nm,t2.obj[t2.key])}
    P.hp=Math.min(P.hp,maxHp());save();renderForge();
  },FG_TIME);
}
function renderForge(){
  $('fgLv').textContent='Lv. '+P.lvl;
  $('fgCoins').textContent=P.coins.toLocaleString();$('fgOre').textContent=P.ore.toLocaleString();
  const fill=(el,keys)=>{
    el.innerHTML='';
    for(const k of keys){
      const t=fgTarget(k),q=GEAR.find(z=>z.k===k),b=document.createElement('button');b.type='button';
      if(t){
        b.className='bslot '+t.r+(fgSel===k?' sel':'');b.title=t.nm;b.innerHTML=t.ic;
        const l=document.createElement('span');l.className='q';l.textContent='+'+t.obj[t.key];b.appendChild(l);
      }else{
        b.className='bslot empty'+(fgSel===k?' sel':'');b.title=q.n+' (not found)';b.style.cursor='pointer';
        const sl=document.createElement('span');sl.className='sl';sl.textContent=q.ic;b.appendChild(sl);
      }
      b.addEventListener('click',()=>{if(fgBusy)return;fgSel=k;renderForge()});el.appendChild(b);
    }
  };
  fill($('fgEqL'),FG_L);fill($('fgEqR'),FG_R);
  const info=$('fgInfo');info.innerHTML='';
  /* v5_240: three zones so a phone in portrait can keep the title / level / bar and the cost + Forge button fixed and scroll only the description */
  const zn={};for(const z of ['top','desc','bot']){const e=document.createElement('div');e.className='fg'+z;info.appendChild(e);zn[z]=e}
  const add=(cls,html,z)=>{const d=document.createElement('div');d.className=cls;d.innerHTML=html;zn[z||'top'].appendChild(d);return d};
  const t=fgTarget(fgSel);
  if(!GEAR.some(z=>z.k===fgSel)){add('fgs','Tap a piece of gear to see its stats and forge it.','desc')}
  else if(!t){
    const q=GEAR.find(z=>z.k===fgSel);
    add('fgn',q.n);add('fgs','<b>Not found.</b> Random world boss drop \u00b7 '+Object.keys(q.st).map(k=>STAT_LBL[k].replace(/^[% ]+/,'')).join(' &amp; '),'desc');
  }else{
    const lv=t.obj[t.key],q=t.q,o=t.o;
    const bar=()=>{if(lv>=FORGE_MAX)return;const busy=fgBusy&&fgBusy.k===t.k,el=busy?Math.min(FG_TIME,performance.now()-fgBusy.t0)/1000:0;
      add('fgbr','<span>+'+lv+'</span><div class="fgbar'+(busy?' go':'')+'"><i style="animation-delay:-'+el.toFixed(3)+'s"></i></div><span>+'+(lv+1)+'</span>')};
    const nmEl=add('fgn',t.title||t.nm);nmEl.style.color=t.gear?RAR[o.r].c:'#e8e0ca';
    if(t.gear){
      add('fgs',RAR[o.r].n+' \u00b7 Grade '+o.g);
      add('fgl','+'+lv+(lv<FORGE_MAX?' \u2192 +'+(lv+1):' MAX'));
      bar();
      add('fgs','<b>Now:</b> '+statTxt(o.st,lv,q),'desc');
      if(lv<FORGE_MAX)add('fgs','<b>Next level:</b> '+statTxt(o.st,lv+1,q),'desc');
      if(lv<FORGE_MAX){const d=forgeGain(lv);add('fgs','<b>Forge gain:</b> <span class="fgg">'+Object.keys(q.st).map(k=>FLAT_STATS[k]?(forgeBase(q,k,1)?'+'+fg2(forgeBase(q,k,1))+' '+STAT_LBL[k].trim()+', ':'')+'+'+fg2(slotFlatPctF(q,k,d)*100)+'% '+STAT_LBL[k].trim():'+'+fg2(d*FORGE_PCT_REF*q.st[k][1])+STAT_LBL[k]).join(', ')+'</span>','desc');if(lv>=10)add('fgs','Higher forge levels give more than lower ones.','desc')}
    }else{
      const lvTxt=add('fgl','+'+lv+(lv<FORGE_MAX?' \u2192 +'+(lv+1):' MAX'));
      bar();
      const now=corePctArr(q,forgeFrac(lv),lv).join(', ');
      const nxt=corePctArr(q,forgeFrac(lv+1),lv+1).join(', ');
      add('fgs','Your starting '+(t.k==='wpn'?'Blade':'Robe')+'. A boss drop can replace it.','desc');
      add('fgs','<b>Now:</b> '+now,'desc');if(lv<FORGE_MAX)add('fgs','<b>Next level:</b> '+nxt,'desc');
      if(lv<FORGE_MAX){const d=forgeGain(lv);add('fgs','<b>Forge gain:</b> <span class="fgg">'+corePctArr(q,d,1).join(', ')+'</span>','desc');if(lv>=10)add('fgs','Higher forge levels give more than lower ones.','desc')}
    }
    if(lv<FORGE_MAX){
      const c=forgeCost(lv,t.armor),okO=P.ore>=c.ore,okC=P.coins>=c.coins;
      add('fgc','<span class="'+(okO?'':'no')+'">'+c.ore.toLocaleString()+' ore</span><span class="'+(okC?'':'no')+'">'+c.coins.toLocaleString()+' coins</span><span>'+c.chance+'% success</span>','bot');
      add('fgs','A failed strike burns the materials but keeps your level.','desc');
      const b=document.createElement('button');b.type='button';b.className='btn pri fgb';b.textContent='Forge '+c.chance+'%';
      b.disabled=!!fgBusy||!(okO&&okC);if(fgBusy&&fgBusy.k===t.k)b.textContent='Forging...';b.addEventListener('click',()=>fgDo(t));zn.bot.appendChild(b);
    }
  }
  if(!FGV.raf)FGV.raf=requestAnimationFrame(fgPreview);
}
/* v5_341 WORLD TRANSFER SCREEN: while the next world loads a spinning gate covers the screen and the player cannot move (updatePlayer returns early while P.xfer is set).
   It ends when the world is built (arriveWorld / the server's 'world' answer), after at least XFER_MIN seconds so it never just flickers; after XFER_MAX seconds without an answer it gives up. */
const XFER_MIN=.7,XFER_MAX=15;let xferT0=0,xferTm=0,xferFin=0;
function xferShow(i){
  const w=W[i],el=$('xfer');if(!el)return;
  el.style.setProperty('--xc',w.acc||'#5fd3a5');
  $('xfT').textContent='Entering '+w.n;$('xfS').textContent=MP?'Connecting to the shared world...':'Building the world...';
  el.hidden=false;void el.offsetWidth;el.classList.add('on');
  P.xfer=true;P.mv=null;P.target=null;P.task=null;P.mine=0;stopMine();
  xferT0=performance.now();clearTimeout(xferTm);clearTimeout(xferFin);
  xferTm=setTimeout(()=>{if(!P.xfer)return;NET.pendingEnter=-1;xferHide(true);say('The world did not answer in time. Stay here and try the World Gate again.','#d9503f')},XFER_MAX*1000);
}
function xferHide(now){
  const el=$('xfer');if(!el)return;
  if(!P.xfer&&el.hidden)return;
  clearTimeout(xferTm);clearTimeout(xferFin);
  const wait=now?0:Math.max(0,XFER_MIN*1000-(performance.now()-xferT0));
  xferFin=setTimeout(()=>{el.classList.remove('on');P.xfer=false;setTimeout(()=>{if(!P.xfer)el.hidden=true},320)},wait);
}
function enterWorld(i){
  if(P.xfer)return;
  if(!worldOpen(i)){say(worldLockMsg(i),'#e3b559',7000);return} /* v5_384 */
  xferShow(i);
  if(MP){NET.pendingEnter=i;netSend({t:'world',w:i});$('worlds').hidden=true;return} /* the server answers with the shared world */
  $('worlds').hidden=true;
  setTimeout(()=>arriveWorld(i),120); /* lets the screen paint before the (blocking) world build */
}
function arriveWorld(i,spawn){
  buildWorld(i,spawn);
  P.x=C;P.y=C+110;P.hp=maxHp();P.qi=maxQi();P.target=null;P.mv=null;P.task=null;P.mine=0;P.pvpT=0;stopMine();
  $('worlds').hidden=true;
  xferHide();ring(P.x,P.y,110,'#ffffff');ring(P.x,P.y,70,W[i].acc||'#5fd3a5');spark(P.x,P.y,'#ffffff',26,240,.8,3.2,100); /* v5_341 arrival flash */
  say(i===ARENA?'You enter the Arena. Pick a PvP mode (PvP button) to fight \u2014 Peaceful players cannot attack.':'Entered '+W[i].n+' (monsters Lv '+W[i].lo+'-'+W[i].hi+').',W[i].acc);save();
}
function renderWorlds(){
  const rows=$('worldRows');rows.innerHTML='';
  W.forEach((w,i)=>{
    const row=document.createElement('div');row.className='row';
    const nm=document.createElement('b');nm.textContent='World '+i+' \u00b7 '+w.n;nm.style.color=w.acc;row.appendChild(nm);
    const btn=document.createElement('button');btn.type='button';btn.className='btn'+(i===curWorld?'':' pri');
    const sealed=!worldOpen(i);
    btn.textContent=i===curWorld?'You are here':sealed?'Sealed':(w.arena?'Enter the arena':P.lvl<w.lo-5?'Enter (dangerous)':'Enter');
    btn.disabled=i===curWorld||sealed;
    btn.addEventListener('click',()=>enterWorld(i));row.appendChild(btn);
    const sm=document.createElement('small');sm.textContent=sealed?worldLockMsg(i):(w.arena?'PvP':'Monsters Lv '+w.lo+'-'+w.hi)+' \u00b7 '+w.blurb+(MP&&NET.counts[i]?' \u00b7 '+NET.counts[i]+' online':'');row.appendChild(sm);
    rows.appendChild(row);
  });
}
function openWorlds(){
  if(!started)return;
  if(!inTown()){say('Return to this world\u2019s hub to use the World Gate.','#8d9aa2');return}
  renderWorlds();$('worlds').hidden=false;
}
$('worldClose').addEventListener('click',()=>{$('worlds').hidden=true});
$('bWorld').addEventListener('click',openWorlds);
function openForge(){
  if(!started)return;
  if(!inTown()){say('Return to the Lotus Sanctum to use the forge.','#8d9aa2');return}
  if(!fgTarget(fgSel))fgSel='wpn';renderForge();$('forgeRes').hidden=true;$('forge').hidden=false;
}
$('forgeClose').addEventListener('click',()=>{$('forge').hidden=true;$('forgeRes').hidden=true});
/* tapping the dark area outside the window also closes it */
$('forge').addEventListener('click',e=>{if(e.target===$('forge')){$('forge').hidden=true;$('forgeRes').hidden=true}});
$('worlds').addEventListener('click',e=>{if(e.target===$('worlds'))$('worlds').hidden=true});

/* ---------- bag, potions and the Potion Merchant ---------- */
const POTS={hp:{n:'Health Potion',c:'#ff8a80',d:'Restores 5% of your max HP (5 s cooldown)'},qi:{n:'Mana Potion',c:'#8fd0ff',d:'Restores 10% of your max mana'},tp:{n:'Home Scroll',c:'#d2b4ff',d:'Teleports you to your hub after a 3s channel (moving or taking damage cancels it)'},ck:{n:'Fried Chicken',c:'#f0b25a',d:'Instantly restores 50% of your max HP (60 s cooldown). Made by frying a Chicken pet in the bag'}};
const POT_SH={hp:'HP potion',qi:'MP potion',tp:'Home Scroll',ck:'Fried Chicken'};
const TP_DROP=.03,TP_CHANNEL=3,TP_CD=10,tpPrice=()=>Math.max(50,Math.round(P.lvl*8)),priceOf=k=>k==='tp'?tpPrice():potPrice();
const MP_POT_PCT=.1; /* v5_139 Mana Potion restores 10% of max Qi (v5_138: 5%, originally 40%) */
const CK_PCT=.5,CK_CD=60; /* Fried Chicken: instant 50% max HP, own 60 s cooldown (separate from the HP potion's 5 s). Made from a Chicken pet (fryChicken in 03_pets.js) */
const HP_POT_PCT=.05,POT_CD=5; /* v5_72: Health Potion heals 5% of max HP (was 35%), shared 5 s cooldown */
const POT_MAX=9999,POT_DROP=.1,potPrice=()=>Math.max(10,Math.round(P.lvl*4));
const NPC={x:C-165,y:C-105}; /* behind the pagoda (hub is 1.5x) */
/* loot feed: small icon chips above the joystick (same item within 4s stacks) */
const lootChips=new Map();
function lootIcon(key,icon,n,col){
  const box=$('loot');if(!box)return;
  let c=lootChips.get(key);
  if(c){c.n+=n;c.el.lastChild.textContent='+'+c.n.toLocaleString();clearTimeout(c.tm)}
  else{
    const el=document.createElement('div');el.className='lc';el.style.borderColor=col;
    el.innerHTML='<b style="color:'+col+'">'+icon+'</b><span></span>';el.lastChild.textContent='+'+n.toLocaleString();
    box.appendChild(el);c={el,n,tm:0};lootChips.set(key,c);
    while(box.children.length>6){const f=box.firstChild;for(const [k,v] of lootChips)if(v.el===f){lootChips.delete(k);clearTimeout(v.tm)}f.remove()}
  }
  c.tm=setTimeout(()=>{c.el.remove();if(lootChips.get(key)===c)lootChips.delete(key)},4000);
}
function bagLog(t,c){P.recent.unshift({t,c});if(P.recent.length>20)P.recent.pop();saveSoon();if(!$('bag').hidden)renderBag()}
function addPot(k,n){if(n<=0)return;lootIcon('p'+k,k==='tp'?'&#10162;':'&#9879;',n,POTS[k].c);P.pots[k]=Math.min(POT_MAX,P.pots[k]+n);pop(P.x-14,P.y-58,'+'+n+' '+POT_SH[k],POTS[k].c,12);bagLog('+'+n+' '+POTS[k].n+(n>1?'s':''),POTS[k].c)}
/* ---------- dodge: quick dash with a brief invulnerable window, aimed by dragging the small pad ---------- */
const DASH_DIST=210,DASH_T=.45,DASH_CD=5,DODGE_INV=.35; /* v5_304 DASH_T .34 -> .45 s (same distance) so the roll / dive animation has time; invulnerability stays .35 s */ /* v5_142 DASH_T .2 -> .34 s and the dash now eases out (fast launch, soft landing) with a ghost trail, so it no longer looks like a blink */ /* v5_78: DODGE_INV = invulnerability time, and for that time you cannot cast skills or basic attack */
function doDodge(dx,dy){
  if(!started||P.dead>0||P.dcd>0)return;
  P.cast=0;if(P.pend){P.pend=null;teleClearOwn()} /* dodging cancels a cast (v5_349: also a telegraphed skill that has not hit yet) */
  let l=Math.hypot(dx,dy);
  if(l<.01){dx=-Math.cos(P.face);dy=-Math.sin(P.face);l=1}   /* v5_305 no direction held (Shift alone, dodge button tapped without a swipe) = BACK DIVE away from where the character looks */
  P.dvx=dx/l;P.dvy=dy/l;
  /* v5_304 DODGE TYPE, relative to where the character faces right now: 1 forward (+-45 deg) = roll and run, 2 left / right = turn to that side and roll, 3 back (more than 135 deg) = back dive AND ROLL (v5_308), the character keeps facing the front */
  {let da=Math.atan2(P.dvy,P.dvx)-P.face;da=Math.atan2(Math.sin(da),Math.cos(da));const ad=Math.abs(da);P.dg=ad<.7854?1:ad>2.356?3:2;P.dgU=0}
  P.dashT=DASH_T;P.dcd=DASH_CD;P.inv=Math.max(P.inv>0?P.inv:0,DODGE_INV);P.skLock=Math.max(P.skLock||0,DODGE_INV);P.atkCd=Math.max(P.atkCd||0,DODGE_INV);
  if(P.dg!==3)P.face=Math.atan2(P.dvy,P.dvx);P.mv=null;P.task=null;P.mine=0;
  fxs({k:'dg',d:P.dg,f:+P.face.toFixed(2),x:Math.round(P.x),y:Math.round(P.y)}); /* other players play the same dodge animation */
  ring(P.x,P.y,48,'#bfe9ff');ring(P.x,P.y,80,'#ffffff');
  spark(P.x,P.y,'#e8f6ff',14,150,.45,3.4);spark(P.x,P.y,'#9fd8ff',10,90,.55,4.2); /* v5_142 launch burst */
}
const dashEase=(u,g)=>1-Math.pow(1-Math.min(1,Math.max(0,u)),g===3?1.6:g===1?1.25:g?1.5:3); /* v5_304 g = dodge type: forward roll + run travels most evenly (1.25), side roll 1.5, the back dive + roll leaps first (1.6) */
/* v5_99 ROTATABLE / TILTABLE CAMERA (3D mode). yaw rotates the view around the player, tilt is the camera pitch (radians above the ground; below CAM_TILT_MIN the camera looks up at the sky, v5_174).
   Controls: hold RIGHT or MIDDLE mouse and drag (left/right = rotate, up/down = tilt), or [ and ] to rotate, PageUp / PageDown to tilt, Home to reset;
   phone: drag with TWO fingers (sideways = rotate, up/down = tilt, pinch = zoom). Movement, joystick, dodge and the hub arrow follow the view. */
const CAM_TILT0=.093, /* v5_278 default view = 40% sky / 60% ground. The camera orbits at its lowest elevation (CAM_TILT_MIN) and pitches up (the v5_174 look-up) until its axis points 0.093 rad (5.3 deg) below the horizon: with the 50 deg field of view that puts the horizon 40% of the screen height from the top. Home key / reset use it too. */
CAM_TILT_MIN=.3, /* v5_105 wider tilt range (about 17 to 87 degrees) */ CAM_TILT_MAX=1.52,
  CAM_LOOK_MAX=1.0, CAM_TILT_LOW=CAM_TILT_MIN-CAM_LOOK_MAX; /* v5_174 LOOK UP: tilt keeps going below CAM_TILT_MIN; the camera then stays at its lowest orbit and pitches up by the difference (up to 1.0 rad = 57 degrees) to show the sky */
const camView={yaw:0,tilt:CAM_TILT0};
function camRot(ix,iy){if(!MODE3D||!camView.yaw)return [ix,iy];const c=Math.cos(camView.yaw),sn=Math.sin(camView.yaw);return [ix*c+iy*sn,-ix*sn+iy*c]} /* screen direction -> world direction */
function camUnrot(wx,wy){if(!MODE3D||!camView.yaw)return [wx,wy];const c=Math.cos(camView.yaw),sn=Math.sin(camView.yaw);return [wx*c-wy*sn,wx*sn+wy*c]} /* world direction -> screen direction */
function camAdj(dyaw,dtilt){camView.yaw=(camView.yaw+dyaw)%(Math.PI*2);camView.tilt=clamp(camView.tilt+dtilt,CAM_TILT_LOW,CAM_TILT_MAX)}
/* true while you are steering (keys / joystick): auto skills do not cast while it is true (v5_153). v5_154: a move input no longer cancels the cast pose */
function wantsMove(){const ix=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0)+joy.x,iy=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0)+joy.y;return Math.abs(ix)>.12||Math.abs(iy)>.12}
function moveDir(){const ix=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0)+joy.x,iy=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0)+joy.y;return Math.hypot(ix,iy)>.3?camRot(ix,iy):[0,0]}
const jumpEl=$('jump');jumpEl.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();doJump()});jumpEl.addEventListener('contextmenu',e=>e.preventDefault());
const dodgeEl=$('dodge'),dodgeKnob=dodgeEl.querySelector('i'),dg={id:null,x:0,y:0};
function dgMove(e){
  const r=dodgeEl.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,R=r.width/2;
  let dx=e.clientX-cx,dy=e.clientY-cy;const l=Math.hypot(dx,dy),m=Math.max(1,l/(R*.6));
  dg.x=l>R*.2?(e.clientX-cx)/l:0;dg.y=l>R*.2?(e.clientY-cy)/l:0;
  dodgeKnob.style.transform='translate('+(dx/m)+'px,'+(dy/m)+'px)';
}
dodgeEl.addEventListener('pointerdown',e=>{e.preventDefault();dg.id=e.pointerId;dodgeEl.setPointerCapture(e.pointerId);dgMove(e)});
dodgeEl.addEventListener('pointermove',e=>{if(e.pointerId===dg.id)dgMove(e)});
function dgEnd(e){
  if(e.pointerId!==dg.id)return;dg.id=null;dodgeKnob.style.transform='';
  if(e.type==='pointercancel')return;
  if(dg.x||dg.y)doDodge(...camRot(dg.x,dg.y));else{const [mx,my]=moveDir();doDodge(mx,my)}
  dg.x=dg.y=0;
}
dodgeEl.addEventListener('pointerup',dgEnd);dodgeEl.addEventListener('pointercancel',dgEnd);
addEventListener('keydown',e=>{if(e.key==='Shift'&&!e.repeat&&started&&!/INPUT|TEXTAREA/.test((document.activeElement||{}).tagName||'')){const [mx,my]=moveDir();doDodge(mx,my)}});
function cancelTp(why){if(P.tp>0){P.tp=0;if(why)say(why,'#d9503f')}}
function useTp(){
  if(!started||P.dead>0)return;
  if(P.tp>0)return;
  if(pot.tp>0){say('Home Scroll is recharging ('+Math.ceil(pot.tp)+'s).','#8d9aa2');return}
  if(P.pots.tp<=0){say('No Home Scrolls left. Buy some from the Potion Merchant (N in your hub).','#8d9aa2');return}
  if(inTown()){say('You are already in the hub.','#8d9aa2');return}
  P.tp=TP_CHANNEL;P.tpx=P.x;P.tpy=P.y;P.target=null;P.task=null;P.mine=0;
  say('Teleporting home in '+TP_CHANNEL+'s… stay still.','#d2b4ff');
}
let tpAcc=0,tpRing=0;
/* channel animation: violet motes spiral in and rise around you, a ring pulses out every half second, both get faster as the channel ends */
function tpFx(dt){
  const pr=1-Math.max(0,P.tp)/TP_CHANNEL;
  tpAcc+=dt*(40+pr*70);
  while(tpAcc>=1&&parts.length<520){
    tpAcc--;const a=rnd()*6.2832,r=44-pr*14;
    parts.push({x:P.x+Math.cos(a)*r,y:P.y+Math.sin(a)*r*.7+10,vx:-Math.sin(a)*70-Math.cos(a)*40,vy:Math.cos(a)*45-Math.sin(a)*28-150-pr*90,life:.55+rnd()*.35,max:.9,col:rnd()<.35?'#ffffff':(rnd()<.5?'#d2b4ff':'#9a6bff'),size:1.6+rnd()*2.2});
  }
  tpRing-=dt;if(tpRing<=0){tpRing=.5-pr*.25;ring(P.x,P.y,54,'#b794f4');}
  shake=Math.max(shake,pr*.08);
}
function finishTp(){
  P.tp=0;if(P.pots.tp<=0)return;
  P.pots.tp--;pot.tp=TP_CD;
  spark(P.x,P.y,'#ffffff',30,260,.9,3.4,120);ring(P.x,P.y,90,'#ffffff');ring(P.x,P.y,60,'#b794f4');
  P.x=C;P.y=C+110;P.target=null;P.mv=null;P.task=null;P.mine=0;stopMine();
  if(auto){auto=false;$('bAuto').classList.remove('on');say('Auto-hunt turned off after teleporting.','#8d9aa2')}
  spark(P.x,P.y,'#ffffff',30,260,1,3.4,120);spark(P.x,P.y,'#9a6bff',24,180,1,3,90);ring(P.x,P.y,100,'#ffffff');ring(P.x,P.y,70,'#b794f4');shake=Math.max(shake,.25);pop(P.x,P.y-40,'Home','#d2b4ff',16);
  bagLog('Used a Home Scroll','#d2b4ff');save();if(!$('bag').hidden)renderBag();
}
/* v5_322 Universal Animation Library: the avatar's moves (web/anim3d.js).  deadTilt: the Death01 clip lies the figure down itself, the old -1.4 rad tilt is only used without clips.
   emoteCmd: /dance /sit /talk /yes /no /kneel ... (/emotes lists them, /stand stops, walking stops them too); others see it through the 'em' fx. */
function deadTilt(R,d){return d>0&&!(window.ANIM3D&&ANIM3D.ready()&&R.vrmOn)?-1.4:0}
function emoteCmd(n){
  const E=window.ANIM3D&&ANIM3D.EMOTES;
  if(n==='emotes'||n==='emote'){say('Emotes: /'+(E?Object.keys(E).join(' /'):'(not loaded)')+'   \u00b7 /stand stops. Walking stops them too.','#8d9aa2');return true}
  if(n==='stand'){P.emo={n:null,id:(P.emo?P.emo.id:0)+1};fxs({k:'em',e:''});return true}
  if(!E||!Object.prototype.hasOwnProperty.call(E,n))return false;
  if(P.dead>0)return true;
  P.emo={n,id:(P.emo?P.emo.id:0)+1};fxs({k:'em',e:n});return true;
}
function usePot(k,auto){
  if(k==='tp'){useTp();return}
  if(!started||P.dead>0||pot[k]>0)return;
  if(P.pots[k]<=0){if(!auto)say(k==='ck'?'No Fried Chicken. Fry a Chicken pet in your bag (Bag > Chicken > Fry).':'No '+POTS[k].n+'s left. Buy some from the Potion Merchant (N in your hub).','#8d9aa2');return}
  if(k==='ck'){if(P.hp>=maxHp()){say('HP is already full.','#8d9aa2');return}const h=healP(Math.round(maxHp()*CK_PCT));P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#f0b25a',17);spark(P.x,P.y,'#f0b25a',16,90,.9,2.8,60);ring(P.x,P.y,60,'#f0b25a')}
  else if(k==='hp'){if(P.hp>=maxHp())return;const h=healP(Math.round(maxHp()*HP_POT_PCT));P.hp=Math.min(maxHp(),P.hp+h);pop(P.x,P.y-30,'+'+h,'#ff8a80',15);spark(P.x,P.y,'#ff9a8a',10,70,.8,2.6,50)}
  else{if(P.qi>=maxQi())return;const q=Math.round(maxQi()*MP_POT_PCT);P.qi=Math.min(maxQi(),P.qi+q);pop(P.x,P.y-30,'+'+q+' MP','#8fd0ff',14);spark(P.x,P.y,'#8fd0ff',10,70,.8,2.6,50)}
  P.pots[k]--;pot[k]=k==='ck'?CK_CD:POT_CD;SFX('potion');P.act={n:'drink',id:(P.act?P.act.id:0)+1};fxs({k:'ac',e:'drink'});save();if(!$('bag').hidden)renderBag();
}
function autoPot(){if(!P.autoPot||!started||P.dead>0)return;if(P.hp<maxHp()*(P.apHp||35)/100)usePot('hp',true);if(P.qi<maxQi()*(P.apQi||20)/100)usePot('qi',true)}
function bagRow(label,val,col){const d=document.createElement('div');d.className='row';const b=document.createElement('b');b.textContent=label;if(col)b.style.color=col;const v=document.createElement('span');v.textContent=val;d.appendChild(b);d.appendChild(v);return d}
/* bag: Mir4-style slot grid. Slot colour = rarity, bottom-right = amount, orange ribbon = gained since you last closed the bag */
let bagSel=null,bagSeen=null,bagConfirm=null,bagMulti=false,bagPick=new Set();
const fmtQ=n=>n>=1e7?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n.toLocaleString();
const svgW=(inner,c)=>'<svg viewBox="0 0 64 64">'+inner.replace(/\{c\}/g,c||'#fff')+'</svg>';
function flaskSvg(a,b){const id='fg'+a.slice(1);return '<svg viewBox="0 0 64 64"><defs><radialGradient id="'+id+'" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></radialGradient></defs><rect x="28" y="5" width="8" height="8" rx="2" fill="#8a5a2b"/><rect x="25" y="12" width="14" height="5" rx="2" fill="#d9a441"/><rect x="26" y="16" width="12" height="12" fill="#cfe3f0" fill-opacity=".55"/><ellipse cx="32" cy="43" rx="21" ry="17" fill="url(#'+id+')" stroke="#d9a441" stroke-width="2"/><ellipse cx="24" cy="36" rx="6" ry="3.5" fill="#fff" fill-opacity=".4" transform="rotate(-25 24 36)"/></svg>'}
const ICONS={
  hp:()=>flaskSvg('#ff5a5a','#7a0b12'),qi:()=>flaskSvg('#4aa0ff','#12348a'),
  tp:()=>svgW('<rect x="14" y="8" width="36" height="48" rx="4" fill="#f1e4c3" stroke="#8a5a2b" stroke-width="2"/><rect x="10" y="5" width="44" height="7" rx="3" fill="#b3302c"/><rect x="10" y="52" width="44" height="7" rx="3" fill="#b3302c"/><path d="M32 20l10 8h-4v12H26V28h-4z" fill="#7a4fd0"/><circle cx="32" cy="46" r="3" fill="#7a4fd0"/>'),
  ck:()=>svgW('<ellipse cx="26" cy="34" rx="20" ry="17" transform="rotate(-35 26 34)" fill="#c9772b" stroke="#6b3410" stroke-width="2"/><ellipse cx="22" cy="28" rx="9" ry="5" transform="rotate(-35 22 28)" fill="#f0b25a" fill-opacity=".7"/><path d="M38 40 L50 52" stroke="#f1e4c3" stroke-width="6" stroke-linecap="round"/><circle cx="48" cy="50" r="5" fill="#f1e4c3" stroke="#8a8a7a" stroke-width="1.5"/><circle cx="53" cy="55" r="5" fill="#f1e4c3" stroke="#8a8a7a" stroke-width="1.5"/>'),
  coin:()=>svgW('<g fill="#e3b559" stroke="#7a5a10" stroke-width="2"><ellipse cx="32" cy="46" rx="20" ry="8"/><rect x="12" y="38" width="40" height="8" stroke="none"/><ellipse cx="32" cy="38" rx="20" ry="8"/><rect x="12" y="30" width="40" height="8" stroke="none"/><ellipse cx="32" cy="30" rx="20" ry="8" fill="#f6d27a"/></g>'),
  ore:()=>svgW('<polygon points="32,6 44,26 38,56 24,56 18,26" fill="#4fc3d9"/><polygon points="32,6 44,26 32,30" fill="#a8f0ff"/><polygon points="32,30 44,26 38,56" fill="#2a8aa0"/><polygon points="12,34 20,30 24,56 8,56" fill="#3aa8bf"/><polygon points="52,38 58,56 42,56" fill="#2a8aa0"/>'),
  ear:c=>svgW('<circle cx="32" cy="16" r="7" fill="none" stroke="{c}" stroke-width="4"/><path d="M32 26 L41 44 L32 58 L23 44Z" fill="{c}" stroke="#fff" stroke-width="1.5"/>',c),
  ring:c=>svgW('<ellipse cx="32" cy="42" rx="18" ry="15" fill="none" stroke="{c}" stroke-width="6"/><polygon points="32,6 43,17 32,28 21,17" fill="#ff6a6a" stroke="#fff" stroke-width="1.5"/>',c),
  neck:c=>svgW('<path d="M10 8 Q32 58 54 8" fill="none" stroke="{c}" stroke-width="4"/><circle cx="32" cy="46" r="9" fill="{c}" stroke="#fff" stroke-width="1.5"/>',c),
  glove:c=>svgW('<path d="M18 58V34l-6-10 5-3 6 8V10h5v22V8h5v24V12h5v22V18h5v24l-5 16z" fill="{c}" stroke="#222" stroke-width="1.5"/>',c),
  legs:c=>svgW('<path d="M16 6h32l4 24-8 28H34l-2-26-2 26H20l-8-28z" fill="{c}" stroke="#222" stroke-width="2"/><rect x="16" y="6" width="32" height="7" fill="#e3b559" stroke="#222" stroke-width="1.5"/><circle cx="23" cy="34" r="4" fill="#fff" opacity=".55"/><circle cx="41" cy="34" r="4" fill="#fff" opacity=".55"/>',c),
  brace:c=>svgW('<ellipse cx="32" cy="34" rx="22" ry="18" fill="none" stroke="{c}" stroke-width="8"/><ellipse cx="32" cy="34" rx="22" ry="18" fill="none" stroke="#222" stroke-width="1.5"/><polygon points="32,6 41,15 32,24 23,15" fill="#7fe8ff" stroke="#fff" stroke-width="1.5"/>',c),
  belt:c=>svgW('<rect x="4" y="22" width="56" height="18" rx="3" fill="{c}" stroke="#222" stroke-width="2"/><rect x="24" y="18" width="16" height="26" rx="3" fill="#e3b559" stroke="#222" stroke-width="2"/><rect x="29" y="25" width="6" height="12" fill="#222"/><path d="M40 40l6 18h-8z" fill="{c}" stroke="#222" stroke-width="1.5"/>',c),
  boot:c=>svgW('<path d="M22 6h18v26l16 9v17H12V40l10-4z" fill="{c}" stroke="#222" stroke-width="2"/>',c),
  wpn:c=>ICONS.blade(c),
  wpn2:c=>svgW('<path d="M32 4l5 6-3 26H30L27 10z" fill="#dfe8f0" stroke="#6b7a88" stroke-width="1.5"/><path d="M20 38h24l-3 6H23z" fill="{c}" stroke="#222" stroke-width="1.5"/><rect x="29" y="44" width="6" height="14" fill="#6b4a2a"/><circle cx="32" cy="60" r="3" fill="{c}"/>',c),
  blade:c=>svgW('<path d="M32 3l6 7v31H26V10z" fill="#dfe8f0" stroke="#6b7a88" stroke-width="1.5"/><rect x="19" y="41" width="26" height="6" rx="2" fill="{c}"/><rect x="29" y="47" width="6" height="13" fill="#6b4a2a"/>',c),
  robe:c=>svgW('<path d="M22 6h20l11 14-9 6v32H20V26l-9-6z" fill="{c}" stroke="#e3b559" stroke-width="2"/>',c)
};
function bagItems(){
  const a=[];
  if(P.coins>0)a.push({id:'coins',n:'Coins',v:P.coins,t:fmtQ(P.coins),r:'leg',ic:ICONS.coin(),d:'Spend them at the Potion Merchant.'});
  if(P.ore>0)a.push({id:'ore',n:'Darksteel Ore',v:P.ore,t:fmtQ(P.ore),r:'leg',ic:ICONS.ore(),d:'Temper your gear at the Lotus Forge (O in a hub).'});
  for(const k of ['hp','ck','qi','tp'])if(P.pots[k]>0)a.push({id:k,n:POTS[k].n,v:P.pots[k],t:fmtQ(P.pots[k]),r:k==='hp'||k==='ck'?'epic':(k==='tp'?'leg':''),ic:ICONS[k](),d:POTS[k].d+'.',pot:k});
  if(P.wlv>0&&P.gear.wpn.g===0)a.push({id:'blade',n:'Primary Weapon (Blade)',v:P.wlv,t:'+'+P.wlv,r:'epic',eq:1,ic:ICONS.blade('#e3b559'),d:'Your starting Blade, forge level +'+P.wlv+'. A boss-dropped Primary Weapon can replace it. Temper it at the Lotus Forge.'});
  if(P.alv>0&&P.gear.robe.g===0)a.push({id:'robe',n:'Robe',v:P.alv,t:'+'+P.alv,r:'epic',eq:1,ic:ICONS.robe(skinOf(SKIN).robe),d:'Your starting Robe, forge level +'+P.alv+'. A boss-dropped Robe can replace it. Temper it at the Lotus Forge.'});
  for(const q of GEAR){const o=P.gear[q.k];if(o.g>0)a.push({id:'g_'+q.k,n:gearName(q,o),v:o.r*1e6+Math.round(gearScore(o)*100)+o.lv,t:'+'+o.lv,r:RAR[o.r].cls||'rare',eq:1,ic:ICONS[q.k](RAR[o.r].c),d:gearDesc(q,o)})}
  for(const it of bagArr()){const q=GEAR.find(z=>z.k===it.slot);a.push({id:'s_'+it.u,n:gearName(q,it),v:1,t:'G'+it.g,r:RAR[it.r].cls||'rare',ic:ICONS[q.k](RAR[it.r].c),d:statTxt(it.st,0,null)+'. Sells for '+oreOf(it)+' ore.',stored:it})}
  return petBagItems(a);
}
function sellStored(u){const A=bagArr(),i=A.findIndex(x=>x.u===u);if(i<0)return;const it=A[i],q=GEAR.find(z=>z.k===it.slot),ore=oreOf(it);A.splice(i,1);P.ore+=ore;bagLog('Sold '+gearName(q,it)+' \u2192 '+ore+' ore','#7fe0ee');bagSel=null;bagConfirm=null;save();renderBag()}
function sellMany(){const A=bagArr();let n=0,ore=0;
  for(let i=A.length-1;i>=0;i--){const it=A[i];if(bagPick.has(it.u)){ore+=oreOf(it);n++;A.splice(i,1)}}
  if(n){P.ore+=ore;bagLog('Sold '+n+' piece'+(n>1?'s':'')+' \u2192 '+ore.toLocaleString()+' ore','#7fe0ee');say('Sold '+n+' piece'+(n>1?'s':'')+' for '+ore.toLocaleString()+' ore.','#7fe0ee',5000);save()}
  bagPick.clear();bagConfirm=null;bagSel=null;renderBag()}
function equipStored(u){const A=bagArr(),i=A.findIndex(x=>x.u===u);if(i<0)return;const it=A[i],o=P.gear[it.slot];
  const q=GEAR.find(z=>z.k===it.slot),oldName=o.g>0?gearName(q,o):'';
  if(o.g>0)A[i]={slot:it.slot,g:o.g,r:o.r,st:o.st,col:RAR[o.r].c,u:it.u};else A.splice(i,1);
  o.g=it.g;o.r=it.r;o.st=it.st;bagSel=o.g>0&&oldName?'s_'+it.u:null;bagConfirm=null;
  say('Equipped '+gearName(q,it)+(oldName?'. '+oldName+' is in your bag (selected). Tap Equip to wear it again.':'.'),it.col,7000);bagLog('Equipped '+gearName(q,it)+(oldName?'; '+oldName+' \u2192 bag':''),it.col);
  save();renderBag();if(!$('forge').hidden)renderForge()}
/* v5_76 Unequip: the worn piece goes back to the bag (selected), the slot keeps its forge level. A weapon / robe slot falls back to the plain Blade / Robe.
   Wearing a piece never changes the bag count (it moves from 'worn' to 'bag'), so there is always room. */
function unequipGear(k){
  const q=GEAR.find(z=>z.k===k),o=q&&P.gear[k];if(!o||o.g<=0)return;
  const nm=gearName(q,o),it={slot:k,g:o.g,r:o.r,st:o.st,col:RAR[o.r].c,u:bagUid++};
  bagArr().push(it);o.g=0;o.r=0;o.st={};
  P.hp=Math.min(P.hp,maxHp());P.qi=Math.min(P.qi,maxQi());
  bagSel='s_'+it.u;bagConfirm=null;
  say('Unequipped '+nm+'. It is in your bag (selected).',it.col,5000);bagLog('Unequipped '+nm,it.col);
  save();renderBag();if(!$('forge').hidden)renderForge();
}
/* Auto-equip best: for every gear slot, wear the bag piece with the highest stat score (the same score the game already uses for drops);
   a tie goes to the higher grade. The piece you were wearing goes to the bag. Forge level stays with the slot, so it is not part of the comparison. */
function autoEquipBest(){
  const A=bagArr(),done=[];
  for(const q of GEAR){
    const o=P.gear[q.k];let bi=-1,bs=o.g>0?gearScore(o):-1,bg=o.g>0?o.g:0;
    for(let i=0;i<A.length;i++){const it=A[i];if(it.slot!==q.k)continue;const sc=gearScore(it);
      if(sc>bs+1e-9||(Math.abs(sc-bs)<=1e-9&&it.g>bg)){bi=i;bs=sc;bg=it.g}}
    if(bi<0)continue;
    const it=A[bi],had=o.g>0;
    if(had)A[bi]={slot:q.k,g:o.g,r:o.r,st:o.st,col:RAR[o.r].c,u:it.u};else A.splice(bi,1);
    o.g=it.g;o.r=it.r;o.st=it.st;done.push(gearName(q,it));
  }
  bagSel=null;bagConfirm=null;
  if(done.length){say('Auto-equipped: '+done.join(', ')+'.','#e3b559',7000);bagLog('Auto-equipped '+done.length+' piece'+(done.length>1?'s':''),'#e3b559');save()}
  else say('You are already wearing your best gear.','#8d9aa2',4000);
  renderBag();if(!$('forge').hidden)renderForge();
}
function snapSeen(){bagSeen={};for(const it of bagItems())bagSeen[it.id]=it.v}
function renderBag(){
  petCombValidate();const items=bagItems(),total=BAG_CAP;
  if(!bagSeen)snapSeen();
  if(bagSel&&!items.some(i=>i.id===bagSel))bagSel=null;
  $('bagCnt').textContent=items.length+' / '+BAG_CAP;
  $('bagLv').textContent='Lv. '+P.lvl;
  const pick=it=>{
    if(petComb&&!bagMulti&&petCombTap(it))return;
    if(bagMulti){if(!it.stored){say('Only spare gear in your bag can be sold.','#8d9aa2',2500);return}const u=it.stored.u;bagPick.has(u)?bagPick.delete(u):bagPick.add(u);bagConfirm=null;renderBag();return}
    if(bagSel!==it.id)bagConfirm=null;bagSel=it.id;renderBag()};
  const mkSlot=it=>{
    const b=document.createElement('button');b.type='button';
    b.className='bslot '+it.r+(bagMulti?(it.stored&&bagPick.has(it.stored.u)?' msel':''):(bagSel===it.id?' sel':'')+(petComb&&it.pet&&petComb.b===it.pet.key?' msel':''));b.title=it.n;b.innerHTML=it.ic;
    if(!it.eq&&it.v>(bagSeen[it.id]||0)){const ad=document.createElement('span');ad.className='ad';ad.textContent='NEW';b.appendChild(ad)}
    if(it.pet&&P.pet===it.pet.key){const ad=document.createElement('span');ad.className='eqr';ad.textContent='OUT';b.appendChild(ad)}
    const q=document.createElement('span');q.className='q';q.textContent=it.t;b.appendChild(q);
    b.addEventListener('click',()=>pick(it));return b};
  /* equipped gear around the avatar: left and right columns */
  const SIDE_L=['wpn','wpn2','glove','brace','ring','belt'],SIDE_R=['ear','neck','robe','legs','boot'];
  const fillSide=(el,keys)=>{
    el.innerHTML='';
    for(const k of keys){
      const q=GEAR.find(z=>z.k===k),o=P.gear[k];
      const id=o.g>0?'g_'+k:(k==='wpn'?'blade':k==='robe'?'robe':null);
      const it=id&&items.find(x=>x.id===id);
      if(it){el.appendChild(mkSlot(it));continue}
      const b=document.createElement('div');b.className='bslot empty';b.title=q.n+' (empty)';
      const sl=document.createElement('span');sl.className='sl';sl.textContent=q.ic;b.appendChild(sl);el.appendChild(b);
    }
  };
  fillSide($('bagEqL'),SIDE_L);fillSide($('bagEqR'),SIDE_R);
  /* spare items (not equipped) on the right */
  const g=$('bagItems');g.innerHTML='';
  const spare=items.filter(i=>!i.eq),eqN=items.length-spare.length,slots=Math.max(spare.length,BAG_CAP-eqN);
  for(let i=0;i<slots;i++){
    const it=spare[i];
    if(!it){const b=document.createElement('button');b.type='button';b.className='bslot empty';b.disabled=true;g.appendChild(b);continue}
    g.appendChild(mkSlot(it));
  }
  if(!BAGV.raf)BAGV.raf=requestAnimationFrame(bagPreview);
  const info=$('bagInfo');info.innerHTML='';
  const sel=items.find(i=>i.id===bagSel);
  info.classList.toggle('pinf',!!(sel&&(sel.egg||sel.pet||sel.stored||(sel.eq&&sel.id.slice(0,2)==='g_'))&&!petComb&&!bagMulti)); /* v5_241: egg / pet selected = description scrolls on the left, buttons fixed on the right */
  $('bagMulti').classList.toggle('on',bagMulti);$('bagMulti').textContent=bagMulti?'Done selecting':'Sell multiple';
  if(petComb&&!bagMulti)petCombPanel(info);else
  if(bagMulti){
    const A=bagArr();for(const u of [...bagPick])if(!A.some(x=>x.u===u))bagPick.delete(u);
    let ore=0;for(const it of A)if(bagPick.has(it.u))ore+=oreOf(it);const n=bagPick.size;
    const d=document.createElement('div'),sm=document.createElement('small');
    sm.textContent=bagConfirm==='multi'?'Sell '+n+' piece'+(n>1?'s':'')+'? You get +'+ore.toLocaleString()+' ore ('+P.ore.toLocaleString()+' \u2192 '+(P.ore+ore).toLocaleString()+'). This cannot be undone.'
      :(n?n+' selected \u00b7 '+ore.toLocaleString()+' ore':'Tap spare gear to tick it. Equipped gear and potions cannot be selected.');
    d.appendChild(sm);info.appendChild(d);
    const w=document.createElement('div');w.className='bagact wrap';
    const mk=(t,c,f,dis)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(c?' '+c:'');b.textContent=t;b.disabled=!!dis;b.addEventListener('click',f);w.appendChild(b)};
    if(bagConfirm==='multi'){mk('Confirm sell','pri',sellMany);mk('Cancel','',()=>{bagConfirm=null;renderBag()})}
    else{mk('Select all','',()=>{for(const it of A)bagPick.add(it.u);renderBag()},!A.length);mk('Clear','',()=>{bagPick.clear();renderBag()},!n);mk('Sell selected ('+n+')','pri',()=>{bagConfirm='multi';renderBag()},!n)}
    info.appendChild(w);
  }else
  if(!sel){const e=document.createElement('span');e.style.color='#8d9aa2';e.textContent='Tap an item to see what it does.';info.appendChild(e)}
  else{
    const d=document.createElement('div'),nm=document.createElement('b');nm.textContent=sel.n+(sel.pot?' \u00d7 '+sel.v:'');
    nm.style.color=sel.pot?POTS[sel.pot].c:'#e8e0ca';d.appendChild(nm);
    const sm=document.createElement('small');sm.textContent=sel.d;d.appendChild(sm);info.appendChild(d);
    if(sel.stored){const u=sel.stored.u,w=document.createElement('div');w.className='bagact';
      if(bagConfirm===u){
        const it=sel.stored,q=GEAR.find(z=>z.k===it.slot),o=P.gear[it.slot];
        sm.innerHTML='';sm.appendChild(document.createTextNode('Sell '+sel.n+' (grade '+it.g+', '+RAR[it.r].n+')? You get +'+oreOf(it)+' ore ('+P.ore.toLocaleString()+' \u2192 '+(P.ore+oreOf(it)).toLocaleString()+'). This cannot be undone.'));
        const c=document.createElement('button'),x=document.createElement('button');c.type=x.type='button';
        c.className='btn pri';c.textContent='Confirm sell';c.addEventListener('click',()=>sellStored(u));
        x.className='btn';x.textContent='Cancel';x.addEventListener('click',()=>{bagConfirm=null;renderBag()});
        w.appendChild(c);w.appendChild(x);
      }else{
        const e=document.createElement('button'),b=document.createElement('button');e.type=b.type='button';
        e.className='btn';e.textContent='Equip';e.addEventListener('click',()=>equipStored(u));
        b.className='btn pri';b.textContent='Sell to ore';b.addEventListener('click',()=>{bagConfirm=u;renderBag()});
        w.appendChild(e);w.appendChild(b);
      }
      info.appendChild(w)}
    if(sel.eq&&sel.id.slice(0,2)==='g_'){const k=sel.id.slice(2),w=document.createElement('div'),b=document.createElement('button');w.className='bagact';b.type='button';b.className='btn';b.textContent='Unequip';b.addEventListener('click',()=>unequipGear(k));w.appendChild(b);info.appendChild(w)}
    if(sel.egg||sel.pet)petBagActions(sel,info);
    {const ba=info.querySelector('.bagact'),cb=$('bagClose'),wd=cb&&cb.offsetWidth;if(ba&&wd)ba.style.flexBasis='min('+wd+'px,55%)'} /* v5_243: buttons right of the description, as wide as Close */
    if(sel.pot){const k=sel.pot,b=document.createElement('button');b.type='button';b.className='btn pri';b.textContent=pot[k]>0?Math.ceil(pot[k])+'s':(k==='tp'&&P.tp>0?'...':'Use');b.disabled=pot[k]>0;b.addEventListener('click',()=>{usePot(k);renderBag()});info.appendChild(b)}
  }
}
/* ---------- Warehouse: private storage in the hub (100 slots, spare gear only; saved with your character) ---------- */
let whSel=null;
function openWh(){
  if(!started)return;
  if(!inTown()){say('Return to your hub to use the Warehouse.','#8d9aa2');return}
  whSel=null;renderWh();$('wh').hidden=false;
}
function closeWh(){$('wh').hidden=true;whSel=null}
function whMove(u,toWh){
  const A=bagArr(),W=whArr(),src=toWh?A:W,dst=toWh?W:A,i=src.findIndex(x=>x.u===u);if(i<0)return;
  if(toWh&&W.length>=WH_CAP){say('The Warehouse is full ('+WH_CAP+').','#8d9aa2');return}
  if(!toWh&&bagCount()>=BAG_CAP){say('Your bag is full.','#8d9aa2');return}
  dst.push(src.splice(i,1)[0]);whSel=null;save();renderWh();if(!$('bag').hidden)renderBag();
}
function whStoreAll(){
  const A=bagArr(),W=whArr();let n=0;
  while(A.length&&W.length<WH_CAP){W.push(A.shift());n++}
  if(n)say('Stored '+n+' piece'+(n>1?'s':'')+' in the Warehouse.','#e3b559',4000);
  else say(A.length?'The Warehouse is full.':'No spare gear in your bag.','#8d9aa2',3000);
  whSel=null;save();renderWh();if(!$('bag').hidden)renderBag();
}
function renderWh(){
  const W=whArr(),A=bagArr();
  if(whSel&&!W.some(x=>x.u===whSel)&&!A.some(x=>x.u===whSel))whSel=null;
  $('whCnt').textContent=W.length+' / '+WH_CAP;$('whBagCnt').textContent=bagCount()+' / '+BAG_CAP+' slots';
  const fill=(el,arr,min)=>{
    el.innerHTML='';
    for(let i=0;i<Math.max(min,arr.length);i++){
      const it=arr[i],b=document.createElement('button');b.type='button';
      if(!it){b.className='bslot empty';b.disabled=true;el.appendChild(b);continue}
      const q=GEAR.find(z=>z.k===it.slot);
      b.className='bslot '+(RAR[it.r].cls||'rare')+(whSel===it.u?' sel':'');b.title=gearName(q,it);b.innerHTML=ICONS[q.k](RAR[it.r].c);
      const t=document.createElement('span');t.className='q';t.textContent='G'+it.g;b.appendChild(t);
      b.addEventListener('click',()=>{whSel=it.u;renderWh()});el.appendChild(b);
    }
  };
  fill($('whGrid'),W,WH_CAP);fill($('whBag'),A,12);
  const info=$('whInfo');info.innerHTML='';
  const inW=W.find(x=>x.u===whSel),it=inW||A.find(x=>x.u===whSel);
  if(!it){const e=document.createElement('span');e.style.color='#8d9aa2';e.textContent='Tap a piece to move it between the bag and the Warehouse.';info.appendChild(e);return}
  const q=GEAR.find(z=>z.k===it.slot),d=document.createElement('div'),nm=document.createElement('b');
  nm.textContent=gearName(q,it);nm.style.color=RAR[it.r].c;d.appendChild(nm);
  const sm=document.createElement('small');sm.textContent=statTxt(it.st,0,null);d.appendChild(sm);info.appendChild(d);
  const b=document.createElement('button');b.type='button';b.className='btn pri';b.textContent=inW?'Withdraw to bag':'Store in Warehouse';
  b.addEventListener('click',()=>whMove(it.u,!inW));info.appendChild(b);
}
$('bWare').addEventListener('click',openWh);$('whClose').addEventListener('click',closeWh);$('whAll').addEventListener('click',whStoreAll);
$('wh').addEventListener('pointerdown',e=>{if(e.target===$('wh'))closeWh()});
function closeBag(){$('bag').hidden=true;bagConfirm=null;petComb=null;bagMulti=false;bagPick.clear();snapSeen()}
function toggleBag(){if(!started)return;const b=$('bag');if(b.hidden){b.hidden=false;renderBag()}else closeBag()}
$('bBag').addEventListener('click',toggleBag);$('bagAuto').addEventListener('click',autoEquipBest);$('bagMulti').addEventListener('click',()=>{bagMulti=!bagMulti;bagPick.clear();bagConfirm=null;renderBag()});$('bagClose').addEventListener('click',closeBag);
$('autoPot').addEventListener('change',e=>{P.autoPot=e.target.checked;save()});
$('apHp').addEventListener('input',e=>{P.apHp=clamp(+e.target.value||35,5,95);$('apHpV').textContent=P.apHp+'%'});$('apHp').addEventListener('change',()=>save());
$('apQi').addEventListener('input',e=>{P.apQi=clamp(+e.target.value||20,5,95);$('apQiV').textContent=P.apQi+'%'});$('apQi').addEventListener('change',()=>save());
$('fightBack').addEventListener('change',e=>{P.fightBack=e.target.checked;save()});
$('joySmall').addEventListener('change',e=>{P.joySmall=e.target.checked;applyJoySize();save()}); /* v5_279 menu option: joystick 10% smaller */
$('tapMove').addEventListener('change',e=>{P.tapMove=e.target.checked;if(!P.tapMove)P.mv=null;save()}); /* v5_134 phone: tapping the ground only walks when this is on */
$('perfSel').value=PERF;
{const c=$('fx3Chk'),urlOff=()=>/[?&]fx3=0\b/.test(location.search),off=(()=>{try{return urlOff()||localStorage.getItem('woa_fx3')==='0'}catch(e){return false}})();c.checked=!off; /* v5_419 in-game switch for web/fx3d.js: applies at once, no reload (same key as its console / ?fx3=0 switch) */
  c.addEventListener('change',()=>{
    try{localStorage.setItem('woa_fx3',c.checked?'1':'0')}catch(_){}
    if(c.checked&&urlOff()){const u=new URL(location.href);u.searchParams.delete('fx3');say('Sky effects on \u2014 reloading\u2026','#e3b559');try{saveNow()}catch(_){}setTimeout(()=>location.replace(u.toString()),700);return} /* the page address itself says fx3=0: only a reload without it can turn the layer on */
    if(c.checked){FXC.off=false;say('Sky, fog and glow effects on.','#9fe8c8',3000)}
    else{FXC.off=true;try{window.FX3&&FX3.reset&&FX3.reset(FXC)}catch(e){console.warn('FX3 reset:',e)}say('Sky, fog and glow effects off.','#e3b559',3000)}})}
$('perfSel').addEventListener('change',e=>{const v=e.target.value;try{localStorage.setItem('alperf',v)}catch(_){}say('Performance mode: '+v+' \u2014 reloading\u2026','#e3b559');try{saveNow()}catch(_){}setTimeout(()=>location.reload(),700)});
/* ---------- GOLD: premium currency, kept ON THE SERVER (coupons.go) ----------
   The balance lives in the account on the server, never in the browser save, so it cannot be edited. You get gold by redeeming a coupon code
   (codes are generated by the server owner, see README); here it is exchanged for coins or ore. P.gold is only a display copy of the server balance. */
const WALLET={coin:5000,ore:100};
function walletLoad(){return api('/api/wallet').then(r=>{P.gold=Math.max(0,+r.gold||0);WALLET.coin=+r.coinRate||5000;WALLET.ore=+r.oreRate||100;if(!$('shop').hidden)renderShop()}).catch(()=>{})}
function buyWithGold(kind,n){
  n=Math.min(n,P.gold);if(n<=0){say('Not enough gold.','#8d9aa2');return}
  api('/api/exchange',{kind,n}).then(r=>{
    P.gold=Math.max(0,+r.gold||0);
    if(r.kind==='coins'){P.coins=Math.min(2e9,P.coins+r.grant);bagLog('Exchanged '+r.n+' gold for '+r.grant.toLocaleString()+' coins','#e3b559')}
    else{P.ore=Math.min(2e9,P.ore+r.grant);bagLog('Exchanged '+r.n+' gold for '+r.grant.toLocaleString()+' darksteel ore','#7fe0ee')}
    save();renderShop();
  }).catch(e=>{say(e.message||'Exchange failed.','#d9503f');walletLoad()});
}
/* confirmation before spending gold on coins or ore */
let xcPend=null;
function confirmExchange(kind,n){
  n=Math.min(n,P.gold);if(n<=0){say('Not enough gold.','#8d9aa2');return}
  const per=kind==='coins'?WALLET.coin:WALLET.ore,what=kind==='coins'?'coins':'darksteel ore';
  xcPend={kind,n};
  $('xcText').textContent='Spend '+n.toLocaleString()+' gold to get '+(n*per).toLocaleString()+' '+what+'? (1 gold = '+per.toLocaleString()+' '+what+')';
  $('xcDlg').hidden=false;
}
function closeXc(){$('xcDlg').hidden=true;xcPend=null}
$('xcCancel').addEventListener('click',closeXc);
$('xcDlg').addEventListener('pointerdown',e=>{if(e.target===$('xcDlg'))closeXc()});
$('xcGo').addEventListener('click',()=>{if(!xcPend)return;const {kind,n}=xcPend;closeXc();buyWithGold(kind,n)});
function redeemCoupon(code){
  code=String(code||'').trim();if(!code){say('Enter a coupon code.','#8d9aa2');return}
  api('/api/redeem',{code}).then(r=>{
    P.gold=Math.max(0,+r.balance||0);
    say('Coupon accepted: +'+(r.gold|0).toLocaleString()+' gold.','#ffc94d',7000);bagLog('+'+(r.gold|0).toLocaleString()+' gold (coupon)','#ffc94d');
    const i=$('cpnIn');if(i)i.value='';renderShop();
  }).catch(e=>say(e.message||'Could not redeem the coupon.','#d9503f'));
}
function renderGoldBox(){
  const bx=$('goldBox');bx.innerHTML='';
  const h=document.createElement('div');h.style.cssText='margin:6px 0 2px;font-size:12px;color:#ffc94d;font-weight:700';h.textContent='Gold Exchange \u00b7 you have '+P.gold.toLocaleString()+' gold';bx.appendChild(h);
  const cr=document.createElement('div');cr.style.cssText='display:flex;gap:6px;margin:4px 0';
  const inp=document.createElement('input');inp.id='cpnIn';inp.type='text';inp.placeholder='Coupon code  XXXX-XXXX-XXXX-XXXX';inp.maxLength=32;inp.autocomplete='off';inp.spellcheck=false;
  inp.style.cssText='flex:1;min-width:0;padding:6px 8px;background:#0a1019;border:1px solid #2d4262;color:#e8edf4;font:inherit;font-size:12px;text-transform:uppercase';
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')redeemCoupon(inp.value)});inp.addEventListener('keyup',e=>e.stopPropagation());
  const rb=document.createElement('button');rb.type='button';rb.className='btn pri';rb.textContent='Redeem';rb.addEventListener('click',()=>redeemCoupon(inp.value));
  cr.appendChild(inp);cr.appendChild(rb);bx.appendChild(cr);
  for(const [kind,lb,per,col] of [['coins','Coins',WALLET.coin,'#e3b559'],['ore','Darksteel Ore',WALLET.ore,'#7fe0ee']]){
    const row=document.createElement('div');row.style.cssText='display:flex;gap:6px;align-items:center;justify-content:space-between;margin:3px 0;flex-wrap:wrap';
    const t=document.createElement('span');t.style.cssText='font-size:12px;color:'+col;t.textContent='1 gold = '+per.toLocaleString()+' '+lb.toLowerCase();row.appendChild(t);
    const w=document.createElement('span');w.className='bagact';
    for(const [lb2,n] of [['1',1],['10',10],['100',100],['Max',1e9]]){const b=document.createElement('button');b.type='button';b.className='btn';b.textContent='Buy '+lb2;b.disabled=P.gold<1;b.addEventListener('click',()=>confirmExchange(kind,n));w.appendChild(b)}
    row.appendChild(w);bx.appendChild(row);
  }
}
/* purchase dialog: pick a quantity, then pay the total in coins */
let buyK=null,buyN=1,buyPadVal='';
function buyMaxN(k){const pr=priceOf(k);return Math.max(0,Math.min(Math.floor(P.coins/pr),POT_MAX-P.pots[k]))}
function renderBuy(){
  const k=buyK,pr=priceOf(k),mx=buyMaxN(k);
  buyN=Math.max(mx>0?1:0,Math.min(buyN,mx));
  $('buyIco').innerHTML=ICONS[k]();$('buyName').textContent=POTS[k].n;$('buyOwned').textContent='Owned: '+P.pots[k].toLocaleString();
  $('buyQty').textContent=buyN.toLocaleString();$('buyMax').textContent=mx.toLocaleString();
  $('buyCoin').innerHTML=ICONS.coin();$('buyTotal').textContent=(buyN*pr).toLocaleString();
  $('buyMinus').disabled=buyN<=1;$('buyPlus').disabled=buyN>=mx;$('buyMax').disabled=mx<1;$('buyGo').disabled=buyN<1;
}
function openBuy(k){
  if(buyMaxN(k)<1){say(P.pots[k]>=POT_MAX?'Your bag cannot hold more.':'Not enough coins.','#8d9aa2');return}
  buyK=k;buyN=1;$('buyPadBox').hidden=true;$('buyDlg').hidden=false;renderBuy();
}
function closeBuy(){$('buyDlg').hidden=true;buyK=null;$('buyPadBox').hidden=true;buyPadVal=''}
function buyPot(k,n){
  const pr=priceOf(k);n=Math.min(n,buyMaxN(k));
  if(n<=0){say(P.pots[k]>=POT_MAX?'Your bag cannot hold more.':'Not enough coins.','#8d9aa2');return}
  P.coins-=n*pr;P.pots[k]+=n;bagLog('Bought '+n+' '+POTS[k].n+(n>1?'s':'')+' (-'+(n*pr).toLocaleString()+' coins)',POTS[k].c);save();renderShop();
}
$('buyMinus').addEventListener('click',()=>{buyN--;renderBuy()});
$('buyPlus').addEventListener('click',()=>{buyN++;renderBuy()});
$('buyReset').addEventListener('click',()=>{buyN=1;renderBuy()});
$('buyMax').addEventListener('click',()=>{buyN=buyMaxN(buyK);renderBuy()});
$('buyCancel').addEventListener('click',closeBuy);
$('buyDlg').addEventListener('pointerdown',e=>{if(e.target===$('buyDlg'))closeBuy()});
$('buyGo').addEventListener('click',()=>{if(!buyK)return;const k=buyK,n=buyN;closeBuy();buyPot(k,n)});
$('buyPad').addEventListener('click',()=>{
  const b=$('buyPadBox');if(!b.hidden){b.hidden=true;return}
  buyPadVal='';b.innerHTML='';
  for(const t of ['1','2','3','4','5','6','7','8','9','C','0','OK']){
    const x=document.createElement('button');x.type='button';x.className='qbtn';x.textContent=t;
    x.addEventListener('click',()=>{
      if(t==='C')buyPadVal='';else if(t==='OK'){if(buyPadVal)buyN=+buyPadVal;b.hidden=true;renderBuy();return}
      else if(buyPadVal.length<5)buyPadVal=(buyPadVal+t).replace(/^0+/,'');
      if(buyPadVal)buyN=+buyPadVal;renderBuy();
    });b.appendChild(x);
  }
  b.hidden=false;
});
let shopSel='hp';
function renderShop(){
  $('shopCoins').textContent='Coins: '+P.coins.toLocaleString()+' \u00b7 Gold: '+P.gold.toLocaleString();renderGoldBox();
  $('shopInfo').textContent=potPrice().toLocaleString()+' coins per potion \u00b7 '+tpPrice().toLocaleString()+' per Home Scroll';
  const g=$('shopGrid');g.innerHTML='';
  for(const k of ['hp','qi','tp']){
    const b=document.createElement('button');b.type='button';b.className='bslot '+(k==='hp'?'epic':(k==='tp'?'leg':''))+(shopSel===k?' sel':'');b.title=POTS[k].n;b.innerHTML=ICONS[k]();
    const q=document.createElement('span');q.className='q';q.textContent=fmtQ(P.pots[k]);b.appendChild(q);
    b.addEventListener('click',()=>{shopSel=k;renderShop()});g.appendChild(b);
  }
  const k=shopSel,info=$('shopSel');info.innerHTML='';
  const d=document.createElement('div'),nm=document.createElement('b');nm.textContent=POTS[k].n+' \u00b7 '+priceOf(k).toLocaleString()+' coins';nm.style.color=POTS[k].c;d.appendChild(nm);
  const sm=document.createElement('small');sm.textContent=POTS[k].d+' \u00b7 you own '+P.pots[k];d.appendChild(sm);info.appendChild(d);
  const w=document.createElement('div');w.className='bagact';
  {const b=document.createElement('button');b.type='button';b.className='btn pri';b.textContent='Buy';b.disabled=buyMaxN(k)<1;b.addEventListener('click',()=>openBuy(k));w.appendChild(b)}
  info.appendChild(w);
}
function openShop(){
  if(!started)return;
  if(!inTown()||dist(P.x,P.y,NPC.x,NPC.y)>190){say('Walk up to the Potion Merchant in your hub to shop.','#8d9aa2');return}
  renderShop();$('shop').hidden=false;walletLoad();
}
$('shopClose').addEventListener('click',()=>{closeBuy();closeXc();$('shop').hidden=true});
setInterval(()=>{if(started)save()},8000); /* v5_186 20 s -> 8 s */

/* ---------- PETS (v5_195): eggs drop from bosses, hatch in the bag, combine F > E > D > C > B > A > S. v5_219: the summoned pet gives its owner 2 stats (by pet species, see PET_PAIR in 01_core.js) and attacks monsters (petFight below). ----------
   P.eggs  = number of eggs (one stacked bag slot).
   P.pets  = { 's:c': count } stacks, s = species index (0 chicken, 1-5 special), c = class index (0 F ... 6 S). One bag slot per stack.
   Chicken is the common pet: it has no class and cannot be combined. */
const EGG_DROP_CHANCE=1,EGG_DROP_N=1,EGG_ORE=10;                /* boss egg drop (bag full: the egg is sold for ore) */
const EGG_SPECIAL_CHANCE=5;                                     /* % chance a hatched egg is a special pet (else a chicken) */
const PET_CLS=['F','E','D','C','B','A','S'],PET_CLS_COL=['#c4cdd2','#5aa9ff','#c07bff','#ff6a4a','#ffb02e','#4de3b0','#ff7ae0'],PET_CLS_SLOT=['cm','','pu','epic','leg','pa','ps'];
const PET_UP=[5,4,3,2,1,.5];                                    /* % chance to combine class i + class i into class i+1 (F>E 5, E>D 4, D>C 3, C>B 2, B>A 1, A>S .5) */
const PET_SP=[{n:'Chicken',col:'#f3e6c4'},{n:'Dragon',col:'#5cd36a'},{n:'Fairy',col:'#ff9ad5'},{n:'Phoenix',col:'#ff7a2a'},{n:'Tiger',col:'#ffb347'},{n:'Wolf',col:'#aab7c4'}];
P.eggs=0;P.pets={};P.pet=null;P.pf=null; /* P.pet = key of the summoned pet ('s:c') or null; P.pf = where it is (follows you) */
let petComb=null; /* combine mode: {a:'s:c' first pet, b:'s:c' second pet or null} */
const petKey=(s,c)=>s+':'+c,petParse=k=>{const a=k.split(':');return{s:a[0]|0,c:a[1]|0}};
const petsObj=()=>P.pets||(P.pets={});
/* v5_201: validate a pet key received from another player ("s:c"); returns '' for anything invalid */
function petKeyClean(k){if(typeof k!=='string'||!/^[0-5]:[0-6]$/.test(k))return '';return k[0]==='0'&&k[2]!=='0'?'':k}
const petStacks=()=>Object.keys(petsObj()).filter(k=>petsObj()[k]>0).length;
const petName=(s,c)=>s===0?'Chicken':PET_SP[s].n+' [Class '+PET_CLS[c]+']';
const petCol=(s,c)=>s===0?PET_SP[0].col:PET_CLS_COL[c];
function petAdd(s,c,n){const o=petsObj(),k=petKey(s,c);o[k]=(o[k]||0)+n}
function petTake(s,c,n){const o=petsObj(),k=petKey(s,c);o[k]=(o[k]||0)-n;if(o[k]<=0)delete o[k]}
function parsePets(o){const out={};if(o&&typeof o==='object')for(const k in o){const p=petParse(k);if(p.s<0||p.s>=PET_SP.length||p.c<0||p.c>=PET_CLS.length)continue;if(p.s===0&&p.c!==0)continue;const n=Math.min(99999,o[k]|0);if(n>0)out[petKey(p.s,p.c)]=n}return out}
/* ---- icons ---- */
ICONS.egg=()=>svgW('<path d="M32 5C20 5 11 28 11 40c0 12 9 19 21 19s21-7 21-19C53 28 44 5 32 5z" fill="#f4ecd8" stroke="#8a7a56" stroke-width="2"/><circle cx="24" cy="38" r="4" fill="#e3b559"/><circle cx="39" cy="30" r="3.5" fill="#7fb0e8"/><circle cx="36" cy="47" r="4" fill="#e88aa8"/><path d="M20 22q4-9 10-12" stroke="#fff" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>');
ICONS.pet=[
 c=>svgW('<ellipse cx="30" cy="40" rx="18" ry="15" fill="#f6efd8" stroke="#8a7a56" stroke-width="2"/><circle cx="44" cy="25" r="10" fill="#f6efd8" stroke="#8a7a56" stroke-width="2"/><path d="M40 11q4-6 8 0q4-5 6 2z" fill="#e0412f" stroke="#7a1c14" stroke-width="1.5"/><path d="M53 26l8 3-8 3z" fill="#f0a030" stroke="#8a5a10" stroke-width="1.5"/><circle cx="46" cy="23" r="2" fill="#222"/><path d="M13 36q-6 2-6 10 8-2 10-6z" fill="#e9dfbf" stroke="#8a7a56" stroke-width="1.5"/><path d="M26 54v6M34 54v6" stroke="#f0a030" stroke-width="3"/>'),
 c=>svgW('<path d="M6 30l16-16 6 14-10 8z" fill="#3aa84d" stroke="#14451d" stroke-width="2"/><path d="M58 30L42 14l-6 14 10 8z" fill="#3aa84d" stroke="#14451d" stroke-width="2"/><ellipse cx="32" cy="38" rx="12" ry="14" fill="#5cd36a" stroke="#14451d" stroke-width="2"/><path d="M24 14l4 10M40 14l-4 10" stroke="#e3b559" stroke-width="3" stroke-linecap="round"/><ellipse cx="32" cy="44" rx="7" ry="5" fill="#a8f0a0"/><circle cx="26" cy="34" r="2.5" fill="#ffe14a" stroke="#222"/><circle cx="38" cy="34" r="2.5" fill="#ffe14a" stroke="#222"/><circle cx="29" cy="44" r="1.2" fill="#14451d"/><circle cx="35" cy="44" r="1.2" fill="#14451d"/>'),
 c=>svgW('<path d="M30 30L8 12q-2 18 12 26z" fill="#bfe8ff" stroke="#6aa8d8" stroke-width="1.5" opacity=".9"/><path d="M34 30l22-18q2 18-12 26z" fill="#bfe8ff" stroke="#6aa8d8" stroke-width="1.5" opacity=".9"/><circle cx="32" cy="18" r="8" fill="#ffd9c0" stroke="#8a5a40" stroke-width="1.5"/><path d="M23 16q4-12 18 0q-2-4-9-4t-9 4z" fill="#ff9ad5" stroke="#a04070" stroke-width="1.5"/><path d="M26 26h12l5 22H21z" fill="#ff9ad5" stroke="#a04070" stroke-width="2"/><path d="M28 48v10M36 48v10" stroke="#ffd9c0" stroke-width="3"/><path d="M50 40l2 5 5 1-4 4 1 5-5-3-5 3 1-5-4-4 5-1z" fill="#ffe14a" stroke="#a07a10" stroke-width="1"/>'),
 c=>svgW('<path d="M32 36L4 18q4 24 28 28z" fill="#ff7a2a" stroke="#7a2a08" stroke-width="2"/><path d="M32 36l28-18q-4 24-28 28z" fill="#ff7a2a" stroke="#7a2a08" stroke-width="2"/><path d="M32 40q-12 6-6 22 6-8 6-12 0 4 6 12 6-16-6-22z" fill="#ffd23a" stroke="#c0500a" stroke-width="1.5"/><ellipse cx="32" cy="32" rx="9" ry="12" fill="#ff9a3a" stroke="#7a2a08" stroke-width="2"/><circle cx="32" cy="16" r="8" fill="#ffb347" stroke="#7a2a08" stroke-width="2"/><path d="M26 10q2-8 6-8-1 4 2 6 2-4 6-4-2 6-4 8z" fill="#e0412f"/><path d="M30 18l-2 6 4-2 4 2-2-6z" fill="#ffe14a" stroke="#8a5a10" stroke-width="1"/><circle cx="29" cy="15" r="1.6" fill="#222"/><circle cx="35" cy="15" r="1.6" fill="#222"/>'),
 c=>svgW('<path d="M12 22L9 6l14 8zM52 22l3-16-14 8z" fill="#ffb347" stroke="#7a4a08" stroke-width="2"/><ellipse cx="32" cy="34" rx="22" ry="21" fill="#ffb347" stroke="#7a4a08" stroke-width="2"/><path d="M32 13v9M22 15l3 8M42 15l-3 8M10 32h8M54 32h-8M12 42l7-2M52 42l-7-2" stroke="#2a1a08" stroke-width="3" stroke-linecap="round"/><ellipse cx="32" cy="44" rx="11" ry="8" fill="#fff4dc"/><circle cx="23" cy="31" r="3" fill="#ffe14a" stroke="#222" stroke-width="1.5"/><circle cx="41" cy="31" r="3" fill="#ffe14a" stroke="#222" stroke-width="1.5"/><path d="M29 40h6l-3 4z" fill="#e0707a" stroke="#222" stroke-width="1"/><path d="M32 44v4M26 48q6 4 12 0" stroke="#222" stroke-width="1.5" fill="none"/>'),
 c=>svgW('<path d="M12 28L8 4l16 12zM52 28l4-24-16 12z" fill="#aab7c4" stroke="#33414f" stroke-width="2"/><path d="M12 28q-4 18 12 28h16q16-10 12-28-8-10-20-10t-20 10z" fill="#aab7c4" stroke="#33414f" stroke-width="2"/><path d="M24 40q8-6 16 0l-4 16H28z" fill="#e8eef4" stroke="#33414f" stroke-width="1.5"/><path d="M28 44h8l-4 7z" fill="#222"/><circle cx="23" cy="32" r="2.8" fill="#ffd23a" stroke="#222"/><circle cx="41" cy="32" r="2.8" fill="#ffd23a" stroke="#222"/><path d="M20 22l3 5M44 22l-3 5" stroke="#6b7a88" stroke-width="2"/>')];
const petIcon=(s,c)=>ICONS.pet[s](petCol(s,c));
/* ---- boss drop ---- */
function giveEgg(m){
  const n=EGG_DROP_N;
  if(P.eggs===0&&bagCount()>=BAG_CAP){
    P.ore+=EGG_ORE;lootIcon('o','&#9670;',EGG_ORE,'#7fe0ee');
    say('Bag full. Sold a Pet Egg for '+EGG_ORE+' ore.','#7fe0ee');bagLog('Bag full: sold Pet Egg \u2192 '+EGG_ORE+' ore','#7fe0ee');save();return}
  P.eggs+=n;if(typeof nestRender==='function')nestRender();lootIcon('egg','&#9711;',n,'#f4ecd8');pop(P.x+28,P.y-52,'+'+n+' Pet Egg','#f4ecd8',13);
  say((m?m.name+' dropped a Pet Egg! ':'')+'Open the Pet Nest (U, or Menu > Pet Nest) to hatch it.','#f4ecd8',6000);bagLog('+'+n+' Pet Egg'+(n>1?'s':''),'#f4ecd8');qCount('egg',n);save();
}
/* ---- hatching ---- */
function hatchRoll(){return rnd()*100<EGG_SPECIAL_CHANCE?1+Math.floor(rnd()*5):0}
function hatchEggs(n){
  n=Math.min(n,P.eggs);if(n<=0)return;
  const got={};let done=0,first=null;
  for(let i=0;i<n;i++){
    const s=hatchRoll(),k=petKey(s,0),isNew=!(petsObj()[k]>0),freed=P.eggs===1;
    if(isNew&&!got[k]&&bagCount()>=BAG_CAP&&!freed){if(!done)say('Your bag is full. Make room to hatch this egg.','#8d9aa2',4000);break}
    P.eggs--;petAdd(s,0,1);got[k]=(got[k]||0)+1;done++;if(!first)first=k;
  }
  if(!done){renderBag();return}
  const sp=Object.keys(got).filter(k=>petParse(k).s>0);
  if(done===1){const p=petParse(first);
    if(p.s>0){say('The egg hatched a '+PET_SP[p.s].n+'! (Class F)','#ffe14a',8000);pop(P.x,P.y-60,'\u2605 '+PET_SP[p.s].n+'!','#ffe14a',18);spark(P.x,P.y-20,'#ffe14a',24,200,.8,3)}
    else say('The egg hatched a Chicken.','#c4cdd2',4000);
    lootIcon('pet'+first,'&#9733;',1,petCol(p.s,0));
  }else{
    const parts=Object.keys(got).sort().map(k=>got[k]+' '+PET_SP[petParse(k).s].n+(got[k]>1?'s':''));
    say('Hatched '+done+' eggs: '+parts.join(', ')+'.',sp.length?'#ffe14a':'#c4cdd2',8000);
    if(sp.length){pop(P.x,P.y-60,'\u2605 Special pet!','#ffe14a',18);spark(P.x,P.y-20,'#ffe14a',24,200,.8,3)}
  }
  {const hs=Object.keys(got).reduce((t,k)=>t+(petParse(k).s>0?got[k]:0),0),a=qAny(),st=a&&qStep(a);qCount('hatch',st&&st.sp?hs:done)} /* v5_394 quest: eggs (or special pets) hatched */
  bagLog('Hatched '+done+' egg'+(done>1?'s':'')+(sp.length?' \u2014 special pet!':''),sp.length?'#ffe14a':'#c4cdd2');
  const pick=sp.length?sp[0]:first;bagSel='pet_'+pick;bagConfirm=null;
  save();renderBag();
}
/* ---- combining: two pets of the same class (any species) -> one pet of the next class, or a failure that destroys 1 of the two ---- */
function petCanCombine(p){return p.s>0&&p.c<PET_CLS.length-1}
function petCombineReady(){
  if(!petComb||!petComb.b)return false;
  const A=petParse(petComb.a),B=petParse(petComb.b),o=petsObj();
  if(A.s!==B.s||A.c!==B.c||!petCanCombine(A)||!petCanCombine(B))return false;
  return petComb.a===petComb.b?(o[petComb.a]|0)>=2:(o[petComb.a]|0)>=1&&(o[petComb.b]|0)>=1;
}
function doCombine(){
  if(!petCombineReady())return;
  const A=petParse(petComb.a),B=petParse(petComb.b),c=A.c,ch=PET_UP[c];
  if(rnd()*100<ch){
    const s=A.s;
    petTake(A.s,c,1);petTake(B.s,c,1);petAdd(s,c+1,1);
    const msg='Combine success! '+PET_SP[A.s].n+' + '+PET_SP[B.s].n+' became a '+PET_SP[s].n+' [Class '+PET_CLS[c+1]+']!';
    say(msg,PET_CLS_COL[c+1],9000);pop(P.x,P.y-60,'\u2605 Class '+PET_CLS[c+1]+' '+PET_SP[s].n,PET_CLS_COL[c+1],18);spark(P.x,P.y-20,PET_CLS_COL[c+1],34,220,.9,3.2);
    bagLog('Combined \u2192 '+PET_SP[s].n+' Class '+PET_CLS[c+1],PET_CLS_COL[c+1]);
    petComb=null;bagSel='pet_'+petKey(s,c+1);
  }else{
    const lose=rnd()<.5?A:B;
    petTake(lose.s,c,1);
    say('Combine failed (' + ch + '% chance). A '+PET_SP[lose.s].n+' [Class '+PET_CLS[c]+'] was destroyed.','#ff8a7a',8000);
    bagLog('Combine failed: lost '+PET_SP[lose.s].n+' Class '+PET_CLS[c],'#ff8a7a');
    /* back to the pick screen with the first pet kept selected if it is still there */
    petComb=(petsObj()[petComb.a]>0)?{a:petComb.a,b:null}:null;
    if(!petComb)bagSel=null;
  }
  save();renderBag();
}
/* bag integration: items, tap handling, info panel */
function petBagItems(a){
  if(P.eggs>0)a.push({id:'egg',n:'Pet Egg',v:P.eggs,t:fmtQ(P.eggs),r:'pu',ic:ICONS.egg(),d:'Dropped by world bosses. Open the Pet Nest to hatch it: '+EGG_SPECIAL_CHANCE+'% a special pet (Dragon, Fairy, Phoenix, Tiger or Wolf, Class F), '+(100-EGG_SPECIAL_CHANCE)+'% a Chicken.',egg:1});
  const o=petsObj(),ks=Object.keys(o).filter(k=>o[k]>0).sort((x,y)=>{const a=petParse(x),b=petParse(y);return b.c-a.c||a.s-b.s});
  for(const k of ks){const p=petParse(k),n=o[k];
    a.push({id:'pet_'+k,n:p.s===0?'Chicken':PET_SP[p.s].n+' (Class '+PET_CLS[p.c]+')',v:n,t:p.s===0?'\u00d7'+fmtQ(n):PET_CLS[p.c]+(n>1?' \u00d7'+n:''),r:p.s===0?'cm':PET_CLS_SLOT[p.c],ic:petIcon(p.s,p.c),
      d:(p.s===0?'A common pet. It cannot be combined.':'Class '+PET_CLS[p.c]+' pet.')+petInfoText(p.s,p.c)+(p.s===0?'':(petCanCombine(p)?' In the Pet Nest, combine two Class '+PET_CLS[p.c]+' '+PET_SP[p.s].n+'s (same pet only) for a '+PET_UP[p.c]+'% chance of a Class '+PET_CLS[p.c+1]+' pet; on failure 1 of the 2 is destroyed.':' The highest class.')),pet:{key:k,s:p.s,c:p.c,n:n}})}
  return a;
}
/* returns true when the tap was a combine-mode tap (and was handled) */
function petCombTap(it){
  if(!petComb)return false;
  if(!it.pet){petComb=null;return false}
  const A=petParse(petComb.a);
  if(it.pet.s!==A.s||it.pet.c!==A.c||!petCanCombine(it.pet)){say('Pick another '+PET_SP[A.s].n+' of the same class (Class '+PET_CLS[A.c]+').','#8d9aa2',3000);return true}
  if(it.pet.key===petComb.a&&!petComb.b&&it.pet.n<2){return true}
  if(petComb.b===it.pet.key){petComb.b=null;renderBag();return true}
  if(it.pet.key===petComb.a&&!petComb.b&&it.pet.n>=2){petComb.b=it.pet.key;renderBag();return true}
  if(it.pet.key!==petComb.a){petComb.b=it.pet.key;renderBag();return true}
  return true;
}
function petCombPanel(info){
  const A=petParse(petComb.a),d=document.createElement('div'),sm=document.createElement('small'),nm=document.createElement('b');
  nm.textContent='Combine pets \u2014 Class '+PET_CLS[A.c];nm.style.color=PET_CLS_COL[A.c];d.appendChild(nm);
  const ch=PET_UP[A.c],ready=petCombineReady();
  sm.textContent=ready?(PET_SP[A.s].n+' + '+PET_SP[A.s].n+': '+ch+'% chance of a Class '+PET_CLS[A.c+1]+' '+PET_SP[A.s].n+'. On failure 1 of the 2 is destroyed. Cannot be undone.')
    :(PET_SP[A.s].n+' selected. Tap a second Class '+PET_CLS[A.c]+' '+PET_SP[A.s].n+((petsObj()[petComb.a]|0)>=2?' (or the same stack again)':'')+'. '+ch+'% chance of Class '+PET_CLS[A.c+1]+'.');
  d.appendChild(sm);info.appendChild(d);
  const w=document.createElement('div');w.className='bagact';
  const mk=(t,c,f,dis)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(c?' '+c:'');b.textContent=t;b.disabled=!!dis;b.addEventListener('click',f);w.appendChild(b)};
  mk('Combine','pri',doCombine,!ready);mk('Cancel','',()=>{petComb=null;renderBag()});info.appendChild(w);
}
/* Fry n Chicken pets (species 0) into n Fried Chicken potions (50% HP, 60 s cooldown, no summon needed) */
function fryChicken(n){
  const have=petsObj()['0:0']|0;n=Math.min(n|0,have,POT_MAX-P.pots.ck);
  if(n<=0){say(have>0?'Your bag cannot hold more Fried Chicken.':'No Chicken to fry.','#8d9aa2');return}
  petTake(0,0,n);P.pots.ck+=n;petValidate();
  if(!P.pet)netInfo(true);
  bagLog('Fried '+n+' Chicken \u2192 '+n+' Fried Chicken','#f0b25a');say('Fried '+n+' Chicken. Use Fried Chicken (Y) to heal 50% HP.','#f0b25a',4000);
  bagSel=null;save();renderBag();
}
function petBagActions(sel,info){
  const w=document.createElement('div');w.className='bagact';
  const mk=(t,c,f,dis)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(c?' '+c:'');b.textContent=t;b.disabled=!!dis;b.addEventListener('click',f);w.appendChild(b)};
  if(sel.egg){mk('Pet Nest','pri',()=>nestOpen('hatch'))}
  else if(sel.pet){
    const on=P.pet===sel.pet.key;
    mk(on?'Dismiss':'Summon',on?'':'pri',()=>on?petDismiss():petSummon(sel.pet.key));
    if(sel.pet.s===0){mk('Fry (\u2192 Fried Chicken)','pri',()=>fryChicken(1));if(sel.pet.n>1)mk('Fry all ('+sel.pet.n+')','',()=>fryChicken(sel.pet.n))}
    if(petCanCombine(sel.pet))mk('Pet Nest','',()=>nestOpen('combine',sel.pet.key))
  }
  if(w.children.length){info.appendChild(w);
    const cb=$('bagClose'),wd=cb&&cb.offsetWidth;if(wd)w.style.flexBasis='min('+wd+'px,55%)'; /* v5_242: same width as the Close button */
  }
}
/* how many OTHER special pets of the same class exist (so Combine is only enabled when a partner exists) */
function petPartners(p){let n=0;const o=petsObj();for(const k in o){if(k===p.key)continue;const q=petParse(k);if(q.s===p.s&&q.c===p.c)n+=o[k]}return n}
function petCombValidate(){if(!petComb)return;const o=petsObj();if(!(o[petComb.a]>0))petComb=null;else if(petComb.b&&!(o[petComb.b]>0))petComb.b=null}


/* ---------- PET ATTACK (v5_219) ----------
   The summoned pet fights for you (monsters only: nothing in town or in PvP mode). Each hit = your ATK (without the pet's own ATK bonus, so it does not snowball) x the pet's class %
   (PET_ATK_PCT, F..S) x the species factor f, once every iv seconds, on your target or the nearest monster within PET_RANGE of you. It goes through hitMonster, so accuracy, monster
   defence, level gap and kill credit work like your own hits. Spirit Summoners already have wolves, so their pet's attack is halved (PET_SUMMONER_K).
   Species: Tiger / Wolf fast melee | Dragon slow fire breath that also scorches up to 2 enemies near the target | Phoenix hit + burn | Fairy weak hit + heals you | Chicken weak peck. */
const PET_ATK_PCT=[6,9,13,18,24,31,40],PET_RANGE=320,PET_SUMMONER_K=.5,PET_DMG_K=1.2; /* v5_283 PET_DMG_K: every pet hit (and the Phoenix burn ticks, which are a share of the hit) does 20% more */
const PET_FIGHT=[
 {kind:'peck',f:.4,iv:1.5,col:'#f3e6c4'},   /* 0 Chicken */
 {kind:'fire',f:1.15,iv:2.2,col:'#ff7a22'},  /* 1 Dragon */
 {kind:'spark',f:.5,iv:1.5,col:'#ff9ad5',heal:[.5,.7,1,1.3,1.6,2,2.5],hiv:5},   /* 2 Fairy: heal = % of your max HP every hiv seconds while you are hurt, by class F..S */
 {kind:'burn',f:.9,iv:1.5,col:'#ffb02e'},    /* 3 Phoenix: 3 burn ticks of 25% of the hit */
 {kind:'claw',f:1,iv:1.2,col:'#ffb347'},     /* 4 Tiger */
 {kind:'bite',f:1,iv:1.2,col:'#aab7c4'}];    /* 5 Wolf */
const petHitDmg=()=>{ /* damage of one pet hit before the monster's own defence, 0 when there is no pet */
  if(!P.pet)return 0;const p=petParse(P.pet),F=PET_FIGHT[p.s];if(!F)return 0;
  const atk=atkVal()/(1+petPct('atk'));
  return atk*PET_ATK_PCT[p.s===0?0:p.c]/100*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K};
let petCd=0,petHc=0,petFightAt=-99,petAtkN=0,petTgt=null; /* petFightAt (v5_221): game time of the pet's last attack, drives the dragon's take-off / landing */
/* v5_281 MELEE PETS: Tiger (claw) and Wolf (bite) run up to the enemy, strike from right beside it, and stay there until it dies or is out of reach, then run back to you.
   PET_LUNGE = run speed (units/s), PET_STAND = gap between the enemy's edge and the pet, PET_HIT_REACH = how close it must be to land a hit, PET_CHASE = the enemy must be within this of YOU or the pet gives up. */
const PET_LUNGE=380,PET_STAND=16,PET_HIT_REACH=36,PET_CHASE=520;
const petIsMelee=F=>!!F&&(F.kind==='claw'||F.kind==='bite');
/* v5_283 WHEN YOU MOVE THE PET STOPS ATTACKING: petPlayerMoving(dt) is true while you are moving (and for PET_MOVE_HOLD s after, so it does not flicker between frames).
   Ranged pets simply hold their attack; Tiger / Wolf let go of their enemy and follow you (their cooldown keeps running). They attack again once you stand still. */
const PET_MOVE_HOLD=.4;let petMvT=0,petLx=null,petLy=null;
let petDashPrev=false;
function petPlayerMoving(dt){
  /* v5_380 A DODGE IS NOT WALKING AWAY: while you roll / dive (P.dashT, P.dg) and for the frame after it, the pet keeps fighting (no 'moving' flag, no hold time). Walking still stops it. */
  const dashing=P.dashT>0||P.dg>0;
  if(dashing||petDashPrev){petMvT=0;petLx=P.x;petLy=P.y;petDashPrev=dashing;return false}
  if(petLx!==null&&dt>0&&Math.hypot(P.x-petLx,P.y-petLy)>dt*12)petMvT=PET_MOVE_HOLD;else petMvT=Math.max(0,petMvT-dt);
  petLx=P.x;petLy=P.y;return petMvT>0;
}
const petTgtOk=m=>!!m&&!m.dead&&!m.pend&&!m.isPl&&dist(m.x,m.y,P.x,P.y)<PET_CHASE;
function petMeleeStep(f,m,dt){ /* v5_284 SMOOTH MELEE: the pet keeps ONE slot on a ring round the enemy (the side it came from, fixed per enemy) and moves its velocity smoothly toward it:
     ease-in (accelerates), ease-out (slows down on arrival, no sudden stop), follows a moving enemy without jitter, and only backs off (slowly) if the enemy walks into it. */
  const ox=f.x,oy=f.y,st=m.r+PET_STAND;
  if(f.mt!==m){f.mt=m;f.sa=Math.atan2(f.y-m.y,f.x-m.x)}
  if(f.mode!=='m'){f.mode='m';const q=Math.max(f.dt||.016,.001);f.ux=(f.vx||0)/q;f.uy=(f.vy||0)/q} /* carry the roaming speed over, no jump */
  const ad=Math.hypot(f.x-m.x,f.y-m.y),tx=m.x+Math.cos(f.sa)*st,ty=m.y+Math.sin(f.sa)*st,dx=tx-f.x,dy=ty-f.y,dd=Math.hypot(dx,dy);
  let sp=dd<5?0:Math.min(PET_LUNGE,dd*5);                 /* proportional approach: slows down as it gets close */
  if(ad<=st+2)sp=0;                                       /* already at its standing distance (or the enemy walked into it): it only ever closes in, it never moves away from the enemy */
  const vx=dd>.001?dx/dd*sp:0,vy=dd>.001?dy/dd*sp:0,k=Math.min(1,dt*9);
  f.ux+=(vx-f.ux)*k;f.uy+=(vy-f.uy)*k;
  let mx=f.ux*dt,my=f.uy*dt;const ml=Math.hypot(mx,my);if(ml>dd&&ml>0){mx*=dd/ml;my*=dd/ml}   /* never overshoot the slot */
  f.x+=mx;f.y+=my;f.spd=Math.hypot(f.ux,f.uy);
  f.wx=undefined;f.wait=0; /* roaming picks a fresh spot near you after the fight */
  f.vx=f.x-ox;f.vy=f.y-oy;f.dt=dt;const sv=Math.hypot(f.x-ox,f.y-oy)/Math.max(dt,.001);f.mv+=((sv>40?1:0)-f.mv)*Math.min(1,dt*10);
  f.ph=(f.ph||0)+dt*(2.5+f.mv*7);
  return f.mv>.05?Math.abs(Math.sin(f.ph))*7*f.mv+2:Math.sin(f.ph)*1.6+2.5;
}
function petFight(dt){
  if(P.pf)P.pf.tgt=null; /* melee target is set again below every frame it still applies */
  const moving=petPlayerMoving(dt);
  if(!P.pet||!P.pf||P.dead>0||inTown())return;
  const p=petParse(P.pet),F=PET_FIGHT[p.s];if(!F)return;
  const f=P.pf;petCd-=dt;
  if(petIsMelee(F)){
    if(pvpOnly()||moving)return; /* v5_283 you are moving: no target, the pet follows you instead (petStep) */
    let b=petTgtOk(P.target)?P.target:(petTgtOk(petTgt)&&!petTgt.dead?petTgt:null);
    if(!b){let bd=PET_RANGE;for(const m of mons){if(m.dead||m.pend)continue;const d=dist(m.x,m.y,P.x,P.y);if(d<bd){bd=d;b=m}}}
    if(!b)return;
    f.tgt=b;petTgt=b;
    if(petCd>0||dist(f.x,f.y,b.x,b.y)>b.r+PET_HIT_REACH)return; /* still running up to it, or recovering */
    petCd=F.iv;petFightAt=time;petAtkN++;
    const d=Math.max(1,Math.round(petHitDmg()*(.9+rnd()*.2)));if(hitMonster(b,d,false)>0)monHitFx(b,false,false,f.x,f.y); /* v5_380 the enemy recoils away from the pet */
    spark(b.x,b.y,F.col,8,150,.35,3);
    return;
  }
  if(F.heal){petHc-=dt;if(petHc<=0){petHc=F.hiv;const mh=maxHp();if(P.hp<mh*.95){const h=Math.max(1,Math.round(mh*F.heal[p.c]/100));P.hp=Math.min(mh,P.hp+h);pop(P.x,P.y-40,'+'+h,'#7dffb0',13);spark(f.x,f.y,'#ff9ad5',10,110,.5,3);ring(P.x,P.y,40,'#7dffb0')}}}
  if(petCd>0||pvpOnly()||moving)return; /* v5_283 no attacks while you are moving */
  let b=(P.target&&!P.target.isPl&&!P.target.dead&&!P.target.pend&&dist(P.target.x,P.target.y,P.x,P.y)<PET_RANGE)?P.target:null,bd=PET_RANGE;
  if(!b)for(const m of mons){if(m.dead||m.pend)continue;const d=dist(m.x,m.y,P.x,P.y);if(d<bd){bd=d;b=m}}
  if(!b)return;
  petCd=F.iv;petFightAt=time;petAtkN++;petTgt=b;
  const base=petHitDmg(),one=(m,mul)=>{const d=Math.max(1,Math.round(base*(mul||1)*(.9+rnd()*.2)));if(hitMonster(m,d,false)>0)monHitFx(m,false,false,f.x,f.y);return d};
  sigLine(f.x,f.y,b.x,b.y,F.col,6);spark(b.x,b.y,F.col,8,150,.35,3);
  const d=one(b);
  if(F.kind==='fire'){ /* breath also scorches up to 2 other enemies near the target */
    ring(b.x,b.y,90,F.col);let n=0;
    for(const m of mons){if(n>=2)break;if(m===b||m.dead||m.pend)continue;if(dist(m.x,m.y,b.x,b.y)<110){one(m,.6);spark(m.x,m.y,F.col,6,120,.3,3);n++}}
  }else if(F.kind==='burn'&&d>0){ /* 3 burn ticks (no accuracy roll) */
    const tick=Math.max(1,Math.round(base*.25));
    for(let j=1;j<=3;j++)delayed.push({t:.8*j,f:()=>{if(!b.dead&&!b.pend){hitMonster(b,tick,false,true);spark(b.x,b.y,'#ff5a2a',5,90,.3,2.6)}}});
  }
}
/* text for the bag panel: what this pet gives YOU (fixed by its species) and how it attacks */
function petInfoText(s,c){
  const g=PET_GF[c]*(s===0?PET_CHICKEN_K:1),st=PET_PAIR[s]||[],lbl={atk:'ATK',hp:'HP',def:'DEF',acc:'accuracy',eva:'evasion'};
  const gives=st.map(k=>'+'+(Math.round(PET_STAT_S[k]*g*10)/10)+(PET_FLAT[k]?(k==='eva'?'% ':' '):'% ')+lbl[k]).join(', ');
  const F=PET_FIGHT[s],pc=PET_ATK_PCT[s===0?0:c]*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K;
  const how=F.kind==='spark'?'weak sparks and heals you '+F.heal[c]+'% HP every '+F.hiv+' s when hurt':{peck:'weak pecks',fire:'fire breath that also scorches 2 nearby enemies',burn:'hits that also burn',claw:'fast claw strikes: it runs up to the enemy',bite:'fast bites: it runs up to the enemy'}[F.kind];
  return ' Gives you '+gives+'. It attacks for about '+(Math.round(pc*10)/10)+'% of your ATK every '+F.iv+' s ('+how+').';
}

/* ---------- summon: ONE pet follows beside you (any pet, common or special). Summoning another replaces it. Summoning does not use the pet up. ---------- */
function petValidate(){if(P.pet&&!(petsObj()[P.pet]>0)){P.pet=null;P.pf=null}}
function petLoad(k){return typeof k==='string'&&petsObj()[k]>0?k:null}
function petSummon(k){
  if(!(petsObj()[k]>0))return;const p=petParse(k),old=P.pet;
  P.pet=k;P.pf=null;P.hp=Math.min(P.hp,maxHp()); /* the pet's HP bonus changes max HP */
  say((old&&old!==k?'You swapped your pet. ':'')+(p.s===0?'Chicken':PET_SP[p.s].n+' (Class '+PET_CLS[p.c]+')')+' is now by your side.',petCol(p.s,p.c),5000);
  bagLog('Summoned '+petName(p.s,p.c).replace(/ \[Class (.)\]/,' (Class $1)'),petCol(p.s,p.c));save();netInfo(true);renderBag();
}
function petDismiss(){if(!P.pet)return;const p=petParse(P.pet);P.pet=null;P.pf=null;P.hp=Math.min(P.hp,maxHp());say('Pet dismissed.','#8d9aa2',3000);bagLog('Dismissed pet','#8d9aa2');save();netInfo(true);renderBag()}
/* sprite: the pet's icon on a canvas (class-coloured glow behind special pets). Used by the 2D view directly and by the 3D view as a billboard sprite. */
const PET_SPR={};
function petSprite(k){
  let e=PET_SPR[k];if(e)return e;
  const p=petParse(k),cv=document.createElement('canvas');cv.width=cv.height=128;
  e=PET_SPR[k]={cv,tex:null,ok:false};
  const g=cv.getContext('2d');
  if(p.s>0){const gr=g.createRadialGradient(64,70,8,64,70,62);gr.addColorStop(0,PET_CLS_COL[p.c]+'aa');gr.addColorStop(1,PET_CLS_COL[p.c]+'00');g.fillStyle=gr;g.fillRect(0,0,128,128)}
  const im=new Image();
  im.onload=()=>{g.drawImage(im,14,14,100,100);e.ok=true;if(e.tex)e.tex.needsUpdate=true};
  im.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(petIcon(p.s,p.c).replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" '));
  return e;
}
let petT=0;
/* v5_230 PET ROAMING: the pet no longer sits on a fixed spot beside you. It wanders: it picks a random spot between PET_ROAM_MIN and PET_ROAM_R (the target distance)
   from you, walks there at PET_WALK, pauses PET_PAUSE seconds, then picks the next one. When you move away and it is further than PET_ROAM_R it picks a new spot near you
   and catches up faster (up to PET_CATCH_MAX). Teleport (more than PET_SNAP away) snaps it next to you. Used for your pet and for other players' pets (peerPetStep).
   Tune PET_ROAM_R (how far it may wander), PET_ROAM_MIN, PET_WALK, PET_PAUSE, PET_CATCH_MAX. Returns the hop height. */
const PET_ROAM_R=170,PET_ROAM_MIN=45,PET_WALK=85,PET_CATCH_MAX=420,PET_PAUSE=[1.2,3.2],PET_SNAP=700;
function petRoamStep(f,px,py,dt,trail,face){
  const ox=f.x,oy=f.y,d=Math.hypot(f.x-px,f.y-py);
  if(f.mode==='m'){f.mode='r';f.spd=Math.hypot(f.ux||0,f.uy||0)}   /* leaving a fight: keep the running speed and slow down smoothly */
  if(trail){ /* v5_284 you are moving: the pet trails just behind / beside you instead of picking a random spot (maybe ahead of you), and its speed follows its distance to that spot */
    f.side=f.side||(Math.random()<.5?-1:1);
    const bx=-Math.cos(face),by=-Math.sin(face);
    f.wx=px+bx*80-by*f.side*42;f.wy=py+by*80+bx*f.side*42;f.wait=0;
    const dx=f.wx-f.x,dy=f.wy-f.y,dd=Math.hypot(dx,dy),want=dd<14?0:Math.min(PET_CATCH_MAX,Math.max(PET_WALK,dd*3.2));
    f.spd=f.spd||0;f.spd+=(want-f.spd)*Math.min(1,dt*7);
    const mvd=Math.min(f.spd*dt,dd);if(dd>.001){f.x+=dx/dd*mvd;f.y+=dy/dd*mvd}
    f.vx=f.x-ox;f.vy=f.y-oy;f.dt=dt;const sp=Math.hypot(f.x-ox,f.y-oy)/Math.max(dt,.001);f.mv+=((sp>40?1:0)-f.mv)*Math.min(1,dt*10);
    f.ph=(f.ph||0)+dt*(2.5+f.mv*7);
    return f.mv>.05?Math.abs(Math.sin(f.ph))*7*f.mv+2:Math.sin(f.ph)*1.6+2.5;
  }
  const pick=()=>{const a=Math.random()*6.2832,r=PET_ROAM_MIN+Math.random()*(PET_ROAM_R-PET_ROAM_MIN);f.wx=px+Math.cos(a)*r;f.wy=py+Math.sin(a)*r;f.wait=0};
  if(f.wx===undefined||Math.hypot(f.wx-px,f.wy-py)>PET_ROAM_R)pick();   /* no spot yet, or you walked off and the spot is now too far from you */
  if(f.wait>0&&d>PET_ROAM_R*1.15)f.wait=0;                              /* you left it behind: stop resting and follow */
  let want=0;
  if(f.wait>0){f.wait-=dt;if(f.wait<=0)pick()}
  else{
    const dx=f.wx-f.x,dy=f.wy-f.y,dd=Math.hypot(dx,dy);
    if(dd<10){f.wait=PET_PAUSE[0]+Math.random()*(PET_PAUSE[1]-PET_PAUSE[0])}   /* arrived: rest a moment */
    else want=d>PET_ROAM_R?Math.min(PET_CATCH_MAX,PET_WALK+(d-PET_ROAM_R)*8):PET_WALK;
    f.spd=f.spd||0;f.spd+=(want-f.spd)*Math.min(1,dt*6);
    const mvd=Math.min(f.spd*dt,dd);if(dd>.001){f.x+=dx/dd*mvd;f.y+=dy/dd*mvd}
  }
  if(want===0)f.spd=(f.spd||0)*Math.max(0,1-dt*8);   /* resting: slow to a stop */
  f.vx=f.x-ox;f.vy=f.y-oy;f.dt=dt;const sp=Math.hypot(f.x-ox,f.y-oy)/Math.max(dt,.001);f.mv+=((sp>40?1:0)-f.mv)*Math.min(1,dt*10);
  f.ph=(f.ph||0)+dt*(2.5+f.mv*7);
  return f.mv>.05?Math.abs(Math.sin(f.ph))*7*f.mv+2:Math.sin(f.ph)*1.6+2.5;
}
function petStep(is3){
  petValidate();if(!P.pet)return 0;
  const now=performance.now(),dt=Math.min(.1,petT?(now-petT)/1000:.016);petT=now;
  if(!P.pf||Math.hypot(P.pf.x-P.x,P.pf.y-P.y)>PET_SNAP)P.pf={x:P.x+54,y:P.y,mv:0};
  if(P.pf.tgt&&petTgtOk(P.pf.tgt))return petMeleeStep(P.pf,P.pf.tgt,dt); /* v5_281 Tiger / Wolf: go to the enemy */
  return petRoamStep(P.pf,P.x,P.y,dt,petMvT>0,P.face||0);
}
/* ---- 3D pet models (web/pets3d.js). Each view (world, bag, forge) owns its own rig; the model is rebuilt only when the summoned pet changes. ---- */
const PET_WORLD_K=1.15;
function petRigFor(h,sc,key){
  if(window.PET3D&&window.THREE&&!petRigFor.ok){try{PET3D.init(THREE,LOW);petRigFor.ok=1}catch(e){petRigFor.ok=-1}}
  if(h.pk!==key){
    if(h.pr){sc.remove(h.pr.root);try{h.pr.dispose()}catch(e){}h.pr=null}
    h.pk=key;
    if(key&&petRigFor.ok===1){try{const p=petParse(key);h.pr=PET3D.make(p.s,p.c);sc.add(h.pr.root)}catch(e){console.error('pet model',e);h.pr=null}}
  }
  return h.pr||null;
}
/* the summoned pet standing beside the avatar in the Bag / Forge preview (the avatar moves a little to the left to make room). Returns true if shown. */
function petPreview(V,t){
  petValidate();
  const rig=petRigFor(V,V.sc,P.pet);
  if(!rig)return false;
  rig.root.position.set(26,0,12);rig.root.rotation.y=-.6+Math.sin(t*.5)*.08;rig.root.scale.setScalar(1.25*Math.min(1,90/rig.h));   /* v5_223 big classes shrink to fit the preview */
  rig.anim(t,0);return true;
}
function petRender3(){
  const hop=petStep(true),T=T3;
  if(!P.pet){if(T.petSp)T.petSp.visible=false;if(T.pr)T.pr.root.visible=false;return}
  const rig=petRigFor(T,T.sc,P.pet),f=P.pf;
  if(rig){
    if(T.petSp)T.petSp.visible=false;
    const fighting=!inTown()&&P.dead<=0&&(combatT>0||time-petFightAt<4);
    let want=f.mv>.3&&Math.hypot(f.vx||0,f.vy||0)>.05?Math.atan2(f.vx,f.vy):Math.PI/2-P.face;
    if(fighting&&petTgt&&!petTgt.dead&&time-petFightAt<2.5)want=Math.atan2(petTgt.x-f.x,petTgt.y-f.y);
    if(f.tgt&&!f.tgt.dead&&Math.hypot(f.tgt.x-f.x,f.tgt.y-f.y)<f.tgt.r+PET_HIT_REACH+50)want=Math.atan2(f.tgt.x-f.x,f.tgt.y-f.y);   /* v5_284 right beside its enemy: face it (before, it turned to your facing until its first hit) */   /* v5_222 turn to face the enemy it is attacking */
    if(f.yaw===undefined)f.yaw=want;
    let d=want-f.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));f.yaw+=d*Math.min(1,(f.dt||.016)*(fighting?10:7));
    rig.root.visible=true;rig.root.scale.setScalar(PET_WORLD_K);
    rig.root.position.set(f.x-C,gh3(f.x,f.y),f.y-C);rig.root.rotation.y=f.yaw;
    rig.anim(time,f.mv,fighting,petFightAt,petAtkN);return;   /* v5_221 fighting = in combat or the pet attacked in the last 4 s: the dragon flies, otherwise it lands. v5_222 every pet plays its fight animation */   /* v5_221 fighting = in combat or the pet attacked in the last 4 s: the dragon flies, otherwise it lands */
  }
  /* fallback (pets3d.js missing or the model failed): billboard sprite of the icon */
  if(T.petKey!==P.pet||!T.petSp){
    if(T.petSp){T.sc.remove(T.petSp);T.petSp.material.dispose()}
    const e=petSprite(P.pet);if(!e.tex)e.tex=new THREE.CanvasTexture(e.cv);
    const m=new THREE.SpriteMaterial({map:e.tex,transparent:true,depthWrite:false});
    T.petSp=new THREE.Sprite(m);T.sc.add(T.petSp);T.petKey=P.pet;
  }
  const sp=T.petSp,sz=petParse(P.pet).s===0?38:50;
  sp.visible=true;sp.scale.set(sz,sz,1);sp.position.set(f.x-C,gh3(f.x,f.y)+sz*.46+hop,f.y-C);
}
function petDraw2D(){
  const hop=petStep(false);if(!P.pet||!P.pf)return;
  const e=petSprite(P.pet);if(!e.ok&&petParse(P.pet).s===0)return;
  const f=P.pf,x=f.x-cam.x,y=f.y-cam.y,sz=petParse(P.pet).s===0?36:46;
  ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(x,y+2,sz*.3,sz*.11,0,0,6.2832);ctx.fill();
  ctx.drawImage(e.cv,x-sz/2,y-sz*.9-hop,sz,sz);
}

/* ---------- OTHER PLAYERS' PETS (v5_201): each peer reports its summoned pet key (q.pet, from the server 'pt' field); it is drawn following that player. ---------- */
/* follower position for a peer (same roaming as your own pet, see petRoamStep) */
const peerPetLive=q=>!!(q.pr&&performance.now()-q.pr.t<1500);   /* v5_353 the owner's real pet position arrived in the last 1.5 s */
function peerPetStep(q,is3){
  if(!q.pet)return 0;
  const now=performance.now(),dt=Math.min(.1,q.pfT?(now-q.pfT)/1000:.016);q.pfT=now;
  if(peerPetLive(q)){ /* v5_353 PET SYNC: the pet is drawn where the OWNER's pet really is (their client sends it ~8 times a second, see the 'pp' fx message): it runs after enemies, trails them while they walk, rests where it rests. It glides to each new position. */
    const r=q.pr;if(!q.pf||Math.hypot(q.pf.x-r.x,q.pf.y-r.y)>PET_SNAP)q.pf={x:r.x,y:r.y,mv:0};
    const f=q.pf,ox=f.x,oy=f.y,dx=r.x-f.x,dy=r.y-f.y;
    if(Math.hypot(dx,dy)>350){f.x=r.x;f.y=r.y}else{const k=Math.min(1,dt*9);f.x+=dx*k;f.y+=dy*k}
    f.vx=f.x-ox;f.vy=f.y-oy;f.dt=dt;const sp=Math.hypot(f.vx,f.vy)/Math.max(dt,.001);f.mv=f.mv||0;f.mv+=((sp>40?1:0)-f.mv)*Math.min(1,dt*10);
    f.ph=(f.ph||0)+dt*(2.5+f.mv*7);
    return f.mv>.05?Math.abs(Math.sin(f.ph))*7*f.mv+2:Math.sin(f.ph)*1.6+2.5;
  }
  if(!q.pf||Math.hypot(q.pf.x-q.x,q.pf.y-q.y)>PET_SNAP)q.pf={x:q.x+54,y:q.y,mv:0};
  return petRoamStep(q.pf,q.x,q.y,dt);   /* no pet data from that player (old client / far away): the old local roaming */
}
/* 3D: list = the peers drawn this frame (rpl). Pets of peers that left, were dismissed or are out of range are removed. */
function peerPets3(list){
  const T=T3,map=T.rpt||(T.rpt=new Map()),seen=new Set();let pn=0;
  for(const q of list){
    if(!q.pet)continue;
    peerPetStep(q,true);
    let h=map.get(q);if(!h){h={};map.set(q,h)}
    const rig=petRigFor(h,T.sc,q.pet),f=q.pf;
    if(!rig||!f)continue;
    seen.add(q);
    const want=f.mv>.3&&Math.hypot(f.vx||0,f.vy||0)>.05?Math.atan2(f.vx,f.vy):(peerPetLive(q)&&q.pr.w!==undefined?q.pr.w:Math.PI/2-q.face);   /* v5_353 standing: face where the owner's pet faces (its enemy) */
    if(f.yaw===undefined)f.yaw=want;
    let d=want-f.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));f.yaw+=d*Math.min(1,(f.dt||.016)*7);
    rig.root.visible=true;rig.root.scale.setScalar(PET_WORLD_K);
    rig.root.position.set(f.x-C,gh3(f.x,f.y),f.y-C);rig.root.rotation.y=f.yaw;
    if(!peerPetLive(q)&&(q.swing>0||q.hurt>0))q.fightUntil=time+5;   /* v5_221 a peer is fighting while it swings / gets hurt (+5 s): its dragon flies */
    if(!peerPetLive(q)&&q.swing>.1&&time-(q.petAtkAt||-99)>1.2){q.petAtkAt=time;q.petAtkN=(q.petAtkN|0)+1}   /* v5_222 their pet strikes along with each of their swings (at most every 1.2 s) */
    {const ps=ALOD&&(LOW||T.al)?(PQ.lock?PQ.am:2)+(T.al>1?1:0):1;if(ps<2||(T.fr+pn++)%ps===0||time<(q.fightUntil||0))rig.anim(time,f.mv,time<(q.fightUntil||0),q.petAtkAt,q.petAtkN)}   /* v5_331 a peer's pet moves every 2nd frame on a weak device (its pose is a function of time); never while it fights */
  }
  for(const [q,h] of map)if(!seen.has(q)){
    if(h.pr){T.sc.remove(h.pr.root);try{h.pr.dispose()}catch(e){}h.pr=null}
    map.delete(q);
  }
}
/* 2D: draw a peer's pet (called from drawRemote) */
function peerPetDraw2D(q){
  const hop=peerPetStep(q,false);if(!q.pet||!q.pf)return;
  const e=petSprite(q.pet);if(!e.ok&&petParse(q.pet).s===0)return;
  const f=q.pf,x=f.x-cam.x,y=f.y-cam.y,sz=petParse(q.pet).s===0?36:46;
  ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(x,y+2,sz*.3,sz*.11,0,0,6.2832);ctx.fill();
  ctx.drawImage(e.cv,x-sz/2,y-sz*.9-hop,sz,sz);
}
/* ---------- PET NEST (v5_237, v5_239 multi-combine): one window for hatching eggs and combining pets (10 combines at once). Key U, Menu > Pet Nest, or the Pet Nest button in the bag. ----------
   Same rules as the bag (hatchRoll / EGG_SPECIAL_CHANCE / PET_UP / petAdd / petTake in 03_pets.js); the roll is made at once and saved, the animation only reveals it,
   so closing the window during the animation loses nothing. */
const NEST_ROWS=10;
let nestTab='hatch',nestBusy=false,nestRes=null,nestT=0,nestRows=[],nestOut=[],nestSnap=null;
const nestEl=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
const nestBtn=(t,c,f,dis)=>{const b=nestEl('button','btn'+(c?' '+c:''),t);b.type='button';b.disabled=!!dis;b.addEventListener('click',f);return b};
function nestInit(){nestRows=[];for(let i=0;i<NEST_ROWS;i++)nestRows.push({a:null,b:null});nestOut=[];nestSnap=null}
nestInit();
function nestOpen(tab,key){
  if(!started)return;
  clearTimeout(nestT);nestBusy=false;nestRes=null;nestInit();
  if(tab)nestTab=tab;
  $('nest').hidden=false;
  if(key&&nestTab==='combine'&&petsObj()[key]>0&&petCanCombine(petParse(key)))nestPick(key);
  nestRender();
}
function nestClose(){clearTimeout(nestT);nestBusy=false;nestRes=null;nestInit();const n=$('nest');if(n)n.hidden=true}
function nestRender(){
  const w=$('nest');if(!w||w.hidden)return;
  if(nestTab==='combine')nestValidate();
  w.classList.toggle('wide',nestTab==='combine');
  w.classList.toggle('hatchtab',nestTab==='hatch');   /* v5_272: hook for the compact landscape-phone hatch layout */
  $('nTabH').classList.toggle('on',nestTab==='hatch');$('nTabC').classList.toggle('on',nestTab==='combine');
  $('nestCnt').textContent='Eggs: '+P.eggs;
  const b=$('nestBody');b.textContent='';
  if(nestTab==='hatch')nestHatchUi(b);else nestCombUi(b);
}
/* ---- hatch tab ---- */
function nestHatchUi(b){
  /* v5_271: a special pet is shown IN the egg area: the egg glows gold while it shakes, then it bursts and the pet(s) pop out with rays + a pulsing glow */
  const spk=(nestRes&&nestRes.kind==='hatch'&&nestRes.got)?Object.keys(nestRes.got).filter(k=>petParse(k).s>0).sort():[];
  const rev=!nestBusy&&spk.length>0;
  const st=nestEl('div','nstage'+(rev?' spk':'')),eg=nestEl('div','negg'+(nestBusy?' shake':'')+(nestBusy&&spk.length?' spec':'')+(rev?' nrev':''));
  if(rev){
    eg.appendChild(nestEl('i','nrays'));
    for(const k of spk){const p=petParse(k),pe=nestEl('div','nrvp');pe.title=PET_SP[p.s].n;pe.innerHTML=petIcon(p.s,0);eg.appendChild(pe)}
    for(let i=0;i<6;i++){const d=nestEl('u','nspk');d.style.setProperty('--a',(i*60+20)+'deg');eg.appendChild(d)}
  }else eg.innerHTML=ICONS.egg();
  st.appendChild(eg);
  if(rev){const t=nestEl('b','ncount nspt','\u2605 '+spk.map(k=>PET_SP[petParse(k).s].n+(nestRes.got[k]>1?' \u00d7'+nestRes.got[k]:'')).join(', ')+' hatched! \u2605');st.appendChild(t)}
  else st.appendChild(nestEl('b','ncount',P.eggs>0?'Pet Egg \u00d7'+P.eggs:'No Pet Eggs'));
  st.appendChild(nestEl('small','',P.eggs>0?EGG_SPECIAL_CHANCE+'% special pet (Dragon, Fairy, Phoenix, Tiger or Wolf, Class F) \u00b7 '+(100-EGG_SPECIAL_CHANCE)+'% Chicken':'World bosses drop Pet Eggs.'));
  b.appendChild(st);
  /* v5_250: one permanent slot per species (Chicken + 5 specials), each showing how many the last hatch gave (0 when none) */
  const r=nestEl('div','nres'),R=(nestRes&&nestRes.kind==='hatch'&&!nestBusy)?nestRes:null;
  if(R&&!R.done)r.appendChild(nestEl('div','nline bad','Your bag is full. Make room to hatch this egg.'));
  else r.appendChild(nestEl('div','nline',R?'Hatched '+R.done+' egg'+(R.done>1?'s':'')+':':'\u00a0'));
  const row=nestEl('div','nlist n6');
  for(let s=0;s<PET_SP.length;s++){
    const n=R&&R.got?(R.got[petKey(s,0)]|0):0,it=nestEl('div','nit n6i'+(s>0?' sp':'')+(n?' on':'')+(n&&s>0?' hot':'')),sl=nestEl('div','bslot nsl '+PET_CLS_SLOT[0]);
    sl.innerHTML=petIcon(s,0);it.appendChild(sl);
    const nm=nestEl('span','nnm',s===0?'Chicken':PET_SP[s].n);nm.style.color=s===0?'#c4cdd2':'#ffe14a';it.appendChild(nm);
    it.appendChild(nestEl('b','ncn','\u00d7'+n));row.appendChild(it);
  }
  r.appendChild(row);
  if(R&&R.done&&R.full)r.appendChild(nestEl('div','nline bad','Your bag is full: the other eggs were kept. Make room to hatch them.'));
  b.appendChild(r);
  const bt=nestEl('div','nbtns');
  bt.appendChild(nestBtn('Hatch','pri',()=>nestHatch(1),P.eggs<1||nestBusy));
  if(P.eggs>1)bt.appendChild(nestBtn('Hatch all ('+P.eggs+')','',()=>nestHatch(P.eggs),nestBusy));
  b.appendChild(bt);
}
function nestHatch(n){
  if(nestBusy)return;
  n=Math.min(n|0,P.eggs);if(n<=0)return;
  const got={};let done=0,full=false;
  for(let i=0;i<n;i++){
    const s=hatchRoll(),k=petKey(s,0),isNew=!(petsObj()[k]>0),freed=P.eggs===1;
    if(isNew&&!got[k]&&bagCount()>=BAG_CAP&&!freed){full=true;break}
    P.eggs--;petAdd(s,0,1);got[k]=(got[k]||0)+1;done++;
  }
  nestRes={kind:'hatch',done,got,full};
  if(!done){nestRender();return}
  const keys=Object.keys(got),sp=keys.filter(k=>petParse(k).s>0);
  if(done===1){const p=petParse(keys[0]);
    if(p.s>0){say('The egg hatched a '+PET_SP[p.s].n+'! (Class F)','#ffe14a',8000);pop(P.x,P.y-60,'\u2605 '+PET_SP[p.s].n+'!','#ffe14a',18);spark(P.x,P.y-20,'#ffe14a',24,200,.8,3)}
    else say('The egg hatched a Chicken.','#c4cdd2',4000);
  }else{
    const parts=keys.sort().map(k=>got[k]+' '+PET_SP[petParse(k).s].n+(got[k]>1?'s':''));
    say('Hatched '+done+' eggs: '+parts.join(', ')+'.',sp.length?'#ffe14a':'#c4cdd2',8000);
    if(sp.length){pop(P.x,P.y-60,'\u2605 Special pet!','#ffe14a',18);spark(P.x,P.y-20,'#ffe14a',24,200,.8,3)}
  }
  {const hs=keys.reduce((t,k)=>t+(petParse(k).s>0?got[k]:0),0),a=qAny(),st=a&&qStep(a);qCount('hatch',st&&st.sp?hs:done)} /* v5_412 the Pet Nest's own hatching now counts for 'hatch' quests (only the unused bag path did) */
  bagLog('Hatched '+done+' egg'+(done>1?'s':'')+(sp.length?' \u2014 special pet!':''),sp.length?'#ffe14a':'#c4cdd2');
  save();if(!$('bag').hidden)renderBag();
  nestBusy=true;nestRender();
  clearTimeout(nestT);nestT=setTimeout(()=>{nestBusy=false;if(sp.length)SFX('levelup');nestRender()},950);
}
/* ---- combine tab: up to 10 combines at once. Left = your pets, right = 10 slots (pet + pet -> next class). Tap a pet to put it in the first slot that fits. ---- */
const nestUsed=rows=>{const u={};for(const r of rows){if(r.a)u[r.a]=(u[r.a]||0)+1;if(r.b)u[r.b]=(u[r.b]||0)+1}return u};
const nestAvail=k=>(petsObj()[k]|0)-(nestUsed(nestRows)[k]|0);
const nestSame=(x,y)=>{const A=petParse(x),B=petParse(y);return A.s===B.s&&A.c===B.c};
const nestRowReady=r=>!!(r.a&&r.b&&nestSame(r.a,r.b)&&petCanCombine(petParse(r.a)));
function nestValidate(){ /* pets that are gone (or used up elsewhere) leave their slots */
  const o=petsObj();
  for(const r of nestRows){if(r.b&&!(o[r.b]>0))r.b=null;if(r.a&&!(o[r.a]>0)){r.a=r.b;r.b=null}}
  const u=nestUsed(nestRows);
  for(let i=NEST_ROWS-1;i>=0;i--){const r=nestRows[i];
    if(r.b&&u[r.b]>(o[r.b]|0)){u[r.b]--;r.b=null}
    if(r.a&&u[r.a]>(o[r.a]|0)){u[r.a]--;r.a=r.b;r.b=null}}
}
function nestPick(k){
  if(nestBusy||nestAvail(k)<=0)return;
  nestOut=[];
  let r=nestRows.find(x=>x.a&&!x.b&&nestSame(x.a,k));   /* finish a half-filled slot of the same pet class first */
  if(r)r.b=k;
  else{r=nestRows.find(x=>!x.a);if(r)r.a=k;else say('All '+NEST_ROWS+' combine slots are full.','#8d9aa2',3000)}
  nestRender();
}
function nestUnpick(i,which){
  if(nestBusy)return;nestOut=[];
  const r=nestRows[i];if(which==='b')r.b=null;else{r.a=r.b;r.b=null}
  nestRender();
}
const nestSorted=asc=>{const o=petsObj();return Object.keys(o).filter(k=>o[k]>0&&petCanCombine(petParse(k))).sort((x,y)=>{const a=petParse(x),c=petParse(y);return (asc?a.c-c.c:c.c-a.c)||a.s-c.s})};
function nestAuto(){ /* fill the free slots with pairs, lowest class first */
  if(nestBusy)return;nestOut=[];
  const o=petsObj(),u=nestUsed(nestRows);
  for(const k of nestSorted(true)){
    let av=(o[k]|0)-(u[k]||0);
    /* v5_244: only complete pairs go into the slots (a single pet is never placed alone) */
    const half=nestRows.find(x=>x.a&&!x.b&&nestSame(x.a,k));
    if(half&&av>=1){half.b=k;av--;u[k]=(u[k]||0)+1}   /* finish a half-filled slot the player started */
    while(av>=2){
      const free=nestRows.find(x=>!x.a);if(!free)break;
      free.a=k;free.b=k;av-=2;u[k]=(u[k]||0)+2;
    }
  }
  nestRender();
}
function nestCombUi(b){
  const o=petsObj(),rows=nestBusy&&nestSnap?nestSnap:nestRows,busy=nestBusy,ready=rows.filter(nestRowReady).length;
  const wrap=nestEl('div','ncomb'),L=nestEl('div','nleft'),R=nestEl('div','nright');
  /* left: all combinable pets */
  L.appendChild(nestEl('div','nhd','Your pets'));
  const ks=nestSorted(false);
  if(!ks.length)L.appendChild(nestEl('div','nline','No pets to combine yet. Hatch eggs to get special pets (Class F). Chickens cannot be combined.'));
  else{
    const g=nestEl('div','ngrid');
    for(const k of ks){
      const p=petParse(k),av=nestAvail(k),s=nestEl('button','bslot '+PET_CLS_SLOT[p.c]+(av<=0?' dim':''));
      s.type='button';s.title=petName(p.s,p.c)+' \u00d7'+av;s.innerHTML=petIcon(p.s,p.c);
      s.appendChild(nestEl('span','q',PET_CLS[p.c]+(av>1?' \u00d7'+av:'')));
      s.addEventListener('click',()=>nestPick(k));g.appendChild(s);
    }
    L.appendChild(g);
  }
  /* right: 10 combine slots */
  R.appendChild(nestEl('div','nhd','Combine slots ('+ready+' ready)'));
  const list=nestEl('div','nrows');
  for(let i=0;i<NEST_ROWS;i++){
    const r=rows[i],rd=nestRowReady(r),res=!busy?nestOut[i]:null;
    const d=nestEl('div','nrw'+(rd?' rdy':'')+(busy&&rd?' merge':''));
    d.appendChild(nestEl('span','nno',String(i+1)));
    const slot=(k,cls,fn)=>{
      const e=nestEl('button','bslot nslot '+cls);e.type='button';
      if(k){const p=petParse(k);e.className+=' '+PET_CLS_SLOT[p.c];e.innerHTML=petIcon(p.s,p.c);e.title=petName(p.s,p.c)+' (tap to remove)';e.addEventListener('click',fn)}
      else{e.className+=' empty';e.disabled=true}
      return e};
    d.appendChild(slot(r.a,'a',()=>nestUnpick(i,'a')));d.appendChild(nestEl('span','nop','+'));
    d.appendChild(slot(r.b,'b',()=>nestUnpick(i,'b')));d.appendChild(nestEl('span','nop','\u2192'));
    const out=nestEl('div','bslot nslot nout');
    if(res&&res.ok){out.className+=' '+PET_CLS_SLOT[res.c]+' won';out.innerHTML=petIcon(res.s,res.c);out.title='Success: '+petName(res.s,res.c)}
    else if(res){out.className+=' lost';out.textContent='\u2717';out.title='Failed: a '+petName(res.s,res.c)+' was destroyed'}
    else if(r.a){const A=petParse(r.a);out.className+=' '+PET_CLS_SLOT[A.c+1]+' ghost';out.innerHTML=petIcon(A.s,A.c+1)}
    else{out.className+=' empty'}
    d.appendChild(out);
    const lb=nestEl('span','nch',res?(res.ok?'OK':'Lost'):(r.a?PET_UP[petParse(r.a).c]+'%':''));
    if(res)lb.style.color=res.ok?PET_CLS_COL[res.c]:'#ff8a7a';
    d.appendChild(lb);list.appendChild(d);
  }
  R.appendChild(list);
  const done=!busy?nestOut.filter(Boolean):[];
  if(done.length){const w=done.filter(x=>x.ok).length;R.appendChild(nestEl('div','nline '+(w?'good':'bad'),w+' success'+(w===1?'':'es')+', '+(done.length-w)+' failed ('+(done.length-w)+' pet'+(done.length-w===1?'':'s')+' lost)'))}
  wrap.appendChild(L);wrap.appendChild(R);b.appendChild(wrap);
  const bt=nestEl('div','nbtns');
  bt.appendChild(nestBtn('Combine all ('+ready+')','pri',nestCombineAll,!ready||busy));
  bt.appendChild(nestBtn('Auto fill','',nestAuto,busy||!ks.length));
  bt.appendChild(nestBtn('Clear all','',()=>{nestOut=[];nestRows.forEach(r=>{r.a=r.b=null});nestRender()},busy||(!nestRows.some(r=>r.a)&&!nestOut.length)));
  b.appendChild(bt);
}
function nestCombineAll(){
  if(nestBusy)return;
  const rows=nestRows.map(r=>({a:r.a,b:r.b}));
  if(!rows.some(nestRowReady))return;
  const o=petsObj(),out=[],names={};let ok=0,bad=0,top=-1,topS=0;
  for(let i=0;i<rows.length;i++){
    const r=rows[i];if(!nestRowReady(r))continue;
    const A=petParse(r.a),B=petParse(r.b),c=A.c,ch=PET_UP[c],s=A.s;
    if(r.a===r.b?(o[r.a]|0)<2:!(o[r.a]>0&&o[r.b]>0))continue;   /* safety: the pets are no longer there */
    if(rnd()*100<ch){
      petTake(A.s,c,1);petTake(B.s,c,1);petAdd(s,c+1,1);ok++;
      out[i]={ok:1,s,c:c+1,ch};const nm=PET_SP[s].n+' [Class '+PET_CLS[c+1]+']';names[nm]=(names[nm]||0)+1;
      if(c+1>top){top=c+1;topS=s}
      bagLog('Combined \u2192 '+PET_SP[s].n+' Class '+PET_CLS[c+1],PET_CLS_COL[c+1]);
    }else{
      const lose=rnd()<.5?A:B;petTake(lose.s,c,1);bad++;
      out[i]={ok:0,s:lose.s,c,ch};
      bagLog('Combine failed: lost '+PET_SP[lose.s].n+' Class '+PET_CLS[c],'#ff8a7a');
    }
  }
  if(ok+bad===0)return;
  const got=Object.keys(names).map(n=>n+(names[n]>1?' \u00d7'+names[n]:'')).join(', ');
  say((ok+bad===1?(ok?'Combine success! ':'Combine failed. '):'Combined '+(ok+bad)+' pairs: '+ok+' success'+(ok===1?'':'es')+', '+bad+' failed. ')+(ok?'You got '+got+'.':'')+(bad?(ok?' ':'')+bad+' pet'+(bad>1?'s were':' was')+' destroyed.':''),ok?PET_CLS_COL[top]:'#ff8a7a',9000);
  if(ok){pop(P.x,P.y-60,'\u2605 Class '+PET_CLS[top]+' '+PET_SP[topS].n,PET_CLS_COL[top],18);spark(P.x,P.y-20,PET_CLS_COL[top],34,220,.9,3.2)}
  nestSnap=rows;                                   /* what the slots looked like, for the merge animation */
  for(let i=0;i<rows.length;i++)if(out[i]){nestRows[i]={a:null,b:null}}
  nestOut=out;petValidate();save();if(!$('bag').hidden)renderBag();
  nestBusy=true;nestRender();
  clearTimeout(nestT);nestT=setTimeout(()=>{nestBusy=false;nestSnap=null;if(ok)SFX('levelup');nestRender()},1000);
}
$('nTabH').addEventListener('click',()=>{if(nestBusy)return;nestTab='hatch';nestRes=null;nestRender()});
$('nTabC').addEventListener('click',()=>{if(nestBusy)return;nestTab='combine';nestRes=null;nestOut=[];nestRender()});
$('nestClose').addEventListener('click',nestClose);
$('nest').addEventListener('click',e=>{if(e.target===$('nest'))nestClose()});
$('bNest').addEventListener('click',()=>{if(started){$('menu').hidden=true;nestOpen()}});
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
   When a step is complete the NPC named in `to` ('ren' | 'hua') takes it (hand-in button); an optional cost {ore,coins} is paid there (the forge / the toll).
   The LAST step's hand-in finishes the quest: reward, next world opens, title.
   State: P.q = {d:{worldNo:1}, a:{w,st,tk,fr,sg}|null, t:0|1}, saved as "q" (client side like every other rule here).
     a.st = number of the step in progress (1-based)   a.tk = counter (collect)   a.fr = bit mask (frags / scout)   a.sg = 1 boss slain   P.q.t = a title was earned
   Quest items are counters (no bag slots, cannot be traded or sold). Drops are credited by rewardKill(), so everyone who hit the monster gets them. */
const QUEST_STRICT=false,QV=2;
const QCNT={collect:1,mine:1,egg:1,hatch:1,hunt:1}; /* v5_394 kinds that count up in a.tk */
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
  {k:'boss',boss:3,item:'Emperor’s Sigil',to:'ren',done:[['Hero','“The Hollow Emperor has fallen. I have his sigil.”'],['Gatewarden Ren','“Then the seal is broken, hero. The way to {next} is open. Walk through the gate whenever you are ready.”']],say:'The key is forged. Cross to the far rim and slay <b>{boss}</b>. A party of up to four is wise.'}]});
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
 steps:[
  {k:'scout',zones:[1,3,5],to:'ren',say:'The first heaven is humility: walk {zones} and see how small you are.'},
  {k:'frags',bosses:[0,1,2],noun:'sigils',items:['Cloudfang Pearl','Warden’s Lantern','Colossus Heart'],to:'hua',cost:qc(5,1,1),make:'Heaven Key',verb:'Forge',say:'The second heaven is strength. Win a sigil from each guardian ({bosses}) and Mei will forge them into a key.'},
  {k:'collect',mons:[6,7],n:35,to:'ren',say:'The third heaven is endurance. Slay <b>{n}</b> of the {mons} ({zones}) without stopping to rest on your laurels.'},
  {k:'boss',boss:3,item:'Eternal Seal',to:'ren',say:'The last heaven is the Emperor himself: <b>{boss}</b>. Bring me his seal.'}]});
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
const qNm=(d,k)=>k==='ren'?d.giver:d.smith;
function qStepDone(s,a){switch(s.k){case 'collect':case 'mine':case 'egg':case 'hatch':return a.tk>=s.n;case 'hunt':return a.tk>=s.n&&(a.tk2|0)>=s.m;case 'frags':case 'scout':return qBits(a.fr)>=qNeed(s);case 'boss':return !!a.sg;case 'pet':case 'forge':case 'gear':{if(a.dv)return true;const l=qLive(s);return l[0]>=l[1]}default:return true}}
const qTitle=()=>{let t='';for(let w=1;w<=QLAST+1;w++){const d=QDEF[w],sd=SDEF[w];if(d&&qDone(w))t=d.title;else if(sd&&qChainDone(w))t=sd.title}return t}; /* v5_392 chapter titles count too */
function qSave(){const q=qs();return {v:QV,w3:1,w4:1,d:q.d,a:q.a,t:q.t,s:q.s,si:q.si}}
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
    if(o.d&&typeof o.d==='object')for(const k in o.d){const w=k|0;if(QDEF[w]&&o.d[k])q.d[w]=1}
    if(o.s&&typeof o.s==='object')for(const k in o.s){const w=k|0;if(SDEF[w])q.s[w]=clamp(o.s[k]|0,0,SDEF[w].q.length)} /* v5_392 story quests finished per world */
    if(Array.isArray(o.si)){const kn=new Set();for(const w in SDEF)for(const d of SDEF[w].q)kn.add(d.item);q.si=o.si.filter(x=>typeof x==='string'&&kn.has(x)).slice(0,200)} /* v5_412 only items a story quest still gives */
    if(o.a&&typeof o.a==='object'){
      const w=o.a.w|0,sq=o.a.sq|0,d=sq?(SDEF[w]&&SDEF[w].q[sq-1]):QDEF[w];
      if(d&&!(sq?(q.s[w]|0)>=sq:q.d[w])&&(sq||qChainDoneIn(q,w))){
        let st=o.a.st|0,sg=o.a.sg?1:0;
        if(!sq&&o.v!==QV&&w===1&&st===4){st=3;sg=1} /* v5_384 saves: stage 4 = Emperor's Sigil in hand = the last step done */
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
  if(m.boss&&(s.k==='frags'?qBosses(d,s).includes(m.name):s.k==='boss'&&m.name===W[d.w].b[s.boss][0])&&m.lvl<d.minLv){ /* v5_401 a quest boss must be at least the quest's level (random-wave bosses come in every level of the world) */
    if(!(s.k==='frags'&&(a.fr&(1<<qBosses(d,s).indexOf(m.name))))&&!(s.k==='boss'&&a.sg))say(m.name+' (Lv '+m.lvl+') is too weak for this quest. Find one of Lv '+d.minLv+' or higher.','#ff9a6a',6000);
    return;
  }
  if(s.k==='collect'&&!m.boss&&a.tk<s.n&&qMons(d,s).includes(m.name)){
    if(s.item){
      if(rnd()>=(s.p||1))return;
      a.tk++;qGot('+1 '+s.item+' ('+a.tk+'/'+s.n+')');
    }else{a.tk++;pop(P.x,P.y-46,a.tk+'/'+s.n,'#9fe8c8',12)}
    if(a.tk>=s.n)say((s.item?'That is enough '+qPlu(s.item)+'. ':'That is enough. ')+'Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#e3b559',7000);
  }else if(s.k==='hunt'&&!m.boss&&qMons(d,s).includes(m.name)&&(a.tk<s.n||(a.tk2|0)<s.m)){ /* v5_398 kill n AND collect m drops: kills count up to n, the item drops (chance p) until m are in hand */
    if(a.tk<s.n){a.tk++;pop(P.x,P.y-46,a.tk+'/'+s.n,'#9fe8c8',12)}
    if((a.tk2|0)<s.m&&rnd()<(s.p||.6)){a.tk2=(a.tk2|0)+1;qGot('+1 '+s.item+' ('+a.tk2+'/'+s.m+')')}
    if(qStepDone(s,a))say('That is enough. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#e3b559',7000);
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
/* v5_402 a random boss wave never brings a quest boss below the quest's level: the lowest level a boss of type bi may spawn at while this world's quest hunts it (0 = no limit) */
function qBossMin(bi){
  const a=qAny();if(!a||a.w!==curWorld)return 0;
  const d=qDef(a),s=qStep(a);if(!s)return 0;
  const hit=s.k==='boss'?(s.boss===bi&&!a.sg):s.k==='frags'?(s.bosses.includes(bi)&&!(a.fr&(1<<s.bosses.indexOf(bi)))):false;
  return hit?Math.min(d.minLv,W[curWorld].hi):0;
}
/* v5_394 counters of the new kinds: qCount('mine'|'egg'|'hatch', n) from the mining code, giveEgg and hatchEggs. Mining and egg catching count in the quest's world only. */
function qCount(kind,n){
  const a=qAny();if(!a||P.dead>0)return;
  if((kind==='mine'||kind==='egg')&&curWorld!==a.w)return;
  const d=qDef(a),s=qStep(a);if(!s||s.k!==kind||a.tk>=s.n||!(n>0))return;
  a.tk=Math.min(s.n,a.tk+n);
  qGot(({mine:'Ore veins mined',egg:'Pet Eggs caught',hatch:'Eggs hatched'})[kind]+' '+a.tk+'/'+s.n);
  if(a.tk>=s.n)say('That is enough. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#e3b559',7000);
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
      if(qStepDone(s,a)&&was)say('Task complete. Report to '+qNm(d,s.to)+' in the hub of '+W[d.w].n+'.','#e3b559',7000);
      qHud();if(QUI&&!QUI.el.hidden)qRender()}
    return;
  }
  if(curWorld!==a.w||s.k!=='scout')return;
  const zi=zoneIdxAt(P.x,P.y),i=s.zones.indexOf(zi);
  if(i<0||(a.fr&(1<<i)))return;
  a.fr|=1<<i;qGot('Scouted '+W[d.w].z[zi]+' ('+qBits(a.fr)+'/'+qNeed(s)+')');
  if(qBits(a.fr)>=qNeed(s))say('Scouting done. Report to '+qNm(d,s.to)+'.','#e3b559',7000);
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
  let el=$('qTrack');
  if(!el){el=document.createElement('div');el.id='qTrack';el.className='tx';el.title='Quest log (J)';
    el.style.cssText='position:absolute;left:calc(10*var(--u));top:calc(118*var(--u));width:calc(214*var(--u));font:600 calc(10.5*var(--u)) var(--body,sans-serif);color:#e3b559;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:auto;cursor:pointer;text-shadow:0 1px 2px #000';
    el.addEventListener('click',()=>qOpenDlg(null));hud.appendChild(el)}
  const t=qObjective();el.hidden=!t;el.textContent=t?'◆ '+t:'';
  let tg=$('qTag');const row=$('ttl'),ti=qTitle(); /* v5_415 the quest title chip joins the realm chip under the hero's name */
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
    s.bosses.forEach((b,j)=>out.push([s.items[j]+' · '+W[d.w].b[b][0]+' (Lv '+d.minLv+'+)',past||(cur&&!!(a.fr&(1<<j))),past?'used':(cur&&(a.fr&(1<<j)))?'held':'—']))
  }else if(s.k==='boss')out.push([s.item+' · '+W[d.w].b[s.boss][0]+' (Lv '+d.minLv+'+)',past||(cur&&!!a.sg),past?'done':(cur&&a.sg)?'held':'—']);
  else if(s.k==='scout')s.zones.forEach((z,j)=>out.push(['Scout '+W[d.w].z[z],past||(cur&&!!(a.fr&(1<<j))),past?'done':(cur&&(a.fr&(1<<j)))?'seen':'—']));
  else if(s.k==='hunt'){const dn=past||(cur&&qStepDone(s,a));out.push(['Kill '+qList(qMons(d,s)),past||(cur&&a.tk>=s.n),past?'done':cur?a.tk+'/'+s.n:'0/'+s.n]);out.push(['Collect '+qPlu(s.item),past||(cur&&(a.tk2|0)>=s.m),past?'done':cur?(a.tk2|0)+'/'+s.m:'0/'+s.m])}
  else if(s.k==='mine'||s.k==='egg'||s.k==='hatch')out.push([({mine:'Mine ore veins',egg:'Catch Pet Eggs (boss drops)',hatch:s.sp?'Hatch special pets':'Hatch eggs in the Pet Nest'})[s.k],past,past?'done':cur?a.tk+'/'+s.n:'0/'+s.n]);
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
const QCOL={done:'#8ff0c4',on:'#e3b559',lock:'#6f7a80'};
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
const QIC_SCROLL=qSvgIc('<rect x="14" y="8" width="36" height="48" rx="4" fill="#f1e4c3" stroke="#8a5a2b" stroke-width="2"/><path d="M22 20h20M22 29h20M22 38h14" stroke="#8a5a2b" stroke-width="3" stroke-linecap="round"/>'); /* story item */
const QIC_TITLE=qSvgIc('<path d="M20 6h24v22c0 8-6 13-12 15-6-2-12-7-12-15z" fill="#e3b559" stroke="#7a5a10" stroke-width="2.5"/><path d="M32 12l3.5 7 7.5 1-5.5 5 1.5 7.5-7-4-7 4 1.5-7.5-5.5-5 7.5-1z" fill="#fff6d6"/><rect x="26" y="46" width="12" height="6" fill="#b3302c"/><rect x="20" y="52" width="24" height="6" rx="2" fill="#8a5a2b"/>'); /* title */
const QIC_GATE=qSvgIc('<path d="M10 58V26a22 22 0 0 1 44 0v32z" fill="#4a3a6a" stroke="#d2b4ff" stroke-width="3"/><path d="M20 58V28a12 12 0 0 1 24 0v30z" fill="#9a7be0" fill-opacity=".8"/><circle cx="32" cy="38" r="4" fill="#fff6d6"/>'); /* opens a world */
function qRewList(d){ /* [icon svg, count text, hover text, box class (same colours as the bag slots)] */
  const p=qRewPots(d),gr=(d.sq&&d.last)?2:1,ic=k=>ICONS[k]();
  const r=[[ic('coin'),qK(d.rCoins),d.rCoins.toLocaleString()+' coins','leg'],[ic('ore'),qK(d.rOre),d.rOre.toLocaleString()+' darksteel ore','leg']];
  if(d.sq&&d.item)r.push([QIC_SCROLL,'','story item: '+d.item,'pa']);
  r.push([ICONS.blade(RAR[gr].c),'1','1 piece of World '+d.w+' gear ('+RAR[gr].n+' or better)',RAR[gr].cls||'rare']);
  r.push([ICONS.egg(),'1','1 Pet Egg','pu']);
  r.push([ic('hp'),String(p.hp),p.hp+' Health Potions','epic']);
  r.push([ic('qi'),String(p.qi),p.qi+' Mana Potions','']);
  r.push([ic('ck'),String(p.ck),p.ck+' Fried Chicken','epic']);
  const xp=Math.round((d.sq?(d.last?.2:.05):.5)*100);r.push([QIC_STAR,xp+'%',xp+'% of the exp for your next level','leg']);
  if(d.sq&&d.last)r.push([QIC_TITLE,'','chapter title: '+d.title,'pa']);else if(!d.sq)r.push([QIC_TITLE,'','title: '+d.title,'pa']);
  if(!d.sq&&W[d.next])r.push([QIC_GATE,'','opens '+W[d.next].n,'pu']);
  return r}
const qRewards=d=>qRewList(d).map(r=>r[2]); /* what handing in this quest pays, as short texts (keep equal to qCompleteStory / qComplete) */
const qK=n=>n>=1e6?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n>=1e4?(n/1e3).toFixed(n>=1e5?0:1).replace(/\.0$/,'')+'K':String(n); /* short count for the small boxes */
const qEsc=t=>String(t).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;');
function qRewHtml(d){ /* small bag-style boxes (class bslot): coloured box, icon, count bottom right; the title attribute is the hover text */
  return '<span style="display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center;vertical-align:middle">'+qRewList(d).map(r=>
    '<span class="bslot '+r[3]+'" title="'+qEsc(r[2])+'" aria-label="'+qEsc(r[2])+'" role="img" style="display:inline-block;width:22px;height:22px;aspect-ratio:auto;border-radius:5px;cursor:help;vertical-align:middle">'
    +r[0]+(r[1]?'<span class="q" style="font-size:8px;line-height:8px;font-weight:700;color:#fff;right:1px;bottom:0">'+qEsc(r[1])+'</span>':'')+'</span>').join('')+'</span>'}
const qLogOpen={}; /* v5_414 which worlds / quests the player expanded in the quest log (kept while the log is re-drawn) */
function qLogBody(d,k,cur,act){ /* the storyline and the conversations of one quest that the hero has already had */
  const box=document.createElement('div');box.style.cssText='margin:2px 0 8px 16px;padding:4px 10px;border-left:2px solid '+QCOL[k]+';font-size:12px;line-height:1.45;color:#d9d2bd';
  const add=h=>{const e=document.createElement('div');e.style.margin='0 0 6px';e.innerHTML=h;box.appendChild(e)};
  const head=t=>add('<small style="color:#8d9aa2;text-transform:uppercase;letter-spacing:.08em">'+t+'</small>');
  const talk=L=>L.forEach(l=>add('<b style="color:'+(l[0]==='Hero'?'#9fe8c8':'#e3b559')+';font-size:10.5px;letter-spacing:.04em">'+qSpk(l[0]).toUpperCase()+'</b><br>'+qFill(d,null,l[1])));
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
  const talk=(L,d)=>L.forEach(l=>para('<b style="color:'+(l[0]==='Hero'?'#9fe8c8':'#e3b559')+'">'+qSpk(l[0]).toUpperCase()+'</b><br>'+(d?qFill(d,null,l[1]):l[1]))); /* v5_398 multi-line dialogue: [[speaker, line], ...] */
  const progress=(d,a)=>{if(a)d.steps.forEach((s,i)=>qRows(d,s,a,i).forEach(r=>row(r[0],r[1],r[2])))};
  const dd=QDEF[curWorld],act=qAny(),home=act&&act.w===curWorld?act:null; /* the NPCs of this hub talk about this world's quest */
  if(k){
    const g=qBase(curWorld),cd0=home?qDef(home):(!act?qNextDef(curWorld):null),who=k==='ren'?((cd0&&cd0.w===curWorld&&cd0.giver)||g.giver):g.smith,sd=SDEF[curWorld],nd=qNextDef(curWorld); /* v5_398 a story quest can name its own NPC (Forest Scout, Gate Warden ...): the Ren spot wears that name */u.title.textContent=who;u.title.style.color='#e3b559';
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
        btn('Accept: '+nd.name,()=>{if(!qNear('ren'))return;if(qAny())return;qs().a={w:nd.w,sq:nd.sq||0,st:1,tk:0,fr:0,sg:0};say('Quest accepted: '+nd.name+'.','#e3b559',7000);save();qHud();qRender()},true)}
    }else if(dd&&qDone(dd.w)){
      para(k==='ren'?qFill(dd,null,dd.outro):'The seal is broken and the road is open. The forge is yours, hero.');
    }else{ /* the story chain of a world with no seal quest is finished */
      para(k==='ren'?'The tapestry is complete, hero. Your thread will shine a little brighter than the rest.':'The forge is quiet. Your story is woven into eternity.');
    }
  }else{ /* quest log */
    u.title.textContent='Quest log';u.title.style.color='#e3b559';
    const d=qCur(),a=qAny();
    if(!d)para('No quest in this world. Finished: <b>'+Object.keys(qs().d).length+'/'+QLAST+'</b> seal quests.');
    else{
      para('<b>'+d.name+'</b> · '+W[d.w].n+(d.sq?' · '+SDEF[d.w].chapter+' ('+d.sq+'/'+d.n+')':(W[d.next]?' → '+W[d.next].n:'')));
      if(!qDDone(d))para('<small style="color:#e3b559">Reward: '+qRewHtml(d)+'</small>');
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
    bagLog((s.make?'Made the '+s.make:'Paid')+' ('+(c.ore?'−'+c.ore+' ore':'')+(c.ore&&c.coins?', ':'')+(c.coins?'−'+c.coins.toLocaleString()+' coins':'')+')','#e3b559');
    refreshCurrencyUi();
  }
  if(a.st>=d.steps.length){qComplete();return}
  a.st++;a.tk=0;a.tk2=0;a.fr=0;a.sg=0;a.dv=0;
  const ns=qStep(a);say('Next: '+qSay(d,ns).replace(/<[^>]+>/g,''),'#e3b559',9000);
  save();qHud();qRender();
}
function qCompleteStory(){ /* v5_392 a story quest is finished: coins, ore, the story item; the last one of a chapter also gives the chapter title */
  const q=qs(),a=q.a,d=qDef(a),sd=SDEF[a.w];
  q.s[a.w]=Math.max(qSN(a.w),a.sq);q.a=null;q.t=1;
  P.coins+=d.rCoins;P.ore+=d.rOre;lootIcon('c','&#9679;',d.rCoins,'#e3b559');lootIcon('o','&#9670;',d.rOre,'#7fe0ee');
  bagLog('+'+d.rCoins.toLocaleString()+' coins, +'+d.rOre+' darksteel ore (story quest)','#e3b559');
  if(d.item&&!q.si.includes(d.item))q.si.push(d.item);
  bagLog('Story item: '+d.item,'#9fe8c8');
  {const g=GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(g,a.w,.9,Math.max(d.last?2:1,rollRarity())))} /* v5_410 every story quest also gives one piece of gear of its world (Rare or better, the last quest of a chapter Epic or better) and a Pet Egg, like the seal quests */
  giveEgg(null);qGivePots(d);
  ring(P.x,P.y,90,'#ffffff');spark(P.x,P.y,'#ffe9a8',26,200,.9,3,100);
  if(d.last){
    ring(P.x,P.y,120,'#e3b559');spark(P.x,P.y,'#ffffff',40,260,1,3.4,110);
    say(sd.chapter+' is finished. You earned the title '+sd.title+(QDEF[d.w]?'. Speak to '+d.giver+' about the seal.':'. Your story is complete.'),'#e3b559',10000);
    gainExp(Math.round(expNext()*.2));
  }else{
    say(d.name+' is complete. Story item: '+d.item+'.','#9fe8c8',7000);
    gainExp(Math.round(expNext()*.05));
  }
  save();qHud();qRender();
}
function qComplete(){
  if(qs().a&&qs().a.sq){qCompleteStory();return}
  const q=qs(),a=q.a,d=qDef(a),nx=W[d.next];
  q.d[a.w]=1;q.a=null;q.t=1;
  P.coins+=d.rCoins;P.ore+=d.rOre;lootIcon('c','&#9679;',d.rCoins,'#e3b559');lootIcon('o','&#9670;',d.rOre,'#7fe0ee');
  bagLog('+'+d.rCoins.toLocaleString()+' coins, +'+d.rOre+' darksteel ore (quest)','#e3b559');
  const g=GEAR[Math.floor(rnd()*GEAR.length)];takeGear(rollGear(g,a.w,.9,Math.max(1,rollRarity()))); /* one piece, Rare or better */
  giveEgg(null);qGivePots(d);
  ring(P.x,P.y,120,'#ffffff');ring(P.x,P.y,80,nx.acc);spark(P.x,P.y,'#ffffff',40,260,1,3.4,110);
  say(d.name+' is complete! '+nx.n+' is open. You earned the title '+d.title+'.','#e3b559',10000);
  gainExp(Math.round(expNext()*.5));
  save();qHud();qRender();
}
/* ---- admin / testing helpers (chat commands /questskip, /questdone in 09_chat_ui.js): ignore level, distance, costs and drops ---- */
function qDevFill(a){const s=qStep(a);if(s.k==='hunt'){a.tk=s.n;a.tk2=s.m}else if(QCNT[s.k])a.tk=s.n;else if(QSTATE[s.k])a.dv=1;else if(s.k==='frags')a.fr=(1<<s.bosses.length)-1;else if(s.k==='scout')a.fr=(1<<s.zones.length)-1;else if(s.k==='boss')a.sg=1}
function qDevSkip(fillOnly){
  let a=qAny();
  if(!a){ /* no quest in progress: start this world's quest (no level check) */
    const d=qNextDef(curWorld);if(!d){say('No quest left in this world.','#d9503f');return}
    a=qs().a={w:d.w,sq:d.sq||0,st:1,tk:0,fr:0,sg:0};say('[test] Started '+d.name+'.','#e3b559');
  }
  const d=qDef(a),s=qStep(a);
  qDevFill(a);
  if(fillOnly){say('[test] Step '+a.st+'/'+d.steps.length+' filled: hand it in to '+qNm(d,s.to)+'.','#e3b559')}
  else if(a.st>=d.steps.length){say('[test] Finishing '+d.name+'.','#e3b559');qComplete();return}
  else{a.st++;a.tk=0;a.tk2=0;a.fr=0;a.sg=0;a.dv=0;say('[test] Step skipped. Now: '+qSay(d,qStep(a)).replace(/<[^>]+>/g,''),'#e3b559',8000)}
  save();qHud();if(QUI&&!QUI.el.hidden)qRender();
}
function qDevDone(arg){ /* /questdone [n|all]: quests 1..n finished without rewards (n = this world by default), so worlds up to n+1 open */
  const n=arg==='all'?QLAST:clamp((arg===undefined?curWorld:parseInt(arg,10))|0,0,QLAST),q=qs();
  for(let w=1;w<=n;w++){q.d[w]=1;if(SDEF[w])q.s[w]=SDEF[w].q.length}
  if(arg==='all'&&SDEF[15])q.s[15]=SDEF[15].q.length;
  if(q.a&&(q.a.sq?qSN(q.a.w)>=q.a.sq:q.d[q.a.w]))q.a=null;
  if(n>0)q.t=1;
  save();qHud();if(QUI&&!QUI.el.hidden)qRender();
  say('[test] Quests 1-'+n+' marked finished'+(n<QLAST?' (World '+(n+1)+' is open)':' (every world is open)')+'.','#e3b559');
}
/* ---------- STORY QUEST CHAINS (v5_392): "Eternity's Embrace", 3-5 story quests in every world, in strict order, BEFORE the seal quest ----------
   Per world: SDEF[w] = {chapter, title, q:[quest defs]}. Quest i of world w can only be taken when quests 1..i-1 are finished; when the whole chain is finished the
   world's seal quest (QDEF[w], v5_385, unchanged) is offered by the same Gatekeeper. World 15 has no seal quest: its chain ends the story.
   A story quest is one step (a task + the hand-in). Finishing it gives coins + ore + a STORY ITEM (a collection entry in the quest log, P.q.si); the last quest of a chain
   also gives the CHAPTER TITLE (shown by qTitle() until the seal quest's own title replaces it). State: P.q.s = {worldNo: story quests finished}, P.q.si = [item names],
   the quest in progress is P.q.a = {w, sq (1-based story quest, 0 = seal quest), st, tk, fr, sg}.
   Task kinds in the lists below: ['scout',n] zones  ['slay',n] kills  ['collect',n,item] drops handed in to the Smith  ['boss',i,item] named boss (W[w].b[i])
     ['frags',[3 items]] one trophy from each of the first three bosses  ['pay',{c:coin factor,o:ore factor},button]  ['talk',button] a hand-in with nobody to fight.
   v5_394 more kinds: ['mine',n] ore veins mined  ['egg',n] Pet Eggs caught (boss drops)  ['hatch',n,special?] eggs hatched (1 = only eggs that hatch a special pet)
     ['pet',cls] own a special pet of class cls or better (0 F, 1 E, 2 D, 3 C, 4 B, 5 A, 6 S)  ['forge',lv,n] n gear slots tempered to +lv (n default 1; Blade / Robe count)
     ['gear',n,rarity,grade,forgeLv] n WORN pieces of that rarity (0 Common, 1 Rare, 2 Epic, 3 Legendary) or better, grade (= world number) or better, forge level or better. */
function qDefSay(s){
  switch(s.k){
    case 'collect':return s.item?'Bring me <b>{n} {items}</b> from {mons} ({zones}).':'Slay <b>{n}</b> of the {mons} ({zones}).';
    case 'frags':return 'Win '+(s.need&&s.need<s.bosses.length?'any '+s.need+' of ':'')+'the '+(s.noun||'trophies')+' from {bosses}.';
    case 'boss':return 'Slay <b>{boss}</b> and bring me the '+s.item+'.';
    case 'scout':return 'Scout {zones}.';
    case 'hunt':return 'Kill <b>'+s.n+'</b> of the {mons} ({zones}) and collect <b>'+s.m+' {items}</b> from them.';
    case 'mine':return 'Mine <b>'+s.n+'</b> ore veins (the Mine button, key E, or tap a vein) and report back.';
    case 'egg':return 'Catch <b>'+s.n+'</b> Pet Egg'+(s.n>1?'s':'')+': bosses drop them. Report back.';
    case 'hatch':return 'Hatch <b>'+s.n+'</b> '+(s.sp?'special pet'+(s.n>1?'s':'')+' (not Chickens)':'egg'+(s.n>1?'s':''))+' in the Pet Nest (U) and report back.';
    case 'pet':return 'Raise a special pet (Dragon, Fairy, Phoenix, Tiger or Wolf) to <b>Class '+PET_CLS[s.cls]+'</b> or better. Chickens do not count. Combine pets in the Pet Nest.';
    case 'forge':return 'Temper '+(s.n>1?'<b>'+s.n+'</b> pieces of gear':'a piece of gear')+' to <b>+'+s.lv+'</b> at the forge (the Blade and Robe count).';
    case 'gear':return 'Wear <b>'+s.n+'</b> '+qGearTxt(s)+' at the same time.';
    case 'pay':return s.cost&&(s.cost.coins||s.cost.ore)?'The price is set. Pay it here.':'Speak to me when you are ready.';
  }
  return '';
}
function qStoryStep(w,j,sp,beat,ex){ /* v5_424 ex = {pre: italic lead-in of the task, to: 'ren'|'hua', cost, make, verb, done: conversation after the step}; scout may name its zones, slay / collect their monsters, frags how many are needed */
  const k=sp[0],M=(j*2)%9,mons=[M,(M+1)%9],Z=n=>Array.from({length:n},(_,t)=>(j*3+t)%9);
  let s;
  if(k==='scout')s={k:'scout',zones:sp[2]||Z(sp[1]),to:'ren'};
  else if(k==='slay')s={k:'collect',mons:sp[2]!==undefined?(sp[3]!==undefined?[sp[2],sp[3]]:[sp[2]]):mons,n:sp[1],to:'ren'}; /* v5_412 ['slay',n,monA,monB] names the two monsters */
  else if(k==='collect')s={k:'collect',mons:sp[3]!==undefined?(sp[4]!==undefined?[sp[3],sp[4]]:[sp[3]]):mons,n:sp[1],p:.35,item:sp[2],to:'hua'};
  else if(k==='boss')s={k:'boss',boss:sp[1],item:sp[2],to:'ren'};
  else if(k==='frags')s={k:'frags',bosses:[0,1,2],need:sp[2]||3,noun:'trophies',items:sp[1],to:'ren'};
  else if(k==='hunt')s={k:'hunt',mons:[sp[1]],n:sp[2],m:sp[3],item:sp[4],p:sp[5]||.6,to:'ren'}; /* v5_398 ['hunt',monsterIndex,kills,drops,itemName,dropChance] */
  else if(k==='mine')s={k:'mine',n:sp[1],to:'hua'};
  else if(k==='egg')s={k:'egg',n:sp[1],to:'ren'};
  else if(k==='hatch')s={k:'hatch',n:sp[1],sp:sp[2]?1:0,to:'ren'};
  else if(k==='pet')s={k:'pet',cls:sp[1],to:'ren'};
  else if(k==='forge')s={k:'forge',lv:sp[1],n:sp[2]||1,to:'hua'};
  else if(k==='gear')s={k:'gear',n:sp[1],r:sp[2]||0,g:sp[3]||0,lv:sp[4]||0,to:'hua'};
  else if(k==='pay'){const f=sp[1]||{};s={k:'pay',to:'ren',cost:{ore:f.o?qOre(w,f.o):0,coins:f.c?qCoins(w,f.c):0},btn:sp[2]}}
  else s={k:'pay',to:'ren',btn:sp[1]||'Continue'};
  ex=ex||{};if(ex.to)s.to=ex.to;if(ex.cost)s.cost=ex.cost;if(ex.make){s.make=ex.make;s.verb=ex.verb}if(ex.done)s.done=ex.done;
  s.say='<i>'+(ex.pre||beat)+'</i> '+qDefSay(s);
  return s;
}
function SQ(w,chapter,title,list,npc){
  const base=QDEF[w]||npc||QEND;
  const q=list.map((r,j)=>{
    const last=j===list.length-1,b=W[w],multi=Array.isArray(r[2][0]),mul=multi?1+.3*(r[2].length-1):1; /* v5_424 a quest of several tasks pays more */
    return {w,sq:j+1,n:list.length,name:r[0],tag:r[0],smith:base.smith,next:w+1,title:last?title:'',item:r[3],last,fin:'Complete the quest',
      minLv:Math.min(MAXLV,r[4]&&r[4].lv||b.lo),giver:(r[4]&&r[4].who)||base.giver,talk:r[4]&&r[4].talk,done:r[4]&&r[4].done,intro:r[1],outro:r[1],rCoins:Math.round(qCoins(w,(last?.4:.12)*mul)*10),rOre:Math.round(qOre(w,(last?.5:.15)*mul)*10),
      steps:multi?r[2].map((sp,i)=>qStoryStep(w,j,sp,r[1],r[4]&&r[4].sx&&r[4].sx[i])):[qStoryStep(w,j,r[2],r[1])]};
  });
  SDEF[w]={w,chapter,title,npc:base,q};
}
SQ(1,'Ch 1: The Gathering of Destinies','Thread-Bearer',[
 ['The Hilltop Bonfire','The Fates weave a tapestry beside the bonfire, and the storyteller reveals the unnamed hero.',['scout',2],'Golden Thread',{who:'Storyteller',
  talk:[['Storyteller','“Welcome, unnamed one. The Fates weave a life unlike any other. Look upon the tapestry: three weavers draw your face from threads of gold, shadow and blood-red light.”'],['Hero','“Whose life is it? Mine?”'],['Storyteller','“I can tell you whose life it is, but not what it means. Begin by seeing the land that will test you. Walk the nearest zones beyond the hub, then come back and tell me what you saw.”']],
  done:[['Hero','“I have seen the paths beyond the hub.”'],['Storyteller','“Then you have already done more than the weavers expected. The hub will shelter you, but the world beyond it will teach you.”']]}],
 ['Step Out of the Tapestry','The hero steps out of the woven image, drawn by a single golden thread; the arch of light closes behind him.',['slay',12],'Tapestry Scrap',{who:'Storyteller',
  talk:[['Storyteller','“A hero who only watches his own tapestry is still a picture. Step out of it. The creatures near the hub have grown bold since the arch of light closed behind you.”'],['Hero','“I do not know who I am.”'],['Storyteller','“Then learn it by what you do. Drive back a dozen of them and the realm will begin to know your name.”']],
  done:[['Hero','“The creatures near the hub are driven back.”'],['Storyteller','“Good. Blood on a sword is not a name, but it is a beginning. Now look at what you carry.”']]}],
 ['A Plain Sword','He carries no crown and no title, only a plain sword. Make it worth carrying.',['forge',2],'Plain Sword Charm',{who:'Lady Victory',
  talk:[['Lady Victory','“No crown and no title, only a plain sword. A hero should know what he carries. Temper it and see what is in it.”'],['Hero','“It is only a plain sword.”'],['Lady Victory','“Every great blade was plain once. Take your gear to Forgemaster Hua at the anvil and temper a piece to +2.”']],
  done:[['Hero','“The steel holds. It is better than when I began.”'],['Forgemaster Hua','“Honest work. A plain sword tempered with patience is no longer plain. Lady Victory will be pleased.”']]}],
 ['The Forest Path','“You will not be given the meaning of your journey. You must discover it.” Dig it out of the hillside. The golden thread trails after him between the trees, faint but unbroken.',['mine',6],'Storyteller’s Patch',{who:'Storyteller',
  talk:[['Storyteller','“You will not be given the meaning of your journey. You must discover it.”'],['Hero','“Where do I look?”'],['Storyteller','“In the hillside, where the realm keeps its ore and its secrets. Dig six veins and take what you find to Forgemaster Hua.”']],
  done:[['Hero','“I dug ore from the hillside. The golden thread still follows me.”'],['Forgemaster Hua','“Then it has chosen you. The inner paths are quiet now, but the Forest Scout has been asking after the one the thread follows. Speak to him when you reach level 10.”']]}],
 ['The Deeper Paths','The hero travels farther from the center. The forest grows denser, and the monsters are more dangerous than those near the hub. The golden thread is faint but still visible between the trees.',['hunt',1,8,5,'Trail Marker',.6],'Forest Scout’s Whistle',{lv:10,who:'Forest Scout',
  talk:[['Forest Scout','“The inner paths are only the beginning. The Hill Bandits have gathered farther from the hub, where the trees grow thick and the old trail disappears.”'],['Hero','“What do you need from me?”'],['Forest Scout','“Clear the path by defeating the Hill Bandits and bring me their Trail Markers. The markers will help us understand what stirs in the deeper forest.”']],
  done:[['Hero','“The deeper path is clear. I have brought the Trail Markers.”'],['Forest Scout','“Good. You have learned that distance from the hub brings greater danger. Yet the golden thread still leads onward.”'],['Hero','“I saw its light beyond the trees.”'],['Forest Scout','“Then follow it. The next clearing is waiting. Come back at level 15; the Tapestry Keeper will want to hear what you saw.”']]}],
 ['Echoes in the Clearing','At the third ring, the hero finds a clearing beneath the stars. A strand of gold hangs in the air like a living thread from the tapestry. The Stone Boars guard the stones around it.',['hunt',2,10,6,'Echo Stone',.6],'Keeper’s Thread Spool',{lv:15,who:'Tapestry Keeper',
  talk:[['Tapestry Keeper','“I watch the threads that connect this realm to the Fates’ tapestry. A strand has begun to shimmer in the clearing beyond the deeper forest.”'],['Hero','“Is it connected to the tapestry I emerged from?”'],['Tapestry Keeper','“It is. But Stone Boars now haunt that place. Defeat them and return with their Echo Stones. Then the thread’s direction may become clear.”']],
  done:[['Hero','“The Stone Boars are defeated. I gathered the Echo Stones and saw the golden strand rise.”'],['Tapestry Keeper','“The tapestry has answered you. The thread points toward the outer forest, where the first world’s boundary waits.”'],['Hero','“Then I will keep going.”'],['Tapestry Keeper','“Go carefully. The farther you travel from the center, the more the realm will demand of you. When you reach level 20, speak to Gatewarden Ren at the World Gate; the boundary is his to watch.”']]}],
 ['The Outer Boundary','The hero reaches the outer ring. The hub is now distant behind him, and the monsters are stronger. Through the trees he can see a stone arch half-hidden by roots and shadow.',['hunt',3,12,8,'Jade Rune Scale',.65],'Warden’s Boundary Stone',{lv:20,who:'Gatewarden Ren',
  talk:[['Gatewarden Ren','“You have reached the edge of the known paths. Beyond this ring stands the old stone arch, but the Jade Serpents block the approach.”'],['Hero','“Does the arch lead to another world?”'],['Gatewarden Ren','“It is a Gate of Destiny. It will not open merely because you have found it. Defeat the Jade Serpents, gather their Jade Rune Scales, and return to me. Something still guards the threshold.”']],
  done:[['Hero','“The outer path is clear. I have brought the Jade Rune Scales.”'],['Gatewarden Ren','“You have cleared the way, but the Gate of Destiny remains sealed. I felt the ground tremble while you were away. A boss creature has awakened near the arch.”'],['Hero','“Then that is my trial.”'],['Gatewarden Ren','“Yes. Prepare yourself, then speak to me again when you reach level 25. I will authorize the expedition.”']]}],
 ['The Guardian of the Gate','The stone arch rises above the forest floor. Before it waits Bandit King Rho, his presence shaking the roots and stones. The golden thread runs from the arch to the hero’s hand.',['boss',1,'Gate Key-Stone'],'Gate of Destiny Token',{lv:25,who:'Gatewarden Ren',
  talk:[['Gatewarden Ren','“The time has come. Bandit King Rho stands between you and the Gate of Destiny. No ordinary creature guards this threshold.”'],['Hero','“I will face him. What must I bring back?”'],['Gatewarden Ren','“Defeat Bandit King Rho and take the Gate Key-Stone. Return to me and show it. Only then can the arch be woken.”']],
  done:[['Hero','“Bandit King Rho has fallen. I have returned with the Gate Key-Stone.”'],['Gatewarden Ren','“You have completed the trial of the outer ring. The arch is awake, but the Hollow Emperor’s seal still holds the Gate of Destiny.”'],['Hero','“What waits beyond it?”'],['Gatewarden Ren','“A new kingdom, unfamiliar roads, and the first trial of the next world. Break the seal, and your journey is only beginning. Come to me at level 30 and I will show you how.”']]}]]);
SQ(2,'Ch 2: The First Trial','Nameless Wanderer',[ /* v5_408 the five hub quests of Eternity's Embrace Chapter 2 (Lv 50 / 60 / 70 / 80 / 90); monsters are picked so every one is at least the quest's level (v5_401 rule) */
 ['Arrival in the New Kingdom','The hero leaves the protected hub and follows the first road into the kingdom. The morning light stretches across the fields, while unfamiliar paths lead toward distant villages and the mountains beyond.',['hunt',0,50,30,'Road Waymark',.6],'Guide’s Road Token',{lv:50,who:'Kingdom Guide',
  talk:[['Kingdom Guide','“You have come a long way, stranger. These roads lead into the Realm of Beginnings. Beyond the safety of this settlement, the kingdom is unfamiliar and not without danger.”'],['Hero','“I have no name to offer, and I know nothing of this place. Where should I begin?”'],['Kingdom Guide','“Begin by learning the land around you. The first roads will teach you what it means to travel here. The Rust Wolves have grown bold along the first road: drive them back and bring me the Road Waymarks they drag off. Return to me when you have completed your first assignment.”']],
  done:[['Hero','“I have returned from the first road. The journey has given me a better sense of this kingdom.”'],['Kingdom Guide','“Every journey begins with a step into the unknown. You have begun to learn the roads, but the kingdom stretches much farther than this.”'],['Hero','“Then I will continue. I cannot discover my path by remaining here.”'],['Kingdom Guide','“Speak to the Road Scout when you are ready to travel farther. But the roads near the hub are not yet safe for a caravan, let alone a stranger. Marshal Kessa keeps the watch here, and she has errands that need a steady hand. Finish those first.”']]}],
 ['The Carters’ Road','Beyond the first road, the carters of the hub will not leave their yards. The wolves and raiders the hero scattered have not gone far; they crowd the roadside, waiting for the next wagon. Somewhere beyond the old roads, a village is waiting for those wagons.',['slay',15,0,1],'Caravan Pass',{lv:52,
  talk:[['Marshal Kessa','“So you are the stranger the Guide sent. I am Marshal Kessa; I keep the watch on this hub. You cleared the first road, and that is why I have a problem. The beasts you drove off have gathered along the wayside, and the carters will not leave their yards.”'],['Hero','“Why do the carters matter?”'],['Marshal Kessa','“Because the villages beyond the old roads live on what they carry: grain, timber, medicine. A village steward sends word every week asking for hands and beams, and nothing reaches him. Clear fifteen of the wolves and raiders from the wayside, and the first caravan rolls out at dawn.”'],['Hero','“I have no name and no allies, but I can do that.”'],['Marshal Kessa','“That is more than most who arrive here. Return to me when the road is quiet.”']],
  done:[['Hero','“The wayside is clear. The carters can leave.”'],['Marshal Kessa','“Then the caravan rolls at dawn, and for the first time in a month that village will hear wheels. Take this pass; the carters will know it and know who earned it.”'],['Hero','“I hope the road holds.”'],['Marshal Kessa','“Roads do not hold by hope. They hold by people. Come back; there is another matter, and it is not about swords.”']]}],
 ['Warmth Against the Cold','A traveller who turned back from the high road left something at the hub gate: an egg wrapped in his cloak. The nights are bitter in the shadow of the mountains, and the egg will not hatch without warmth. He learns to endure hunger, cold and doubt while he keeps it warm.',['hatch',2],'Traveller’s Cloak Pin',{lv:55,
  talk:[['Marshal Kessa','“A carter found this at the hub gate at dawn: an egg wrapped in a traveller’s cloak, with a note. ‘The mountain took everything else. Keep this warm.’ The man who left it had been turned back from the high road, half frozen.”'],['Hero','“Why bring it to me?”'],['Marshal Kessa','“Because everyone else here has a post or a family to keep warm. You have neither, and the egg will not hatch by itself. Keep it close, open the Pet Nest (U) and hatch two. Hunger, cold and doubt will all try to talk you out of it. Come back when something has hatched.”']],
  done:[['Hero','“Two eggs have hatched. They are warm and moving.”'],['Marshal Kessa','“Then you kept something alive through the cold. That man was right about the mountain: it takes everything from those who cannot keep a small flame going. Keep his cloak pin. When the Mountain Guide asks what endurance is, you will have an answer that did not come from a book.”'],['Hero','“It was only an egg.”'],['Marshal Kessa','“Most good things start that way.”']]}],
 ['The Flame-Circle Stone','Between the villages and the mountains, old waystones line the road, each carved with a flame inside a circle. No one at the hub remembers who set them. The marshal keeps rubbings of the symbol in a chest, and no two agree.',['scout',3],'Flame-Circle Rubbing',{lv:58,
  talk:[['Marshal Kessa','“Every carter who comes back from the old roads speaks of the same thing: stones beside the road, each marked with a flame inside a circle. I have rubbings from three of them, and no two agree. I do not trust rubbings.”'],['Hero','“Do the stones mean something?”'],['Marshal Kessa','“That is what I need you to learn. Scout three zones along the old roads, read the stones where they stand, and tell me which way they point.”']],
  done:[['Hero','“I scouted the old roads. Every stone bore the same mark, a flame inside a circle, and all of them lean toward the mountains.”'],['Marshal Kessa','“Toward the pass. So the old tales were right, and something waits there. Take this rubbing and compare it to the stones as you travel. The Road Scout knows those paths better than I do. Speak to him at level 60; he will want to know what you saw.”']]}],
 ['The Mountain Roads','The hero travels farther from the hub. The road narrows between rising slopes, and the quiet villages become scattered across the valleys. The mountains stand ahead, marking the distant edge of the kingdom.',['hunt',1,60,35,'Milestone Shard',.6],'Scout’s Brass Spyglass',{lv:60,who:'Road Scout',
  talk:[['Road Scout','“The old roads grow rough as they climb toward the mountains. Travellers have difficulty crossing the valleys, and the paths are not as safe as they once were.”'],['Hero','“The mountains stand beyond the villages. Is there a way through them?”'],['Road Scout','“There are several paths, but each demands care. Crimson Raiders hold the lower mountain paths now. Cut them down and bring me the Milestone Shards they have torn from the roadside, so we can chart a safe way. Return when your assignment is complete. The pass beyond them will be important to your journey.”']],
  done:[['Hero','“I have returned from the mountain roads.”'],['Road Scout','“Good. A traveller must learn when to press onward and when to move carefully. The road will test you more severely beyond the lower paths.”'],['Hero','“I saw villages along the way. Some of them appear to be in need of help.”'],['Road Scout','“Then speak with the Village Steward when you reach level 70. The people here know the value of a helping hand.”']]}],
 ['The Village in Need','The hero reaches the village and finds the bridge damaged by a recent storm. A cart remains trapped on the broken stones. The villagers gather nearby, uncertain whether they can move it without causing further damage. The hero joins them, helping brace the beams and guide the cart toward solid ground. It is a small deed, but it teaches him that strength matters most when placed in service of another.',['hunt',3,70,40,'Salvaged Bridge Plank',.6],'Steward’s Thanks Token',{lv:70,who:'Village Steward',
  talk:[['Village Steward','“A storm has damaged the bridge near our village. A cart has become trapped among the broken stones, and we do not have enough people to move it safely.”'],['Hero','“I may be a stranger, but I can help. Tell me what needs to be done.”'],['Village Steward','“Your willingness is welcome. The villagers are doing what they can, but the situation remains difficult. Blood Serpents have nested in the wreckage. Drive them off and bring me the Bridge Planks you can salvage; we will brace the cart with them. Complete the assignment and return to me.”']],
  done:[['Hero','“The villagers have been helped, and the cart is no longer trapped. I have returned.”'],['Village Steward','“You came here as a stranger, yet you did not turn away when you saw our need. We will remember what you have done.”'],['Hero','“It was a small deed. I only did what I could.”'],['Village Steward','“Small deeds can carry great meaning. The road ahead will demand more of you. Speak with the Mountain Guide when you reach level 80.”']]}],
 ['The Test of Endurance','The hero crosses rough valleys and climbs toward the higher mountain paths. The air grows colder, the road becomes more difficult, and every step demands effort. He makes mistakes, suffers injuries, and sometimes wonders whether the road has any purpose. Yet each morning he rises and continues.',['hunt',6,80,45,'Frozen Ration Tin',.55],'Mountain Guide’s Climbing Rope',{lv:80,who:'Mountain Guide',
  talk:[['Mountain Guide','“The paths beyond the village are harsh. Hunger, cold, and uncertainty trouble those who attempt the higher roads. Many turn back before reaching the pass.”'],['Hero','“I have already faced difficult roads. I will endure what lies ahead.”'],['Mountain Guide','“Endurance is more than refusing to stop. You must learn from mistakes, recover from injury, and rise again when the road becomes difficult. The Rime Wraiths haunt the high valleys and hold the supplies of those who turned back. Defeat them and bring me the Frozen Ration Tins. Complete your assignment, then return.”']],
  done:[['Hero','“The high road tested me, but I continued. I have returned.”'],['Mountain Guide','“You have learned that endurance is not the absence of hardship. It is the decision to continue while hardship remains.”'],['Hero','“There were moments when I questioned the road. But I could not allow uncertainty to decide for me.”'],['Mountain Guide','“Then you are ready to approach the mountain pass. The Gate Warden is waiting at the hub. Speak to her at level 90.”']]}],
 ['The Gate of Destiny','The hero leaves the hub for the farthest mountain approach. The old stones rise from the pass, bearing the symbol of a flame enclosed by a circle. The air grows still as the Gate of Destiny waits before him. The road behind him has taught him to survive, to endure, and to use his strength in the service of others.',['hunt',7,90,50,'Gate-Stone Chip',.55],'Gate Warden’s Sigil',{lv:90,who:'Gate Warden',
  talk:[['Gate Warden','“You have reached the mountain pass. Its stones bear an ancient symbol: a flame enclosed by a circle. This is no ordinary passage. It is a Gate of Destiny.”'],['Hero','“Does it lead beyond this kingdom?”'],['Gate Warden','“It leads to the next realm, but the threshold must be faced before it can open. The Siege Golems guard the pass. Break them and bring me the Gate-Stone Chips. Complete the final assignment and return to me. Then the gate may answer.”'],['Hero','“I have come this far. I will not turn away now.”']],
  done:[['Hero','“I have returned from the mountain pass. The final assignment is complete.”'],['Gate Warden','“You have reached the end of the Realm of Beginnings. The Gate of Destiny has recognized the path you have travelled.”'],['Hero','“I still do not know my name. But I understand more than I did when I first entered this kingdom.”'],['Gate Warden','“Beyond this gate lies a kingdom at war. The next realm will test your courage in ways this one could not.”'],['Hero','“Then the gate is open?”'],['Gate Warden','“Not yet. The warlords of this land still keep the road shut and charge a tithe in blood. Speak to Marshal Kessa at the World Gate; she will show you how to break their hold.”']]}]]);
SQ(3,'Ch 3: The Crucible of Battle','Defender of the Line',[ /* v5_424 World 3: the five hub quests of Eternity's Embrace Chapter 3 (Lv 101 / 113 / 126 / 138 / 150) with the three older quests of the world between the first and the second; every quest has several tasks (steps). Monsters are picked so every one is at least the quest's level (v5_401 rule): W3 Star Wolf 101-110, Night Assassin 110-115, Cairn Boar 115-120, Comet Serpent 120-124, Dream Wraith 124-129, Aurora Tiger 129-136, Glass Revenant 136-142, Cosmic Titan 142-149, Starborn Qilin 149-150 */
 ['Arrival in the War-Torn Kingdom','The hero steps out of the Gate of Destiny, which Kessa’s broken tithe has left open, into the kingdom the Gate Warden promised: a land at war. Fields are trampled, towers broken and the rivers dark with ash. The Fortified Command Camp still stands at the edge of it, and its Forward Scout will not let a stranger walk its roads blind.',
  [['scout',5],['slay',40,0],['collect',20,'Scorched Road Marker',0,1]],'Marchwarden’s Map',{lv:101,who:'Forward Scout',
  talk:[['Forward Scout','“You have entered a land where every road carries the marks of battle. The settlement still stands, but its defenses are strained.”'],['Hero','“I came seeking a way forward. I cannot ignore the people suffering along this road.”'],['Forward Scout','“Begin by understanding the ground we must protect. Return when you have completed your assignment.”']],
  sx:[{pre:'The roads outside the camp are scorched and unmarked. Learn the ground before the enemy does.',
    done:[['Hero','“Five roads walked, and every one of them has been burned.”'],['Forward Scout','“Then you have seen what the march looks like. Now the wolves that follow the refugees: thin them, so the next column reaches our gates.”']]},
   {pre:'Star Wolves are tracking the refugee columns along the burned roads.',
    done:[['Hero','“The wolves are driven off the road.”'],['Forward Scout','“Good. The retreating columns left markers along the way so others could find the camp. The wolves tore most of them down; bring me what you can find.”']]},
   {pre:'The retreating columns marked the road for those behind them. Recover the markers.',to:'ren',
    done:[['Hero','“The outer march is mapped. I have seen how much this war has taken from the people.”'],['Forward Scout','“A soldier who understands what is at stake is worth more than one who seeks a fight. There is one more thing I cannot explain: war-horns sound from beyond the pass every night. Find out who blows them, and come back to me.”']]}]}],
 ['Voices Beyond the Pass','Every night war-horns roll down from the pass, and every morning another column of refugees reaches the camp. The Forward Scout cannot say whose horns they are, so the hero goes to the pass and listens through the stone.',
  [['scout',4,[1,2,3,4]],['hunt',1,100,60,'War-Horn Echoes',.6],['slay',40,2]],'War-Horn Echo',{lv:101,who:'Forward Scout',
  talk:[['Forward Scout','“Every night the horns sound from beyond the pass, and every morning another column of refugees stands at our gates. I need to know who is blowing them, and why.”'],['Hero','“Then I will go and listen.”'],['Forward Scout','“Listen, and bring back what you hear. The pass has teeth of its own.”']],
  sx:[{pre:'Climb toward the pass and listen for the horns.',
    done:[['Hero','“The horns are real. They answer each other across the pass, from two armies.”'],['Forward Scout','“Two armies, and a pass between them. The Night Assassins who nest beside the horn-posts must be taking something from them. Hunt them and bring back the echoes.”']]},
   {pre:'Night Assassins nest beside the horn-posts and carry the echoes away.',
    done:[['Hero','“I have the War-Horn Echoes. Each one carries an order.”'],['Forward Scout','“Orders for a battle that has not been fought yet. Whoever holds the pass wins this war. Clear the boars that guard the road to it.”']]},
   {pre:'Cairn Boars have taken over the road that climbs to the pass.',
    done:[['Hero','“The road to the pass is open. Both armies are marching toward the same ground.”'],['Forward Scout','“Then the pass decides everything. The stone there is veined with gold, and our forges have no metal left. Take your pick to it.”']]}]}],
 ['A Line of Gold','A line of gold runs through the rock of the pass, and the camp’s forges have nothing left to burn. Break the rock, follow the line, and the Gate of Destiny, which hums whenever the hero passes, begins to answer every strike.',
  [['mine',25],['collect',30,'Gold Ore Chunk',2,3],['forge',3,1]],'Gold Vein Shard',{lv:101,who:'Forward Scout',
  talk:[['Forward Scout','“Our smiths are melting door hinges for arrowheads. The stone in the pass is veined with gold-bearing iron. Break it, and the forges will burn again.”'],['Hero','“The gate hums whenever I pass it.”'],['Forward Scout','“Then it knows what is coming. Mine, and see if it answers.”']],
  sx:[{pre:'Break the gold-veined rock of the pass.',
    done:[['Hero','“Every strike on the vein made the gate hum.”'],['Starsmith Oren','“Raw, heavy, and still warm from the rock. I can smelt this, but the best of it sits in the lumps the boars and serpents have dug loose. Bring those.”']]},
   {pre:'Boars and serpents have dug loose lumps of gold ore near the pass.',
    done:[['Hero','“Here are the Gold Ore Chunks.”'],['Starsmith Oren','“Now this I can work. Show me what the gold does to your own gear: temper a piece to +3 and let me see the metal take it.”']]},
   {pre:'Starsmith Oren wants to see the gold take a temper.',
    done:[['Hero','“The temper held.”'],['Starsmith Oren','“Clean, even, no cracks. The forges burn again. Go to the Forward Scout: the gate you woke is asking for you.”']]}]}],
 ['The Gate’s Guardian','The awakened gate asks every soldier who passes whether he fights for glory or for the people behind him. Its guardian waits at the approach to test the answer, and the hero must defeat it to be called a defender.',
  [['slay',50,3],['frags',['Moonfang’s Fur','Lotus Blade Petal','Cairn-Eater’s Flint'],2],['boss',1,'Guardian’s Mark']],'Guardian’s Seal',{lv:101,who:'Forward Scout',
  talk:[['Forward Scout','“The gate you woke has opened its eyes. It asks every soldier who passes: do you fight for glory, or for the people behind you? Its guardian tests the answer.”'],['Hero','“I came for the people.”'],['Forward Scout','“Then prove it at the gate. Clear the serpents that circle its approach first.”']],
  sx:[{pre:'Comet Serpents circle the approach to the gate.',
    done:[['Hero','“The approach is clear.”'],['Forward Scout','“The gate answers to the guardians that keep the passes around it. Take two of their trophies, and it will know your name.”']]},
   {pre:'The gate recognises the trophies of its three guardians.',
    done:[['Hero','“I have two trophies. The gate hums louder when I hold them.”'],['Forward Scout','“Then it is ready. Face the guardian itself.”']]},
   {pre:'The guardian of the gate waits to ask its question.',
    done:[['Hero','“The guardian is down. It asked nothing I could not answer.”'],['Forward Scout','“Then the gate has named you a defender, not a conqueror. The Line Captain is waiting for you at the settlement wall. The enemy tests it harder every night.”']]}]}],
 ['The Settlement Under Threat','Beyond the gate the Command Camp’s own wall comes into view, and the enemy tests it every night. The farms outside it are already burning.',
  [['slay',80,4,3],['collect',30,'Defender Tag',2,3,4],['boss',0,'Moonfang’s Command Horn']],'Settlement Banner',{lv:113,who:'Line Captain',
  talk:[['Line Captain','“The enemy is testing our defenses. The next attack may reach the settlement.”'],['Hero','“I will stand with the defenders. Tell me where my strength will help most.”'],['Line Captain','“Hold the line with the others. Watch their movements, and do not mistake courage for fighting alone.”']],
  sx:[{pre:'The attackers gather in the fields beyond the settlement wall.',
    done:[['Hero','“Eighty fewer will reach our wall tonight.”'],['Line Captain','“Good. The raiders strip the tags from the fallen on our side. Bring them back, so the families know who is lost.”']]},
   {pre:'Raiders strip the tags from fallen defenders. Bring them home.',to:'ren',
    done:[['Hero','“Thirty tags. I did not want to count them.”'],['Line Captain','“Nobody does. Now the one who leads them: Moonfang itself. Take a party if you can.”']]},
   {pre:'Moonfang leads the attacks on the settlement. Break its command.',
    done:[['Hero','“The settlement still stands. I learned to move with the defenders instead of fighting apart from them.”'],['Line Captain','“Report to the Arms Captain. The next trial is not strength, but control.”']]}]}],
 ['Discipline of the Sword','Courage is not enough on a battlefield where anger makes the sword quick and the judgment poor. The Arms Captain trains the hero to hold his ground, and to know when to retreat.',
  [['hunt',5,120,70,'Whetstone Shard',.6],['forge',5,2],['slay',60,6]],'Arms Captain’s Whetstone',{lv:126,who:'Arms Captain',
  talk:[['Arms Captain','“A quick blade is useless when its wielder cannot judge the moment. Anger makes men reckless; discipline keeps others alive.”'],['Hero','“I have felt anger on this battlefield. I will not let it decide for me.”'],['Arms Captain','“Prove you can hold your ground without being drawn into a needless fight.”']],
  sx:[{pre:'Aurora Tigers charge at anything that moves. Hunt them without being pulled into the open.',to:'ren',
    done:[['Hero','“I held the line against them, and let the strays go.”'],['Arms Captain','“Shards from beasts that fight on instinct. A blade must be better than instinct. Temper two pieces of your gear to +5; Starsmith Oren will judge the work.”']]},
   {pre:'Starsmith Oren will judge whether your gear holds a temper.',
    done:[['Hero','“Two pieces tempered, and neither cracked.”'],['Starsmith Oren','“Even and hard. You have patience, which is rarer than strength. Go back to the Arms Captain: he has one last test.”']]},
   {pre:'Glass Revenants lure soldiers out of the ruined outworks. Do not follow them.',
    done:[['Hero','“I learned that advancing is not always bravery, and retreating is not always defeat.”'],['Arms Captain','“Speak with the Supply Marshal. The wounded and defenders both depend on our choices.”']]}]}],
 ['The Cost of Conflict','Beyond the battle line lie the field hospital and the devastated farms. The wounded need aid, and the families who lost their homes need more than a sword.',
  [['collect',60,'Field Supplies',7,8],['scout',4,[5,6,7,8]],['pay',{c:.3},'Pay the field hospital’s fee'],['hunt',8,100,50,'Medical Chest',.55]],'Field Hospital Ledger',{lv:138,who:'Supply Marshal',
  talk:[['Supply Marshal','“The battle line is only one part of this war. The wounded need aid, and the people beyond the walls have lost their homes.”'],['Hero','“A victory that leaves everyone suffering cannot be the whole answer.”'],['Supply Marshal','“Remember that. Complete the work beyond the line, and return with what the settlement needs.”']],
  sx:[{pre:'Raiders loot every supply cart that leaves the camp. Win the supplies back.',to:'hua',cost:qc(3,.3,.2),make:'Supply Crates',verb:'Pack',
    done:[['Hero','“Sixty Field Supplies, taken back from the raiders.”'],['Starsmith Oren','“Crated, stamped and ready. The field hospital cannot be reached by the road you took: scout the way to it and send word.”']]},
   {pre:'The road to the field hospital passes through the devastated farms.',
    done:[['Hero','“The ring is full of burned farms and families sleeping in ditches.”'],['Supply Marshal','“Then you know what the hospital needs. The medics buy their bandages on credit and pay at the gate, and I cannot fund them from the line’s coin. Pay the fee on my behalf.”']]},
   {pre:'The field hospital’s fee keeps the medics working.',
    done:[['Hero','“The medics have their fee. They asked nothing else of me.”'],['Supply Marshal','“Then the last matter: Starborn Qilins carry off the medical chests from the road. Win them back.”']]},
   {pre:'Starborn Qilins carry the field hospital’s medical chests into the farthest ring.',
    done:[['Hero','“I have seen the cost beyond the sword. The people will carry these losses long after the fighting stops.”'],['Supply Marshal','“The enemy’s line is weakening. The Fortress Commander is waiting.”']]}]}],
 ['The Broken Battle Line','The enemy’s line breaks at last, but the survivors are caught between two armies, and the fortress above them is crumbling. The hero can chase glory or protect the people.',
  [['slay',100,7,8],['hunt',8,60,30,'Fortress Banner',.6],['frags',['Moonfang’s Last Standard','Lotus Blade’s Oath','Cairn-Eater’s Seal'],2],['boss',2,'Fortress Keystone']],'Fortress Keystone',{lv:150,who:'Fortress Commander',
  talk:[['Fortress Commander','“The line is breaking. If the survivors are caught between the armies, all we have defended will be lost.”'],['Hero','“Then we protect the survivors. I will not chase glory while people still need help.”'],['Fortress Commander','“That is the choice of a true defender. Complete the final assignment and return.”']],
  sx:[{pre:'Cosmic Titans and Starborn Qilins pour through the breach. Hold the survivors’ road.',to:'ren',
    done:[['Hero','“A hundred of them, and the road is still open.”'],['Fortress Commander','“Then the survivors can still reach us. The enemy’s banners are what rally them: tear them down.”']]},
   {pre:'The enemy rallies around its fortress banners. Tear them down.',
    done:[['Hero','“The banners are down, and the enemy is scattering.”'],['Fortress Commander','“Now their standards, held by the three guardians of the ring. Take two, and their line cannot re-form.”']]},
   {pre:'The guardians of the ring keep the enemy’s standards.',
    done:[['Hero','“Two standards taken. Only the fortress itself is left.”'],['Fortress Commander','“Cairn-Eater holds its keystone. Break it, and the survivors can pass.”']]},
   {pre:'The ruined fortress’s keystone is held by Cairn-Eater. Break it.',
    done:[['Hero','“The survivors are safe. The battle is over, but the sorrow remains.”'],['Fortress Commander','“You have learned what victory cannot erase. Beyond the ruined fortress the sky-roads lie shattered. Astromancer Lyra can call down a bridge of starlight to {next}.”'],['Fortress Commander','“You have completed the trials of this realm. The lessons of this world have become part of your journey.”'],['Hero','“I will carry what I have learned into the next world.”'],['Fortress Commander','“The passage now leads toward {next}. The next chapter of your journey awaits.”']]}]}]]);
SQ(4,'Ch 4: The Price of Liberation','Voice of the Valley',[ /* v5_425 World 4: the five hub quests of Eternity's Embrace Chapter 4 (Lv 151 / 163 / 176 / 188 / 200) with the four older quests of the world (renamed and rewritten for liberation) between the first and the second; every quest has several tasks (steps). Monsters are picked so every one is at least the quest's level (v5_401 rule): W4 Ash Hound 151-160, Slag Brigand 160-165, Basalt Boar 165-170, Magma Serpent 170-174, Cinder Specter 174-179, Inferno Tiger 179-186, Obsidian Revenant 186-192, Forge Colossus 192-199, Phoenix Qilin 199-200 */
 ['A Kingdom Without Choice','The star bridge sets the hero down in the hidden valley of the Ember Throne. The valleys are green and the cities beautiful, but the gates are watched, the laws allow no choice, and the rulers call their cage order. The Courtyard Messenger of the refuge asks him to listen before he acts.',
  [['scout',5,[0,1,2,3,4]],['slay',50,0],['collect',25,'Prisoner’s Letter',0,1]],'Messenger’s Ledger',{lv:151,who:'Courtyard Messenger',
  talk:[['Courtyard Messenger','“The valleys are green, but the city gates are watched. The rulers call their laws order. The people know what they have lost.”'],['Hero','“A beautiful land can still hold its people prisoner. I want to hear what they have endured.”'],['Courtyard Messenger','“Listen before you act. Learn the roads and return with what you discover.”']],
  sx:[{pre:'The roads beneath the guarded city are watched at every bend. Learn them before anyone else does.',
    done:[['Hero','“Five roads walked, and a watchtower at every crossing.”'],['Courtyard Messenger','“Then you have seen how the valley is kept. The hounds the guards loose on the roads hunt anyone who walks them after dark. Thin them, so the people can move.”']]},
   {pre:'The guards loose Ash Hounds on the roads after dark.',
    done:[['Hero','“The hounds are driven off the roads.”'],['Courtyard Messenger','“Good. The people write letters they dare not post, and the guards’ pack leaves them lying in the ditches. Bring back what you can find.”']]},
   {pre:'The prisoners’ letters never reached their families. Recover them from the roads.',to:'ren',
    done:[['Hero','“I have heard their stories. Many have forgotten what it means to choose their own lives.”'],['Courtyard Messenger','“Then you have heard the valley. Nobody has asked what the people want in so long that they have stopped asking each other. Go to the wall of the valley: someone there is waiting to see whether you are a friend.”']]}]}],
 ['A Stranger in the Valley','The people of the valley do not trust strangers, and with good reason: the guards often send them. The hero must show whose side he is on before a single door opens to him.',
  [['hunt',1,120,70,'Guard Badge',.6],['slay',50,2],['scout',4,[4,5,6,7]]],'Broken Shackle',{lv:151,who:'Courtyard Messenger',
  talk:[['Courtyard Messenger','“They watch you, stranger. Every door in this valley has been opened by a guard who smiled, and a guard’s smile is a lie.”'],['Hero','“Then I will earn their trust. What do I do?”'],['Courtyard Messenger','“Show them the guards can be beaten. Start with the Slag Brigands who collect the guards’ tithes.”']],
  sx:[{pre:'Slag Brigands collect the guards’ tithes in the valley roads. Take their badges.',
    done:[['Hero','“Seventy Guard Badges. The brigands will not collect another tithe.”'],['Courtyard Messenger','“Word will spread. The boars the guards use to pull their prison carts are next, so the people can walk where they please.”']]},
   {pre:'The guards’ prison carts are pulled by Basalt Boars.',
    done:[['Hero','“The carts are standing still on the road.”'],['Courtyard Messenger','“The people are watching from their windows. Now walk the roads around the valley so they can see you do it freely.”']]},
   {pre:'Walk the roads where the guards’ writ runs thinnest, so the people can see you do it freely.',
    done:[['Hero','“They watched me from their windows. A few raised a hand.”'],['Courtyard Messenger','“A raised hand in this valley is a great deal. Someone will want to speak with you now. Come back, and I will tell you who.”']]}]}],
 ['Hands Held in Secret','A raised hand is the first sign of trust. Across the valley neighbours begin to meet in cellars and shuttered kitchens, and the hero is asked to guard those meetings from the serpents the guards bring to find them.',
  [['slay',60,3],['collect',35,'Whispered Pledge',2,3],['boss',0,'Hellhound Prime’s Collar']],'Neighbour’s Token',{lv:151,who:'Courtyard Messenger',
  talk:[['Courtyard Messenger','“A few families will meet tonight in a cellar. They have not trusted a neighbour in years. The guards will send their serpents through the walls to find them.”'],['Hero','“Then I will keep the serpents away.”'],['Courtyard Messenger','“Keep them away, and keep quiet about where the cellar is.”']],
  sx:[{pre:'The guards send Magma Serpents through the old drains to find the cellars.',
    done:[['Hero','“The drains are clear. Nobody followed the families in.”'],['Courtyard Messenger','“They made a pledge tonight, in whispers. It has to be written down, or fear will take it back by morning. Gather the whispered pledges before the guards do.”']]},
   {pre:'The families’ pledges were written on scraps and hidden in the fields. Gather them before the guards do.',to:'ren',
    done:[['Hero','“Thirty-five pledges. Each one is signed by more than one name.”'],['Courtyard Messenger','“More than one name. That is how freedom begins. But the Hellhound that hunts the cellars at night will find them too. Break it.”']]},
   {pre:'The guards’ master hound, Hellhound Prime, hunts the cellars at night.',
    done:[['Hero','“The hound is down. The cellars are safe, for tonight.”'],['Courtyard Messenger','“For tonight is more than the valley has had in years. Patience matters now: a spark too early would burn every cellar in the valley.”']]}]}],
 ['Patience Before the Spark','The people want to rise at once, and the hero must teach them to wait: a spark too early would burn every cellar in the valley. He hones his own patience first, at the forge and on the road.',
  [['slay',70,0],['forge',5,2],['hunt',4,100,50,'Ember Shard',.55]],'Whetstone of Patience',{lv:151,who:'Courtyard Messenger',
  talk:[['Courtyard Messenger','“The young ones want to storm the gates tonight. They would burn, and the guards would call it proof that the people need to be ruled.”'],['Hero','“Then I will show them what waiting looks like.”'],['Courtyard Messenger','“Show them with your own hands. Clear the hounds at the edge of the valley, and let them watch you do it without hurry.”']],
  sx:[{pre:'The valley’s young hotheads are watching from the ridge. Let them see you work without hurry.',
    done:[['Hero','“Seventy hounds, and not one of them chased in anger.”'],['Courtyard Messenger','“Good. Now the forge. Temper your own gear twice, so they can see that strength is built by waiting.”']]},
   {pre:'The refuge forge will judge your patience in the metal.',
    done:[['Hero','“Two pieces tempered, and neither cracked.”'],['Slagwright Dovan','“Even and hard. The metal does not rush, and neither should the valley. The Courtyard Messenger has one more thing for you.”']]},
   {pre:'Cinder Specters haunt the old overlook where the hotheads gather. Hold your ground and take what they carry.',
    done:[['Hero','“The specters are gone from the overlook. The hotheads are listening.”'],['Courtyard Messenger','“Then the spark will wait for the right wind. The fields beyond the gates must be seen before then; the people will eat from them once they are free.”']]}]}],
 ['The Fields Beyond the Gates','Beyond the valley’s gates lie the fields the rulers keep for themselves. The people will need to eat from them once the gates open, so the hero walks them and plants the first seeds of what will come.',
  [['scout',5,[1,3,4,5,6]],['mine',30],['collect',35,'Freedom Seed',3,4]],'Ash Seed',{lv:151,who:'Courtyard Messenger',
  talk:[['Courtyard Messenger','“The rulers keep the best fields behind the gates, and the people go hungry beside them. When the gates open, someone has to know which fields are fit to plant.”'],['Hero','“Then I will walk them.”'],['Courtyard Messenger','“Walk them as someone who will return, and take nothing for yourself.”']],
  sx:[{pre:'The best fields lie behind the guarded gates. Walk them and judge what the soil can bear.',
    done:[['Hero','“The soil is rich, but burned in places. Slag has run into the old furrows.”'],['Courtyard Messenger','“Then someone must break the slag crust. Mine the veins that feed it, so the ground can drink again.”']]},
   {pre:'Slag veins have crusted over the old furrows. Break them open.',to:'hua',
    done:[['Hero','“Thirty veins broken. The ground is soft again.”'],['Slagwright Dovan','“Soft enough to plant. Seeds are what the valley lacks: the serpents and the specters nest in the old seed stores. Bring back what they hold.”']]},
   {pre:'Serpents and specters nest in the old seed stores. Bring back what they guard.',
    done:[['Hero','“Thirty-five Freedom Seeds, in a pouch the guards never found.”'],['Courtyard Messenger','“Then the valley has fields and seed. What it lacks is a voice. Go to the Resistance Organizer in the lower cellars. She has been collecting the stories of the people for years.”']]}]}],
 ['Voices Behind Closed Doors','Some were imprisoned for speaking, others driven from their homes. Their stories are kept in whispers in secret courtyards and crowded cellars, and the hero is asked to carry them out of the dark.',
  [['hunt',2,130,75,'Whispered Letter',.6],['scout',4,[2,4,5,6]],['slay',90,3,4]],'Organizer’s Whisper',{lv:163,who:'Resistance Organizer',
  talk:[['Resistance Organizer','“Some were imprisoned for speaking. Others were driven from their homes. Their stories are kept in whispers.”'],['Hero','“They should not have to suffer in silence. I will carry their words carefully.”'],['Resistance Organizer','“Do not promise what you cannot guarantee. Help their voices reach those ready to stand together.”']],
  sx:[{pre:'The prisoners’ letters are hidden in the courtyards below the guarded city. Gather them from the guards’ patrols.',
    done:[['Hero','“The letters are safe. Every one of them has a name on it.”'],['Resistance Organizer','“Names are dangerous and necessary. Now walk the rings where the letters were written, so their stories are not only on paper.”']]},
   {pre:'Walk the rings where the stories began, and listen as you go.',
    done:[['Hero','“I heard them in every ring. They are afraid, and they are not alone.”'],['Resistance Organizer','“That is what we must tell them: not alone. The serpents and specters the guards set on the cellar doors must be cleared so they can say it.”']]},
   {pre:'The guards set serpents and specters on the cellar doors. Clear them so the people can come and go.',
    done:[['Hero','“Their stories have reached the refuge. I will not forget what I heard.”'],['Resistance Organizer','“Then you know why the people must protect one another. They can protect nothing alone. Speak with me again when you are ready.”']]}]}],
 ['The Courage to Organize','Courage is difficult when every gathering risks punishment. The hero helps the people organize, protect one another and reclaim the courage that oppression tried to take from them.',
  [['hunt',5,140,80,'Signal Lantern',.6],['collect',70,'Hidden Route Marker',6,7],['boss',1,'Orrin’s Warning Bell']],'Organizer’s Banner',{lv:176,who:'Resistance Organizer',
  talk:[['Resistance Organizer','“Courage is difficult when every gathering risks punishment. The people must learn to protect one another.”'],['Hero','“I will help them stand together, but I will not choose their future for them.”'],['Resistance Organizer','“A movement built on the people’s choices must remain theirs. Complete the assignment and return.”']],
  sx:[{pre:'The signal lanterns warn the people when a patrol is near. The tigers the guards keep carry them off.',
    done:[['Hero','“Eighty lanterns, lit and ready.”'],['Resistance Organizer','“Eighty warnings for the whole valley. Now the routes between the cellars must be marked, so no one has to cross open ground alone.”']]},
   {pre:'The hidden routes between the cellars need markers only the people can read. The revenants and colossi trample them.',to:'hua',
    done:[['Hero','“Seventy markers. I did not put any on the road itself.”'],['Slagwright Dovan','“Good: only those who need them will see them. The Organizer has one last problem: a warning bell the guards ring when the people gather, and the one who keeps it.”']]},
   {pre:'The Slagmaster rings the guards’ alarm bell whenever the people gather. Silence it.',
    done:[['Hero','“They are beginning to trust one another again. Their strength is growing from within.”'],['Resistance Organizer','“The prison tower must be faced. The Warden’s Contact is waiting.”']]}]}],
 ['The Prison Tower','The prison tower holds people who dared to speak. A careless assault could put every prisoner at greater risk, so the hero works with the Warden’s Contact to open the tower with care.',
  [['slay',100,7],['frags',['Hound’s Chain Link','Orrin’s Cell Key','Behemoth’s Door Hinge'],2],['pay',{c:.4},'Pay the tower guards’ price'],['boss',2,'Tower Keyring']],'Prisoner’s Freedom Seal',{lv:188,who:'Warden’s Contact',
  talk:[['Warden’s Contact','“The prison tower holds people who dared to speak. A careless assault could put every prisoner at greater risk.”'],['Hero','“Then I will act with care. Freedom cannot be won by forgetting those who may be harmed.”'],['Warden’s Contact','“Remember that responsibility. Complete the assignment, then return so we can prepare for the city’s gates.”']],
  sx:[{pre:'Forge Colossi guard the roads to the prison tower. Clear them without rousing the tower.',to:'ren',
    done:[['Hero','“The colossi are down. The tower guards heard nothing.”'],['Warden’s Contact','“Quietly done. The tower’s cells open to three keys, held by the three great beasts the guards use. Take two, and I can finish the third by hand.”']]},
   {pre:'The tower’s cells open to the keys held by the guardians of the ring. Win any two.',
    done:[['Hero','“Two keys. The third cell will have to be opened by hand.”'],['Warden’s Contact','“I will open it. The guards have a price to look the other way tonight, and I cannot pay it from the refuge’s purse. Pay it for me.”']]},
   {pre:'A guard at the tower will look away for a price.',
    done:[['Hero','“The guard has his price. He did not look at me once.”'],['Warden’s Contact','“Then the last lock. The keyring hangs on the Behemoth at the tower’s base. Take it, and do not let a single prisoner be hurt.”']]},
   {pre:'The tower’s master keyring hangs on Basalt Behemoth at its foot. Take it without harming the prisoners.',
    done:[['Hero','“The people in the tower have not been forgotten. I understand why liberation demands patience.”'],['Warden’s Contact','“The city is ready to face its final choice. Speak with the Valley Marshal.”']]}]}],
 ['The Gates Must Open','The people are ready to step into the streets, and the guarded gates of the city are all that stand between them and the open fields. But freedom will ask them to decide what comes next, and the hero stands with them, not above them.',
  [['slay',120,7,8],['hunt',8,70,35,'Gate Banner',.6],['frags',['Hound’s Last Chain','Orrin’s Last Bell','Behemoth’s Last Lock'],2],['boss',0,'Gate Lock-Chain']],'Valley Marshal’s Gate Key',{lv:200,who:'Valley Marshal',
  talk:[['Valley Marshal','“The people are ready to step into the streets. But freedom will ask them to decide what comes next.”'],['Hero','“I can help open the gate. What they build beyond it must be their choice.”'],['Valley Marshal','“Stand with them, not above them. Complete the final assignment and return.”']],
  sx:[{pre:'Forge Colossi and Phoenix Qilins guard the city’s outer walls. Break their line so the people can reach the gate.',to:'ren',
    done:[['Hero','“A hundred and twenty down. The road to the gate is open.”'],['Valley Marshal','“Then the people can reach it. The gate’s banners are what the guards rally to. Tear them down.”']]},
   {pre:'The guards rally to the city’s gate banners. Tear them down.',
    done:[['Hero','“The banners are down. The guards have nothing left to rally to.”'],['Valley Marshal','“Now the last locks. The guardians hold what keeps the gate shut. Take any two, and the gate cannot hold.”']]},
   {pre:'The guardians of the ring keep the last locks of the gate.',
    done:[['Hero','“Two locks broken. Only the chain across the gate remains.”'],['Valley Marshal','“The Hellhound drags that chain through the streets at dawn. Break it, and the people may walk through.”']]},
   {pre:'Hellhound Prime drags the gate’s last chain through the streets at dawn. Break it.',
    done:[['Hero','“The gates are open. The people have stepped into the streets without permission.”'],['Valley Marshal','“You helped them reclaim the choice to shape their lives.”'],['Lady Freedom','“You have helped them open the gate. Now they must choose what to build beyond it.”'],['Valley Marshal','“You have completed the trials of this realm. The lessons of this world have become part of your journey.”'],['Hero','“I will carry what I have learned into the next world.”'],['Valley Marshal','“A road of light leads toward {next}, but the Throne’s fire still holds the last gate shut. Cinderwarden Vex knows how to quench it. The next chapter of your journey awaits.”']]}]}]]);
SQ(5,'Ch 3: The Crucible of Battle (II)','Line-Breaker',[
 ['Hold or Retreat','He holds when fear says flee, and retreats when pride says fight.',['slay',35],'Strategist’s Map'],
 ['Victory Watches','Lady Victory admires his steady hand from above the smoke. A line-holder should look the part: arm yourself.',['gear',3,1,3],'Victory’s Quill Feather'],
 ['Break the Line','The enemy line begins to break.',['boss',0,'Lieutenant’s Standard'],'Broken Standard'],
 ['Among the Fallen','The settlement is saved, but sorrow remains.',['scout',2],'Mourning Ribbon']]);
SQ(6,'Ch 4: The Price of Liberation','Chain-Breaker',[
 ['Beautiful from Afar','Green valleys, guarded gates, and laws that allow no choice.',['scout',3],'Guard-Gate Key'],
 ['Stories in the Cellars','He listens before he acts: the imprisoned, the driven out, the forgotten. In the dark a small creature follows him home. Raise a true companion.',['pet',0],'Whispered Name List'],
 ['Reclaim the Courage','He helps the people organize and protect one another.',['slay',30],'Broken Shackle'],
 ['Closed Roads','Guards and closed roads: the fear of those punished for resisting.',['boss',0,'Warden’s Writ'],'Road Warden’s Seal']]);
SQ(7,'Ch 4: The Price of Liberation (II)','Free-Voice',[
 ['Liberation Is Not a Gift','Freedom must be defended by those who will live with it. The wardens hold the eggs of the free beasts; bring some out.',['egg',3],'Seed of Choice'],
 ['Prison Towers','The towers fall one by one.',['slay',30],'Tower Brick'],
 ['The Gates Open','The city gates open and the people’s voices rise above the walls.',['boss',0,'Tyrant’s Chain'],'Tyrant’s Chain'],
 ['What They Build Beyond','Lady Freedom: “Now they must choose what to build beyond the gate.”',['pay',{c:.3},'Pay for the rebuilding'],'Freedom’s Radiance']]);
SQ(8,'Ch 5: The Last Stand','Line-Holder',[
 ['A Gathering of Fear','Every kingdom sent its last defenders to the final field.',['scout',3],'Soldier’s Letter Home'],
 ['The Lives Behind Them','He speaks of families, homes and the chance of another dawn. Keep the hearths warm: hatch what the wardens brought.',['hatch',5],'Hearth Ember'],
 ['Courage Is Not Fearlessness','Courage is choosing what matters while fear remains. The line needs better steel.',['forge',8,2],'Rallying Banner'],
 ['The Darkness Gathers','The first wave of the darkness breaks against the line.',['boss',0,'Vanguard Horn'],'Dark Vanguard Horn']]);
SQ(9,'Ch 5: The Last Stand (II)','Unyielding',[
 ['The Center of the Line','He fights at the center, through smoke and rain.',['slay',40],'Rain-Soaked Sword Wrap'],
 ['Rally the Faltering','He rallies those who faltered, and he arms himself so they can follow him.',['gear',5,1,6],'Rally Horn'],
 ['The Breach','He holds the breach when the defenders begin to fall back.',['boss',0,'Breach-Lord’s Plate'],'Breach-Lord’s Plate'],
 ['Surrounded','Surrounded, wounded and nearly spent, he refuses to yield.',['frags',['Wave One Sigil','Wave Two Sigil','Wave Three Sigil']],'Unyielding Scar'],
 ['The Darkness Breaks','The tide turns and the field falls silent. Victory sees what it cost.',['boss',2,'Heart of the Darkness'],'Victory’s Solemn Light']]);
SQ(10,'Ch 6: The Elusive Embrace of Peace','Seeker of Calm',[
 ['The Still Water','No armies, no burning towers: still water and mist-wrapped mountains.',['scout',3],'Silver Water Vial'],
 ['Calling for Peace','He calls for Lady Peace and the sanctuary stays distant. Reeds grow where the ore sleeps; cut a flute from the veins.',['mine',20],'Echo Reed Flute'],
 ['Heavier Steps','Each step grows heavier; the calm is almost cruel.',['slay',30],'Weary Boot Charm']]);
SQ(11,'Ch 6: The Elusive Embrace of Peace (II)','Longing Heart',[
 ['Exhaustion or Healing?','Peace hesitates: exhaustion must not be mistaken for healing.',['slay',35],'Mist Lantern'],
 ['Echoes of Old Worlds','Reflections of old trials rise to test him.',['frags',['Echo of the First Trial','Echo of the War','Echo of the Last Stand']],'Echo Fragment'],
 ['The Sanctuary Across the Water','He still cannot cross the water. A rare hatchling may know the way.',['hatch',1,1],'Sanctuary Stone'],
 ['The Voice Under the Arch','A voice from the far shore: “Why do you seek what cannot yet come to you?”',['scout',3],'Dark Arch Pebble']]);
SQ(12,'Ch 7: A Promise Beyond Suffering','Death’s Promise',[
 ['Silent Rivers','The river flows toward the realm of Lady Death.',['scout',3],'River-Stone'],
 ['A Visitor Without Hunger','Death approaches without haste; her eyes hold neither judgment nor hunger.',['talk','Meet Lady Death'],'Night-Wind Thread'],
 ['Not the End of Meaning','“I am the beginning of rest beyond suffering.” He tempers his arms for the last roads.',['forge',12,3],'Twilight Lantern']]);
SQ(13,'Ch 8: The Love That Never Left','Loved in Shadow',[
 ['The Sisters Gather','Death returns to Victory and Freedom with resolve in her face.',['scout',3],'Sisters’ Crest'],
 ['What Can You Offer?','Victory and Freedom ask why Death would seek a mortal whose triumphs they have already seen. Show them what he has become.',['gear',4,2,9],'Questioning Mirror Shard'],
 ['Every Shadow','“I have known him in every shadow: defeat, pain, fear. I have loved him through every trial.”',['frags',['Memory of Defeat','Memory of Pain','Memory of Fear']],'Shadow Memory'],
 ['Peace Follows','Lady Peace is moved, and follows Death through the dark between worlds.',['slay',35],'Peace’s Radiance']]);
SQ(14,'Ch 9: The Final Embrace','Final Rest',[
 ['The Pale Moon','A desolate battlefield beneath a pale moon, where time stands still.',['scout',3],'Pale Moon Shard'],
 ['Broken Stones','The hero lies among broken stones, his spirit nearly spent.',['slay',40],'Cracked Armor Plate'],
 ['Peace Kneels','Peace understands: sometimes peace begins when the struggle is allowed to end. He lays his forged arms before her.',['forge',15,4],'Peace’s Hand'],
 ['Come Now Into My Arms','“Come now into my arms, and rest, my dear hero eternal.”',['talk','Answer Lady Death'],'Death’s Whisper'],
 ['He Allows Himself to Rest','He does not fall in battle this time. He simply allows himself to rest.',['pay',{c:.5,o:.5},'Lay down the sword'],'Last Breath']]);
SQ(15,'Ch 10: Eternity’s Embrace','Eternity’s Embrace',[
 ['Light Without Source','The Realm of Eternity: a light with no source and no shadow.',['scout',3],'Sourceless Light'],
 ['Victory Lowers Her Sword','Lady Victory honors the courage it took to endure. She asks to see the arms he carried through every world.',['gear',11,1,12,5],'Lowered Sword Emblem'],
 ['Freedom Understands','Lady Freedom sees that his last passage was no defeat: the chains of suffering fell away. A bond with a creature is the freest chain of all.',['pet',1],'Open Chain Emblem'],
 ['The Four Sisters Together','Victory, Freedom, Peace and Death are not enemies, nor separate roads.',['slay',40],'Four-Sister Sigil'],
 ['The Thread That Remains','The tapestry is complete, and one golden thread will always shine brighter.',['talk','Complete the tapestry'],'Eternal Golden Thread']],
 {giver:'Chronicler Aeon',smith:'Threadkeeper Lys'});
const SQ_TOTAL=Object.keys(SDEF).reduce((n,k)=>n+SDEF[k].q.length,0);
/* v5_360 SKILL ICONS: every skill type (base + the 40 unique signature skills) has its OWN drawn icon and a short label that is shown at the bottom of the skill button.
   SKI[type] = inner SVG markup on a 24x24 canvas (stroke = currentColor). SKL[type] = label (7 characters or fewer, so it fits inside the round button). */
const SKI={
/* --- Cultivator --- */
pierce:'<path d="M4 20L18 6"/><path d="M19 5l-6 1.5 4.5 4.5z" fill="currentColor"/><path d="M4 20l3-3"/>',
nova:'<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.8M16.2 16.2L19 19M19 5l-2.8 2.8M7.8 16.2L5 19"/>',
mend:'<rect x="4" y="4" width="16" height="16" rx="5"/><path d="M12 8v8M8 12h8"/>',
heal:'<circle cx="12" cy="12" r="9.5" stroke-dasharray="2.5 2.5"/><path d="M12 7v10M7 12h10"/>',
meteor:'<circle cx="16" cy="16" r="4.2" fill="currentColor"/><path d="M12.5 12.5L3 3M13 8L8 3M8 13L3 8"/>',
chain:'<path d="M12 2v7l-5 5M12 9l6 5M7 14v7M18 14v7"/><circle cx="12" cy="2.5" r="1" fill="currentColor"/>',
might:'<path d="M12 3l7 9h-4.5v9h-5v-9H5z" fill="currentColor" fill-opacity=".35"/>',
drain:'<path d="M16 3a9 9 0 1 0 5 13A7 7 0 0 1 16 3z" fill="currentColor" fill-opacity=".35"/>',
fan:'<path d="M12 21L3 9a15 15 0 0 1 18 0z"/><path d="M12 21V7M12 21L7.5 7.8M12 21l4.5-13.2"/>',
strike:'<path d="M5 5l14 14M19 5L5 19"/><path d="M3 8l5-5M21 8l-5-5M3 16l5 5M21 16l-5 5"/>',
cleave:'<path d="M4 7c9 0 14 5 16 13C16 12 11 9 4 7z" fill="currentColor" fill-opacity=".4"/>',
leap:'<path d="M3 20C5 5 19 5 21 20"/><path d="M16.5 16.5l4.5 3.5 1-5.5"/>',
flurry:'<path d="M5 20L10 4M10.5 20L15.5 4M16 20L21 4"/>',
/* --- Night Blade --- */
kunai:'<path d="M12 2l3.5 9L12 17 8.5 11z" fill="currentColor" fill-opacity=".4"/><circle cx="12" cy="20" r="2.4"/>',
shadowstep:'<ellipse cx="7" cy="17" rx="2.3" ry="3.4"/><ellipse cx="17" cy="7" rx="2.3" ry="3.4" fill="currentColor" fill-opacity=".5"/><path d="M10 13.5l1.2-1.2M12.8 10.8l1.2-1.2" stroke-dasharray="1 2"/>',
venom:'<path d="M3 21L14 10"/><path d="M14 10l1.5-1.5"/><path d="M18 3c2.4 3.3 3.2 4.8 3.2 6.2a3.2 3.2 0 0 1-6.4 0C14.8 7.8 15.6 6.3 18 3z" fill="currentColor" fill-opacity=".5"/>',
bladestorm:'<path d="M12 3a9 9 0 0 1 9 9M12 21a9 9 0 0 1-9-9"/><path d="M21 12l-2.4-3.2M21 12l-3.2-2.4M3 12l2.4 3.2M3 12l3.2 2.4"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
smoke:'<circle cx="8" cy="14.5" r="4.3"/><circle cx="14" cy="10" r="5.2"/><circle cx="17.5" cy="16" r="3.8"/>',
execute:'<path d="M12 3a7.5 7.5 0 0 0-4.5 13.5V20h9v-3.5A7.5 7.5 0 0 0 12 3z"/><circle cx="9" cy="11.5" r="1.7" fill="currentColor"/><circle cx="15" cy="11.5" r="1.7" fill="currentColor"/><path d="M10.5 20v-2.5M13.5 20v-2.5"/>',
siphon:'<path d="M12 2.5c4.2 5 6.2 8.2 6.2 11.2a6.2 6.2 0 0 1-12.4 0c0-3 2-6.2 6.2-11.2z" fill="currentColor" fill-opacity=".45"/><path d="M9 14.5c0 1.8 1 3 2.6 3.4"/>',
rush:'<path d="M2 8h9M1 12h12M2 16h9"/><path d="M14 5l7 7-7 7"/>',
/* --- Iron Guardian --- */
bash:'<path d="M10 3l7 2.5V11c0 4.5-3 7.4-7 8.5-4-1.1-7-4-7-8.5V5.5z"/><path d="M19.5 3.5l1.5-1.5M21.5 8h1.5M19 12l1.5 1.5" /><path d="M10 8v7M7 11.5h6"/>',
quake:'<path d="M2 15l5 1.5 3-4.5 4 6 3-3.5 5 1.5"/><path d="M12 3v5M6.5 5l2 3.5M17.5 5l-2 3.5"/>',
bulwark:'<rect x="3.5" y="5" width="17" height="14" rx="1"/><path d="M3.5 9.7h17M3.5 14.3h17M9 5v4.7M15 9.7v4.6M9 14.3V19"/>',
roar:'<path d="M3 10v4h4l7 4V6L7 10z" fill="currentColor" fill-opacity=".35"/><path d="M17 9a4.2 4.2 0 0 1 0 6M19.5 6a8.5 8.5 0 0 1 0 12"/>',
counter:'<path d="M4 12a8 8 0 1 1 3 6.3"/><path d="M4 18.5V12h6.5"/><path d="M12 9v6M9 12h6"/>',
hammer:'<path d="M3 21l9-9"/><path d="M10 5.5l4-2.5 7 7-2.5 4z" fill="currentColor" fill-opacity=".4"/>',
ironskin:'<path d="M7 3.5h10L21 8l-4 3.5V20.5H7V11.5L3 8z" fill="currentColor" fill-opacity=".3"/><path d="M12 8v9"/>',
shockwave:'<path d="M2.5 19a9.5 9.5 0 0 1 19 0M6.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="12" cy="19" r="1.5" fill="currentColor"/><path d="M12 4v2.5"/>',
charge:'<path d="M4 4c0 6 3 9 8 9s8-3 8-9"/><path d="M12 13v8M9 17h6"/><path d="M4 4l2 1.5M20 4l-2 1.5"/>',
/* --- Storm Archer --- */
arrow:'<path d="M2 12h18"/><path d="M20 12l-5-4.5M20 12l-5 4.5"/><path d="M2 12L.8 8.5M2 12l-1.2 3.5M6 12L4.8 8.5M6 12l-1.2 3.5"/>',
volley:'<path d="M12 21V6M12 6l-3.2 3.4M12 6l3.2 3.4M5.5 21V11M5.5 11l-2.2 2.4M5.5 11l2.2 2.4M18.5 21V11M18.5 11l-2.2 2.4M18.5 11l2.2 2.4"/>',
eagle:'<path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.3" fill="currentColor" fill-opacity=".5"/>',
rain:'<path d="M7 11a4 4 0 0 1-.6-7.9A5.2 5.2 0 0 1 16.5 4a3.6 3.6 0 0 1 .5 7z"/><path d="M8 14.5l-2 6M13 14.5l-2 6M18 14.5l-2 6"/>',
blast:'<path d="M12 1.5l2.2 6 5.8-2.4-2.6 5.8 5.2 3.1-6 1.3.6 6.2-5.2-3.6L6.8 21l.7-6.2-6-1.4L6.7 10 4 4.2l5.8 2.4z" fill="currentColor" fill-opacity=".4"/>',
gale:'<path d="M2 8h11a3 3 0 1 0-3-3M2 13h15a3 3 0 1 1-3 3M2 18h7"/>',
trap:'<path d="M3 15a9 4 0 0 0 18 0"/><path d="M3 15l2.5-6 2.7 6 3.8-6 3.8 6 2.7-6 2.5 6"/>',
stormarrow:'<path d="M3 21L19 5"/><path d="M19 5h-6.5M19 5v6.5"/><path d="M5 8l4-1-2 4 3.5-1L8 16" />',
/* --- Spirit Summoner --- */
wolves:'<path d="M4.5 3l3.7 4.5h7.6L19.5 3v10c0 4.5-3.4 8-7.5 8s-7.5-3.5-7.5-8z" fill="currentColor" fill-opacity=".25"/><circle cx="9" cy="12" r="1.3" fill="currentColor"/><circle cx="15" cy="12" r="1.3" fill="currentColor"/><path d="M10.5 17l1.5 1.2 1.5-1.2"/>',
soulburst:'<circle cx="12" cy="12" r="4" fill="currentColor" fill-opacity=".5"/><circle cx="12" cy="12" r="8.5" stroke-dasharray="3 3"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
soulheal:'<path d="M12 21S3.5 15.5 3.5 9.3A4.8 4.8 0 0 1 12 6.8 4.8 4.8 0 0 1 20.5 9.3C20.5 15.5 12 21 12 21z"/><path d="M12 10v5M9.5 12.5h5"/>',
wail:'<path d="M5.5 21V10.5a6.5 6.5 0 0 1 13 0V21l-2.2-2.2L14 21l-2-2.2L10 21l-1.8-2.2z"/><circle cx="9.5" cy="10" r="1.2" fill="currentColor"/><circle cx="14.5" cy="10" r="1.2" fill="currentColor"/><ellipse cx="12" cy="14.5" rx="1.4" ry="1.8"/>',
chains:'<rect x="2.5" y="8" width="11" height="8" rx="4"/><rect x="10.5" y="8" width="11" height="8" rx="4"/>',
harvest:'<path d="M5 22L16 7"/><path d="M16 7c2.5-3 5-3.5 6.5-2.5-.8 4.5-4.5 7-9 6.5" fill="currentColor" fill-opacity=".4"/>',
guardian:'<circle cx="12" cy="9" r="3.2"/><path d="M5.5 21c0-4.5 3-7 6.5-7s6.5 2.5 6.5 7z"/><ellipse cx="12" cy="3.3" rx="3.5" ry="1.1"/>',
spiritbomb:'<circle cx="12" cy="11" r="6" fill="currentColor" fill-opacity=".45"/><path d="M12 2.5v2.2M3.5 11h2.2M18.3 11h2.2M6 5l1.6 1.6M18 5l-1.6 1.6"/><path d="M7 21c1.5-2 3.2-3 5-3s3.5 1 5 3"/>',
/* --- signature skills --- */
sg_c25:'<path d="M12 2l2.6 7.4L22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z" fill="currentColor" fill-opacity=".4"/>',
sg_c50:'<path d="M12 2.5l7.5 4.2v10.6L12 21.5l-7.5-4.2V6.7z"/><path d="M8.5 15.5l7-7M8.5 11.5l3.5-3.5"/>',
sg_c100:'<path d="M12 18c-3.5-1.5-5.5-5-5-9 3 .5 4.5 2.5 5 5 .5-2.5 2-4.5 5-5 .5 4-1.5 7.5-5 9z" fill="currentColor" fill-opacity=".4"/><circle cx="12" cy="12" r="10" stroke-dasharray="1.5 3"/><path d="M12 18v3"/>',
sg_c200:'<path d="M5.5 2.5v11M3 13.5h5L5.5 20zM12 4.5v11M9.5 15.5h5L12 22zM18.5 2.5v11M16 13.5h5L18.5 20z"/>',
sg_c300:'<path d="M12 3l8.5 6.2-3.2 10H6.7L3.5 9.2z"/><circle cx="12" cy="3" r="1.6" fill="currentColor"/><circle cx="20.5" cy="9.2" r="1.6" fill="currentColor"/><circle cx="17.3" cy="19.2" r="1.6" fill="currentColor"/><circle cx="6.7" cy="19.2" r="1.6" fill="currentColor"/><circle cx="3.5" cy="9.2" r="1.6" fill="currentColor"/>',
sg_c500:'<circle cx="8.5" cy="7.5" r="2.6"/><path d="M3.5 20c0-4.5 2.2-6.5 5-6.5s5 2 5 6.5z"/><circle cx="16.5" cy="7.5" r="2.6" stroke-dasharray="2 2"/><path d="M13 14.2c.8-.5 1.7-.7 2.5-.7 2.7 0 5 2 5 6.5h-4.5" stroke-dasharray="2 2"/>',
sg_c750:'<path d="M12 2v14M9 16h6M12 16v6"/><path d="M12 2l-2 4.5M12 2l2 4.5"/><path d="M4 5l3.5 3M20 5l-3.5 3M3 11h3M18 11h3"/>',
sg_c1000:'<circle cx="12" cy="12" r="10.5"/><path d="M7 11.5l5-5 5 5M7 17l5-5 5 5"/>',
sg_n25:'<path d="M3 7l5 5-5 5" opacity=".3"/><path d="M9.5 7l5 5-5 5" opacity=".6"/><path d="M16 7l5 5-5 5"/>',
sg_n50:'<path d="M12 20.5S3.5 15 3.5 9a4.5 4.5 0 0 1 8.5-2A4.5 4.5 0 0 1 20.5 9c0 6-8.5 11.5-8.5 11.5z"/><path d="M4 4l16 16"/>',
sg_n100:'<circle cx="12" cy="12" r="9.5"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>',
sg_n200:'<path d="M12 21L3.5 5M12 21L8 3M12 21V2M12 21L16 3M12 21L20.5 5"/><circle cx="3.5" cy="5" r=".9" fill="currentColor"/><circle cx="12" cy="2" r=".9" fill="currentColor"/><circle cx="20.5" cy="5" r=".9" fill="currentColor"/>',
sg_n300:'<circle cx="12" cy="6" r="3.2"/><circle cx="18" cy="10.5" r="3.2"/><circle cx="15.7" cy="17.5" r="3.2"/><circle cx="8.3" cy="17.5" r="3.2"/><circle cx="6" cy="10.5" r="3.2"/><circle cx="12" cy="12.5" r="1.8" fill="currentColor"/>',
sg_n500:'<path d="M12 2L5 12v9l3-2 2 2 2-3 2 3 2-2 3 2v-9z" fill="currentColor" fill-opacity=".25"/><circle cx="12" cy="12" r="2.8" fill="currentColor"/>',
sg_n750:'<circle cx="12" cy="12" r="5" fill="currentColor" fill-opacity=".5"/><path d="M3.5 3.5l17 17M20.5 3.5l-17 17"/>',
sg_n1000:'<path d="M3.5 3.5l5 5M8.5 3.5l-5 5M15.5 3.5l5 5M20.5 3.5l-5 5M3.5 15.5l5 5M8.5 15.5l-5 5M15.5 15.5l5 5M20.5 15.5l-5 5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
sg_g25:'<path d="M5.5 18.5L3.5 12l5-7 7.5 1.5 4.5 6-3 7z" fill="currentColor" fill-opacity=".3"/><path d="M8.5 5l2.5 6 5-5M11 11l-1.5 7M11 11l9.5 1.5"/>',
sg_g50:'<path d="M4 21C4 10 12 14 12 3"/><path d="M6.5 14.5l-3-1M8.5 12l3-1.2M12 9l-3-2.2M12 6l3.5-.5M5 18.5l-2.5.5M20 8l-4 2M20 14l-4 1"/>',
sg_g100:'<path d="M3 9h10V4.5l8.5 7.5-8.5 7.5V15H3z" fill="currentColor" fill-opacity=".4"/>',
sg_g200:'<path d="M8 3h8M9 3c-.5 3-4 4.5-4 9.5C5 17.5 8 21.5 12 21.5s7-4 7-9C19 7.5 15.5 6 15 3"/><circle cx="12" cy="13.5" r="3"/>',
sg_g300:'<path d="M6 21.5V2.5"/><path d="M6 3.5h13l-3.5 4.5 3.5 4.5H6z" fill="currentColor" fill-opacity=".4"/>',
sg_g500:'<path d="M1.5 20.5L9 7.5l4 6.5 3-4.5 6.5 11z" fill="currentColor" fill-opacity=".3"/><path d="M12 2v3.5M7.5 3.5l1.2 2.5M16.5 3.5l-1.2 2.5"/>',
sg_g750:'<path d="M5.5 21V9.5L4 4h4v2.5h2V4h4v2.5h2V4h4l-1.5 5.5V21z" fill="currentColor" fill-opacity=".25"/><path d="M10 21v-4.5a2 2 0 0 1 4 0V21"/>',
sg_g1000:'<path d="M3 18.5L5 7l4.5 5L12 4l2.5 8L19 7l2 11.5z" fill="currentColor" fill-opacity=".35"/><path d="M4 21.5h16"/>',
sg_a25:'<path d="M3 20.5C3 11 9 4.5 21 4c-.5 8-5 12.5-12.5 12.5z" fill="currentColor" fill-opacity=".3"/><path d="M3 20.5L15 9M10 15l5-.5M12.5 11.5l4.5-.5"/>',
sg_a50:'<path d="M12 2c1.5 4 6.5 6.5 6.5 12a6.5 6.5 0 0 1-13 0c0-3 1.5-4.5 3-6.5.5 1.5 1.2 2 2.5 2C10 7 10 4.5 12 2z" fill="currentColor" fill-opacity=".4"/><path d="M12 21.5v-5M9.5 14.5L12 12l2.5 2.5"/>',
sg_a100:'<path d="M5 2.5l3 11M5.5 13.5L4.5 10.5M5.5 13.5L8 11.5M12 2.5l3 11M12.5 13.5l-1-3M12.5 13.5L15 11.5M19 2.5l3 11M19.5 13.5l-1-3M19.5 13.5L22 11.5"/><path d="M3 20h18" stroke-dasharray="2 2.5"/>',
sg_a200:'<circle cx="12" cy="4.5" r="2.6"/><circle cx="4.5" cy="17.5" r="2.6"/><circle cx="19.5" cy="17.5" r="2.6"/><circle cx="12" cy="13" r="1.6" fill="currentColor"/><path d="M12 7.1V11.5M6.5 16l4-2.2M17.5 16l-4-2.2" stroke-dasharray="1.5 2"/>',
sg_a300:'<path d="M2.5 19L8.5 6l5 11 3.5-7.5"/><path d="M17 9.5l4.5-5M21.5 4.5h-5M21.5 4.5v5"/><circle cx="8.5" cy="6" r="1.3" fill="currentColor"/><circle cx="13.5" cy="17" r="1.3" fill="currentColor"/>',
sg_a500:'<circle cx="12" cy="12" r="7.5"/><path d="M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',
sg_a750:'<path d="M12 2.5l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3L12 17l-5.7 3 1.1-6.3L2.8 9.2l6.4-.9z" fill="currentColor" fill-opacity=".4"/>',
sg_a1000:'<path d="M3 5h18M5.5 10h13M8.5 15h7M11 20h2"/><path d="M13.5 8l-2 3 3 .5-2 3" />',
sg_s25:'<path d="M12 1.5V4M9.5 4h5M8.5 6.5h7c1 3.5 1 7.5 0 11h-7c-1-3.5-1-7.5 0-11z"/><path d="M9.5 20h5"/><path d="M12 9.5c1.3 1.8 2 2.6 2 3.8a2 2 0 0 1-4 0c0-1.2.7-2 2-3.8z" fill="currentColor"/>',
sg_s50:'<path d="M12 21c-3.2 0-5.5-2.2-5.5-4.5 0-3 3-4.5 5.5-4.5s5.5 1.5 5.5 4.5c0 2.3-2.3 4.5-5.5 4.5z" fill="currentColor" fill-opacity=".35"/><circle cx="5" cy="10.5" r="2"/><circle cx="9.5" cy="5.5" r="2"/><circle cx="14.5" cy="5.5" r="2"/><circle cx="19" cy="10.5" r="2"/>',
sg_s100:'<circle cx="12" cy="3.5" r="1.8"/><circle cx="19.5" cy="7.8" r="1.8"/><circle cx="19.5" cy="16.2" r="1.8"/><circle cx="12" cy="20.5" r="1.8"/><circle cx="4.5" cy="16.2" r="1.8"/><circle cx="4.5" cy="7.8" r="1.8"/><circle cx="12" cy="12" r="2.6" fill="currentColor" fill-opacity=".5"/>',
sg_s200:'<path d="M12 2.5v19M2.5 12h19M5.3 5.3l13.4 13.4M18.7 5.3L5.3 18.7"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="8"/>',
sg_s300:'<path d="M9 18V6.5l10-2.2V16"/><circle cx="6.5" cy="18" r="2.8" fill="currentColor" fill-opacity=".5"/><circle cx="16.5" cy="16" r="2.8" fill="currentColor" fill-opacity=".5"/>',
sg_s500:'<path d="M2.5 14c3-7 6-7 9.5 0s6.5 7 9.5 0"/><circle cx="21.5" cy="14" r="1.5" fill="currentColor"/><path d="M20 11l1.5-3M22.5 12l1.2-2"/><path d="M8 9.5L7 6.5M12 12.2l.5-3.2M16 9.5l1-3"/>',
sg_s750:'<path d="M7 3l2.5 3.5h5L17 3v7.5c0 3.5-2.3 6-5 6s-5-2.5-5-6z" fill="currentColor" fill-opacity=".3"/><path d="M2.5 9l1.5 2v4.5l2.5 3" opacity=".6"/><path d="M21.5 9L20 11v4.5L17.5 18.5" opacity=".6"/><path d="M12 16.5v5"/>',
sg_s1000:'<path d="M4.5 21.5V11a7.5 7.5 0 0 1 15 0v10.5z"/><path d="M9 21.5V12.5a3 3 0 0 1 6 0v9"/><path d="M12 2v2M3 4l1.5 1.5M21 4l-1.5 1.5"/>'
};
const SKL={pierce:'Pierce',nova:'Nova',mend:'Mend',heal:'Ward',meteor:'Meteor',chain:'Chain',might:'Might',drain:'Drain',fan:'Fan',strike:'Strike',cleave:'Cleave',leap:'Leap',flurry:'Flurry',
kunai:'Kunai',shadowstep:'Step',venom:'Venom',bladestorm:'Dance',smoke:'Smoke',execute:'Mark',siphon:'Fang',rush:'Rush',
bash:'Bash',quake:'Quake',bulwark:'Bulwark',roar:'War Cry',counter:'Counter',hammer:'Hammer',ironskin:'Iron',shockwave:'Seismic',charge:'Charge',
arrow:'Arrow',volley:'Volley',eagle:'Eagle',rain:'Rain',blast:'Explode',gale:'Gale',trap:'Trap',stormarrow:'Storm',
wolves:'Wolves',soulburst:'Burst',soulheal:'Soul',wail:'Wail',chains:'Chains',harvest:'Harvest',guardian:'Guard',spiritbomb:'Bomb',
sg_c25:'Breath',sg_c50:'Mirror',sg_c100:'Lotus',sg_c200:'Swords',sg_c300:'Cycle',sg_c500:'Clone',sg_c750:'Split',sg_c1000:'Ascend',
sg_n25:'Image',sg_n50:'Vampire',sg_n100:'Death',sg_n200:'Needles',sg_n300:'Bloom',sg_n500:'Verdict',sg_n750:'Eclipse',sg_n1000:'Havoc',
sg_g25:'Stone',sg_g50:'Thorns',sg_g100:'Rush',sg_g200:'Vessel',sg_g300:'Banner',sg_g500:'Crash',sg_g750:'Golems',sg_g1000:'Avatar',
sg_a25:'Windrun',sg_a50:'Phoenix',sg_a100:'Skyfall',sg_a200:'Traps',sg_a300:'Bounce',sg_a500:'Sniper',sg_a750:'Stars',sg_a1000:'Tempest',
sg_s25:'Lantern',sg_s50:'Frenzy',sg_s100:'Ghosts',sg_s200:'Web',sg_s300:'Chorus',sg_s500:'Dragon',sg_s750:'Legion',sg_s1000:'Gate'};
/* skIco(type) -> the skill's SVG icon (inherits the skill colour through currentColor); '' when the type has none (the caller then falls back to the old glyph) */
const skIco=t=>SKI[t]?'<svg class="ski" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+SKI[t]+'</svg>':'';
/* ---------- input ---------- */
const keys={};
window.addEventListener('keydown',e=>{
  if(!started)return;
  if(e.target&&e.target.tagName==='INPUT')return;
  const k=e.key.toLowerCase();
  if(k==='enter'){e.preventDefault();openChat();return}
  if(['arrowup','arrowdown','arrowleft','arrowright',' '].includes(k))e.preventDefault();
  keys[k]=true;
  if(e.repeat)return;
  if(SLOTKEYS.includes(k))manualSkill(SLOTKEYS.indexOf(k));else if(k==='q')usePot('hp');else if(k==='z')usePot('qi');else if(k==='y')usePot('ck');else if(k==='x')useTp();else if(k==='b')toggleBag();else if(k==='n')openShop();else if(k==='j')qOpenDlg(null);else if(k==='m')toggleMap();else if(k==='k')toggleBook();else if(k==='i')togglePchat();else if(k==='v')toggle3D();else if(k==='p')togglePvpMode();else if(k==='l')cycleSkin(); /* v5_280 Look moved from C to L */ else if(k==='c'){if(P.runT>=SPRINT_SHOW_T||P.sprT>0)P.sprT=SPRINT_T} /* v5_280 C = Sprint (only while the button is showing) */
  else if(k===' ')doJump(); /* v5_169 Space = jump (attack nearest is F) */
  else if(k==='e')startMine();
  else if(k==='f'){const m=(P.sel&&!P.sel.dead&&!P.sel.isPl)?P.sel:nearest(320);if(m){P.target=m;P.task=null;P.mv=null;P.fatk=true}} /* F = attack nearest */
  else if(k==='o')openForge();else if(k==='u'){$('nest').hidden?nestOpen():nestClose()}else if(k==='g')openWorlds();else if(k==='h')openWh();
  else if(k==='escape'){nestClose();cpHide();$('forge').hidden=true;$('worlds').hidden=true;$('book').hidden=true;$('wardrobe').hidden=true;$('menu').hidden=true;statsToggle(false);if(!$('bag').hidden)closeBag();$('shop').hidden=true;closeWh()}
});
window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false});
$('bChat').addEventListener('click',toggleChat);
$('bQuest').addEventListener('click',()=>qToggleLog()); /* v5_414 Quest button under Chat: opens / closes the quest log */
window.addEventListener('blur',()=>{for(const k in keys)keys[k]=false});

let cam={x:0,y:0};
const camDrag={on:false,x:0,y:0,moved:0,t:-1e9};
cv.style.touchAction='none';
cv.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&(e.button===2||e.button===1)){camDrag.on=true;camDrag.x=e.clientX;camDrag.y=e.clientY;camDrag.moved=0}});
window.addEventListener('pointermove',e=>{
  if(!camDrag.on||e.pointerType!=='mouse'||!(e.buttons&6)){if(camDrag.on&&!(e.buttons&6))camDrag.on=false;return}
  const dx=e.clientX-camDrag.x,dy=e.clientY-camDrag.y;camDrag.x=e.clientX;camDrag.y=e.clientY;camDrag.moved+=Math.abs(dx)+Math.abs(dy);
  if(camDrag.moved>6){camDrag.t=performance.now();camAdj(-dx*.006,dy*.004)}
});
window.addEventListener('pointerup',e=>{if(camDrag.on&&e.pointerType==='mouse'){camDrag.on=false;if(camDrag.moved>6)camDrag.t=performance.now()}});
/* two-finger camera on touch screens: sideways = rotate, up/down = tilt, pinch = zoom */
const camTouch=new Map();let camMid=null,camDist=0;
function camTouchInfo(){const a=[...camTouch.values()];if(a.length<2)return null;return{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}}
cv.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;if(e.isPrimary)camTouch.clear(); /* v5_312 a first finger can only be alone: drop fingers whose pointerup was missed (they made every later tap look like a two-finger gesture and the tap did nothing) */ camTouch.set(e.pointerId,{x:e.clientX,y:e.clientY});if(camTouch.size===2){P.mv=null;const i=camTouchInfo();camMid={x:i.x,y:i.y};camDist=i.d}});
window.addEventListener('pointermove',e=>{
  if(e.pointerType!=='touch'||!camTouch.has(e.pointerId))return;
  camTouch.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const i=camTouchInfo();if(!i||!camMid)return;
  if(camDist>20&&i.d>20&&MODE3D)T3.zoom=clamp(T3.zoom*camDist/i.d,ZOOM_MIN,2.2);
  camMid={x:i.x,y:i.y};camDist=i.d;P.mv=null;
});
/* v5_110 CONTROLS. PC: left click = move (marker shows where) / select / attack, right-drag or middle-drag = rotate + tilt, wheel = zoom, left click on a player = select, right click on a player = attack (PvP).
   Phone: one tap = move (or select a monster / player / ore), touch and drag = rotate + tilt, pinch = zoom, double tap on a monster or player = attack. */
const TAP_SLOP=16; /* v5_312 touch: a tap may wobble up to 16 px (was 10: a normal finger tap on a phone was often read as a camera drag and ignored) */
const lc={id:null,x:0,y:0,sx:0,sy:0,moved:0,ev:null};
cv.addEventListener('pointerdown',e=>{
  if(e.pointerType==='mouse'&&e.button!==0){lc.id=null;return}
  if(e.pointerType==='touch'&&camTouch.size>=2){lc.id=null;return} /* second finger: two-finger camera takes over */
  lc.id=e.pointerId;lc.x=e.clientX;lc.y=e.clientY;lc.sx=e.clientX;lc.sy=e.clientY;lc.moved=0;lc.ev={clientX:e.clientX,clientY:e.clientY,pointerType:e.pointerType,button:0,cam:snapCam()}; /* v5_312 the camera as it was when you pressed (it keeps moving until you release) */
});
window.addEventListener('pointermove',e=>{
  if(lc.id===null||e.pointerId!==lc.id)return;
  if(e.pointerType==='touch'&&camTouch.size>=2){lc.id=null;return}
  const dx=e.clientX-lc.x,dy=e.clientY-lc.y;lc.x=e.clientX;lc.y=e.clientY;lc.moved+=Math.abs(dx)+Math.abs(dy);
  if(lc.moved>TAP_SLOP&&e.pointerType!=='mouse'){camAdj(-dx*.006,dy*.004)}
});
const lcEnd=e=>{if(lc.id===null||e.pointerId!==lc.id)return;const was=e.type==='pointerup'&&(e.pointerType==='mouse'?Math.hypot(e.clientX-lc.sx,e.clientY-lc.sy)<=22:lc.moved<=TAP_SLOP); /* v5_276 mouse: a click counts when the pointer ends within 22 px of where it went down (before: total path <= 8 px, so a slightly shaky click did nothing) */lc.id=null;if(was)cvClick(lc.ev)};
window.addEventListener('pointerup',lcEnd);window.addEventListener('pointercancel',lcEnd);
const camTouchEnd=e=>{if(e.pointerType!=='touch')return;camTouch.delete(e.pointerId);camMid=null};
window.addEventListener('pointerup',camTouchEnd);window.addEventListener('pointercancel',camTouchEnd);
addEventListener('keydown',e=>{
  if(!started||/INPUT|TEXTAREA/.test((document.activeElement||{}).tagName||''))return;
  if(e.key==='['){camAdj(-.12,0)}else if(e.key===']'){camAdj(.12,0)}else if(e.key==='PageUp'){camAdj(0,.06)}else if(e.key==='PageDown'){camAdj(0,-.06)}else if(e.key==='Home'){camView.yaw=0;camView.tilt=CAM_TILT0}
});
cv.addEventListener('contextmenu',e=>{
  e.preventDefault();
  if(e.pointerType==='touch')return; /* a long press on a phone is not a click */
  if(performance.now()-camDrag.t<450)return; /* a right-drag rotated the camera */
  if(!started||P.dead>0||!$('forge').hidden)return;
  const r=cv.getBoundingClientRect(),w3=(MODE3D&&T3.r)?pick3(e):null,wx=w3?w3.x:e.clientX-r.left+cam.x,wy=w3?w3.y:e.clientY-r.top+cam.y;
  const q=MP?(scrPick(e,[...NET.peers.values()].filter(o=>!o.dead))||peerAt(wx,wy,w3?20:0)):null;
  /* v5_110 right button: drag = rotate the camera; a plain right click on a player = PvP select / attack. (Moving is the LEFT click again.) */
  if(!q)return;
  P.sel=q;startPvp(q);        /* v5_336 right click on a player = select AND attack (left click only selects, see cvClick0) */
});
let tapO=null,tapT=0;
/* v5_312 snapCam / cvClick: the tap is resolved with the camera of the moment you PRESSED (the player keeps running until you release, which moved the camera and put the destination beside the spot you pointed at) */
function snapCam(){if(!(MODE3D&&T3.r&&T3.cam))return null;const c=T3.cam;return{p:c.position.clone(),w:c.matrixWorld.clone(),i:c.matrixWorldInverse.clone()}}
function cvClick(e){
  const s=e.cam&&T3.cam?e.cam:null;let b=null;
  if(s){const c=T3.cam;b={p:c.position.clone(),w:c.matrixWorld.clone(),i:c.matrixWorldInverse.clone()};c.position.copy(s.p);c.matrixWorld.copy(s.w);c.matrixWorldInverse.copy(s.i)}
  try{cvClick0(e)}finally{if(b){const c=T3.cam;c.position.copy(b.p);c.matrixWorld.copy(b.w);c.matrixWorldInverse.copy(b.i)}}
}
function cvClick0(e){
  if(!started||P.dead>0||!$('forge').hidden)return;
  const r=cv.getBoundingClientRect();
  const w3=(MODE3D&&T3.r)?pick3(e):null,sky3=MODE3D&&T3.r&&!w3,wx=w3?w3.x:sky3?NaN:e.clientX-r.left+cam.x,wy=w3?w3.y:sky3?NaN:e.clientY-r.top+cam.y,ex=w3?20:0; /* v5_312 a click on the sky has no ground point: NaN so it can no longer 'hit' the shop / an ore / a monster through made-up 2D coordinates */
  if(inTown()&&dist(NPC.x,NPC.y,wx,wy)<46+ex){openShop();return}
  {const qn=qNpcAt(wx,wy,56+ex);if(qn){qTalk(qn);return}} /* v5_384 quest NPCs */
  /* touch: tapping another player SELECTS them (no right-click on a phone); the action bar under the target frame offers Inspect / Attack / Party / Friend / Whisper */
  /* v5_336 mouse: a LEFT click on another player now SELECTS them too (right click attacks, see the contextmenu handler). Touch: tap selects, double tap attacks. */
  if(MP){
    const touch=PHONE||e.pointerType==='touch'||e.pointerType==='pen';
    const q=scrPick(e,[...NET.peers.values()].filter(o=>!o.dead))||peerAt(wx,wy,touch?ex+14:ex+6);
    if(q){
      const now=performance.now();
      if(touch&&P.sel===q&&tapO===q&&now-tapT<450){tapT=0;startPvp(q);return} /* v5_110 double tap on a player = attack (PvP) */
      P.sel=q;if(P.target&&P.target!==q)P.target=null;tapO=q;tapT=now;return}
  }
  /* monsters: 1st left click SELECTS (nothing attacks yet), 2nd left click on the same monster ATTACKS it */
  if(!pvpOnly()){
    let m=scrPick(e,mons.filter(o=>!o.dead&&!o.pend));
    if(!m){let bd=1e9;for(const o of mons){if(o.dead)continue;const d=dist(o.x,o.y,wx,wy);if(d<o.r+(e.pointerType==='mouse'?32:50)+ex&&d<bd){bd=d;m=o}}} /* v5_109 bigger click area; v5_276 smaller for the mouse (a click NEAR a monster used to select it instead of walking) */
    if(m){
      const now=performance.now(),touch=e.pointerType==='touch'||e.pointerType==='pen';
      /* mouse: 2nd click on the selected monster attacks; touch: DOUBLE TAP (within 0.45 s) attacks, a single tap only selects */
      if(P.sel===m&&(!touch||(tapO===m&&now-tapT<450))){P.target=m;P.task=null;P.mv=null;P.fol=null;tapT=0}
      else{P.sel=m;tapO=m;tapT=now}
      return}
  }
  /* players: left click selects (above), right click attacks (contextmenu handler) */
  for(const o of ores){
    if(o.cd<=0&&dist(o.x,o.y,wx,wy)<50+ex){P.sel=null;P.task=o;P.target=null;P.mv=null;P.fol=null;P.mine=0;return}
  }
  /* v5_110 left click / single tap on the ground = move there. A ripple + a marker on the ground show the destination. */
  let gx=wx,gy=wy;if(MODE3D&&T3.r&&!w3){const h=skyHeading(e);if(!h)return;gx=P.x+h.x*600;gy=P.y+h.y*600}
  {const dc=dist(gx,gy,C,C);if(dc>RIM-60){gx=C+(gx-C)/dc*(RIM-60);gy=C+(gy-C)/dc*(RIM-60)}} /* v5_312 the world-edge clamp now also applies to a normal ground click */ /* v5_276 clicked the sky / above the horizon: walk 600 units toward that direction */
  if(PHONE&&P.tapMove===false)return; /* v5_134 phone option 'Tap to move' is off: the joystick is the only way to walk (monsters, ore and the shop can still be tapped) */
  P.sel=null;P.mv={x:gx,y:gy};P.target=null;P.task=null;P.fol=null;stopMine('Auto-mine off.');
  ring(gx,gy,46,'#8ff0c4');ring(gx,gy,26,'#ffffff');
}

function applyJoySize(){document.documentElement.classList.toggle('joysm',!!P.joySmall)} /* v5_279 */
const joy={x:0,y:0,id:null};
const joyEl=$('joy'),joyKnob=joyEl.firstElementChild;
function joyMove(e){
  const r=joyEl.getBoundingClientRect();
  let dx=e.clientX-(r.left+r.width/2),dy=e.clientY-(r.top+r.height/2);
  const l=Math.hypot(dx,dy),m=r.width/2;
  if(l>m){dx=dx/l*m;dy=dy/l*m}
  joy.x=dx/m;joy.y=dy/m;
  joyKnob.style.transform='translate('+dx+'px,'+dy+'px)';
}
joyEl.addEventListener('pointerdown',e=>{joy.id=e.pointerId;joyEl.setPointerCapture(e.pointerId);joyMove(e)});
joyEl.addEventListener('pointermove',e=>{if(e.pointerId===joy.id)joyMove(e)});
function joyEnd(e){if(e.pointerId!==joy.id)return;joy.id=null;joy.x=joy.y=0;joyKnob.style.transform=''}
joyEl.addEventListener('pointerup',joyEnd);joyEl.addEventListener('pointercancel',joyEnd);
/* v5_117 TAPS WHILE THE JOYSTICK IS HELD: phones often do not send a 'click' for a tap made while another finger is already down (the joystick finger),
   so every button that listens for 'click' (Auto, Mine, Land, menu and bag icons, ...) looked dead while walking. Here a tap on such a control made during a
   multi-finger touch fires the click itself on release, and the browser's own (late or duplicate) click for that tap is swallowed so it never runs twice.
   Skill slots, Attack, Dodge and the potion buttons already react on pointerdown and are left alone. A single-finger tap is untouched. */
(function(){
  const SEL='button,[role="button"],.ic,label,a[href],input[type="checkbox"],input[type="radio"]';
  const act=new Set(),tap=new Map();let blockEl=null,blockUntil=0,synth=false;
  const skip=el=>el.disabled||(el.closest&&el.closest('.sk,#dodge,#joy,#saver,#bPot,#bPotQ,#bTp'));
  window.addEventListener('pointerdown',e=>{
    if(e.pointerType!=='touch')return;
    const other=act.size>0;act.add(e.pointerId);
    const el=e.target&&e.target.closest?e.target.closest(SEL):null;
    if(el&&!skip(el))tap.set(e.pointerId,{el,x:e.clientX,y:e.clientY,multi:other});
  },true);
  window.addEventListener('pointerup',e=>{
    if(e.pointerType!=='touch')return;
    const rec=tap.get(e.pointerId),multi=act.size>1;act.delete(e.pointerId);tap.delete(e.pointerId);
    if(!rec||!(rec.multi||multi))return;                              /* single-finger tap: the browser handles it */
    if(Math.hypot(e.clientX-rec.x,e.clientY-rec.y)>14)return;         /* it was a drag, not a tap */
    const t=document.elementFromPoint(e.clientX,e.clientY);
    if(!t||!(t===rec.el||rec.el.contains(t)))return;                  /* released off the button */
    blockEl=rec.el;blockUntil=performance.now()+600;synth=true;
    try{rec.el.click()}catch(_){}finally{synth=false}
  },true);
  window.addEventListener('pointercancel',e=>{act.delete(e.pointerId);tap.delete(e.pointerId)},true);
  window.addEventListener('click',e=>{                                /* swallow the browser's own click for a tap we already handled */
    if(synth||!blockEl||performance.now()>blockUntil)return;
    if(e.target===blockEl||blockEl.contains(e.target)){e.stopPropagation();e.preventDefault();blockEl=null}
  },true);
})();

/* v5_109 SCREEN SAVER / LOCK: while auto-hunt or auto-mine is on and nobody touched the screen for SAVER_IDLE seconds (v5_123: 300 = 5 minutes; any click / tap / key / wheel / drag resets it, plain mouse-cursor movement does not), a dark screen covers the game so a stray touch cannot do anything.
   Slide the handle to the right to unlock. The game keeps running underneath; the 3D world is not drawn meanwhile. */
const SAVER_IDLE=300,SV={on:false,last:performance.now(),t0:0,exp:0,coins:0,lvl:0,el:null,ex:0};
function saverTouch(){if(!SV.on)SV.last=performance.now()}
for(const ev of ['pointerdown','keydown','wheel'])window.addEventListener(ev,saverTouch,{capture:true,passive:true});
window.addEventListener('pointermove',e=>{if(e.buttons>0||e.pointerType==='touch')saverTouch()},{capture:true,passive:true}); /* v5_123: dragging (joystick, camera) is activity; a mouse cursor that just moves is not */
function saverBuild(){
  const d=document.createElement('div');d.id='saver';
  d.innerHTML='<div class="svbox"><div class="svt">World of Ascension</div><div class="svm" id="svMode"></div><div class="svs" id="svStat"></div><div class="svh" id="svHp"><i></i></div></div><div class="svsl" id="svSl"><div class="svk" id="svK">&#10095;&#10095;</div><span>Slide to unlock</span></div>';
  document.body.appendChild(d);SV.el=d;
  const k=d.querySelector('#svK'),sl=d.querySelector('#svSl');let drag=null;
  const max=()=>sl.clientWidth-k.offsetWidth-8;
  k.addEventListener('pointerdown',e=>{e.preventDefault();k.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,o:SV.ex}});
  k.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;SV.ex=clamp(drag.o+e.clientX-drag.x,0,max());k.style.transform='translateX('+SV.ex+'px)'});
  const end=e=>{if(!drag||e.pointerId!==drag.id)return;drag=null;if(SV.ex>=max()*.85)saverOff();else{SV.ex=0;k.style.transition='transform .2s';k.style.transform='';setTimeout(()=>k.style.transition='',220)}};
  k.addEventListener('pointerup',end);k.addEventListener('pointercancel',end);
  /* swallow everything else so nothing reaches the game */
  for(const ev of ['pointerdown','pointerup','click','touchstart','touchend','contextmenu','wheel'])d.addEventListener(ev,e=>{if(e.target!==k)e.stopPropagation();if(ev==='contextmenu'||ev==='wheel')e.preventDefault()},{passive:false});
}
function saverOn(manual){
  if(SV.on)return;if(!SV.el)saverBuild();
  SV.manual=!!manual;SV.on=true;SV.t0=performance.now();SV.exp=0;SV.coins=P.coins;SV.lvl=P.lvl;SV.ex=0;$('svK').style.transform='';
  SV.el.classList.add('on');saverUpdate();
  try{if(window.SND)SND.hush(true)}catch(e){} /* v5_116: no sound at all while the saver covers the screen */
}
function saverOff(){if(!SV.on)return;SV.on=false;SV.last=performance.now();SV.ex=0;SV.el.classList.remove('on');try{if(window.SND)SND.hush(false)}catch(e){}}
function saverUpdate(){
  if(!SV.on)return;
  const m=Math.floor((performance.now()-SV.t0)/60000),h=Math.floor(m/60),f=n=>Math.round(n).toLocaleString();
  $('svMode').textContent=(auto||amine)?(auto?'Auto-hunt':'')+(auto&&amine?' + ':'')+(amine?'Auto-mine':'')+' running':'Screen locked';
  $('svStat').textContent='Lv. '+P.lvl+(P.lvl>SV.lvl?' (+'+(P.lvl-SV.lvl)+')':'')+'  \u00b7  EXP +'+f(SV.exp)+'  \u00b7  Coins '+(P.coins-SV.coins>=0?'+':'')+f(P.coins-SV.coins)+'  \u00b7  '+(h?h+'h ':'')+(m%60)+'m';
  $('svHp').firstChild.style.width=clamp(P.hp/maxHp()*100,0,100)+'%';
  const b=SV.el.querySelector('.svbox');b.style.transform='translate('+(Math.sin(performance.now()/9000)*18)+'vw,'+(Math.cos(performance.now()/7000)*14)+'vh)'; /* slow drift: no burn-in */
}
setInterval(()=>{
  const act=started&&P.dead<=0&&(auto||amine);
  if(SV.on){if(!act&&!SV.manual)saverOff();else saverUpdate();return}
  if(act&&performance.now()-SV.last>SAVER_IDLE*1000)saverOn();
},1000);
function toggleAuto(){auto=!auto;if(auto){stopMine();autoAnchorNow()}else autoAnc=null; /* v5_283 the zone you start in is the anchor */ $('bAuto').classList.toggle('on',auto);say(auto?'Auto-hunt on.':'Auto-hunt off.','#8d9aa2')}
let amine=false,amT=0,amWait=false;
function nearestOre(){let best=null,bd=1e9;for(const o of ores){if(o.cd>0)continue;const d=dist(o.x,o.y,P.x,P.y);if(d<bd){bd=d;best=o}}return best}
function stopMine(msg){if(!amine)return;amine=false;amWait=false;$('bMine').classList.remove('on');if(msg)say(msg,'#8d9aa2')}
function startMine(){ /* toggle: keeps walking to the next ready ore vein after each one is mined */
  if(amine){stopMine('Auto-mine off.');P.task=null;P.mine=0;return}
  amine=true;amWait=false;amT=0;$('bMine').classList.add('on');
  if(auto){auto=false;$('bAuto').classList.remove('on')}
  const best=nearestOre();
  if(best){P.task=best;P.target=null;P.mv=null;P.mine=0;say('Auto-mine on. Heading to the nearest ore vein.','#8d9aa2')}
  else{amWait=true;say('Auto-mine on. No ore nodes are ready yet \u2014 waiting for one.','#8d9aa2')}
}
$('bAuto').addEventListener('click',()=>{if(started)toggleAuto()});
$('bMine').addEventListener('click',()=>{if(started)startMine()});
$('bForge').addEventListener('click',openForge);

const skWrap=$('skills');let skBtns=[],armed=3,rsvEl=null,rsvKey='',sprEl=null;
const GLYPH={pierce:'\u2197',fan:'\u224b',nova:'\u2738',meteor:'\u2604',chain:'\u26a1',drain:'\u263e',might:'\u25b2',mend:'\u271a',heal:'\u271a',strike:'\u2694',cleave:'\u263d',leap:'\u27a4',flurry:'\u2736',kunai:'\u2734',shadowstep:'\u21af',venom:'\u2623',bladestorm:'\u274b',smoke:'\u2601',execute:'\u2620',siphon:'\u2665',rush:'\u21d2',bash:'\u25a3',charge:'\u27a4',quake:'\u2301',bulwark:'\u26e8',roar:'\u2742',counter:'\u21ba',hammer:'\u2692',ironskin:'\u25c6',shockwave:'\u224b',arrow:'\u27b6',volley:'\u2917',rain:'\u2602',blast:'\u2739',eagle:'\u25ce',gale:'\u21e0',trap:'\u26a1',stormarrow:'\u21af',wolves:'\u2658',soulburst:'\u2735',wail:'\u224b',chains:'\u26d3',soulheal:'\u271a',harvest:'\u2766',guardian:'\u2656',spiritbomb:'\u2600'};
for(const c of SIGD)for(const y of c)GLYPH[y[0]]=y[6]; /* v5_160 signature skill icons */
/* [right, bottom] of each button's centre, in HUD units, measured from the bottom-right corner (round slots 1-12, then the two large ones) */
const SLOTPOS=[[105,42],[154,42],[202,42],[250,42],[297,42],[345,42],[105,99],[154,99],[202,99],[250,99],[297,99],[345,99],[106,152],[34,148]];
function buildBar(){
  skWrap.innerHTML='';skBtns=[];
  const U=n=>'calc('+n+'*var(--u))',place=(el,rc,bc,sz)=>{el.style.right=U(rc-sz/2);el.style.bottom=U(bc-sz/2)};
  const atk=document.createElement('button');atk.type='button';atk.className='sk atk';atk.title='Attack nearest (F)';
  atk.innerHTML='<b>\u2694</b>';place(atk,52,67,64);
  atk.addEventListener('pointerdown',e=>{e.preventDefault();if(!started)return;if(P.sel&&!P.sel.dead&&P.sel.isPl){startPvp(P.sel);return}const m=(P.sel&&!P.sel.dead&&!P.sel.isPl)?P.sel:nearest(320);if(m){P.target=m;P.task=null;P.mv=null}});
  skWrap.appendChild(atk);
  rsvEl=document.createElement('div');rsvEl.className='rsv';rsvEl.hidden=true;rsvKey='';skWrap.appendChild(rsvEl);
  /* v5_277 SPRINT: sits right above the "=" slot. Every tap = +30% move speed for 3 s; keep tapping for non-stop sprinting. */
  sprEl=document.createElement('button');sprEl.type='button';sprEl.className='sk spr';sprEl.title='Sprint: +30% move speed. Appears after 3 s of running. Keep tapping to keep sprinting (ends 3 s after the last tap). Hotkey: C';
  sprEl.innerHTML='<img alt="" draggable="false"><span class="kn"></span><em class="cdn"></em>';sprEl.firstChild.src=SPRINT_ICO;sprEl.style.display='none';place(sprEl,SLOTPOS[11][0],SLOTPOS[11][1]+57,40);
  sprEl.addEventListener('pointerdown',e=>{e.preventDefault();if(!started)return;P.sprT=SPRINT_T});
  skWrap.appendChild(sprEl);
  for(let i=0;i<NSLOT;i++){const s=SKILLS[EQ[i]],b=document.createElement('button');b.type='button';b.className='sk'+(i>=12?' big':'');
    if(i<12)place(b,SLOTPOS[i][0],SLOTPOS[i][1],40); /* R (12) and T (13) are positioned in CSS, left of the dodge pad */
    if(s)b.style.borderColor=s.col;b.title=(s?s.n:'Empty slot (K to equip)')+' ['+SLOTKEYS[i].toUpperCase()+']';
    b.innerHTML='<b'+(s?' style="color:'+s.col+'"':'')+'>'+(s?skIco(s.t)||GLYPH[s.t]||'\u2726':'')+'</b>'+(s&&SKL[s.t]?'<span class="sl">'+SKL[s.t]+'</span>':'')+'<span class="kn">'+SLOTKEYS[i].toUpperCase()+'</span><em class="cdn"></em><i class="cdv"></i>';if(s&&SKL[s.t])b.classList.add('lb'); /* v5_360 unique icon + name label at the bottom */
    /* tap = cast, drag upward = toggle auto-cast for this slot */
    b.addEventListener('pointerdown',e=>{
      e.preventDefault();const sy=e.clientY,u=parseFloat(getComputedStyle($('hud')).getPropertyValue('--u'))||1,thr=Math.max(14,14*u);let flipped=false;
      try{b.setPointerCapture(e.pointerId)}catch(_){}
      const mv=ev=>{if(!flipped&&sy-ev.clientY>thr){flipped=true;toggleAutoSkill(i)}};
      const end=ev=>{b.removeEventListener('pointermove',mv);b.removeEventListener('pointerup',end);b.removeEventListener('pointercancel',end);if(!flipped&&ev.type==='pointerup')manualSkill(i)};
      b.addEventListener('pointermove',mv);b.addEventListener('pointerup',end);b.addEventListener('pointercancel',end);
    });
    skWrap.appendChild(b);skBtns.push(b)}
}
function toggleAutoSkill(i){
  if(i>=AUTO_SLOTS){say('Slots R and T have no auto-cast.','#8d9aa2');return}
  const id=EQ[i];if(id<0||!SKILLS[id])return;
  AUTOSK[i]=!AUTOSK[i];say(SKILLS[id].n+': auto-cast '+(AUTOSK[i]?'ON':'OFF'),AUTOSK[i]?'#5fd3a5':'#8d9aa2');save();
}
buildBar();
function equip(id){if((SKILLS[id].c||0)!==P.cls)return;
  /* v5_277 unique skills only fit R / T: if a round slot is selected, use the first free (else the first) of R / T */
  let a=armed;if(SKILLS[id].sig&&!isSigSlot(a)){const free=EQ.findIndex((v,j)=>isSigSlot(j)&&v<0);a=free>=0?free:AUTO_SLOTS;armed=a;say('Unique skills can only be used in the R and T slots.','#e3b559')}
  const j=EQ.indexOf(id);let o=EQ[a];if(j>=0){if(o>=0&&SKILLS[o].sig&&!isSigSlot(j))o=-1;EQ[j]=o}EQ[a]=id;buildBar();renderBook();save()}
function renderBook(){
  const cb=$('bookCls');cb.innerHTML='';
  CLASSES.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(i===P.cls?' on':'');b.textContent=c.n;b.addEventListener('click',()=>switchClass(i));cb.appendChild(b)});
  $('bookClsD').textContent=CLASSES[P.cls].d;
  const sl=$('bookSlots');sl.innerHTML='';
  EQ.forEach((id,i)=>{const b=document.createElement('button');b.type='button';b.className='btn bk'+(i===armed?' on':'');b.textContent=SLOTKEYS[i].toUpperCase()+(id>=0?' '+SKILLS[id].n:' -');b.title=id>=0?SKILLS[id].n:'empty';b.addEventListener('click',()=>{armed=i;renderBook()});sl.appendChild(b)});
  const rows=$('bookRows');rows.innerHTML='';
  SKILLS.map((s,id)=>[s,id]).filter(x=>(x[0].c||0)===P.cls).sort((a,b)=>(P.lvl>=b[0].lv)-(P.lvl>=a[0].lv)||a[1]-b[1]).forEach(([s,id])=>{const ok=P.lvl>=s.lv,row=document.createElement('div');row.className='row'+(ok?'':' lock');
    if(s.sig)row.classList.add('sig');
    const nm=document.createElement('b');nm.style.color=s.col;const ic=document.createElement('span');ic.className='sic';if(skIco(s.t))ic.innerHTML=skIco(s.t);else ic.textContent=GLYPH[s.t]||'\u2726';ic.style.color=s.col;ic.style.borderColor=s.col;nm.appendChild(ic);nm.appendChild(document.createTextNode(s.n));if(s.sig){const u=document.createElement('i');u.className='uq';u.textContent='\u2605 UNIQUE';nm.appendChild(u);row.title=(SIGD[s.c].find(y=>y[0]===s.t)||[])[5]||s.n}row.appendChild(nm);
    const b=document.createElement('button');b.type='button';const sl=EQ.indexOf(id);b.className='btn'+(sl>=0?' on':'');b.textContent=!ok?'Lv '+s.lv:(sl>=0?SLOTKEYS[sl].toUpperCase():'Equip');if(sl>=0)b.title='Equipped in slot '+SLOTKEYS[sl].toUpperCase()+' (click to move to the selected slot)';b.disabled=!ok;b.addEventListener('click',()=>equip(id));row.appendChild(b);
    const sm=document.createElement('small');sm.textContent=TL[s.t]+(s.m?' · '+s.m.toFixed(1)+'x ATK':'')+' · '+skCostLbl(s)+' · '+s.cd+'s cooldown';row.appendChild(sm);rows.appendChild(row)});
}
function toggleBook(){if(!started)return;const b=$('book');b.hidden=!b.hidden;if(!b.hidden)renderBook()}
$('bBook').addEventListener('click',toggleBook);$('bookClose').addEventListener('click',()=>{$('book').hidden=true});
$('bookAuto').addEventListener('click',()=>{autoArrangeAll();buildBar();renderBook();save()});

/* ---------- wardrobe: skin / hair / outfit / headwear / aura ---------- */
const WD={tab:0,cls:0,raf:0,t:0};
/* tab = [label, option names, look field]. v5_53: every class (Cultivator included) has the SAME tabs and the SAME options. Armor = all class colour schemes pooled. */
function wdTabs(cl){
  if(!window.AL3D)return [];const A=AL3D;
  return [['Gender',A.GENDERS,'g'],['Skin',A.SKINS.map(x=>x.n),'p'],['Hair',A.HAIRS,'h'],['Outfit',A.OUTFITS,'o'],['Headwear',A.HEADS,'w'],['Armor',A.ARMORS,'r']];   /* v5_378 the Aura tab is gone */
}
/* the class tab being edited (WD.cls) is independent of the class you are playing (P.cls); each class has its own saved look */
const wdLookOf=c=>c===P.cls?SKIN:normLook(LOOKS[c]|0);
function wdApply(v){
  if(WD.cls===P.cls){setLook(v);return}
  LOOKS[WD.cls]=normLook(v);save();cloudFlush();wdRender();
}
function wdSet(k,v){const l=AL3D.look(wdLookOf(WD.cls));l[k]=v;wdApply(AL3D.packLook(l))}
function wdRender(){
  const W=$('wardrobe');if(!W||W.hidden||!window.AL3D)return;
  if(WD.cls===undefined||WD.cls<0||WD.cls>=CLASSES.length)WD.cls=P.cls;
  const cl=WD.cls,lk=wdLookOf(cl),tabs=wdTabs(cl),T=$('wdTabs'),G=$('wdGrid'),l=AL3D.look(lk);if(WD.tab>=tabs.length)WD.tab=0;
  $('wdTitle').textContent='Wardrobe';$('wdClsName').textContent=CLASSES[cl].n;
  const CT=$('wdClassTabs');CT.innerHTML='';
  CLASSES.forEach((c,i)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(i===cl?' on':'')+(i===P.cls?' cur':'');b.textContent=c.n;b.title=i===P.cls?c.n+' (your current class)':c.n;
    b.addEventListener('click',()=>{WD.cls=i;WD.tab=0;wdRender()});CT.appendChild(b)});
  T.innerHTML='';tabs.forEach((t,i)=>{const b=document.createElement('button');b.type='button';b.className='btn'+(i===WD.tab?' on':'');b.textContent=t[0];b.addEventListener('click',()=>{WD.tab=i;wdRender()});T.appendChild(b)});
  G.innerHTML='';const names=tabs[WD.tab][1],fk=tabs[WD.tab][2],cur=l[fk];
  names.forEach((n,i)=>{
    const only=fk==='w'?0:cur;   /* v5_289 every class: Hair / Outfit / Armor list only the worn option, Headwear only "None" (new avatars are coming) */
    const show=fk==='o'?(i===0||i===7||i===cur):i===only;   /* v5_371 Cultivator: the Outfit tab offers the original look and Ronin. v5_372 every class: its original look and its own outfit (Ronin / Ninja / Gladiator / Robin / Mage) */
    if('howr'.indexOf(fk)>=0&&!show)return;   /* v5_288 Cultivator = fixed VRM avatar: Hair / Outfit / Headwear / Armor show only the one it is wearing */
    const b=document.createElement('button');b.type='button';if(i===(fk==='w'?0:cur))b.className='on';
    if(fk==='p'){const p=AL3D.SKINS[i],sw=document.createElement('span');sw.className='sw';
      for(const c of (cl>0?[p.skin,p.hair]:[p.robe,p.trim,p.sash])){const e=document.createElement('i');e.style.background=c;sw.appendChild(e)}
      const u=document.createElement('u');u.style.background=p.skin;sw.appendChild(u);b.appendChild(sw)}
    if(fk==='r'){const p=i>0?AL3D.ARMOR_POOL[i-1]:cl>0?AL3D.CLS_SCHEMES[cl][0]:null,sw=document.createElement('span');sw.className='sw';
      const q=AL3D.SKINS[l.p%AL3D.SKINS.length];
      for(const c of (p?[p.r,p.s,p.b]:[q.robe,q.sash,q.boot])){const e=document.createElement('i');e.style.background=c;sw.appendChild(e)}b.appendChild(sw)}
    if(fk==='a'){const sw=document.createElement('span');sw.className='sw';const c=AL3D.AURA_CFG[i];sw.style.background='radial-gradient(circle,'+(c.col||c.ring)+','+c.ring+' 55%,#10161a)';b.appendChild(sw)}
    b.appendChild(document.createTextNode(fk==='o'&&i===7?(cl===2)?(l.g!==1?'Tuxedo':'Evening Gown'):['Ronin','Ninja','Gladiator','Robin','Mage'][cl]||n:n));   /* v5_372 outfit 7 is a different look in every class */
    b.addEventListener('click',()=>wdSet(fk,i));G.appendChild(b)});
  const cur2=G.querySelector('.on');if(cur2&&cur2.scrollIntoView)try{cur2.scrollIntoView({block:'nearest'})}catch(e){}
  const S=skinOf(lk);
  $('wdName').innerHTML='<b>'+AL3D.SKINS[S.pi].n+'</b> ('+AL3D.GENDERS[S.ge]+')<br>'+AL3D.HAIRS[S.hs]+' / '+AL3D.OUTFITS[S.ot]+' / '+'None<br>'+AL3D.ARMORS[S.ar]+' / '+AL3D.AURAS[S.au];
}
/* wardrobe preview: the same rotatable Three.js character the bag shows (drag to spin, double-click to face front), for the class tab being edited.
   It has its own WebGL view; if 3D is off or unavailable the flat 2D avatar is painted instead. */
const WDV={r:null,fail:0,yaw:0,vel:0,drag:0,lx:0,mode:-1};
const wdWord=()=>(wdLookOf(WD.cls)|((WD.cls&7)<<21))>>>0;
function wdInit3(){
  if(WDV.r)return true;if(WDV.fail)return false;
  try{
    if(!T3.r)init3();
    const cv=$('wdCv3'),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,stencil:false});
    r.setClearColor(0x000000,0);r.setPixelRatio(Math.min(window.devicePixelRatio||1,2));r.setSize(380,448,false);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();WDV.fail=1;WDV.r=null});
    const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(34,380/448,10,2000);
    sc.add(new THREE.AmbientLight(0xffffff,.8*LK));const sun=new THREE.DirectionalLight(0xffffff,.9*LK);sun.position.set(120,220,260);sc.add(sun);
    const rig=AL3D.makePlayer(wdWord());sc.add(rig.root);
    const sh=new THREE.Mesh(new THREE.CircleGeometry(15,28).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.3,depthWrite:false}));sh.position.y=.3;sc.add(sh);
    cam.position.set(0,48,190);cam.lookAt(0,32,0);
    Object.assign(WDV,{r,sc,cam,rig});
  }catch(e){console.error(e);WDV.fail=1;WDV.r=null;return false}
  return true;
}
function paintWd3(){
  if(!wdInit3())return false;
  const {r,sc,cam,rig}=WDV,t=performance.now()/1000,w=wdWord();
  if(rig.skin!==w)AL3D.setSkin(rig,w); /* switching class tab / changing an option re-dresses the model */
  if(WDV.drag)WDV.vel*=.7;else{WDV.yaw+=WDV.vel;WDV.vel*=.94;if(Math.abs(WDV.vel)<.0004)WDV.vel=0}
  rig.root.rotation.y=WDV.yaw;
  AL3D.animPlayer(rig,{mvAmt:0,anim:0,swing:0,wlv:P.wlv,alv:P.alv,ft:armorFireTier(P),hurt:0,bfT:0,sh:0,dead:0},t,realmIdx());
  r.render(sc,cam);return true;
}
function wdPreview(){
  WD.raf=0;const W=$('wardrobe');if(!W||W.hidden)return;
  if(!document.hidden){
    const ok=!!(MODE3D&&window.THREE&&window.AL3D&&paintWd3());
    if(WDV.mode!==(ok?1:0)){WDV.mode=ok?1:0;$('wdCv3').hidden=!ok;$('wdCv').hidden=ok;$('wdHint').hidden=!ok;$('wdStage').classList.toggle('rot3',ok);if(!ok){WDV.drag=0;$('wdStage').classList.remove('drag')}}
    if(!ok){
      const kS=SKIN,kC=P.cls;
      try{SKIN=wdLookOf(WD.cls);P.cls=WD.cls;paintAvatar($('wdCv'))}finally{SKIN=kS;P.cls=kC}
    }
  }
  WD.raf=requestAnimationFrame(wdPreview);
}
(function(){
  const st=$('wdStage');
  st.addEventListener('pointerdown',e=>{if(!st.classList.contains('rot3')||(e.pointerType==='mouse'&&e.button!==0))return;
    WDV.drag=1;WDV.lx=e.clientX;WDV.vel=0;st.classList.add('drag');try{st.setPointerCapture(e.pointerId)}catch(_){}});
  st.addEventListener('pointermove',e=>{if(!WDV.drag)return;const dx=e.clientX-WDV.lx;WDV.lx=e.clientX;WDV.yaw+=dx*.012;WDV.vel=dx*.012});
  const end=()=>{WDV.drag=0;st.classList.remove('drag')};
  st.addEventListener('pointerup',end);st.addEventListener('pointercancel',end);
  st.addEventListener('dblclick',()=>{WDV.yaw=0;WDV.vel=0});
})();
function paintClassAvatar(cv,cl){
  const c=cv.getContext('2d'),S0=skinOf(SKIN),S=clsPal(S0,cl),t=performance.now()/1000,k=cv.width/220,keep=ctx,keepCS=CS;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);
  const AC=(AL3D.AURA_CFG[S.au])||{ring:'#5fd3a5'};
  ctx=c;CS=S;
  try{
    c.save();c.scale(k,k);c.translate(110,172);c.scale(4.1,4.1);
    const g=c.createRadialGradient(0,0,4,0,0,34);g.addColorStop(0,hexA(AC.ring,0));g.addColorStop(.4,hexA(AC.ring,0));g.addColorStop(.72,hexA(AC.ring,.34));g.addColorStop(1,hexA(AC.ring,0));c.fillStyle=g;c.beginPath();c.arc(0,0,34,0,6.2832);c.fill();
    c.fillStyle='rgba(0,0,0,.32)';c.beginPath();c.ellipse(0,13,15,5,0,0,6.2832);c.fill();
    fgBody(c,0,0,fgTier(P.alv));
    c.translate(0,Math.sin(t*2.2)*.7);
    cLine(c,-3,6,-3,13,5,S.boot);cLine(c,3,6,3,13,5,S.boot);cDot(c,-3,13.5,3,mixc(S.boot,'#000000',.4));cDot(c,3,13.5,3,mixc(S.boot,'#000000',.4));
    c.fillStyle=S.robe;c.beginPath();c.moveTo(-8,-14);c.quadraticCurveTo(-9,-4,-12,9);c.lineTo(12,9);c.quadraticCurveTo(9,-4,8,-14);c.closePath();c.fill();
    c.fillStyle=mixc(S.robe,'#ffffff',.14);c.beginPath();c.moveTo(-2,-14);c.lineTo(2,-14);c.lineTo(3,9);c.lineTo(-3,9);c.fill();
    c.fillStyle=S.sash;c.fillRect(-8,-3,16,3);c.fillStyle=S.trim;c.fillRect(-9,-14,18,3);
    look2Outfit(c,S,0,0,0);
    cLine(c,-7,-12,-10,-4,S.ot===4?8:4,S.robe);cDot(c,-10,-3.6,2.4,S.skin);
    clsBack(cl,1,0);look2Back(c,S,0,t,0);
    cDot(c,0,-20,7,S.skin);
    look2Hair(c,S,0,t,0);
    clsFront(cl,1);look2Wear(c,S,0,t,0);
    const ex=10,ey=-5,sa=-1.35;
    cLine(c,5,-12,ex,ey,4,S.robe);
    clsWeapon(cl,ex,ey,sa,26);
    fgWeapon(c,cl,ex,ey,sa,26,fgTier(P.wlv));
    cDot(c,ex,ey,2.6,S.skin);
    c.restore();
    if(S.au>0){c.save();c.scale(k,k);c.translate(110,172);c.scale(4.1,4.1);look2Aura(c,S,0,0,t);c.restore()}
  }finally{ctx=keep;CS=keepCS}
}
function paintAvatar(cv){
  if(P.cls>0&&P.cls<CLPAL.length){paintClassAvatar(cv,P.cls);return}
  const c=cv.getContext('2d'),S=clsPal(skinOf(SKIN),0),t=performance.now()/1000;
  c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,cv.width,cv.height);
  const k=cv.width/220;
  const AC=(AL3D.AURA_CFG[S.au])||{ring:'#5fd3a5'};
  c.save();c.scale(k,k);c.translate(110,172);c.scale(4.1,4.1);
  const g=c.createRadialGradient(0,0,4,0,0,34);g.addColorStop(0,hexA(AC.ring,0));g.addColorStop(.4,hexA(AC.ring,0));g.addColorStop(.72,hexA(AC.ring,.34));g.addColorStop(1,hexA(AC.ring,0));c.fillStyle=g;c.beginPath();c.arc(0,0,34,0,6.2832);c.fill();
  c.fillStyle='rgba(0,0,0,.32)';c.beginPath();c.ellipse(0,13,15,5,0,0,6.2832);c.fill();
  fgBody(c,0,0,fgTier(P.alv));
  const bob=Math.sin(t*2.2)*.7;c.translate(0,bob);
  cLine(c,-3,6,-3,13,5,S.boot);cLine(c,3,6,3,13,5,S.boot);cDot(c,-3,13.5,3,mixc(S.boot,'#000000',.4));cDot(c,3,13.5,3,mixc(S.boot,'#000000',.4));
  const sway=Math.sin(t*1.6)*.6;
  c.fillStyle=S.robe;c.beginPath();c.moveTo(-8,-14);c.quadraticCurveTo(-9,-4,-12,9);c.lineTo(12,9);c.quadraticCurveTo(9,-4,8,-14);c.closePath();c.fill();
  c.fillStyle=mixc(S.robe,'#ffffff',.14);c.beginPath();c.moveTo(-2,-14);c.lineTo(2,-14);c.lineTo(3,9);c.lineTo(-3,9);c.fill();
  c.fillStyle=S.sash;c.fillRect(-8,-3,16,3);c.fillStyle=S.trim;c.fillRect(-9,-14,18,3);
  look2Outfit(c,S,0,sway,0);
  const aw=S.ot===4?8:4;
  cLine(c,-7,-12,-10,-4,aw,S.robe);cLine(c,7,-12,10,-4,aw,S.robe);cDot(c,-10,-3.6,2.4,S.skin);cDot(c,10,-3.6,2.4,S.skin);
  cLine(c,10,-4,10,-30,2.4,'#cfe3f0');cLine(c,8,-4,12,-4,3.4,S.trim);
  fgWeapon(c,0,10,-4,-Math.PI/2,26,fgTier(P.wlv));
  look2Back(c,S,0,t,0);cDot(c,0,-20,7,S.skin);look2Front(c,S,0,t,0);
  c.restore();
  if(S.au>0){c.save();c.scale(k,k);c.translate(110,172);c.scale(4.1,4.1);look2Aura(c,S,0,0,t);c.restore()}
}
/* bag avatar: in 3D mode a second small WebGL view shows the same Three.js character rig the game uses (all gear, look, aura),
   and you can drag it left/right to spin it (double-click resets to the front). In 2D mode, or if WebGL is unavailable, the 2D avatar is painted as before. */
const BAGV={raf:0,r:null,fail:0,yaw:0,vel:0,drag:0,lx:0,mode:-1};
function bagInit3(){
  if(BAGV.r)return true;if(BAGV.fail)return false;
  try{
    if(!T3.r)init3();
    const cv=$('bagCv3'),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,stencil:false});
    r.setClearColor(0x000000,0);r.setPixelRatio(Math.min(window.devicePixelRatio||1,2));r.setSize(380,448,false);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();BAGV.fail=1;BAGV.r=null});
    const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(34,380/448,10,2000);
    sc.add(new THREE.AmbientLight(0xffffff,.8*LK));const sun=new THREE.DirectionalLight(0xffffff,.9*LK);sun.position.set(120,220,260);sc.add(sun);
    const rig=AL3D.makePlayer(SKW());sc.add(rig.root);
    const sh=new THREE.Mesh(new THREE.CircleGeometry(15,28).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.3,depthWrite:false}));sh.position.y=.3;sc.add(sh);
    cam.position.set(0,48,190);cam.lookAt(0,32,0);
    Object.assign(BAGV,{r,sc,cam,rig,sh});
  }catch(e){console.error(e);BAGV.fail=1;BAGV.r=null;return false}
  return true;
}
function paintBag3(){
  if(!bagInit3())return false;
  const {r,sc,cam,rig}=BAGV,t=performance.now()/1000;
  if(rig.skin!==SKW())AL3D.setSkin(rig,SKW());
  if(BAGV.drag)BAGV.vel*=.7;else{BAGV.yaw+=BAGV.vel;BAGV.vel*=.94;if(Math.abs(BAGV.vel)<.0004)BAGV.vel=0}
  rig.root.rotation.y=BAGV.yaw;{const hp=petPreview(BAGV,t);rig.root.position.x=hp?-16:0;BAGV.sh.position.x=rig.root.position.x}
  AL3D.animPlayer(rig,{mvAmt:0,anim:0,swing:0,wlv:P.wlv,alv:P.alv,ft:armorFireTier(P),hurt:0,bfT:0,sh:0,dead:0},t,realmIdx());
  r.render(sc,cam);return true;
}
function bagPreview(){
  BAGV.raf=0;const B=$('bag');if(!B||B.hidden)return;
  if(!document.hidden){
    const ok=!!(MODE3D&&window.THREE&&window.AL3D&&paintBag3());
    if(BAGV.mode!==(ok?1:0)){BAGV.mode=ok?1:0;$('bagCv3').hidden=!ok;$('bagCv').hidden=ok;$('bagHint').hidden=!ok;$('bagStage').classList.toggle('rot3',ok);if(!ok){BAGV.drag=0;$('bagStage').classList.remove('drag')}}
    if(!ok)paintAvatar($('bagCv'));
  }
  BAGV.raf=requestAnimationFrame(bagPreview);
}
(function(){
  const st=$('bagStage');
  st.addEventListener('pointerdown',e=>{if(!st.classList.contains('rot3')||e.target.closest('.bslot')||(e.pointerType==='mouse'&&e.button!==0))return;
    BAGV.drag=1;BAGV.lx=e.clientX;BAGV.vel=0;st.classList.add('drag');try{st.setPointerCapture(e.pointerId)}catch(_){}});
  st.addEventListener('pointermove',e=>{if(!BAGV.drag)return;const dx=e.clientX-BAGV.lx;BAGV.lx=e.clientX;BAGV.yaw+=dx*.012;BAGV.vel=dx*.012});
  const end=()=>{BAGV.drag=0;st.classList.remove('drag')};
  st.addEventListener('pointerup',end);st.addEventListener('pointercancel',end);
  st.addEventListener('dblclick',e=>{if(e.target.closest('.bslot'))return;BAGV.yaw=0;BAGV.vel=0});
})();
/* v5_131 Forge window avatar: same 3D / 2D preview as the bag, with its own canvases and renderer */
const FGV={raf:0,r:null,fail:0,yaw:0,vel:0,drag:0,lx:0,mode:-1};
function fgInit3(){
  if(FGV.r)return true;if(FGV.fail)return false;
  try{
    if(!T3.r)init3();
    const cv=$('fgCv3'),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true,stencil:false});
    r.setClearColor(0x000000,0);r.setPixelRatio(Math.min(window.devicePixelRatio||1,2));r.setSize(380,448,false);
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();FGV.fail=1;FGV.r=null});
    const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(34,380/448,10,2000);
    sc.add(new THREE.AmbientLight(0xffffff,.8*LK));const sun=new THREE.DirectionalLight(0xffffff,.9*LK);sun.position.set(120,220,260);sc.add(sun);
    const rig=AL3D.makePlayer(SKW());sc.add(rig.root);
    const sh=new THREE.Mesh(new THREE.CircleGeometry(15,28).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.3,depthWrite:false}));sh.position.y=.3;sc.add(sh);
    cam.position.set(0,48,190);cam.lookAt(0,32,0);
    Object.assign(FGV,{r,sc,cam,rig,sh});
  }catch(e){console.error(e);FGV.fail=1;FGV.r=null;return false}
  return true;
}
function paintFg3(){
  if(!fgInit3())return false;
  const {r,sc,cam,rig}=FGV,t=performance.now()/1000;
  if(rig.skin!==SKW())AL3D.setSkin(rig,SKW());
  if(FGV.drag)FGV.vel*=.7;else{FGV.yaw+=FGV.vel;FGV.vel*=.94;if(Math.abs(FGV.vel)<.0004)FGV.vel=0}
  rig.root.rotation.y=FGV.yaw;{const hp=petPreview(FGV,t);rig.root.position.x=hp?-16:0;FGV.sh.position.x=rig.root.position.x}
  AL3D.animPlayer(rig,{mvAmt:0,anim:0,swing:0,wlv:P.wlv,alv:P.alv,ft:armorFireTier(P),hurt:0,bfT:0,sh:0,dead:0},t,realmIdx());
  r.render(sc,cam);return true;
}
function fgPreview(){
  FGV.raf=0;const B=$('forge');if(!B||B.hidden)return;
  if(!document.hidden){
    const ok=!!(MODE3D&&window.THREE&&window.AL3D&&paintFg3());
    if(FGV.mode!==(ok?1:0)){FGV.mode=ok?1:0;$('fgCv3').hidden=!ok;$('fgCv').hidden=ok;$('fgHint').hidden=!ok;$('fgStage').classList.toggle('rot3',ok);if(!ok){FGV.drag=0;$('fgStage').classList.remove('drag')}}
    if(!ok)paintAvatar($('fgCv'));
  }
  FGV.raf=requestAnimationFrame(fgPreview);
}
(function(){
  const st=$('fgStage');
  st.addEventListener('pointerdown',e=>{if(!st.classList.contains('rot3')||e.target.closest('.bslot')||(e.pointerType==='mouse'&&e.button!==0))return;
    FGV.drag=1;FGV.lx=e.clientX;FGV.vel=0;st.classList.add('drag');try{st.setPointerCapture(e.pointerId)}catch(_){}});
  st.addEventListener('pointermove',e=>{if(!FGV.drag)return;const dx=e.clientX-FGV.lx;FGV.lx=e.clientX;FGV.yaw+=dx*.012;FGV.vel=dx*.012});
  const end=()=>{FGV.drag=0;st.classList.remove('drag')};
  st.addEventListener('pointerup',end);st.addEventListener('pointercancel',end);
  st.addEventListener('dblclick',e=>{if(e.target.closest('.bslot'))return;FGV.yaw=0;FGV.vel=0});
})();
function toggleWardrobe(){
  const W=$('wardrobe');if(!W||!window.AL3D)return;
  if(W.hidden){if(!started)return;WD.cls=P.cls;WD.tab=0;W.hidden=false;wdRender();if(!WD.raf)WD.raf=requestAnimationFrame(wdPreview)}else W.hidden=true;
}
$('wdClose').addEventListener('click',()=>{$('wardrobe').hidden=true});
$('wdReset').addEventListener('click',()=>wdApply(AL3D.packLook({p:0,h:WD.cls>0?7:0,o:0,w:0,a:0,g:AL3D.look(wdLookOf(WD.cls)).g,r:0,x:0})));
$('wdRand').addEventListener('click',()=>{const A=AL3D,c=WD.cls,R=n=>Math.random()*n|0,l={p:R(A.SKINS.length),h:R(A.HAIRS.length),o:R(A.OUTFITS.length),w:R(A.HEADS.length),a:R(A.AURAS.length),g:A.look(wdLookOf(c)).g,r:R(A.ARMORS.length),x:0};wdApply(A.packLook(l))});
$('wardrobe').addEventListener('mousedown',e=>{if(e.target.id==='wardrobe')$('wardrobe').hidden=true});

/* ---------- update ---------- */
function moveToward(tx,ty,stop,dt,speed){
  const dx=tx-P.x,dy=ty-P.y,d=Math.hypot(dx,dy);
  if(d<=stop)return true;
  const s=Math.min(speed*dt,d-stop+.01);
  P.x+=dx/d*s;P.y+=dy/d*s;P.face=Math.atan2(dy,dx);
  return false;
}
/* ---------- v5_167 GROUND TEXTURE + SOLID STRUCTURES ----------
   groundTile(): a tileable 256 px canvas of soil patches, grass tufts, rocks and pebbles, drawn in light grey / warm tones so that it MULTIPLIES with each world's own ground colour
   (grass worlds stay green, sand worlds stay sand ...). plazaTile(): cobblestone pavers for the town. The same tiles are used by the 3D terrain (texture map) and the 2D ground (pattern, multiply). */
let PT=null;
/* ---------- v5_253 GROUND SKINS: every world gets its own tile (multiplied with the world's ground colour, see groundTile) ---------- */
const GTC={};
const GBASE=['#f0e6d2','#e6e4e2','#efe3dc','#e9edf6','#dcd5cf','#f6f3ec','#eee8d8','#eef0e4','#e2e5ea','#ece0e0','#f4ead2','#efeaf6','#e8e4ee','#f2eee2','#f0e8d4','#f6f0e0'];
function groundTile(wi){
  wi=((wi|0)%16+16)%16;if(GTC[wi])return GTC[wi];
  const S=256,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
  let sd=20241117+wi*7919;const R=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  g.fillStyle=GBASE[wi];g.fillRect(0,0,S,S);
  const wrap=fn=>{for(const ox of[-S,0,S])for(const oy of[-S,0,S]){g.save();g.translate(ox,oy);fn();g.restore()}}; /* every element is drawn 9x so the tile has no seams */
  const blobs=(n,r0,r1,c0,c1)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0),a=R()*3,sq=.45+R()*.4;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.scale(1,sq);const gr=g.createRadialGradient(0,0,r*.12,0,0,r);gr.addColorStop(0,c0);gr.addColorStop(1,c1);g.fillStyle=gr;g.beginPath();g.arc(0,0,r,0,6.2832);g.fill();g.restore()})}};
  const dots=(n,r0,r1,col)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0);wrap(()=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,6.2832);g.fill()})}};
  const crack=(n,len,col,lw,glow)=>{for(let i=0;i<n;i++){let x=R()*S,y=R()*S,a=R()*6.28;const pts=[[x,y]];for(let s=0;s<len;s++){a+=(R()-.5)*1.1;x+=Math.cos(a)*(8+R()*10);y+=Math.sin(a)*(8+R()*10);pts.push([x,y]);if(R()<.18){const bx=x,by=y,ba=a+(R()<.5?1:-1)*(.6+R()*.7);pts.push(null,[bx,by],[bx+Math.cos(ba)*(10+R()*16),by+Math.sin(ba)*(10+R()*16)],null,[x,y])}}
    wrap(()=>{g.lineCap='round';g.lineJoin='round';const draw=(w,c)=>{g.strokeStyle=c;g.lineWidth=w;let pen=false;g.beginPath();for(const p of pts){if(!p){pen=false;continue}if(!pen){g.moveTo(p[0],p[1]);pen=true}else g.lineTo(p[0],p[1])}g.stroke()};if(glow)draw(lw*2.6,glow);draw(lw,col)})}};
  const ripples=(rows,amp,freq,col,lw,tilt)=>{for(let r=0;r<rows;r++){const y0=(r+.5)*S/rows+(R()-.5)*6,ph=R()*6.28;wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();for(let x=0;x<=S;x+=4){const y=y0+Math.sin(x/S*6.2832*freq+ph)*amp+(tilt||0)*x/S;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()})}};
  const flag=(n,jit,fillFn,edge,lw,tri)=>{const c=S/n,J=[];for(let i=0;i<n;i++){J[i]=[];for(let j=0;j<n;j++)J[i][j]=[(R()-.5)*c*jit,(R()-.5)*c*jit]}const P=(i,j)=>{const a=J[((i%n)+n)%n][((j%n)+n)%n];return[i*c+a[0],j*c+a[1]]};
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){const p=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)],polys=tri?[[p[0],p[1],p[2]],[p[0],p[2],p[3]]]:[p];for(const q of polys){const f=fillFn(i,j);wrap(()=>{g.beginPath();g.moveTo(q[0][0],q[0][1]);for(let k=1;k<q.length;k++)g.lineTo(q[k][0],q[k][1]);g.closePath();g.fillStyle=f;g.fill();g.strokeStyle=edge;g.lineWidth=lw;g.stroke()})}}};
  const stars=(n,r0,r1,col)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0);wrap(()=>{g.fillStyle=col;g.beginPath();for(let k=0;k<8;k++){const a=k*.7854,rr=k%2?r*.28:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.closePath();g.fill()})}};
  const rings=(n,r0,r1,col,lw)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0);wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;for(let k=0;k<3;k++){g.beginPath();g.ellipse(x,y,r*(1-k*.3),r*(1-k*.3)*.6,0,0,6.2832);g.stroke()}})}};
  const scratches=(n,len,col,lw)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,a=R()*6.28,L=len*(.5+R());wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()})}};
  const gear=(x,y,r,teeth,col,lw)=>{wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();for(let k=0;k<teeth*2;k++){const a=k/(teeth*2)*6.2832,rr=k%2?r*.82:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.closePath();g.stroke();g.beginPath();g.arc(x,y,r*.32,0,6.2832);g.stroke()})};
  const tufts=(n,cols,Lmin,Lmax)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,L=Lmin+R()*(Lmax-Lmin),a=-1.5708+(R()-.5)*.9,c=cols[(R()*cols.length)|0],lw=1+R()*.5;wrap(()=>{g.strokeStyle=c;g.lineWidth=lw;g.lineCap='round';for(let b=0;b<3;b++){const bx=x+(b-1)*2.2,la=a+(b-1)*.35;g.beginPath();g.moveTo(bx,y);g.lineTo(bx+Math.cos(la)*L,y+Math.sin(la)*L);g.stroke()}})}};
  const rocks=(n,rmin,rmax,body,hi,edge)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,rx=rmin+R()*(rmax-rmin),ry=rx*(.6+R()*.3),a=R()*3.14;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(50,46,40,.3)';g.beginPath();g.ellipse(2,3,rx,ry,0,0,6.2832);g.fill();g.fillStyle=body;g.beginPath();g.ellipse(0,0,rx,ry,0,0,6.2832);g.fill();g.strokeStyle=edge;g.lineWidth=1.1;g.stroke();g.fillStyle=hi;g.beginPath();g.ellipse(-rx*.25,-ry*.3,rx*.5,ry*.4,0,0,6.2832);g.fill();g.restore()})}};
  switch(wi){
  case 0: /* Arena: raked sand, dark stains, scuffs, bones */
    ripples(11,3,3,'rgba(120,92,58,.2)',1.6,0);blobs(5,24,44,'rgba(112,44,34,.4)','rgba(112,44,34,0)');blobs(6,30,52,'rgba(150,118,76,.32)','rgba(150,118,76,0)');scratches(40,16,'rgba(70,52,34,.5)',1.3);rocks(7,4,8,'#d8cfbb','#efe8d8','rgba(80,70,56,.8)');dots(220,.6,1.4,'rgba(90,74,54,.45)');break;
  case 1: /* Ashen Reach: ash drifts, charred cracks, embers */
    blobs(11,30,60,'rgba(86,84,88,.32)','rgba(86,84,88,0)');crack(5,9,'rgba(36,30,30,.6)',1.3);scratches(70,9,'rgba(60,56,58,.45)',1.4);dots(40,.8,1.8,'rgba(255,150,70,.85)');dots(240,.6,1.3,'rgba(48,44,46,.4)');rocks(5,3,6,'#b4b2b4','#d6d4d6','rgba(50,48,50,.8)');break;
  case 2: /* Crimson Dominion: sun-baked cracked mud */
    blobs(8,30,56,'rgba(150,68,46,.4)','rgba(150,68,46,0)');crack(16,8,'rgba(62,24,18,.72)',1.5);dots(160,.7,1.7,'rgba(110,50,34,.5)');rocks(6,4,8,'#b8a090','#d8c4b4','rgba(70,40,32,.8)');break;
  case 3: /* Starfall: cratered stardust */
    blobs(8,34,60,'rgba(110,140,225,.34)','rgba(110,140,225,0)');blobs(5,26,48,'rgba(150,110,220,.28)','rgba(150,110,220,0)');rings(8,10,26,'rgba(70,92,170,.5)',1.4);stars(26,4,9,'rgba(70,100,210,.6)');dots(200,.6,1.4,'rgba(50,70,150,.45)');break;
  case 4: /* Ember Throne: basalt plates with lava cracks */
    blobs(10,28,54,'rgba(34,28,26,.5)','rgba(34,28,26,0)');flag(5,.55,(i,j)=>'rgba(30,26,24,'+(.12+((i*7+j*13)%5)*.07)+')','rgba(20,16,14,.55)',1.2);crack(11,8,'rgba(255,214,90,.95)',1.1,'rgba(255,110,30,.8)');dots(60,.8,1.8,'rgba(255,150,40,.85)');break;
  case 5: /* Heavenfall: cloud swirls, feathers, golden threads */
    blobs(14,34,64,'rgba(150,170,210,.3)','rgba(150,170,210,0)');for(let i=0;i<10;i++){const x=R()*S,y=R()*S,r=20+R()*40,a=R()*6;wrap(()=>{g.strokeStyle='rgba(205,160,70,.45)';g.lineWidth=1.5;g.beginPath();g.arc(x,y,r,a,a+2.4);g.stroke();g.beginPath();g.arc(x,y,r*.6,a+1,a+3.2);g.stroke()})}for(let i=0;i<14;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(176,168,150,.55)';g.beginPath();g.ellipse(0,0,10,2.6,0,0,6.2832);g.fill();g.strokeStyle='rgba(120,110,90,.6)';g.lineWidth=.8;g.beginPath();g.moveTo(-10,0);g.lineTo(10,0);g.stroke();g.restore()})}dots(60,.7,1.5,'rgba(190,150,60,.6)');break;
  case 6: /* Tideglass: wet rippled sand, tide pools, shells */
    ripples(14,2.5,4,'rgba(110,98,66,.26)',1.5,0);for(let i=0;i<6;i++){const x=R()*S,y=R()*S,rx=14+R()*22,ry=rx*.55;wrap(()=>{g.fillStyle='rgba(60,130,164,.45)';g.beginPath();g.ellipse(x,y,rx,ry,0,0,6.2832);g.fill();g.strokeStyle='rgba(230,240,240,.9)';g.lineWidth=1.4;g.stroke();g.strokeStyle='rgba(40,96,126,.6)';g.beginPath();g.ellipse(x+1,y+1,rx*.6,ry*.6,0,0,6.2832);g.stroke()})}for(let i=0;i<20;i++){const x=R()*S,y=R()*S,r=3+R()*4,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(210,180,160,.9)';g.beginPath();g.arc(0,0,r,Math.PI,0);g.fill();g.strokeStyle='rgba(120,90,70,.8)';g.lineWidth=.8;for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(0,0);g.lineTo(k*r*.4,-r);g.stroke()}g.restore()})}dots(180,.6,1.3,'rgba(70,62,44,.4)');break;
  case 7: /* Verdant Eternity: lush moss, clover, flowers, leaves */
    blobs(10,30,56,'rgba(70,130,60,.4)','rgba(70,130,60,0)');blobs(5,26,44,'rgba(120,90,50,.3)','rgba(120,90,50,0)');tufts(420,['rgba(86,140,60,.8)','rgba(140,190,90,.75)','rgba(60,110,50,.8)','rgba(180,214,110,.65)'],5,12);for(let i=0;i<26;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.fillStyle='rgba(50,130,60,.85)';for(let k=0;k<3;k++){g.beginPath();g.arc(x+Math.cos(a+k*2.094)*2.6,y+Math.sin(a+k*2.094)*2.6,2.4,0,6.2832);g.fill()}})}const FC=['rgba(224,110,160,.9)','rgba(236,200,70,.95)','rgba(110,130,232,.9)','rgba(240,150,70,.9)'];for(let i=0;i<34;i++){const x=R()*S,y=R()*S,c=FC[(R()*4)|0];wrap(()=>{g.fillStyle=c;for(let k=0;k<5;k++){g.beginPath();g.arc(x+Math.cos(k*1.2566)*2.4,y+Math.sin(k*1.2566)*2.4,1.8,0,6.2832);g.fill()}g.fillStyle='rgba(120,80,20,.9)';g.beginPath();g.arc(x,y,1.1,0,6.2832);g.fill()})}for(let i=0;i<16;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(170,110,48,.65)';g.beginPath();g.ellipse(0,0,6,3,0,0,6.2832);g.fill();g.restore()})}rocks(4,4,7,'#a4a490','#c4c4ae','rgba(50,60,40,.8)');break;
  case 8: /* Stormcrown: wet slate, puddle rings, scorch marks */
    flag(6,.4,(i,j)=>'rgba(40,48,60,'+(.1+((i*5+j*11)%6)*.06)+')','rgba(30,36,46,.5)',1.1);blobs(6,26,48,'rgba(90,110,140,.34)','rgba(90,110,140,0)');rings(9,8,20,'rgba(70,92,120,.55)',1.2);for(let i=0;i<3;i++){const x=R()*S,y=R()*S;wrap(()=>{g.strokeStyle='rgba(30,26,34,.7)';g.lineWidth=1.3;for(let k=0;k<9;k++){const a=k*.698+R()*.3,L=8+R()*14;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()}g.fillStyle='rgba(24,22,28,.55)';g.beginPath();g.arc(x,y,5,0,6.2832);g.fill()})}scratches(60,10,'rgba(70,90,120,.4)',1);break;
  case 9: /* Bloodmoon: veins, blood pools, bones, thorns */
    blobs(7,26,50,'rgba(130,24,36,.45)','rgba(130,24,36,0)');crack(9,9,'rgba(110,16,28,.8)',1.6,'rgba(60,8,16,.4)');for(let i=0;i<14;i++){const x=R()*S,y=R()*S,a=R()*6.28,L=8+R()*10;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='#d6d0c2';g.strokeStyle='rgba(60,40,36,.85)';g.lineWidth=1;g.beginPath();g.rect(-L,-2.4,L*2,4.8);g.fill();g.stroke();g.beginPath();g.arc(-L,0,3.4,0,6.2832);g.arc(L,0,3.4,0,6.2832);g.fill();g.stroke();g.restore()})}for(let i=0;i<30;i++){const x=R()*S,y=R()*S,L=8+R()*12,a=-1.5708+(R()-.5)*1.2;wrap(()=>{g.strokeStyle='rgba(42,16,22,.85)';g.lineWidth=1.8;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*L*.4+4,y+Math.sin(a)*L*.5,x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()})}dots(160,.6,1.4,'rgba(70,20,26,.5)');break;
  case 10: /* Sunforged Wastes: salt flats cracked into plates, dune ripples */
    ripples(9,3,2,'rgba(170,126,62,.28)',1.8,0);flag(5,.6,(i,j)=>'rgba(190,150,86,'+(.06+((i*3+j*7)%5)*.05)+')','rgba(120,92,50,.6)',1.4);dots(70,.8,1.7,'rgba(255,248,220,.9)');dots(160,.6,1.3,'rgba(120,90,52,.45)');rocks(4,3,6,'#e2d4b0','#f6ecd0','rgba(110,86,50,.8)');break;
  case 11: /* Mirrorveil: prism facets and glints */
    flag(7,.5,(i,j)=>{const t=(i*5+j*9)%5;return['rgba(190,160,230,.2)','rgba(150,210,240,.2)','rgba(240,170,210,.18)','rgba(150,150,225,.22)','rgba(200,230,250,.16)'][t]},'rgba(255,255,255,.55)',1,true);stars(18,4,10,'rgba(120,90,200,.55)');scratches(30,14,'rgba(90,80,170,.4)',1);dots(120,.6,1.2,'rgba(100,90,170,.4)');break;
  case 12: /* Voidmaw: void cracks, whirl rings, star dust */
    blobs(7,28,52,'rgba(26,14,50,.5)','rgba(26,14,50,0)');rings(6,16,36,'rgba(52,26,96,.5)',1.4);crack(9,8,'rgba(176,100,255,.95)',1,'rgba(90,40,160,.7)');dots(90,.6,1.4,'rgba(130,90,210,.85)');dots(140,.6,1.3,'rgba(30,18,50,.5)');break;
  case 13: /* Dragonbone: overlapping scales, ribs, claw gouges */
    for(let r=0;r<11;r++)for(let c=0;c<9;c++){const sz=S/9,x=c*sz+(r%2)*sz/2,y=r*(S/11),sh=.1+((r*7+c*3)%4)*.045;wrap(()=>{g.fillStyle='rgba(120,98,66,'+sh+')';g.strokeStyle='rgba(96,76,50,.55)';g.lineWidth=1.2;g.beginPath();g.arc(x,y,sz*.58,0,Math.PI);g.fill();g.stroke()})}for(let i=0;i<5;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.strokeStyle='rgba(60,50,38,.75)';g.lineWidth=7;g.lineCap='round';g.beginPath();g.arc(0,0,22,.3,2.5);g.stroke();g.strokeStyle='#f1ece0';g.lineWidth=4.6;g.beginPath();g.arc(0,0,22,.3,2.5);g.stroke();g.restore()})}for(let i=0;i<4;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.strokeStyle='rgba(60,44,30,.65)';g.lineWidth=1.6;g.lineCap='round';for(let k=-1;k<=1;k++){g.beginPath();g.moveTo(x+Math.cos(a+1.57)*k*5,y+Math.sin(a+1.57)*k*5);g.lineTo(x+Math.cos(a+1.57)*k*5+Math.cos(a)*30,y+Math.sin(a+1.57)*k*5+Math.sin(a)*30);g.stroke()}})}dots(150,.6,1.3,'rgba(90,72,48,.45)');break;
  case 14: /* Chronos Spiral: gears, clock rings, sand swirls */
    blobs(7,28,52,'rgba(200,160,90,.32)','rgba(200,160,90,0)');for(let i=0;i<5;i++)gear(R()*S,R()*S,14+R()*18,8+((R()*6)|0),'rgba(110,80,40,.55)',1.6);for(let i=0;i<3;i++){const x=R()*S,y=R()*S,r=24+R()*14;wrap(()=>{g.strokeStyle='rgba(100,72,36,.55)';g.lineWidth=1.4;g.beginPath();g.arc(x,y,r,0,6.2832);g.stroke();for(let k=0;k<12;k++){const a=k*.5236;g.beginPath();g.moveTo(x+Math.cos(a)*r*.82,y+Math.sin(a)*r*.82);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.stroke()}g.beginPath();g.moveTo(x,y);g.lineTo(x+r*.5,y-r*.2);g.moveTo(x,y);g.lineTo(x-r*.1,y-r*.62);g.stroke()})}for(let i=0;i<6;i++){const x=R()*S,y=R()*S;wrap(()=>{g.strokeStyle='rgba(186,146,80,.5)';g.lineWidth=1.3;g.beginPath();for(let t=0;t<40;t++){const a=t*.3,r=1+t*.7;g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}g.stroke()})}dots(70,.9,1.7,'rgba(150,110,50,.8)');break;
  case 15: /* Heaven-Sundering: golden fractures, rune circles, sparks */
    blobs(8,32,60,'rgba(232,192,92,.34)','rgba(232,192,92,0)');for(let i=0;i<3;i++){const cx=R()*S,cy=R()*S;wrap(()=>{for(let k=0;k<7;k++){let x=cx,y=cy,a=R()*6.28;g.lineCap='round';const pts=[[x,y]];for(let s=0;s<6;s++){a+=(R()-.5)*.7;x+=Math.cos(a)*(10+R()*12);y+=Math.sin(a)*(10+R()*12);pts.push([x,y])}for(const [w,c] of [[3.4,'rgba(240,190,70,.35)'],[1.2,'rgba(190,120,20,.9)']]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();pts.forEach((p,n)=>n?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke()}}})}for(let i=0;i<2;i++){const x=R()*S,y=R()*S,r=26+R()*10;wrap(()=>{g.strokeStyle='rgba(140,100,40,.55)';g.lineWidth=1.3;g.beginPath();g.arc(x,y,r,0,6.2832);g.stroke();g.beginPath();g.arc(x,y,r*.72,0,6.2832);g.stroke();for(let k=0;k<12;k++){const a=k*.5236+.2;g.beginPath();g.moveTo(x+Math.cos(a)*r*.76,y+Math.sin(a)*r*.76);g.lineTo(x+Math.cos(a+.1)*r*.94,y+Math.sin(a+.1)*r*.94);g.lineTo(x+Math.cos(a+.2)*r*.78,y+Math.sin(a+.2)*r*.78);g.stroke()}})}dots(60,.9,1.8,'rgba(230,170,40,.85)');dots(140,.6,1.3,'rgba(130,96,44,.4)');break;
  }
  return GTC[wi]=cv;
}
function plazaTile(){
  if(PT)return PT;
  const S=128,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
  let sd=777;const R=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  g.fillStyle='#7d7a70';g.fillRect(0,0,S,S); /* mortar */
  const n=4,w=S/n;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){const off=(r%2)*w/2,x=c*w+off,y=r*w,sh=.82+R()*.3;
    for(const ex of[-S,0,S]){g.fillStyle='rgb('+(210*sh|0)+','+(206*sh|0)+','+(192*sh|0)+')';g.fillRect(x+ex+1.5,y+1.5,w-3,w-3);
      g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x+ex+1.5,y+1.5,w-3,2.5);g.fillStyle='rgba(0,0,0,.14)';g.fillRect(x+ex+1.5,y+w-4,w-3,2.5)}}
  for(let i=0;i<70;i++){g.fillStyle='rgba(60,56,50,.2)';g.fillRect(R()*S,R()*S,1.5,1.5)}
  return PT=cv;
}
/* 2D: ground + plaza overlays (pattern, multiply), scrolled with the camera */
function pat2d(cv,k,ox,oy){
  const pt=ctx.createPattern(cv,'repeat'),w=cv.width*k,h=cv.height*k;
  try{pt.setTransform(new DOMMatrix([k,0,0,k,((ox%w)+w)%w,((oy%h)+h)%h]))}catch(e){}
  return pt;
}
/* SOLID STRUCTURES: the player cannot walk through them (and is pushed out if a dash / teleport ends inside one). Offsets are from the hub centre (C, C).
   The 3D hub (pagoda, forge, world gate, potion stall, lanterns) and the 2D hub (shrine, anvil, healer flowers, stall) are drawn differently, so each has its own list.
   rect = [cx, cy, halfW, halfH], circle = [cx, cy, r].  Monsters and other players are not affected (their own client moves them). */
/* ---------- v5_169 / v5_170 JUMP + STANDING ON STRUCTURES ----------
   Space or the JUMP button above Dodge. Real (symmetric) jump physics: up speed JUMP_V0, gravity JUMP_G, apex JUMP_H (+10% in v5_170), about JUMP_T seconds from flat ground.
   Every solid has a TOP HEIGHT H (world units). Below its top it blocks you; once you are higher than its top you pass over it, and if you come down on it you LAND and stand on it (P.jz = your height above the
   ground). Low tops (<= STEP, e.g. the pagoda's base platform) are simply walked up. Walk off an edge and you fall. Trees, tall crystals and pillars you cannot reach are always solid.
   Other players see your height: one small 'jz' effect message (rate limited, only while you are off the ground). */
const JUMP_T=.7,JUMP_H=88,JUMP_CD=.25,STEP=12,JUMP_V0=4*JUMP_H/JUMP_T,JUMP_G=8*JUMP_H/(JUMP_T*JUMP_T);
function doJump(){
  if(!started||P.dead>0||P.xfer||P.air||P.jcd>0)return;
  P.air=true;P.vz=JUMP_V0;
  ring(P.x,P.y,34,'#d9f2ff');spark(P.x,P.y,'#e8f6ff',8,90,.35,2.8);SFX('dodge');
}
const SOL_R=14;
/* rect = [cx, cy, halfW, halfH, H], circle = [cx, cy, r, H]; offsets from the hub centre (C, C). The 3D hub (pagoda, forge, world gate, potion stall, lanterns) and the 2D hub are drawn differently, so each has its own list. */
const SOL3={rects:[[0,0,78,78,9],[0,0,48,48,54],[225,90,39,32,42],[225,150,15,14,19],[-165,-99,36,22,21]],circ:[[0,-255,52,12],[0,-255,26,81],[0,-210,9,262],[-39,-277,9,262],[39,-277,9,262],[-270,90,10,105],[-180,90,10,105]]};
for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=(TOWN/1.5-6)*1.5;SOL3.circ.push([Math.cos(a)*r,Math.sin(a)*r,8,39])}
const QSOL=[[-225,165,11,60],[185,155,11,60]]; /* v5_384 quest NPCs (QNPC in 03_quests.js) */
const SOL2={rects:[[0,-36,69,51,60],[-169,50,26,20,22],[NPC.x-C,NPC.y-C+6,26,13,24]],circ:[[180,45,16,14],[0,-255,52,12],[0,-255,26,81],[0,-210,9,262],[-39,-277,9,262],[39,-277,9,262]]};
SOL3.circ.push(...QSOL);SOL2.circ.push(...QSOL);
/* scenery: collision radius (fraction of drawn size 28 x scale) and top height per world kit (forest, crystal, ruins, fungal, snow) and prop; null height = never standable; radius 0 = walk-through.
   2D draws every prop the same way (tree, rock, flat flowers), so it has its own numbers. */
const DECO_N=54; /* props per kit (v5_255: 24 -> 54); keep equal to the number of props AL3D.kit() builds */
const DECO_R3=[[.45,.7,.65,.6,.35,.45,0,0,.9,.4,.45,.6,.65,.5,.5,.15,.6,0,0,.6,.55,0,.8,.4,.5,.4,.5,0,.45,0,0,0,.2,.4,.8,.65,.9,0,0,.35,.2,0,.7,.8,.8,.3,.4,.4,.75,.45,.9,.9,.9,1],[.5,.85,.4,.7,.8,0,.4,.75,.3,.9,.7,.85,0,.35,1,.3,.5,.85,0,.4,.6,.25,.6,.6,0,.4,0,0,0,.5,0,.65,0,.5,0,.55,.2,.4,0,0,.4,0,.6,1.1,0,.8,.9,1,.5,0,.45,.4,.5,.8],[.8,.8,.9,.55,.9,1.1,.5,.9,1.1,.9,.4,.9,.4,.7,.45,0,1.1,.9,.3,.85,1,1,.7,1.2,.55,.4,.5,0,.7,.4,.4,.9,0,0,.9,.35,.55,0,.8,.4,.4,.65,.5,.8,.9,.8,0,.5,1,.3,.9,.3,.7,.7],[.5,0,.8,.35,.55,0,.5,.6,.45,0,1,.6,.45,1.1,.3,0,.25,0,.55,1.2,.55,.75,.85,.8,0,.5,0,0,0,0,.4,.5,.4,0,.4,.2,0,0,.55,.4,0,.65,.8,.7,.6,.6,.9,0,.3,.9,.4,.45,.6,.5],[.4,.25,.7,.6,.8,0,.45,.3,.45,.45,.8,0,.55,.9,.75,.8,0,.4,1.2,.8,.75,.45,.15,.55,0,.65,.2,.4,.65,0,0,.3,.7,.4,0,0,.7,.3,0,.9,.3,.8,1,.7,0,.5,.5,.3,.6,.7,.9,.6,.8,.2]]; /* collision radius per prop, as a fraction of drawn size 28 x scale (0 = walk-through) */
const DECO_H3=[[null,.95,.8,.45,null,.5,0,0,1.2,null,null,.4,.8,null,1.1,null,null,0,0,.3,null,0,null,null,null,null,null,null,null,null,null,null,null,null,null,.8,.5,null,null,null,null,null,.55,1,.6,null,null,null,.4,null,null,.8,.75,.9],[null,1.1,null,null,.5,0,null,.9,null,null,.8,1.1,0,null,.6,null,null,.3,0,null,null,null,.7,null,null,null,null,null,null,null,null,.8,null,null,null,null,null,null,null,null,null,null,null,.3,null,null,null,1,.5,null,.4,null,null,.4],[2.7,1.3,1.5,1.2,.8,null,null,.7,1.1,.9,null,.75,null,.6,null,0,1,.8,null,.8,1,null,.7,.45,null,null,null,null,.5,null,null,null,null,null,null,null,null,null,.55,null,.3,.8,null,.7,null,.5,null,null,.7,null,null,null,.35,.4],[null,0,.6,null,.6,0,null,1.2,null,0,.6,null,null,.5,null,0,null,0,.85,.9,null,.7,1,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,.8,.9,.4,null,.9,null,null,null,null,null,null,.5,.6],[null,null,.8,null,1,0,null,null,null,null,.9,0,1.1,null,.9,.65,0,null,.65,null,1.25,.55,null,null,null,.8,null,null,.8,null,null,null,.5,null,null,null,.8,null,null,null,null,.5,1,.3,null,.8,null,null,.3,.65,null,1.4,null,null]]; /* standable top height per prop (null = never standable) */
function decoR(d,is3,kit){return is3?DECO_R3[kit][d.k]*28*d.s:(d.k%3===0?9*d.s:d.k%3===1?14*d.s:0)} /* 2D draws every prop as one of 3 shapes: k%3 */
function decoH(d,is3,kit){if(is3){const h=DECO_H3[kit][d.k];return h==null?Infinity:h*28*d.s}return d.k%3===1?20*d.s:Infinity}
/* highest standable top under (x,y) that is at most `z0 + STEP` above my previous height (0 = the ground) */
function supportH(x,y,z0){
  const is3=!!(MODE3D&&T3.r),lim=z0+STEP+.01;let best=0;
  if(Math.abs(x-C)<=520&&Math.abs(y-C)<=520){
    const L=is3?SOL3:SOL2;
    for(const q of L.rects)if(q[4]<=lim&&q[4]>best&&Math.abs(x-(C+q[0]))<=q[2]+3&&Math.abs(y-(C+q[1]))<=q[3]+3)best=q[4];
    for(const q of L.circ)if(q[3]<=lim&&q[3]>best&&Math.hypot(x-(C+q[0]),y-(C+q[1]))<=q[2]+3)best=q[3];
  }
  {const a=BG.get(((x/256)|0)*512+((y/256)|0));if(a)for(const b of a)if(b.H<=lim&&b.H>best&&(b.rd?Math.hypot(x-b.x,y-b.y)<=b.hw+3:Math.abs(x-b.x)<=b.hw+3&&Math.abs(y-b.y)<=b.hh+3))best=b.H} /* v5_171 / v5_172 standable tops (watchtowers, ziggurat tiers, wells) */
  const kit=is3?kitOf(curWorld):0,cx=(x/256)|0,cy=(y/256)|0;
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++){const a=DG.get(gx*512+gy);if(!a)continue;
    for(const ix of a){if(is3&&LOW&&ix%3)continue;const d=deco[ix],r=decoR(d,is3,kit);if(r<=0)continue;const h=decoH(d,is3,kit);if(h>lim||h<=best)continue;
      if(Math.hypot(x-d.x,y-d.y)<=r+3)best=h}}
  return best;
}
/* ---------- v5_172 2D drawing of one building. (x,y) = footprint centre on screen, ex = how far its top is drawn above the ground ---------- */
function drawB2(b,x,y,ex){
  const k=b.k,hw=b.hw,hh=b.hh,c=ctx,R=(a,bb,w,h,f)=>{c.fillStyle=f;c.fillRect(a,bb,w,h)},
    poly=(pts,f)=>{c.fillStyle=f;c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fill()},
    circ=(a,bb,r,f)=>{c.fillStyle=f;c.beginPath();c.arc(a,bb,r,0,6.2832);c.fill()},
    dark=a=>R(x-hw,y+hh-ex,hw*2,ex,a),sh=()=>{c.fillStyle='rgba(0,0,0,.28)';if(b.rd){c.beginPath();c.arc(x+9,y+10,hw,0,6.2832);c.fill()}else c.fillRect(x-hw+9,y-hh+10,hw*2,hh*2)};
  sh();
  const lit='rgba(255,214,120,.85)',door=()=>R(x-9,y+hh-26,18,26,'#17120f');
  if(k===0){
    const wall=b.v===3?b.wh*.62:b.wh*.55;
    if(b.v===2){R(x-hw,y+hh-wall,hw*2,wall,b.wc);R(x-hw,y-hh-wall,hw*2,hh*2,b.tc);R(x-hw+4,y-hh-wall+4,hw*2-8,hh*2-8,b.rc);R(x-hw*.5,y-hh*.4-wall,hw*.5,hh*.5,b.wc)}
    else{R(x-hw,y+hh-wall,hw*2,wall,b.wc);
      if(b.v===1)poly([x-hw-8,y+hh-wall+4,x+hw+8,y+hh-wall+4,x,y-hh-wall*.95],b.rc);else poly([x-hw-8,y+hh-wall+4,x-hw*.55,y-hh-wall*.45,x+hw*.55,y-hh-wall*.45,x+hw+8,y+hh-wall+4],b.rc);
      c.fillStyle='rgba(255,255,255,.1)';c.fillRect(x-hw*.3,y-hh-wall*.3,hw*.6,hh*1.2);if(b.sd%2)R(x+hw*.3,y-hh-wall*.45-12,10,16,'#3a3532')}
    door();c.fillStyle=lit;if(hw>=60){c.fillRect(x-hw*.62,y+hh-wall*.72,11,11);c.fillRect(x+hw*.62-11,y+hh-wall*.72,11,11)}else c.fillRect(x+hw*.45-5,y+hh-wall*.72,10,10);
  }else if(k===1||k===12){
    const wall=k===1?b.wh*.6:b.wh*.7;R(x-hw,y+hh-wall,hw*2,wall,b.wc);
    if(k===1){poly([x-hw-12,y+hh-wall+5,x-hw*.6,y-hh-wall*.55,x+hw*.6,y-hh-wall*.55,x+hw+12,y+hh-wall+5],b.rc);R(x-hw*.62,y-hh-wall*.65,hw*1.24,7,b.ac);
      for(let q=-1;q<=1;q+=2)R(x+q*hw*.72-4,y+hh-wall,8,wall,b.tc);circ(x-hw*.6,y-hh-wall*.55,5,b.ac);circ(x+hw*.6,y-hh-wall*.55,5,b.ac)}
    else{poly([x-hw-8,y+hh-wall+4,x-hw+14,y-hh-wall*1.2,x+hw-14,y-hh-wall*1.2,x+hw+8,y+hh-wall+4],b.rc);R(x-hw+14,y-hh-wall*1.2,hw*2-28,4,b.ac)}
    R(x-14,y+hh-30,28,30,'#17120f');c.fillStyle=lit;for(let q=-2;q<=2;q+=1)if(q)c.fillRect(x+q*hw*.33-5,y+hh-wall*.7,10,10);
  }else if(k===2){
    R(x-hw,y-hh,hw*2,hh*2,b.wc);c.fillStyle='rgba(0,0,0,.22)';c.fillRect(x-hw,y+hh-ex*.6,hw*2,ex*.6);
    R(x-hw-4,y-hh-4,hw*2+8,hh*2-ex*.3,b.rc);const m=Math.max(3,Math.round(hw/9));for(let q=0;q<m;q++)R(x-hw+(q+.5)*(hw*2/m)-4,y-hh-10,8,8,b.wc);R(x-8,y+hh-24,16,22,'#14110f');
  }else if(k===3){
    const n=b.n,w0=hw*2;R(x-hw*1.05,y+hh-14,hw*2.1,14,'#6a625a');
    for(let t=0;t<n;t++){const wi=w0*(1-.15*t),yb=y+hh-14-t*34,tw=wi*.74,rw=wi*1.15;R(x-tw/2,yb-30,tw,30,b.wc);R(x-tw/2+4,yb-22,tw-8,6,b.ac);
      poly([x-rw/2,yb-24,x-rw*.22,yb-48,x+rw*.22,yb-48,x+rw/2,yb-24],b.rc)}
    const top=y+hh-14-n*34-36;R(x-2,top-30,4,34,b.ac);circ(x,top-32,5,b.ac);door();
  }else if(k===4){
    const tot=Math.min(b.wh*.6,300),gcl='rgba(190,230,255,.55)',win=(x0,w,yTop,h)=>{for(let r=0;r<h/14;r++)for(let q=0;q<w/12;q++){c.fillStyle=((r*7+q*13+b.sd)%5)<2?lit:gcl;c.fillRect(x0+q*12+3,yTop+r*14+3,7,8)}};
    if(b.v===0){const sec=[[1,tot*.55],[.74,tot*.28],[.5,tot*.17]];let yb=y+hh;
      for(const [f,h] of sec){const w=hw*2*f;R(x-w/2,yb-h,w,h,b.wc);win(x-w/2,w,yb-h,h);R(x-w/2-2,yb-h-4,w+4,5,b.tc);yb-=h}
      R(x-2,yb-50,4,50,'#3a3a3a');circ(x,yb-50,4,'#ff4a3a')}
    else if(b.v===1){R(x-hw,y+hh-tot,hw*2,tot,b.wc);win(x-hw,hw*2,y+hh-tot,tot);poly([x-hw-4,y+hh-tot,x-hw*.35,y+hh-tot-hw*.95,x+hw*.35,y+hh-tot-hw*.95,x+hw+4,y+hh-tot],b.rc);R(x-2,y+hh-tot-hw*.95-30,4,32,b.ac)}
    else{R(x-hw,y-tot,hw*2,tot,b.wc);circ(x,y,hw,b.wc);circ(x,y-tot,hw,b.tc);win(x-hw,hw*2,y-tot,tot);c.fillStyle=b.rc;c.beginPath();c.arc(x,y-tot,hw*.7,Math.PI,0);c.fill();R(x-2,y-tot-hw*.7-30,4,32,b.ac)}
    R(x-hw-3,y+hh-18,hw*2+6,18,b.tc);R(x-9,y+hh-18,18,18,'#17120f');
  }else if(k===5){
    const wall=b.wh*.6;R(x-hw,y+hh-wall,hw*2,wall,b.wc);R(x-hw-4,y+hh-wall-6,hw*2+8,8,b.tc);
    for(const q of[-1,1]){R(x+q*(hw-4)-6,y+hh-wall-60,12,wall+56,b.wc);poly([x+q*(hw-4)-9,y+hh-wall-60,x+q*(hw-4)+9,y+hh-wall-60,x+q*(hw-4),y+hh-wall-86],b.rc)}
    c.fillStyle=b.rc;c.beginPath();c.arc(x,y+hh-wall-6,hw*.66,Math.PI,0);c.fill();c.fillStyle='rgba(255,255,255,.14)';c.beginPath();c.arc(x-hw*.2,y+hh-wall-hw*.2,hw*.28,Math.PI,Math.PI*1.7);c.fill();R(x-2,y+hh-wall-6-hw*.66-22,4,24,b.ac);circ(x,y+hh-wall-6-hw*.66-24,4,b.ac);
    c.fillStyle='#17120f';c.beginPath();c.arc(x,y+hh,13,Math.PI,0);c.fill();
  }else if(k===6||k===13||k===10){
    const r=hw,H2=Math.min(b.wh*.62,260);circ(x,y,r,'#3a3530');
    if(k===13){const bands=4;for(let q=0;q<bands;q++){const w=r*(1-.1*q),yy=y-H2*q/bands;R(x-w,yy-H2/bands,w*2,H2/bands+1,q%2?b.rc:'#e8e4dc')}circ(x,y-H2-4,r*.5,'#ffe9a0');poly([x-r*.7,y-H2-4,x,y-H2-r*1.1,x+r*.7,y-H2-4],b.rc)}
    else if(k===10){poly([x-r,y,x-r*.68,y-H2,x+r*.68,y-H2,x+r,y],b.wc);poly([x-r*.8,y-H2+4,x,y-H2-r*.95,x+r*.8,y-H2+4],b.rc);
      const bx=x,by=y-H2*.8;c.strokeStyle='#a8895f';c.lineWidth=7;c.beginPath();c.moveTo(bx-62,by-62);c.lineTo(bx+62,by+62);c.moveTo(bx+62,by-62);c.lineTo(bx-62,by+62);c.stroke();circ(bx,by,7,b.tc)}
    else{R(x-r,y-H2,r*2,H2,b.wc);circ(x,y-H2,r,b.tc);R(x-r-5,y-H2-4,r*2+10,10,b.tc);poly([x-r-8,y-H2,x,y-H2-r*1.5,x+r+8,y-H2],b.rc);c.fillStyle=lit;for(let q=1;q<4;q++)c.fillRect(x-4+((q%2)?-r*.3:r*.3),y-H2*q/4,8,10)}
    R(x-7,y-4,14,16,'#17120f');
  }else if(k===7){
    circ(x,y,hw,b.wc);R(x-hw,y-34,hw*2,34,b.wc);c.fillStyle=b.ac;c.fillRect(x-hw,y-18,hw*2,4);circ(x,y-34,hw,b.rc);circ(x,y-44,hw*.55,'rgba(255,255,255,.12)');circ(x,y-52,5,b.tc);R(x-6,y-4,12,16,'#17120f');
  }else if(k===8){
    const H2=Math.min(b.wh*.62,270);R(x-hw*1.6,y+hh-10,hw*3.2,10,'#6a625a');poly([x-hw,y+hh-10,x-hw*.7,y+hh-H2,x+hw*.7,y+hh-H2,x+hw,y+hh-10],b.wc);
    poly([x-hw*.7,y+hh-H2,x,y+hh-H2-hw*1.4,x+hw*.7,y+hh-H2],b.ac);c.fillStyle='rgba(0,0,0,.25)';for(let q=1;q<=3;q++)c.fillRect(x-4,y+hh-10-q*H2*.22,8,12);
  }else if(k===9){
    const H2=b.H*.9;R(x-hw,y+hh-H2,hw*2,H2,b.zt?b.wc:b.tc);R(x-hw,y-hh-H2,hw*2,hh*2,b.zt===2?b.rc:b.wc);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(x-hw,y+hh-H2,hw*2,5);
    if(b.zt===0){R(x-14,y+hh-24,28,24,'#17120f')}
    if(b.zt===2){R(x-14,y-14-H2,28,22,b.tc);poly([x-20,y-14-H2,x,y-34-H2,x+20,y-14-H2],b.rc);circ(x,y-40-H2,5,b.ac)}
  }else if(k===11){
    const H2=Math.min(b.wh*.62,260);R(x-hw*1.4,y+hh-8,hw*2.8,8,b.tc);
    for(const s of[[-1,.5],[1,.42],[.0,1]]){const cx=x+s[0]*hw*.9,h=H2*s[1],w=hw*(s[1]>.9?.85:.45);const base=y+hh-6;
      poly([cx,base,cx+w,base-h*.45,cx,base-h,cx-w,base-h*.45],b.ac);poly([cx,base,cx+w,base-h*.45,cx,base-h],'rgba(255,255,255,.25)')}
  }else if(k===14){
    circ(x,y,hw,'#6a625a');circ(x,y,hw*.62,'#1d3a50');R(x-hw*.8-2,y-40,4,40,'#5a4a3a');R(x+hw*.8-2,y-40,4,40,'#5a4a3a');poly([x-hw*1.1,y-38,x,y-56,x+hw*1.1,y-38],b.rc);
  }else if(k>=15){
    const H2=Math.min(b.wh*.62,260),base=y+hh,line=(w,col)=>{c.strokeStyle=col;c.lineWidth=w},BONE='#e8e4dc',gl=b.ac;
    if(k===15){circ(x,y,hw,'rgba(70,66,56,.55)');for(let q=0;q<9;q++){const a=q/9*6.2832,px=x+Math.cos(a)*hw*.82,py=y+Math.sin(a)*hw*.82,hs=Math.min(b.wh,90)*(.8+((b.sd+q*37)%10)/25);R(px-9,py-hs,18,hs,q%2?b.wc:b.tc);R(px-9,py-hs,18,5,'rgba(255,255,255,.18)')}R(x-hw*.25,y-24,hw*.5,24,b.tc);circ(x,y-30,hw*.12,b.ac)}
    else if(k===16){circ(x,y,hw*.9,'rgba(0,0,0,.18)');R(x-hw*.34,y-H2*.7,hw*.68,H2*.7+4,'#efe6d2');c.fillStyle=b.rc;c.beginPath();c.ellipse(x,y-H2*.72,hw*1.3,H2*.36,0,Math.PI,0);c.fill();c.beginPath();c.ellipse(x,y-H2*.72,hw*1.3,hw*.3,0,0,Math.PI);c.fill();for(let q=0;q<6;q++){circ(x-hw*.9+((b.sd+q*53)%100)/100*hw*1.8,y-H2*.72-((b.sd+q*29)%10)/10*H2*.24,5,'#fff4e0')}R(x-6,y-18,12,20,'#17120f')}
    else if(k===17){const ph=44,wall=Math.min(b.wh*.5,80);for(const sx of[-1,1])R(x+sx*(hw-8)-4,base-ph,8,ph,'#5a4630');R(x-hw-4,base-ph-6,hw*2+8,8,'#6b5236');R(x-hw*.8,base-ph-6-wall,hw*1.6,wall,b.wc);poly([x-hw-6,base-ph-6-wall+3,x-hw*.45,base-ph-wall-6-hh*.9,x+hw*.45,base-ph-wall-6-hh*.9,x+hw+6,base-ph-6-wall+3],b.rc);R(x-9,base-ph-6-wall*.55,18,wall*.55,'#17120f');R(x+hw*.5,base-ph,6,ph,'#8a6a42')}
    else if(k===18){R(x-hw*1.05,base-8,hw*2.1,8,'#6a625a');poly([x-hw,base-8,x,base-H2*1.25,x,base-8],b.wc);poly([x+hw,base-8,x,base-H2*1.25,x,base-8],b.tc);poly([x-hw*.17,base-H2*1.05,x,base-H2*1.25,x+hw*.17,base-H2*1.05],b.ac);R(x-12,base-30,24,30,'#17120f')}
    else if(k===19){line(8,BONE);c.lineCap='round';for(let q=0;q<6;q++){const px=x+(q-2.5)*hw*.36;c.beginPath();c.ellipse(px,base,hh*.9,H2*.9,0,Math.PI,0);c.stroke()}line(10,'#f4f0e6');c.beginPath();c.moveTo(x-hw,base-H2*.9);c.lineTo(x+hw,base-H2*.9);c.stroke();for(let q=-3;q<=3;q++)circ(x+q*hw*.28,base-H2*.9,8,'#f4f0e6')}
    else if(k===20){circ(x,y,hw*1.2,'rgba(0,0,0,.2)');R(x-hw*.7,y-26,hw*1.4,26,b.tc);poly([x,y-H2*1.1,x+hw*.7,y-H2*.55-26,x,y-34,x-hw*.7,y-H2*.55-26],b.ac);poly([x,y-H2*1.1,x+hw*.7,y-H2*.55-26,x,y-34],'rgba(255,255,255,.28)');c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.arc(x,y-H2*.55-20,hw*1.1,0,6.2832);c.fill()}
    else if(k===21){const bh=Math.min(b.wh*.6,250),cw=hw*2;R(x-hw*1.1,base-12,cw*1.1,12,'#6a625a');R(x-hw,base-bh,cw,bh,b.wc);R(x-hw-6,base-bh-8,cw+12,10,b.tc);R(x-hw,base-bh-cw*.95,cw,cw*.95,b.wc);circ(x,base-bh-cw*.48,hw*.72,'#f3ecd2');c.strokeStyle='#222';c.lineWidth=2.5;c.beginPath();c.moveTo(x,base-bh-cw*.48);c.lineTo(x,base-bh-cw*.48-hw*.5);c.moveTo(x,base-bh-cw*.48);c.lineTo(x+hw*.34,base-bh-cw*.48);c.stroke();poly([x-hw-6,base-bh-cw*.95,x,base-bh-cw*.95-cw*.9,x+hw+6,base-bh-cw*.95],b.rc);R(x-2,base-bh-cw*.95-cw*.9-24,4,26,b.ac);R(x-9,base-26,18,26,'#17120f')}
    else if(k===22){R(x-hw,base-8,hw*2,8,'#6c675d');for(let q=0;q<5;q++){const px=x+(q-2)*hw*.4,h=Math.min(b.wh,150)*(.3+((b.sd+q*41)%10)/14);R(px-8,base-h-8,16,h,b.wc);if(h>b.wh*.55)R(px-10,base-h-14,20,7,b.tc)}R(x-hw*.6,base-Math.min(b.wh*.4,60)-8,hw*.55,Math.min(b.wh*.4,60),b.wc);R(x+hw*.3,base-18,hw*.3,10,b.tc)}
    else if(k===23){const wall=Math.min(b.wh*.42,110);R(x-hw,base-wall,hw*2,wall,b.wc);poly([x-hw-8,base-wall+4,x-hw*.5,base-wall-hh*.45,x+hw*.5,base-wall-hh*.45,x+hw+8,base-wall+4],b.rc);for(const sx of[-1,1]){R(x+sx*hw*.7-(hw*2)*.15,base-b.wh*.8,(hw*2)*.3,b.wh*.8-4,b.wc);poly([x+sx*hw*.7-(hw*2)*.19,base-b.wh*.8,x+sx*hw*.7,base-b.wh*1.1,x+sx*hw*.7+(hw*2)*.19,base-b.wh*.8],b.rc)}R(x-13,base-34,26,34,'#17120f');circ(x,base-wall*.8,9,gl)}
    else if(k===24){circ(x,y,hw*1.1,'rgba(0,0,0,.25)');for(let q=0;q<6;q++){const a=q*1.0472,px=x+Math.cos(a)*hw*.7,py=y+Math.sin(a)*hw*.5,hs=H2*(.35+((b.sd+q*31)%10)/16),w=hw*.28;poly([px,py,px+w,py-hs*.5,px,py-hs,px-w,py-hs*.5],q%2?b.rc:b.ac)}poly([x,y,x+hw*.5,y-H2*.5,x,y-H2*1.15,x-hw*.5,y-H2*.5],b.ac);poly([x,y,x+hw*.5,y-H2*.5,x,y-H2*1.15],'rgba(255,255,255,.28)')}
    else if(k===25){const wall=Math.min(b.wh*.5,120);R(x-hw,base-wall,hw*2,wall,b.wc);poly([x-hw-6,base-wall+4,x-hw*.6,base-wall-hh*.6,x+hw*.6,base-wall-hh*.6,x+hw+6,base-wall+4],b.rc);for(const sx of[-1,1]){R(x+sx*hw*.55-9,base-wall-hh*.6-44,18,wall+hh*.6+40,b.tc);circ(x+sx*hw*.55,base-wall-hh*.6-46,9,'#ff6a2a')}R(x-14,base-28,28,28,'#ff7a2a');R(x-6,base-22,12,10,'#ffd24a')}
    else if(k===26){const gap=22,wall=Math.min(b.wh*.7,150);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(x-hw+10,y-hh+14,hw*2,hh*2);R(x-hw*.7,base-gap+2,hw*1.4,14,'#7a7e89');R(x-hw,base-gap-10,hw*2,12,b.tc);for(let q=0;q<4;q++)R(x-hw*.8+q*hw*1.6/3-6,base-gap-wall,12,wall,b.wc);R(x-hw-4,base-gap-wall-10,hw*2+8,10,b.tc);poly([x-hw-8,base-gap-wall-8,x,base-gap-wall-hh*1.1,x+hw+8,base-gap-wall-8],b.rc)}
    else if(k===27){circ(x,y,hw*1.1,'#e8d9c0');c.fillStyle=b.wc;c.beginPath();c.arc(x,y,hw,Math.PI,0);c.fill();R(x-hw,y-1,hw*2,hw*.5,b.wc);for(let q=0;q<7;q++){const px=x+(q-3)*hw*.28,h=H2*(.35+((b.sd+q*17)%10)/16);poly([px-7,y-hw*.3,px,y-hw*.3-h,px+7,y-hw*.3],q%2?b.rc:b.ac)}circ(x,y-hw-8,9,'#fff6ff')}
    else if(k===28){circ(x,y,hw*1.5,'rgba(0,0,0,.22)');const th=Math.min(b.wh*.62,280);poly([x-hw*.9,y,x-hw*.45,y-th,x+hw*.45,y-th,x+hw*.9,y],b.wc);for(let q=1;q<5;q++)R(x-hw*(.9-q*.1),y-th*q/5,hw*(1.8-q*.2),5,b.tc);circ(x,y-th-12,hw*.9,b.ac);line(2.5,'#fff6a8');c.beginPath();c.moveTo(x,y-th-30);c.lineTo(x-6,y-th-14);c.lineTo(x+5,y-th-10);c.lineTo(x-2,y-th+4);c.stroke()}
    else if(k===29){R(x-hw,base-10,hw*2,10,'#6a625a');const wall=Math.min(b.wh*.4,56);R(x-hw*.6,base-10-wall-hh*.4,hw*1.2,wall,b.wc);poly([x-hw*.7,base-10-wall-hh*.4+3,x-hw*.4,base-10-wall-hh*.4-24,x+hw*.4,base-10-wall-hh*.4-24,x+hw*.7,base-10-wall-hh*.4+3],b.rc);for(const sx of[-1,1])R(x+sx*hw*.62-4,base-10-Math.min(b.wh*.7,92),8,Math.min(b.wh*.7,92),'#c4302b');R(x-hw*.8,base-10-Math.min(b.wh*.7,92)-6,hw*1.6,9,'#c4302b');R(x-hw*.95,base-10-Math.min(b.wh*.7,92)-16,hw*1.9,8,'#1d150f')}
    else if(k===30){R(x-hw*1.05,base-8,hw*2.1,8,'#cfc8b8');const ph=Math.min(b.wh*.8,150);for(const sx of[-1,1])R(x+sx*hw*.76-hw*.21,base-ph,hw*.42,ph,BONE);R(x-hw,base-ph-24,hw*2,26,BONE);R(x-hw*.25,base-ph-24-Math.min(b.wh*.26,42),hw*.5,Math.min(b.wh*.26,42),'#f0ece2');for(const sx of[-1,1]){R(x+sx*hw*.13-6,base-ph-24-30,12,12,'#16120f');poly([x+sx*hw*.2-6,base-ph-24-Math.min(b.wh*.26,42),x+sx*hw*.2,base-ph-24-Math.min(b.wh*.26,42)-22,x+sx*hw*.2+6,base-ph-24-Math.min(b.wh*.26,42)],'#d8d0bd')}}
    else if(k===31){c.fillStyle='#d6cbb0';c.beginPath();c.ellipse(x,y,hw,hw*.62,0,0,6.2832);c.fill();c.fillStyle=b.tc;c.beginPath();c.ellipse(x,y,hw*.86,hw*.52,0,0,6.2832);c.fill();for(let q=0;q<12;q++){circ(x+Math.cos(q*.5236)*hw*.72,y+Math.sin(q*.5236)*hw*.44,3.5,b.ac)}poly([x-hw*.12,y,x,y-Math.min(b.wh*.9,90),x+hw*.5,y+hw*.1],b.ac)}
    else if(k===32){const th=Math.min(b.wh*.55,150);poly([x-hw*1.3,y+hw*.4,x-hw*.9,y-th,x+hw*.9,y-th,x+hw*1.3,y+hw*.4],b.wc);R(x-hw*1.4,y-th-8,hw*2.8,10,b.tc);R(x-hw*1.1,y-th-18,hw*2.2,12,'#6a625a');poly([x-hw*.8,y-th-16,x,y-th-hw*2.9,x+hw*.8,y-th-16],'#ff7a1c');poly([x-hw*.45,y-th-16,x,y-th-hw*2.2,x+hw*.45,y-th-16],'#ffd24a')}
    else if(k===33){const ph=34,wall=Math.min(b.wh*.4,40);for(const sx of[-1,1])R(x+sx*(hw-6)-3,base-ph,6,ph,'#8a6a3a');R(x-hw-3,base-ph-5,hw*2+6,6,'#a8854f');R(x-hw*.86,base-ph-5-wall,hw*1.72,wall,'#c9ad6a');R(x-5,base-ph-5-wall*.7,10,wall*.7,'#3a2a18');poly([x-hw*1.2,base-ph-2-wall,x-hw*.25,base-ph-wall-hh*1.1,x+hw*.25,base-ph-wall-hh*1.1,x+hw*1.2,base-ph-2-wall],'#b59a5a');for(let q=0;q<5;q++)R(x+hw*.5,base-ph+q*7,12,3,'#8a6a3a')}
    else if(k===34){const g1=Math.min(b.wh*.4,46),g2=Math.min(b.wh*.36,42);R(x-hw,base-g1,hw*2,g1,'#d2cab6');R(x-hw-5,base-g1-5,hw*2+10,6,'#5e4128');R(x-hw,base-g1-5-g2,hw*2,g2,'#5e4128');for(let q=-2;q<=2;q++)R(x+q*hw*.38-hw*.1,base-g1-g2*.85,hw*.2,g2*.5,'#f2ecd8');poly([x-hw-8,base-g1-g2-4,x-hw*.5,base-g1-g2-hh*.7,x+hw*.5,base-g1-g2-hh*.7,x+hw+8,base-g1-g2-4],'#a8472e');door()}
    else if(k===35){R(x-hw,base-8,hw*2,8,'#8d826b');for(let q=0;q<6;q++){const px=x+(q-2.5)*hw*.38,h=Math.min(b.wh,150)*(.5+((b.sd+q*41)%10)/20);R(px-8,base-h-8,16,h,'#dccaa4');if(q<5&&((b.sd+q)%3))R(px+9,base-h*.7-8,hw*.38-18,8,'#dccaa4')}R(x-hw*.7,base-Math.min(b.wh*.5,70)-8,hw*.4,Math.min(b.wh*.5,70),'rgba(60,40,30,.5)');for(let q=0;q<5;q++)R(x-hw+((b.sd+q*57)%100)/100*hw*2,base-30-q*9,5,16,'#4f7a3a')}
    else if(k===36){const wall=Math.min(b.wh*.45,120);R(x-hw,base-wall,hw*2,wall,'#ece4cf');poly([x-hw-6,base-wall+3,x-hw*.5,base-wall-hh*.4,x+hw*.5,base-wall-hh*.4,x+hw+6,base-wall+3],'#a8442e');for(const sx of[-1,1]){const tx=x+sx*hw*.62,tw=hw*.3,th=Math.min(b.wh*.8,210);R(tx-tw,base-th,tw*2,th,'#ece4cf');R(tx-tw-3,base-th-6,tw*2+6,7,'#c9bfa5');poly([tx-tw-2,base-th-6,tx,base-th-tw*2.6,tx+tw+2,base-th-6],'#a8442e');R(tx-1.5,base-th-tw*2.6-12,3,14,'#e8e4dc');R(tx-5,base-th-tw*2.6-8,10,3,'#e8e4dc');R(tx-5,base-th*.7,10,16,'#7aa0c8')}R(x-12,base-30,24,30,'#17120f');circ(x,base-wall*.7,9,'#7aa0c8')}
    else if(k===37){const th=Math.min(b.wh*.85,330),fh=Math.min(b.wh*.3,90),cx=x+hw*.55;R(x-hw,base-fh,hw*2,fh,'#9a4a32');poly([x-hw-4,base-fh+2,x-hw*.4,base-fh-24,x+hw*.4,base-fh-24,x+hw+4,base-fh+2],'#7d8791');poly([cx-hw*.17,base-fh,cx-hw*.12,base-th,cx+hw*.12,base-th,cx+hw*.17,base-fh],'#9a4a32');for(let q=1;q<5;q++)R(cx-hw*.17+q*.4,base-fh-(th-fh)*q/5,hw*.34-q*.8,4,'#d9d2c0');R(cx-hw*.15,base-th-6,hw*.3,8,'#3a3330');c.fillStyle='rgba(215,212,205,.7)';for(let q=0;q<3;q++){c.beginPath();c.arc(cx+q*8,base-th-22-q*22,12+q*6,0,6.2832);c.fill()}R(x-14,base-30,28,30,'#17120f')}
    else if(k===38){const cols=['#e63946','#2ec4b6','#ff9f1c','#7b2cbf','#06d6a0'],ph=Math.min(b.wh*.35,90),fr=hw*.9;circ(x,y,hw*1.2,'rgba(0,0,0,.2)');R(x-hw*.3,y-ph,hw*.6,ph,'#cfc6b2');circ(x,y-ph-fr,fr,'#ffd23a');for(let q=-3;q<=3;q++)poly([x+q*fr*.28-6,y-ph-fr*1.7,x+q*fr*.28,y-ph-fr*(2.1+(3-Math.abs(q))*.14),x+q*fr*.28+6,y-ph-fr*1.7],cols[(q+3)%5]);circ(x-fr*.35,y-ph-fr*1.15,fr*.1,'#1a1a1a');circ(x+fr*.35,y-ph-fr*1.15,fr*.1,'#1a1a1a');c.strokeStyle='#b8202e';c.lineWidth=4;c.beginPath();c.arc(x,y-ph-fr*.95,fr*.5,.15,Math.PI-.15);c.stroke()}
    else if(k===39){const wall=Math.min(b.wh*.5,100);R(x-hw*1.02,base-8,hw*2.04,8,'#cfc8b8');R(x-hw,base-wall-8,hw*2,wall,'#f1ecdf');R(x-hw*1.02,base-wall-14,hw*2.04,7,'#d8d1c0');for(let q=0;q<6;q++)R(x+(q-2.5)*hw*.24-4,base-wall-6,8,wall,'#e8e2d2');poly([x-hw*.35,base-wall-14,x,base-wall-hh*.55,x+hw*.35,base-wall-14],'#f1ecdf');R(x-hw*.17,base-wall-14-Math.min(b.wh*.14,26),hw*.34,Math.min(b.wh*.14,26),'#f1ecdf');c.fillStyle='#9fb8c8';c.beginPath();c.arc(x,base-wall-14-Math.min(b.wh*.14,26),hw*.17,Math.PI,0);c.fill();R(x-1.5,base-wall-14-Math.min(b.wh*.14,26)-hw*.17-14,3,14,'#e3b559')}
    else if(k===40){const th=Math.min(b.wh*.6,190);circ(x,y,hw*1.1,'rgba(0,0,0,.2)');poly([x-hw*1.1,y,x-hw*.8,y-th,x+hw*.8,y-th,x+hw*1.1,y],'#b8ae96');R(x-hw*.9,y-th-24,hw*1.8,26,'#b8ae96');R(x-hw*1.1,y-th-4,hw*2.2,8,'#8d826b');poly([x-hw*1.1,y-th-24,x,y-th-24-hw*1.5,x+hw*1.1,y-th-24],'#9a4a32');R(x-1,y-th-24-hw*1.5-18,2,18,'#8d826b');R(x,y-th-24-hw*1.5-18,10,5,'#0038a8');R(x,y-th-24-hw*1.5-13,10,5,'#ce1126');R(x-hw*.2,y-th*.5,hw*.4,12,'#17120f')}
    else if(k===41){const th=Math.min(b.wh*.75,330);poly([x-hw*1.1,y+hh*.3,x-hw*.14,y-th,x+hw*.14,y-th,x+hw*1.1,y+hh*.3],'#4f7d3e');poly([x-hw*.7,y-th*.28,x-hw*.14,y-th,x+hw*.14,y-th,x+hw*.7,y-th*.28],'#7d7870');poly([x-hw*.35,y-th*.7,x-hw*.14,y-th,x+hw*.14,y-th,x+hw*.35,y-th*.7],'#5a5550');c.fillStyle='rgba(215,212,205,.7)';for(let q=0;q<4;q++){c.beginPath();c.arc(x+q*9,y-th-14-q*26,14+q*7,0,6.2832);c.fill()}}
  }
}
/* vertical movement of the player: jump, landing, standing on a top, stepping up, falling off an edge */
function playerVert(dt){
  const z0=P.jz||0,S=supportH(P.x,P.y,z0);
  if(P.air){
    P.vz-=JUMP_G*dt;const z1=z0+P.vz*dt;
    if(P.vz<=0&&z1<=S){P.jz=S;P.vz=0;P.air=false;P.jcd=JUMP_CD;ring(P.x,P.y,30,'#d9f2ff');spark(P.x,P.y,'#cdbfa0',6,70,.3,2.4)}
    else P.jz=Math.max(0,z1);
  }else{
    if(P.jcd>0)P.jcd-=dt;
    if(S>z0+.01)P.jz=S;                   /* walked / landed onto a low top: step up */
    else if(S<z0-.01){P.air=true;P.vz=0}  /* walked off an edge: fall */
    else P.jz=S;
  }
  /* tell the other players my height (only while off the ground, plus the final 0) */
  const now=performance.now()/1000,jz=Math.round(P.jz||0);
  if(MP&&(!P.jzT||now-P.jzT>=.1)&&(Math.abs(jz-(P.jzS||0))>=3||(jz!==(P.jzS||0)&&(jz===0||P.jzS===0))||(jz>0&&now-(P.jzT||0)>1.5))){P.jzS=jz;P.jzT=now;fxs({k:'jz',z:jz})}
}
/* push (x,y) out of every solid that is higher than me; returns true when it had to move */
function decoPush(o,is3){
  const SR=o.sr||SOL_R,kit=is3?kitOf(curWorld):0,z=o.jz||0;let hit=false;
  const cx=(o.x/256)|0,cy=(o.y/256)|0;
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++){
    const a=DG.get(gx*512+gy);if(!a)continue;
    for(const ix of a){
      if(is3&&LOW&&ix%3)continue; /* phones draw only every 3rd prop in 3D, so only those are solid */
      const d=deco[ix],rr=decoR(d,is3,kit);if(rr<=0)continue;
      const H=decoH(d,is3,kit);if(z>=H-1||(!o.air&&H-z<=STEP))continue; /* above it, or a low step I simply walk up */
      const r=rr+SR,dx=o.x-d.x,dy=o.y-d.y,d2=dx*dx+dy*dy;if(d2>=r*r)continue;
      hit=true;const dd=Math.sqrt(d2);o.x=d.x+(dd>1e-3?dx/dd:1)*r;o.y=d.y+(dd>1e-3?dy/dd:0)*r;
    }
  }
  return hit;
}
function solidPush(o){
  const SR=o.sr||SOL_R,is3=!!(MODE3D&&T3.r);let hit=false;
  for(let it=0;it<2;it++)if(decoPush(o,is3))hit=true;
  for(let it=0;it<2;it++){ /* v5_171 village buildings (rects, same rules as the hub structures) */
    const a=BG.get(((o.x/256)|0)*512+((o.y/256)|0));if(!a)break;const z=o.jz||0;let any=false;
    for(const b of a){
      if(z>=b.H-1||(!o.air&&b.H-z<=STEP))continue;
      if(b.rd){const dx=o.x-b.x,dy=o.y-b.y,R=b.hw+SR,d2=dx*dx+dy*dy;if(d2>=R*R)continue;hit=any=true;const d=Math.sqrt(d2);o.x=b.x+(d>1e-3?dx/d:1)*R;o.y=b.y+(d>1e-3?dy/d:0)*R;continue}
      const x0=b.x-b.hw,x1=b.x+b.hw,y0=b.y-b.hh,y1=b.y+b.hh,qx=clamp(o.x,x0,x1),qy=clamp(o.y,y0,y1),dx=o.x-qx,dy=o.y-qy,d2=dx*dx+dy*dy;
      if(d2>=SR*SR)continue;hit=any=true;
      if(d2>1e-6){const d=Math.sqrt(d2);o.x=qx+dx/d*SR;o.y=qy+dy/d*SR}
      else{const l=o.x-x0,r=x1-o.x,t=o.y-y0,bt=y1-o.y,m=Math.min(l,r,t,bt);
        if(m===l)o.x=x0-SR;else if(m===r)o.x=x1+SR;else if(m===t)o.y=y0-SR;else o.y=y1+SR}
    }
    if(!any)break;
  }
  if(Math.abs(o.x-C)>520||Math.abs(o.y-C)>520)return hit;
  const L=is3?SOL3:SOL2,z=o.jz||0;
  for(let it=0;it<2;it++){
    for(const q of L.rects){
      if(z>=q[4]-1||(!o.air&&q[4]-z<=STEP))continue;
      const cx=C+q[0],cy=C+q[1],x0=cx-q[2],x1=cx+q[2],y0=cy-q[3],y1=cy+q[3],qx=clamp(o.x,x0,x1),qy=clamp(o.y,y0,y1),dx=o.x-qx,dy=o.y-qy,d2=dx*dx+dy*dy;
      if(d2>=SR*SR)continue;hit=true;
      if(d2>1e-6){const d=Math.sqrt(d2);o.x=qx+dx/d*SR;o.y=qy+dy/d*SR}
      else{const l=o.x-x0,r=x1-o.x,t=o.y-y0,b=y1-o.y,m=Math.min(l,r,t,b); /* centre is inside: leave by the nearest side */
        if(m===l)o.x=x0-SR;else if(m===r)o.x=x1+SR;else if(m===t)o.y=y0-SR;else o.y=y1+SR}
    }
    for(const q of L.circ){
      if(z>=q[3]-1||(!o.air&&q[3]-z<=STEP))continue;
      const dx=o.x-(C+q[0]),dy=o.y-(C+q[1]),R=q[2]+SR,d2=dx*dx+dy*dy;
      if(d2>=R*R)continue;hit=true;const d=Math.sqrt(d2);o.x=C+q[0]+(d>1e-3?dx/d:1)*R;o.y=C+q[1]+(d>1e-3?dy/d:0)*R;
    }
  }
  return hit;
}
/* v5_381 MONSTERS ARE SOLID-BLOCKED TOO: the same push-out the player gets (buildings, props, hub structures), with the monster's own body radius. A chasing monster slides along a wall instead of walking through it.
   Only monsters near you are checked (far ones cannot be seen or touched; they are pushed out as soon as they come within MON_SOLID_D). */
const MON_SOLID_D=1500;
/* v5_383 OUT OF MELEE REACH: while you stand on (or jump over) a structure taller than a step, ground monsters cannot hit you: they cannot climb and the walls now keep them out. The server and the old distance rule only measured flat distance, so a monster at the foot of a wall still hit you on the roof. */
function overSolid(){return supportH(P.x,P.y,P.jz||0)>STEP}
function monSolid(m){
  if(m.dead||m.pend)return false;
  if(Math.abs(m.x-P.x)>MON_SOLID_D||Math.abs(m.y-P.y)>MON_SOLID_D)return false;
  m.sr=Math.max(10,Math.min(40,m.r*.9));m.jz=0;m.air=false;
  return solidPush(m);
}
function updatePlayer(dt){
  if(P.dead>0){P.air=false;P.vz=0;P.jz=0;P.dead-=dt;if(P.dead<=0)respawn();return}
  if(P.xfer){P.mv=null;P.target=null;P.task=null;P.mine=0;P.arRun=null;P.fol=null;return} /* v5_341 world transfer: standing still while the next world loads */
  P.atkCd-=dt;P.hurt-=dt;P.swing-=dt;
  P.pvpT=(MP&&PVPLVL>0&&P.dead<=0&&!inTown())?1:0; /* v5_158 legacy flag, now simply 'my mode lets me attack players' (the old 30 s flag and the always-on Arena are gone) */
  const ox0=P.x,oy0=P.y;
  pot.hp=Math.max(0,pot.hp-dt);pot.qi=Math.max(0,pot.qi-dt);pot.tp=Math.max(0,pot.tp-dt);pot.ck=Math.max(0,pot.ck-dt);
  if(P.tp>0){if(dist(P.x,P.y,P.tpx,P.tpy)>30)cancelTp('Teleport cancelled: you moved.');else{P.tp-=dt;tpFx(dt);if(P.tp<=0)finishTp()}}
  autoPot();for(let i=0;i<SCD.length;i++)if(SCD[i]>0)SCD[i]-=dt;P.bfT-=dt;P.vlT-=dt;P.drT-=dt;P.ceT-=dt;if(P.lsT>0)P.lsT-=dt;if(P.rfT>0)P.rfT-=dt;if(P.linkT>0)P.linkT-=dt;if(P.markT>0)P.markT-=dt;if(P.absT>0)P.absT-=dt;if(P.gsT>0)P.gsT-=dt;if(P.slowT>0)P.slowT-=dt;if(P.sprT>0)P.sprT-=dt;if(P.galeLock>0)P.galeLock-=dt;P.inv-=dt;if(P.shT>0){P.shT-=dt;if(P.shT<=0)P.sh=0}
  P.qi=Math.min(maxQi(),P.qi+dt*(3+P.lvl*.1+maxQi()*qrgVal()/100));
  if(P.hubSkMsg>0)P.hubSkMsg-=dt;
  if(P.rngMsg>0)P.rngMsg-=dt;
  if(inTown()){P.hp=Math.min(maxHp(),P.hp+maxHp()*.08*dt);P.qi=Math.min(maxQi(),P.qi+dt*8)}
  else P.hp=Math.min(maxHp(),P.hp+dt*(1+P.lvl*.15));

  if(amine&&!P.task&&!P.target&&!P.mv&&P.tp<=0&&!inTown()){
    amT-=dt;if(amT<=0){amT=.5;const o=nearestOre();if(o){P.task=o;P.mine=0;amWait=false}else if(!amWait){amWait=true;say('Auto-mine: waiting for an ore vein to respawn.','#8d9aa2')}}
  }
  {const rd=Math.hypot(P.x-(P.rlx===undefined?P.x:P.rlx),P.y-(P.rly===undefined?P.y:P.rly));P.rlx=P.x;P.rly=P.y; /* v5_278 how long you have been running without stopping (teleports / knock-backs are ignored) */
   if(rd>dt*40&&rd<dt*moveSpd()*4)P.runT=(P.runT||0)+dt;else if(rd<=dt*40)P.runT=0}
  P.arMvNow=false;const mx0=P.x,my0=P.y; /* v5_397 position at the start of the frame: the reserved-skill approach only walks when nothing else moved you */
  const speed=P.cast>0?0:moveSpd(); /* rooted while casting */
  let ix=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0)+joy.x;
  let iy=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0)+joy.y;
  /* v5_307 JOYSTICK RESPONSE: only a push very near the centre (JOY_WALK = 35% of its range, after the 12% dead zone) WALKS (slow, 30% -> 60% speed, small steps);
     anything beyond that is the normal full speed at once (before: speed grew in step with the push, so full speed needed a full push). Keyboard / tap-to-move are not affected. */
  const JOY_WALK=.35,kbHeld=!!(keys['d']||keys['arrowright']||keys['a']||keys['arrowleft']||keys['s']||keys['arrowdown']||keys['w']||keys['arrowup']),
    jm=Math.hypot(joy.x,joy.y),joyOn=joy.id!==null&&!kbHeld&&jm>.12,joyWalk=joyOn&&jm<JOY_WALK,
    sf=joyWalk?.3+.3*clamp((jm-.12)/(JOY_WALK-.12),0,1):1;
  P.walkSm=(PHONE&&joyWalk)?1:0;   /* v5_302 the 3D avatar takes small steps while walking */
  if(Math.abs(ix)>.12||Math.abs(iy)>.12){
    {const r=camRot(ix,iy);ix=r[0];iy=r[1]}
    const l=Math.max(.001,Math.hypot(ix,iy));   /* v5_307 unit direction: the speed no longer follows the push, only the walk zone slows it (sf) */
    P.x+=ix/l*speed*sf*dt;P.y+=iy/l*speed*sf*dt;if(!(P.dashT>0&&P.dg===3))P.face=Math.atan2(iy,ix);   /* v5_304 a back dive keeps facing the front */
    P.mv=null;P.task=null;P.mine=0;P.fatk=false;P.arRun=null;P.fol=null;stopMine('Auto-mine off.');P.arMvNow=true; /* v5_311 you are steering by hand */
  }else if(P.fol&&folStep(dt,speed)){
    /* v5_338 following the party leader (see folStep): out of range -> run to the leader; in range the normal fight / auto-hunt rules below apply */
  }else if(P.arRun){
    /* v5_335 running back to the auto-hunt anchor after a death (set in respawn). Steering by hand cancels it (the branch above), auto-hunt off / another world / 40 s
       without arriving ends it (the realm clamp then puts the player back as before). Monsters are ignored on the way; the anchor itself is not changed. */
    const r=P.arRun;r.t+=dt;
    /* stuck watchdog: the distance to the anchor must shrink by 40 within every 2.5 s, else the run is given up (a building / structure in the way) and the realm clamp teleports as before */
    const dl=Math.hypot(r.x-P.x,r.y-P.y);if(r.bd===undefined||dl<r.bd-40){r.bd=dl;r.st=0}else r.st=(r.st||0)+dt;
    if(!auto||curWorld===ARENA||!autoAnc||r.t>40||r.st>2.5||moveToward(r.x,r.y,40,dt,speed))P.arRun=null;
  }else if(P.task){
    const o=P.task;
    if(o.cd>0){P.task=null;P.mine=0}
    else if(moveToward(o.x,o.y,46,dt,speed)){
      P.mine+=dt;
      if(P.mine>=1.6){
        const n=1+(rnd()<.4?1:0)+(P.lvl>20?1:0)+Math.floor(P.lvl/60);
        P.ore+=n;lootIcon('o','&#9670;',n,'#7fe0ee');o.cd=30;P.task=null;P.mine=0;if(MP)netSend({t:'mine',i:ores.indexOf(o)});
        pop(o.x,o.y-20,'+'+n+' ore','#7fe0ee',14);say('Mined '+n+' darksteel ore.','#7fe0ee');qCount('mine',1);
      }
    }else P.mine=0;
  }else if(P.target&&!P.target.dead){
    const m=P.target,rng=BASIC_RANGE[P.cls]||0,reach=rng?rng+m.r:P.r+m.r+30;
    /* v5_315 STUCK-TARGET WATCHDOG (auto-hunt): a target that never loses health is dropped and skipped for 10 s, so the character looks for another monster instead of swinging at nothing for hours.
       Causes: the server already killed it but the client missed the kill message (ghost), a predicted kill that was never confirmed (pend), a monster that cannot be reached or hit. */
    if(auto&&!m.isPl){
      const cur=MP&&m.hpAuth!==undefined?m.hpAuth:m.hp;
      if(P.tgM!==m){P.tgM=m;P.tgHp=cur;P.tgT=0}
      else if(cur<P.tgHp-.5){P.tgT=0;P.tgHp=cur}else{P.tgT+=dt;P.tgHp=Math.min(P.tgHp,cur)}
      if(m.pend||P.tgT>5){P.skipM=m;P.skipT=10;P.target=null;P.tgM=null;P.fatk=false}
    }else P.tgM=null;
    if(!P.target){/* dropped by the watchdog: nothing to do this frame, the next frame picks a new target */}
    else if(inTown())P.target=null; /* v5_90 no attacking inside the hub */
    else if(m.isPl&&(!MP||!NET.peers.has(m.id)||!pvpOk(m)))P.target=null; /* v5_158 a player target is only valid while my PvP mode allows it (outside the hub) */
    else if(dist(m.x,m.y,P.x,P.y)>(m.isPl?900:650)){P.target=null}
    else if(moveToward(m.x,m.y,rng?rng*BASIC_STAND:reach-6,dt,speed)===false){/* chasing */}
    if(P.target&&dist(m.x,m.y,P.x,P.y)<=reach&&P.atkCd<=0&&!(P.atkBlk>0)&&!trOpen()){ /* v5_362 no normal attack for SKILL_ATK_BLOCK (1 s) after a skill cast starts; it comes back by itself */
      P.face=Math.atan2(m.y-P.y,m.x-P.x);
      const c=rnd()<critChance(),dd=dist(m.x,m.y,P.x,P.y);let d=Math.round(atkVal()*(.9+rnd()*.2)*(c?critMul():1)*(1+babVal()/100));
      if(rng){d=Math.max(1,Math.round(d*(1-BASIC_FALL*clamp(dd/reach,0,1))));{const l=Math.max(.06,dd/BASIC_PSPD);projs.push({x:P.x,y:P.y,vx:Math.cos(P.face)*BASIC_PSPD,vy:Math.sin(P.face)*BASIC_PSPD,life:l,l0:l,dmg:0,hit:new Set(),ang:P.face,col:BASIC_COL[P.cls],cos:true,sc:BASIC_PSC})}} /* ranged normal attack: damage falloff + a visible bolt (v5_343: cosmetic projectile flying to the target, replaces the old 6-spark trail; cos:true = it never hits anything) */
      if(m.isPl)hitPeer(m,d,c);else hitMonster(m,d,c);
      P.qi=Math.min(maxQi(),P.qi+3);P.atkCd=atkCd();P.skT='';P.swing=.18;SFX('swing');fxs({k:'sw',f:+P.face.toFixed(2)});if(!rng)skfxCast({t:(basicSwN^=1)?'basic_a':'basic_b',cls:P.cls,x:P.x,y:P.y,face:P.face,tx:m.x,ty:m.y,r:70,col:MELEE_BASIC_COL[P.cls]}); /* v5_343 small sword slash on a melee normal attack */
    }
  }else if(P.mv){
    P.arMvNow=true; /* v5_311 click / tap to move is a move command too */
    if(moveToward(P.mv.x,P.mv.y,6,dt,speed))P.mv=null;
  }else if(auto&&P.tp<=0&&inTown()&&!pvpOnly()&&curWorld!==ARENA){
    /* v5_100 auto-hunt inside the hub: attacking is blocked there, so walk out of the hub (toward the nearest monster) and fight outside. Not used in PvP. */
    P.target=null;const m0=nearest(6000),an=m0?Math.atan2(m0.y-C,m0.x-C):Math.atan2(P.y-C,P.x-C);
    moveToward(C+Math.cos(an)*(TOWN+60),C+Math.sin(an)*(TOWN+60),4,dt,speed);
  }else if(auto&&P.tp<=0){
    P.target=nearest(1000);if(!P.target&&curWorld===ARENA){let b=null,bd=1000;for(const q of foes()){const d=dist(q.x,q.y,P.x,P.y);if(d<bd){bd=d;b=q}}P.target=b}
  }
  if(P.target&&P.target.dead)P.target=null;
  if(!P.target)P.fatk=false; /* F attack mode ends when the target is gone or you walk away */
  if(P.sel&&(P.sel.dead||(P.sel.isPl&&(!MP||!NET.peers.has(P.sel.id)))))P.sel=null;

  P.rsvA=-1;
  if(P.rsv>=0){const rid=EQ[P.rsv];P.rsvT-=dt;
    if(P.dead>0||P.rsvT<=0||rid<0||SCD[rid]>0||!skCanPay(SKILLS[rid]))P.rsv=-1;
    else{
      const oor=skOor(rid); /* v5_397 target out of THIS skill's reach: keep the reservation and walk into range, cast on arrival */
      if(oor){
        if(wantsMove())P.rsv=-1; /* steering by hand cancels it */
        else if(P.tp<=0&&!P.pend&&!(P.cast>0)&&P.x===mx0&&P.y===my0&&!(P.dashT>0)){P.mv=null;P.arMvNow=true;moveToward(oor.t.x,oor.t.y,oor.stop,dt,speed)}
      }else if(!(P.skLock>0)||P.rsv>=AUTO_SLOTS){const r=P.rsv;P.rsv=-1;useSkill(r)}}} /* v5_189 reserved skill fires first, as soon as it is ready */
  if((auto||P.fatk||(P.target&&!P.target.dead))&&P.tp<=0){ /* v5_111 skills with AUTO lit cast in EVERY attack mode: auto-hunt, F, Space, click / double-click attack, Attack button, PvP attack and fight-back */
    const t=P.target;
    if(t&&!t.dead){
      const d=dist(t.x,t.y,P.x,P.y);
      let near=0;for(const m of (pvpOnly()?foes():mons))if(!m.dead&&dist(m.x,m.y,P.x,P.y)<120)near++;
      {let bs=1e9;for(let i=0;i<AUTO_SLOTS;i++){const id=EQ[i];if(id<0||!AUTOSK[i])continue;const k=SKILLS[id];if(!autoWants(k.t,d,t,near)||!skCanPay(k))continue;const w=Math.max(0,SCD[id]);if(w<bs){bs=w;P.rsvA=i}}} /* v5_189 next auto skill = ready soonest (slot order breaks ties) */
      if(!(P.skLock>0)&&!(P.rsv>=0)&&!wantsMove())for(let i=0;i<AUTO_SLOTS;i++){ /* v5_190 a manually reserved skill is the NEXT cast: auto skills wait for it */ /* v5_153 AUTO skills wait while you steer (keys / joystick): stop moving and they cast again */const id=EQ[i];if(id<0||!AUTOSK[i])continue;const ty=SKILLS[id].t; /* slot 1 first, then 2, 3 ... */
        const u=autoWants(ty,d,t,near);
        if(u&&useSkill(i,true))break} /* first skill that really fired wins; the rest wait for the next cast */
    }
  }
  if(P.cast>0)P.cast-=dt;
  if(P.pend){const q=P.pend;q.t+=dt;if(P.dead>0){P.pend=null;teleClearOwn()}else if(q.t>=q.D){P.pend=null;P.teleOn=q.spec;try{useSkill(q.i,q.auto,true)}finally{P.teleOn=null}}} /* v5_349 second half of a telegraphed cast: the hit, only inside the shown area */
  if(P.skipT>0){P.skipT-=dt;if(P.skipT<=0)P.skipM=null} /* v5_315 */
  blinkTick(dt); /* v5_363 blink glide + trails */
  trWatch(); /* v5_368 an open trade ends when you move, cast or die */
  P.dcd=Math.max(0,(P.dcd||0)-dt);P.skLock=Math.max(0,(P.skLock||0)-dt);P.atkBlk=Math.max(0,(P.atkBlk||0)-dt);
  if(P.dashT>0){const e0=1-P.dashT/DASH_T;P.dashT-=dt;const e1=1-Math.max(0,P.dashT)/DASH_T,st=DASH_DIST*(dashEase(e1,P.dg)-dashEase(e0,P.dg));P.x+=P.dvx*st;P.y+=P.dvy*st;P.dgU=e1;
    /* v5_142 dash animation: ghost trail left along the path (fades behind you), streak sparks flung backwards, soft landing ring */
    spark(P.x,P.y,'#bfe9ff',3,18,.5,3.6);spark(P.x,P.y,'#ffffff',1,10,.35,2.4);spark(P.x-P.dvx*18,P.y-P.dvy*18,'#7fc4ff',2,70,.3,2.2);
    if(P.dashT<=0){ring(P.x,P.y,58,'#bfe9ff');spark(P.x,P.y,'#e8f6ff',12,110,.4,3);P.dg=0}}
  const d=dist(P.x,P.y,C,C);
  if(d>RIM-20){P.x=C+(P.x-C)/d*(RIM-20);P.y=C+(P.y-C)/d*(RIM-20)}
  /* v5_311 moving by hand during auto-hunt: no clamp while you walk; the zone where you stop becomes the new starting realm (silent, no prompt) */
  if(auto){if(P.arMvNow)P.arMoving=true;else if(P.arMoving){P.arMoving=false;autoAnchorNow()}}else P.arMoving=false;
  autoRealmClamp(); /* v5_283 auto-hunt stays within 1 zone of where it was started */
  if(solidPush(P)&&P.mv){P.mvBlk=(P.mvBlk||0)+dt;if(P.mvBlk>.35){P.mv=null;P.mvBlk=0}}else P.mvBlk=0; /* v5_167 solid structures; a click-to-move that keeps pressing into a wall is cancelled */
  playerVert(dt);
  const mvd=Math.hypot(P.x-ox0,P.y-oy0);
  P.mvAmt+=((mvd>.05?1:0)-P.mvAmt)*Math.min(1,dt*10);P.anim+=mvd*.07;
  if(Math.cos(P.face)>.1)P.dir=1;else if(Math.cos(P.face)<-.1)P.dir=-1;
}
function updateMonsters(dt){
  const town=inTown();
  if(curWorld!==ARENA){
    bossWaveT-=dt;
    if(bossWaveT<=0){bossWaveT=BOSS_WAIT_MIN+rnd()*(BOSS_WAIT_MAX-BOSS_WAIT_MIN);spawnBossWave()}
    for(let i=mons.length-1;i>=0;i--){
      const m=mons[i];if(!m.boss)continue;
      if(m.dead){if((m.dieT||0)<=0)mons.splice(i,1);continue}
      if(m.state!=='chase')m.life-=dt; /* vanish timer is paused while the boss is in attack (chase) mode */
      if(m.life<=0){if(P.target===m)P.target=null;say(m.name+' (Lv '+m.lvl+') has vanished.','#8d9aa2');mons.splice(i,1)}
    }
  }
  for(const m of mons){
    if(m.flash>0)m.flash-=dt;if(m.hitT>0)m.hitT-=dt;
    if(m.dead){
      m.dieT=Math.max(0,(m.dieT||0)-dt);
      m.respawn-=dt;
      if(m.respawn<=0){m.dead=false;m.hp=m.maxhp;m.x=m.hx;m.y=m.hy;m.state='idle'}
      continue;
    }
    m.cd-=dt;m.atkT=Math.max(0,(m.atkT||0)-dt);
    const dp=dist(P.x,P.y,m.x,m.y);
    if(m.state==='chase'){
      /* v5_113 bosses have a MUCH larger leash (BOSS_LEASH from home, BOSS_LOSE from you) so they cannot be dragged out and reset easily; normal monsters unchanged */
      if(P.dead>0||town||dp>(m.boss?BOSS_LOSE:MON_LOSE)||dist(m.x,m.y,m.hx,m.hy)>(m.boss?BOSS_LEASH:MON_LEASH))m.state='return';
    }else if(m.state==='idle'){
      if(P.dead<=0&&!town&&dp<m.aggro)m.state='chase';
      else{
        m.wt-=dt;
        if(m.wt<=0){m.wt=2+rnd()*3;const a=rnd()*6.28;const s=rnd()<.5?0:30;m.wx=Math.cos(a)*s;m.wy=Math.sin(a)*s}
        const nx=m.x+m.wx*dt,ny=m.y+m.wy*dt;
        if(dist(nx,ny,m.hx,m.hy)<120){m.x=nx;m.y=ny}
      }
    }
    if(m.state==='return'){
      const dx=m.hx-m.x,dy=m.hy-m.y,d=Math.hypot(dx,dy);
      if(d<8)m.state='idle';else{m.x+=dx/d*m.spd*1.4*dt;m.y+=dy/d*m.spd*1.4*dt}
      m.hp=Math.min(m.maxhp,m.hp+m.maxhp*.2*dt);
    }else if(m.state==='chase'){
      const reach=m.r+P.r+4;
      if(dp>reach){const dx=P.x-m.x,dy=P.y-m.y;m.x+=dx/dp*m.spd*dt;m.y+=dy/dp*m.spd*dt}
      else if(m.cd<=0&&!overSolid()){ /* v5_383 not while you are up on a roof / platform */
        m.cd=m.boss?1.4:1.2;m.atkT=.25;
        hurtPlayer(Math.max(1,Math.round(m.atk*MON_ATK_MUL*(.85+rnd()*.3)*(1-defRedAt(defVal(),m.lvl))*monGap(m.lvl,P.lvl))),false,m.lvl,m);retaliate(m);
      }
    }
    if(monSolid(m)&&m.state==='return'&&dist(m.x,m.y,m.hx,m.hy)<60)m.state='idle'; /* v5_381 monsters cannot walk into buildings / trees / hub structures; blocked right next to a home spot that is inside one = home */
  }
}
/* ---------- v5_165 SPIRIT VISUALS ----------
   Summons used to be one tiny orbiting spark. Now every spirit is a bright, large body (wolf = head / body / tail + glowing eyes, guardian = big orb with 4 satellites, Dao clone = a tall light figure,
   sentinel = a glowing pillar) with a ground ring that pulses beneath it, and it marks its target SPIRIT_WU seconds before it strikes (line + red ring on the target).
   Other players see them too: the owner sends ONE small 'sp' effect message when the set of spirits changes (kinds, counts, seconds left); the receivers draw them locally. Purely visual. */
const SPIRIT_WU=.35,SPV={1:{r:84,w:1.1},2:{r:104,w:.5},3:{r:66,w:0},4:{r:92,w:.4}}; /* v5_183 orbit speeds roughly halved (were 2.4 / 1.1 / 0 / .9 rad/s) */
function spiritViz(o,list,dt){
  o.spvT=(o.spvT||0)-dt;if(o.spvT>0||!list.length)return;o.spvT=LOW?.05:.033;
  const cnt={},idx={};for(const q of list)cnt[q.k]=(cnt[q.k]||0)+1;
  for(const q of list){
    const k=q.k,n=cnt[k],i=idx[k]=(idx[k]||0)+1,j=i-1,v=SPV[k]||SPV[1],col=q.col||'#9fe0ff',hot=q.fz?'#ff9a7a':col;
    let x,y,an=time*v.w*(q.fz?1.5:1)+j*6.2832/n;
    if(k===3){const f=(o.face||0)+1.5708;x=o.x+Math.cos(f)*v.r;y=o.y+Math.sin(f)*v.r}
    else{const rr=v.r+Math.sin(time*2.5+j*1.7)*7;x=o.x+Math.cos(an)*rr;y=o.y+Math.sin(an)*rr}
    q.px=x;q.py=y;
    if(k===1){const d=an+1.5708,cx=Math.cos(d),cy=Math.sin(d);
      spark(x+cx*12,y+cy*12,hot,1,6,.32,7.5);spark(x,y,hot,1,6,.34,9);spark(x-cx*14,y-cy*14,hot,1,6,.3,6.5);spark(x-cx*27,y-cy*27,hot,1,8,.28,4.5);
      spark(x+cx*15,y+cy*15,'#ffffff',1,3,.26,3.2); /* eyes / bright core */
      spark(x-cx*40,y-cy*40,hot,1,10,.4,3);}
    else if(k===2){spark(x,y,hot,1,6,.34,13);spark(x,y,'#ffffff',1,3,.28,5);for(let m=0;m<4;m++){const g=time*1.6+m*1.5708;spark(x+Math.cos(g)*20,y+Math.sin(g)*20,hot,1,4,.3,4.5)}}
    else if(k===3){for(let m=0;m<4;m++)spark(x,y-m*9,m?col:'#ffffff',1,5,.3,m?8:6);spark(x,y,'#ffffff',1,4,.3,5)}
    else{spark(x,y,hot,1,5,.34,10);for(let m=0;m<4;m++){const g=m*1.5708+.785;spark(x+Math.cos(g)*11,y+Math.sin(g)*11,col,1,3,.3,5)}spark(x,y,'#ffffff',1,3,.28,3.5)}
    if(!q.rt||time>q.rt){q.rt=time+.5+j*.07;ring(x,y,k===2?36:26,hot)} /* ground ring pulsing under every spirit */
  }
}
/* tell the other players about my spirits (only when they change) */
function spiritSync(){
  if(!MP)return;
  const sig=P.spirits.map(q=>q.k+(q.fz?'f':'')).sort().join(),now=performance.now()/1000;let mx=0;for(const q of P.spirits)mx=Math.max(mx,q.t);
  if(sig===P.spSig&&!(mx>0&&now+mx>(P.spExp||0)+1.5))return;
  P.spSig=sig;P.spExp=now+mx;const a=[0,0,0,0];let c='',f=0;for(const q of P.spirits){a[q.k-1]++;if(!c)c=q.col;if(q.fz)f=1}
  fxs({k:'sp',a,t:Math.ceil(mx),c:c||'#9fe0ff',f})
}
function updateMisc(dt){
  for(let i=delayed.length-1;i>=0;i--){const q=delayed[i];q.t-=dt;if(q.t<=0){delayed.splice(i,1);q.f()}}
  /* Spirit Summoner: spirits orbit you and strike the nearest monster */
  if(P.spirits.length){
    if(P.dead>0)P.spirits.length=0;
    else for(let i=P.spirits.length-1;i>=0;i--){const sp=P.spirits[i];sp.t-=dt;sp.cd-=dt;
      if(sp.t<=0){P.spirits.splice(i,1);continue}
      if(sp.wu>0){ /* v5_165 strike warning: the spirit marks its target SPIRIT_WU seconds before the hit lands */
        sp.wu-=dt;const b=sp.tg;
        if(!b||b.dead||b.pend){sp.wu=0;sp.tg=null}
        else{if(!sp.wr||sp.wr<=0){sp.wr=.12;ring(b.x,b.y,b.r+26,'#ff5a4a');if(sp.px!==undefined)sigLine(sp.px,sp.py,b.x,b.y,sp.col,8)}sp.wr-=dt;
          if(sp.wu<=0){sp.tg=null;sd(b,sp.dmg);spark(b.x,b.y,sp.col,14,200,.4,3.4);ring(b.x,b.y,44,sp.col);spark(sp.px||P.x,sp.py||P.y,'#ffffff',8,120,.3,4)}}
        continue}
      if(sp.cd<=0&&!pvpOnly()&&!inTown()){let b=(P.target&&!P.target.isPl&&!P.target.dead&&!P.target.pend&&dist(P.target.x,P.target.y,P.x,P.y)<sp.r)?P.target:null,bd=sp.r;if(!b)for(const m of mons){if(m.dead||m.pend)continue;const d=dist(m.x,m.y,P.x,P.y);if(d<bd){bd=d;b=m}}
        if(b){sp.cd=sp.iv;sp.tg=b;sp.wu=Math.min(SPIRIT_WU,sp.iv*.6);sp.wr=0}}}
  }
  petFight(dt);
  spiritViz(P,P.spirits,dt);spiritSync();
  if(MP)for(const q of NET.peers.values())if(q.spx){if(performance.now()/1000>q.spx.e){q.spx=null;continue}if(Math.hypot(q.x-P.x,q.y-P.y)<1100)spiritViz(q,q.spx.list,dt)}
  for(let i=projs.length-1;i>=0;i--){
    const p=projs[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
    spark(p.x,p.y,'#cfe8ff',1,30,.3,2.2);
    for(const m of ((p.cos||pvpOnly())?NONE:mons)){
      if(m.dead||p.hit.has(m)||dist(m.x,m.y,p.x,p.y)>m.r+14)continue;
      p.hit.add(m);const c=rnd()<critChance();
      hitMonster(m,rangedDmg(m,Math.round(p.dmg*(c?critMul():1)*(.9+rnd()*.2)),1-p.life/p.l0),c);
    }
    if(!p.cos)for(const q of foes()){
      if(p.hit.has(q)||dist(q.x,q.y,p.x,p.y)>q.r+14)continue;
      p.hit.add(q);const c=rnd()<critChance();
      hitPeer(q,Math.round(p.dmg*(c?critMul():1)*(.9+rnd()*.2)*(1-RANGE_FALL*clamp(1-p.life/p.l0,0,1))),c);
    }
    if(p.life<=0)projs.splice(i,1);
  }
  for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=fx[i].max)fx.splice(i,1)}
  for(let i=tele.length-1;i>=0;i--){tele[i].t+=dt;if(tele[i].t>=tele[i].max||(P.dead>0&&tele[i].own))tele.splice(i,1)} /* v5_345 */
  for(let i=texts.length-1;i>=0;i--){const t=texts[i];t.t+=dt;t.y-=28*dt;if(t.t>1)texts.splice(i,1)}
  for(let i=items.length-1;i>=0;i--){
    const it=items[i];it.t+=dt;
    const d=dist(it.x,it.y,P.x,P.y);
    if(P.dead<=0&&d<90&&it.t>.3){
      it.x+=(P.x-it.x)/d*320*dt;it.y+=(P.y-it.y)/d*320*dt;
      if(d<18){
        if(it.k==='c'){P.coins+=it.a;lootIcon('c','&#9679;',it.a,'#e3b559');pop(P.x,P.y-30,'+'+it.a,'#e3b559',12)}
        else if(it.k==='g')takeGear(it);
        else{P.ore+=it.a;lootIcon('o','&#9670;',it.a,'#7fe0ee');pop(P.x,P.y-30,'+'+it.a+' ore','#7fe0ee',12)}
        items.splice(i,1);continue;
      }
    }
    if(it.t>(it.k==='g'?900:90))items.splice(i,1);
  }
  for(const o of ores){if(o.cd>0)o.cd-=dt;else if(rnd()<dt*.8)parts.push({x:o.x+(rnd()-.5)*18,y:o.y-8,vx:0,vy:-18,life:.9,max:.9,col:'#9aefff',size:1.8})}
  if(P.mine>0&&P.task&&rnd()<dt*30)spark(P.task.x,P.task.y,'#9aefff',1,120,.35,2);
  for(let i=parts.length-1;i>=0;i--){const q=parts[i];q.life-=dt;if(q.life<=0){parts.splice(i,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;const dr=Math.pow(.04,dt);q.vx*=dr;q.vy*=dr}
  for(let i=beams.length-1;i>=0;i--){beams[i].t+=dt;if(beams[i].t>=beams[i].max)beams.splice(i,1)}
  shake*=Math.pow(.02,dt);
}

/* ---------- draw ---------- */
function circle(x,y,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fill()}
function drawWorld(){
  ctx.fillStyle='#0b0e11';ctx.fillRect(0,0,VW,VH);
  const ox=-cam.x,oy=-cam.y;
  circle(C+ox,C+oy,RIM+30,'#1b1f26');
  for(let i=ZONES.length-1;i>=0;i--)circle(C+ox,C+oy,Math.min(RIM,ZONES[i].d),ZONES[i].fill);
  {ctx.save();ctx.beginPath();ctx.arc(C+ox,C+oy,RIM,0,6.2832);ctx.clip();ctx.globalCompositeOperation='multiply';ctx.fillStyle=pat2d(groundTile(curWorld),1.5,ox,oy);ctx.fillRect(0,0,VW,VH);ctx.restore()} /* v5_167 soil / grass / rock texture */
  if(curWorld===ARENA){ctx.strokeStyle='rgba(255,90,70,.85)';ctx.lineWidth=8;ctx.beginPath();ctx.arc(C+ox,C+oy,RIM,0,6.2832);ctx.stroke()}
  // town plaza
  circle(C+ox,C+oy,TOWN,'#41413a');
  circle(C+ox,C+oy,TOWN-14,'#4b4a41');
  {ctx.save();ctx.beginPath();ctx.arc(C+ox,C+oy,TOWN-14,0,6.2832);ctx.clip();ctx.globalCompositeOperation='multiply';ctx.fillStyle=pat2d(plazaTile(),.6,ox,oy);ctx.fillRect(C+ox-TOWN,C+oy-TOWN,TOWN*2,TOWN*2);ctx.restore()} /* cobblestones */
  ctx.strokeStyle='rgba(232,224,202,.18)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(C+ox,C+oy,TOWN-14,0,6.2832);ctx.stroke();
  ctx.strokeStyle='rgba(227,181,89,.35)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(C+ox,C+oy,TOWN,0,6.2832);ctx.stroke();
  // decorations
  const dp=W[curWorld].dp||['#16241d','#1c2f25','#4d5258','#5d636a'];for(const d of deco){
    const x=d.x+ox,y=d.y+oy;
    if(x<-40||y<-40||x>VW+40||y>VH+40)continue;
    const kk=d.k%3;
    if(kk===0){
      ctx.fillStyle=dp[0];
      const wsw=(.3+.42*Math.sin(performance.now()/1000*1.15+(d.x*.8+d.y*.6)*.0021)+.26*Math.sin(performance.now()/1000*2.4+(d.x*.8+d.y*.6)*.0038+1.3))*d.s; /* v5_404 the treetops lean with the wind (3D has the full wind) */
      ctx.beginPath();ctx.moveTo(x+wsw*5,y-34*d.s);ctx.lineTo(x+15*d.s,y);ctx.lineTo(x-15*d.s,y);ctx.fill();
      ctx.fillStyle=dp[1];
      ctx.beginPath();ctx.moveTo(x+wsw*9,y-48*d.s);ctx.lineTo(x+11*d.s+wsw*3,y-18*d.s);ctx.lineTo(x-11*d.s+wsw*3,y-18*d.s);ctx.fill();
    }else if(kk===1){
      ctx.fillStyle=dp[2];ctx.beginPath();ctx.ellipse(x,y,16*d.s,10*d.s,0,0,6.2832);ctx.fill();
      ctx.fillStyle=dp[3];ctx.beginPath();ctx.ellipse(x-3*d.s,y-3*d.s,9*d.s,5*d.s,0,0,6.2832);ctx.fill();
    }else{
      ctx.fillStyle='rgba(60,110,120,.55)';ctx.beginPath();ctx.ellipse(x,y,26*d.s,14*d.s,0,0,6.2832);ctx.fill();
      ctx.fillStyle='rgba(230,150,170,.8)';ctx.beginPath();ctx.arc(x-6*d.s,y-2,4*d.s,0,6.2832);ctx.fill();
    }
  }
  // v5_172 buildings (15 kinds, drawn with an upward 'extrusion' so tall ones rise up the screen)
  for(const b of bld){
    const x=b.x+ox,y=b.y+oy,ex0=Math.min(b.wh*.62,270);
    if(x<-b.hw-80||y<-b.hh-ex0-120||x>VW+b.hw+80||y>VH+b.hh+80)continue;
    drawB2(b,x,y,ex0);
  }
  // sanctum buildings
  const px=C+ox,py=C+oy;
  ctx.save();ctx.translate(px,py);ctx.scale(1.5,1.5);ctx.translate(-px,-py);
  ctx.fillStyle='#6b2a26';ctx.fillRect(px-46,py-30,92,40);
  ctx.fillStyle='#8a352f';ctx.fillRect(px-38,py-58,76,30);
  ctx.fillStyle='#e3b559';
  ctx.beginPath();ctx.moveTo(px-60,py-30);ctx.lineTo(px,py-48);ctx.lineTo(px+60,py-30);ctx.lineTo(px+50,py-24);ctx.lineTo(px,py-40);ctx.lineTo(px-50,py-24);ctx.fill();
  ctx.beginPath();ctx.moveTo(px-50,py-58);ctx.lineTo(px,py-84);ctx.lineTo(px+50,py-58);ctx.lineTo(px+40,py-52);ctx.lineTo(px,py-72);ctx.lineTo(px-40,py-52);ctx.fill();
  // forge anvil + lotus
  ctx.fillStyle='#2a2d31';ctx.fillRect(px-130,py+20,34,14);ctx.fillRect(px-122,py+34,18,12);
  ctx.fillStyle='#d9503f';circle(px-113,py+14,4,'#d9503f');
  ctx.fillStyle='#e6a0b8';
  for(let i=0;i<6;i++){const a=i*1.047;ctx.beginPath();ctx.ellipse(px+120+Math.cos(a)*9,py+30+Math.sin(a)*9,8,4,a,0,6.2832);ctx.fill()}
  circle(px+120,py+30,5,'#e3b559');
  ctx.fillStyle='#e8e0ca';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText('Lotus Forge',px-113,py+62);ctx.fillText('Lotus Healer',px+120,py+56);
  { /* v5_263c Kabankalan City pylon (hub-local 0,-170), side view of the symmetric tripod: triangular ramp, railings, 3 poles with a gap at the top, plain red beam + crown panel, lamps */
    const qx=px,qy=py-170,H=140,Y0=8;ctx.save();ctx.translate(qx,qy);ctx.scale(1.25,1.25);ctx.translate(-qx,-qy); /* pylon enlarged 25% */
    const rd=y=>24-14*(y-Y0)/(H-Y0);
    ctx.fillStyle='#6f6d62';ctx.beginPath();ctx.moveTo(qx-57,qy+14);ctx.lineTo(qx+57,qy+14);ctx.lineTo(qx+33,qy+2);ctx.lineTo(qx-33,qy+2);ctx.fill();
    ctx.fillStyle='#8a3a30';ctx.fillRect(qx-28,qy+1,56,2);
    ctx.strokeStyle='#e8e4d8';ctx.lineWidth=.8;ctx.lineCap='butt';
    for(const hh of[3.2,7]){ctx.beginPath();ctx.moveTo(qx-rd(hh+Y0)*.866,qy-hh+2);ctx.lineTo(qx+rd(hh+Y0)*.866,qy-hh+2);ctx.stroke()}
    for(let i=0;i<=16;i++){const x=qx-20.8+i*2.6;ctx.beginPath();ctx.moveTo(x,qy+2);ctx.lineTo(x,qy-5.5);ctx.stroke()}
    ctx.strokeStyle='#7d6a58';ctx.lineCap='round';ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(qx-20.8,qy);ctx.lineTo(qx-8.7,qy-H);ctx.moveTo(qx+20.8,qy);ctx.lineTo(qx+8.7,qy-H);ctx.stroke();
    const my=H*.265,mw=rd(my)*.866,ty=H*.86,tw=rd(ty)*.866;
    ctx.fillStyle='#b3342a';ctx.fillRect(qx-mw-1,qy-my-6,mw*2+2,12);ctx.fillStyle='#6b5440';ctx.fillRect(qx-mw-2,qy-my-6.6,mw*2+4,2.6);ctx.fillStyle='#b3342a';ctx.fillRect(qx-tw-1,qy-ty-7.5,tw*2+2,15);
    ctx.strokeStyle='#7d6a58';ctx.lineWidth=5.5;ctx.beginPath();ctx.moveTo(qx,qy+10);ctx.lineTo(qx,qy-H);ctx.stroke();
    ctx.strokeStyle='#3a3f45';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(qx-rd(H*.93)*.866,qy-H*.93);ctx.lineTo(qx-rd(H*.93)*.866-13,qy-H*1.04);ctx.moveTo(qx+rd(H*.93)*.866,qy-H*.93);ctx.lineTo(qx+rd(H*.93)*.866+13,qy-H*1.04);ctx.stroke();
    for(const sg of[-1,1]){const lx=qx+sg*(rd(H*.93)*.866+15),ly=qy-H*1.04,gr=ctx.createRadialGradient(lx,ly,1,lx,ly,22);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.35,'rgba(255,240,190,.5)');gr.addColorStop(1,'rgba(255,220,140,0)');ctx.fillStyle=gr;ctx.fillRect(lx-22,ly-22,44,44);ctx.fillStyle='#fff';ctx.fillRect(lx-4,ly-1.5,8,3)}
    ctx.restore();
    ctx.fillStyle='#e8e0ca';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.fillText('Kabankalan Pylon',qx,qy+40);
  }
  ctx.restore();
  // potion merchant stall
  {const nx=NPC.x+ox,ny=NPC.y+oy;
   ctx.fillStyle='#4a3a2e';ctx.fillRect(nx-26,ny+2,52,16);
   ctx.fillStyle='#3f5a4a';ctx.fillRect(nx-6,ny-20,12,22);circle(nx,ny-26,7,'#e9c9a4');
   ctx.fillStyle='#d9b24a';ctx.beginPath();ctx.moveTo(nx-10,ny-30);ctx.lineTo(nx,ny-44);ctx.lineTo(nx+10,ny-30);ctx.fill();
   circle(nx-14,ny+2,5,'#ff5a4a');circle(nx+14,ny+2,5,'#5aa8ff');
   ctx.fillStyle='#e3b559';ctx.fillText('Potion Merchant',nx,ny+34);ctx.fillStyle='#8d9aa2';ctx.fillText('click or press N',nx,ny+47);ctx.fillStyle='#e8e0ca'}
  qDraw2(ox,oy); /* v5_384 quest NPCs */
  // ore
  for(const o of ores){
    const x=o.x+ox,y=o.y+oy;
    if(x<-30||y<-30||x>VW+30||y>VH+30)continue;
    const live=o.cd<=0;
    ctx.fillStyle=live?'#2e6f7d':'#2b3236';
    ctx.beginPath();ctx.moveTo(x,y-18);ctx.lineTo(x+12,y-2);ctx.lineTo(x+6,y+9);ctx.lineTo(x-8,y+9);ctx.lineTo(x-13,y-4);ctx.fill();
    ctx.fillStyle=live?'#7fe0ee':'#4a545a';
    ctx.beginPath();ctx.moveTo(x,y-18);ctx.lineTo(x+5,y-4);ctx.lineTo(x-5,y-2);ctx.fill();
  }
}
function drawItems(){
  const ox=-cam.x,oy=-cam.y;
  for(const it of items){
    const x=it.x+ox,y=it.y+oy+Math.sin(it.t*5)*2;
    if(it.k==='c'){circle(x,y,5,'#e3b559');circle(x,y,2.4,'#a8812c')}
    else if(it.k==='g'){
      ctx.save();ctx.globalAlpha=.28+.14*Math.sin(it.t*4);circle(x,y,19,it.col);ctx.restore();
      ctx.save();ctx.fillStyle=it.col;ctx.strokeStyle='#fff';ctx.lineWidth=1.6;ctx.beginPath();
      for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.lineTo(x+Math.cos(a)*10,y+Math.sin(a)*10)}
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#10161a';ctx.font='700 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(GEAR.find(q=>q.k===it.slot).ic,x,y+.5);ctx.restore()}
    else{ctx.fillStyle='#7fe0ee';ctx.beginPath();ctx.moveTo(x,y-7);ctx.lineTo(x+6,y);ctx.lineTo(x,y+7);ctx.lineTo(x-6,y);ctx.fill()}
  }
}
function bar(x,y,w,pct,col){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(x-w/2,y,w,5);ctx.fillStyle=col;ctx.fillRect(x-w/2,y,w*clamp(pct,0,1),5)}
function limb(x1,y1,x2,y2,w,col){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function drawMonster(m){
  const x=m.x-cam.x,y=m.y-cam.y;
  if(x<-100||y<-120||x>VW+100||y>VH+90)return;
  if(m.lx===undefined){m.lx=m.x;m.ly=m.y;m.ph=Math.random()*6;m.mv=0;m.dir=1}
  const dd=Math.min(6,Math.hypot(m.x-m.lx,m.y-m.ly));
  m.mv+=((dd>.1?1:0)-m.mv)*.2;m.ph+=dd*.11;
  if(Math.abs(m.x-m.lx)>.05)m.dir=m.x>m.lx?1:-1;
  else if(m.state==='chase'&&!m.dead)m.dir=P.x>=m.x?1:-1;
  m.lx=m.x;m.ly=m.y;
  const st=TYPES.indexOf(m.t),sc=m.boss?(m.lvl>60?2.3:1.9):m.r/14,col=m.flash>0?'#ffffff':m.col;
  const k=m.dead?Math.max(0,(m.dieT||0)/.5):m.pend?Math.max(0,1-(m.pendT||0)/.35):1; /* v5_339 predicted kill fades out */
  if(m.boss&&!m.dead){
    ctx.strokeStyle='rgba(227,181,89,'+(.35+.2*Math.sin(time*3))+')';ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(x,y+8*sc,30*sc*.8,10*sc*.8,0,0,6.2832);ctx.stroke();
  }
  ctx.fillStyle='rgba(0,0,0,'+(.3*k)+')';ctx.beginPath();ctx.ellipse(x,y+8*sc,(st===4?10:15)*sc,5*sc,0,0,6.2832);ctx.fill();
  const bob=(st!==3&&st!==4&&st!==6)?Math.abs(Math.sin(m.ph))*2*m.mv:0;
  const lg=m.atkT>0?Math.sin((1-m.atkT/.25)*Math.PI)*5:0;
  ctx.save();
  let hr=0,hox=0,hoy=0;if(m.hitT>0&&m.hitT0>0){const q=1-m.hitT/m.hitT0;hr=Math.sin(q*Math.PI)*(1-q*.3)*(m.hitK||1)*(m.boss?.45:1);hox=(m.hitDx||0)*hr*8;hoy=(m.hitDy||0)*hr*8} /* v5_380 hit reaction: jolt away + squash */
  ctx.translate(x+hox,y-bob*sc+hoy);ctx.scale(m.dir*sc*(1+.1*hr),sc*(.45+.55*k)*(1-.16*hr));
  ctx.globalAlpha=k;ctx.translate(lg,0);
  const mv=m.mv;
  if(st===0||st===5){
    const sw=Math.sin(m.ph)*5*mv;
    limb(-10,3,-10-sw,10,3.2,'rgba(0,0,0,.35)');limb(8,3,8+sw,10,3.2,'rgba(0,0,0,.35)');
    ctx.strokeStyle=col;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-14,-4);ctx.quadraticCurveTo(-20,-8,-24,-9+Math.sin(time*6+m.ph)*3);ctx.stroke();
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-2,15,8,0,0,6.2832);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.ellipse(1,1,11,4,0,0,6.2832);ctx.fill();
    if(st===5){
      ctx.strokeStyle='rgba(30,10,0,.6)';ctx.lineWidth=2;
      for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(i*4,-9);ctx.lineTo(i*4+2,-1);ctx.stroke()}
      ctx.fillStyle='rgba(255,170,60,'+(.5+.3*Math.sin(time*8))+')';
      for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(-8+i*6,-9);ctx.lineTo(-6+i*6,-15-Math.sin(time*9+i)*3);ctx.lineTo(-4+i*6,-9);ctx.fill()}
    }
    limb(-6,3,-6+sw,10,3.4,col);limb(12,3,12-sw,10,3.4,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(16,-6,7,5.5,-.15,0,6.2832);ctx.fill();
    ctx.beginPath();ctx.moveTo(20,-8);ctx.lineTo(28,-4);ctx.lineTo(20,-2);ctx.fill();
    ctx.beginPath();ctx.moveTo(12,-10);ctx.lineTo(14,-17);ctx.lineTo(17,-10);ctx.fill();
    circle(19,-7,1.4,'#ffdf6b');circle(27.5,-4.2,1.3,'#111');
  }else if(st===1){
    const sw=Math.sin(m.ph)*4*mv;
    limb(-2,5,-2+sw,12,4.5,'#33261c');limb(3,5,3-sw,12,4.5,'#33261c');
    limb(-5,-10,-8,-2+Math.sin(m.ph+3)*3*mv,3.5,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-7,-12);ctx.lineTo(7,-12);ctx.lineTo(9,6);ctx.lineTo(-9,6);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.3)';ctx.fillRect(-8,0,16,3);
    circle(1,-17,6.5,'#e0b790');
    ctx.fillStyle='#2b2118';ctx.beginPath();ctx.arc(1,-18,7.4,3.3,6.1);ctx.fill();
    ctx.fillStyle='#a33';ctx.fillRect(-4,-14,10,3);
    circle(4,-17.5,1,'#111');
    const atk=m.atkT>0,da=atk?-.1:.9+Math.sin(m.ph)*.3*mv,hx=7+(atk?6:0),hy=-7;
    limb(5,-10,hx,hy,3.5,col);
    ctx.strokeStyle='#d5dde3';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(hx+Math.cos(da)*12,hy+Math.sin(da)*12);ctx.stroke();
  }else if(st===2||st===8){
    const sw=Math.sin(m.ph)*4*mv;
    limb(-9,4,-9-sw,11,4.5,'rgba(0,0,0,.4)');limb(10,4,10+sw,11,4.5,'rgba(0,0,0,.4)');
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-2,18,11,0,0,6.2832);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.35)';
    for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(i*4-2,-10);ctx.lineTo(i*4,-16);ctx.lineTo(i*4+2,-10);ctx.fill()}
    limb(-4,4,-4+sw,11,5,col);limb(14,4,14-sw,11,5,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(18,0,9,8,0,0,6.2832);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(25,2,4,3.5,0,0,6.2832);ctx.fill();
    ctx.fillStyle='#f1ead6';ctx.beginPath();ctx.moveTo(22,4);ctx.lineTo(29,0);ctx.lineTo(25,6);ctx.fill();
    if(st===8){
      ctx.fillStyle='#ffe29a';ctx.beginPath();ctx.moveTo(17,-6);ctx.lineTo(24,-18);ctx.lineTo(20,-5);ctx.fill();
      ctx.fillStyle='rgba(255,200,120,'+(.5+.3*Math.sin(time*7))+')';
      for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(i*4-2,-10);ctx.lineTo(i*4,-20-Math.sin(time*8+i)*3);ctx.lineTo(i*4+2,-10);ctx.fill()}
    }
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(13,-6);ctx.lineTo(15,-12);ctx.lineTo(18,-6);ctx.fill();
    circle(20,-3,1.5,'#200');
    ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.arc(-19,-4,3,0,5);ctx.stroke();
  }else if(st===3){
    const w=m.ph*.9+time*2,amp=3+mv*4;
    for(let i=8;i>=1;i--){
      const px=-i*6,py=Math.sin(w-i*.8)*amp,rr=7.5-i*.55;
      circle(px,py,rr,col);
      circle(px,py+rr*.3,rr*.5,'rgba(255,240,170,.35)');
      if(i%2)circle(px,py-rr*.4,rr*.35,'rgba(0,0,0,.22)');
    }
    const hy=Math.sin(w)*amp;
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(-1,hy-1,6,10,0,0,6.2832);ctx.fill();
    circle(2,hy,7.5,col);
    circle(5,hy-2.5,1.6,'#ffe066');circle(5,hy+2.5,1.6,'#ffe066');
    if(Math.sin(time*9+m.ph)>.5){
      ctx.strokeStyle='#e0403a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(9,hy);ctx.lineTo(15,hy);ctx.lineTo(18,hy-2);ctx.moveTo(15,hy);ctx.lineTo(18,hy+2);ctx.stroke();
    }
  }else if(st===7){
    const sw=Math.sin(m.ph)*4*mv;
    limb(-5,4,-5+sw,12,7,'rgba(0,0,0,.4)');limb(6,4,6-sw,12,7,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-12,-18);ctx.lineTo(12,-18);ctx.lineTo(14,2);ctx.lineTo(-14,2);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.moveTo(-12,-18);ctx.lineTo(-3,-18);ctx.lineTo(-6,2);ctx.lineTo(-14,2);ctx.fill();
    circle(0,-8,4.5,'rgba(255,110,80,'+(.6+.4*Math.sin(time*3+m.ph))+')');
    circle(-13,-17,6,col);circle(13,-17,6,col);
    ctx.fillStyle=col;ctx.fillRect(-5,-28,10,9);circle(2,-24,1.6,'#ff7a5a');
    const fa=m.atkT>0?1:0;
    limb(-13,-15,-18,-4-Math.sin(m.ph+2)*2*mv,6,'rgba(0,0,0,.35)');circle(-18,-3,5,'rgba(0,0,0,.35)');
    limb(13,-15,19+fa*8,-4+fa*2+Math.sin(m.ph+2)*2*mv,6,col);circle(20+fa*8,-3+fa*2,5,col);
  }else{
    ctx.translate(0,-9+Math.sin(time*2+m.ph)*3);
    ctx.globalAlpha=k*.92;
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-8,-14);ctx.quadraticCurveTo(-14,0,-12,10);
    for(let j=0;j<=4;j++)ctx.lineTo(-12+j*6,10+((j%2)?5:0)+Math.sin(time*5+j+m.ph)*2);
    ctx.quadraticCurveTo(14,0,8,-14);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(0,-4,5,10,0,0,6.2832);ctx.fill();
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,-17,8,3.1,6.3);ctx.lineTo(8,-12);ctx.lineTo(-8,-12);ctx.fill();
    ctx.fillStyle='#0b0812';ctx.beginPath();ctx.ellipse(1,-16,5,5,0,0,6.2832);ctx.fill();
    circle(0,-16.5,1.5,'#e9d6ff');circle(4,-16.5,1.5,'#e9d6ff');
    const ax=18+(m.atkT>0?8:0);
    ctx.strokeStyle='rgba(233,214,255,.6)';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(6,-8);ctx.quadraticCurveTo(14,-8+Math.sin(time*4)*3,ax,-6);ctx.stroke();
    circle(ax+1,-6,3,'rgba(190,150,255,.9)');
    if(st===6){
      ctx.fillStyle='rgba(220,245,255,.9)';
      for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*3-1.5,-23);ctx.lineTo(i*3,-30+Math.abs(i)*2);ctx.lineTo(i*3+1.5,-23);ctx.fill()}
    }
  }
  ctx.restore();
  if(m.dead||m.pend)return;
  const topY=y-(m.boss?32.6*sc:26*sc);
  if(m.state==='chase'||m.hp<m.maxhp)bar(x,topY,m.boss?56:34,m.hp/m.maxhp,m.boss?'#e3b559':'#d9503f');
  ctx.fillStyle=m.lvl>P.lvl+4?'#ff8a7a':'#e8e0ca';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText('Lv'+m.lvl+' '+m.name+' \u00b7 DEF '+effMonDef(m),x,topY-5);
  if(P.target===m){ctx.strokeStyle='#e3b559';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.ellipse(x,y+8*sc,m.r+8,(m.r+8)*.45,0,0,6.2832);ctx.stroke();ctx.setLineDash([])}
  else if(P.sel===m){ctx.strokeStyle='#f4efe0';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+8*sc,m.r+8,(m.r+8)*.45,0,0,6.2832);ctx.stroke()}
}
/* ---------- 2D look parts (hair styles, headwear, outfit extras, aura). c = canvas context already translated to the feet/hip origin, dir = -1/1 side facing, 0 = front view (wardrobe preview) ---------- */
function hexA(h,a){const n=parseInt(h.slice(1),16);return 'rgba('+(n>>16)+','+((n>>8)&255)+','+(n&255)+','+a+')'}
function cDot(c,x,y,r,f){c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,6.2832);c.fill()}
function cTri(c,x1,y1,x2,y2,x3,y3,f){c.fillStyle=f;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.lineTo(x3,y3);c.closePath();c.fill()}
function cLine(c,x1,y1,x2,y2,w,col){c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
function look2Back(c,S,dir,t,mv){
  const d=dir||1,sw=Math.sin(t*2)*1.4*mv-d*mv*2.4,hood=S.ot===2;
  if(hood){cDot(c,0,-20,9.4,S.robe);cDot(c,-d*2,-12.5,6,S.robe);return}
  if(S.hs===0){c.strokeStyle=S.hair;c.lineWidth=3.2;c.lineCap='round';c.beginPath();c.moveTo(-d*3,-25);c.quadraticCurveTo(-d*10+sw,-18,-d*8+sw*1.5,-8);c.stroke();cDot(c,-d*8+sw*1.5,-7.5,2.4,S.hair)}
  else if(S.hs===2){c.fillStyle=S.hair;c.beginPath();c.moveTo(-7.4,-22);c.quadraticCurveTo(-10.6+sw,-8,-7+sw*1.4,3);c.lineTo(7+sw*1.4,3);c.quadraticCurveTo(10.6+sw,-8,7.4,-22);c.closePath();c.fill()}
  else if(S.hs===6){c.strokeStyle=S.hair;c.lineWidth=3.6;c.lineCap='round';c.setLineDash([3.4,1.1]);c.beginPath();c.moveTo(-d*4,-23);c.quadraticCurveTo(-d*10+sw,-14,-d*8+sw*1.6,-2);c.stroke();c.setLineDash([]);cDot(c,-d*8+sw*1.6,-1.6,1.8,S.trim)}
}
function look2Front(c,S,dir,t,mv){look2Hair(c,S,dir,t,mv);look2Face(c,S,dir);look2Wear(c,S,dir)}
function look2Hair(c,S,dir,t,mv){
  const d=dir||1,hood=S.ot===2,hw=S.hw,flat=hw===2||hw===7||hw===10;
  if(!hood&&S.hs!==7){c.fillStyle=S.hair;c.beginPath();c.arc(0,-22,7.5,3.14,6.28);c.fill();
    if(S.hs===5){for(let i=-3;i<=3;i++)if(!flat)cTri(c,i*2.3-1.6,-26.5,i*2.3+1.6,-26.5,i*2.8,-33-(i&1?3:0)+Math.abs(i)*.8,S.hair)}
    else if(S.hs===4){if(!flat){cDot(c,-5.4,-27,3.2,S.hair);cDot(c,5.4,-27,3.2,S.hair)}}
    else if((S.hs===0||S.hs===1)&&!flat)cDot(c,-d*1,-29,3,S.hair)}
  if(hood){c.strokeStyle=S.trim;c.lineWidth=1.6;c.beginPath();c.arc(0,-20.6,8.4,3.55,5.87);c.stroke();c.fillStyle=S.robe;c.beginPath();c.arc(0,-21,8.8,3.3,6.1);c.arc(0,-21,6.6,6.1,3.3,true);c.closePath();c.fill()}
}
function look2Face(c,S,dir){
  const d=dir||1;
  if(dir)cDot(c,d*2.5,-20,1.1,'#2a1d14');else{cDot(c,-2.6,-20,1.1,'#2a1d14');cDot(c,2.6,-20,1.1,'#2a1d14')}
  if(S.ge){if(dir){cLine(c,d*2.5,-21.4,d*4.3,-22.6,.8,'#2a1d14');cLine(c,d*3.1,-18,d*3.9,-18,1.2,'#c8566a')}else{cLine(c,-2.6,-21.4,-4.4,-22.6,.8,'#2a1d14');cLine(c,2.6,-21.4,4.4,-22.6,.8,'#2a1d14');cLine(c,-1.2,-16.6,1.2,-16.6,1.2,'#c8566a')}}
}
function look2Wear(c,S,dir){
  const d=dir||1,hw=S.hw;
  /* headwear */
  const gem=mixc(S.robe,'#ffffff',.55);
  switch(hw){
    case 1:c.fillStyle=S.trim;c.fillRect(-7.2,-25.6,14.4,1.8);cDot(c,0,-24.6,1.7,gem);break;
    case 2:cTri(c,-15,-24.5,0,-37,15,-24.5,'#caa45c');c.strokeStyle='#8a6a30';c.lineWidth=1;c.beginPath();c.moveTo(-15,-24.5);c.lineTo(15,-24.5);c.stroke();break;
    case 3:c.fillStyle=S.trim;c.beginPath();c.moveTo(-7,-25);c.lineTo(-7,-33);c.lineTo(-3.5,-28);c.lineTo(0,-34);c.lineTo(3.5,-28);c.lineTo(7,-33);c.lineTo(7,-25);c.closePath();c.fill();cDot(c,0,-26.6,1.3,gem);break;
    case 4:cTri(c,-4,-26,-10,-36,-1.5,-27,'#e8dfc6');cTri(c,4,-26,10,-36,1.5,-27,'#e8dfc6');break;
    case 5:cTri(c,-7,-25,-5,-36,-.5,-26.5,S.hair);cTri(c,7,-25,5,-36,.5,-26.5,S.hair);cTri(c,-5.6,-26,-5,-32.5,-2.4,-26.8,'#f2eee2');cTri(c,5.6,-26,5,-32.5,2.4,-26.8,'#f2eee2');break;
    case 6:c.fillStyle='#f2eee2';c.beginPath();c.ellipse(-3.6,-34,2.2,7.6,-.12,0,6.2832);c.fill();c.beginPath();c.ellipse(3.6,-34,2.2,7.6,.12,0,6.2832);c.fill();c.fillStyle='#f2a5b8';c.beginPath();c.ellipse(-3.6,-33.6,1,5.4,-.12,0,6.2832);c.fill();c.beginPath();c.ellipse(3.6,-33.6,1,5.4,.12,0,6.2832);c.fill();break;
    case 7:c.fillStyle='#23232d';c.fillRect(-6.4,-30,12.8,5.4);c.fillRect(-d*1-3,-36,6,7);c.fillStyle=S.trim;c.fillRect(-6.4,-26,12.8,1);break;
    case 8:for(let i=-2;i<=2;i++)cTri(c,i*3-2,-26,i*3.8,-34-(2-Math.abs(i))*.9,i*3+2,-26,S.sash);cDot(c,0,-27.5,1.5,gem);break;
    case 9:c.fillStyle='#1d1d27';c.beginPath();c.arc(0,-20,7.05,.18,Math.PI-.18);c.closePath();c.fill();c.fillStyle=S.trim;c.fillRect(-6.6,-19.2,13.2,.8);break;
    case 10:c.fillStyle='#59606e';c.beginPath();c.arc(0,-21.5,8,3.14,6.28);c.closePath();c.fill();c.fillStyle=S.trim;c.fillRect(-1,-31,2,9);cTri(c,-7,-26,-12,-34,-5,-28,S.trim);cTri(c,7,-26,12,-34,5,-28,S.trim);break;
    case 11:for(const sx of [-1,1]){cLine(c,sx*3.6,-25.6,sx*7.4,-35,1.6,'#e8dfc6');cLine(c,sx*5.6,-30,sx*9.4,-30.6,1.3,'#e8dfc6');cLine(c,sx*6.6,-33,sx*5,-37.6,1.3,'#e8dfc6');cLine(c,sx*7.4,-35,sx*9.6,-37.4,1.3,'#e8dfc6')}break;
    case 12:for(let i=0;i<6;i++){const a=i*1.0472;cDot(c,6.4+Math.cos(a)*2.1,-25.4+Math.sin(a)*2.1,1.5,'#f2a5b8')}cDot(c,6.4,-25.4,1.4,S.trim);break;
    case 13:cTri(c,0,-26,-1.4,-23.8,0,-21.6,gem);cTri(c,0,-26,1.4,-23.8,0,-21.6,gem);break;
  }
}
function look2Outfit(c,S,dir,sway,top){
  const ot=S.ot;if(!ot||ot===2||ot===4)return;
  const plate=mixc(S.trim,'#8d96a4',.6);
  if(!top){
    if(ot===1){c.fillStyle=plate;c.fillRect(-6.4,-13,12.8,9);c.fillStyle=S.trim;c.fillRect(-6.4,-13,12.8,1.4);c.fillRect(-2.6+sway*.3,2,5.2,7);cDot(c,-9,-13,4.2,plate);cDot(c,9,-13,4.2,plate)}
    else if(ot===3){c.fillStyle=mixc(S.robe,'#ffffff',.08);c.beginPath();c.moveTo(-12,-12);c.quadraticCurveTo(-13,-17,-5,-16);c.lineTo(5,-16);c.quadraticCurveTo(13,-17,12,-12);c.quadraticCurveTo(0,-7,-12,-12);c.closePath();c.fill();c.strokeStyle=S.trim;c.lineWidth=1.3;c.beginPath();c.moveTo(-12,-12);c.quadraticCurveTo(0,-7,12,-12);c.stroke()}
    else if(ot===5){c.strokeStyle='rgba(0,0,0,.28)';c.lineWidth=.9;for(let r=0;r<5;r++)for(let k=-2;k<=2;k++){const px=k*4+(r&1)*2+sway*.3*r/5,py=-9+r*3.6;c.beginPath();c.arc(px,py,2.2,0,Math.PI);c.stroke()}cTri(c,-10,-13,-13,-22,-5,-15,S.trim);cTri(c,10,-13,13,-22,5,-15,S.trim)}
    else if(ot===6){c.fillStyle=S.sash;c.fillRect(-3.6+sway*.2,-12,7.2,20);c.fillStyle=S.trim;c.fillRect(-3.6+sway*.2,7,7.2,1.4);c.fillRect(-.5+sway*.2,-12,1,19);c.fillRect(-10,-6,20,1.2);c.fillStyle=S.sash;c.fillRect(-6,-18,12,4);c.fillStyle=S.trim;c.fillRect(-6,-18.6,12,1.1)}
  }
}
function look2Aura(c,S,x,y,time){
  const A=window.AL3D&&AL3D.AURA_CFG[S.au];if(!A||!A.g)return;
  const N=7;c.save();c.globalCompositeOperation='lighter';
  for(let i=0;i<N;i++){
    const ang=time*A.sp+i*6.2832/N,f=((time*.35*A.sp+i/N)%1),fade=A.rise?Math.sin(f*3.1416):1;
    const px=x+Math.cos(ang)*(20+Math.sin(time*1.3+i)*2.5),py=y+(A.rise>0?10-f*52:A.rise<0?-40+f*50:-14+Math.sin(time*1.5+i*1.1)*14)+Math.sin(ang)*5;
    const r=(1.6+A.sc[1]*.28)*(.4+.6*fade);c.fillStyle=hexA(A.col,(A.op||.85)*(.4+.6*fade));
    c.beginPath();
    if(A.g==='oct'){c.moveTo(px,py-r*1.5);c.lineTo(px+r,py);c.lineTo(px,py+r*1.5);c.lineTo(px-r,py)}
    else if(A.g==='cone4'){c.moveTo(px+Math.sin(time*7+i)*r,py-r*2.4);c.lineTo(px+r*.5,py);c.lineTo(px-r*.5,py)}
    else if(A.g==='plane')c.ellipse(px,py,r*1.2,r*.7,ang,0,6.2832);
    else c.arc(px,py,r,0,6.2832);
    c.closePath();c.fill();
  }
  c.restore();
}
/* ---------- 2D CLASS LOOKS: same palettes and silhouettes as the 3D class models (models3d.js, cls 1-4) ---------- */
const CLPAL=[null,{r:'#1a1824',t:'#9a6cff',s:'#4a0f66',b:'#0c0b12'},{r:'#3b4350',t:'#e0b852',s:'#8f1d2c',b:'#2a2f38'},{r:'#2a5a6c',t:'#7fe8ff',s:'#1c3a52',b:'#2a2418'},{r:'#2c3466',t:'#7ff5d0',s:'#e8e4d0',b:'#1a1c34'}],_cpm=new WeakMap();
function clsPal(S,cl){let m=_cpm.get(S);if(!m){m=[];_cpm.set(S,m)}
  if(!m[cl]){const c=CLPAL[cl]||null,A=window.AL3D,
      sc=(S.ar>0&&A)?A.ARMOR_POOL[(S.ar-1)%A.ARMOR_POOL.length]:(c?(A?A.CLS_SCHEMES[cl][0]:{r:c.r,s:c.s,b:c.b}):null),
      ac=(S.ax>0&&A)?A.ACCENTS[S.ax%A.ACCENTS.length].c:(c?c.t:null);
    m[cl]=(sc||ac)?Object.assign({},S,{robe:sc?mixc(sc.r,S.robe,cl?.13:.12):S.robe,trim:ac||S.trim,sash:sc?sc.s:S.sash,boot:sc?sc.b:S.boot}):S}return m[cl]}
let CS={robe:'#2a5a6c',trim:'#7fe8ff',sash:'#1c3a52'}; /* colours of the class being drawn (set by drawPlayerE / the avatar painter) */
/* behind the body: cloaks, scarves, quiver, shield, spirit wolf */
function clsBack(cl,dir,mv){const d=dir||1,w=Math.sin(time*9),fl=-d*(8+mv*9);ctx.lineCap='round';
  if(cl===1){ctx.strokeStyle=CS.sash;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-d*2,-13);ctx.quadraticCurveTo(fl*.6,-9+w*2,fl*1.2,-4+Math.sin(time*9+1)*3);ctx.stroke();
    ctx.fillStyle='#14111c';ctx.beginPath();ctx.moveTo(-d*2,-14);ctx.lineTo(-d*(9+mv*5),8);ctx.lineTo(-d*3,5);ctx.lineTo(-d*5,10);ctx.lineTo(d*3,5);ctx.closePath();ctx.fill()}
  else if(cl===2){ctx.fillStyle=CS.sash;ctx.beginPath();ctx.moveTo(-8,-14);ctx.lineTo(8,-14);ctx.lineTo(10+fl*.3,11);ctx.lineTo(-10+fl*.3,11);ctx.closePath();ctx.fill();
    const sx=-d*11;ctx.fillStyle='#6b7684';ctx.fillRect(sx-5,-12,10,18);ctx.strokeStyle=CS.trim;ctx.lineWidth=1.6;ctx.strokeRect(sx-5,-12,10,18);ctx.fillStyle=CS.sash;ctx.fillRect(sx-1,-9,2,12)}
  else if(cl===3){ctx.save();ctx.translate(-d*7,-9);ctx.rotate(d*.5);ctx.fillStyle='#2a2418';ctx.fillRect(-3,-7,6,14);ctx.strokeStyle=CS.trim;ctx.lineWidth=1.3;
    for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(i*1.8,-7);ctx.lineTo(i*1.8-.5,-12);ctx.stroke()}ctx.restore()}
  else if(cl===4){const ga=ctx.globalAlpha;ctx.globalAlpha=ga*.6;ctx.strokeStyle=CS.trim;ctx.lineWidth=2.4;
    for(let i=0;i<2;i++){ctx.beginPath();ctx.moveTo(-d*3,-2+i*3);ctx.quadraticCurveTo(fl*.6,2+w*2+i*3,fl*1.4,6+Math.sin(time*7+i)*3);ctx.stroke()}
    const wx=-d*21,wy=6+Math.sin(time*3)*1.5;ctx.globalAlpha=ga*.5;ctx.fillStyle='#9fe0ff';ctx.beginPath();ctx.ellipse(wx,wy,8,4.5,0,0,6.2832);ctx.fill();
    circle(wx+d*8,wy-3,3.6,'#9fe0ff');ctx.beginPath();ctx.moveTo(wx+d*6.5,wy-6);ctx.lineTo(wx+d*8,wy-10.5);ctx.lineTo(wx+d*10,wy-6);ctx.fill();
    ctx.strokeStyle='#9fe0ff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(wx-d*8,wy-1);ctx.quadraticCurveTo(wx-d*13,wy-3,wx-d*14,wy-7+w);ctx.stroke();
    circle(wx+d*9,wy-3.6,1,'#1a1c34');ctx.globalAlpha=ga}}
/* over the head and chest */
function clsFront(cl,dir){const d=dir||1;ctx.lineCap='round';
  if(cl===1){circle(0,-20,8.3,'#1a1824');ctx.fillStyle='#1a1824';ctx.beginPath();ctx.moveTo(-d*3,-26);ctx.lineTo(-d*12,-33);ctx.lineTo(-d*7,-20);ctx.closePath();ctx.fill();
    circle(d*1.5,-20.4,1.3,'#d9b8ff');circle(d*5,-20.4,1.3,'#d9b8ff');
    for(let i=0;i<3;i++){const a=time*2+i*2.1;circle(Math.cos(a)*15,-4+Math.sin(a)*8,1.6,hexA(CS.trim,.7))}}
  else if(cl===2){circle(6.5*-1,-12,4.4,'#7d8896');circle(6.5,-12,4.4,'#7d8896');ctx.strokeStyle=CS.trim;ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(-6.5,-12,4.4,3.4,5.9);ctx.arc(6.5,-12,4.4,3.4,5.9);ctx.stroke();
    ctx.strokeStyle=CS.sash;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,-28);ctx.quadraticCurveTo(-d*8,-31,-d*11,-24);ctx.stroke();
    circle(0,-20,8.2,'#7d8896');ctx.strokeStyle=CS.trim;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,-20,8.2,3.5,5.9);ctx.stroke();ctx.fillStyle='#ff5a4a';ctx.fillRect(d>0?-1:-7,-21.5,8,2.2)}
  else if(cl===3){ctx.strokeStyle=CS.trim;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-6,-13);ctx.lineTo(6,-3);ctx.stroke();
    ctx.fillStyle=CS.robe;ctx.beginPath();ctx.arc(0,-21.5,8,Math.PI,6.2832);ctx.closePath();ctx.fill();ctx.fillRect(-9,-22,18,2);
    ctx.strokeStyle=CS.trim;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-d*4,-28);ctx.quadraticCurveTo(-d*8,-33,-d*10,-36);ctx.stroke();
    circle(d*3,-20.5,2.8,'#0d2a38');ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(d*3,-20.5,2.8,0,6.2832);ctx.stroke()}
  else if(cl===4){ctx.strokeStyle=CS.sash;ctx.lineWidth=1.4;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-5,-11+i*3.2);ctx.lineTo(5,-11+i*3.2);ctx.stroke()}
    circle(0,-27.5,5,CS.sash);ctx.fillStyle=CS.sash;ctx.fillRect(-3,-25,6,3);ctx.beginPath();ctx.ellipse(d*4,-25.5,3.5,2,0,0,6.2832);ctx.fill();
    circle(-1.8,-27.8,1.2,'#1a1c34');circle(1.8,-27.8,1.2,'#1a1c34');
    const oy=-31+Math.sin(time*2.5)*2,ox=-d*15,g=ctx.createRadialGradient(ox,oy,1,ox,oy,9);g.addColorStop(0,hexA(CS.trim,.8));g.addColorStop(1,hexA(CS.trim,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(ox,oy,9,0,6.2832);ctx.fill();circle(ox,oy,3,CS.trim)}}
/* the weapon in the hand (replaces the sword) */
function clsWeapon(cl,ex,ey,sa,bl){const c=Math.cos(sa),s=Math.sin(sa);ctx.lineCap='round';
  if(cl===1){for(const o of [0,.9]){const a=sa+o,ca=Math.cos(a),sn=Math.sin(a);ctx.strokeStyle='#d9d4ee';ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(ex,ey);ctx.quadraticCurveTo(ex+ca*9-sn*3,ey+sn*9+ca*3,ex+ca*17,ey+sn*17);ctx.stroke();
      ctx.strokeStyle=CS.trim;ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(ex-ca*2,ey-sn*2);ctx.lineTo(ex+ca*2,ey+sn*2);ctx.stroke()}}
  else if(cl===2){ctx.strokeStyle='#5a4630';ctx.lineWidth=3.2;ctx.beginPath();ctx.moveTo(ex-c*4,ey-s*4);ctx.lineTo(ex+c*(bl-4),ey+s*(bl-4));ctx.stroke();
    ctx.save();ctx.translate(ex+c*(bl-4),ey+s*(bl-4));ctx.rotate(sa);ctx.fillStyle='#7d8896';ctx.fillRect(-3,-7,9,14);ctx.strokeStyle=CS.trim;ctx.lineWidth=1.4;ctx.strokeRect(-3,-7,9,14);ctx.restore()}
  else if(cl===3){const cx=ex-c*10,cy=ey-s*10,a0=sa-.95,a1=sa+.95;ctx.strokeStyle=CS.trim;ctx.lineWidth=3;ctx.beginPath();ctx.arc(cx,cy,16,a0,a1);ctx.stroke();
    ctx.strokeStyle='#cfe8ff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx+Math.cos(a0)*16,cy+Math.sin(a0)*16);ctx.lineTo(ex-c*3,ey-s*3);ctx.lineTo(cx+Math.cos(a1)*16,cy+Math.sin(a1)*16);ctx.stroke();
    ctx.strokeStyle='#e8f6ff';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(ex-c*3,ey-s*3);ctx.lineTo(ex+c*20,ey+s*20);ctx.stroke();circle(ex+c*20,ey+s*20,1.8,CS.trim)}
  else if(cl===4){const tx=ex+c*(bl+4),ty=ey+s*(bl+4);ctx.strokeStyle='#5a4630';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ex-c*8,ey-s*8);ctx.lineTo(tx,ty);ctx.stroke();
    const g=ctx.createRadialGradient(tx,ty,1,tx,ty,11);g.addColorStop(0,hexA(CS.trim,.6));g.addColorStop(1,hexA(CS.trim,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(tx,ty,11,0,6.2832);ctx.fill();circle(tx,ty,3.6,CS.trim)}}
/* ---------- FORGE GLOW 2D (v5_54): weapon + outfit glow from forge level 10; colour and size step every 10 levels (colours: AL3D.FORGE_GLOW, same as 3D) ---------- */
const fgTier=l=>l>=10?Math.min(10,Math.floor(l/10)):0;
const fgCol=t=>(window.AL3D&&AL3D.FORGE_GLOW&&AL3D.FORGE_GLOW[t])||'#cfe8ff';
function fgBody(c,x,y,t){ /* soft ring of light on the ground around the character, drawn behind the body. (x,y) = feet origin */
  if(!t)return;const col=fgCol(t),pu=.8+.2*Math.sin(time*(2+t*.5)),rx=(14+t*.8)*1.35,ry=rx*.42;
  c.save();c.translate(x,y+12);c.scale(1,ry/rx);
  const g=c.createRadialGradient(0,0,rx*.3,0,0,rx);g.addColorStop(0,hexA(col,0));g.addColorStop(.45,hexA(col,0));g.addColorStop(.7,hexA(col,Math.min(.5,(.2+.02*t)*pu*1.6)));g.addColorStop(1,hexA(col,0));
  c.fillStyle=g;c.beginPath();c.arc(0,0,rx,0,6.2832);c.fill();c.restore();
}
function fgLine(c,x1,y1,x2,y2,t){ /* soft-fade halo: stacked wide-to-narrow low-alpha strokes, no bright core, so the weapon itself stays readable */
  const col=fgCol(t),pu=.75+.25*Math.sin(time*(3+t*.6)),w0=7+t*1.3;
  for(let i=0;i<4;i++){c.strokeStyle=hexA(col,(.035+.004*t)*pu);c.lineWidth=w0*(1-i*.22);c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
}
function fgOrb(c,x,y,r,t){const col=fgCol(t),pu=.8+.2*Math.sin(time*(3+t*.6)),g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,hexA(col,.3*pu));g.addColorStop(.5,hexA(col,.12*pu));g.addColorStop(1,hexA(col,0));c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,6.2832);c.fill()}
/* glow along the weapon held at (ex,ey) pointing sa; cl = class (0 = Blade) */
function fgWeapon(c,cl,ex,ey,sa,bl,t){
  if(!t)return;const cs=Math.cos(sa),sn=Math.sin(sa),k=1+(t-1)*.16;
  c.save();c.lineCap='round';
  if(cl===0){fgLine(c,ex,ey,ex+cs*bl,ey+sn*bl,t);fgOrb(c,ex+cs*bl,ey+sn*bl,5+t*1.8,t)}
  else if(cl===1){for(const o of [0,.9]){const a=sa+o,ca=Math.cos(a),sa2=Math.sin(a);fgLine(c,ex,ey,ex+ca*16,ey+sa2*16,t);fgOrb(c,ex+ca*16,ey+sa2*16,4+t*1.4,t)}}
  else if(cl===2){const hx=ex+cs*(bl-4),hy=ey+sn*(bl-4);fgLine(c,ex-cs*4,ey-sn*4,hx,hy,t);fgOrb(c,hx+cs*3,hy+sn*3,9+t*1.6,t)}
  else if(cl===3){const bx=ex-cs*10,by=ey-sn*10,a0=sa-.95,a1=sa+.95,col=fgCol(t),pu=.75+.25*Math.sin(time*(3+t*.6));
    for(let i=0;i<4;i++){c.strokeStyle=hexA(col,(.035+.004*t)*pu);c.lineWidth=(7+t*1.3)*(1-i*.22);c.beginPath();c.arc(bx,by,16,a0,a1);c.stroke()}fgOrb(c,ex+cs*20,ey+sn*20,4+t*1.4,t)}
  else if(cl===4){const tx=ex+cs*(bl+4),ty=ey+sn*(bl+4);fgLine(c,ex-cs*8,ey-sn*8,tx,ty,t);fgOrb(c,tx,ty,10+t*1.8,t)}
  c.restore();
}
function drawPlayerE(Q,S){
  const cl=Q===P?P.cls:(((Q.sk|0)>>21)&7);if(cl>0&&cl<CLPAL.length){S=clsPal(S,cl);CS=S}else S=clsPal(S,0);
  const x=Q.x-cam.x,y=Q.y-cam.y,mv=Q.mvAmt,t=Q.anim,dir=Q.dir;
  const ri=Math.floor((Q.lvl-1)/10),rl=mixc(S.robe,'#ffffff',.14);
  if(Q.bfT>0){ctx.strokeStyle='rgba(255,180,80,'+(.5+.3*Math.sin(time*8))+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,26,0,6.2832);ctx.stroke()}
  if(Q.sh>0){ctx.strokeStyle='rgba(169,184,255,.75)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,32,0,6.2832);ctx.stroke()}
  const AC=(window.AL3D&&AL3D.AURA_CFG[S.au])||{ring:'#5fd3a5'};
  if((ri>0||S.au>0)&&!(Q.jz>2)){ /* v5_170 the ground ring is hidden while jumping */
    const g=ctx.createRadialGradient(x,y,6,x,y,30+Math.min(ri,12)*4);
    g.addColorStop(0,hexA(AC.ring,0));g.addColorStop(.4,hexA(AC.ring,0));g.addColorStop(.72,hexA(AC.ring,.34));g.addColorStop(1,hexA(AC.ring,0));
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,30+Math.min(ri,12)*4,0,6.2832);ctx.fill();
  }
  ctx.fillStyle='rgba(0,0,0,.32)';ctx.beginPath();ctx.ellipse(x,y+13,15,6,0,0,6.2832);ctx.fill();
  if(!(Q.jz>2))fgBody(ctx,x,y,fgTier(Q.alv|0));
  const sw=Q.swing>0?1-Q.swing/.2:0;
  const bob=Math.abs(Math.sin(t))*3*mv+Math.sin(time*2.2)*.9*(1-mv);
  const lunge=Q.swing>0?Math.sin(sw*Math.PI)*6:0;
  const sa=Q.face+(Q.swing>0?(sw-.5)*3.2:0),bl=26+Math.min(Q.wlv,15)*1.2;
  const hx=dir*7,hy=-8;
  ctx.save();
  ctx.translate(x+Math.cos(Q.face)*lunge,y-bob-(Q.jz||0)*.75+Math.sin(Q.face)*lunge*.5);
  if(Q.dead>0){ctx.globalAlpha=.55;ctx.rotate(dir*Math.min(1.4,(2.5-Q.dead)*3));ctx.translate(0,6)}
  const stride=Math.sin(t)*5*mv;
  limb(-3,6,-3+stride,13,5,S.boot);limb(3,6,3-stride,13,5,S.boot);
  circle(-3+stride,13.5,3,mixc(S.boot,'#000000',.4));circle(3-stride,13.5,3,mixc(S.boot,'#000000',.4));
  const flow=-dir*(4+mv*7);
  ctx.strokeStyle=S.sash;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-1);
  ctx.quadraticCurveTo(flow*.5,2+Math.sin(time*9)*2,flow,6+Math.sin(time*9+1)*3);ctx.stroke();
  const sway=-dir*mv*2.5+Math.sin(t*2)*mv;
  ctx.fillStyle=Q.hurt>0?'#ff9a8a':S.robe;
  ctx.beginPath();ctx.moveTo(-8,-14);ctx.quadraticCurveTo(-9,-4,-12+sway,9);ctx.lineTo(12+sway,9);ctx.quadraticCurveTo(9,-4,8,-14);ctx.closePath();ctx.fill();
  ctx.fillStyle=rl;ctx.beginPath();ctx.moveTo(-2,-14);ctx.lineTo(2,-14);ctx.lineTo(3+sway,9);ctx.lineTo(-3+sway,9);ctx.fill();
  ctx.fillStyle=S.sash;ctx.fillRect(-8,-3,16,3);
  ctx.fillStyle=S.trim;ctx.fillRect(-9,-14,18,3);
  const aw=S.ot===4?8:4;
  look2Outfit(ctx,S,dir,sway,0);
  limb(-dir*7,-12,-dir*10,-4+Math.sin(t+3)*3*mv,aw,S.robe);
  if(cl)clsBack(cl,dir,mv);look2Back(ctx,S,dir,t,mv);
  circle(0,-20,7,S.skin);
  if(cl){look2Hair(ctx,S,dir,t,mv);clsFront(cl,dir);look2Wear(ctx,S,dir)}else look2Front(ctx,S,dir,t,mv);
  const ex=hx+Math.cos(sa)*7,ey=hy+Math.sin(sa)*5;
  limb(dir*5,-12,ex,ey,aw,S.robe);
  if(cl)clsWeapon(cl,ex,ey,sa,bl);else{
  ctx.strokeStyle='#cfe3f0';ctx.lineWidth=3;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex+Math.cos(sa)*bl,ey+Math.sin(sa)*bl);ctx.stroke();
  ctx.strokeStyle=S.trim;ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(ex-Math.cos(sa)*2,ey-Math.sin(sa)*2);ctx.lineTo(ex+Math.cos(sa)*3,ey+Math.sin(sa)*3);ctx.stroke()}
  circle(ex,ey,2.6,S.skin);
  fgWeapon(ctx,cl,ex,ey,sa,bl,fgTier(Q.wlv|0));
  look2Outfit(ctx,S,dir,sway,1);
  ctx.restore();
  ctx.globalAlpha=1;
  if(S.au>0)look2Aura(ctx,S,x,y,time);
  if(Q.swing>0&&cl!==3){
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
    for(let i=0;i<3;i++){
      ctx.strokeStyle='rgba(190,225,255,'+((.5-i*.15)*(Q.swing/.2))+')';ctx.lineWidth=7-i*2;
      ctx.beginPath();ctx.arc(x+hx,y+hy,bl-2,sa-.9+i*.15,sa-.05);ctx.stroke();
    }
    ctx.restore();
  }
  if(Q.mine>0){
    ctx.strokeStyle='#7fe0ee';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y-42,10,-1.57,-1.57+6.2832*(Q.mine/1.6));ctx.stroke();
  }
}
/* ---------- speech bubbles above heads: public chat shows over the sender, a whisper only over the sender for the receiver (and over you for the sender) ---------- */
function setBubble(Q,txt,col,wh){const n=performance.now();Q.bub={t:txt,col:col,wh:!!wh,until:n+Math.min(9000,4000+txt.length*60),lines:null}}
function drawBubble(x,y,Q){
  const b=Q.bub;if(!b)return;const now=performance.now();if(now>=b.until){Q.bub=null;return}
  ctx.save();ctx.font='600 12px Figtree,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  if(!b.lines){const MW=150,L=[];let cur='';
    for(let w of b.t.split(/\s+/)){
      while(ctx.measureText(w).width>MW){let k=w.length;while(k>1&&ctx.measureText(w.slice(0,k)).width>MW)k--;if(cur){L.push(cur);cur=''}L.push(w.slice(0,k));w=w.slice(k)}
      const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>MW&&cur){L.push(cur);cur=w}else cur=t}
    if(cur)L.push(cur);if(L.length>4){L.length=4;L[3]=L[3].replace(/.{0,2}$/,'')+'\u2026'}b.lines=L}
  const lh=15,pw=9,ph=6,tw=Math.max(...b.lines.map(l=>ctx.measureText(l).width)),w=tw+pw*2,h=b.lines.length*lh+ph*2;
  const bx=clamp(x-w/2,4,VW-w-4),by=y-h-7,r=7;
  ctx.globalAlpha=Math.min(1,(b.until-now)/500);
  ctx.beginPath();ctx.moveTo(bx+r,by);ctx.arcTo(bx+w,by,bx+w,by+h,r);ctx.arcTo(bx+w,by+h,bx,by+h,r);ctx.arcTo(bx,by+h,bx,by,r);ctx.arcTo(bx,by,bx+w,by,r);ctx.closePath();
  ctx.fillStyle='rgba(10,14,18,.84)';ctx.fill();
  ctx.lineWidth=1.5;ctx.strokeStyle=b.col;if(b.wh)ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.moveTo(x-5,by+h);ctx.lineTo(x,by+h+7);ctx.lineTo(x+5,by+h);ctx.closePath();ctx.fillStyle='rgba(10,14,18,.84)';ctx.fill();
  ctx.fillStyle=b.wh?b.col:'#f3ecd8';
  b.lines.forEach((l,i)=>ctx.fillText(l,bx+w/2,by+ph+12+i*lh));
  ctx.restore();
}
function drawPlayer(){const pb=P.pet&&P.pf&&P.pf.y<=P.y;if(pb)petDraw2D();drawPlayerE(P,SK());if(!pb)petDraw2D();if(P.bub)drawBubble(P.x-cam.x,P.y-cam.y-56,P)}
function drawRemote(q){
  const x=q.x-cam.x,y=q.y-cam.y;
  if(x<-90||y<-130||x>VW+90||y>VH+90)return;
  const pb=q.pet&&q.pf&&q.pf.y<=q.y;if(pb)peerPetDraw2D(q);
  drawPlayerE(q,skinOf(q.sk));if(q.pet&&!pb)peerPetDraw2D(q); /* v5_201 other players' pets */
  const ty=y-54;
  if(q.dead<=0)bar(x,ty,34,q.hp/q.mh,q.pvp?'#ff6a5a':'#5fd3a5');
  ctx.fillStyle=q.pvp?'#ff8a7a':PARTY.ids.has(q.id)?'#8ff0b0':'#bfe3ff';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText((q.pvp?'\u2694 ':'')+'Lv'+q.lvl+' '+q.name,x,ty-4);
  if(q.bub)drawBubble(x,ty-18,q);
  if(P.target===q){ctx.strokeStyle='#ff6a5a';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.ellipse(x,y+8,q.r+10,(q.r+10)*.45,0,0,6.2832);ctx.stroke();ctx.setLineDash([])}
  else if(P.sel===q){ctx.strokeStyle='#ffc2b8';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+8,q.r+10,(q.r+10)*.45,0,0,6.2832);ctx.stroke()}
}
function drawFx(){
  const ox=-cam.x,oy=-cam.y;
  for(const p of projs){
    const x=p.x+ox,y=p.y+oy;
    ctx.save();ctx.translate(x,y);ctx.rotate(p.ang);if(p.sc)ctx.scale(p.sc,p.sc);
    ctx.globalAlpha=.88;ctx.fillStyle=p.col||'#cfe3f0';
    ctx.beginPath();ctx.moveTo(18,0);ctx.quadraticCurveTo(0,-16,-10,0);ctx.quadraticCurveTo(0,-6,-10,0);ctx.quadraticCurveTo(0,16,18,0);ctx.fill();
    ctx.restore();
  }
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const b of beams){
    const k=b.t/b.max,w=34*(1-k)+6,hg=320,g=ctx.createLinearGradient(0,b.y+oy-hg,0,b.y+oy);
    g.addColorStop(0,'rgba(255,215,120,0)');g.addColorStop(1,'rgba(255,225,150,'+(.7*(1-k))+')');
    ctx.fillStyle=g;ctx.fillRect(b.x+ox-w/2,b.y+oy-hg,w,hg);
  }
  for(const e of tele){   /* v5_345 telegraph: flashing area of the skill being cast */
    const k=e.t/e.max,env=Math.min(1,(1-k)*5),fl=.5+.5*Math.sin(e.t*22);
    ctx.save();ctx.translate(e.x+ox,e.y+oy);ctx.fillStyle='#ff2a1a';ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();
    if(e.k==='c')ctx.arc(0,0,e.r,0,6.2832);
    else if(e.k==='l'){ctx.rotate(e.ang);ctx.rect(0,-e.w,e.L,e.w*2)}
    else{ctx.rotate(e.ang);ctx.moveTo(0,0);ctx.arc(0,0,e.r,-e.h,e.h);ctx.closePath()}
    ctx.globalAlpha=env*(.15+.2*fl);ctx.fill();ctx.globalAlpha=env*(.35+.25*fl);ctx.stroke();ctx.restore(); /* v5_346 solid */
  }
  ctx.globalAlpha=1;
  for(const f of fx){
    const k=f.t/f.max;ctx.globalAlpha=1-k;
    if(f.kind==='whirl'){
      ctx.save();ctx.translate(f.x+ox,f.y+oy);ctx.rotate(k*9);
      for(let i=0;i<3;i++){
        ctx.rotate(2.0944);const rr=f.r*(.55+.4*k);
        ctx.strokeStyle='rgba(255,140,110,.9)';ctx.lineWidth=7;ctx.beginPath();ctx.arc(0,0,rr,0,1.5);ctx.stroke();
        ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,rr,.2,1.3);ctx.stroke();
      }
      ctx.restore();continue;
    }
    ctx.strokeStyle=f.col;ctx.lineWidth=4;ctx.beginPath();ctx.arc(f.x+ox,f.y+oy,f.r*(.35+.65*k),0,6.2832);ctx.stroke();
  }
  drawBlink(ox,oy); /* v5_363 */
  for(const q of parts){
    const k=q.life/q.max;ctx.globalAlpha=Math.min(1,k*1.2);ctx.fillStyle=q.col;
    ctx.beginPath();ctx.arc(q.x+ox,q.y+oy,q.size*(.4+k*.8),0,6.2832);ctx.fill();
  }
  ctx.restore();
  ctx.textAlign='center';
  for(const t of texts){
    ctx.globalAlpha=1-t.t;ctx.font='700 '+t.size+'px Figtree,system-ui,sans-serif';
    ctx.fillStyle='#000';ctx.fillText(t.txt,t.x+ox+1,t.y+oy+1);
    ctx.fillStyle=t.col;ctx.fillText(t.txt,t.x+ox,t.y+oy);
  }
  ctx.globalAlpha=1;
  if(P.dead>0){
    ctx.fillStyle='rgba(120,20,15,.35)';ctx.fillRect(0,0,VW,VH);
    ctx.fillStyle='#e8e0ca';ctx.font='400 34px "Marcellus SC",Georgia,serif';ctx.fillText('YOU HAVE FALLEN',VW/2,VH/2);
  }
}
/* minimap: centred on you, shows a 2000-unit radius. Light blue = monsters, light red = bosses (same size as players), red = other players, gold = ore, white = you */
let MINI_R=2000,MINI_MAX=false; /* MINI_MAX: radar radius follows the current map radius (RIM) */
function drawMini(){
  const S=mm.width;mctx.clearRect(0,0,S,S);
  const MR=MINI_MAX?RIM:MINI_R,k=(S/2)/MR,cx=S/2,cy=S/2,ox=cx-P.x*k,oy=cy-P.y*k,wx=x=>ox+x*k,wy=y=>oy+y*k,R2=MR*MR;
  mctx.save();mctx.beginPath();mctx.arc(cx,cy,S/2-2,0,6.2832);mctx.clip();
  mctx.fillStyle='#12161b';mctx.fillRect(0,0,S,S);
  mctx.fillStyle='#1b1f26';mctx.beginPath();mctx.arc(wx(C),wy(C),(RIM+30)*k,0,6.2832);mctx.fill();
  ZONES.map(z=>[Math.min(RIM,z.d),z.fill]).reverse().concat([[TOWN,'#6b6a58']]).forEach(([r,c])=>{mctx.fillStyle=c;mctx.beginPath();mctx.arc(wx(C),wy(C),r*k,0,6.2832);mctx.fill()});
  const near=(x,y)=>{const dx=x-P.x,dy=y-P.y;return dx*dx+dy*dy<=R2};
  for(const o of ores)if(o.cd<=0&&near(o.x,o.y)){mctx.fillStyle='#e3b559';mctx.fillRect(wx(o.x)-2,wy(o.y)-2,4,4)}
  for(const m of mons){if(m.dead||!near(m.x,m.y))continue;if(m.boss){mctx.fillStyle='#ff9a9a';mctx.beginPath();mctx.arc(wx(m.x),wy(m.y),4.5,0,6.2832);mctx.fill()}else{mctx.fillStyle='#8fd8ff';mctx.fillRect(wx(m.x)-1.5,wy(m.y)-1.5,3,3)}}
  if(MP)for(const q of NET.peers.values()){if(!near(q.x,q.y))continue;mctx.fillStyle=PARTY.ids.has(q.id)?'#5fa8ff':'#ff3b3b';mctx.beginPath();mctx.arc(wx(q.x),wy(q.y),4.5,0,6.2832);mctx.fill()}
  mctx.save();mctx.translate(cx,cy);mctx.rotate(MODE3D&&window.THREE?Math.atan2(-Math.cos(camView.yaw),-Math.sin(camView.yaw)):P.face); /* v5_182 arrow = where the 3D camera looks (the camera orbits at (sin yaw, cos yaw) from you, so it looks along (-sin yaw, -cos yaw)); 2D mode keeps your facing */
  mctx.beginPath();mctx.moveTo(11,0);mctx.lineTo(-7,-7);mctx.lineTo(-3,0);mctx.lineTo(-7,7);mctx.closePath();
  mctx.fillStyle='#ffe9a8';mctx.fill();mctx.lineWidth=2;mctx.strokeStyle='#1a1408';mctx.stroke();mctx.restore();
  mctx.restore();
}
function drawFrame(){
  if(SV.on)return; /* v5_109 screen saver: the world is not drawn while it covers the screen (saves battery and lag); the game keeps running */
  if(MODE3D&&window.THREE&&render3D())return;
  cam.x=clamp(P.x-VW/2,C-RIM-80,C+RIM+80-VW);cam.y=clamp(P.y-VH/2,C-RIM-80,C+RIM+80-VH);
  if(VW>RIM*2+160)cam.x=C-VW/2;if(VH>RIM*2+160)cam.y=C-VH/2;
  cam.x+=(Math.random()-.5)*shake*14;cam.y+=(Math.random()-.5)*shake*14;
  drawWorld();drawItems();
  const list=mons.filter(m=>!m.dead||m.dieT>0);
  if(MP)for(const q of NET.peers.values())if(q.x>cam.x-120&&q.x<cam.x+VW+120&&q.y>cam.y-160&&q.y<cam.y+VH+120)list.push(q);
  list.sort((a,b)=>a.y-b.y);
  let drewP=false;
  for(const m of list){if(!drewP&&m.y>P.y){drawPlayer();drewP=true}if(m.isPl)drawRemote(m);else drawMonster(m)}
  if(!drewP)drawPlayer();
  if(P.mv){const x=P.mv.x-cam.x,y=P.mv.y-cam.y;ctx.strokeStyle='rgba(232,224,202,.6)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,8,0,6.2832);ctx.stroke()}
  drawMist();drawLighting();drawFx();drawMotes();drawVitals();drawMini();
}


/* ---------- v5_261 REALISTIC 3D GROUND: several real surfaces blended over the whole map (no single repeating tile) ----------
   gtTex(name): tileable procedural textures drawn once on a canvas: grass, soil, rock, sand, snow, gravel, cracked (dried earth), water, lava, void.
   GKIT[world]: which surface goes where in that world: [flat lowland, soil patches, steep rock, high ground, shore/beach] + its liquid (water / lava / void).
   groundMat(): one MeshLambertMaterial whose fragment shader blends the 5 surfaces by SLOPE (cliffs = rock), HEIGHT (peaks = snow / pale stone), NOISE (soil patches),
   WATERLINE (wet beach, lake bed) and distance from the town (packed gravel). Every texture is sampled twice at different scale + rotation and faded by world-space noise, and the
   result is multiplied by a slow large-scale colour variation, so no tile repetition can be seen. */
const GTCV={},GTTX={};
function gtNoise(seed){
  const h=(ix,iy)=>{let n=Math.imul(ix,374761393)+Math.imul(iy,668265263)+Math.imul(seed|0,1274126177);n=Math.imul(n^(n>>>13),1274126177);return((n^(n>>>16))>>>0)/4294967296};
  return(x,y,per)=>{const x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0,sx=fx*fx*(3-2*fx),sy=fy*fy*(3-2*fy),m=v=>((v%per)+per)%per,
    a=h(m(x0),m(y0)),b=h(m(x0+1),m(y0)),c=h(m(x0),m(y0+1)),d=h(m(x0+1),m(y0+1));return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy}}
function gtFbm(nz,u,v,p,oct){let s=0,a=.5,t=0;for(let o=0;o<oct;o++){s+=a*nz(u*p,v*p,p);t+=a;a*=.5;p*=2}return s/t}
const gtSm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)},gtMx=(a,b,t)=>a+(b-a)*t;
const GVR=[0,0,0];
function gtVor(n,seed){ /* tileable cellular noise -> GVR = [distance to nearest point, to second nearest, cell id] */
  let sd=seed|0;const R=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296,pts=new Float32Array(n*n*2);for(let k=0;k<pts.length;k++)pts[k]=.12+R()*.76;
  return(u,v)=>{const x=u*n,y=v*n,cx=Math.floor(x),cy=Math.floor(y);let f1=9,f2=9,id=0;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const gx=cx+dx,gy=cy+dy,wx=((gx%n)+n)%n,wy=((gy%n)+n)%n,k=(wy*n+wx)*2,d=Math.hypot(gx+pts[k]-x,gy+pts[k+1]-y);if(d<f1){f2=f1;f1=d;id=wy*n+wx}else if(d<f2)f2=d}
    GVR[0]=f1;GVR[1]=f2;GVR[2]=id;return GVR}}
const gtHash=n=>{n=Math.imul(n^(n>>>15),2246822519);n=Math.imul(n^(n>>>13),3266489917);return((n^(n>>>16))>>>0)/4294967296};
function gtCanvas(name){
  if(GTCV[name])return GTCV[name];
  const S=LOW?256:512,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d'),im=g.createImageData(S,S),D=im.data;
  let seed=0;for(let k=0;k<name.length;k++)seed=(seed*31+name.charCodeAt(k))|0;
  const nz=gtNoise(seed),vor=name==='rock'?gtVor(5,seed):name==='gravel'?gtVor(S>256?26:18,seed):name==='cracked'?gtVor(7,seed):name==='lava'||name==='void'?gtVor(7,seed):null,k2=S/512;
  let sd=seed*7+1;const R=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  const palettes={lava:[[28,16,14],[255,120,26],[255,225,110]],void:[[14,8,26],[140,64,250],[235,200,255]]};
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){
    const u=x/S,v=y/S;let r,gg,b;
    if(name==='grass'){const t=gtFbm(nz,u,v,5,4)*.7+gtFbm(nz,u+.31,v+.17,12,3)*.3,dry=gtSm(.62,.8,gtFbm(nz,u+.5,v+.5,3,3)),n=(nz(u*128,v*128,128)-.5)*22;
      r=gtMx(44,92,t);gg=gtMx(72,130,t);b=gtMx(26,52,t);r=gtMx(r,128,dry*.5)+n*.8;gg=gtMx(gg,120,dry*.4)+n;b=gtMx(b,58,dry*.3)+n*.5}
    else if(name==='soil'){const t=gtFbm(nz,u,v,4,4),moist=gtSm(.5,.75,gtFbm(nz,u+.2,v+.6,3,3)),n=(nz(u*160,v*160,160)-.5)*30,m=1-.3*moist;
      r=gtMx(84,138,t)*m+n;gg=gtMx(58,100,t)*m+n*.8;b=gtMx(38,70,t)*m+n*.6}
    else if(name==='rock'){const wu=u+(gtFbm(nz,u,v,4,3)-.5)*.1,wv=v+(gtFbm(nz,u+.5,v+.3,4,3)-.5)*.1,q=vor(wu,wv),edge=q[1]-q[0],cr=1-gtSm(0,.06,edge),pl=(gtHash(q[2]+seed)-.5)*44,mot=(gtFbm(nz,u,v,10,4)-.5)*46,str=Math.sin((v*14+gtFbm(nz,u,v,3,3)*2.2)*6.2832)*5,n=(nz(u*128,v*128,128)-.5)*20;
      let c=128+pl+mot+str+n;c*=(1-.12*q[0])*(1-.5*cr);r=c;gg=c-3;b=c-9}
    else if(name==='sand'){const t=gtFbm(nz,u,v,4,4),w=gtFbm(nz,u+.3,v+.7,3,3),rp=Math.sin((v+w*.14)*6.2832*16)*.5+.5,n=(nz(u*192,v*192,192)-.5)*20,m=1-.09*rp;
      r=gtMx(194,228,t)*m+n;gg=gtMx(168,204,t)*m+n;b=gtMx(120,152,t)*m+n*.8}
    else if(name==='snow'){const t=gtFbm(nz,u,v,5,4),sp=gtHash(x*7919+y*104729+seed)>.9975?26:0;r=240-t*26+sp;gg=244-t*17+sp;b=250-t*7+sp}
    else if(name==='gravel'){const q=vor(u,v),edge=q[1]-q[0],gap=1-gtSm(0,.16,edge),c0=(gtHash(q[2]*3+seed)-.5)*70,warm=(gtHash(q[2]*5+seed)-.5)*26,mot=(gtFbm(nz,u,v,16,3)-.5)*24;
      let c=132+c0+mot;c*=(1-.5*q[0])*(1-.7*gap);r=c+warm;gg=c+warm*.3;b=c-warm*.35-2}
    else if(name==='cracked'){const wu=u+(gtFbm(nz,u,v,4,3)-.5)*.08,wv=v+(gtFbm(nz,u+.5,v+.3,4,3)-.5)*.08,q=vor(wu,wv),edge=q[1]-q[0],cr=1-gtSm(0,.05,edge),pl=(gtHash(q[2]+seed)-.5)*30,mot=(gtFbm(nz,u,v,9,4)-.5)*30,n=(nz(u*128,v*128,128)-.5)*16,sh=1.07-q[0]*.22;
      r=(172+pl+mot+n)*sh;gg=(140+pl*.9+mot*.9+n)*sh;b=(104+pl*.7+mot*.7+n)*sh;const k=1-.74*cr;r*=k;gg*=k;b*=k}
    else if(name==='water'){const a=gtFbm(nz,u,v,6,4),rr=1-Math.abs(2*a-1),w2=1-Math.abs(2*gtFbm(nz,u+.4,v+.2,11,3)-1),L=.6+.26*Math.pow(rr,3)+.14*Math.pow(w2,4);r=gg=b=Math.min(255,L*255)}
    else{const P=palettes[name],wu=u+(gtFbm(nz,u,v,4,3)-.5)*.12,wv=v+(gtFbm(nz,u+.5,v+.3,4,3)-.5)*.12,q=vor(wu,wv),edge=q[1]-q[0],glow=1-gtSm(0,.17,edge),mot=gtFbm(nz,u,v,8,4),gl=Math.pow(glow,1.6)*(.65+.5*gtFbm(nz,u+.3,v,5,3)),hot=Math.pow(glow,4);
      r=gtMx(P[0][0],P[0][0]*2.2,mot);gg=gtMx(P[0][1],P[0][1]*2.2,mot);b=gtMx(P[0][2],P[0][2]*2.2,mot);
      r=gtMx(r,P[1][0],gl)+P[2][0]*hot*.35;gg=gtMx(gg,P[1][1],gl)+P[2][1]*hot*.35;b=gtMx(b,P[1][2],gl)+P[2][2]*hot*.35}
    const o=(y*S+x)*4;D[o]=r<0?0:r>255?255:r;D[o+1]=gg<0?0:gg>255?255:gg;D[o+2]=b<0?0:b>255?255:b;D[o+3]=255}
  g.putImageData(im,0,0);
  const wrap=fn=>{for(const ox of[-S,0,S])for(const oy of[-S,0,S]){g.save();g.translate(ox,oy);fn();g.restore()}};
  if(name==='grass'){ /* individual blades, drawn with wrap-around so the edges stay seamless */
    const cols=['rgba(38,76,24,.6)','rgba(70,120,38,.6)','rgba(104,150,52,.55)','rgba(150,170,70,.45)','rgba(54,92,30,.6)'],n=Math.round(4200*k2*k2);
    g.lineCap='round';for(let i=0;i<n;i++){const x=R()*S,y=R()*S,L=(5+R()*9)*k2,a=-1.5708+(R()-.5)*1.1,c=cols[(R()*cols.length)|0];wrap(()=>{g.strokeStyle=c;g.lineWidth=Math.max(.8,1.1*k2);g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*L*.5+2*k2,y+Math.sin(a)*L*.5,x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()})}}
  else if(name==='soil'||name==='sand'){ /* small stones and shadows */
    const n=Math.round((name==='soil'?320:90)*k2*k2);for(let i=0;i<n;i++){const x=R()*S,y=R()*S,rx=(1.2+R()*3.2)*k2,ry=rx*(.6+R()*.3),a=R()*3.14,c=name==='soil'?(R()<.5?'rgba(150,132,112,.9)':'rgba(70,52,38,.9)'):'rgba(150,128,96,.8)';
      wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(30,22,16,.28)';g.beginPath();g.ellipse(.8,1.1,rx,ry,0,0,6.2832);g.fill();g.fillStyle=c;g.beginPath();g.ellipse(0,0,rx,ry,0,0,6.2832);g.fill();g.restore()})}}
  return GTCV[name]=cv}
function gtTex(name,fresh){
  if(!fresh&&GTTX[name])return GTTX[name];
  const t=new THREE.CanvasTexture(gtCanvas(name));t.wrapS=t.wrapT=THREE.RepeatWrapping;try{t.anisotropy=Math.min(LOW?2:8,T3.r.capabilities.getMaxAnisotropy())}catch(e){}
  if(!fresh)GTTX[name]=t;return t}
/* per-world surface kit. l = [flat lowland, soil patches, steep rock, high ground, shore / town margin] as [texture, tint]; liq = what fills the low basins (null = dry world); wc = liquid colour */
const GKIT=[
 {l:[['sand','#ffffff'],['soil','#d8c0a0'],['rock','#e8dcc8'],['sand','#fff0d8'],['gravel','#e0d0b8']],liq:null,wc:'#4a7a90'}, /* 0 Arena: packed sand */
 {l:[['grass','#e2e8d0'],['soil','#ffffff'],['rock','#ffffff'],['gravel','#e8e8e8'],['gravel','#ffffff']],liq:'water',wc:'#3d7a96'}, /* 1 Ashen Reach: meadows, earth, grey stone, lakes */
 {l:[['cracked','#e0a088'],['soil','#d08068'],['rock','#c89080'],['gravel','#d8a898'],['sand','#e8b090']],liq:'water',wc:'#8a4a40'}, /* 2 Crimson Dominion: red baked earth, iron-rich lakes */
 {l:[['grass','#a8c4e0'],['soil','#8a96b0'],['rock','#a8b4d0'],['snow','#e0eaff'],['gravel','#c0cce0']],liq:'water',wc:'#2e5aa8'}, /* 3 Starfall: silver-blue steppe */
 {l:[['rock','#5a5450'],['gravel','#6a605a'],['rock','#3e3a38'],['cracked','#7a6254'],['gravel','#2e2a28']],liq:'lava',wc:'#a04820'}, /* 4 Ember Throne: basalt + lava */
 {l:[['grass','#d4ecc0'],['soil','#e8d8c0'],['rock','#f0eef4'],['snow','#ffffff'],['sand','#f4ecd8']],liq:'water',wc:'#5aa8d8'}, /* 5 Heavenfall: bright highland */
 {l:[['sand','#e0ecec'],['gravel','#d0d8d4'],['rock','#c8d0d0'],['sand','#fff8e8'],['gravel','#e8e4d8']],liq:'water',wc:'#2fa0b8'}, /* 6 Tideglass: beaches + turquoise sea */
 {l:[['grass','#a8e090'],['soil','#a88868'],['rock','#b4bca0'],['grass','#c8f0a0'],['soil','#7a6048']],liq:'water',wc:'#2f7a58'}, /* 7 Verdant Eternity: lush forest floor */
 {l:[['gravel','#788090'],['soil','#6a707c'],['rock','#8a94a4'],['snow','#e4eaf2'],['gravel','#60687a']],liq:'water',wc:'#2a3a52'}, /* 8 Stormcrown: wet slate */
 {l:[['cracked','#9a5a60'],['soil','#7a3a40'],['rock','#7a5a60'],['gravel','#90606a'],['soil','#5a2a30']],liq:'water',wc:'#6a1020'}, /* 9 Bloodmoon: dark red earth, blood-red pools */
 {l:[['sand','#f4d890'],['cracked','#f0e0c0'],['rock','#d8bc90'],['sand','#fff0c8'],['gravel','#e8d8b0']],liq:'water',wc:'#38a8a0'}, /* 10 Sunforged Wastes: desert + oases */
 {l:[['snow','#e4dcf6'],['gravel','#c8bce0'],['rock','#c0b8dc'],['snow','#ffffff'],['gravel','#b8c4e8']],liq:'water',wc:'#7aa8e0'}, /* 11 Mirrorveil: pale frost + glass lakes */
 {l:[['rock','#4a3e60'],['gravel','#5a4a78'],['rock','#2e2640'],['cracked','#5c4a7a'],['gravel','#3a2e50']],liq:'void',wc:'#6a30c0'}, /* 12 Voidmaw: dark stone + void pools */
 {l:[['sand','#f0e8d0'],['cracked','#ece0c4'],['rock','#ece4cc'],['gravel','#f0e8d8'],['sand','#e8dcc0']],liq:'water',wc:'#5a8a8a'}, /* 13 Dragonbone: bleached bone-dust earth */
 {l:[['sand','#e8c878'],['soil','#c8a468'],['rock','#b8a070'],['gravel','#d8b878'],['sand','#f0d890']],liq:'water',wc:'#4a8aa0'}, /* 14 Chronos Spiral: golden dust */
 {l:[['cracked','#f0d8a0'],['sand','#f8e4a8'],['rock','#e0c888'],['snow','#fff4d8'],['sand','#f8ecc0']],liq:'water',wc:'#c8a050'}]; /* 15 Heaven-Sundering: gilded earth */
/* height statistics of the world's terrain function: the water level (lowest ~4.5 %, capped below the town's ground), where the high-ground surface starts, and the lake-bed clamp */
function gStats(i){
  const isl=WMAP[tIx(i)%12][0]==='isles',K=GKIT[i%16]||GKIT[1],hs=[],R=RIM-60,n=90;
  for(let a=0;a<n;a++)for(let b=0;b<n;b++){const x=(a/(n-1)*2-1)*R,z=(b/(n-1)*2-1)*R,d=Math.hypot(x,z);if(d>TOWN+160&&d<R)hs.push(hfn(x,z))}
  hs.sort((p,q)=>p-q);const pc=f=>hs[Math.min(hs.length-1,Math.floor(f*hs.length))]||0;
  return{wl:!K.liq?-1e5:isl?-8:Math.min(pc(.045),-4),hi0:pc(.82),hi1:Math.max(pc(.82)+30,pc(.96)),K}}
/* v5_272 water level of a world for the building placer (same formula as gStats, but from mkH(i) so it works while the world is being generated, before hfn is set; cached) */
const WLC={};
function worldWL(i){
  if(i in WLC)return WLC[i];
  const f=mkH(i),isl=WMAP[tIx(i)%12][0]==='isles',K=GKIT[i%16]||GKIT[1],hs=[],R=RIM-60,n=90;
  if(!K.liq||isl){WLC[i]=!K.liq?-1e5:-8;return WLC[i]}
  for(let a=0;a<n;a++)for(let b=0;b<n;b++){const x=(a/(n-1)*2-1)*R,z=(b/(n-1)*2-1)*R,d=Math.hypot(x,z);if(d>TOWN+160&&d<R)hs.push(f(x,z))}
  hs.sort((p,q)=>p-q);
  return WLC[i]=Math.min(hs[Math.min(hs.length-1,Math.floor(.045*hs.length))]||0,-4)}
const GLSL_HEAD=`
varying vec3 vWP;varying vec3 vWN;
uniform sampler2D uL0;uniform sampler2D uL1;uniform sampler2D uL2;uniform sampler2D uL3;uniform sampler2D uL4;
uniform vec3 uC0;uniform vec3 uC1;uniform vec3 uC2;uniform vec3 uC3;uniform vec3 uC4;uniform vec3 uWC;
uniform float uSc;uniform float uTime;uniform float uWL;uniform float uHi0;uniform float uHi1;uniform float uSeed;uniform float uGain;uniform float uFoam;uniform float uTown;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y);}
float fbm3(vec2 p){return(vn(p)*.5+vn(p*2.03+7.1)*.25+vn(p*4.01+3.7)*.125)/.875;}
vec3 lay(sampler2D t,vec2 p,float k){
  vec2 uv=p/uSc;vec3 a=texture2D(t,uv).rgb;
  #ifdef T3L_HQ
  vec2 uv2=vec2(uv.x*.34-uv.y*.19,uv.x*.19+uv.y*.34)+vec2(.37+k,.11);
  vec3 b=texture2D(t,uv2).rgb;
  a=mix(a,b,smoothstep(.25,.75,vn(p*.00055+k*5.))*.7);
  #endif
  return a;}
`;
const GLSL_BODY=`
vec2 p=vWP.xz;vec3 N=normalize(vWN);float hh=vWP.y,slope=1.-N.y;
float n1=fbm3(p*.0011+uSeed),n2=fbm3(p*.0047+9.1),n3=vn(p*.018+4.);
float wRock=smoothstep(.13,.30,slope+(n3-.5)*.09);
float wHigh=smoothstep(uHi0,uHi1,hh+(n2-.5)*26.)*(1.-wRock*.55);
float wSoil=smoothstep(.5,.66,n1+(n2-.5)*.22)*(1.-wRock);
float dT=length(p),wTown=1.-smoothstep(uTown+10.,uTown+110.,dT+(n2-.5)*60.);
float bn=abs(sin(p.x*.0021+sin(p.y*.0017+uSeed)*2.4+uSeed*1.7))+(n2-.5)*.06,wTrail=smoothstep(.17,.08,bn)*(1.-wRock),gm=smoothstep(.55,.8,vn(p*.025+8.))*.7;
float has=step(-1e4,uWL);
float beach=has*(1.-smoothstep(1.5,10.,hh-uWL+(n2-.5)*6.));
float under=has*smoothstep(0.,5.,uWL-hh);
float wet=has*(1.-smoothstep(0.,4.,hh-uWL));
vec3 col=lay(uL0,p,.0)*uC0;
vec3 s1=lay(uL1,p,1.)*uC1,s4=lay(uL4,p,4.)*uC4;
col=mix(col,s1,wSoil*.85);
col=mix(col,mix(s1,s4,smoothstep(.5,.72,vn(p*.05+3.))*.8),wTrail*(1.-gm)*.92); /* the trail: packed soil with patches of small stones, grass growing back in tufts */
col=mix(col,lay(uL3,p,3.)*uC3,wHigh);
col=mix(col,lay(uL2,p,2.)*uC2,wRock);
col=mix(col,s4,max(beach*(1.-wRock*.8),wTown*.9));
col*=vec3(1.+.07*(n1-.5),1.,1.-.07*(n1-.5))*(.82+.36*fbm3(p*.00028+uSeed*2.));
col*=1.-.38*wet*(1.-under);
col*=mix(vec3(1.),uWC*1.7,under*.7)*(1.-.45*under);
float fm=uFoam*has*(1.-smoothstep(0.,3.2,abs(hh-uWL+.8)))*(.5+.5*sin(uTime*1.7+n2*9.));
col+=vec3(.55,.6,.62)*fm*.35;
diffuseColor.rgb=col*vColor.rgb*uGain;
`;
function groundMat(i,st){
  const K=st.K,hq=!LOW,U={uSc:{value:300},uTime:{value:0},uWL:{value:st.wl},uHi0:{value:st.hi0},uHi1:{value:st.hi1},uSeed:{value:i*1.7+.3},uGain:{value:1.32},uFoam:{value:K.liq==='water'?1:0},uTown:{value:TOWN},uWC:{value:new THREE.Color(K.wc)}};
  K.l.forEach((l,k)=>{U['uL'+k]={value:gtTex(l[0])};U['uC'+k]={value:new THREE.Color(l[1])}});
  const m=new THREE.MeshLambertMaterial({vertexColors:true});
  m.onBeforeCompile=sh=>{Object.assign(sh.uniforms,U);
    sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vWP;varying vec3 vWN;').replace('#include <begin_vertex>','#include <begin_vertex>\nvWP=position;vWN=normal;');
    sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\n'+(hq?'#define T3L_HQ\n':'')+GLSL_HEAD).replace('#include <color_fragment>','').replace('#include <map_fragment>',GLSL_BODY)};
  m.customProgramCacheKey=()=>'groundsplat'+(hq?1:0);
  T3.gu=U;return m}
/* liquid in the basins: animated translucent water (two drifting ripple layers + a daylight glitter layer), or opaque lava / void with a glowing crust */
function addLiquid(wg,K,wl){
  T3.liq=null;if(!K.liq||wl<-1e4)return;
  const R=RIM+40,mkG=sc=>{const g=new THREE.CircleGeometry(R,96).rotateX(-Math.PI/2),u=g.attributes.uv,p=g.attributes.position;for(let k=0;k<u.count;k++)u.setXY(k,p.getX(k)/sc,p.getZ(k)/sc);return g};
  if(K.liq==='water'){
    const t1=gtTex('water',true),t2=gtTex('water',true);t1.repeat.set(1,1);t2.repeat.set(1,1);
    const m1=new THREE.MeshLambertMaterial({color:K.wc,map:t1,transparent:true,opacity:.8,depthWrite:false}),
      m2=new THREE.MeshBasicMaterial({color:'#dff0ff',map:t2,transparent:true,opacity:.14,depthWrite:false,blending:THREE.AdditiveBlending}),
      a=new THREE.Mesh(mkG(640),m1),b=new THREE.Mesh(mkG(310),m2);a.position.y=wl;b.position.y=wl+.35;a.renderOrder=1;b.renderOrder=2;wg.add(a,b);
    T3.liq={k:'water',m1,m2,t1,t2}}
  else{
    const t=gtTex(K.liq,true),m=new THREE.MeshBasicMaterial({map:t,color:'#ffffff'}),a=new THREE.Mesh(mkG(900),m);a.position.y=wl;wg.add(a);T3.liq={k:K.liq,m1:m,t1:t}}}
function liquidFrame(dl){
  const L=T3.liq;if(T3.gu)T3.gu.uTime.value=time;if(!L)return;
  if(L.k==='water'){L.t1.offset.set(time*.0045,time*.0021);L.t2.offset.set(-time*.0038,time*.0052);L.m2.opacity=.04+.15*dl;L.m1.opacity=.74+.08*dl}
  else L.t1.offset.set(time*.0012,-time*.0007)}

/* v5_261b the wide winding trail also gets real 3D small stones and grass tufts. Same band formula as the shader (bn), so props sit exactly on the trail. */
function addTrailProps(wg,i,wl){
  const seed=i*1.7+.3,bnf=(x,z)=>Math.abs(Math.sin(x*.0021+Math.sin(z*.0017+seed)*2.4+seed*1.7)),R=RIM-80;
  let sd=i*7919+13;const rnd=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  const NS=LOW?700:2600,NT=LOW?900:3200,st=[],tf=[];
  for(let n=0;n<400000&&(st.length<NS||tf.length<NT);n++){
    const x=(rnd()*2-1)*R,z=(rnd()*2-1)*R,d=Math.hypot(x,z);if(d<TOWN+110||d>R)continue;
    const b=bnf(x,z);if(b>.1)continue;
    const y=gh3(x+C,z+C);if(wl>-1e4&&y<wl+2)continue;
    if(Math.hypot(gh3(x+C+30,z+C)-y,gh3(x+C,z+C+30)-y)/30>.3)continue;
    if(rnd()<.5){if(st.length<NS)st.push([x,y,z,rnd()])}else if(tf.length<NT)tf.push([x,y,z,rnd()])}
  const mkI=(geo,mat,list,fn)=>{if(!list.length)return;const im=new THREE.InstancedMesh(geo,mat,list.length),du=new THREE.Object3D(),c=new THREE.Color();
    list.forEach((q,k)=>{fn(du,c,q,k);du.updateMatrix();im.setMatrixAt(k,du.matrix);im.setColorAt(k,c)});im.frustumCulled=false;wg.add(im)};
  const sm=new THREE.MeshLambertMaterial({color:'#ffffff'}),tm=windMat(new THREE.MeshLambertMaterial({color:'#ffffff'}),1,.4,LOW?0:.03); /* v5_404 the grass tufts sway in the wind */
  mkI(new THREE.DodecahedronGeometry(1,0),sm,st,(du,c,q,k)=>{const r=2.5+q[3]*q[3]*8;du.position.set(q[0],q[1]+r*.2,q[2]);du.scale.set(r,r*.6,r*(.7+((k*37)%10)/20));du.rotation.set(0,k*2.399,0);const g=.46+((k*53)%10)/30;c.setRGB(g,g*.96,g*.9)});
  mkI(new THREE.ConeGeometry(1.6,1,5).translate(0,.5,0),tm,tf,(du,c,q,k)=>{const h=9+q[3]*14;du.position.set(q[0],q[1]-.5,q[2]);du.scale.set(1+q[3]*.8,h,1+q[3]*.8);du.rotation.set((q[3]-.5)*.5,k*2.399,(((k*17)%10)/10-.5)*.5);c.setRGB(.22+((k*29)%10)/50,.42+((k*41)%10)/30,.12+((k*13)%10)/60)});
  mkI(new THREE.ConeGeometry(1.4,1,5).translate(0,.5,0),tm,tf,(du,c,q,k)=>{const h=7+q[3]*10;du.position.set(q[0]+3,q[1]-.5,q[2]+2);du.scale.set(1,h,1);du.rotation.set(.35,k*1.3,-.3);c.setRGB(.3+((k*23)%10)/50,.5+((k*31)%10)/30,.16)});
}
/* ---------- 3D renderer (Three.js): same game state, new view; every world gets its own terrain, props and sky ---------- */
let MODE3D=true;try{MODE3D=localStorage.getItem('al3d')!=='0'}catch(e){}
const PRS=[1,1.15,1.3,1.5]; /* phone render scale steps (was a fixed 0.85); auto-lowered if the phone cannot hold ~45 fps */
const prWant=()=>LOW?Math.min(PRS[T3.lv],Math.max(1,window.devicePixelRatio||1))*(PQ.lock&&PQ.rs?PQ.rs:1):T3.pr0; /* very low: render at 0.5x resolution */
const ZOOM_MIN=.22; /* v5_319 closest camera (was .55): camera distance = 497 x zoom */
const T3={r:null,fr:0,zoom:1,mp:new Map(),rp:new Map(),it:new Map(),or:new Map(),pj:new Map(),built:-1,cc:{}};let G3,hfn=()=>0;
/* v5_404 WIND: trees, bushes, grass, ferns, reeds and flowers sway. One shared clock (WIND3D.value, seconds) and one vertex-shader snippet used by the primitive plants (here), the grass tufts on the trail
   (05_terrain3d.js) and the real tree models (web/trees3d.js). The wind blows one way (WIND3D.dir) in slow gusts that travel across the land (phase from the instance's world position), so a whole
   meadow ripples instead of every plant wobbling on its own. The bend grows with the square of the height (roots stay put, tips move) and is worked out in WORLD units and turned back into the
   instance's local space (inverse of its matrix), so random rotation / scale of an instance never changes the wind direction. Leaves also flutter a little (uWF). ?wind=0 switches it off. */
const WIND3D=window.WIND3D=window.WIND3D||{value:0,off:/[?&]wind=0/.test(location.search)};
WIND3D.vs='uniform float uWT,uWH,uWA,uWF;\n';
WIND3D.body='#include <begin_vertex>\n#ifdef USE_INSTANCING\n'+
  'vec3 wA0=instanceMatrix[0].xyz,wA1=instanceMatrix[1].xyz,wA2=instanceMatrix[2].xyz;\n'+
  'float wH=clamp(position.y/uWH,0.,1.5);\n'+
  'float wP=(instanceMatrix[3].x*.8+instanceMatrix[3].z*.6)*.0021;\n'+
  'float wG=.3+.42*sin(uWT*1.15+wP)+.26*sin(uWT*2.4+wP*1.8+1.3);\n'+
  'wG*=.8+.2*sin(uWT*.29+wP*.35);\n'+
  'vec3 wD=vec3(.9,0.,.44),wS=vec3(-.44,0.,.9);\n'+
  'float wAm=wG*wH*wH*uWA*uWH*length(wA1);\n'+
  'float wSd=sin(uWT*1.7+wP*1.4)*wH*wH*uWA*.3*uWH*length(wA1);\n'+
  'vec3 wW=wD*wAm+wS*wSd;\n'+
  'transformed.x+=dot(wA0,wW)/dot(wA0,wA0);transformed.z+=dot(wA2,wW)/dot(wA2,wA2);\n'+
  'transformed.x+=sin(uWT*5.3+position.y*9.+position.z*7.+wP*2.)*uWF*wH*uWH;\n'+
  'transformed.z+=cos(uWT*4.6+position.x*8.+position.y*6.+wP*2.)*uWF*wH*uWH;\n#endif';
/* a MeshLambert material that sways: h = height of the prop's geometry in its own units, a = tip lean as a fraction of the height, f = leaf flutter (fraction of the height) */
function windMat(base,h,a,f){
  if(WIND3D.off)return base;
  const m=base.clone();
  m.onBeforeCompile=sh=>{sh.uniforms.uWT=WIND3D;sh.uniforms.uWH={value:h};sh.uniforms.uWA={value:a};sh.uniforms.uWF={value:f};
    sh.vertexShader=WIND3D.vs+sh.vertexShader.replace('#include <begin_vertex>',WIND3D.body)};
  m.customProgramCacheKey=()=>'woaWind2';
  return m}
(function tickWind(){WIND3D.value=performance.now()/1000;requestAnimationFrame(tickWind)})();
/* which scenery props are living plants: [kit][prop index]. Props 24-41 of every kit are the flora; the first 24 are mixed (see models3d.js), so the plants among them are listed here. */
const PLANT_EX=[[],[37,40],[25,26,31,38,39,40],[],[]]; /* flora that stays still: crystal limbs (kit 1); cacti, wall, pots (kit 2) */
const PLANT_LOW=[[0,2,4,6,7,9,10,12,16,17,20,23],[12,16,18],[],[9,11,15],[3,14,16,19]];
const BUSHES=[[2,12,20,34,35],[31],[41],[41],[14,25,28]]; /* the leafy bushes (models3d.js leafy()), per kit */
const isPlant=(kit,k)=>k>=24&&k<=41?!PLANT_EX[kit].includes(k+0):PLANT_LOW[kit].includes(k);
const WMAP=[['hills',40,.0017],['mesas',60,.0013],['ridged',55,.0021],['spires',90,.0011],['isles',50,.0012],['isles',60,.0019],['hills',55,.0015],['spires',100,.0013],['crater',70,.0014],['dunes',45,.0018],['mesas',70,.0017],['ridged',80,.0013]];
const KITS=[[['Cone',1,3.2,1,1.6,0],['Dodeca',1.2,.8,1.2,.4,2],['Sphere',.9,.6,.9,.3,1]],[['Octa',.8,3,.8,1.5,1],['Octa',1.2,1,1.2,.5,0],['Dodeca',.6,.5,.6,.2,3]],[['Box',.8,3.4,.8,1.7,2],['Box',1.4,.7,1.4,.35,3],['Cyl',.5,1.2,.5,.6,0]],[['Cyl',.35,1.8,.35,.9,3],['Sphere',1.4,.9,1.4,1.6,0],['Sphere',.7,.5,.7,.25,1]],[['Cone',.5,3.8,.5,1.9,0],['Cyl',.45,2.2,.45,1.1,1],['Dodeca',1,.6,1,.3,2]]];
const KOF=[0,2,4,1,3,3,0,1,4,2,3,1];
const kitOf=i=>i===ARENA?1:KOF[tIx(i)%12]%5; /* scenery kit of a world; v5_260 the PvP Arena uses the CRYSTAL kit (1) again (v5_259 had the forest kit) */
/* v5_107 gh3 = the height of the DRAWN terrain mesh (triangle interpolation of its vertex grid), not the smooth height function. The mesh cells are 90-200 units wide, so on
   narrow hills the true function and the mesh disagreed and a character / monster could sink into the hill (and be hidden). Same triangles as THREE.PlaneGeometry. */
/* v5_348 telegraph mesh DRAPED on the terrain: a grid (about 30 units) whose every vertex takes the ground height under it (+6), so no part of a lane / circle / fan sinks into a hill.
   Built once per cast (the area never moves). edge=1: thin band along the rim of a circle. */
function teleGeom(e,edge){
  const LIFT=6,pos=[],idx=[];let rows,cols,fn;
  if(e.k==='c'){cols=48;rows=edge?1:Math.max(3,Math.ceil(e.r/32));fn=(i,j)=>{const a=j/cols*6.2832,rr=edge?Math.max(0,e.r-2.5+2.5*i):e.r*i/rows;return [e.x+Math.cos(a)*rr,e.y+Math.sin(a)*rr]}}
  else if(e.k==='l'){rows=Math.max(1,Math.ceil(e.L/30));cols=Math.max(1,Math.ceil(e.w*2/30));fn=(i,j)=>{const u=e.L*i/rows,v=-e.w+2*e.w*j/cols,c=Math.cos(e.ang),s=Math.sin(e.ang);return [e.x+c*u-s*v,e.y+s*u+c*v]}}
  else{rows=Math.max(3,Math.ceil(e.r/32));cols=Math.max(2,Math.ceil(e.h*2/.1));fn=(i,j)=>{const a=e.ang-e.h+2*e.h*j/cols,rr=e.r*i/rows;return [e.x+Math.cos(a)*rr,e.y+Math.sin(a)*rr]}}
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const q=fn(i,j);pos.push(q[0]-C,gh3(q[0],q[1])+LIFT,q[1]-C)}
  const w=cols+1;for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*w+j;idx.push(a,a+w,a+1,a+1,a+w,a+w+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
const RSEG=32,RING_LIFT=2.5; /* v5_359 skill ripple: segments around, height above the ground */
const gh3=(x,y)=>{const g=T3.hg;if(!g)return hfn(x-C,y-C);
  const u=(x-C+g.S)/g.c,v=(y-C+g.S)/g.c,N=g.N;let ix=Math.floor(u),iz=Math.floor(v);
  if(ix<0)ix=0;else if(ix>N-1)ix=N-1;if(iz<0)iz=0;else if(iz>N-1)iz=N-1;
  let fx=u-ix,fz=v-iz;if(fx<0)fx=0;else if(fx>1)fx=1;if(fz<0)fz=0;else if(fz>1)fz=1;
  const W1=N+1,H=g.h,ha=H[iz*W1+ix],hb=H[(iz+1)*W1+ix],hc=H[(iz+1)*W1+ix+1],hd=H[iz*W1+ix+1];
  return fx+fz<=1?ha+fx*(hd-ha)+fz*(hb-ha):hc+(1-fx)*(hb-hc)+(1-fz)*(hd-hc)};
const tIx=i=>i===0?11:i<=11?i-1:i; /* keeps each world's terrain look from before the Arena moved to World 0 */
function mkH(i){const [t,a,sc]=WMAP[tIx(i)%12],ph=tIx(i)*1.37;
  return (x,z)=>{const u=x*sc+ph,v=z*sc*1.1+ph*1.7,n=Math.sin(u)*Math.cos(v*1.3)+.5*Math.sin(u*2.3+v*1.9)+.25*Math.sin(v*4.1-u*3.3);let h;
    if(t==='hills')h=a*n*.5;else if(t==='dunes')h=a*(1-Math.abs(Math.sin(u*1.2+v*.6+n*.5)))*1.2-a*.4;
    else if(t==='mesas'){const q=n*1.6,f=Math.floor(q),tt=Math.min(1,Math.max(0,(q-f-.25)/.5));h=a*(f+tt*tt*(3-2*tt)+.0)*.45;} /* v5_184 terraces with sloped (not vertical) steps */else if(t==='crater')h=Math.abs(n)<.35?-a:a*.3*n;
    else if(t==='spires'){const ns=Math.sin(u)*Math.cos(v*1.3)+.35*Math.sin(u*1.7+v*1.3),m=Math.max(0,ns);h=a*m*m*1.4;} /* v5_184 broad rounded mountains: was a*n^3*1.6 (needle-thin, slopes up to 4+, peaks ~800); now peaks ~230-250 with slopes under ~0.5 (the fine-detail terms are dropped so there are no spikes) */
    else if(t==='isles')h=n>.25?a*.4*n:-a*.5;else h=a*(1-Math.abs(n));
    /* v5_108 EXTRA HILLS AND VALLEYS on every world: broad rolling relief (wavelength ~9000 units, +-75) plus medium hills and hollows (~2800 units, +-32) on top of the world's own terrain */
    const bx=x*.0007+ph*2.1,bz=z*.00077+ph*.8,mx=x*.0023+ph*3.3,mz=z*.0021+ph*1.1;
    h+=75*(Math.sin(bx)*Math.cos(bz*1.2)+.45*Math.sin(bx*2.1+bz*1.7))/1.45+32*(Math.sin(mx*1.1+Math.cos(mz))*Math.cos(mz*.9-Math.sin(mx*.7)));
    const d=Math.hypot(x,z),f=Math.min(1,Math.max(0,(d-TOWN)/220));return h*f*f*(3-2*f)}}
/* v5_231 World 1 is built at start-up in 01_core, BEFORE WMAP / mkH exist, so its villages were placed without the terrain checks (flat ground only, no houses in the water)
   and differed from every later rebuild of World 1 (joining a shared world, reconnecting, 'You are here'). Rebuild it once now that the terrain functions exist, so every build of a world is identical. */
buildWorld(curWorld);
function init3(){
  const r=new THREE.WebGLRenderer({canvas:$('g3'),antialias:LOW&&PQ.lock?PQ.aa:true,stencil:false,powerPreference:'high-performance'});T3.lv=LOW&&PQ.lock?PQ.lv:PRS.length-1;T3.pr0=Math.min(window.devicePixelRatio||1,2);r.setPixelRatio(prWant());T3.cpr=prWant();
  T3.r=r;T3.sc=new THREE.Scene();T3.sc.matrixAutoUpdate=false;T3.frus=new THREE.Frustum();T3.pm=new THREE.Matrix4();T3.sph=new THREE.Sphere();T3.skyC=new THREE.Color();T3.skyB=new THREE.Color('#8fa6b8');T3.cam=new THREE.PerspectiveCamera(50,1,10,9000);T3.v=new THREE.Vector3();
  T3.amb=new THREE.AmbientLight(0xffffff,.7*LK);T3.sun=new THREE.DirectionalLight(0xffffff,.8*LK);T3.sun.position.set(300,700,250);
  T3.sc.add(T3.amb,T3.sun);T3.sc.fog=new THREE.FogExp2(0x000000,.0007);
  G3={box:new THREE.BoxGeometry(1,1,1),cyl:new THREE.CylinderGeometry(.5,.5,1,8),cone:new THREE.ConeGeometry(.5,1,7),sph:new THREE.SphereGeometry(.5,10,8),dod:new THREE.DodecahedronGeometry(.5),oct:new THREE.OctahedronGeometry(.5),tor:new THREE.TorusGeometry(.8,.08,6,18),ring:new THREE.RingGeometry(.9,1,40).rotateX(-Math.PI/2)};
  AL3D.init(THREE,LOW);T3.rig=AL3D.makePlayer(SKW());T3.pl=T3.rig.root;T3.sc.add(T3.pl);
  const bm=()=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide});
  /* v5_359 the skill ripples (fx rings) follow the terrain: every ring is its own strip of RSEG quads whose vertices are put on the ground each frame (see the ring loop in render3D), so on a slope or a hill the ripple hugs the ground instead of cutting into it on one side and floating on the other */
  T3.rings=[];for(let i=0;i<40;i++){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array((RSEG+1)*6),3));const id=[];for(let j=0;j<RSEG;j++){const q=j*2;id.push(q,q+1,q+2,q+1,q+3,q+2)}g.setIndex(id);
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.frustumCulled=false;m.visible=false;T3.sc.add(m);T3.rings.push(m)}
  /* v5_345 telegraph pool (v5_348: draped on the terrain, see teleGeom): per slot a fill mesh + an edge band (circles only); plain transparent, no additive light */
  T3.tl=[];{const tm=()=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    for(let i=0;i<12;i++){const o={d:new THREE.Mesh(new THREE.BufferGeometry(),tm()),r:new THREE.Mesh(new THREE.BufferGeometry(),tm()),e:null};
      for(const k of ['d','r']){o[k].visible=false;o[k].frustumCulled=false;o[k].renderOrder=59;T3.sc.add(o[k])}T3.tl.push(o)}}
  T3.dest=new THREE.Mesh(G3.ring,bm());T3.dest.material.color.set('#8fffd0');T3.dest.visible=false;T3.sc.add(T3.dest);
  T3.sel=new THREE.Mesh(G3.ring,bm());T3.sel.material.color.set('#e3b559');T3.sc.add(T3.sel);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3600),3));geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(3600),3));
  T3.pp=new THREE.Points(geo,new THREE.PointsMaterial({size:13,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,map:T3.dotTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(24,24,2,32,32,31);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.55,'rgba(255,255,255,.95)');r.addColorStop(.85,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);return t})()}) /* v5_183 round, softly shaded sprite instead of the default square point */);T3.pp.frustumCulled=false;T3.sc.add(T3.pp);
}
/* v5_253 ground palette per world: [steep rock, soil patches, dry patches, winding trail band, high ground] */
const GSK=[['#a89b84','#8a5a3a','#d9c08a','#6a3a30','#c8b89a'],['#6e6c70','#4a4648','#a8a4a0','#2a2626','#d8d6d6'],['#6a3a30','#8a3a2a','#a85a3a','#3a1a16','#b87a62'],['#7d86a8','#5a62a0','#aab4e0','#8aa0ff','#e0e8ff'],
 ['#3a3230','#5a2a1c','#8a4a2a','#ff6a2a','#2a2422'],['#c8c4d4','#e0c890','#f0e8c8','#fff0b0','#ffffff'],['#7a8c94','#c8b080','#e4d8a8','#4ab0c8','#cfe8ee'],['#7a7a66','#6a4a2a','#a8b050','#e08ab0','#9aa07a'],
 ['#5a6270','#3a4250','#7a8494','#2a3040','#aeb8c8'],['#5a3038','#4a1a22','#7a3a40','#8a1a28','#3a1a20'],['#b8945a','#c8782a','#f0d890','#fff0c0','#e8c070'],['#a89ac8','#8a9ad8','#d8c8f0','#e0f4ff','#f0e8ff'],
 ['#2a2438','#1a1428','#4a3a68','#9a5aff','#120c1c'],['#c8c0a8','#8a6a44','#e8e0c8','#f4f0e0','#d8d0b8'],['#8a7a58','#6a5a38','#d8b868','#f0d070','#b8a070'],['#a89868','#c89a40','#f4e0a0','#fff2b0','#fffbe8']];
/* v5_406 BUSH GRASS: real 3D blades around every leafy bush. The tallest blades are a quarter of the bush's height; the blades crowd the base of the bush (they start just outside its trunk,
   not inside the leaves) and thin out + get shorter (down to 30 %) towards the edge of the patch (1.5 x the bush radius). One InstancedMesh per bush kind (one draw call), blades are 3-sided open cones,
   colours come from the world palette (dp[0] / dp[1]), the shared wind shader makes them sway. Phones (LOW): 1/3 of the blades and no sway. Total blades per kind are capped. ?bushgrass=0 turns it off. */
function addBushGrass(wg,list,geo,wl,dp){
  if(/[?&]bushgrass=0/.test(location.search)||!list.length)return;
  geo.computeBoundingBox();const bb=geo.boundingBox,H=Math.max(.5,bb.max.y),R=Math.max(.3,Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z)/2);
  const per=Math.max(6,Math.min(LOW?24:72,Math.floor((LOW?9000:40000)/list.length))),tot=per*list.length;
  const im=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,3,1,true).translate(0,.5,0),windMat(new THREE.MeshLambertMaterial({color:'#ffffff'}),1,.4,LOW?0:.03),tot);
  const du=new THREE.Object3D(),c=new THREE.Color(),c1=new THREE.Color(dp[1]),c0=new THREE.Color(dp[0]);let sd=list.length*7919+(list[0].x|0)*31+13,m=0;
  const rnd=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  for(const d of list){
    const q=d.s*28,bx=d.x-C,bz=d.y-C,rin=R*q*.5,rout=R*q*1.5,hmax=H*q*.25;
    for(let n=0;n<per;n++){
      const t=Math.pow(rnd(),1.7),r=rin+(rout-rin)*t,a=rnd()*6.2832,x=bx+Math.cos(a)*r,z=bz+Math.sin(a)*r,y=gh3(x+C,z+C);
      if(wl>-1e4&&y<wl+1){du.scale.set(0,0,0);du.updateMatrix();im.setMatrixAt(m,du.matrix);c.setScalar(0);im.setColorAt(m,c);m++;continue}
      const hb=hmax*(1-.7*t)*(.8+.2*rnd()),w=Math.max(.5,hb*.1);
      du.position.set(x,y-.4,z);du.scale.set(w,hb,w);du.rotation.set((rnd()-.5)*.5,rnd()*6.2832,(rnd()-.5)*.5);du.updateMatrix();im.setMatrixAt(m,du.matrix);
      c.copy(c1).lerp(c0,rnd()*.45).multiplyScalar(.9+rnd()*.3);im.setColorAt(m,c);m++}}
  im.count=m;im.frustumCulled=false;wg.add(im)}
function rebuild3(){
  T3.hg=null;
  if(T3.world){T3.sc.remove(T3.world);T3.world.traverse(o=>{if(o.geometry&&o.geometry.dispose&&!(o.geometry.userData&&o.geometry.userData.keep)&&!Object.values(G3).includes(o.geometry))o.geometry.dispose()})}
  const wg=new THREE.Group(),i=curWorld,w=W[i];hfn=mkH(i);T3.world=wg;
  const GS=gStats(i),wl=GS.wl; /* v5_261 water level + height statistics of this world */
  const S=RIM+120,N=LOW?(PQ.lock?PQ.terr:150):360,geo=new THREE.PlaneGeometry(S*2,S*2,N,N).rotateX(-Math.PI/2),pos=geo.attributes.position,col=new Float32Array(pos.count*3),zc=ZONES.map(z=>new THREE.Color(z.fill)),tc=new THREE.Color();
  const wh=new THREE.Color(1,1,1); /* v5_261 vertex colour is now only a gentle zone tint + height shading; the real surfaces (grass, soil, rock ...) come from the ground shader */
  for(let k=0;k<pos.count;k++){const x=pos.getX(k),z=pos.getZ(k),d=Math.hypot(x,z);let h=hfn(x,z);if(d>RIM+40)h=-70;else if(wl>-1e4&&h<wl-14)h=wl-14; /* lake beds are at most 14 deep so nobody disappears under water */
    pos.setY(k,h);
    let c=zc[zc.length-1];for(let q=0;q<ZONES.length;q++)if(d<=ZONES[q].d){c=zc[q];break}
    tc.copy(c);tc.multiplyScalar(1/Math.max(.04,.3*tc.r+.59*tc.g+.11*tc.b));tc.lerp(wh,.62);
    tc.multiplyScalar(clamp(.92+h*.0016+Math.sin(x*.05)*Math.cos(z*.05)*.025,.72,1.14));
    if(d>RIM+40)tc.set('#05070a');
    col[k*3]=tc.r;col[k*3+1]=tc.g;col[k*3+2]=tc.b}
  {const hh=new Float32Array(pos.count);for(let k=0;k<pos.count;k++)hh[k]=pos.getY(k);T3.hg={S,N,c:2*S/N,h:hh}}
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();
  {const mk=cv=>{const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;try{t.anisotropy=Math.min(LOW?2:8,T3.r.capabilities.getMaxAnisotropy())}catch(e){}return t};
   if(!T3.pz)T3.pz=mk(plazaTile());
   wg.add(new THREE.Mesh(geo,groundMat(i,GS))); /* v5_261 multi-surface ground shader (05_terrain3d) */
   T3.pz.repeat.set(1,1);
   const pg=new THREE.CircleGeometry(TOWN-1,72).rotateX(-Math.PI/2),pu=pg.attributes.uv,pp=pg.attributes.position;for(let k=0;k<pu.count;k++)pu.setXY(k,pp.getX(k)/150,pp.getZ(k)/150); /* cobble = 150 world units */
   const pl=new THREE.Mesh(pg,new THREE.MeshLambertMaterial({color:'#b7b3a3',map:T3.pz,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
   pl.position.y=.7;wg.add(pl)} /* v5_167 cobblestone plaza */
  addLiquid(wg,GS.K,wl); /* v5_261 lakes / sea / lava in the basins (the old flat sea plane was tied to the wrong terrain index) */
  try{addTrailProps(wg,i,wl)}catch(e){console.warn('trail props',e)} /* v5_261b stones + grass tufts on the trail */
  T3.hub=AL3D.buildHub(w.acc,TOWN/1.5);T3.hub.scale.set(1.5,1.5,1.5);wg.add(T3.hub);
  if(i===ARENA){const bg=new THREE.BoxGeometry(12,70,12),bm=new THREE.MeshBasicMaterial({color:0xff5a4a});for(let k=0;k<96;k++){const a=k/96*6.2832,x=Math.cos(a)*(RIM+10),z=Math.sin(a)*(RIM+10),pl=new THREE.Mesh(bg,bm);pl.position.set(x,hfn(x,z)+30,z);wg.add(pl)}}
  const dp=w.dp||['#16241d','#1c2f25','#4d5258','#5d636a'],kp=AL3D.kit(kitOf(i),dp,w.acc),dm=new THREE.MeshLambertMaterial({vertexColors:true});
  const wkit=kitOf(i);
  for(let k=0;k<DECO_N;k++){const list=deco.filter((d,ix)=>d.k===k&&(!LOW||ix%3===0)&&(wl<-1e4||gh3(d.x,d.y)>wl+1)),du=new THREE.Object3D(),c=new THREE.Color();
    let pm=dm;if(isPlant(wkit,k)){kp[k].computeBoundingBox();const hk=Math.max(.8,kp[k].boundingBox.max.y);const bush=BUSHES[wkit].includes(k);pm=windMat(dm,hk,bush?.13:hk<1.3?.3:hk<2.2?.17:.075,LOW?0:bush?.06:hk<2.2?.02:.012)} /* v5_405 bushes (real leaves now) lean a little and their leaves flutter a lot */ /* v5_404 grass / flowers / ferns lean far, bushes less, trees least */
    const im=new THREE.InstancedMesh(kp[k],pm,list.length);
    const tm=window.TREES3D&&[],tt=tm&&[]; /* v5_321 real tree models: the matrices + tints are kept for TREES3D.attach (a no-op for props that are not trees) */
    list.forEach((d,n)=>{const q=d.s*28,tn=.8+((n*37)%10)/22;du.position.set(d.x-C,gh3(d.x,d.y)-q*.05,d.y-C);du.scale.set(q,q,q);du.rotation.y=n;du.updateMatrix();im.setMatrixAt(n,du.matrix);c.setScalar(tn);im.setColorAt(n,c);if(tm){tm.push(du.matrix.clone());tt.push(tn)}});
    im.frustumCulled=false;wg.add(im);
    if(BUSHES[wkit].includes(k)&&list.length)try{addBushGrass(wg,list,kp[k],wl,dp)}catch(e){console.warn('bush grass',e)} /* v5_406 */
    if(tm)try{TREES3D.attach({kit:kitOf(i),k,wg,old:im,mats:tm,tints:tt,alive:()=>T3.world===wg,low:LOW})}catch(e){console.warn('trees',e)}}
  if(bld.length){ /* v5_172 buildings: every part is an instance of one of 9 shared shapes -> 9 draw calls for the whole building layer */
    const wcol=g=>{g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));return g},
      prism=()=>{const v=[],p=(a,b,c)=>v.push(...a,...b,...c),A=[-.5,0,-.5],B=[-.5,0,.5],Cc=[-.5,1,0],D=[.5,0,-.5],E=[.5,0,.5],F=[.5,1,0];
        p(A,Cc,B);p(D,E,F);p(A,D,F);p(A,F,Cc);p(B,Cc,F);p(B,F,E);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(v),3));g.computeVertexNormals();return g},
      GE={b:new THREE.BoxGeometry(1,1,1).translate(0,.5,0),p:new THREE.ConeGeometry(.5,1,4).rotateY(Math.PI/4).scale(1.4142,1,1.4142).translate(0,.5,0),y:new THREE.CylinderGeometry(.5,.5,1,14).translate(0,.5,0),
        c:new THREE.ConeGeometry(.5,1,14).translate(0,.5,0),d:new THREE.SphereGeometry(.5,14,8,0,Math.PI*2,0,Math.PI/2).scale(1,2,1),g:prism(),o:new THREE.OctahedronGeometry(.5).translate(0,.5,0),
        f:new THREE.CylinderGeometry(.35,.5,1,4).rotateY(Math.PI/4).scale(1.4142,1,1.4142).translate(0,.5,0),h:new THREE.CylinderGeometry(.34,.5,1,14).translate(0,.5,0)},
      PA={},bl=[];for(const k in GE)PA[k]=[];
    const STONE='#76706a',DARKC='#1d150f',LITC='#ffd78a',SKST=skinCul(i);
    bld.forEach((b,idx)=>{
      const hw=b.hw,hh=b.hh,wh=b.wh,k=b.k,rd=b.rd,W=hw*2,D=hh*2,fx=b.fx,fy=b.fy,hr=q=>{const t=Math.sin(b.sd*12.9898+q*78.233)*43758.5453;return t-Math.floor(t)};
      let by=-1e9;const pts=[];if(rd){pts.push([0,0]);for(const f of[.35,.7,1.05])for(let q=0;q<12;q++)pts.push([Math.cos(q*.5236)*f,Math.sin(q*.5236)*f])}else for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)pts.push([i/4*1.05,j/4*1.05]);let bmin=1e9;for(const[dx,dy]of pts){const gy2=gh3(b.x+dx*hw,b.y+dy*hh);by=Math.max(by,gy2);bmin=Math.min(bmin,gy2)}const fd=Math.max(41,Math.min(600,by-bmin+16)); /* v5_184 foundation reaches down to the lowest corner; v5_264 sampled densely (81 points / 37 rings) and cap 220 -> 600, so no building hangs over a hollow */
      const X=b.x-C,Z=b.y-C,out=[],A=(g,ox,oy,oz,sx,sy,sz,c,ry)=>out.push([g,ox,oy,oz,sx,sy,sz,c,ry||0]);
      /* a flat panel on the front face (door / window): t = offset along the face */
      const F=(t,oy,w,h,c)=>{if(fx)A('b',fx*(hw+.8),oy,t,3,h,w,c);else A('b',t,oy,fy*(hh+.8),w,h,3,c)};
      const door=(w,h)=>F(0,0,w||26,h||40,DARKC),wins=(oy,n,c)=>{for(let q=0;q<n;q++)F((q-(n-1)/2)*((fx?hh:hw)*1.1/Math.max(1,n-1+.4)),oy,11,13,c||LITC)};
      const found=()=>{if(![17,26].includes(k)){const fc=k===41?'#4f7d3e':STONE;rd?A('y',0,1-fd,0,W+6,fd,D+6,fc):A('b',0,1-fd,0,W+6,fd,D+6,fc)}else if(k===26)A('b',0,1-fd,0,W*.3,fd+6,D*.3,'#6b6f7a')}; /* v5_264: wells + Mt. Kanlaon get a foundation too; the sky temple's stepped base now stands on a column to the ground instead of hovering 6 units above it */
      const bands=(w,d,h,y0,gap,c,rnd)=>{for(let y=y0;y<y0+h-14;y+=gap)rnd?A('y',0,y,0,w+3,8,d+3,c):A('b',0,y,0,w+3,8,d+3,c)};
      found();
      if(k===0){
        const v=b.v;
        if(v===2){A('b',0,0,0,W,wh*.85,D,b.wc);A('b',0,wh*.85,0,W+8,8,D+8,b.tc);A('b',-hw*.3,wh*.85+8,hh*.2,hw*.9,24,hh*.9,b.wc);A('b',-hw*.3,wh*.85+32,hh*.2,hw*.9+6,5,hh*.9+6,b.rc)}
        else if(v===1){A('b',0,0,0,W,wh,D,b.wc);const al=hw>=hh;A('g',0,wh,0,al?W*1.12:D*1.12,wh*.72,al?D*1.25:W*1.25,b.rc,al?0:Math.PI/2)}
        else if(v===3){A('b',0,0,0,W,wh,D,b.wc);A('b',0,wh*.5,0,W+4,6,D+4,b.tc);A('p',0,wh,0,W*1.2,wh*.8,D*1.2,b.rc)}
        else{A('b',0,0,0,W,wh,D,b.wc);A('p',0,wh,0,W*1.22,wh*.75,D*1.22,b.rc)}
        door();wins(wh*.55,hw>=60?2:1);if(v===3)wins(wh*.9,2);
        if(v!==2)A('b',hw*.45,wh+wh*.35,-hh*.2,14,36,14,'#4a4440')
      }else if(k===1||k===12){
        const al=hw>=hh;
        A('b',0,0,0,W,wh,D,b.wc);
        A('g',0,wh,0,al?W*1.1:D*1.1,wh*(k===1?.62:.95),al?D*1.2:W*1.2,b.rc,al?0:Math.PI/2);
        if(k===1){A('b',0,wh*.55,0,W+6,6,D+6,b.tc);for(const q of[-1.4,-.47,.47,1.4])A('y',fx?fx*(hw+14):q*hw*.55,0,fx?q*hh*.55:fy*(hh+14),12,wh,12,b.tc);
          A('c',al?-hw*.98:0,wh+wh*.5,al?0:-hh*.98,12,22,12,b.ac);A('c',al?hw*.98:0,wh+wh*.5,al?0:hh*.98,12,22,12,b.ac)}
        else{A('c',al?-hw*1.05:0,wh*1.5,al?0:-hh*1.05,10,26,10,b.ac);A('c',al?hw*1.05:0,wh*1.5,al?0:hh*1.05,10,26,10,b.ac)}
        door(34,46);wins(wh*.6,4)
      }else if(k===2){
        A('b',0,0,0,W,wh,D,b.wc);A('b',0,wh,0,W+10,8,D+10,b.rc);
        for(const sx of[-1,1])for(const sz of[-1,1])A('b',sx*(hw+1),wh+8,sz*(hh+1),12,12,12,b.wc);
        door(22,34);F(0,wh*.62,8,16,DARKC)
      }else if(k===3){
        const n=b.n,w0=W;A('b',0,0,0,w0*1.1,12,w0*1.1,STONE);let y=12;
        for(let t=0;t<n;t++){const wi=w0*(1-.15*t);A('b',0,y,0,wi*.74,40,wi*.74,b.wc);A('b',0,y+30,0,wi*.78,6,wi*.78,b.ac);A('p',0,y+38,0,wi*1.18,26,wi*1.18,b.rc);y+=48}
        A('y',0,y+10,0,6,46,6,b.ac);A('c',0,y+50,0,16,22,16,b.ac);door(28,42);F(0,40,12,16,LITC)
      }else if(k===4){
        const v=b.v,gl=b.gc;
        if(v===0){const sec=[[1,.52],[.74,.3],[.5,.18]];let y=0;const body=wh-70;
          for(const[f,h]of sec){const hh2=h*body;A('b',0,y,0,W*f,hh2,D*f,b.wc);for(let q=y+14;q<y+hh2-12;q+=26)A('b',0,q,0,W*f+3,8,D*f+3,gl);A('b',0,y+hh2,0,W*f+8,6,D*f+8,b.tc);y+=hh2}
          A('y',0,y,0,5,70,5,STONE);A('c',0,y+66,0,9,10,9,'#ff4a3a')}
        else if(v===1){A('b',0,0,0,W,wh,D,b.wc);for(let q=26;q<wh-20;q+=26)A('b',0,q,0,W+3,8,D+3,gl);A('b',0,wh,0,W+8,8,D+8,b.tc);A('p',0,wh+8,0,W*.9,hw*1.2,D*.9,b.rc);A('y',0,wh+8+hw*1.2-4,0,4,36,4,b.ac)}
        else{A('y',0,0,0,W,wh,W,b.wc);for(let q=26;q<wh-20;q+=26)A('y',0,q,0,W+3,8,W+3,gl);A('y',0,wh,0,W+8,6,W+8,b.tc);A('d',0,wh+6,0,W*.78,hw*.8,W*.78,b.rc);A('y',0,wh+6+hw*.8-2,0,4,40,4,b.ac)}
        A('b',0,0,0,W+10,26,D+10,b.tc);door(34,26)
      }else if(k===5){
        const body=wh-hw*.9;A('b',0,0,0,W,body,D,b.wc);A('b',0,body,0,W+8,8,D+8,b.tc);A('y',0,body+8,0,hw*1.3,24,hw*1.3,b.wc);A('d',0,body+32,0,hw*1.4,hw*.85,hw*1.4,b.rc);
        A('y',0,body+32+hw*.85-3,0,5,26,5,b.ac);A('c',0,body+32+hw*.85+20,0,14,18,14,b.ac);
        for(const sx of[-1,1])for(const sz of[-1,1]){const mx=sx*(hw-6),mz=sz*(hh-6);A('y',mx,0,mz,15,body+70,15,b.wc);A('b',mx,body+30,mz,20,5,20,b.ac);A('c',mx,body+70,mz,19,34,19,b.rc)}
        door(36,44);wins(body*.6,3)
      }else if(k===6){
        A('y',0,0,0,W,wh,W,b.wc);A('y',0,wh-14,0,W+12,14,W+12,b.tc);A('c',0,wh,0,W+22,hw*1.6,W+22,b.rc);A('y',0,wh+hw*1.6-4,0,3,34,3,STONE);A('b',hw*.6,wh+hw*1.6+8,0,26,14,2,b.ac);
        for(const f of[.3,.55,.78])F(0,wh*f,9,16,LITC);door(24,40)
      }else if(k===7){
        A('y',0,0,0,W,36,W,b.wc);A('y',0,28,0,W+2,6,W+2,b.ac);A('c',0,36,0,W*1.3,46,W*1.3,b.rc);A('y',0,78,0,10,8,10,b.tc);door(18,28)
      }else if(k===8){
        const sh=wh*.86;A('b',0,0,0,W*1.9,10,W*1.9,STONE);A('b',0,10,0,W*1.55,12,W*1.55,STONE);A('f',0,22,0,W*1.2,sh,W*1.2,b.wc);
        A('p',0,22+sh,0,W*.84,W*1.4,W*.84,b.ac);for(const q of[.2,.45,.7])F(0,22+sh*q,10,24,b.tc);door(20,30)
      }else if(k===9){
        const t=b.zt;A('b',0,0,0,W,wh,D,t?b.wc:b.tc);A('b',0,wh-5,0,W+6,5,D+6,b.tc);
        if(t===0)door(36,46);
        if(t===2){A('b',0,wh,0,38,28,38,b.tc);A('p',0,wh+28,0,50,24,50,b.rc);A('c',0,wh+50,0,10,20,10,b.ac);for(const sx of[-1,1])A('b',sx*34,wh,0,6,22,6,b.ac)}
      }else if(k===10){
        A('h',0,0,0,W,wh,W,b.wc);A('y',0,wh*.55,0,W*.92,6,W*.92,b.tc);A('c',0,wh-2,0,W*.92,hw*1.2,W*.92,b.rc);
        const bx=fx*(hw*.62+16),bz=fy*(hw*.62+16),oy=wh*.8;A('b',bx,oy-5,bz,fx?10:12,12,fx?12:10,STONE);
        if(fx){A('b',bx+fx*4,oy-62,bz,3,124,12,'#a8895f');A('b',bx+fx*4,oy-6,bz,3,12,124,'#a8895f')}else{A('b',bx,oy-62,bz+fy*4,12,124,3,'#a8895f');A('b',bx,oy-6,bz+fy*4,124,12,3,'#a8895f')}
        door(22,34);F(0,wh*.4,8,14,LITC)
      }else if(k===11){
        const g=b.ac.replace(/(\d+)%\)$/,'72%)'),g2=b.rc.replace(/(\d+)%\)$/,'66%)');A('y',0,0,0,W*1.9,8,W*1.9,b.tc);A('o',0,6,0,W*.9,wh,W*.9,g);
        for(let q=0;q<4;q++){const a=q*1.5708+hr(q)*.6,r=hw*1.05;A('o',Math.cos(a)*r,4,Math.sin(a)*r,W*.4,wh*(.28+hr(q+9)*.2),W*.4,q%2?g2:g)}
      }else if(k===13){
        const sec=4,hs=wh*.72/sec;for(let q=0;q<sec;q++)A('y',0,q*hs,0,W*(1-.09*q),hs+.5,W*(1-.09*q),q%2?b.rc:'#e8e4dc');
        const top=wh*.72;A('y',0,top,0,W*.9,8,W*.9,b.tc);A('y',0,top+8,0,W*.52,26,W*.52,'#ffe9a0');A('c',0,top+34,0,W*.7,hw*.9,W*.7,b.rc);A('y',0,top+34+hw*.9-2,0,3,18,3,STONE);door(20,34)
      }else if(k===14){
        A('y',0,0,0,W,20,W,STONE);A('y',0,19,0,W*.7,2,W*.7,'#1d3a50');for(const sx of[-1,1])A('b',sx*hw*.8,20,0,4,40,4,'#5a4a3a');A('p',0,58,0,W*1.4,16,W*1.4,b.rc)
      }else if(k>=15){const al=hw>=hh,GL=b.ac.replace(/(\d+)%\)$/,'72%)'),GL2=b.rc.replace(/(\d+)%\)$/,'66%)'),BONE='#e8e4dc';
        switch(k){
        case 15:{const n=9,r=hw*.82;A('y',0,0,0,W*.98,6,W*.98,'#5c5a52');for(let q=0;q<n;q++){const a=q/n*6.2832,px=Math.cos(a)*r,pz=Math.sin(a)*r,hs=wh*(.85+hr(q)*.4);A('b',px,0,pz,hw*.22,hs,hw*.13,q%2?b.wc:b.tc,1.5708-a);if(q%3===0){const a2=a+3.1416/n;A('b',Math.cos(a2)*r,hs-6,Math.sin(a2)*r,hw*.5,10,hw*.14,b.wc,1.5708-a2)}}A('b',0,6,0,hw*.5,22,hw*.3,b.tc);A('o',0,28,0,hw*.22,hw*.34,hw*.22,b.ac)}break;
        case 16:{A('y',0,0,0,W*.34,wh*.72,W*.34,'#efe6d2');A('y',0,wh*.18,0,W*.44,9,W*.44,'#d9cdb3');A('d',0,wh*.66,0,W*1.35,wh*.5,W*1.35,b.rc);const R0=W*.675;for(let q=0;q<7;q++){const a=q*.9+hr(q)*.5,r2=R0*(.15+hr(q+3)*.6),hy=wh*.5*Math.sqrt(Math.max(0,1-(r2/R0)*(r2/R0)));A('d',Math.cos(a)*r2,wh*.66+hy-3,Math.sin(a)*r2,W*.15,wh*.07,W*.15,'#fff4e0')}A('b',fx?fx*(W*.17+.8):0,0,fx?0:fy*(W*.17+.8),fx?2:14,26,fx?14:2,DARKC)}break;
        case 17:{const ph=42;for(const sx of[-1,1])for(const sz of[-1,1])A('y',sx*(hw-8),-fd+2,sz*(hh-8),9,ph+fd,9,'#5a4630');A('b',0,ph,0,W+8,7,D+8,'#6b5236');A('b',0,ph+7,0,W*.8,wh*.55,D*.8,b.wc);A('g',0,ph+7+wh*.55,0,al?W*.98:D*.9,wh*.5,al?D*.9:W*.98,b.rc,al?0:1.5708);A('b',fx?fx*(hw+4):0,0,fx?0:fy*(hh+4),fx?5:12,ph+4,fx?12:5,'#8a6a42');for(let q=0;q<4;q++)A('b',fx?fx*(hw+4):0,q*10+6,fx?0:fy*(hh+4),fx?9:14,3,fx?14:9,'#5a4630')}break;
        case 18:{A('b',0,0,0,W*1.1,10,D*1.1,STONE);A('p',0,10,0,W,wh,D,b.wc);A('p',0,10+wh*.84,0,W*.17,wh*.16+1,D*.17,b.ac);for(const sx of[-1,1])for(const sz of[-1,1]){A('b',sx*hw*1.04,0,sz*hh*1.04,10,wh*.2,10,b.tc);A('p',sx*hw*1.04,wh*.2,sz*hh*1.04,12,16,12,b.ac)}}break;
        case 19:{const nr=6;A('b',0,0,0,W*1.02,6,D*1.1,'#b8b09c');A('b',0,wh*.92,0,W*.92,12,12,BONE);for(let q=-3;q<=3;q++)A('o',q*hw*.28,wh*.9-4,0,14,18,14,'#f4f0e6');for(let q=0;q<nr;q++){const z=(q-(nr-1)/2)*hh*.36,c2=q%2?BONE:'#d8d2c2';for(const sx of[-1,1]){A('b',sx*hw*.94,6,z,9,wh*.46,12,c2);A('b',sx*hw*.74,wh*.46,z,9,wh*.26,12,c2);A('b',sx*hw*.46,wh*.7,z,9,wh*.2,12,c2)}A('b',0,wh*.88,z,W*.2,9,10,c2)}}break;
        case 20:{A('y',0,0,0,W*1.3,12,W*1.3,STONE);A('h',0,12,0,W*.8,26,W*.8,b.tc);A('o',0,48,0,W*.66,wh*.8,W*.66,GL);for(let q=0;q<3;q++){const a=q*2.094+hr(q)*.6;A('o',Math.cos(a)*hw*.95,40+wh*(.3+q*.2),Math.sin(a)*hw*.95,W*.16,W*.34,W*.16,q%2?GL2:b.ac)}}break;
        case 21:{const cw=W*.98;A('b',0,0,0,W*1.12,14,W*1.12,STONE);A('b',0,14,0,W,wh*.7+20,W,b.wc);A('b',0,34+wh*.7,0,W*1.16,8,W*1.16,b.tc);A('b',0,42+wh*.7,0,cw,cw,cw,b.wc);const cy=42+wh*.7+cw*.5,fz=cw*.5+1;for(const s of[-1,1]){A('b',0,cy,s*fz,cw*.72,cw*.72,2,'#f3ecd2');A('b',s*fz,cy,0,2,cw*.72,cw*.72,'#f3ecd2');A('b',0,cy,s*(fz+1.5),3,cw*.26,1,'#222');A('b',cw*.08,cy,s*(fz+1.5),cw*.2,3,1,'#222');A('b',s*(fz+1.5),cy,0,1,cw*.26,3,'#222');A('b',s*(fz+1.5),cy,cw*.08,1,3,cw*.2,'#222')}A('b',0,42+wh*.7+cw,0,W*1.12,8,W*1.12,b.tc);A('p',0,50+wh*.7+cw,0,W*1.04,W*1.1,W*1.04,b.rc);A('c',0,50+wh*.7+cw+W*1.1,0,6,30,6,b.ac);F(0,14,24,32,DARKC);wins(wh*.45,2)}break;
        case 22:{A('b',0,0,0,W,8,D,'#6c675d');const n=5;for(let q=0;q<n;q++){const x=(q-(n-1)/2)*W*.8/(n-1),h=wh*(.3+hr(q)*.7);for(const sz of[-1,1]){const h2=sz>0?h:h*(.45+hr(q+7)*.5);A('y',x,8,sz*(hh-14),16,h2,16,b.wc);if(h2>wh*.6)A('b',x,8+h2,sz*(hh-14),20,7,20,b.tc)}}A('b',-hw*.5,8,0,hw*.6,wh*.38,10,b.wc);A('b',hw*.25,8,hh*.25,16,10,28,b.tc);A('b',hw*.58,8,-hh*.3,26,14,18,b.wc);A('b',-hw*.1,8,-hh*.45,22,9,14,b.tc)}break;
        case 23:{const nh=wh*.42;A('b',0,0,0,W,nh,D,b.wc);A('g',0,nh,0,D*1.08,wh*.3,W*1.14,b.rc,1.5708);for(let q=0;q<4;q++){const z=(q-1.5)*hh*.42;for(const sx of[-1,1])A('b',sx*(hw+7),0,z,8,nh*.8,8,b.tc)}for(const sx of[-1,1]){A('b',sx*hw*.7,0,hh-hw*.42,W*.3,wh*.82,W*.3,b.wc);A('p',sx*hw*.7,wh*.82,hh-hw*.42,W*.38,wh*.4,W*.38,b.rc)}A('b',0,nh,-hh*.1,W*.34,wh*.34,W*.34,b.wc);A('c',0,nh+wh*.34,-hh*.1,W*.42,wh*.48,W*.42,b.rc);A('b',0,wh*.2,hh+.8,20,20,3,GL);A('b',0,0,hh+.8,26,nh*.7,3,DARKC)}break;
        case 24:{A('h',0,0,0,W*1.1,16,W*1.1,'#2c2a36');A('o',0,10,0,W*.5,wh,W*.5,b.ac);for(let q=0;q<6;q++){const a=q*1.0472+hr(q)*.4,r=hw*.7,sw=W*(.18+hr(q+4)*.14);A('o',Math.cos(a)*r,8,Math.sin(a)*r,sw,wh*(.35+hr(q+9)*.35),sw,q%2?GL:GL2)}}break;
        case 25:{A('b',0,0,0,W,wh*.5,D,b.wc);A('g',0,wh*.5,0,al?W*1.06:D*1.06,wh*.3,al?D*1.12:W*1.12,b.rc,al?0:1.5708);for(const sx of[-1,1]){const cx=sx*hw*.55,cz=-hh*.35;A('y',cx,0,cz,hw*.36,wh*.95,hw*.36,b.tc);A('y',cx,wh*.95,cz,hw*.46,9,hw*.46,STONE);A('c',cx,wh*.95+9,cz,hw*.3,hw*.34,hw*.3,'#ff6a2a')}F(0,0,30,34,'#ff7a2a');F(0,40,12,12,'#ffb14a');wins(wh*.34,2,'#ff9a3a')}break;
        case 26:{const y0=36;A('b',0,y0-12,0,W*.7,12,D*.7,'#8b8f9a');A('b',0,y0-22,0,W*.45,10,D*.45,'#7a7e89');A('b',0,y0-30,0,W*.22,8,D*.22,'#6b6f7a');A('b',0,y0,0,W,10,D,b.tc);const n=4;for(let q=0;q<n;q++)for(const sz of[-1,1])A('y',(q-(n-1)/2)*W*.8/(n-1),y0+10,sz*(hh-12),12,wh*.7,12,b.wc);A('b',0,y0+10+wh*.7,0,W*1.05,10,D*1.05,b.tc);A('p',0,y0+20+wh*.7,0,W*1.1,wh*.3,D*1.1,b.rc)}break;
        case 27:{A('h',0,0,0,W*1.1,14,W*1.1,'#e8d9c0');A('d',0,10,0,W,wh*.8,W,b.wc);for(let q=0;q<8;q++){const a=q*.7854,r=hw*.78;A('c',Math.cos(a)*r,10,Math.sin(a)*r,W*.2,wh*(.4+hr(q)*.3),W*.2,q%2?b.rc:b.ac)}A('o',0,10+wh*.78,0,W*.2,W*.24,W*.2,'#fff6ff')}break;
        case 28:{A('h',0,0,0,W*1.6,20,W*1.6,STONE);A('h',0,20,0,W*.6,wh*.8,W*.6,b.wc);for(let q=1;q<5;q++)A('y',0,20+q*wh*.15,0,W*.9,5,W*.9,b.tc);A('y',0,20+wh*.8,0,3,wh*.2,3,'#c9d4e0');A('o',0,20+wh*.95,0,W*.7,W*.9,W*.7,b.ac)}break;
        case 29:{A('b',0,0,0,W,10,D,STONE);A('b',0,10,-hh*.25,W*.6,wh*.42,D*.46,b.wc);A('g',0,10+wh*.42,-hh*.25,W*.8,wh*.3,D*.64,b.rc);const tz=hh*.6;for(const sx of[-1,1]){A('y',sx*hw*.62,10,tz,8,wh*.72,8,'#c4302b');A('b',sx*hw*.86,10,hh*.2,8,16,8,STONE);A('b',sx*hw*.86,26,hh*.2,12,5,12,STONE)}A('b',0,10+wh*.56,tz,W*.9,9,10,'#c4302b');A('b',0,10+wh*.7,tz,W*1.08,9,12,'#1d150f')}break;
        case 30:{A('b',0,0,0,W*1.06,10,D*1.2,'#cfc8b8');for(const sx of[-1,1])A('b',sx*hw*.76,10,0,hw*.42,wh*.8,D*.9,BONE);A('b',0,10+wh*.64,0,W,wh*.18,D*.8,BONE);A('b',0,10+wh*.82,0,W*.5,wh*.26,D*.8,'#f0ece2');for(const sz of[-1,1]){for(const sx of[-1,1])A('b',sx*hw*.13,10+wh*.9,sz*(hh*.4+.8),hw*.14,hw*.14,2,'#16120f');A('b',0,10+wh*.84,sz*(hh*.4+.8),hw*.07,hw*.1,2,'#16120f')}for(const sx of[-1,1])A('p',sx*hw*.2,10+wh*1.08,0,hw*.16,wh*.2,hw*.16,'#d8d0bd')}break;
        case 31:{A('y',0,0,0,W,10,W,'#d6cbb0');A('y',0,10,0,W*.86,4,W*.86,b.tc);for(let q=0;q<12;q++){const a=q*.5236;A('b',Math.cos(a)*hw*.72,14,Math.sin(a)*hw*.72,6,8,6,b.ac)}A('p',0,14,0,hw*.18,wh*.9,hw*.7,b.ac);for(let q=0;q<4;q++){const a=q*1.5708+.785,px=Math.cos(a)*hw*.93,pz=Math.sin(a)*hw*.93;A('b',px,0,pz,12,wh*.6,12,b.wc);A('p',px,wh*.6,pz,16,14,16,b.ac)}}break;
        case 32:{A('h',0,0,0,W*1.4,wh*.55,W*1.4,b.wc);A('y',0,wh*.55,0,W*1.6,10,W*1.6,b.tc);A('h',0,wh*.55+10,0,W*1.5,22,W*1.5,STONE);A('c',0,wh*.55+30,0,W*.9,W*1.6,W*.9,'#ff7a1c');A('c',0,wh*.55+30,0,W*.55,W*2.1,W*.55,'#ffd24a')}break;
        case 33:{const ph=34,TH='#b59a5a',BAM='#c9ad6a',PT='#8a6a3a',wx=hw*.86,wz=hh*.86;
          for(const sx of[-1,1])for(const sz of[-1,1])A('y',sx*(hw-6),-fd+2,sz*(hh-6),7,ph+fd,7,PT);
          A('b',0,ph,0,W+6,5,D+6,'#a8854f');A('b',0,ph+5,0,W*.86,wh*.42,D*.86,BAM);
          for(let q=1;q<5;q++)A('b',0,ph+5+q*wh*.08,0,W*.88,2,D*.88,'#a88a50'); /* woven bamboo bands */
          A('g',0,ph+3+wh*.42,0,al?W*1.22:D*1.22,wh*.82,al?D*1.28:W*1.28,TH,al?0:1.5708); /* steep nipa-palm thatch */
          if(fx){A('b',fx*(wx+.8),ph+5,0,3,wh*.3,16,DARKC);for(const t of[-1,1])A('b',fx*(wx+.8),ph+5+wh*.18,t*hh*.5,3,12,12,DARKC)}else{A('b',0,ph+5,fy*(wz+.8),16,wh*.3,3,DARKC);for(const t of[-1,1])A('b',t*hw*.5,ph+5+wh*.18,fy*(wz+.8),12,12,3,DARKC)}
          for(let q=0;q<5;q++){const e=hw*0+(4+(5-q)*7);A('b',fx?fx*(hw+e):0,q*ph/5,fx?0:fy*(hh+e),fx?8:20,ph/5,fx?20:8,PT)} /* bamboo stair */
        }break;
        case 34:{const g1=wh*.4,g2=wh*.36,CAP='#f2ecd8',WD='#5e4128',STN='#d2cab6';
          A('b',0,0,0,W,g1,D,STN);A('b',0,g1,0,W+10,7,D+10,WD);A('b',0,g1+7,0,W*.98,g2,D*.98,WD);
          for(let q=-2;q<=2;q++)for(const sz of[-1,1])A('b',q*W*.19,g1+7+g2*.26,sz*(hh*.98+.8),W*.14,g2*.46,2.5,CAP); /* capiz-shell windows */
          for(let q=-1;q<=1;q++)for(const sx of[-1,1])A('b',sx*(hw*.98+.8),g1+7+g2*.26,q*D*.28,2.5,g2*.46,D*.2,CAP);
          A('p',0,g1+7+g2,0,W*1.2,wh*.3,D*1.2,'#a8472e');door(30,46);
          for(const sx of[-1,1])for(const sz of[-1,1])A('b',sx*(hw*.98+5),g1+7,sz*(hh*.98+5),4,g2*.3,4,'#4a3220') /* corner posts of the volada */
        }break;
        case 35:{const CR='#dccaa4',n=5;A('b',0,0,0,W,9,D,'#8d826b');
          for(const sz of[-1,1]){for(let q=0;q<=n;q++){const x=(q-n/2)*W/n,h=wh*(sz>0?.8+hr(q)*.2:.5+hr(q+5)*.5);A('b',x,9,sz*(hh-6),W/n*.3,h,12,CR);if(hr(q+9)>.55)A('b',x,9+h,sz*(hh-6),W/n*.34,6,13,'#c0ae88');if(q<n&&hr(q+sz*9+2)>.35)A('b',(q+.5-n/2)*W/n,9+wh*.62,sz*(hh-6),W/n*.72,wh*.09,12,CR)}}
          for(const sx of[-1,1]){A('b',sx*(hw-6),9,0,12,wh*.72,D*.55,CR);A('b',sx*(hw-6),9+wh*.72,-hh*.1,13,wh*.14,D*.2,'#c0ae88')}
          for(let q=0;q<4;q++)A('y',(q-1.5)*W*.22,9,hh+16,15,wh*(q%3===0?.9:.55+hr(q)*.35),15,'#e8dcc0'); /* the broken portico */
          A('b',-W*.17,9+wh*.9,hh+16,W*.34,9,17,'#e8dcc0');
          for(let q=0;q<6;q++)A('b',(hr(q+30)-.5)*W*.9,9+wh*(.1+hr(q+20)*.5),(hr(q+40)>.5?1:-1)*(hh-1),10,10+hr(q)*16,3,'#4f7a3a') /* creeping vines */
        }break;
        case 36:{const nh=wh*.5,CRM='#ece4cf',RED='#a8442e',BL='#7aa0c8';A('b',0,0,0,W,nh,D,CRM);A('g',0,nh,0,D*1.06,wh*.2,W*1.1,RED,1.5708);
          for(const sx of[-1,1]){const tx=sx*hw*.62,tz=hh-hw*.42;A('b',tx,0,tz,W*.28,wh*.76,W*.28,CRM);A('b',tx,wh*.76,tz,W*.34,6,W*.34,'#c9bfa5');A('b',tx,wh*.76+6,tz,W*.24,wh*.07,W*.24,BL);A('p',tx,wh*.83+6,tz,W*.3,wh*.2,W*.3,RED);A('b',tx,wh*1.03+6,tz,3,14,3,'#e8e4dc');A('b',tx,wh*1.03+11,tz,10,3,3,'#e8e4dc')}
          A('g',0,nh,hh-3,W*.5,wh*.12,10,CRM,0);A('b',0,0,hh+.8,W*.2,nh*.42,3,DARKC);A('b',0,nh*.62,hh+.8,W*.12,W*.12,3,BL);
          for(let q=0;q<4;q++)for(const sx of[-1,1])A('b',sx*(hw+.8),nh*.45,(q-1.5)*hh*.42,3,nh*.3,hh*.12,BL)
        }break;
        case 37:{const BR='#9a4a32',MT='#7d8791',cx=hw*.55,cz=-hh*.55;A('b',0,0,0,W,wh*.28,D,BR);A('g',0,wh*.28,0,al?W*1.04:D*1.04,wh*.1,al?D*1.1:W*1.1,MT,al?0:1.5708);
          A('h',cx,0,cz,W*.2,wh,W*.2,BR);for(let q=1;q<5;q++)A('y',cx,wh*q/5,cz,W*.24,5,W*.24,'#d9d2c0');A('y',cx,wh-4,cz,W*.28,9,W*.28,'#3a3330');
          for(let q=0;q<3;q++)A('o',cx+q*8,wh+8+q*34,cz,40+q*16,48,40+q*16,'#d6d2cc');
          for(const q of[-1,1])A('b',q*hw*.5,0,fx?0:fy*(hh+22),W*.26,16,D*.2,'#c4c36a'); /* piles of cane */
          A('b',-hw*.2,wh*.28,0,W*.5,6,10,'#6a665e');door(30,42);wins(wh*.17,3,'#3a3330')
        }break;
        case 38:{const COL=['#e63946','#2ec4b6','#ff9f1c','#7b2cbf','#06d6a0'],my=18+wh*.35;
          A('h',0,0,0,W*1.3,18,W*1.3,STONE);A('y',0,18,0,W*.6,wh*.35,W*.6,'#cfc6b2');
          for(const s of[-1,1]){const z=s*W*.1;A('b',0,my,z,W*1.05,W*1.1,W*.14,'#ffd23a');
            for(const e of[-1,1])A('b',e*W*.24,my+W*.66,z+s*W*.08,W*.17,W*.1,2,'#1a1a1a');
            A('b',0,my+W*.3,z+s*W*.08,W*.58,W*.07,2,'#b8202e');for(const e of[-1,1])A('b',e*W*.3,my+W*.37,z+s*W*.08,W*.08,W*.05,2,'#b8202e')}
          for(let q=-3;q<=3;q++)A('o',q*W*.15,my+W*1.0,0,W*.13,W*(.5+(3-Math.abs(q))*.07),W*.1,COL[(q+3)%5]) /* feathered crown */
        }break;
        case 39:{const WHT='#f1ecdf',DM='#9fb8c8';A('b',0,0,0,W*1.04,12,D*1.1,'#cfc8b8');A('b',0,12,0,W,wh*.5,D,WHT);A('b',0,12+wh*.5,0,W*1.02,8,D*1.02,'#d8d1c0');
          for(let q=0;q<6;q++)A('y',(q-2.5)*W*.12,12,hh+12,9,wh*.5,9,WHT);A('b',0,12+wh*.5,hh+12,W*.7,6,24,WHT);A('g',0,12+wh*.5+6,hh+12,W*.7,wh*.14,22,WHT,0);
          A('y',0,20+wh*.5,0,W*.34,wh*.12,W*.34,WHT);A('d',0,20+wh*.62,0,W*.34,wh*.3,W*.34,DM);A('y',0,20+wh*.9,0,W*.07,wh*.1,W*.07,WHT);A('c',0,20+wh,0,W*.06,wh*.1,W*.06,'#e3b559');
          for(let q=-3;q<=3;q++)if(q)A('b',q*W*.13,12+wh*.18,hh+.8,W*.05,wh*.22,2.5,'#6c8db0')
        }break;
        case 40:{const SG='#b8ae96',RT='#9a4a32';A('h',0,0,0,W*1.15,wh*.7,W*1.15,SG);A('y',0,wh*.7,0,W*1.25,10,W*1.25,'#8d826b');A('y',0,wh*.7+10,0,W*.9,wh*.16,W*.9,SG);
          for(let q=0;q<6;q++){const a=q*1.0472;A('b',Math.cos(a)*hw*.5,wh*(.22+(q%3)*.14),Math.sin(a)*hw*.5,4,16,4,DARKC);A('b',Math.cos(a+.52)*hw*.46,wh*.7+22,Math.sin(a+.52)*hw*.46,7,14,7,DARKC)}
          const top=wh*.86+10;A('c',0,top,0,W*1.05,hw*1.2,W*1.05,RT);A('y',0,top+hw*1.2-2,0,2,22,2,'#8d826b');A('b',5,top+hw*1.2+10,0,10,6,1.5,'#0038a8');A('b',5,top+hw*1.2+4,0,10,6,1.5,'#ce1126')
        }break;
        case 41:{A('c',0,0,0,W*1.0,wh*.64,W*1.0,'#4f7d3e');A('c',0,wh*.2,0,W*.76,wh*.52,W*.76,'#6b7a56');A('c',0,wh*.48,0,W*.5,wh*.4,W*.5,'#7d7870');A('c',0,wh*.76,0,W*.26,wh*.2,W*.26,'#5a5550');A('y',0,wh*.95,0,W*.2,8,W*.2,'#3a3532');
          for(let q=0;q<4;q++)A('o',q*10,wh+4+q*34,0,44+q*16,52,44+q*16,'#d6d2cc')
        }break;
        }
      }
      /* v5_264 SKIRTS: any part whose bottom is at ground level (oy < 24) and that reaches past the foundation (hw+3 / hh+3) gets its own stone column down to the lowest ground under it,
         so wide plinths, colonnade pillars, buttresses and tower feet never hang over a slope */
      if(![17].includes(k)){const sk=[];for(const q of out){const g0=q[0],ox=q[1],oy=q[2],oz=q[3],sx=q[4],sz=q[6];
        if(oy>=24||oy<=-fd+2||g0==='o'||g0==='g'&&oy>1||q[5]<=0)continue;
        const ex=Math.max(sx,sz)/2,inside=rd?Math.hypot(ox,oz)+ex<=hw+3.5:(Math.abs(ox)+sx/2<=hw+3.5&&Math.abs(oz)+sz/2<=hh+3.5);if(inside)continue;
        let lo=1e9;const rr=Math.max(ex,1);for(const[dx,dz]of[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]])lo=Math.min(lo,gh3(X+C+ox+dx*rr,Z+C+oz+dz*rr));
        const hgt=by+oy-(lo-4);if(hgt<2)continue;const round=g0==='y'||g0==='h'||g0==='c'||g0==='d';
        sk.push([round?'y':'b',ox,oy+1-hgt,oz,sx*(g0==='c'||g0==='d'||g0==='h'?.9:1),hgt,sz*(g0==='c'||g0==='d'||g0==='h'?.9:1),'#6e6a62',0])}
        for(const q of sk)out.push(q)}
      try{skinDetails(b,out,SKST,hr)}catch(e){console.warn('skin details',e)} /* v5_369 trim posts, cornice, windows with mullions, banners */
      for(const q of out){const a=q[0];bl.push([a,X+q[1],by+q[2],Z+q[3],q[4],q[5],q[6],q[7],q[8],skinRole(b,q[7],SKST),hr(77),by]);} /* + role, per-building seed, base height for the skin shader */
    });
    const cnt={};for(const q of bl)cnt[q[0]]=(cnt[q[0]]||0)+1;
    const IM={},du=new THREE.Object3D(),col=new THREE.Color(),idx={};
    const INF={}; /* v5_369 per-instance skin info (role, seed, base height) */
    for(const g in cnt){const ge=wcol(GE[g]);ge.setAttribute('aInfo',new THREE.InstancedBufferAttribute(new Float32Array(cnt[g]*3),3));INF[g]=ge.attributes.aInfo.array;IM[g]=new THREE.InstancedMesh(ge,skinMat(i,g==='g'),cnt[g]);idx[g]=0}
    for(const q of bl){const im=IM[q[0]],n=idx[q[0]]++;du.position.set(q[1],q[2],q[3]);du.scale.set(q[4],q[5],q[6]);du.rotation.set(0,q[8],0);du.updateMatrix();im.setMatrixAt(n,du.matrix);col.set(q[7]);im.setColorAt(n,col);const ia=INF[q[0]];ia[n*3]=q[9]||0;ia[n*3+1]=q[10]||0;ia[n*3+2]=q[11]||0}
    for(const g in IM){const im=IM[g];im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.frustumCulled=false;wg.add(im)}
  }
  T3.sc.add(wg);T3.fog=new THREE.Color(w.f[4]).multiplyScalar(.9);
  wg.traverse(o=>{if(o.parent===T3.hub)return;o.matrixAutoUpdate=false;o.updateMatrix()}); /* static: skip per-frame matrix work (hub animated parts stay live) */
}
function mkMon(m){
  const ti=Math.max(0,TYPES.indexOf(m.t)),g=AL3D.makeMonster(ti,m.col,m.boss,curWorld),by=g.userData.h+(m.boss?1.3:.8);
  const sp=c=>{const q=new THREE.Sprite(new THREE.SpriteMaterial({color:c,depthTest:false}));q.center.set(0,.5);g.add(q);return q},bg=sp('#000'),fg=sp('#d9503f');
  bg.position.set(-1.2,by,0);bg.scale.set(2.4,.28,1);fg.position.set(-1.2,by,0);fg.scale.set(2.4,.2,1);
  g.rotation.order='YXZ'; /* v5_380 tilt (x / z) in the monster's own frame, yaw on the outside, for the hit lean */
  const dm=g.userData.mat;g.userData.fg=fg;g.userData.bar=[bg,fg];g.userData.mat={dispose(){dm.dispose();bg.material.dispose();fg.material.dispose()}};
  return g}
function updMon(g,m){const u=g.userData,k=m.dead?Math.max(0,Math.min(1,m.dieT*2.5)):m.pend?Math.max(0,1-(m.pendT||0)/.35):1,s=m.r*(m.boss?1.15:1)*k+.01;
  let hr=0;if(m.hitT>0&&m.hitT0>0){const q=1-m.hitT/m.hitT0;hr=Math.sin(q*Math.PI)*(1-q*.3)*(m.hitK||1)*(m.boss?.45:1)} /* v5_380 hit reaction 0..~1.5: jolt away, squash, lean back */
  g.scale.set(s*(1+.1*hr),s*(m.dead?.4:1)*(1-.16*hr),s*(1+.1*hr));
  {const ho=hr*9*(m.hitDx!==undefined?1:0);g.position.set(m.x-C+(m.hitDx||0)*ho,gh3(m.x,m.y),m.y-C+(m.hitDy||0)*ho)}
  if(hr>0||u.hl){const hx=m.hitDx||0,hz=m.hitDy||0,ry=g.rotation.y,lz=hx*Math.sin(ry)+hz*Math.cos(ry),lx=hx*Math.cos(ry)-hz*Math.sin(ry),th=.26*hr;g.rotation.x=th*lz;g.rotation.z=-th*lx;u.hl=hr>0}
  const dx=P.x-m.x,dy=P.y-m.y;
  /* facing: a monster looks where it is walking (chasing, wandering or heading home), so it never walks backwards.
     Heading is sampled every few units of travel (smooth for server-interpolated monsters too); while standing next to
     the player in a fight it turns to face them. Models face +Z, so yaw = atan2(dx,dz). */
  if(!m.dead){
    if(u.px===undefined){u.px=m.x;u.py=m.y;u.hd=u.seed;u.lt=time;g.rotation.y=u.hd}
    const mx=m.x-u.px,my=m.y-u.py;
    if(mx*mx+my*my>=9){u.hd=Math.atan2(mx,my);u.px=m.x;u.py=m.y}
    let want=u.hd;
    if(m.state==='chase'&&Math.hypot(dx,dy)<m.r+P.r+40)want=Math.atan2(dx,dy);
    const dt=Math.max(0,Math.min(.1,time-u.lt));u.lt=time;
    let da=want-g.rotation.y;da=Math.atan2(Math.sin(da),Math.cos(da));
    g.rotation.y+=da*Math.min(1,dt*10);
  }else u.px=undefined;
  /* tight test: really off-screen -> hide the whole monster (zero draw calls, no per-mesh culling work) */
  const sc=Math.max(u.h,u.rig.sw||0)*s,gy=gh3(m.x,m.y);T3.sph.center.set(m.x-C,gy+u.h*s*.5,m.y-C);T3.sph.radius=sc*1.25+30;
  const inV=T3.frus.intersectsSphere(T3.sph);if(g.visible!==inV)g.visible=inV;
  /* wide test: also keep animating just outside the screen so nothing pops in mid-pose */
  if(!inV){T3.sph.radius=sc*1.25+30+150;if(!T3.frus.intersectsSphere(T3.sph))return}
  {const md=Math.hypot(dx,dy),al=T3.al|0;let ms=1;
    if(ALOD&&!u.boss){const am=PQ.lock?PQ.am:(LOW?2:1);ms=(md>420?Math.max(am,al?2:1):1)+(al>1?1:0)}   /* v5_331 far monsters pose every 2nd (3rd) frame on a weak device / slow frame; near ones and bosses every frame (the pose is a function of time, so nothing is missed) */
    if(ms<2||((T3.fr+((u.seed*977)|0))%ms)===0)AL3D.animMonster(g,m,time,md)}
  const f=m.hp/m.maxhp,v=!m.dead&&!m.pend&&f<.999;u.bar.forEach(b=>b.visible=v);u.fg.scale.x=2.4*Math.max(.001,f)}
/* v5_170 hide the ground rings (level aura + forge ring/band) of a 3D character while it is off the ground; restores them on landing */
function jumpRings(R,jz){
  if(jz>2){if(!R.jh){R.jh=1;R.jv=[R.ogl.visible,R.ogb.visible]}R.aura.visible=false;R.ogl.visible=false;R.ogb.visible=false}
  else if(R.jh){R.jh=0;R.ogl.visible=R.jv[0];R.ogb.visible=R.jv[1]}
}
function sync3(map,list,make,upd,vis){const fr=T3.fr;
  for(const o of list){if(vis&&!vis(o))continue;let m=map.get(o);if(!m){m=make(o);map.set(o,m);T3.sc.add(m)}m.userData.f=fr;upd(m,o)}
  for(const [o,m] of map)if(m.userData.f!==fr){T3.sc.remove(m);if(m.userData.mat)m.userData.mat.dispose();map.delete(o)}}
function proj3(x,y,h){const v=T3.v.set(x-C,gh3(x,y)+h,y-C).project(T3.cam);return v.z>1?null:{x:(v.x+1)/2*VW,y:(1-v.y)/2*VH}}
function pick3(e){   /* v5_312 the first point where the click ray meets the real terrain: march along the ray, then bisect (the old fixed-point refine could jump on slopes and near the horizon) */
  const r=cv.getBoundingClientRect(),v=T3.v.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1,.5).unproject(T3.cam),o=T3.cam.position;v.sub(o).normalize();
  if(v.y>=-.01)return null;
  const hh=t=>o.y+v.y*t-gh3(o.x+v.x*t+C,o.z+v.z*t+C);   /* > 0 = the ray is above the ground at distance t */
  let a=0,b=-1,up=hh(0)>0;
  for(let t=20;t<=6000;t+=t<800?20:60){const h=hh(t);if(h>0){up=true;a=t}else if(up){b=t;break}}
  if(b<0)return null;
  for(let k=0;k<10;k++){const m=(a+b)/2;if(hh(m)>0)a=m;else b=m}
  const t=(a+b)/2,x=o.x+v.x*t+C,y=o.z+v.z*t+C;
  return dist(x,y,P.x,P.y)>2600?null:{x,y}}   /* too far away = the horizon: the caller walks 600 units toward that direction instead */
/* v5_276 the ground direction (unit vector) of a click that hit the sky / horizon, or null */
function skyHeading(e){const r=cv.getBoundingClientRect(),v=T3.v.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1,.5).unproject(T3.cam),o=T3.cam.position;v.sub(o).normalize();
  const l=Math.hypot(v.x,v.z);return l>.05?{x:v.x/l,y:v.z/l}:null}
/* v5_173 extra 3D effects (web/fx3d.js): sky gradient dome, additive glow sprites, light pillars (the 2D 'beams' were missing in 3D mode).
   Self-contained: if anything in it throws, only this layer switches off (the game keeps running). Off switch: ?fx3=0 in the URL or localStorage woa_fx3='0'. */
const FXC={};
function fx3dFrame(dl){
  if(FXC.off||!window.FX3)return;
  try{FXC.T3=T3;FXC.THREE=THREE;FXC.P=P;FXC.C=C;FXC.gh3=gh3;FXC.dl=dl;FXC.time=time;FXC.projs=projs;FXC.mons=mons;FXC.items=items;FXC.ores=ores;FXC.beams=beams;FXC.blk=BLK_TR;FXC.fx=fx;FXC.LOW=LOW;FXC.PQ=PQ;FXC.world=curWorld;FXC.LK=LK;FX3.frame(FXC)}
  catch(e){FXC.off=true;console.warn('FX3 off:',e);try{FX3.dispose(FXC)}catch(_){}}
}
/* v5_327 skill cast effects (web/skillfx3d.js): spell sprites + slash meshes. Same safety as FX3: an error only switches this layer off. Off switch: ?skfx=0 or localStorage woa_skfx='0'. */
function skfxCast(o){try{if(window.SKFX)SKFX.cast(o)}catch(e){}}
function skfxFrame(){if(!window.SKFX)return;try{SKFX.frame({THREE,T3,C,gh3,LOW})}catch(e){console.warn('SKFX off:',e);try{SKFX.dispose()}catch(_){}window.SKFX=null}}
function render3D(){
  try{
    if(!T3.r)init3();
    {const nt=performance.now();if(T3.t0){const d=nt-T3.t0;if(d<250)T3.ft=T3.ft?T3.ft+(d-T3.ft)*.04:d}T3.t0=nt;
      if(LOW&&started&&nt>(T3.nx||0)){ /* adaptive resolution: step down when slow, step back up after 30 s without trouble */
        if(T3.ft>23&&T3.lv>0){T3.lv--;T3.nx=nt+3000;T3.bad=nt;T3.ft=16.7}
        else if(T3.ft<19&&T3.lv<(PQ.lock?PQ.lv:PRS.length-1)&&nt-(T3.bad||0)>30000){T3.lv++;T3.nx=nt+8000}
        else T3.nx=nt+1000}
      /* v5_331 animation LOD level from the measured frame time (T3.al 0 / 1 / 2): up at once when the frame takes > 26 ms (< 38 fps) or > 38 ms, back down one step after 8 s of calm. Works on every device, LOW or not. */
      {const wl=T3.ft>38?2:T3.ft>26?1:0,al=T3.al|0;if(wl>al){T3.al=wl;T3.alB=nt}else if(wl<al&&nt-(T3.alB||0)>8000){T3.al=al-1;T3.alB=nt}}}
    const want=prWant();
    if(T3.w!==VW||T3.h!==VH||T3.cpr!==want){T3.r.setPixelRatio(want);T3.cpr=want;T3.r.setSize(VW,VH,false);T3.cam.aspect=VW/VH;T3.cam.updateProjectionMatrix();T3.w=VW;T3.h=VH;$('g3').style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block'}
    $('g3').style.display='block';
    if(T3.built!==curWorld||T3.gen!==worldGen){rebuild3();T3.built=curWorld;T3.gen=worldGen}
    T3.fr++;const dl=daylight(),gy=gh3(P.x,P.y),tx=P.x-C,tz=P.y-C,z=T3.zoom,sh=shake*8;
    liquidFrame(dl);
    const sky=T3.skyC.copy(T3.fog).lerp(T3.skyB,dl*.35).multiplyScalar(.45+.55*dl);
    T3.sc.background=sky;T3.sc.fog.color.copy(sky);T3.amb.intensity=(.45+.4*dl)*LK;T3.sun.intensity=(.35+.75*dl)*LK;
    {const D=Math.hypot(380,320)*z,et=Math.max(camView.tilt,CAM_TILT_MIN),ct=Math.cos(et),st=Math.sin(et),ox=Math.sin(camView.yaw)*ct*D,oz=Math.cos(camView.yaw)*ct*D,ty=gy+24+(T3.cz=(T3.cz||0)+((P.jz||0)*.7-(T3.cz||0))*.12);
      /* v5_106 keep hills from hiding the character: lift the camera until the line from it to the player clears the terrain (rises at once, settles back slowly) */
      let lift=0;for(let k=1;k<=10;k++){const f=k/10,h=gh3(tx+ox*f+C,tz+oz*f+C)+22,ly=ty+st*D*f;if(h>ly){const need=(h-ly)/f;if(need>lift)lift=need}}
      const cl=gh3(tx+ox+C,tz+oz+C)+30-(ty+st*D);if(cl>lift)lift=cl;
      T3.lift=lift>(T3.lift||0)?lift:(T3.lift||0)+(lift-(T3.lift||0))*.06;
      T3.cam.position.set(tx+ox+(Math.random()-.5)*sh,ty+st*D+T3.lift,tz+oz)}T3.cam.lookAt(tx,gy+24+(T3.cz||0),tz);if(camView.tilt<CAM_TILT_MIN)T3.cam.rotateX(CAM_TILT_MIN-camView.tilt);T3.cam.updateMatrixWorld();T3.pm.multiplyMatrices(T3.cam.projectionMatrix,T3.cam.matrixWorldInverse);T3.frus.setFromProjectionMatrix(T3.pm);
    const pl=T3.pl;pl.position.set(tx,gy+(P.jz||0),tz);pl.rotation.y=smoothYaw(pl,Math.PI/2-P.face);pl.rotation.x=deadTilt(T3.rig,P.dead);if(T3.rig.skin!==SKW())AL3D.setSkin(T3.rig,SKW());P.ft=armorFireTier(P);AL3D.animPlayer(T3.rig,P,time,realmIdx());jumpRings(T3.rig,P.jz||0);AL3D.hubUpdate(T3.hub,time);npc3(time);petRender3();
    let rpl=NONE;
    if(MP&&NET.peers.size){const prg=LOW?800:1200,PMAX=LOW?PQ.peers:14;let nw=0;rpl=[];
      for(const q of NET.peers.values()){const had=T3.rp.has(q),e=prg+(had?150:0);if(Math.abs(q.x-P.x)>e||Math.abs(q.y-P.y)>e)continue;
        if(!had){if(nw>=1)continue;nw++}rpl.push(q)}
      if(rpl.length>PMAX){rpl.sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y));rpl.length=PMAX}}
    sync3(T3.rp,rpl,q=>{const R=AL3D.makePlayer(q.sk),g=R.root;g.userData.rig=R;g.userData.mat={dispose(){try{Object.values(R.m).forEach(x=>x.dispose&&x.dispose())}catch(e){}}};return g},
      (g,q)=>{const R=g.userData.rig;if(R.skin!==q.sk)AL3D.setSkin(R,q.sk);const gy=gh3(q.x,q.y)+(q.jz||0);g.position.set(q.x-C,gy,q.y-C);g.rotation.y=smoothYaw(g,Math.PI/2-q.face);g.rotation.x=deadTilt(R,q.dead);
      /* v5_331 other players: off screen = hidden (zero draw calls; the VRM meshes are not frustum culled), well off screen = not animated at all (as monsters do); the rest are posed at a stride that grows with distance, a slow device and a slow frame */
      T3.sph.center.set(q.x-C,gy+45,q.y-C);T3.sph.radius=110;const inV=T3.frus.intersectsSphere(T3.sph);if(g.visible!==inV)g.visible=inV;
      if(!inV){T3.sph.radius=260;if(!T3.frus.intersectsSphere(T3.sph))return}
      {const pd=Math.hypot(q.x-P.x,q.y-P.y),am=PQ.lock?PQ.am:(LOW?2:1);R.lodS=ALOD?Math.min(4,(am>1?(pd<260?am-1:am):1)+(pd>520?1:0)+(T3.al|0)):1}
      q.ft=armorFireTier(q);AL3D.animPlayer(R,q,time,Math.floor((q.lvl-1)/10));jumpRings(R,q.jz||0)},
      null);
    peerPets3(rpl===NONE?NONE:rpl); /* v5_201 other players' pets */
    {const rg=((LOW?650:900)+(LOW?200:300)*T3.zoom)*(PQ.lock?PQ.mon:1);sync3(T3.mp,mons,mkMon,updMon,m=>(!m.dead||m.dieT>0)&&Math.abs(m.x-P.x)<rg+(T3.mp.has(m)?150:0)&&Math.abs(m.y-P.y)<rg-100+(T3.mp.has(m)?150:0))}
    sync3(T3.or,ores,()=>AL3D.makeOre(),(q,o)=>q.position.set(o.x-C,gh3(o.x,o.y),o.y-C),o=>o.cd<=0&&Math.abs(o.x-P.x)<(LOW?900:1400)+(T3.or.has(o)?150:0)&&Math.abs(o.y-P.y)<(LOW?850:1300)+(T3.or.has(o)?150:0));
    sync3(T3.it,items,it=>AL3D.makeItem(it.k,it.slot,it.col),(q,it)=>{q.position.set(it.x-C,gh3(it.x,it.y)+14+Math.sin(it.t*5)*3,it.y-C);AL3D.animItem(q,it,time)});
    sync3(T3.pj,projs,p=>AL3D.makeProj(p.col),(q,p)=>{q.position.set(p.x-C,gh3(p.x,p.y)+22,p.y-C);q.rotation.y=Math.atan2(p.vx,p.vy);q.scale.setScalar(p.sc||1)});
    let n=0;for(const f of fx){if(n>=T3.rings.length||(PQ.lock&&n>=PQ.rings))break;const m=T3.rings[n++],k=Math.min(1,f.t/f.max),R=Math.max(1,f.r*(.3+.7*Math.min(1,k*1.4))),pa=m.geometry.attributes.position.array;m.visible=true;
      for(let j=0;j<=RSEG;j++){const an=j/RSEG*6.2831853,co=Math.cos(an),si=Math.sin(an),o=j*6;
        for(let e=0;e<2;e++){const rr=R*(e?1:.9),wx=f.x+co*rr,wy=f.y+si*rr;pa[o+e*3]=wx-C;pa[o+e*3+1]=gh3(wx,wy)+RING_LIFT;pa[o+e*3+2]=wy-C}}
      m.geometry.attributes.position.needsUpdate=true;m.material.color.set(f.col);m.material.opacity=1-k}
    for(;n<T3.rings.length;n++)T3.rings[n].visible=false;
    for(let i=0;i<T3.tl.length;i++){   /* v5_345 telegraph, v5_348 clamped to the ground + more transparent */
      const o=T3.tl[i],e=tele[i];o.d.visible=o.r.visible=false;if(!e)continue;
      if(o.e!==e){o.d.geometry.dispose();o.d.geometry=teleGeom(e,0);o.r.geometry.dispose();o.r.geometry=e.k==='c'?teleGeom(e,1):new THREE.BufferGeometry();o.e=e}
      const k=e.t/e.max,env=Math.min(1,(1-k)*5),fl=.5+.5*Math.sin(e.t*22),fa=env*(.15+.2*fl),ea=env*(.35+.25*fl),lt=.1+.3*fl,W=T3.tlw||(T3.tlw=new THREE.Color(1,1,1));
      o.d.visible=true;o.d.material.color.set('#ff2a1a').lerp(W,.12*fl);o.d.material.opacity=fa;
      if(e.k==='c'){o.r.visible=true;o.r.material.color.set('#ffffff');o.r.material.opacity=ea}
    }
    if(P.mv&&P.dead<=0){const d=T3.dest,k=(time*1.6)%1;d.visible=true;d.position.set(P.mv.x-C,gh3(P.mv.x,P.mv.y)+5,P.mv.y-C);d.scale.setScalar(16+k*22);d.material.opacity=.95-k*.7} else T3.dest.visible=false; /* v5_110 where you are walking to */
    const tg=P.target||P.sel;T3.sel.visible=!!(tg&&!tg.dead);if(T3.sel.visible){T3.sel.position.set(tg.x-C,gh3(tg.x,tg.y)+5,tg.y-C);T3.sel.scale.setScalar(tg.r+12);T3.sel.material.opacity=.8;const atk=!!(P.target&&!P.target.dead);if(T3.selAtk!==atk){T3.selAtk=atk;T3.sel.material.color.set(atk?'#ff3a2a':'#e3b559')}} /* v5_112 red ring while attacking, gold while only selected */
    const pa=T3.pp.geometry.attributes,np=Math.min(parts.length,LOW?(PQ.lock?PQ.parts:350):1200);
    for(let i=0;i<np;i++){const q=parts[i],k=1-q.life/q.max;pa.position.setXYZ(i,q.x-C,gh3(q.x,q.y)+14+k*26,q.y-C);let c=T3.cc[q.col];if(!c)c=T3.cc[q.col]=new THREE.Color(q.col);pa.color.setXYZ(i,c.r,c.g,c.b)}
    pa.position.needsUpdate=pa.color.needsUpdate=true;T3.pp.geometry.setDrawRange(0,np);
    fx3dFrame(dl);skfxFrame();
    T3.r.render(T3.sc,T3.cam);
    ctx.clearRect(-9,-9,VW+18,VH+18);ctx.textAlign='center';ctx.font='600 11px Figtree,system-ui,sans-serif';
    for(const m of mons){if(m.dead||!(m.boss||m===P.target||m===P.sel)||Math.hypot(m.x-P.x,m.y-P.y)>900)continue;const s=proj3(m.x,m.y,m.r*(m.boss?4.8:3.9)),t='Lv '+m.lvl+' '+m.name+' \u00b7 DEF '+effMonDef(m);if(!s)continue;ctx.fillStyle='#000';ctx.fillText(t,s.x+1,s.y+1);ctx.fillStyle=m.boss?'#e3b559':'#e8e0ca';ctx.fillText(t,s.x,s.y)}
    if(inTown()){const s=proj3(NPC.x,NPC.y,56);if(s){ctx.fillStyle='#000';ctx.fillText('Potion Merchant \u00b7 N',s.x+1,s.y+1);ctx.fillStyle='#e3b559';ctx.fillText('Potion Merchant \u00b7 N',s.x,s.y)}}
    qLabels3(); /* v5_384 quest NPC names + ! / ? marks */
    if(MP)for(const q of NET.peers.values()){if(Math.hypot(q.x-P.x,q.y-P.y)>1400)continue;const s=proj3(q.x,q.y,60);if(!s)continue;
      if(q.dead<=0){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(s.x-17,s.y+2,34,5);ctx.fillStyle=q.pvp?'#ff6a5a':'#5fd3a5';ctx.fillRect(s.x-17,s.y+2,34*clamp(q.hp/q.mh,0,1),5)}
      ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.fillStyle=q.pvp?'#ff8a7a':PARTY.ids.has(q.id)?'#8ff0b0':'#bfe3ff';ctx.fillText((q.pvp?'\u2694 ':'')+'Lv'+q.lvl+' '+q.name,s.x,s.y-3);if(q.bub)drawBubble(s.x,s.y-18,q)}
    if(P.bub){const s=proj3(P.x,P.y,60);if(s)drawBubble(s.x,s.y-6,P)}
    let lf='';for(const t of texts){const s=proj3(t.x,t.y,30);if(!s)continue;ctx.globalAlpha=Math.max(0,1-t.t);const nf='700 '+t.size+'px Figtree,system-ui,sans-serif';if(nf!==lf){ctx.font=nf;lf=nf}ctx.fillStyle='#000';ctx.fillText(t.txt,s.x+1,s.y+1);ctx.fillStyle=t.col;ctx.fillText(t.txt,s.x,s.y)}
    ctx.globalAlpha=1;
    if(P.dead>0){ctx.fillStyle='rgba(120,20,15,.35)';ctx.fillRect(0,0,VW,VH);ctx.fillStyle='#e8e0ca';ctx.font='400 34px "Marcellus SC",Georgia,serif';ctx.fillText('YOU HAVE FALLEN',VW/2,VH/2)}
    drawVitals();if(!LOW||T3.fr%(PQ.lock?PQ.mini:4)===0)drawMini();return true;
  }catch(e){console.error(e);MODE3D=false;$('g3').style.display='none';return false}
}
function toggle3D(){MODE3D=!MODE3D;try{localStorage.setItem('al3d',MODE3D?'1':'0')}catch(e){}if(!MODE3D)$('g3').style.display='none'}
$('bPvp').addEventListener('click',togglePvpPanel);$('bView').addEventListener('click',toggle3D);$('bSkin').addEventListener('click',cycleSkin);
cv.addEventListener('wheel',e=>{T3.zoom=clamp(T3.zoom*(e.deltaY>0?1.1:.9),ZOOM_MIN,2.2)},{passive:true});

/* ---------- lighting & atmosphere ---------- */
function drawMist(){
  const L=daylight();ctx.save();
  for(const m of mist){
    const wx=((m.x+time*m.sp)%(WORLD+800))-400,sx=wx-cam.x,sy=m.y-cam.y,w=m.s,h=m.s*.6;
    if(sx<-w||sy<-h||sx>VW+w||sy>VH+h)continue;
    ctx.globalAlpha=m.a*(.6+.4*L);ctx.drawImage(mistSpr,sx-w/2,sy-h/2,w,h);
  }
  ctx.restore();
}
function collectLights(){
  const out=[],ox=cam.x,oy=cam.y;
  const add=(x,y,r,col,s)=>{const sx=x-ox,sy=y-oy;if(sx<-r||sy<-r||sx>VW+r||sy>VH+r)return;out.push([sx,sy,r,col,s])};
  add(P.x,P.y,P.dead>0?40:190,'255,190,110',1);
  add(C,C,480,'255,170,90',.9);
  add(C-170,C+21,105,'255,120,50',.9);
  add(C+180,C+45,90,'255,170,200',.6);
  for(const o of ores)if(o.cd<=0)add(o.x,o.y,70,'110,230,245',.7);
  for(const m of mons){
    if(m.dead)continue;
    if(m.boss)add(m.x,m.y,130,'255,90,60',.7);
    else if(m.t===TYPES[4])add(m.x,m.y,60,'160,120,240',.6);
    else if(m.t===TYPES[3])add(m.x,m.y,50,'80,220,150',.5);
    else if(m.t===TYPES[5])add(m.x,m.y,70,'255,140,60',.6);
    else if(m.t===TYPES[6])add(m.x,m.y,60,'140,210,255',.6);
    else if(m.t===TYPES[7])add(m.x,m.y,80,'255,90,70',.6);
    else if(m.t===TYPES[8])add(m.x,m.y,80,'200,160,255',.7);
  }
  for(const p of projs)add(p.x,p.y,110*(p.sc||1),'180,220,255',.9);
  for(const f of fx)add(f.x,f.y,f.r*1.4,hexRgb(f.col),Math.max(0,1-f.t/f.max));
  for(const b of beams)add(b.x,b.y,200,'255,220,140',1-b.t/b.max);
  for(const it of items)it.k==='g'?add(it.x,it.y,70,'255,235,170',.8):add(it.x,it.y,34,it.k==='c'?'255,210,90':'120,230,245',.6);
  return out;
}
function drawLighting(){
  const L=daylight(),dark=1-L,a=.74*Math.pow(dark,1.15),ls=collectLights();
  if(a>.01){
    const w=Math.ceil(VW/2),h=Math.ceil(VH/2);
    if(lm.width!==w||lm.height!==h){lm.width=w;lm.height=h}
    lctx.globalCompositeOperation='source-over';lctx.clearRect(0,0,w,h);
    lctx.fillStyle='rgba(8,16,42,'+a+')';lctx.fillRect(0,0,w,h);
    lctx.globalCompositeOperation='destination-out';
    for(const l of ls){
      const x=l[0]/2,y=l[1]/2,r=l[2]/2,g=lctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(0,0,0,'+Math.min(1,l[4])+')');g.addColorStop(.55,'rgba(0,0,0,'+(l[4]*.4)+')');g.addColorStop(1,'rgba(0,0,0,0)');
      lctx.fillStyle=g;lctx.fillRect(x-r,y-r,r*2,r*2);
    }
    ctx.drawImage(lm,0,0,w,h,0,0,VW,VH);
  }
  const warm=Math.max(0,1-Math.abs(L-.5)*3.2)*.2;
  if(warm>.01){ctx.fillStyle='rgba(255,120,50,'+warm+')';ctx.fillRect(0,0,VW,VH)}
  ctx.save();ctx.globalCompositeOperation='lighter';const k=.3+.7*dark;
  for(const l of ls){
    const g=ctx.createRadialGradient(l[0],l[1],0,l[0],l[1],l[2]);
    g.addColorStop(0,'rgba('+l[3]+','+(.28*l[4]*k)+')');g.addColorStop(1,'rgba('+l[3]+',0)');
    ctx.fillStyle=g;ctx.fillRect(l[0]-l[2],l[1]-l[2],l[2]*2,l[2]*2);
  }
  ctx.restore();
}
function drawMotes(){
  const dark=1-daylight();ctx.save();ctx.globalCompositeOperation='lighter';
  for(const m of motes){
    const sx=((m.x*VW-cam.x*.35+Math.sin(time*m.sp+m.ph)*18)%VW+VW)%VW,sy=((m.y*VH-cam.y*.35+Math.cos(time*m.sp*.8+m.ph)*14)%VH+VH)%VH;
    const al=(.12+.75*dark)*(.5+.5*Math.sin(time*2+m.ph));
    const g=ctx.createRadialGradient(sx,sy,0,sx,sy,7);
    g.addColorStop(0,'rgba(220,245,140,'+al+')');g.addColorStop(1,'rgba(220,245,140,0)');
    ctx.fillStyle=g;ctx.fillRect(sx-7,sy-7,14,14);
  }
  ctx.restore();
}
function drawVitals(){
  const f=P.hp/maxHp();
  if(f<.35&&P.dead<=0){
    const a=(.35-f)/.35*(.35+.15*Math.sin(time*6));
    const g=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*.35,VW/2,VH/2,Math.max(VW,VH)*.7);
    g.addColorStop(0,'rgba(160,20,15,0)');g.addColorStop(1,'rgba(160,20,15,'+a+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
  }
}
/* v5_393 HUB NPCs AS VRM AVATARS: the Gatekeeper (QNPC 'ren'), the Smith (QNPC 'hua') and the Potion Merchant are drawn with the players' VRM bodies in their own
   simple outfits (web/NPC_*.vrm, made by tools/make_npc_outfits.py; model keys npc* in web/vrm3d.js). Each one is a normal player rig (AL3D.makePlayer) that stands still
   and plays the idle clips of web/anim3d.js; it turns to face you while you are near and talks (Idle_Talking_Loop) when you stand right next to it.
   The Gatekeeper and the Smith change name per world (qBase), so their body follows the name: NPC_FEM lists the female names (He / She outfit).
   Rig class bits = 7 (no class): setSkin loads no player model, no class extras (wisps, sparks, wolf), and anim3d uses the default class moves. */
const NPC_FEM=new Set(['Hua','Kessa','Lyra','Coralie','Sylva','Aela','Isolde','Ilys','Nyx','Mei','Ibra','Vey','Ashka']);
const npcFem=n=>NPC_FEM.has(String(n||'').split(' ').pop());
const NPC3=[
  {k:'ren',get x(){return QNPC[0].x},get y(){return QNPC[0].y},yaw:Math.PI/2,get key(){return npcFem(QNPC[0].n)?'npcGateShe':'npcGateHe'},rest:'fold',skin:1},   /* faces away from the gate, arms folded */
  {k:'hua',get x(){return QNPC[1].x},get y(){return QNPC[1].y},yaw:Math.PI,get key(){return npcFem(QNPC[1].n)?'npcSmithShe':'npcSmithHe'},rest:null,skin:2},     /* faces the plaza, beside the anvil */
  {k:'shop',get x(){return NPC.x},get y(){return NPC.y+21},yaw:-Math.PI/2,key:'npcMerchHe',rest:null,skin:0}];                                             /* behind the counter, facing the customers */
function npc3(time){
  if(!window.VRM3D)return;
  if(!T3.npc){T3.npc=NPC3.map((d,i)=>{const R=AL3D.makePlayer((7<<21)|(d.skin&63));R.root.visible=false;T3.sc.add(R.root);
    return {d,R,yw:d.yaw,emId:0,emN:'',P:{mvAmt:0,anim:0,swing:0,cast:0,wlv:0,alv:0,ft:0,hurt:0,bfT:0,sh:0,dead:0,dg:0,emo:null}}})}
  const town=Math.abs(P.x-C)<TOWN+1300&&Math.abs(P.y-C)<TOWN+1300;   /* the hub stands in every world: drawn while it can be on screen (not only while you are inside it) */
  for(const o of T3.npc){
    const d=o.d,R=o.R,g=R.root;
    if(!town){if(g.visible)g.visible=false;continue}
    const key=d.key;if(R.npcKey!==key){R.npcKey=key;VRM3D.sync(R,key)}
    const gy=gh3(d.x,d.y);g.position.set(d.x-C,gy,d.y-C);
    T3.sph.center.set(d.x-C,gy+30,d.y-C);T3.sph.radius=70;const inV=T3.frus.intersectsSphere(T3.sph);if(g.visible!==inV)g.visible=inV;
    if(!inV)continue;
    /* turn: toward you while you are within 260, else back to its own direction (slow, ~0.5 s) */
    const pd=dist(P.x,P.y,d.x,d.y),near=pd<260&&!(P.dead>0),tg=near?Math.atan2(P.y-d.y,P.x-d.x):d.yaw;
    let da=tg-o.yw;da=Math.atan2(Math.sin(da),Math.cos(da));o.yw+=da*Math.min(1,(R.dtA||.016)*5);g.rotation.y=Math.PI/2-o.yw;
    /* loop: talks when you stand next to it, otherwise its resting loop (or the plain idle with the occasional fidget) */
    const want=pd<150?'talk':(d.rest||'');
    if(want!==o.emN){o.emN=want;o.P.emo={n:want||null,id:++o.emId}}
    AL3D.animPlayer(R,o.P,time,0);
  }
}
/* v5_275 SMOOTH TURNING: the character (yours and other players') turns toward its facing over ~0.15 s by the shortest way round instead of snapping. Only the 3D model is smoothed; P.face (aiming, attacks) stays instant. */
function smoothYaw(o,tg){const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-(o._yt||now))/1000));o._yt=now;
  if(o._yw===undefined||!isFinite(o._yw)){o._yw=tg;return tg}
  let da=tg-o._yw;da=Math.atan2(Math.sin(da),Math.cos(da));
  o._yw+=da*(1-Math.exp(-dt*18));return o._yw}
/* v5_369 BUILDING SKINS (3D view only).
   Every building part used to be one flat colour. Now each part knows its ROLE (wall / roof / trim / accent / stone / door / window / cloth) and the material
   shader paints a pattern on it, chosen by the CULTURE of the world (Ashen Reach = lacquered panels + curved tiles, Dragonbone = bone ribs, Voidmaw = obsidian plates ...).
   The shader also adds moss (low on walls, on top faces), cracks, weathering streaks, and fades the pattern out with distance so far buildings do not shimmer.
   Extra geometry (skinDetails): corner trim posts, a cornice, window frames with mullions on the side and back faces, and banners beside the door.
   Everything is code-made (no image files) and still drawn with 9 instanced meshes. */
const SK_STONE='#76706a',SK_DARK='#1d150f',SK_LIT='#ffd78a',SK_SKIRT='#6e6a62',SK_WELL='#6b6f7a',SK_GLASS='#27384a';
/* wall pattern: 0 plaster 1 brick 2 stone blocks 3 planks 4 glass panels 5 obsidian plates 6 bone ribs 7 riveted metal 8 sandstone courses 9 lacquer panels
   roof pattern: 0 shingle 1 curved tiles 2 thatch 3 standing-seam metal 4 scales 5 glass facets
   moss / crack: 0..1 amounts; bn = banner colour ('' = no banners) */
const SKIN_CUL=[
 {w:8,r:0,moss:.18,crack:.9,bn:''},          /* 0  Arena: ruined sandstone */
 {w:9,r:1,moss:.10,crack:.10,bn:'#b83227'},  /* 1  Ashen Reach: lacquered pagodas */
 {w:2,r:3,moss:0,crack:.45,bn:'#9a1a1a'},    /* 2  Crimson Dominion: war forts */
 {w:4,r:5,moss:0,crack:0,bn:'#5a62d0'},      /* 3  Starfall */
 {w:7,r:3,moss:0,crack:.5,bn:'#d9661a'},     /* 4  Ember Throne: smelters */
 {w:2,r:1,moss:0,crack:0,bn:'#e8c46a'},      /* 5  Heavenfall: marble sky temples */
 {w:3,r:4,moss:.38,crack:.05,bn:'#2a9cb0'},  /* 6  Tideglass: stilt harbour */
 {w:3,r:2,moss:.65,crack:.05,bn:'#7ab030'},  /* 7  Verdant */
 {w:7,r:3,moss:0,crack:.15,bn:'#9aa8c8'},    /* 8  Stormcrown */
 {w:2,r:4,moss:.12,crack:.75,bn:'#8a1a28'},  /* 9  Bloodmoon: cathedrals, ruins */
 {w:8,r:1,moss:0,crack:.28,bn:'#f0b830'},    /* 10 Sunforged */
 {w:4,r:5,moss:0,crack:0,bn:'#b49ae0'},      /* 11 Mirrorveil */
 {w:5,r:4,moss:0,crack:.3,bn:'#7a3ad0'},     /* 12 Voidmaw: obsidian */
 {w:6,r:4,moss:.05,crack:.38,bn:'#c8b878'},  /* 13 Dragonbone */
 {w:1,r:1,moss:0,crack:.12,bn:'#d09a30'},    /* 14 Chronos: clockwork */
 {w:2,r:5,moss:0,crack:.05,bn:'#f0e090'}];   /* 15 Heaven-Sundering */
const skinCul=i=>SKIN_CUL[i===ARENA?0:Math.max(1,Math.min(15,i))]; /* same mapping as genVillages: CUL[arena?0:min(i,15)] */
/* which role a part has, from its colour (the building code already uses fixed colours for each kind of part) */
function skinRole(b,c,st){
  if(c===b.wc)return 1;if(c===b.rc)return 2;if(c===b.tc)return 3;if(c===b.ac)return 4;
  if(c===SK_STONE||c===SK_SKIRT||c===SK_WELL)return 5;if(c===SK_DARK)return 6;if(c===SK_LIT||c===SK_GLASS)return 7;
  if(st&&st.bn&&c===st.bn)return 8;return 0}
/* extra parts: trim posts, cornice, windows with mullions, banners. out = the part list of one building ([g,ox,oy,oz,sx,sy,sz,colour,ry]) */
function skinDetails(b,out,st,hr){
  const hw=b.hw,hh=b.hh,W=hw*2,D=hh*2,fx=b.fx,fy=b.fy;
  const body=out.find(q=>q[0]==='b'&&q[2]===0&&Math.abs(q[1])<.5&&Math.abs(q[3])<.5&&Math.abs(q[4]-W)<1&&Math.abs(q[6]-D)<1&&q[7]===b.wc);
  if(!body||b.rd)return;
  const H=body[5];if(H<50||W<46||D<46)return;
  const A=(ox,oy,oz,sx,sy,sz,c)=>out.push(['b',ox,oy,oz,sx,sy,sz,c,0]);
  /* corner posts + cornice (timber / stone frame) */
  for(const sx of[-1,1])for(const sz of[-1,1])A(sx*hw,0,sz*hh,8,H,8,b.tc);
  A(0,H-6,0,W+6,6,D+6,b.tc);
  /* a panel on a face: face = [axis, sign]; t = offset along it, oy = height, w/h = size, depth d */
  const P=(face,t,oy,w,h,c,d)=>{const off=(face[0]==='x'?hw:hh)+(d||.8);
    if(face[0]==='x')out.push(['b',face[1]*off,oy,t,3,h,w,c,0]);else out.push(['b',t,oy,face[1]*off,w,h,3,c,0])};
  const frontAxis=fx?'x':'z',frontSign=fx?fx:fy;
  const faces=[];
  if(fx){faces.push(['x',-fx],['z',1],['z',-1])}else{faces.push(['z',-fy],['x',1],['x',-1])}
  const rows=H>=110&&!LOW?[H*.36,H*.7]:[H*.55];
  let wi=0;
  for(const f of faces){
    const len=f[0]==='x'?D:W,n=Math.max(1,Math.min(4,Math.floor(len/42)));
    for(const oy of rows)for(let q=0;q<n;q++){
      const t=(q-(n-1)/2)*(len*.78/Math.max(1,n-1+.35)),w=12,h=15;
      P(f,t,oy,w+5,h+5,b.tc,.5);                                  /* frame */
      P(f,t,oy+2.5,w,h,hr(wi++)<.34?SK_LIT:SK_GLASS,1.3);          /* pane: some lit, some dark glass */
      if(!LOW){P(f,t,oy+2.5,1.8,h,b.tc,2.2);P(f,t,oy+2.5+h/2-.9,w,1.8,b.tc,2.2)} /* mullions (cross) */
    }}
  /* banners hanging beside the door */
  if(st.bn){
    const fw=frontAxis==='x'?D:W;
    if(fw>=70){
      const bh=Math.min(H*.5,74);
      for(const s of[-1,1]){const t=s*fw*.36,F=[frontAxis,frontSign];
        P(F,t,H*.3,11,bh,st.bn,1.8);          /* cloth */
        P(F,t,H*.3+bh,16,3.5,b.tc,2.2)}       /* hanging bar */
    }}
}
/* the material: three's Lambert material + a procedural pattern injected into its shaders */
function skinMat(i,double){
  const st=skinCul(i);
  const m=new THREE.MeshLambertMaterial({vertexColors:true,side:double?THREE.DoubleSide:THREE.FrontSide});
  m.onBeforeCompile=sh=>{
    sh.uniforms.uWall={value:st.w};sh.uniforms.uRoof={value:st.r};sh.uniforms.uMoss={value:st.moss};sh.uniforms.uCrack={value:st.crack};sh.uniforms.uLow={value:LOW?1:0};
    sh.vertexShader=sh.vertexShader
      .replace('void main() {','attribute vec3 aInfo;\nvarying vec3 vWP;\nvarying vec3 vWN;\nvarying vec3 vInfo;\nvoid main() {')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        vec4 skWP4=vec4(transformed,1.0);
        mat3 skM=mat3(modelMatrix);
        #ifdef USE_INSTANCING
          skWP4=instanceMatrix*skWP4;
          skM=skM*mat3(instanceMatrix);
        #endif
        vWP=(modelMatrix*skWP4).xyz;
        vWN=normalize(skM*objectNormal);
        vInfo=aInfo;`);
    sh.fragmentShader=sh.fragmentShader
      .replace('void main() {',SKIN_GLSL+'\nvoid main() {')
      .replace('#include <color_fragment>',`#include <color_fragment>
        diffuseColor.rgb=skinColor(diffuseColor.rgb);`);
  };
  m.customProgramCacheKey=()=>'skin3d_v1';
  return m}
const SKIN_GLSL=`
uniform float uWall;
uniform float uRoof;
uniform float uMoss;
uniform float uCrack;
uniform float uLow;
varying vec3 vWP;
varying vec3 vWN;
varying vec3 vInfo;
float skH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float skN(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(skH(i),skH(i+vec2(1.0,0.0)),f.x),mix(skH(i+vec2(0.0,1.0)),skH(i+vec2(1.0,1.0)),f.x),f.y);}
float skBrick(vec2 uv,vec2 sz,float seed,float contrast){
  vec2 q=uv/sz;float row=floor(q.y);q.x+=mod(row,2.0)*0.5;
  vec2 id=vec2(floor(q.x),row);vec2 f=fract(q);
  float m=min(min(f.x,1.0-f.x)*sz.x,min(f.y,1.0-f.y)*sz.y);
  float mortar=smoothstep(0.3,1.3,m);
  float tone=1.0-contrast+contrast*2.0*skH(id+seed);
  return mix(0.5,tone,mortar);}
float skWall(float pat,vec2 uv,float seed){
  if(pat<0.5){return 0.92+0.16*skN(uv*0.15+seed);}
  else if(pat<1.5){return skBrick(uv,vec2(14.0,7.0),seed,0.16);}
  else if(pat<2.5){return skBrick(uv,vec2(26.0,13.0),seed,0.13)*(0.94+0.1*skN(uv*0.4));}
  else if(pat<3.5){
    float b=uv.x/9.0;float id=floor(b);float f=fract(b);
    float seam=smoothstep(0.0,0.07,min(f,1.0-f));
    float grain=0.88+0.2*skN(vec2(uv.x*0.9+id*7.0,uv.y*0.06+seed));
    return mix(0.55,grain*(0.92+0.12*skH(vec2(id,seed))),seam);}
  else if(pat<4.5){
    vec2 q=uv/vec2(20.0,26.0);vec2 f=fract(q);
    float fr=min(min(f.x,1.0-f.x)*20.0,min(f.y,1.0-f.y)*26.0);
    float frame=smoothstep(0.5,1.6,fr);vec2 id=floor(q);
    float g=0.85+0.3*skH(id+seed)+0.12*f.y;
    return mix(0.45,g,frame);}
  else if(pat<5.5){
    float p=skBrick(uv,vec2(30.0,22.0),seed,0.10);
    float vein=1.0-smoothstep(0.0,0.03,abs(skN(uv*0.06+seed*5.0)-0.5));
    return p*(0.85+0.1*skN(uv*0.3))+vein*0.9;}
  else if(pat<6.5){return 0.8+0.15*sin(uv.y*0.5)+0.2*skN(vec2(uv.x*0.08,uv.y*0.2)+seed);}
  else if(pat<7.5){
    vec2 sz=vec2(36.0,24.0);vec2 q=uv/sz;vec2 f=fract(q);vec2 id=floor(q);
    float e=min(min(f.x,1.0-f.x)*sz.x,min(f.y,1.0-f.y)*sz.y);
    float seam=smoothstep(0.3,1.1,e);
    vec2 c=min(f,1.0-f)*sz;float rivet=1.0-smoothstep(1.0,2.0,length(c-vec2(4.0)));
    float tone=0.9+0.2*skH(id+seed);
    return mix(0.5,tone,seam)+rivet*0.25;}
  else if(pat<8.5){return skBrick(uv,vec2(34.0,15.0),seed,0.10)*(0.92+0.14*skN(uv*vec2(0.12,0.5)+seed));}
  else{
    vec2 q=uv/vec2(42.0,60.0);vec2 f=fract(q);
    float fr=min(min(f.x,1.0-f.x)*42.0,min(f.y,1.0-f.y)*60.0);
    float frame=smoothstep(0.8,3.0,fr);
    float sheen=0.9+0.25*sin(uv.y*0.12+skN(uv*0.1)*3.0);
    return mix(0.55,sheen,frame);}
}
float skRoof(float pat,vec2 uv,float seed){
  if(pat<0.5){
    float row=floor(uv.y/6.0);float x=uv.x/10.0+mod(row,2.0)*0.5;float id=floor(x);float fy=fract(uv.y/6.0);
    float shade=0.7+0.4*smoothstep(0.0,0.5,fy);
    float edge=mix(0.7,1.0,smoothstep(0.0,0.08,min(fract(x),1.0-fract(x))));
    return shade*(0.85+0.3*skH(vec2(id,row)+seed))*edge;}
  else if(pat<1.5){
    float row=floor(uv.y/9.0);float x=uv.x/12.0+mod(row,2.0)*0.5;float f=fract(x);
    float curve=0.78+0.32*sin(f*3.14159);float fy=fract(uv.y/9.0);
    float shade=0.72+0.35*smoothstep(0.0,0.55,fy);
    return curve*shade*(0.92+0.16*skH(vec2(floor(x),row)+seed));}
  else if(pat<2.5){return 0.78+0.3*skN(vec2(uv.x*1.2,uv.y*0.15)+seed)+0.12*skN(vec2(uv.x*3.5,uv.y*0.4));}
  else if(pat<3.5){
    float f=fract(uv.x/15.0);float d=min(f,1.0-f)*15.0;float seam=smoothstep(0.2,1.2,d);
    return mix(0.5,0.9+0.2*skN(vec2(uv.x*0.1,uv.y*0.03)+seed),seam);}
  else if(pat<4.5){
    vec2 q=vec2(uv.x/12.0,uv.y/8.0);float row=floor(q.y);q.x+=mod(row,2.0)*0.5;vec2 f=fract(q);
    float rim=smoothstep(0.0,0.4,f.y);
    return (0.65+0.4*rim)*(0.8+0.2*sin(f.x*3.14159))*(0.88+0.24*skH(vec2(floor(q.x),row)+seed));}
  else{
    vec2 q=uv/18.0;vec2 id=floor(q);vec2 f=fract(q);float diag=step(f.x,f.y);
    return 0.72+0.5*skH(id+diag*17.0+seed);}
}
vec3 skinColor(vec3 base){
  float role=vInfo.x;float seed=vInfo.y*40.0;float baseY=vInfo.z;
  vec3 n=normalize(vWN);float aY=abs(n.y);
  vec2 uv;
  if(aY>0.9){uv=vWP.xz;}
  else if(aY<0.4){uv=(abs(n.x)>abs(n.z))?vec2(vWP.z,vWP.y):vec2(vWP.x,vWP.y);}
  else{vec2 td=normalize(vec2(n.z,-n.x)+vec2(0.0001));uv=vec2(dot(vWP.xz,td),vWP.y/max(sqrt(1.0-n.y*n.y),0.3));}
  float pat=1.0;
  if(role>0.5&&role<1.5){pat=skWall(uWall,uv,seed);}
  else if(role>1.5&&role<2.5){pat=skRoof(uRoof,uv,seed);}
  else if(role>2.5&&role<3.5){pat=0.8+0.28*skN(vec2(uv.x*1.2,uv.y*0.05)+seed)+0.1*skN(vec2(uv.x*0.1,uv.y*0.9));}
  else if(role>3.5&&role<4.5){pat=0.92+0.2*skN(uv*0.3+seed)+0.1*sin(uv.y*0.4+uv.x*0.1);}
  else if(role>4.5&&role<5.5){pat=skBrick(uv,vec2(30.0,16.0),seed,0.14)*(0.9+0.2*skN(uv*0.25));}
  else if(role>5.5&&role<6.5){float bands=smoothstep(0.0,0.8,abs(fract(uv.y/14.0)-0.5)*14.0-5.0);pat=skWall(3.0,uv,seed)*mix(0.55,1.0,bands);}
  else if(role>6.5&&role<7.5){pat=0.9+0.2*skN(uv*0.3+seed);}
  else if(role>7.5){pat=0.84+0.16*sin(uv.x*3.0)*sin(uv.y*3.0)+0.08*skN(uv*0.4);}
  else{pat=0.95+0.1*skN(uv*0.2);}
  float dist=length(cameraPosition-vWP);
  pat=mix(pat,1.0,smoothstep(1000.0,2400.0,dist));
  vec3 col=base*pat;
  bool stoney=(role>0.5&&role<2.5)||(role>4.5&&role<5.5);
  if(stoney){
    float low=1.0-smoothstep(0.0,110.0,vWP.y-baseY);
    float topf=smoothstep(0.55,0.95,n.y);
    float mn=skN(uv*0.08+seed*3.0)*0.65+skN(uv*0.31+seed)*0.35;
    float moss=uMoss*(low*0.9+topf*0.55)*smoothstep(0.42,0.68,mn);
    if(uLow<0.5&&role<2.5&&role>0.5){
      float cr=(1.0-smoothstep(0.0,0.03,abs(skN(uv*vec2(0.035,0.03)+seed*2.0)-0.5)))*uCrack;
      col*=1.0-0.55*cr;
      col*=1.0-0.18*uCrack*skN(vec2(uv.x*0.35,uv.y*0.015)+seed);
    }
    vec3 mc=vec3(0.27,0.44,0.18)*(0.75+0.5*skN(uv*0.5));
    col=mix(col,mc,clamp(moss,0.0,0.85)*(1.0-smoothstep(1000.0,2400.0,dist)*0.5));
  }
  return col;
}
`;
/* ---------- HUD ---------- */
const el={hp:$('hp'),qi:$('qi'),xp:$('xp'),tg:$('tg'),tgHp:$('tgHp')};
const power=()=>Math.round(atkVal()*6+defVal()*4+maxHp()*.25);
const kfmt=n=>n>=1e6?(n/1e6).toFixed(1)+'M':n>=1e4?(n/1e3).toFixed(1)+'K':String(n);
const pad2=n=>(n<10?'0':'')+n;
/* v5_143 buff tooltip: hover (PC) or tap (phone) a buff icon to see its name, description and time left. The panel follows the live buff data, so the numbers
   keep counting down while you hold the mouse still. */
let bfTipName='',bfTipEl=null,bfTipHide=0;
function bfTipBox(){if(!bfTipEl){bfTipEl=document.createElement('div');bfTipEl.id='bftip';bfTipEl.hidden=true;($('hud')||document.body).appendChild(bfTipEl)}return bfTipEl}
function bfTipFill(b){const e=bfTipBox();e.innerHTML='';const n=document.createElement('b');n.textContent=b[3];e.appendChild(n);const d=document.createElement('small');d.textContent=b[4];e.appendChild(d);if(b[5]>0){const t=document.createElement('small');t.textContent=b[5]+' s left';e.appendChild(t)}}
function bfTipPlace(x,y){const e=bfTipBox(),w=e.offsetWidth,h=e.offsetHeight;e.style.left=Math.max(4,Math.min(innerWidth-w-4,x+14))+'px';e.style.top=Math.max(4,Math.min(innerHeight-h-4,y+18))+'px'}
function bfTipShow(name,x,y){bfTipName=name;const b=(window.BUFF_NOW||[]).find(z=>z[3]===name);if(!b)return bfTipOff();bfTipFill(b);bfTipBox().hidden=false;bfTipPlace(x,y)}
function bfTipOff(){bfTipName='';clearTimeout(bfTipHide);if(bfTipEl)bfTipEl.hidden=true}
function bfTipRefresh(bs){window.BUFF_NOW=bs;if(!bfTipName)return;const b=bs.find(z=>z[3]===bfTipName);if(!b)return bfTipOff();bfTipFill(b)}
(function(){const bx=$('buffs');if(!bx)return;
  /* v5_164 pointer events only: mouse = hover as before; touch / pen = tap a buff to open its tooltip, tap it again or anywhere else to close. (The old mouseover + click pair fired together on phones: the emulated mouseover opened the tip and the click closed it at once.) */
  const at=e=>{const t=e.target.closest&&e.target.closest('.bf');return t&&bx.contains(t)?t:null};
  const near=t=>{const r=t.getBoundingClientRect();bfTipBox().hidden=false;bfTipPlace(r.left,r.bottom)};
  bx.addEventListener('pointerover',e=>{if(e.pointerType!=='mouse')return;const t=at(e);if(t)bfTipShow(t.dataset.n,e.clientX,e.clientY)});
  bx.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&bfTipName&&at(e))bfTipPlace(e.clientX,e.clientY)});
  bx.addEventListener('pointerout',e=>{if(e.pointerType!=='mouse')return;const r=e.relatedTarget;if(!at(e)||!bx.contains(r)||!(r.closest&&r.closest('.bf')))bfTipOff()});
  bx.addEventListener('pointerup',e=>{if(e.pointerType==='mouse')return;const t=at(e);if(!t)return;e.stopPropagation();
    if(bfTipName===t.dataset.n){bfTipOff();return}
    bfTipShow(t.dataset.n,0,0);if(bfTipName){near(t);clearTimeout(bfTipHide);bfTipHide=setTimeout(bfTipOff,4000)}});
  document.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'&&bfTipName&&!(e.target.closest&&e.target.closest('#buffs')))bfTipOff()},true);
})();
let buffKey='',zoneKey='',lastPing='';
const st=(e,t)=>{t=''+t;if(e.textContent!==t)e.textContent=t},sw=(e,v)=>{v=''+v;if(e.style.width!==v)e.style.width=v},sh=(e,v)=>{v=''+v;if(e.style.height!==v)e.style.height=v};
function hud(){
  const mh=maxHp(),mq=maxQi();
  sw(el.hp.firstElementChild,(P.hp/mh*100)+'%');st(el.hp.lastElementChild,Math.ceil(P.hp).toLocaleString()+' / '+mh.toLocaleString());
  sw(el.qi.firstElementChild,(P.qi/mq*100)+'%');st(el.qi.lastElementChild,Math.floor(P.qi).toLocaleString()+' / '+mq.toLocaleString());
  const xpp=P.lvl>=MAXLV?100:P.exp/expNext()*100;
  sw(el.xp.firstElementChild,xpp+'%');
  st($('xpt'),'EXP '+(P.lvl>=MAXLV?'MAX':xpp.toFixed(4)+'%'));
  st($('lv'),'Lv. '+P.lvl);st($('realm'),realmName(realmIdx()));st($('pw'),power().toLocaleString());
  st($('sAtk'),atkVal());st($('sDef'),defVal());st($('sCrit'),Math.round(critChance()*100)+'%');
  statsUpdate();
  st($('coins'),P.coins.toLocaleString());st($('gold'),P.gold.toLocaleString());st($('ore'),P.ore);st($('oreN'),P.ore);
  st($('partyN'),MP?NET.peers.size+1:1);
  const d=new Date();st($('clk'),pad2(d.getHours())+':'+pad2(d.getMinutes()));st($('ign'),AUTH.ign||'');
  /* connection / ping */
  let nt='offline',nc='net off';
  if(NET.joined){if(NET.ping===undefined){nt='online';nc='net'}else{nt=NET.ping+' ms';nc='net'+(NET.ping>250?' bad':NET.ping>100?' mid':'')}}
  if(nt!==lastPing){lastPing=nt;st($('ping'),nt);$('net').className=nc}
  /* target frame */
  const t=started?(P.target&&!P.target.dead?P.target:(P.sel&&!P.sel.dead?P.sel:null)):null;
  el.tg.hidden=!t;
  if(t){
    const tmx=t.isPl?t.mh:t.maxhp;
    st($('tgLv'),'Lv. '+t.lvl);st($('tgNm'),t.name);st($('tgDef'),t.isPl?'':'DEF '+effMonDef(t));
    st($('tgRank'),t.isPl?'Player':t.boss?'Boss':'Common');$('tgRank').className=t.isPl?'pvp':t.boss?'boss mon':'mon';$('tgRank').title=t.isPl?'Click to view '+t.name+'\u2019s equipment':'Click to view monster stats';
    sw(el.tgHp.firstElementChild,Math.max(0,t.hp/tmx*100)+'%');st(el.tgHp.lastElementChild,Math.max(0,Math.ceil(t.hp)).toLocaleString()+' / '+tmx.toLocaleString());
  }
  tgActRender(t&&t.isPl&&NET.peers.has(t.id)?t:null);
  if(MG.m)mgRender();
  /* zone strip + banner */
  const full=zoneName(),base=full.split(' \u00b7 ')[0],safe=inTown();
  {const pv=!safe&&(PVPLVL>0||curWorld===ARENA);st($('znTag'),safe?'Safe':pv?'PvP \u00b7 '+PVP_NAMES[PVPLVL]:'Danger');$('znTag').className=safe?'safe':pv?'pvp':'';pvpUI()}
  st($('znTxt'),base);st($('znCh'),'World '+curWorld);$('znCh').title=W[curWorld].n;
  const zk=curWorld+':'+base;
  if(zk!==zoneKey){const first=!zoneKey;zoneKey=zk;if(started&&!first){const b=$('banner');b.innerHTML='';b.appendChild(document.createTextNode(base));const sm=document.createElement('small');sm.textContent=W[curWorld].n;b.appendChild(sm);b.style.animation='none';void b.offsetWidth;b.style.animation=''}}
  /* buffs */
  const bs=[];
  if(P.bfT>0)bs.push(['\u25b2',fmtT(P.bfT),'#ffd36b','ATK Boost','+'+Math.round(P.bf*100)+'% ATK.',fmtT(P.bfT)]);
  if(P.vlT>0)bs.push(['\u2601',fmtT(P.vlT),'#b79cff','Haste','+35% move speed (Smoke Veil also adds an ATK boost).',fmtT(P.vlT)]);
  if(P.drT>0)bs.push(['\u26e8',fmtT(P.drT),'#ffb070','Damage Reduction','Takes '+Math.round(P.dr*100)+'% less damage from hits.',fmtT(P.drT)]);
  if(P.ceT>0)bs.push(['\u25ce',fmtT(P.ceT),'#ffe27a','Eagle Eye','+25% crit chance.',fmtT(P.ceT)]);
  if(P.lsT>0)bs.push(['\u2665',fmtT(P.lsT),'#ff7a9a','Lifesteal','Heals you for '+Math.round((P.ls||.1)*100)+'% of the damage you deal (max 5% HP per hit).',fmtT(P.lsT)]);
  if(P.rfT>0)bs.push(['\u21b6',fmtT(P.rfT),'#ffd27a','Reflect','Monsters that hit you take '+Math.round((P.rf||.5)*100)+'% of the damage back.',fmtT(P.rfT)]);
  if(P.absT>0)bs.push(['\u25ce',fmtT(P.absT),'#c8d4dc','Vessel','Absorbing damage ('+Math.round(P.abs||0).toLocaleString()+' stored); it is released as a shockwave.',fmtT(P.absT)]);
  if(P.markT>0)bs.push(['\u2620',fmtT(P.markT),'#ff5a7a','Death Mark','Your mark detonates when this ends.',fmtT(P.markT)]);
  if(P.linkT>0)bs.push(['\u26d3',fmtT(P.linkT),'#80e8ff','Soul Web','Damage to a linked monster is shared (40%) with the others.',fmtT(P.linkT)]);
  {const SPN={1:['\u2658','Spirit Wolves','Wolves that focus your target.'],2:['\u2656','Guardian Spirit','A guardian spirit that fights beside you.'],3:['\u2687','Dao Clone','A clone of yourself strikes your target.'],4:['\u265c','Stone Sentinels','Stone sentinels fight beside you.']}; /* v5_164 one icon per kind of summon */
   for(const kd of [1,2,3,4]){const L=P.spirits.filter(q=>q.k===kd);if(!L.length)continue;const n=SPN[kd],fz=kd===1&&L.some(q=>q.fz);bs.push([n[0],fmtT(Math.max(...L.map(q=>q.t))),L[0].col||'#9fe0ff',n[1],'x'+L.length+' active. '+n[2]+(fz?' Pack Frenzy: they strike twice as fast and 50% harder.':''),fmtT(Math.max(...L.map(q=>q.t)))])}}
  if(P.gsT>0)bs.push(['\u21e0',fmtT(P.gsT),'#9fe8c8','Gale Step','Your Piercing / Volley arrows hit harder (+40%).',fmtT(P.gsT)]);
  if(P.inv>.5)bs.push(['\u2727',fmtT(P.inv),'#ffffff','Untouchable','You cannot take damage.',fmtT(P.inv)]);
  for(const k in HB){const h=HB[k],l=h[4]-HBCLK;if(l<=0){delete HB[k];continue}bs.push([h[0],fmtT(l),h[1],h[2],h[3],fmtT(l)])}
  if(P.sh>0&&P.shT>0)bs.push(['\u25c8',fmtT(P.shT),'#a9b8ff','Shield','Absorbs '+Math.round(P.sh).toLocaleString()+' damage.',fmtT(P.shT)]);
  const bk=bs.map(x=>x[0]+x[3]).join('|'); /* v5_164 rebuilt only when the SET of buffs changes (a rebuild every second swallowed phone taps); the numbers update in place */
  if(bk===buffKey){const ch=$('buffs').children;for(let i=0;i<bs.length&&i<ch.length;i++){const em=ch[i].firstElementChild;if(em&&em.textContent!==String(bs[i][1]))em.textContent=bs[i][1]}}
  if(bk!==buffKey){buffKey=bk;const bx=$('buffs');bx.innerHTML='';for(const x of bs){const e=document.createElement('div');e.className='bf';e.dataset.n=x[3];e.style.color=x[2];e.textContent=x[0];const em=document.createElement('em');em.textContent=x[1];e.appendChild(em);bx.appendChild(e)}}
  bfTipRefresh(bs);
  /* potions */
  st($('potN'),kfmt(P.pots.hp));st($('ckN'),kfmt(P.pots.ck));$('ckCd').hidden=pot.ck<=0;st($('ckCd'),fmtT(pot.ck)+'s');$('bCk').style.opacity=P.pots.ck>0?1:.5;st($('potQN'),kfmt(P.pots.qi));
  $('potCd').hidden=pot.hp<=0;st($('potCd'),fmtT(pot.hp)+'s');$('potQCd').hidden=pot.qi<=0;st($('potQCd'),fmtT(pot.qi)+'s');
  {const tb=$('tpBar');tb.hidden=!(P.tp>0);if(P.tp>0)sw($('tpFill'),Math.round((1-P.tp/TP_CHANNEL)*100)+'%')}
  st($('tpN'),kfmt(P.pots.tp));$('tpCd').hidden=!(pot.tp>0||P.tp>0);st($('tpCd'),P.tp>0?fmtT(P.tp)+'s':fmtT(pot.tp)+'s');$('bTp').style.opacity=P.pots.tp>0?1:.5;
  $('bPot').style.opacity=P.pots.hp>0?1:.5;$('bPotQ').style.opacity=P.pots.qi>0?1:.5;
  st($('viewLb'),MODE3D?'3D':'2D');
  renderOnline();
  if(rsvEl){const ri=P.rsv>=0?P.rsv:P.rsvA,rk=ri>=0?SKILLS[EQ[ri]]:null,key=rk?EQ[ri]+(P.rsv>=0?'m':'a'):'';
    if(key!==rsvKey){rsvKey=key;rsvEl.hidden=!rk;if(rk){rsvEl.style.borderColor=rk.col;rsvEl.classList.toggle('man',P.rsv>=0);rsvEl.innerHTML='<b style="color:'+rk.col+'">'+(skIco(rk.t)||GLYPH[rk.t]||'\u2726')+'</b><u>Reserved</u>'}}} /* v5_189 */
  if(sprEl){const vis=P.runT>=SPRINT_SHOW_T||P.sprT>0;if(vis!==sprEl._vis){sprEl._vis=vis;sprEl.style.display=vis?'':'none'}const on=P.sprT>0;if(on!==sprEl._on){sprEl._on=on;sprEl.classList.toggle('on',on)}const t=on?String(Math.ceil(P.sprT)):'';if(t!==sprEl._t){sprEl._t=t;sprEl.children[2].textContent=t}} /* v5_277 */
  skBtns.forEach((b,i)=>{const id=EQ[i],k=SKILLS[id],cd=k?Math.max(0,SCD[id]):0;
    sh(b.lastElementChild,k?(cd/k.cd*100)+'%':'0');
    st(b.children[2],cd>0?fmtT(cd):'');
    b.classList.toggle('nq',!k||!skCanPay(k));b.classList.toggle('auto',!!k&&i<AUTO_SLOTS&&AUTOSK[i]);
  });
  $('bForge').style.opacity=inTown()?1:.55;$('bWare').style.opacity=inTown()?1:.55;
  {const ha=$('hubArr'),show=started&&P.dead<=0&&!inTown();ha.hidden=!show;
   if(show){const dx0=C-P.x,dy0=C-P.y,d=Math.hypot(dx0,dy0),[dx,dy]=camUnrot(dx0,dy0),an=Math.atan2(dy,dx),hd=$('hud'),R=Math.max(70,Math.min(hd.clientWidth,hd.clientHeight)*.2);
     ha.firstElementChild.style.transform='rotate('+an+'rad) translateX('+R+'px)';
     const lb=ha.lastElementChild;lb.style.transform='translate('+(Math.cos(an)*(R+28))+'px,'+(Math.sin(an)*(R+28))+'px) translate(-50%,-50%)';
     lb.textContent='Hub '+(d>=1000?(d/1000).toFixed(1)+'k':Math.round(d))}}
  jumpEl.classList.toggle('cd',!!P.air||P.jcd>0);
  dodgeEl.classList.toggle('cd',P.dcd>0);{const t=P.dcd>0?P.dcd.toFixed(1)+'s':'DODGE';if(dodgeEl.lastElementChild.textContent!==t)dodgeEl.lastElementChild.textContent=t}
}
function toggleMap(){const w=$('mmw');w.classList.toggle('off');$('bMap').classList.toggle('on',!w.classList.contains('off'))}
$('bMap').classList.add('on');
/* v5_59 Who's online: the button is the ONLY thing that shows / hides the list (moving, clicking the map or the joystick no longer closes it).
   The choice is remembered (al_online); the button lights up while the list is on. Default = shown. */
let ONL_OPEN=true;try{ONL_OPEN=localStorage.getItem('al_online')!=='0'}catch(e){}
function onlineApply(){$('online').classList.toggle('off',!ONL_OPEN);$('bParty').classList.toggle('on',ONL_OPEN)}
$('bParty').addEventListener('click',()=>{
  ONL_OPEN=!ONL_OPEN;try{localStorage.setItem('al_online',ONL_OPEN?'1':'0')}catch(e){}
  onlineApply();NET.olKey='';renderOnline();
  if(ONL_OPEN&&!MP)say('The Online list needs the multiplayer server (you are offline).','#8d9aa2');
});
onlineApply();
$('bMap').addEventListener('click',toggleMap);
$('bBell').classList.add('on');
$('bBell').addEventListener('click',()=>{const l=$('log');l.hidden=!l.hidden;$('bBell').classList.toggle('on',!l.hidden)});
function syncMenuOpts(){$('autoPot').checked=!!P.autoPot;$('apHp').value=P.apHp||35;$('apHpV').textContent=(P.apHp||35)+'%';$('apQi').value=P.apQi||20;$('apQiV').textContent=(P.apQi||20)+'%';$('fightBack').checked=!!P.fightBack;$('tapMove').checked=P.tapMove!==false;$('joySmall').checked=!!P.joySmall;$('perfSel').value=PERF}
/* v5_419 the menu's collapsible sections (Hotkeys, Display, Sounds, Auto-use): closed at first, the open / closed state is remembered */
{let o={};try{o=JSON.parse(localStorage.getItem('woa_menu_open')||'{}')||{}}catch(e){}
  document.querySelectorAll('#menu details.msec').forEach(d=>{d.open=!!o[d.dataset.k];d.addEventListener('toggle',()=>{o[d.dataset.k]=d.open?1:0;try{localStorage.setItem('woa_menu_open',JSON.stringify(o))}catch(e){}})})}
$('bGear').addEventListener('click',()=>{const m=$('menu');m.hidden=!m.hidden;if(!m.hidden)syncMenuOpts()});
$('bSaver').addEventListener('click',()=>{if(!started)return;$('menu').hidden=true;saverOn(true)});
/* volume sliders (menu): music and sound effects are separate and remembered */
(function(){
  const mv=$('volMusic'),sv=$('volSfx');if(!mv||!sv||!window.SND)return;
  const show=()=>{$('volMusicV').textContent=Math.round(SND.music()*100)+'%';$('volSfxV').textContent=Math.round(SND.sfx()*100)+'%'};
  mv.value=Math.round(SND.music()*100);sv.value=Math.round(SND.sfx()*100);show();
  mv.addEventListener('input',()=>{SND.unlock();SND.music(mv.value/100);show()});
  sv.addEventListener('input',()=>{SND.unlock();SND.sfx(sv.value/100);show()});
  sv.addEventListener('change',()=>{SND.play('crit')}); /* let go of the slider = hear the new level */
  for(const el of [mv,sv])el.addEventListener('change',()=>el.blur()); /* give the keyboard back to the game */
})();
/* ---------- stats window + click-outside-to-close ---------- */
function statsUpdate(){
  const w=$('statsWin');if(w.hidden)return;
  st($('swCls'),CLASSES[P.cls].n);st($('swLv'),P.lvl);st($('swRealm'),realmName(realmIdx()));st($('swPw'),power().toLocaleString());
  st($('swHp'),maxHp().toLocaleString());st($('swQi'),maxQi().toLocaleString());st($('swQrg'),'+'+(Math.round(qrgVal()*100)/100)+'%/s');
  st($('swAtk'),atkVal().toLocaleString());st($('swDef'),defVal().toLocaleString());
  st($('swRed'),Math.round(defRedAt(defVal(),P.lvl)*100)+'%');
  st($('swCrit'),Math.round(critChance()*100)+'%');st($('swCd'),Math.round(critMul()*100)+'%');st($('swCdb'),Math.round(cdbVal()*10)/10+'%');st($('swCev'),Math.round(cevVal()*10)/10+'%');st($('swCdr'),Math.round(cdrVal()*10)/10+'%');
  st($('swBab'),Math.round(babVal()*10)/10+'%');st($('swBdr'),Math.round(bdrVal()*10)/10+'%');st($('swPab'),Math.round(pabVal()*10)/10+'%');st($('swPdr'),Math.round(pdrVal()*10)/10+'%');
  st($('swMab'),Math.round(mabVal()*10)/10+'%');st($('swMdr'),Math.round(mdrVal()*10)/10+'%');st($('swBsa'),Math.round(bsaVal()*10)/10+'%');st($('swBsd'),Math.round(bsdVal()*10)/10+'%');
  st($('swAs'),(1/atkCd()).toFixed(2)+'/s');st($('swMs'),Math.round(moveSpd()));
  st($('swAcc'),Math.round(accVal()*10)/10);st($('swEva'),Math.round(evaVal()*10)/10+'%');
  st($('swWl'),P.wlv);st($('swAl'),P.alv);st($('swPk'),P.pvpKills||0);
}
function statsToggle(on){
  const w=$('statsWin');w.hidden=on===undefined?!w.hidden:!on;
  $('bStats').classList.toggle('on',!w.hidden);$('bStats').setAttribute('aria-expanded',String(!w.hidden));
  statsUpdate();
}
$('bStats').addEventListener('click',e=>{e.stopPropagation();statsToggle()});
/* Clicking anywhere outside the pop-up windows closes them. The chat window is left alone, and a click inside the chat never closes anything. */
document.addEventListener('pointerdown',e=>{
  if(!started)return;
  const t=e.target;if(!(t instanceof Element))return;
  if(t.closest('#cp'))return;
  const inside=(win,btn)=>t.closest(win)||(btn&&t.closest(btn));
  if(!$('statsWin').hidden&&!inside('#statsWin','#bStats'))statsToggle(false);
  if(!$('menu').hidden&&!inside('#menu','#bGear'))$('menu').hidden=true;
  /* full-screen pop-ups: the dimmed backdrop counts as outside */
  if(t.classList.contains('modal')&&t.id!=='title'&&!t.hidden){
    if(t.id==='bag')closeBag();else t.hidden=true;
  }
},true);
$('bLogoutGame').addEventListener('click',()=>{if(!confirm('Log out? Your progress is saved to your account.'))return;try{save()}catch(e){}logout()});
$('bOre').addEventListener('click',()=>{if(started)openForge()});
$('bPot').addEventListener('pointerdown',e=>{e.preventDefault();usePot('hp')});
$('bPotQ').addEventListener('pointerdown',e=>{e.preventDefault();usePot('qi')});
$('bCk').addEventListener('pointerdown',e=>{e.preventDefault();usePot('ck')});
$('bTp').addEventListener('pointerdown',e=>{e.preventDefault();useTp()});
/* the HUD is laid out on a 1000x534 canvas and scaled to fit the window */
function fitHud(){if(!$('hud'))return;$('hud').style.setProperty('--u',Math.max(.55,Math.min(innerWidth/1000,innerHeight/534,2.6))+'px')}
window.addEventListener('resize',fitHud);fitHud();


/* v5_240 CLOSE (X) BUTTONS: every pop-up window gets a round X at its top right. Windows (modals) click their own Close / Cancel button, so the same cleanup runs. */
(function(){
  const MAP={forge:'forgeClose',worlds:'worldClose',wardrobe:'wdClose',book:'bookClose',bag:'bagClose',wh:'whClose',nest:'nestClose',trade:'trClose',mkt:'mkClose',shop:'shopClose',buyDlg:'buyCancel',xcDlg:'xcCancel'};
  for(const id in MAP){
    const m=$(id),c=m&&m.querySelector('.card');if(!c)continue;
    const x=document.createElement('button');x.type='button';x.className='wx';x.textContent='\u2715';x.title='Close';x.setAttribute('aria-label','Close');
    x.addEventListener('click',e=>{e.stopPropagation();const b=$(MAP[id]);if(b)b.click();else m.hidden=true});
    c.insertBefore(x,c.firstChild);
  }
  const sx=$('swX');if(sx)sx.addEventListener('click',e=>{e.stopPropagation();statsToggle(false)});
  const mx=$('menuX');if(mx)mx.addEventListener('click',e=>{e.stopPropagation();$('menu').hidden=true});
})();

/* v5_245 top-right buttons collapse: the arrow hides every icon except Menu (remembered) */
(function(){
  const tr=$('tr'),t=$('bTrT');if(!tr||!t)return;
  const ap=c=>{tr.classList.toggle('col',c);t.firstChild.textContent=c?'\u2039':'\u203a';t.setAttribute('aria-expanded',c?'false':'true')};
  let c=false;try{c=localStorage.getItem('al_trcol3')==='1'}catch(e){}
  ap(c);
  t.addEventListener('click',()=>{c=!c;try{localStorage.setItem('al_trcol3',c?'1':'0')}catch(e){}ap(c)});
})();

/* v5_421 bottom row (phone landscape): the thin arrow between the social buttons and the potions hides / shows Friends, Chat, Quest, Online, Party, Peace (remembered).
   A red dot on the arrow tells about unread chat / friend / party badges while the group is hidden. */
(function(){
  const bar=$('bbar'),t=$('bbT'),ls=$('ls');if(!bar||!t)return;
  const ap=c=>{bar.classList.toggle('col',c);t.firstChild.textContent=c?'\u2039':'\u203a';t.setAttribute('aria-expanded',c?'false':'true')};
  let c=false;try{c=localStorage.getItem('al_bbcol2')==='1'}catch(e){}
  ap(c);
  t.addEventListener('click',()=>{c=!c;try{localStorage.setItem('al_bbcol2',c?'1':'0')}catch(e){}ap(c)});
  if(ls&&window.MutationObserver){
    const dot=()=>{let on=false;ls.querySelectorAll('.bd').forEach(b=>{if(b.id!=='partyN'&&b.style.display!=='none'&&b.textContent.trim()!=='0'&&b.textContent.trim()!=='')on=true});t.classList.toggle('dot',on)};
    new MutationObserver(dot).observe(ls,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style']});
    dot();
  }
})();
/* ---------- multiplayer client ----------
   Server -> client: hello, on, world, s (snapshot), h (someone hit a monster), d (monster died), k (you get credit: XP and loot),
   hurt (a monster hit you), o (ore taken), pj/pl/pi (player joined/left/changed), fx (their skill effects), chat.
   Client -> server: join, p (my position ~15/s), i (my stats), hit, mine, fx, chat, world. */
const NONE=[];
function netSend(o){const w=NET.ws;if(w&&w.readyState===1)w.send(JSON.stringify(o))}
/* v5_159 party support: share a heal / ATK buff with party mates nearby (server relays it, clamped). Only when you are in a party in a multiplayer world. */
function partyShare(kind,v){if(typeof MP!=='undefined'&&MP&&typeof PARTY!=='undefined'&&PARTY.m.length>1&&v>0)netSend({t:'pbuff',m:kind,d:+v.toFixed(3)})}
function fxs(o){if(MP){o.t='fx';netSend(o)}}
/* equipped gear shared with other players (so they can inspect you): slot -> [grade, rarity, forge level, stat rolls] */
function eqPack(){const o={};for(const q of GEAR){const g=P.gear[q.k];if(g&&g.g>0){const st={};for(const k in g.st){const v=+g.st[k];if(isFinite(v))st[k]=Math.round(v*100)/100}o[q.k]=[g.g|0,g.r|0,g.lv|0,st]}}return o}
function eqClean(raw){const o={};if(!raw||typeof raw!=='object')return o;
  for(const q of GEAR){const a=raw[q.k];if(!Array.isArray(a))continue;
    const g=clamp(a[0]|0,1,TIER.length),r=clamp(a[1]|0,0,RAR.length-1),lv=clamp(a[2]|0,0,500),st={};
    if(a[3]&&typeof a[3]==='object')for(const k in a[3]){if(Object.prototype.hasOwnProperty.call(STAT_LBL,k)){const v=+a[3][k];if(isFinite(v))st[k]=v}}
    o[q.k]={g,r,lv,st}}
  return o}
function mkPeer(i){
  return {isPl:true,eq:eqClean(i.eq),id:i.id,name:String(i.n||'?').slice(0,16),sk:i.sk|0,lvl:clamp(i.lv|0,1,MAXLV),wlv:i.wl|0,alv:i.al|0,mh:Math.max(1,i.mh|0),hp:Math.max(1,i.mh|0),
    x:+i.x||C,y:+i.y||C,tx:+i.x||C,ty:+i.y||C,face:0,dir:1,mvAmt:0,anim:0,swing:0,hurt:0,bfT:0,sh:0,dead:0,r:14,mine:0,pvp:false,pm:0,pet:petKeyClean(i.pt),pf:null,seen:performance.now()};
}
function netInfo(force){
  if(!NET.joined)return;
  const o={t:'i',cl:P.cls,sk:SKW(),lv:P.lvl,wl:P.wlv,al:P.alv,mh:maxHp(),df:defVal(),eq:eqPack(),pt:P.pet||''},k=JSON.stringify(o);
  if(!force&&k===NET.infoKey)return;
  NET.infoKey=k;netSend(o);
}
function netJoin(){
  NET.joined=true;NET.infoKey='';
  netSend({t:'join',token:AUTH.token,sid:SID,name:NET.name,w:curWorld,cl:P.cls,sk:SKW(),lv:P.lvl,wl:P.wlv,al:P.alv,mh:maxHp(),df:defVal()});
  netSend({t:'pvpm',on:PVPLVL}); /* v5_158 tell the server my PvP mode */
}
function setNetStatus(){
  const s=$('netStat');if(!s)return;
  if(NET.on){const on=Math.max(NET.online|0,NET.joined?1:0);s.textContent='Online \u00b7 '+on+' adventurer'+(on===1?'':'s')+' in the world';s.style.color='#5fd3a5'}
  else{s.textContent=NET.giveUp?'No server found':(NET.fails>=3?'Server unreachable \u00b7 retrying\u2026':'Connecting to server\u2026');s.style.color='#8d9aa2'}
}
function netConnect(){
  if(NET.rt){clearTimeout(NET.rt);NET.rt=0}
  if(NET.giveUp)return;
  if(NET.ws&&NET.ws.readyState<=1)return; /* already connecting / connected */
  if(!/^https?:$/.test(location.protocol)){NET.giveUp=true;setNetStatus();return} /* opened as a file: there is no server to talk to (the game stays paused behind the wall, see netWallTick) */
  let ws;
  try{ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/ws')}catch(e){netRetry();return}
  NET.ws=ws;NET.lastMsg=Date.now();
  ws.onopen=()=>{NET.on=true;NET.fails=0;NET.lastMsg=Date.now();setNetStatus()};
  ws.onmessage=e=>{if(NET.ws!==ws)return; /* v5_391 a late message (e.g. 'kick' for the old session) from a socket we already replaced */
    NET.lastMsg=Date.now();let m;try{m=JSON.parse(e.data)}catch(_){return}try{netMsg(m)}catch(err){console.error(err)}};
  ws.onclose=()=>{
    if(NET.ws!==ws)return; /* an old socket: already handled */
    const was=NET.on;NET.on=false;NET.joined=false;NET.ws=null;
    setParty([]);pinvHide();
    if(P.xfer){NET.pendingEnter=-1;xferHide(true)} /* v5_341 */
    if(MP){ /* v5_386 NO SOLO MODE: the game is PAUSED (netFrozen + the 'Reconnecting' wall) instead of rebuilding a local world; the server's 'world' message resumes it */
      MP=false;NET.lost=true;NET.peers.clear();
      P.mv=null;P.target=null;P.task=null;P.mine=0;try{stopMine()}catch(e){}P.pvpT=0;
      say('Connection lost \u2014 reconnecting\u2026','#d9503f');
    }
    if(!was)NET.fails++;
    setNetStatus();
    netRetry();
  };
  ws.onerror=()=>{};
}
/* v5_386 NO SOLO MODE. The game only runs while the shared server world is loaded (MP). Logged in but not in a server world (first connect, dropped connection,
   page opened as a file) = the simulation is paused and a full-screen wall says why; it lifts by itself when the server's 'world' message arrives. */
let netWallOn=false,netWallKey='';
function netFrozen(){return started&&AUTH.ok&&!MP}
function netWallTick(){
  const on=netFrozen();let t='',s='';
  if(on){
    if(NET.giveUp){t='Cannot reach the server';s=/^https?:$/.test(location.protocol)?'Reload the page to try again.':'Open the game from the server address (http://\u2026) instead of as a file.'}
    else if(NET.on){t='Joining the world\u2026';s='Connected \u00b7 waiting for the shared world.'}
    else if(NET.lost){t='Connection lost';s='Reconnecting\u2026 your game is paused and resumes by itself.'}
    else{t='Connecting to server\u2026';s='The game starts as soon as the server answers.'}
  }
  const k=on?t+'|'+s:'';
  if(k===netWallKey)return;
  netWallKey=k;netWallOn=on;
  const el=$('netWall');if(!el)return;
  if(on){$('nwT').textContent=t;$('nwS').textContent=s;el.hidden=false;void el.offsetWidth;el.classList.add('on')}
  else{NET.lost=false;el.classList.remove('on');el.hidden=true}
}
/* keyboard shortcuts are dead while the wall is up (capture phase, before every game handler; the browser's own keys like F5 still work) */
window.addEventListener('keydown',e=>{if(netWallOn)e.stopImmediatePropagation()},true);
/* v5_233 never give up: keep retrying with a growing pause (2.5 s, 5 s ... max 15 s) so the game goes back online by itself when the internet / server is back.
   Also retries at once when the browser reports it is online again or the tab becomes visible. Only a deliberate stop (opened as a file, kicked / logged in elsewhere) sets NET.giveUp. */
function netRetry(){
  if(NET.giveUp||NET.rt)return;
  NET.rt=setTimeout(()=>{NET.rt=0;netConnect()},Math.min(15000,2500*(1+Math.min(NET.fails,5))));
}
function netNudge(){if(!NET.giveUp&&!NET.on&&!(NET.ws&&NET.ws.readyState<=1)){NET.fails=0;netConnect()}}
window.addEventListener('online',netNudge);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)netNudge()});
/* watchdog: a dead connection (internet lost but the socket never closed) sends nothing back; the server answers our 2 s ping, so 20 s of silence means it is dead */
setInterval(()=>{
  const w=NET.ws;if(!w||!NET.joined||Date.now()<(NET.grace||0)||Date.now()-(NET.lastMsg||0)<20000)return; /* v5_391 NET.grace: just woke up, the resume probe (11_keepalive.js) decides */
  try{w.close()}catch(e){}
  setTimeout(()=>{if(NET.ws===w&&w.onclose)w.onclose()},3000);
},5000);
/* network ticks run on a timer, not requestAnimationFrame, so a backgrounded tab keeps reporting its position */
/* v5_251 the position sender now ticks from a Worker: main-thread timers of a hidden tab are slowed to ~1 per second (or 1 per minute after a while), which made other players look frozen / stuck on everybody else's screen */
(function(){
  let ppTick=0;
  const sendPos=()=>{
    if(!NET.joined)return;
    if(P.pet&&P.pf&&(ppTick^=1)){const f=P.pf,fg=!inTown()&&P.dead<=0&&(combatT>0||time-petFightAt<4);   /* v5_353 PET SYNC: where my pet really is (+ its attack counter / fight flag / facing in 'yw': NOT 'w', the server parses a top-level "w" as an int and drops the whole message on a fractional one), relayed to nearby players as a cosmetic fx message */
      fxs({k:'pp',x:+f.x.toFixed(1),y:+f.y.toFixed(1),n:petAtkN&1023,f:fg?1:0,yw:f.yaw===undefined?undefined:+f.yaw.toFixed(2)})}
    netSend({t:'p',x:+P.x.toFixed(1),y:+P.y.toFixed(1),f:+P.face.toFixed(2),hp:Math.round(P.hp),
      fl:(P.dead>0?1:0)|(P.bfT>0?2:0)|(P.sh>0?4:0)|(document.hidden?16:0)});
  };
  let w=null;
  try{w=new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},66)'],{type:'text/javascript'})));w.onmessage=sendPos}catch(e){w=null}
  if(!w)setInterval(sendPos,66);
  else setInterval(()=>{if(document.hidden)return;sendPos()},1000); /* spare: keeps reporting if the worker is ever suspended */
})();
setInterval(()=>netInfo(),2000);
setInterval(()=>{if(NET.joined)netSend({t:'pg',i:Date.now()%1000000000})},2000);

/* ---------- parties: invite / accept / decline / leave (server: party.go). Chat: /invite name, /accept, /decline, /leave ---------- */
const PARTY={m:[],ids:new Set(),key:'',lead:0};
/* party window preferences: hidden flag + dragged position (fractions of the screen), remembered per browser */
const PUI=(()=>{let o={};try{o=JSON.parse(localStorage.getItem('al_partyui')||'{}')||{}}catch(e){}return{hidden:!!o.hidden,x:typeof o.x==='number'?o.x:null,y:typeof o.y==='number'?o.y:null}})();
function partyUiSave(){try{localStorage.setItem('al_partyui',JSON.stringify(PUI))}catch(e){}}
function partyPlace(){
  const b=$('party');
  if(PUI.x===null){b.style.left=b.style.top='';return}
  const r=$('hud').getBoundingClientRect(),w=b.offsetWidth||180,h=b.offsetHeight||60;
  b.style.left=clamp(PUI.x*r.width,0,Math.max(0,r.width-w))+'px';b.style.top=clamp(PUI.y*r.height,0,Math.max(0,r.height-h))+'px';
}
function partyHide(v){PUI.hidden=v;partyUiSave();PARTY.key='';renderParty()}
(function(){ /* drag the window by its title; double-click the title to put it back */
  const b=$('party');let d=null;
  b.addEventListener('pointerdown',e=>{
    if((e.target.closest&&e.target.closest('button'))||e.button>0)return; /* drag from anywhere on the window except its buttons */
    const r=b.getBoundingClientRect();d={dx:e.clientX-r.left,dy:e.clientY-r.top,id:e.pointerId};b.classList.add('drag');e.preventDefault()});
  window.addEventListener('pointermove',e=>{
    if(!d||e.pointerId!==d.id)return;
    const hr=$('hud').getBoundingClientRect(),w=b.offsetWidth,h=b.offsetHeight;
    const x=clamp(e.clientX-d.dx-hr.left,0,Math.max(0,hr.width-w)),y=clamp(e.clientY-d.dy-hr.top,0,Math.max(0,hr.height-h));
    b.style.left=x+'px';b.style.top=y+'px';PUI.x=x/hr.width;PUI.y=y/hr.height});
  const end=e=>{if(!d||(e&&e.pointerId!==d.id))return;d=null;b.classList.remove('drag');partyUiSave()};
  window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
  b.addEventListener('dblclick',e=>{if(!(e.target.closest&&e.target.closest('button'))){PUI.x=PUI.y=null;partyUiSave();partyPlace()}});
  window.addEventListener('resize',partyPlace);
})();
$('bPty').addEventListener('click',()=>{
  if(PARTY.m.length<2){say('You are not in a party. Tap + next to a name in the Online list, or type /invite name.','#8d9aa2');return}
  partyHide(!PUI.hidden);
}); /* EXP-share rules (factor, level gap, no bosses) live on the server: see party.go */
const isLeader=()=>PARTY.m.length>1&&PARTY.lead===NET.id;
let pinvTimer=0;
function partySend(m,name){netSend(name===undefined?{t:'party',m:m}:{t:'party',m:m,name:name})}
function partyCmd(c,arg){
  if(!(NET.on&&NET.joined)){say('Parties need the multiplayer server.','#8d9aa2');return}
  if(c==='invite'){if(!arg){say('Usage: /invite playername  (or tap + next to a name in the Party list)','#8d9aa2');return}partySend('invite',arg)}
  else if(c==='accept'||c==='decline'||c==='leave'||c==='disband'){partySend(c);if(c==='accept'||c==='decline')pinvHide()}
  else if(c==='kick'||c==='leader'||c==='promote'){if(!arg){say('Usage: /'+c+' playername','#8d9aa2');return}partySend(c==='promote'?'leader':c,arg)}
  else if((c==='p'||c==='party')&&arg){if(!PARTY.m.length){say('You are not in a party.','#8d9aa2');return}netSend({t:'party',m:'chat',tx:arg})}
  else say('Party: /invite name \u00b7 /accept \u00b7 /decline \u00b7 /leave \u00b7 /p message (party chat)'+(isLeader()?' \u00b7 /kick name \u00b7 /leader name \u00b7 /disband':''),'#e3b559',9000);
}
function pinvHide(){if(pinvTimer){clearTimeout(pinvTimer);pinvTimer=0}$('pinv').hidden=true}
function pinvShow(name,secs){
  pinvHide();
  $('pinvT').innerHTML='<b></b> invited you to a party.';$('pinvT').firstChild.textContent=String(name);
  $('pinv').hidden=false;pinvTimer=setTimeout(pinvHide,(+secs||30)*1000);
  say(String(name)+' invited you to a party. Type /accept or /decline.','#e3b559',10000);
}
function setParty(list,lead){
  const was=PARTY.m.length>1;PARTY.lead=lead|0;
  PARTY.m=list.map(e=>({id:e[0]|0,n:String(e[1]),lv:e[2]|0,hp:+e[3]||0,mh:Math.max(1,e[4]|0),w:e[5]|0,dead:!!e[6]}));
  PARTY.ids=new Set(PARTY.m.map(x=>x.id));
  if(!was&&PARTY.m.length>1&&PUI.hidden){PUI.hidden=false;partyUiSave()} /* a new party shows the window again */
  if(was!==(PARTY.m.length>1)){if(PARTY.m.length<2&&CP.cur==='party')CP.cur='all';cpSched()}
  renderParty();NET.olKey='';
}
function renderParty(){
  const box=$('party'),inP=PARTY.m.length>1,btn=$('bPty'),bn=$('ptyN');
  btn.classList.toggle('on',inP&&!PUI.hidden);bn.style.display=inP?'':'none';if(inP)bn.textContent=PARTY.m.length;
  if(!inP||PUI.hidden){box.hidden=true;box.innerHTML='';PARTY.key='';return}
  const key=PARTY.m.map(x=>x.id+':'+x.n+':'+x.lv+':'+Math.round(x.hp/x.mh*50)+':'+x.w+':'+x.dead).join('|')+'@'+curWorld+'#'+PARTY.lead;
  if(key===PARTY.key)return;
  PARTY.key=key;box.hidden=false;box.innerHTML='';
  const h=document.createElement('h4'),t=document.createElement('span'),lv=document.createElement('button'),hd=document.createElement('button'),bt=document.createElement('span');
  t.className='phd';t.title='Drag the window to move it \u00b7 double-click to reset';t.textContent='Party \u00b7 '+PARTY.m.length+'/4';
  lv.type='button';lv.textContent='Leave';lv.title='Leave the party';lv.addEventListener('click',()=>partyCmd('leave'));
  hd.type='button';hd.textContent='\u2715';hd.title='Hide (use the Party button on the left to show it again)';hd.addEventListener('click',()=>partyHide(true));
  const ch=document.createElement('button');ch.type='button';ch.textContent='\u{1F4AC}';ch.title='Party chat';ch.addEventListener('click',()=>{if(cpOpen()&&CP.cur==='party')cpHide();else cpShow('party',!PHONE)});
  bt.className='pbt';bt.appendChild(ch);bt.appendChild(lv);bt.appendChild(hd);h.appendChild(t);h.appendChild(bt);box.appendChild(h);
  for(const x of PARTY.m){
    const me=x.id===NET.id,r=document.createElement('div'),a=document.createElement('div'),n=document.createElement('span'),l=document.createElement('span'),b=document.createElement('div'),f=document.createElement('i');
    r.className='pmr'+(me?' me':'')+(x.dead?' dead':'');
    n.textContent=(x.id===PARTY.lead?'\u2605 ':'')+x.n;l.textContent='Lv '+x.lv+(x.w!==curWorld&&W[x.w]?' \u00b7 W'+x.w:'');
    a.appendChild(n);a.appendChild(l);
    if(isLeader()&&!me){
      const k=document.createElement('span');k.className='pact';
      for(const [txt,tt,fn] of [['\u2605','Make '+x.n+' the leader',()=>partyCmd('leader',x.n)],['\u2715','Remove '+x.n+' from the party',()=>partyCmd('kick',x.n)]]){
        const bt=document.createElement('button');bt.type='button';bt.textContent=txt;bt.title=tt;bt.addEventListener('click',fn);k.appendChild(bt)}
      a.insertBefore(k,l);
    }b.className='pb';f.style.width=clamp(x.hp/x.mh,0,1)*100+'%';b.appendChild(f);
    r.appendChild(a);r.appendChild(b);box.appendChild(r);
    if(!me)pmBind(r,x);
  }
  pmCheck();partyPlace();
}
/* v5_337 click a party mate in the party window: a small menu with Whisper / Move / Inspect. Move = walk to where that player is now (same world only); Inspect = the gear window (needs them in your world). */
const PM={id:-1,el:null};
function pmClose(){PM.id=-1;if(PM.el)PM.el.style.display='none'}
function pmCheck(){if(PM.id>=0&&!PARTY.m.some(x=>x.id===PM.id))pmClose()}
function pmPeer(x,why){const q=(MP&&x.w===curWorld)?NET.peers.get(x.id):null;if(!q)say(x.n+' is not in your world, so you cannot '+why+' them.','#8d9aa2');return q}
function pmOpen(r,x){
  const hud=$('hud');
  if(!PM.el){
    const m=document.createElement('div');m.id='pmenu';hud.appendChild(m);PM.el=m;
    document.addEventListener('pointerdown',e=>{if(PM.id>=0&&!(e.target.closest&&(e.target.closest('#pmenu')||e.target.closest('#party .pmr'))))pmClose()},true);
    addEventListener('keydown',e=>{if(e.key==='Escape'&&PM.id>=0)pmClose()});
  }
  const m=PM.el;m.innerHTML='';PM.id=x.id;
  const mk=(txt,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=txt;b.addEventListener('click',e=>{e.stopPropagation();pmClose();fn()});b.addEventListener('pointerdown',e=>e.stopPropagation());m.appendChild(b)};
  const hd=document.createElement('div');hd.className='pmh';hd.textContent=x.n;m.appendChild(hd);
  mk('\u{1F4AC} Whisper',()=>whisperTo(x.n));
  mk('\u{1F3C3} Move',()=>{if(P.dead>0)return;const q=pmPeer(x,'move to');if(!q)return;P.sel=null;P.target=null;P.task=null;stopMine('Auto-mine off.');P.mv={x:q.x,y:q.y};ring(q.x,q.y,46,'#8ff0c4')});
  mk('\u{1F50D} Inspect',()=>{const q=pmPeer(x,'inspect');if(q)pgOpen(q)});
  /* v5_338 only the party LEADER's row offers Follow, and only to the other members */
  if(x.id===PARTY.lead&&!isLeader()){
    if(P.fol&&P.fol.id===x.id)mk('\u23F9 Stop following',()=>{P.fol=null;say('You stopped following '+x.n+'.','#8d9aa2')});
    else mk('\u{1F463} Follow',()=>{if(P.dead>0)return;const q=pmPeer(x,'follow');if(!q)return;P.sel=null;P.target=null;P.task=null;P.mv=null;stopMine('Auto-mine off.');P.fol={id:x.id,go:true};say('Following '+x.n+'. Walk, click the ground or pick a target to stop.','#5fd3a5')});
  }
  m.style.display='flex';
  const hr=hud.getBoundingClientRect(),rr=r.getBoundingClientRect(),w=m.offsetWidth||130,h=m.offsetHeight||120;
  let lx=rr.right-hr.left+6;if(lx+w>hr.width)lx=Math.max(0,rr.left-hr.left-w-6);
  m.style.left=lx+'px';m.style.top=clamp(rr.top-hr.top,0,Math.max(0,hr.height-h))+'px';
}
/* v5_338 FOLLOW THE LEADER: run after the party leader (same world). It starts when you are more than FOL_FAR away and runs until you are within FOL_NEAR; in between your normal
   fighting / auto-hunt rules apply, so you can fight next to the leader. It ends when you steer, click the ground / a monster / an ore, die, the leader changes or is not in your world. */
const FOL_FAR=260,FOL_NEAR=110;
function folStep(dt,speed){
  const f=P.fol;if(!f)return false;
  if(!MP||PARTY.m.length<2||PARTY.lead!==f.id||PARTY.lead===NET.id){P.fol=null;return false}
  const q=NET.peers.get(f.id);
  if(!q){const m=PARTY.m.find(x=>x.id===f.id);P.fol=null;say('Stopped following'+(m?' '+m.n:'')+': not in your world.','#8d9aa2');return false}
  if(q.dead)return false;
  const d=dist(q.x,q.y,P.x,P.y);
  if(!f.go&&d>FOL_FAR){f.go=true;P.target=null;P.fatk=false}
  if(!f.go)return false;
  if(moveToward(q.x,q.y,FOL_NEAR,dt,speed)){f.go=false;return false}
  P.arMvNow=true; /* counts as walking: the auto-hunt realm limit waits and the anchor is set where you stop */
  return true;
}
function pmBind(r,x){
  r.classList.add('pk');let dn=null;
  r.addEventListener('pointerdown',e=>{dn={x:e.clientX,y:e.clientY}}); /* the window is also dragged by its rows: only a click that did not move opens the menu */
  r.addEventListener('click',e=>{
    if(e.target.closest&&e.target.closest('button'))return;
    if(dn&&Math.hypot(e.clientX-dn.x,e.clientY-dn.y)>6)return;
    if(PM.id===x.id){pmClose();return}
    pmOpen(r,x);
  });
}
$('pinvY').addEventListener('click',()=>partyCmd('accept'));
$('pinvN').addEventListener('click',()=>partyCmd('decline'));
/* ---------- friends: requests that are saved on the server (friends.go). Chat: /friend name \u00b7 /friend accept [name] \u00b7 /friend decline [name] \u00b7 /unfriend name \u00b7 /friends ---------- */
const FR={f:[],inn:[],out:[],open:false,timer:0,key:'',pend:'',finvT:0};
function frSend(m,name){netSend(name===undefined||name===''?{t:'friend',m:m}:{t:'friend',m:m,name:name})}
const frIs=n=>FR.f.some(x=>x.n.toLowerCase()===String(n).toLowerCase());
function frCmd(c,arg){
  if(!(NET.on&&NET.joined)){say('Friends need the multiplayer server.','#8d9aa2');return}
  arg=(arg||'').trim();
  if(c==='friends'&&!arg){frToggle(true);return}
  const sub=arg.match(/^(add|accept|decline|deny|cancel|remove|delete|list)(?:\s+(.*))?$/i);
  if(c==='unfriend'){if(!arg){say('Usage: /unfriend playername','#8d9aa2');return}frSend('remove',arg);return}
  if(sub){
    const a=sub[1].toLowerCase(),n=(sub[2]||'').trim().replace(/^"(.*)"$/,'$1');
    if(a==='list'){frToggle(true);return}
    if(a==='add'){if(!n){say('Usage: /friend playername','#8d9aa2');return}frSend('add',n);return}
    frSend(a==='deny'?'decline':a==='delete'?'remove':a,n);if(a==='accept'||a==='decline'||a==='deny')finvHide();return}
  if(arg){frSend('add',arg.replace(/^"(.*)"$/,'$1'));return}
  say('Friends: /friend name (send a request) \u00b7 /friend accept [name] \u00b7 /friend decline [name] \u00b7 /unfriend name \u00b7 /friends (open the window)','#e3b559',9000);
}
function finvHide(){if(FR.finvT){clearTimeout(FR.finvT);FR.finvT=0}$('finv').hidden=true}
function finvShow(name){
  finvHide();FR.pend=String(name);
  $('finvT').innerHTML='<b></b> sent you a friend request.';$('finvT').firstChild.textContent=FR.pend;
  $('finv').hidden=false;FR.finvT=setTimeout(finvHide,25000);
}
$('finvY').addEventListener('click',()=>{frSend('accept',FR.pend);finvHide()});
$('finvN').addEventListener('click',()=>{frSend('decline',FR.pend);finvHide()});
function setFriends(m){
  FR.f=(m.f||[]).map(e=>({n:String(e[0]),on:!!e[1],lv:e[2]|0,w:e[3]|0}));
  FR.inn=(m.in||[]).map(String);FR.out=(m.o||[]).map(String);
  const bn=$('frN');bn.style.display=FR.inn.length?'':'none';bn.textContent=FR.inn.length;
  if(!FR.inn.some(n=>n===FR.pend))finvHide();
  NET.olKey='';renderFriends();
}
function frToggle(v){
  FR.open=v===undefined?!FR.open:!!v;$('bFr').classList.toggle('on',FR.open);
  if(FR.timer){clearInterval(FR.timer);FR.timer=0}
  if(FR.open){frSend('list');FR.timer=setInterval(()=>{if(NET.joined)frSend('list')},10000)}
  FR.key='';renderFriends();
}
/* drag any floating window by its heading (h4): converts the centred layout to left/top px and keeps it inside the screen */
function makeDrag(box,hs){
  box.addEventListener('pointerdown',e=>{
    const h=e.target.closest(hs);if(!h||e.target.closest('button,input')||(e.button||0)>0)return;
    const par=box.offsetParent||box.parentElement,pr=par.getBoundingClientRect(),br=box.getBoundingClientRect(),sx=(pr.width/par.offsetWidth)||1,ox=e.clientX-br.left,oy=e.clientY-br.top;
    box.style.transform='none';box.style.left=((br.left-pr.left)/sx)+'px';box.style.top=((br.top-pr.top)/sx)+'px';e.preventDefault();
    const mv=ev=>{let l=(ev.clientX-ox-pr.left)/sx,t=(ev.clientY-oy-pr.top)/sx;
      l=Math.max(0,Math.min(par.offsetWidth-box.offsetWidth,l));t=Math.max(0,Math.min(par.offsetHeight-box.offsetHeight,t));
      box.style.left=l+'px';box.style.top=t+'px'};
    const up=()=>{window.removeEventListener('pointermove',mv);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up)};
    window.addEventListener('pointermove',mv);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
  });
}
makeDrag($('frwin'),'h4');
/* inspect another player: click the "Player" tag on the target frame */
const PG={id:-1};
const PG_ORDER=['wpn','wpn2','robe','ear','neck','ring','brace','glove','belt','legs','boot'];
const pgStats=statArr;
/* another player's POWER: same formula as the Power on your own HUD (ATK*6 + DEF*4 + max HP*0.25), worked out from the gear and levels they share.
   Max HP is the value their own client reports. Temporary buffs are not counted. */
function peerStat(q,key){let v=0;for(const s of GEAR){const o=q.eq&&q.eq[s.k];if(s.core)v+=forgeBase(s,key,s.core==='wlv'?q.wlv:q.alv);else if(o&&o.g>0)v+=forgeBase(s,key,o.lv);if(o&&o.g>0){v+=o.st[key]||0;const a=s.st[key];if(a&&!FLAT_STATS[key])v+=forgeEff(o.lv)*a[1]}}return v}
const peerForgePct=(q,k)=>flatForgePct(k,s=>{const o=q.eq&&q.eq[s.k];return s.core?{g:o&&o.g>0?o.g:0,lv:s.core==='wlv'?q.wlv:q.alv}:(o||{g:0,lv:0})});
function peerPower(q){
  const ri=Math.floor((q.lvl-1)/10),cb=CLB[(q.sk>>>21)&7]||{};
  const atk=Math.round((10+q.lvl*3.5+peerStat(q,'atk'))*(1+peerForgePct(q,'atk'))*(1+ri*.12));
  const def=Math.round((q.lvl*3+peerStat(q,'def'))*(1+peerForgePct(q,'def'))*(1+ri*.04)*(cb.def||1));
  return Math.round(atk*6+def*4+q.mh*.25)}
function pgRender(){
  const box=$('pgear'),q=NET.peers.get(PG.id);
  if(PG.id<0||!q){box.hidden=true;box.innerHTML='';PG.id=-1;return}
  const keep=box.querySelector('.pgb'),scr=keep?keep.scrollTop:0;
  box.hidden=false;box.innerHTML='';
  const h=frEl('h4'),x=frBtn('\u2715','','Close',pgClose);x.className='';h.appendChild(frEl('span','',q.name));h.appendChild(x);box.appendChild(h);
  const cls=CLASSES[(q.sk>>>21)&7],pw=frEl('div','pgp'),sub=frEl('div','pgs');box.appendChild(pw);box.appendChild(sub);
  const body=frEl('div','pgb');box.appendChild(body);let n=0;
  const add=(o)=>{ /* o: {ic, slotLetter, name, lv, sub, stats[], col, cls} */
    const d=frEl('div','pgi'+(o.ic?'':' em')),s=frEl('div','bslot '+(o.ic?o.cls:'empty'));
    if(o.col)d.style.setProperty('--rc',o.col);
    if(o.ic)s.innerHTML=o.ic;else s.appendChild(frEl('span','sl',o.slotLetter));
    d.appendChild(s);
    const t=frEl('div','pgt'),nm=frEl('div','pgn'),a=frEl('span','',o.name);if(o.col)a.style.color=o.col;nm.appendChild(a);
    if(o.ic)nm.appendChild(frEl('span','pgl','+'+o.lv));t.appendChild(nm);
    t.appendChild(frEl('div','pgr',o.sub));
    if(o.stats&&o.stats.length){const ul=frEl('ul','pgst');for(const z of o.stats)ul.appendChild(frEl('li','',z));t.appendChild(ul)}
    d.appendChild(t);body.appendChild(d)};
  for(const k of PG_ORDER){
    const g=GEAR.find(z=>z.k===k),o=q.eq&&q.eq[k];
    if(o){n++;add({ic:ICONS[k](RAR[o.r].c),cls:RAR[o.r].cls||'rare',name:gearName(g,o),lv:o.lv,col:RAR[o.r].c,sub:RAR[o.r].n+' \u00b7 Grade '+o.g+' \u00b7 '+g.n,stats:pgStats(o.st,o.lv,g)})}
    else if(k==='wpn'&&q.wlv>0){n++;add({ic:ICONS.blade('#e3b559'),cls:'epic',name:'Primary Weapon (Blade)',lv:q.wlv,col:'#e3b559',sub:'Starting blade \u00b7 forge level +'+q.wlv,stats:corePctArr(GQ.wpn,forgeFrac(q.wlv),q.wlv)})}
    else if(k==='robe'&&q.alv>0){n++;add({ic:ICONS.robe('#e3b559'),cls:'epic',name:'Robe',lv:q.alv,col:'#e3b559',sub:'Starting robe \u00b7 forge level +'+q.alv,stats:corePctArr(GQ.robe,forgeFrac(q.alv),q.alv)})}
    else add({slotLetter:g.ic,name:g.n,sub:'Empty'});
  }
  pw.textContent='\u26A1 Power '+peerPower(q).toLocaleString();
  sub.textContent='Lv. '+q.lvl+(cls?' \u00b7 '+cls.n:'')+' \u00b7 HP '+q.mh.toLocaleString()+' \u00b7 '+n+'/'+PG_ORDER.length+' equipped';
  body.scrollTop=scr;
}
window.addEventListener('resize',()=>{const b=$('pgear');if(b&&!b.hidden){b.style.left='';b.style.top='';b.style.transform=''}});
function pgClose(){PG.id=-1;pgRender()}
function pgOpen(t){if(!t||!t.isPl||!NET.peers.has(t.id))return;PG.id=t.id;pgRender()}
$('tgRank').addEventListener('click',e=>{e.stopPropagation();const t=P.target&&!P.target.dead?P.target:P.sel;if(t&&t.isPl)pgOpen(t);else if(t)mgOpen(t)});
$('tgRank').addEventListener('pointerdown',e=>e.stopPropagation());
makeDrag($('pgear'),'h4');
/* v5_91 monster stats window: click the "Common" / "Boss" tag on the target frame while a monster is selected */
var MG={m:null,key:""};
function mgOpen(m){MG.m=m;MG.key='';mgRender()}
function mgClose(){MG.m=null;MG.key='';const b=$('mgear');b.hidden=true;b.innerHTML=''}
function mgRender(){
  const b=$('mgear'),m=MG.m;
  if(!m||m.dead||m.isPl||!started||!mons.includes(m)){if(!b.hidden)mgClose();MG.m=null;return}
  const gap=monGap(m.lvl,P.lvl),hitDmg=Math.max(1,Math.round(m.atk*MON_ATK_MUL*(1-defRedAt(defVal(),m.lvl))*gap*(1-bdrVal()*(1-monDom(m.lvl))/100)*(1-(m.boss?bsdVal():mdrVal())*(1-monDom(m.lvl))/100))),hc=Math.round(hitChance(m)*100);
  const rows=[['Type',m.boss?'Boss':'Common'],['Level',m.lvl+(m.lvl>P.lvl?' (+'+(m.lvl-P.lvl)+' above you)':m.lvl<P.lvl?' ('+(P.lvl-m.lvl)+' below you)':'')],
    ['HP',Math.max(0,Math.ceil(m.hp)).toLocaleString()+' / '+m.maxhp.toLocaleString()],['ATK',Math.round(m.atk*MON_ATK_MUL).toLocaleString()],
    ['Hits you for','~'+hitDmg.toLocaleString()+' (x'+gap.toFixed(2)+' level gap)'],['DEF',effMonDef(m).toLocaleString()],['Your hit chance',hc+'%'],['EXP',m.exp.toLocaleString()]];
  const key=m.name+'|'+rows.map(r=>r[1]).join('|');
  if(key===MG.key&&!b.hidden)return;MG.key=key;b.hidden=false;b.innerHTML='';
  const h=frEl('h4'),x=frBtn('\u2715','','Close',mgClose);x.className='';h.appendChild(frEl('span','',m.name));h.appendChild(x);b.appendChild(h);
  for(const r of rows){const d=frEl('div','mr');d.appendChild(frEl('span','',r[0]));d.appendChild(frEl('span','',r[1]));b.appendChild(d)}
}
makeDrag($('mgear'),'h4');
/* action bar under the target frame when a PLAYER is selected (phone has no right click) */
let tgActKey='';
function tgActRender(t){
  const box=$('tgAct');
  if(!t){if(tgActKey){tgActKey='';box.classList.remove('on');box.innerHTML=''}return}
  const inP=PARTY.ids.has(t.id),isF=frIs(t.name),sent=FR.out.some(n=>n.toLowerCase()===t.name.toLowerCase());
  const key=[t.id,inP,isF,sent,PARTY.m.length,PVPLVL,inTown()].join('|');
  if(key===tgActKey)return;
  tgActKey=key;box.innerHTML='';box.classList.add('on');
  const mk=(txt,cls,fn)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=txt;b.addEventListener('click',e=>{e.stopPropagation();fn()});b.addEventListener('pointerdown',e=>e.stopPropagation());box.appendChild(b)};
  mk('\u{1F50D} Inspect','',()=>pgOpen(t));
  if(!inP)mk('\u2694 Attack','atk',()=>startPvp(t));
  if(!inP&&PARTY.m.length<4)mk('\uFF0B Party','',()=>partyCmd('invite',t.name));
  if(!isF&&!sent)mk('\u2665 Friend','',()=>frCmd('friend',t.name));
  mk('\u21C4 Trade','',()=>tradeRequest(t.name)); /* v5_364 */
  mk('\u{1F4AC} Whisper','',()=>whisperTo(t.name));
  mk('\u2715','x',()=>{P.sel=null;P.target=null});
}
function frEl(t,c,x){const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e}
function frBtn(txt,cls,tt,fn){const b=frEl('button','fb '+cls,txt);b.type='button';if(tt)b.title=tt;b.addEventListener('click',fn);return b}
function renderFriends(){
  const box=$('frwin');
  if(!FR.open){box.hidden=true;box.innerHTML='';FR.key='';return}
  const key=JSON.stringify([FR.f,FR.inn,FR.out,curWorld]);
  if(key===FR.key&&!box.hidden)return;
  let draft='',hadFocus=false;const old=box.querySelector('input');if(old){draft=old.value;hadFocus=document.activeElement===old}
  FR.key=key;box.hidden=false;box.innerHTML='';
  const h=frEl('h4'),t=frEl('span','',' Friends \u00b7 '+FR.f.length+'/50'),x=frBtn('\u2715','','Close',()=>frToggle(false));x.className='';
  h.appendChild(t);h.appendChild(x);box.appendChild(h);
  const add=frEl('div','fadd'),inp=document.createElement('input');inp.type='text';inp.maxLength=16;inp.placeholder='Player name';inp.value=draft;
  const go=frBtn('Add','','Send a friend request',()=>{const v=inp.value.trim();if(v){frSend('add',v);inp.value=''}});
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter')go.click();else if(e.key==='Escape')frToggle(false)});inp.addEventListener('keyup',e=>e.stopPropagation());
  add.appendChild(inp);add.appendChild(go);box.appendChild(add);
  const body=frEl('div','fbody');box.appendChild(body);
  if(FR.inn.length){
    body.appendChild(frEl('h5','','Requests for you'));
    for(const n of FR.inn){const r=frEl('div','fr');r.appendChild(frEl('span','nm',n));
      r.appendChild(frBtn('Accept','','Become friends with '+n,()=>frSend('accept',n)));r.appendChild(frBtn('\u2715','no sm','Decline',()=>frSend('decline',n)));body.appendChild(r)}
  }
  body.appendChild(frEl('h5','','Friends'));
  if(!FR.f.length)body.appendChild(frEl('div','fe','No friends yet. Type a name above, or tap the heart next to a name in the Online list.'));
  for(const f of FR.f){
    const r=frEl('div','fr '+(f.on?'on':'off'));r.appendChild(frEl('i'));r.appendChild(frEl('span','nm',f.n));
    r.appendChild(frEl('span','sub',f.on?'Lv '+f.lv+(f.w!==curWorld&&W[f.w]?' \u00b7 W'+f.w:''):'offline'));
    r.appendChild(frBtn('\u{1F4AC}','sm','Whisper '+f.n+(f.on?'':' (they get it when they log in)'),()=>whisperTo(f.n)));
    if(f.on&&PARTY.m.length<4&&!PARTY.m.some(x=>x.n===f.n))r.appendChild(frBtn('+','sm','Invite '+f.n+' to your party',()=>partyCmd('invite',f.n)));
    r.appendChild(frBtn('\u2715','no sm','Remove '+f.n+' from your friends',()=>{if(confirm('Remove '+f.n+' from your friends?'))frSend('remove',f.n)}));
    body.appendChild(r);
  }
  if(FR.out.length){
    body.appendChild(frEl('h5','','Requests you sent'));
    for(const n of FR.out){const r=frEl('div','fr');r.appendChild(frEl('span','nm',n));r.appendChild(frEl('span','sub','waiting'));
      r.appendChild(frBtn('Cancel','no sm','Take the request back',()=>frSend('cancel',n)));body.appendChild(r)}
  }
  if(hadFocus)inp.focus();
}
$('bFr').addEventListener('click',()=>{if(!(NET.on&&NET.joined)){say('Friends need the multiplayer server.','#8d9aa2');return}frToggle()});
function monAt(i){const m=mons[i];return m&&m.id===i?m:null}
function netMsg(m){
  switch(m.t){
    case 'kick':{
      /* signed out because the account logged in elsewhere: SAVE FIRST (browser + account), only then drop the session */
      try{if(started&&AUTH.ok)save()}catch(e){}
      try{cloudFlush(true)}catch(e){}try{pmSaveNow()}catch(e){}
      AUTH.ok=false;NET.giveUp=true;if(cloudT){clearTimeout(cloudT);cloudT=0}cloudStr=null;
      authForget();
      try{if(NET.ws)NET.ws.close()}catch(e){}
      setTimeout(()=>{alert(String(m.m||'This account was logged in somewhere else.'));location.reload()},50);break}
    case 'auth':logout();break;
    case 'flush':saveNow();break; /* the server asks us to save right now because this account is logging in on another device */
    case 'pg':NET.ping=(Date.now()%1000000000-(m.i|0)+1000000000)%1000000000;break;
    case 'hello':
      NET.id=m.id;NET.online=m.n|0;time=+m.tm||0;
      if(started&&!NET.joined)netJoin();
      setNetStatus();break;
    case 'on':
      NET.online=m.n|0;NET.counts=m.c||[];
      if(MP&&Math.abs(time-m.tm)>3)time=m.tm;
      setNetStatus();break;
    case 'world':{
      const entering=NET.pendingEnter===m.w;NET.pendingEnter=-1;
      NET.peers.clear();
      for(const i of (m.ps||[]))if(i.id!==NET.id)NET.peers.set(i.id,mkPeer(i));
      MP=true;
      if(entering)arriveWorld(m.w,m.mons);else buildWorld(m.w,m.mons);
      for(const e of (m.ores||[]))if(ores[e[0]])ores[e[0]].cd=e[1];
      if(!entering)xferHide(); /* v5_341 */
      if(!entering)say('Joined the shared world of '+W[m.w].n+' \u00b7 '+(NET.peers.size+1)+' here.',W[m.w].acc);
      break}
    case 's':onSnap(m);break;
    case 'wl':{if(!MP)break;for(const i of (m.ps||[]))if(i&&i.id!==NET.id&&!NET.peers.has(i.id))NET.peers.set(i.id,mkPeer(i));break}
    case 'h':{
      const o=monAt(m.i);if(!o||o.dead)break;
      o.flash=.1;monHitFx(o,!!m.c,false,P.x,P.y);spark(o.x,o.y,m.c?'#ffd36b':'#ffd9a0',m.c?8:4,150,.3,2.4);
      pop(o.x,o.y-o.r-8,String(m.d)+(m.c?'!':''),'#c8d6e5',m.c?15:12);break}
    case 'd':{const o=monAt(m.i);if(o&&!o.dead)killMonster(o,true);break}
    case 'k':{const o=monAt(m.i);if(o)rewardKill(o,m.l===0);break}  /* l:0 = you hit this boss but someone else landed the last hit */
    case 'bs':{ /* boss wave: [id,x,y,bossIdx,maxHp,def,radius,hp,dead,level] */
      if(!MP)break;const out=[];
      for(const e of (m.b||[])){
        const b=BOSSES[e[3]];if(!b||!mons[e[0]])continue;
        const o=monsterAt(e[1],e[2],b,e[9]);
        o.id=e[0];o.maxhp=e[4];o.hp=e[7];o.def=e[5];o.r=e[6];o.tx=o.x;o.ty=o.y;
        mons[e[0]]=o;out.push(o);
      }
      announceBosses(out);break}
    case 'bx':{const o=monAt(m.i);if(o&&!o.dead){o.dead=true;o.dieT=0;o.respawn=1e9;o.pend=false;if(P.target===o)P.target=null;say(o.name+' (Lv '+o.lvl+') has vanished.','#8d9aa2')}break}
    case 'hurt':if(MP&&P.dead<=0&&!inTown()){const o=monAt(m.i); /* v5_340 the hub is safe: a hit the server sent before it learned you were in the hub (slow link) is ignored */
      if(overSolid())break; /* v5_383 up on a roof / platform: ground monsters (the server's included) cannot reach you */
      if(o&&!monCanReach(o))break; /* v5_382 the server does not know the buildings: its monster may stand inside one (next to you / under your feet) while the one you SEE is held outside by the wall. No reach on screen = no hit. */
      if(o)o.atkT=.25;hurtPlayer(Math.max(1,m.d|0),false,o?o.lvl:P.lvl,o);retaliate(o)}break;
    case 'o':if(ores[m.i])ores[m.i].cd=+m.cd||30;break;
    case 'pj':{const i=m.p;if(i&&i.id!==NET.id&&MP){NET.peers.set(i.id,mkPeer(i));say(String(i.n)+' entered the world.','#5fd3a5')}break}
    case 'pl':{const q=NET.peers.get(m.id);if(q){NET.peers.delete(m.id);say(q.name+' left.','#8d9aa2');if(PG.id===m.id)pgClose()}break}
    case 'pi':{const i=m.p,q=i&&NET.peers.get(i.id);if(q){q.sk=i.sk|0;q.lvl=clamp(i.lv|0,1,MAXLV);q.wlv=i.wl|0;q.alv=i.al|0;q.mh=Math.max(1,i.mh|0);{const pk=petKeyClean(i.pt);if(pk!==q.pet){q.pet=pk;q.pf=null}}if(i.eq!==undefined){q.eq=eqClean(i.eq);if(PG.id===q.id)pgRender()}}break}
    case 'fx':if(MP)playFx(m);break;
    case 'pvp':break; /* v5_158 the 30 s flag is gone (PvP modes) */
    case 'pvpno':say(String(m.r||'PvP not allowed here.'),'#8d9aa2');break;
    case 'pvpw':break;
    case 'pbf':if(MP&&P.dead<=0){ /* v5_159 shared party heal / ATK buff from a nearby party mate (server clamps the values) */
      const a=NET.peers.get(m.i|0),v=+m.v||0,who=a?a.name:'Ally';
      if(m.k==='heal'&&v>0){const h=Math.min(maxHp()-P.hp,Math.round(maxHp()*Math.min(.08,v)));if(h>0){P.hp+=h;pop(P.x,P.y-30,'+'+h,'#5fd3a5',15);say(who+' healed you for '+h+'.','#5fd3a5')}}
      else if(m.k==='atk'&&v>0){P.bf=Math.max(P.bfT>0?P.bf:0,Math.min(.15,v));P.bfT=Math.max(P.bfT,8);pop(P.x,P.y-34,'ATK +'+Math.round(Math.min(.15,v)*100)+'%','#ffd36b',14);say(who+' boosted your attack.','#ffd36b')}
    }break;
    case 'phurt':if(MP&&P.dead<=0){
      const a=NET.peers.get(m.i|0);if(a){a.swing=.2}
      let pd=Math.max(1,m.d|0);
      if(P.cls===2&&a&&dist(a.x,a.y,P.x,P.y)<=IG_GUARD_R)pd=Math.max(1,Math.round(pd*(1-IG_GUARD*(1-pvpDom(a.lv))))); /* v5_87 Iron Guardian: melee-range guard */
      hurtPlayer(pd,true,(a&&a.lv)||P.lvl,null,!!m.c);
      if(a&&(!P.target||P.target.dead)&&!inTown()&&P.tp<=0)P.target=a; /* fight back: auto-target whoever hit you */
    }break;
    case 'pdm':{const q=NET.peers.get(m.v|0);if(q){const c=m.c;q.hp=Math.max(0,q.hp-(m.d|0));pop(q.x,q.y-q.r-30,String(m.d|0)+(c?'!':''),c?'#ffd36b':'#ff9a8a',c?17:13)}break}
    case 'ph':{const q=NET.peers.get(m.v|0);if(q){q.hurt=.2;spark(q.x,q.y,'#ffb0a0',5,150,.3,2.4);pop(q.x,q.y-q.r-30,String(m.d|0)+(m.c?'!':''),'#c8d6e5',m.c?15:12)}break}
    case 'pk':{
      P.pvpKills++;
      if(m.b){const g=Math.max(1,(m.lv|0))*PVP_BOUNTY;P.coins+=g;lootIcon('c','&#9679;',g,'#e3b559');pop(P.x,P.y-30,'+'+g,'#e3b559',13);bagLog('+'+g.toLocaleString()+' coins (PvP bounty)','#e3b559');save()}
      say('You defeated '+String(m.n)+(m.b?'.':' (no bounty: killed again too soon).')+' PvP kills: '+(m.k||P.pvpKills),'#ff9a8a',8000);
      if(P.target&&P.target.isPl)P.target=null;break}
    case 'pkf':say(String(m.k)+' defeated '+String(m.v)+' in PvP'+(m.n>1?' (kill #'+m.n+')':'')+'.','#ff8a7a',8000);break;
    case 'sys':say(String(m.m),'#e3b559',12000);break;
    case 'pm':{const out=m.d==='to',nm=String(m.n);
      if(!out)PM_LAST=nm;
      {const Q=out?P:NET.peers.get(m.id);if(Q)setBubble(Q,String(m.m),out?'#d9b8ff':'#ff9ee8',true)}
      if(!out){const k=pcKey(nm),showing=cpOpen()&&CP.cur==='pm:'+k;if(!showing)feed('[Whisper] '+nm+': '+String(m.m),'#ff9ee8',12000)}
      pcAdd(nm,String(m.m),out,m.id,{off:!!m.off,ts:m.ts|0});break}
    case 'party':setParty(m.m||[],m.l);break;
    case 'kp':{const o=monAt(m.i);if(o){const x=Math.max(1,Math.round(o.exp*Math.max(.1,Math.min(1,1-(P.lvl-o.lvl)*.04))*clamp(+m.f||0,0,1)));gainExp(x);feed('Party share: +'+x+' EXP ('+o.name+')','#8ff0b0')}break}
    case 'pchat':{
      const mine=m.id===NET.id,nm=String(m.n),txt=String(m.m),q=mine?P:NET.peers.get(m.id),pm=PARTY.m.find(x=>x.id===m.id),wi=CP.who.get(nm.toLowerCase());
      const sk=mine?SKIN:q?q.sk:wi?wi.sk:0,lv=mine?P.lvl:pm?pm.lv:q?q.lvl:0;
      if(!mine&&q)CP.who.set(nm.toLowerCase(),{sk:sk,lv:lv});
      const showing=cpOpen()&&(CP.cur==='party'||CP.cur==='all');
      if(!showing)feed('[Party] '+nm+': '+txt,'#8ff0b0',16000);
      cpPush({k:'pty',n:nm,m:txt,me:mine,sk:sk,lv:lv});
      if(q)setBubble(q,txt,'#8ff0b0',false);break}
    case 'pinv':pinvShow(m.n,m.s);break;
    case 'fl':setFriends(m);break;
    case 'trade':tradeNet(m);break; /* v5_364 */
    case 'mkt':mktNet(m);break; /* v5_364 */
    case 'freq':finvShow(m.n);break;
    case 'cmd':runCmd(String(m.m));break;
    case 'chat':{
      const mine=m.id===NET.id,wt=(MP&&m.w!==curWorld)?(W[m.w]?W[m.w].n:'?'):'',tag=wt?' ['+wt+']':'';
      const nm=String(m.n),txt=String(m.m),q=mine?P:NET.peers.get(m.id);
      let info=CP.who.get(nm.toLowerCase());
      if(mine)info={sk:SKIN,lv:P.lvl};else if(q)info={sk:q.sk,lv:q.lvl};
      if(info)CP.who.set(nm.toLowerCase(),info);
      feed(nm+tag+': '+txt,mine?'#e8e0ca':'#bfe3ff',16000);
      cpPush({k:'chat',n:nm,m:txt,me:mine,sk:info?info.sk:0,lv:info?info.lv:0,wt:wt});
      if(q)setBubble(q,txt,mine?'#e3b559':'#bfe3ff',false);break}
  }
}
function onSnap(m){
  if(!MP)return;
  const L=m.m||NONE;
  for(let k=0;k<L.length;k++){
    const e=L[k],o=mons[e[0]];
    if(!o||o.id!==e[0])continue;
    if(o.dead){o.dead=false;o.pend=false;o.dieT=0;o.x=e[1];o.y=e[2];o.lx=undefined} /* respawned */
    o.tx=e[1];o.ty=e[2];
    if(!(o.predT>0&&e[3]>o.hp))o.hp=e[3];
    o.hpAuth=e[3]; /* v5_315 the server's own health value (o.hp also holds the predicted one) */
    if(e[3]>0)o.pend=false;
    const st=e[4]&3;o.state=st===1?'chase':st===2?'return':'idle';
    if((e[4]&8)&&!(o.atkT>0))o.atkT=.25;
    o.wx=(Math.abs(o.tx-o.x)>.4||Math.abs(o.ty-o.y)>.4)?1:0;
  }
  let unk=false;const snow=performance.now();
  for(const e of (m.p||NONE)){
    const q=NET.peers.get(e[0]);if(!q){unk=true;continue}
    q.seen=snow;
    q.tx=e[1];q.ty=e[2];q.face=e[3];q.hp=e[4];peerSample(q,e[1],e[2]);
    const f=e[5];q.dead=(f&1)?1.5:0;q.bfT=(f&2)?1:0;q.sh=(f&4)?1:0;q.pm=(f>>5)&3;q.pvp=q.pm>=2; /* v5_158 bits 5-6 = PvP mode; red name + swords for Hostile / Carnal */
  }
  /* v5_251 a player the server reports but I do not have (a missed 'joined' message) -> ask for the list; a player I have but the server no longer reports for 4 s is a ghost -> remove */
  if(unk&&snow-(NET.whoT||0)>2500){NET.whoT=snow;netSend({t:'who'})}
  for(const [id,q] of NET.peers){if(snow-(q.seen||snow)>4000){NET.peers.delete(id);if(PG.id===id)pgClose()}}
  if(m.dd)for(const id of m.dd){const o=monAt(id);if(o&&!o.dead)killMonster(o,true)}
  if(m.tm!==undefined)time+=(m.tm-time)*.2;
}
/* other players: positions arrive ~15x/s with network jitter. They are buffered and shown PEER_DELAY seconds late, interpolated linearly
   between the two samples around that moment, so they glide at their real speed instead of chasing the latest packet. */
const PEER_DELAY=.2; /* v5_166 was .12 (< 2 updates): any late packet ran the buffer dry and the player froze, then jumped */
/* v5_163 remote players: (1) a dash / teleport skill (one update that jumps > PEER_BLINK units) now draws a trail + rings at both ends, so it reads as a skill and not as a glitch;
   (2) after a lag spike (> .25 s without an update) the player no longer freezes and then zips: the catch-up slide lasts as long as running that distance really takes (PEER_RUN units/s),
   and only a huge jump (respawn, Home Scroll, world change: > PEER_SNAP) snaps. A standing player that starts moving (first step is short) still does not slide from the old spot. */
const PEER_BLINK=110,PEER_SNAP=900,PEER_RUN=450,PEER_STILL=70;
function peerBlinkFx(ox,oy,nx,ny){
  if(time-blkNetT<.9)return; /* v5_363 the 'bk' message already draws the real trail */
  const d=Math.hypot(nx-ox,ny-oy),col='#c7b8ff';
  if(d<=700)for(let j=0;j<=10;j++)spark(ox+(nx-ox)*j/10,oy+(ny-oy)*j/10,col,2,60,.4,2.4);
  ring(ox,oy,36,col);ring(nx,ny,50,col,'whirl');spark(nx,ny,col,10,200,.4,2.6);
}
function peerSample(q,x,y){
  const t=performance.now()/1000,b=q.buf||(q.buf=[]),l=b[b.length-1];let tt=t;
  if(l&&l.x===x&&l.y===y)return;                                  /* repeated position: keep the longer segment, no stutter */
  if(l){
    const d=Math.hypot(x-l.x,y-l.y),gap=t-l.t;
    if(gap<=.25){ /* regular update */
      tt=Math.min(Math.max(t,l.t+.045),l.t+.09);if(Math.abs(tt-t)>.15)tt=t; /* v5_166 even out arrival jitter: stamps stay 45-90 ms apart (updates are really 66 ms apart) */
      if(d>PEER_BLINK){peerBlinkFx(l.x,l.y,x,y);if(d>400){b.length=0;q.x=x;q.y=y}} /* dash / teleport skill */
    }else if(d>PEER_SNAP){peerBlinkFx(l.x,l.y,x,y);b.length=0;q.x=x;q.y=y}  /* respawn / Home Scroll / world change */
    else if(d>=PEER_STILL){b.push({t:Math.max(l.t+.02,t-Math.min(.6,Math.max(.066,d/PEER_RUN))),x:l.x,y:l.y})} /* lag catch-up: slide at running speed instead of a freeze + zip */
    else b.push({t:t-.066,x:l.x,y:l.y});                            /* was standing still: do not slide during the pause */
  }
  b.push({t:tt,x,y});if(b.length>16)b.shift();
}
/* v5_331 once per drawn frame, after all the game steps of that frame: moving = faster than 3 units per second over the whole frame (before: more than .05 units in one step) */
function peerMotion(){for(const q of NET.peers.values()){const t=q.accT||0;if(t>0)q.mvAmt+=((q.accD/t>3?1:0)-q.mvAmt)*Math.min(1,t*10);q.accD=0;q.accT=0}}
function updatePeers(dt){
  const k=Math.min(1,dt*12),rt=performance.now()/1000-PEER_DELAY;
  for(const q of NET.peers.values()){
    if(!(isFinite(q.x)&&isFinite(q.y))){q.x=q.tx;q.y=q.ty;q.buf=[]}
    const ox=q.x,oy=q.y,b=q.buf;
    if(b&&b.length){
      while(b.length>2&&b[1].t<=rt)b.shift();
      const a=b[0],c=b[1];let tx,ty;
      if(!c||rt>=(c.t)){const l=b[b.length-1];tx=l.x;ty=l.y}
      else if(rt<=a.t){tx=a.x;ty=a.y}
      else{const f=(rt-a.t)/(c.t-a.t);tx=a.x+(c.x-a.x)*f;ty=a.y+(c.y-a.y)*f}
      const dd=Math.hypot(tx-q.x,ty-q.y); /* v5_166 ease the last few units so small timing hiccups do not show; real dashes / teleports (> 150) still go straight there */
      if(dd>150)(q.x=tx,q.y=ty);else{const e=1-Math.exp(-dt*30);q.x+=(tx-q.x)*e;q.y+=(ty-q.y)*e}
    }else{const dx=q.tx-q.x,dy=q.ty-q.y;
      if(dx*dx+dy*dy>160000){q.x=q.tx;q.y=q.ty}else{q.x+=dx*k;q.y+=dy*k}}
    const mvd=Math.hypot(q.x-ox,q.y-oy);
    q.accD=(q.accD||0)+mvd;q.accT=(q.accT||0)+dt;q.anim+=mvd*.07;   /* v5_331 'is it moving' is judged once per drawn frame in peerMotion(), not per game step: with several steps in a frame the smoothing above moves them 78 % / 17 % / 4 % of the gap, which made walk / idle flicker (shivering) */
    if(q.dg){const u=(performance.now()/1000-q.dgS)/DASH_T;if(u>=1||q.dead)q.dg=0;else q.dgU=u}   /* v5_304 another player's dodge animation */
    q.swing-=dt;q.hurt-=dt;
    {if(q.jzAt&&performance.now()/1000-q.jzAt>5)q.jzT=0;q.jz=(q.jz||0)+((q.jzT||0)-(q.jz||0))*Math.min(1,dt*18)} /* v5_170 their height, from 'jz' messages */
    if(Math.cos(q.face)>.1)q.dir=1;else if(Math.cos(q.face)<-.1)q.dir=-1;
  }
}
/* v5_382 can the monster I SEE reach me? Server reach (m.r + 14 + 4, from server positions) + slack for interpolation / latency / my own movement. Used to drop 'hurt' hits from a monster the walls keep away from me. */
const MON_HIT_SLACK=40;
function monCanReach(o){return dist(o.x,o.y,P.x,P.y)<=o.r+P.r+4+MON_HIT_SLACK+Math.min(o.spd||0,260)*.2}
function updateMonstersMP(dt){
  const k=Math.min(1,dt*12);
  for(const m of mons){
    if(m.flash>0)m.flash-=dt;if(m.hitT>0)m.hitT-=dt;
    if(m.predT>0)m.predT-=dt;
    /* v5_339 a predicted kill (hp 0, waiting for the server's 'd') fades out at once instead of standing there at 0 hp while a slow connection delivers the message. It comes back by itself if the
       server says it is still alive (onSnap hp > 0 clears pend). If nothing confirms it for 4 s it is hidden as a ghost; a later snapshot entry brings it back (onSnap 'respawned'). */
    if(m.pend){m.pendT=(m.pendT||0)+dt;if(m.pendT>4){m.dead=true;m.dieT=0;m.pend=false;m.pendT=0;if(P.target===m)P.target=null}}else m.pendT=0;
    if(m.dead){m.dieT=Math.max(0,(m.dieT||0)-dt);continue}
    m.atkT=Math.max(0,(m.atkT||0)-dt);
    if(m.tx!==undefined){const dx=m.tx-m.x,dy=m.ty-m.y;if(dx*dx+dy*dy>90000){m.x=m.tx;m.y=m.ty}else{m.x+=dx*k;m.y+=dy*k}}
    monSolid(m); /* v5_381 the server does not know the buildings: keep the drawn / hit position of a monster out of them (it slides along the wall) */
  }
}
/* other players' skill effects: purely visual, they never deal damage here (their own client reports that to the server) */
function playFx(m){
  const q=NET.peers.get(m.id),col=/^#[0-9a-f]{6}$/i.test(m.c)?m.c:'#cfe8ff',x=+m.x||0,y=+m.y||0;
  switch(m.k){
    case 'pr':{
      const an=Array.isArray(m.a)?m.a.slice(0,9):[];
      for(const g of an)if(typeof g==='number')projs.push({x,y,vx:Math.cos(g)*520,vy:Math.sin(g)*520,life:.7,l0:.7,dmg:0,hit:new Set(),ang:g,col,cos:true});
      if(q&&typeof an[0]==='number'){q.face=an[0];q.swing=.2}
      break}
    case 'bk':blinkRemote(m.p,col);break; /* v5_363 another player's blink trail */
    case 'ri':ring(x,y,clamp(+m.r||100,20,400),col,m.q==='whirl'?'whirl':0);if(m.s)spark(x,y,col,18,240,.5,2.6);break;
    case 'mt':{const r=clamp(+m.r||110,20,400);ring(x,y,r,col);ring(x,y,r*.6,col);delayed.push({t:.7,f:()=>{ring(x,y,r,col,'whirl');spark(x,y,col,30,300,.7,3.2)}});break}
    case 'ch':{
      const p=Array.isArray(m.p)?m.p.slice(0,40):[];
      for(let i=0;i+3<p.length;i+=4){
        for(let k=0;k<7;k++)spark(p[i]+(p[i+2]-p[i])*k/7,p[i+1]+(p[i+3]-p[i+1])*k/7,col,1,40,.35,2.4);
        ring(p[i+2],p[i+3],40,col);
      }
      break}
    case 'sw':if(q){q.swing=.18;q.skT='';q.face=+m.f||0;const bc=(q.sk>>>21)&7;if(BASIC_RANGE[bc]&&projs.length<200&&dist(q.x,q.y,P.x,P.y)<1600){const l=BASIC_RANGE[bc]*BASIC_STAND/BASIC_PSPD;projs.push({x:q.x,y:q.y,vx:Math.cos(q.face)*BASIC_PSPD,vy:Math.sin(q.face)*BASIC_PSPD,life:l,l0:l,dmg:0,hit:new Set(),ang:q.face,col:BASIC_COL[bc],cos:true,sc:BASIC_PSC})}else if(bc<3&&dist(q.x,q.y,P.x,P.y)<900)skfxCast({t:(basicSwN^=1)?'basic_a':'basic_b',cls:bc,x:q.x,y:q.y,face:q.face,r:70,col:MELEE_BASIC_COL[bc]})}break; /* v5_343 other players' ranged normal attack: a cosmetic bolt over the usual standing distance */
    case 'pp':{ /* v5_353 another player's real pet position / attack counter (cosmetic) */
      const px=+m.x,py=+m.y;if(!q||!q.pet||!isFinite(px)||!isFinite(py))break;   /* (x / y above turn a bad number into 0: check the raw values) */
      const n=(+m.n|0)&1023,fresh=peerPetLive(q);
      if(fresh&&q.pr.n!==n){q.petAtkAt=time;q.petAtkN=(q.petAtkN|0)+1;q.fightUntil=time+4}   /* their pet struck: play its attack animation */
      if(+m.f)q.fightUntil=Math.max(q.fightUntil||0,time+1.2);
      q.pr={x:clamp(px,-1e5,1e5),y:clamp(py,-1e5,1e5),n,w:(m.yw===undefined||!isFinite(+m.yw))?undefined:+m.yw,t:performance.now()};
      break}
    case 'tl':{ /* v5_352 another player's telegraph: the red area of the skill they just pressed (before its hit lands). Cosmetic only. */
      if(!TELE_ON)break;const A=Array.isArray(m.a)?m.a.slice(0,6):[];
      for(let i=tele.length-1;i>=0;i--)if(tele[i].oid===m.id)tele.splice(i,1);
      for(const g of A){if(!Array.isArray(g))continue;const n=g.slice(1).map(Number);if(n.length<3||n.some(v=>!isFinite(v)))continue;let e=null;
        if(g[0]==='c')e={k:'c',x:n[0],y:n[1],r:clamp(n[2],5,700)};
        else if(g[0]==='l'&&n.length>=5)e={k:'l',x:n[0],y:n[1],ang:n[2],L:clamp(n[3],5,900),w:clamp(n[4],3,300)};
        else if(g[0]==='a'&&n.length>=5)e={k:'a',x:n[0],y:n[1],ang:n[2],r:clamp(n[3],5,900),h:clamp(n[4],.02,1.6)};
        if(e&&tele.length<12)tele.push(Object.assign({col:'#ff2a1a',t:0,max:SKILL_WIND+.3,oid:m.id},e))}
      break}
    case 'an':if(q){q.skT=String(m.s||'').slice(0,14);q.skTi=(q.skTi|0)+1;q.swing=.2;if(dist(q.x,q.y,P.x,P.y)<1600)skfxCast({t:q.skT,cls:(q.sk>>>21)&7,x:q.x,y:q.y,face:q.face,r:150,col:col})}break;   /* v5_322 another player's skill: its move (anim3d.js) */
    case 'em':if(q){q.emo={n:String(m.e||'').slice(0,12)||null,id:(q.emo?q.emo.id:0)+1}}break;   /* v5_322 another player's emote (/dance ...) */
    case 'ac':if(q){q.act={n:String(m.e||'').slice(0,12),id:(q.act?q.act.id:0)+1}}break;   /* v5_322 another player's one-shot move (drinking ...) */
    case 'dg':if(q){q.dg=clamp(m.d|0,1,3);q.dgS=performance.now()/1000;q.dgU=0;q.face=+m.f||0}break; /* v5_304 dodge: 1 forward roll, 2 side roll, 3 back dive */
    case 'jz':if(q){q.jzT=clamp(+m.z||0,0,400);q.jzAt=performance.now()/1000}break; /* v5_170 another player's height above the ground (jumping / standing on a structure) */
    case 'sp':{ /* v5_165 another player's spirits (visual only) */
      if(!q)break;const a=Array.isArray(m.a)?m.a:[],list=[];
      for(let kd=1;kd<=4;kd++){const n=clamp(a[kd-1]|0,0,6);for(let j=0;j<n;j++)list.push({k:kd,col,fz:m.f?1:0})}
      q.spx=list.length?{e:performance.now()/1000+clamp(+m.t||0,0,20),list}:null;break}
  }
}
/* v5_248 the Here / Online window can be dragged by its title bar (position remembered) and collapsed to just the title bar */
const OLUI=(()=>{let o={};try{o=JSON.parse(localStorage.getItem('al_onlineui')||'{}')||{}}catch(e){}return{c:!!o.c,x:typeof o.x==='number'?o.x:null,y:typeof o.y==='number'?o.y:null}})();
function onlUiSave(){try{localStorage.setItem('al_onlineui',JSON.stringify(OLUI))}catch(e){}}
function onlPlace(){
  const b=$('online');
  b.classList.toggle('olc',OLUI.c);
  if(OLUI.x===null){b.style.left=b.style.top=b.style.right=b.style.maxHeight='';return}
  const r=$('hud').getBoundingClientRect(),w=b.offsetWidth||170,h=b.offsetHeight||60;
  const x=clamp(OLUI.x*r.width,0,Math.max(0,r.width-w)),y=clamp(OLUI.y*r.height,0,Math.max(0,r.height-h));
  b.style.right='auto';b.style.left=x+'px';b.style.top=y+'px';b.style.maxHeight=Math.max(56,r.height-y-8)+'px';
}
(function(){
  const b=$('online');let d=null;
  b.addEventListener('pointerdown',e=>{
    const h=e.target.closest&&e.target.closest('h4');
    if(!h||e.target.closest('button')||e.button>0)return;
    const r=b.getBoundingClientRect();d={dx:e.clientX-r.left,dy:e.clientY-r.top,id:e.pointerId};b.classList.add('drag');e.preventDefault()});
  window.addEventListener('pointermove',e=>{
    if(!d||e.pointerId!==d.id)return;
    const hr=$('hud').getBoundingClientRect(),w=b.offsetWidth,h=b.offsetHeight;
    OLUI.x=clamp(e.clientX-d.dx-hr.left,0,Math.max(0,hr.width-w))/hr.width;OLUI.y=clamp(e.clientY-d.dy-hr.top,0,Math.max(0,hr.height-h))/hr.height;onlPlace()});
  const end=e=>{if(!d||(e&&e.pointerId!==d.id))return;d=null;b.classList.remove('drag');onlUiSave()};
  window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);
  b.addEventListener('dblclick',e=>{if(e.target.closest&&e.target.closest('h4')&&!e.target.closest('button')){OLUI.x=OLUI.y=null;onlUiSave();onlPlace()}});
  window.addEventListener('resize',onlPlace);
})();
function renderOnline(){
  const box=$('online');
  if(!MP){if(!box.hidden){box.hidden=true;NET.olKey=''}return}
  /* v5_247: nearest player first (order refreshed at most every 1.5 s so rows do not jump under a tap); every player is listed, the list scrolls */
  const list=[...NET.peers.values()],now=performance.now();
  if(!NET.olOrd||now-NET.olOrdT>1500){list.sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y));NET.olOrd=list.map(q=>q.id);NET.olOrdT=now}
  else{const ix=new Map(NET.olOrd.map((id,i)=>[id,i]));list.sort((a,b)=>(ix.has(a.id)?ix.get(a.id):1e9)-(ix.has(b.id)?ix.get(b.id):1e9))}
  const key=list.length+':'+NET.online+':'+PARTY.m.length+':'+FR.f.length+':'+FR.out.length+':'+list.map(q=>q.id+q.name+q.lvl+(q.pvp?'!':'')+(PARTY.ids.has(q.id)?'p':'')).join('|');
  if(key===NET.olKey)return;
  const oldL=box.querySelector('.olist'),st=oldL?oldL.scrollTop:0;
  NET.olKey=key;box.hidden=false;box.innerHTML='';
  const h=document.createElement('h4'),ht=document.createElement('span'),hx=document.createElement('button');ht.textContent='Here \u00b7 '+(list.length+1)+'  \u00b7  Online \u00b7 '+NET.online;h.appendChild(ht);
  const hc=document.createElement('button');hc.type='button';hc.className='wx2';hc.textContent=OLUI.c?'+':'\u2013';hc.title=OLUI.c?'Expand the list':'Collapse the list';hc.setAttribute('aria-label',hc.title);
  hc.addEventListener('click',e=>{e.stopPropagation();OLUI.c=!OLUI.c;onlUiSave();NET.olKey='';renderOnline()});
  const hb=document.createElement('span');hb.className='ohb';hb.appendChild(hc);
  hx.type='button';hx.className='wx2';hx.textContent='\u2715';hx.title='Close';hx.setAttribute('aria-label','Close');hx.addEventListener('click',e=>{e.stopPropagation();if(ONL_OPEN)$('bParty').click()});hb.appendChild(hx);h.appendChild(hb);box.appendChild(h);
  onlPlace();
  const ol=document.createElement('div');ol.className='olist';box.appendChild(ol);
  for(const q of list){
    const r=document.createElement('div');const inP=PARTY.ids.has(q.id);r.className='pn'+(q.pvp?' pvp':'')+(inP?' pty':'');r.title='Tap to whisper';r.addEventListener('click',()=>whisperTo(q.name));
    const a=document.createElement('span'),b=document.createElement('span');a.textContent=(q.pvp?'\u2694 ':'')+q.name;b.textContent='Lv '+q.lvl;r.appendChild(a);r.appendChild(b);
    if(frIs(q.name))r.classList.add('fr');
    else{const hv=document.createElement('span');hv.className='fadd2';hv.textContent='\u2665';hv.title=FR.out.some(n=>n.toLowerCase()===q.name.toLowerCase())?'Friend request already sent to '+q.name:'Send '+q.name+' a friend request';hv.addEventListener('click',e=>{e.stopPropagation();frCmd('friend',q.name)});r.appendChild(hv)}
    if(!inP&&PARTY.m.length<4){const v=document.createElement('span');v.className='inv';v.textContent='+';v.title='Invite '+q.name+' to your party';v.addEventListener('click',e=>{e.stopPropagation();partyCmd('invite',q.name)});r.appendChild(v)}
    ol.appendChild(r);
  }
  ol.scrollTop=st;
}
/* ---------- chat commands: type /help in chat. On the server only -admin accounts may use them; boss/bossclear/who/announce run on the server, the rest run here. ---------- */
const CMDHELP=[
 'Spawn:  /boss [1-5] [level]  \u00b7 /bossclear  \u00b7 /bosses (list + distance)  \u00b7 /gotoboss',
 'Me:  /heal  \u00b7 /god (invincible on/off)  \u00b7 /speed 0.5-5  \u00b7 /home  \u00b7 /where',
 'Stats:  /lvl N  \u00b7 /exp N  \u00b7 /coins N  \u00b7 /ore N  \u00b7 /pots N  \u00b7 /gear [grade] [common|rare|epic|legendary] [count]',
 'Reset:  /coinsreset (coins to 0)  \u00b7 /orereset (ore to 0)  \u00b7 /walletreset (both)   also /coins reset  \u00b7 /ore reset',
 'Pets:  /pet [species] [class] [count] (species: chicken dragon fairy phoenix tiger wolf random \u00b7 class: F E D C B A S)  \u00b7 /egg [count]  \u00b7 /petreset (remove every pet and egg)',
 'Forge:  /forge (show levels)  \u00b7 /forge [slot|all] 0-'+FORGE_MAX+' (set forge level)  \u00b7 /forgereset [slot|all] (back to 0)  \u00b7 slots: wpn wpn2 robe ear neck ring brace glove belt legs boot',
 'View:  /minimap 500-'+3080*MAP_K+' | max | min (radar range, default 2000; max = full map radius)',
 'Party:  /invite name  \u00b7 /accept  \u00b7 /decline  \u00b7 /leave  \u00b7 /p message or the Party chat tab  \u00b7 leader: /kick name  \u00b7 /leader name  \u00b7 /disband',
 'Friends:  /friend name (send a request)  \u00b7 /friend accept [name]  \u00b7 /friend decline [name]  \u00b7 /unfriend name  \u00b7 /friends (open the window)',
 'Private:  /w name message  \u00b7 /r message (reply)  \u00b7 or tap a name in the Here list',
 'Quest:  J or tap the quest line under your HP bar = quest log  \u00b7 /quest (log)  \u00b7 /questreset (start the quests over; worlds that need a quest are sealed again)  \u00b7 admin: /questskip [fill] \u00b7 /questdone [n|all]',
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
  help(){for(const l of CMDHELP)say(l,'#e3b559',14000)},
  heal(){P.hp=maxHp();P.qi=maxQi();say('Fully healed.','#8ff0c4')},
  god(){P.god=!P.god;say('Invincible: '+(P.god?'ON':'OFF'),'#e3b559')},
  speed(a){const v=clamp(CMDNUM(a[0],1),.5,5);P.spdMul=v;say('Move speed x'+v,'#e3b559')},
  home(){P.x=C;P.y=C+110;P.target=null;P.mv=null;P.task=null;say('Teleported to the hub.','#d2b4ff')},
  where(){say(W[curWorld].n+' \u00b7 x '+Math.round(P.x)+', y '+Math.round(P.y)+' \u00b7 '+Math.round(dist(P.x,P.y,C,C))+' from the hub \u00b7 Lv '+P.lvl,'#8d9aa2',9000)},
  lvl(a){const n=clamp(CMDNUM(a[0],P.lvl)|0,1,MAXLV);P.lvl=n;P.exp=0;P.hp=maxHp();P.qi=maxQi();buildBar();save();say('Level set to '+n+'.','#e3b559')},
  exp(a){const n=Math.max(0,CMDNUM(a[0],0)|0);if(n)gainExp(n);say('+'+n.toLocaleString()+' EXP','#e3b559')},
  coins(a){if(isReset(a[0])){CMDS.coinsreset();return}const n=CMDNUM(a[0],1000)|0;P.coins=clamp(P.coins+n,0,2e9);save();say('Coins: '+P.coins.toLocaleString(),'#e3b559')},
  ore(a){if(isReset(a[0])){CMDS.orereset();return}const n=CMDNUM(a[0],100)|0;P.ore=clamp(P.ore+n,0,2e9);save();say('Ore: '+P.ore.toLocaleString(),'#7fe0ee')},
  /* v5_200 admin: set coins / ore back to zero (also /coins reset, /ore reset, /coins zero ...) */
  coinsreset(){P.coins=0;save();refreshCurrencyUi();say('Coins reset to 0.','#e3b559')},
  orereset(){P.ore=0;save();refreshCurrencyUi();say('Ore reset to 0.','#7fe0ee')},
  walletreset(){P.coins=0;P.ore=0;save();refreshCurrencyUi();say('Coins and ore reset to 0.','#e3b559')},
  resetcoins(){CMDS.coinsreset()},resetore(){CMDS.orereset()},resetwallet(){CMDS.walletreset()},
  /* v5_200 admin: /pet [species] [class] [count]  -> gives pets straight into the bag (no egg needed). Chicken has no class. Every argument is optional and may come in any order. */
  pet(a){
    let s=-1,c=0,n=1,rs=false;
    for(const w0 of a){const w=String(w0).toLowerCase();
      if(w==='random'||w==='any'||w==='r'){rs=true;continue}
      const si=PET_SP.findIndex(q=>q.n.toLowerCase()===w||(w.length>=3&&q.n.toLowerCase().startsWith(w)));if(si>=0){s=si;continue}
      const ci=PET_CLS.indexOf(w.toUpperCase());if(ci>=0&&w.length===1){c=ci;continue}
      if(/^x?\d+$/.test(w)){n=clamp(parseInt(w.replace('x',''),10)||1,1,999);continue}
      say('Usage: /pet [species] [class] [count]   species: '+PET_SP.map(q=>q.n.toLowerCase()).join(' ')+' random   class: '+PET_CLS.join(' ')+'   e.g. /pet dragon S 2','#d9503f');return}
    const given=[];
    for(let i=0;i<n;i++){
      const sp=s>=0&&!rs?s:1+Math.floor(rnd()*(PET_SP.length-1)),cl=sp===0?0:c;
      const k=petKey(sp,cl);if(!(petsObj()[k]>0)&&!given.includes(k)&&bagCount()+given.length>=BAG_CAP){say('Bag full - '+i+' of '+n+' pets given. Make room first.','#8d9aa2');break}
      petAdd(sp,cl,1);if(!given.includes(k))given.push(k)}
    if(!given.length)return;
    save();if(!$('bag').hidden)renderBag();
    say('Added '+(n>1?n+' pets: ':'a pet: ')+given.map(k=>{const p=petParse(k);return petName(p.s,p.c)}).join(', ')+'.','#ffe14a',6000)},
  egg(a){const n=clamp(CMDNUM(a[0],1)|0,1,9999);P.eggs=clamp((P.eggs|0)+n,0,99999);save();if(!$('bag').hidden)renderBag();say('Pet Eggs: '+P.eggs.toLocaleString(),'#f4ecd8')},
  petreset(){P.pets={};P.eggs=0;P.pet=null;P.pf=null;petComb=null;if(typeof bagSel==='string'&&(bagSel==='egg'||bagSel.indexOf('pet_')===0))bagSel=null;save();if(!$('bag').hidden)renderBag();say('All pets and eggs removed.','#e3b559')},
  pots(a){const n=CMDNUM(a[0],10)|0;for(const k of ['hp','ck','qi','tp'])P.pots[k]=clamp(P.pots[k]+n,0,POT_MAX);save();say('Potions and scrolls '+(n>=0?'+':'')+n+' each.','#e3b559')},
  minimap(a){const w=String(a[0]||'').toLowerCase();MINI_MAX=w==='max';if(!MINI_MAX)MINI_R=w==='min'?500:clamp(CMDNUM(a[0],2000),500,3080*MAP_K);say('Minimap range: '+(MINI_MAX?RIM+' units (maximum radius = whole map)':MINI_R+' units.'),'#e3b559')},
  boss(a){bossNear(clamp(CMDNUM(a[0],1)|0,1,BOSS_MAX),CMDNUM(a[1],0)|0)},
  bossclear(){let n=0;for(const m of mons)if(m.boss&&!m.dead){m.dead=true;m.dieT=0;m.respawn=1e9;n++}say('Removed '+n+' boss(es).','#e3b559')},
  bosses(){
    const L=mons.filter(m=>m.boss&&!m.dead).sort((p,q)=>dist(p.x,p.y,P.x,P.y)-dist(q.x,q.y,P.x,P.y));
    if(!L.length){say('No bosses alive. Try /boss','#8d9aa2');return}
    const dirs=['E','SE','S','SW','W','NW','N','NE'];
    for(const m of L)say(m.name+' Lv '+m.lvl+' \u00b7 '+Math.round(dist(m.x,m.y,P.x,P.y))+' away to the '+dirs[Math.round(((Math.atan2(m.y-P.y,m.x-P.x)+6.2832)%6.2832)/.7854)%8],'#ff9a6a',12000)},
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
  /* v5_143 admin: set / reset forge level. The level belongs to the SLOT (wpn / robe use the Blade / Robe level), so it works with or without an item worn. */
  forge(a){
    const sl=forgeSlots(a[0]);
    if(a.length===0){say('Forge levels: '+GEAR.map(q=>q.k+' +'+P.gear[q.k].lv).join(' \u00b7 '),'#e3b559');return}
    let keys=sl,val=a.length>1?a[1]:a[0];
    if(a.length===1&&!isNaN(parseFloat(a[0]))){keys=GEAR.map(q=>q.k);val=a[0]} /* "/forge 50" = every slot */
    if(!keys||keys.length===0||isNaN(parseFloat(val))){say('Usage: /forge [slot|all] 0-'+FORGE_MAX+'   slots: '+GEAR.map(q=>q.k).join(' '),'#d9503f');return}
    const n=clamp(parseFloat(val)|0,0,FORGE_MAX);
    forgeApply(keys,n);say('Forge level set to +'+n+' on '+(keys.length===GEAR.length?'all slots':keys.join(', '))+'.','#e3b559')},
  forgereset(a){
    const keys=a.length?forgeSlots(a[0]):GEAR.map(q=>q.k);
    if(!keys||keys.length===0){say('Usage: /forgereset [slot|all]   slots: '+GEAR.map(q=>q.k).join(' '),'#d9503f');return}
    forgeApply(keys,0);say('Forge level reset to +0 on '+(keys.length===GEAR.length?'all slots':keys.join(', '))+'.','#e3b559')},
  quest(){qOpenDlg(null)},
  /* v5_386 admin testing: /questskip = finish the quest step in progress (starts this world's quest if none; ignores level / distance / cost; the last step pays the reward), /questskip fill = only fill its progress,
     /questdone [n|all] = mark quests 1..n finished (default: this world's) so the next worlds open */
  questskip(a){qDevSkip(a[0]==='fill')},
  questdone(a){qDevDone(a[0])},
  questreset(){P.q={d:{},a:null,t:0};save();qHud();say('Quests reset (the worlds that need a quest are sealed again, starting at World 2).','#e3b559')},
  who(){say('/who needs the multiplayer server.','#8d9aa2')},
  announce(){say('/announce needs the multiplayer server.','#8d9aa2')},
  backup(){say('/backup needs the multiplayer server.','#8d9aa2')}
};
function runCmd(line){
  if(!started)return;
  const f=line.trim().split(/\s+/),c=f[0].replace(/^\//,'').toLowerCase();
  if(CMDS[c]&&Object.prototype.hasOwnProperty.call(CMDS,c)){try{CMDS[c](f.slice(1))}catch(e){say('Command failed: '+e.message,'#d9503f')}}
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
  if(c==='all')return m.k==='chat'||m.k==='pty'||(m.k==='sys'&&CPREF.sys)||(m.k==='pm'&&CPREF.pm);
  if(c==='party')return m.k==='pty';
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
  else if(m.k==='pm'&&!m.me){const t=CP.th.get(m.th);if(t&&!(open&&c==='pm:'+m.th))t.un=Math.min(99,t.un+1)}
  cpSched();
}
function cpSched(){if(CP.raf)return;CP.raf=requestAnimationFrame(()=>{CP.raf=0;cpRender()})}
function cpClearUn(){
  const c=CP.cur;
  if(c==='all'){CP.un.world=0;CP.un.party=0;if(CPREF.sys)CP.un.sys=0}
  else if(c==='party')CP.un.party=0;
  else if(c==='world')CP.un.world=0;
  else if(c==='sys')CP.un.sys=0;
  else{const t=CP.th.get(c.slice(3));if(t)t.un=0}
}
function cpBadges(){
  let pm=0;CP.th.forEach(t=>pm+=t.un);
  const tot=CP.un.world+CP.un.party+pm,txt=tot>99?'99+':String(tot);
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
    fr.appendChild(cpEl('div','hint',c.startsWith('pm:')?'Say something to '+CP.th.get(c.slice(3)).name+'. Only they can see it. If they are offline they get it when they log in.':c==='sys'?'Kills, drops and announcements show up here.':c==='party'?'Only your party can see messages here. Press Enter and type. (/p message works from any tab.)':(NET.on&&NET.joined)?'No messages yet. Press Enter and say hello.':'Chat needs the multiplayer server.'));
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
  inp.disabled=ro;inp.placeholder=ro?'System messages are read-only.':CP.cur==='party'?'Party chat':CP.cur.startsWith('pm:')?'Whisper to '+CP.th.get(CP.cur.slice(3)).name:'Enter text.';
}
function cpSwitch(id){
  if(id.startsWith('pm:')&&!CP.th.has(id.slice(3)))id='all';
  if(id==='party'&&PARTY.m.length<2)id='all';
  CP.cur=id;CP.stick=true;cpClearUn();cpPopHide();cpRender();
  if(!$('cpIn').disabled&&!PHONE)$('cpIn').focus();
}
function cpShow(ch,focus){
  $('cp').hidden=false;$('hud').classList.add('cpOpen');
  if(ch)CP.cur=ch;
  if(CP.cur.startsWith('pm:')&&!CP.th.has(CP.cur.slice(3)))CP.cur='all';
  if(CP.cur==='party'&&PARTY.m.length<2)CP.cur='all';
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
window.addEventListener('pagehide',pmSaveNow);
window.addEventListener('beforeunload',pmSaveNow);
/* ----- whisper threads (messages live in CP.log; a thread is just a tab + unread count) ----- */
function pcThread(name,mk){const k=pcKey(name);let t=CP.th.get(k);if(!t&&mk){t={name:String(name),un:0};CP.th.set(k,t);pmSaveSoon()}return t}
function cpCloseThread(k){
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
function cpSend(){
  const inp=$('cpIn');let t=inp.value.trim();if(!t||CP.cur==='sys')return;
  const online=NET.on&&NET.joined,c=CP.cur,done=()=>{inp.value='';CP.stick=true;if(PHONE)inp.blur()};
  if(c==='party'&&t[0]!=='/'){
    if(!online||PARTY.m.length<2){say('You are not in a party.','#8d9aa2');return}
    netSend({t:'party',m:'chat',tx:t});done();return;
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
  const tc=t.match(/^\/(trade|market|mk)(?:\s+(.*))?$/i); /* v5_364 */
  if(tc){inp.value='';if(tc[1].toLowerCase()==='trade')tradeRequest((tc[2]||'').trim().replace(/^"(.*)"$/,'$1'));else mkOpen();return}
  const pc=t.match(/^\/(invite|accept|decline|leave|kick|leader|promote|disband|party|p)(?:\s+(.*))?$/i);
  if(pc){inp.value='';partyCmd(pc[1].toLowerCase(),(pc[2]||'').trim().replace(/^"(.*)"$/,'$1'));return}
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
  cpItem(p,'Clear this tab',undefined,()=>{CP.log=CP.log.filter(m=>!cpMatch(m));CP.stick=true;cpPopHide();cpRender();pmSaveSoon()});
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
  inp.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();cpSend()}else if(e.key==='Escape'){if(!$('cpPop').hidden)cpPopHide();else cpHide()}});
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
  if(ok)say('Landscape mode on.','#5fd3a5');
  else if(!quiet&&IOS&&!STANDALONE)say('iPhone Safari cannot hide its tabs or lock rotation. Tap Share, then Add to Home Screen, and open World of Ascension from your home screen for full screen. Turn off Portrait Orientation Lock and hold the phone sideways.','#e3b559',14000);
  else if(!quiet)say('This browser cannot lock rotation. Turn off your phone\u2019s rotation lock and hold it sideways.','#e3b559',9000);
}
function landOff(){
  try{screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch(e){}
  try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}
  LAND.on=false;$('bLand').classList.remove('on');say('Landscape mode off.','#8d9aa2');
}
$('bLand').addEventListener('click',()=>{if(LAND.on&&screen.orientation&&screen.orientation.type&&screen.orientation.type.startsWith('landscape')){landPref(false);landOff()}else{landPref(true);landOn(false)}});
/* remembered preference is re-applied on the first touch (browsers need a tap for fullscreen); portrait gets a one-time hint */
window.addEventListener('pointerdown',()=>{if(started&&PHONE&&landPref()&&!LAND.on&&innerHeight>innerWidth)landOn(true)},{passive:true});
setInterval(()=>{if(started&&PHONE&&IOS&&!STANDALONE&&!LAND.hinted){LAND.hinted=true;say('Tip for iPhone: Share > Add to Home Screen, then open from your home screen to play full screen without Safari tabs.','#e3b559',12000);return}if(started&&PHONE&&!LAND.hinted&&innerHeight>innerWidth*1.1){LAND.hinted=true;say('Tip: tap the Land button (left side) to play in landscape.','#e3b559',9000)}},3000);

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

/* v5_364 TRADING (server: trade.go).
   Tradable: spare gear in the bag, coins, ore, pet eggs, pets. Not tradable: equipped gear, potions, the warehouse, premium gold, anything flagged bound (it.bd).
   The server never opens the character save, so the things that are "in flight" sit in the server's escrow and arrive through the DELIVERY BOX:
   boxApply() adds what the box holds to the character, saves, and only then tells the server what it took ("ack"), so nothing is lost if the page closes in between. */
const TRS={peer:'',a:null,b:null,ra:false,rb:false,ph:0,stage:0,pick:false,inv:'',invTimer:0};
const TRR={x0:0,y0:0,sk0:0,abort:false}; /* v5_368 where you stood when the trade opened */
const trOpen=()=>!!TRS.a;
const trNew=()=>({u:[],c:0,o:0,e:0,pt:{}});
const MK={lastAck:null,ackN:0,ackWait:false,ackT:0,seen:new Set(),tab:'b',list:[],t0:0,q:'',rar:'',sort:'new',pend:null,sellU:null,price:'',hrs:24,box:null,claiming:false,warned:0};
const trFmt=n=>(+n||0).toLocaleString();
const trQ=(u)=>bagArr().find(x=>x.u===u);
const trOut=it=>({slot:it.slot,g:it.g,r:it.r,st:it.st});
function trSan(o){ /* an item that came from another player / the server: rebuilt field by field, exactly like a save is loaded */
  if(!o||typeof o!=='object')return null;const q=GEAR.find(z=>z.k===o.slot);if(!q)return null;
  const it={slot:q.k,g:clamp(o.g|0,1,NW),r:clamp(o.r|0,0,RAR.length-1),st:{}};
  if(o.st&&typeof o.st==='object')for(const k in o.st)if(k in STATBASE||k in SPECIAL){const v=+o.st[k];if(v>=0&&v<1e6)it.st[k]=r2(v)}
  addQrg(it,q);it.col=RAR[it.r].c;return it}
const trName=it=>{const q=GEAR.find(z=>z.k===it.slot);return gearName(q,it)};
function trItemRow(it,right){
  const d=document.createElement('div');d.className='trit';
  const a=document.createElement('div');a.className='trin';const b=document.createElement('b');b.textContent=trName(it)+' (G'+it.g+')';b.style.color=it.col;
  const s=document.createElement('small');s.textContent=statTxt(it.st,0,null);a.appendChild(b);a.appendChild(s);d.appendChild(a);if(right)d.appendChild(right);return d}
function trBtn(txt,fn,cls){const b=document.createElement('button');b.type='button';b.className='btn'+(cls?' '+cls:'');b.textContent=txt;b.addEventListener('click',e=>{e.stopPropagation();fn()});return b}
const trOnline=()=>NET.on&&NET.joined;
/* ---------------- the offer of this player ---------------- */
function trMine(){ /* the offer as it would be sent now; null when the character no longer owns something in it */
  const m=TRS.a,out={it:[],c:m.c|0,o:m.o|0,e:m.e|0,pt:{}};
  for(const u of m.u){const it=trQ(u);if(!it||it.bd)return null;out.it.push(trOut(it))}
  if(out.c>P.coins||out.o>P.ore||out.e>(P.eggs|0)||out.c<0||out.o<0||out.e<0)return null;
  for(const k in m.pt){const n=m.pt[k]|0;if(n<=0)continue;if(n>(petsObj()[k]||0))return null;out.pt[k]=n}
  return out}
function trSend(m,tr){netSend(tr===undefined?{t:'trade',m:m}:{t:'trade',m:m,tr:tr})}
function trSendOffer(){const o=trMine();if(!o){say('Something in your offer is no longer yours. Offer cleared.','#d9503f');TRS.a=trNew();TRS.ra=false;trSend('off',{o:{}});return}trSend('off',{o:o})}
function trTakeOut(o){ /* the offer leaves the character (it is now held by the server) */
  const A=bagArr();
  for(const u of TRS.a.u){const i=A.findIndex(x=>x.u===u);if(i>=0)A.splice(i,1)}
  P.coins-=o.c;P.ore-=o.o;P.eggs=(P.eggs|0)-o.e;
  for(const k in o.pt){const p=petParse(k);petTake(p.s,p.c,o.pt[k])}
  if(typeof nestRender==='function')try{nestRender()}catch(e){}
  if(!$('bag').hidden)try{renderBag()}catch(e){}}
function trOpenUi(){const m=$('trade');if(m)m.hidden=false;trRender()}
function trCloseUi(){const m=$('trade');if(m)m.hidden=true}
function tradeRequest(name){
  if(!trOnline()){say('Trading needs the multiplayer server.','#8d9aa2');return}
  name=String(name||'').trim();if(!name){say('Usage: /trade playername  (or tap a player and choose Trade)','#8d9aa2');return}
  netSend({t:'trade',m:'req',name:name})}
/* ---------------- stand still while trading (v5_368) ---------------- */
function trLockStart(){TRR.x0=P.x;TRR.y0=P.y;TRR.sk0=P.skTi|0;TRR.abort=false;P.mv=null;P.task=null;P.target=null} /* you stop; no auto attack or auto skill while the window is open */
function trAbort(why){if(!TRS.a||TRR.abort)return;TRR.abort=true;say('Trade cancelled: '+why+'.','#e3b559',5000);trSend('can')}
function trWatch(){ /* every frame: moving, casting a skill or dying ends the trade */
  if(!TRS.a)return;
  if(P.dead>0){trAbort('you were defeated');return}
  if((P.skTi|0)!==TRR.sk0){trAbort('you used a skill');return}
  if(P.mv||Math.hypot(P.x-TRR.x0,P.y-TRR.y0)>12)trAbort('you moved')}
function trHit(){if(TRS.a)trAbort('you were attacked')}
/* ---------------- messages from the server ---------------- */
function tradeNet(m){
  switch(m.m){
    case 'sent':say('Trade request sent to '+m.n+'.','#e3b559');break;
    case 'declined':say(m.n+' declined the trade.','#8d9aa2');break;
    case 'err':say(String(m.x||'Trade error'),'#d9503f',6000);break;
    case 'inv':trInvShow(String(m.n));break;
    case 'st':{
      TRS.peer=String(m.n);TRS.ra=!!m.ra;TRS.rb=!!m.rb;TRS.ph=m.ph|0;
      /* my side keeps its own uid list; only the amounts echoed by the server are used to check it is in sync */
      if(!TRS.a){TRS.a=trNew();trLockStart()}
      const b=m.b||{};TRS.b={it:(b.it||[]).map(trSan).filter(Boolean),c:+b.c||0,o:+b.o||0,e:+b.e||0,pt:b.pt&&typeof b.pt==='object'?b.pt:{}};
      trInvHide();if($('trade').hidden){TRS.stage=0;TRS.pick=false}trOpenUi();break}
    case 'go':{
      const o=trMine();
      if(!o){say('Your offer changed, so the trade was cancelled.','#d9503f');trSend('can');return}
      trTakeOut(o);TRS.stage=1;save();trSend('put',{o:o});trRender();break}
    case 'done':say('Trade complete. Collecting your items...','#8ff0b0',6000);trFinish();break;
    case 'end':say('Trade ended: '+String(m.x||''),'#e3b559',6000);trFinish();break;
  }}
function trFinish(){TRR.abort=false;TRS.a=null;TRS.b=null;TRS.stage=0;TRS.ph=0;TRS.ra=TRS.rb=false;trCloseUi();setTimeout(mktBoxPoll,250);setTimeout(mktBoxPoll,2500)}
function trInvShow(n){
  trInvHide();TRS.inv=n;const t=$('trInvT');t.innerHTML='<b></b> wants to trade with you.';t.firstChild.textContent=n;
  $('trInv').hidden=false;TRS.invTimer=setTimeout(trInvHide,30000);say(n+' wants to trade. Accept or decline at the top of the screen.','#e3b559',8000)}
function trInvHide(){clearTimeout(TRS.invTimer);TRS.inv='';const e=$('trInv');if(e)e.hidden=true}
/* ---------------- the trade window ---------------- */
function trAddPet(k,n){const have=petsObj()[k]||0,cur=TRS.a.pt[k]||0;n=Math.max(0,Math.min(n|0,have-cur));if(n<=0)return;TRS.a.pt[k]=cur+n;trSendOffer()}
function trAmtRow(lbl,key,max){
  const w=document.createElement('label');w.className='tram';w.appendChild(document.createTextNode(lbl+' '));
  const i=document.createElement('input');i.type='number';i.min=0;i.max=max;i.value=TRS.a[key]||0;i.disabled=TRS.stage>0||TRS.ra;
  i.addEventListener('change',()=>{TRS.a[key]=clamp(Math.floor(+i.value||0),0,max);trSendOffer()});w.appendChild(i);
  const s=document.createElement('small');s.textContent=' / '+trFmt(max);w.appendChild(s);return w}
function trSide(body,off,mine){
  const col=document.createElement('div');col.className='trcol'+(mine?' me':'');
  const h=document.createElement('h3');h.textContent=mine?'You offer':(TRS.peer||'?')+' offers';col.appendChild(h);
  const ok=mine?!(TRS.stage>0||TRS.ra):false;
  const items=mine?off.u.map(trQ).filter(Boolean):off.it;
  if(!items.length&&!off.c&&!off.o&&!off.e&&!Object.keys(off.pt).length){const e=document.createElement('div');e.className='trempty';e.textContent='Nothing yet';col.appendChild(e)}
  for(const it of items){const x=ok?trBtn('\u2715',()=>{TRS.a.u=TRS.a.u.filter(u=>u!==it.u);trSendOffer()},'sm'):null;col.appendChild(trItemRow(it,x))}
  const line=(t)=>{const d=document.createElement('div');d.className='trline';d.textContent=t;col.appendChild(d)};
  if(!mine){if(off.c)line('Coins: '+trFmt(off.c));if(off.o)line('Ore: '+trFmt(off.o));if(off.e)line('Pet Eggs: '+trFmt(off.e))}
  for(const k in off.pt){if(!(off.pt[k]>0))continue;const p=petParse(k);if(p.s<0||p.s>=PET_SP.length)continue;
    const d=document.createElement('div');d.className='trline';d.textContent=petName(p.s,p.c)+' x'+off.pt[k];
    if(ok){d.appendChild(trBtn('\u2715',()=>{delete TRS.a.pt[k];trSendOffer()},'sm'))}col.appendChild(d)}
  if(mine&&ok){
    col.appendChild(trAmtRow('Coins','c',P.coins));col.appendChild(trAmtRow('Ore','o',P.ore));col.appendChild(trAmtRow('Pet Eggs','e',P.eggs|0));
    const stacks=Object.keys(petsObj()).filter(k=>(petsObj()[k]||0)-(TRS.a.pt[k]||0)>0);
    if(stacks.length){
      const w=document.createElement('div');w.className='tram';const s=document.createElement('select');
      for(const k of stacks){const p=petParse(k),o=document.createElement('option');o.value=k;o.textContent=petName(p.s,p.c)+' (have '+((petsObj()[k]||0)-(TRS.a.pt[k]||0))+')';s.appendChild(o)}
      const n=document.createElement('input');n.type='number';n.min=1;n.value=1;n.style.width='52px';
      w.appendChild(s);w.appendChild(n);w.appendChild(trBtn('Add pet',()=>trAddPet(s.value,+n.value||1),'sm'));col.appendChild(w)}
    col.appendChild(trBtn(TRS.pick?'Hide gear list':'Add gear from bag',()=>{TRS.pick=!TRS.pick;trRender()},'sm'));
    if(TRS.pick){
      const box=document.createElement('div');box.className='trpick';
      const spare=bagArr().filter(it=>!it.bd&&!TRS.a.u.includes(it.u));
      if(!spare.length){const e=document.createElement('div');e.className='trempty';e.textContent='No spare gear in the bag.';box.appendChild(e)}
      for(const it of spare){const r=trItemRow(it,null);r.classList.add('click');r.addEventListener('click',()=>{if(TRS.a.u.length>=12){say('You can offer 12 gear pieces at most.','#8d9aa2');return}TRS.a.u.push(it.u);trSendOffer()});box.appendChild(r)}
      col.appendChild(box)}
  }
  body.appendChild(col)}
function trRender(){
  const body=$('trBody');if(!body||$('trade').hidden)return;body.innerHTML='';
  if(!TRS.a){const m=document.createElement('div');m.className='trempty';m.textContent='No trade open. Tap a player and choose Trade, or type /trade name.';body.appendChild(m);return}
  const wrap=document.createElement('div');wrap.className='trwrap';
  trSide(wrap,TRS.a,true);trSide(wrap,TRS.b,false);body.appendChild(wrap);
  const st=document.createElement('div');st.className='trstat';
  st.textContent=TRS.stage>0?'Handing over... please wait.':TRS.ra&&TRS.rb?'Both ready':TRS.ra?'You are ready. Waiting for '+TRS.peer+'...':TRS.rb?TRS.peer+' is ready. Check their offer, then press Ready.':'Stay still: moving, using a skill or being attacked cancels the trade. Build your offer, check theirs, then press Ready.';
  body.appendChild(st);
  const bt=document.createElement('div');bt.className='bagbtns';
  if(TRS.stage===0){bt.appendChild(trBtn(TRS.ra?'Not ready':'Ready',()=>{if(!TRS.ra&&!trMine()){say('Something in your offer is no longer yours.','#d9503f');return}trSend('rdy',{r:TRS.ra?0:1})},'pri'));bt.appendChild(trBtn('Cancel trade',()=>trSend('can')))}
  body.appendChild(bt)}
/* ---------------- delivery box ---------------- */
function mktBoxPoll(){if(trOnline()&&started)netSend({t:'mkt',m:'box'})}
function boxHas(b){return !!(b&&((b.it&&b.it.length)||(b.cr&&b.cr.length)||b.c||b.o||b.e||(b.pt&&Object.keys(b.pt).length)))}
function boxSum(b){const s={c:+b.c||0,o:+b.o||0,e:+b.e||0,pt:Object.assign({},b.pt||{})};for(const r of b.cr||[]){s.c+=+r.c||0;s.o+=+r.o||0;s.e+=+r.e||0;for(const k in (r.pt||{}))s.pt[k]=(s.pt[k]||0)+(r.pt[k]|0)}return s}
function boxApply(b){
  if(MK.claiming||!boxHas(b))return;MK.claiming=true;
  try{
    const ids=[],ack={ids:ids,c:0,o:0,e:0,pt:{}};let nItems=0,full=false;
    for(const bi of b.it||[]){
      if(MK.seen.has(bi.id)){ids.push(bi.id);continue} /* v5_365 already collected (an older box reply arrived late): never add it twice, just tell the server again */
      const it=trSan(bi.it);
      if(!it){ids.push(bi.id);continue} /* not a valid item for this game: drop it from the box */
      if(bagCount()>=BAG_CAP){full=true;continue}
      it.u=bagUid++;bagArr().push(it);ids.push(bi.id);MK.seen.add(bi.id);nItems++}
    if(MK.seen.size>2000)MK.seen=new Set([...MK.seen].slice(-500));
    let gc=0,go=0,ge=0,gp=0; /* v5_367 numbered payouts (b.cr): collected once, remembered by id, so a repeated or late box reply can never pay twice */
    for(const cr of b.cr||[]){
      if(MK.seen.has(cr.id)){ids.push(cr.id);continue}
      const c1=Math.max(0,+cr.c||0),o1=Math.max(0,+cr.o||0),e1=Math.max(0,+cr.e||0);
      if(P.coins+c1>2000000000||P.ore+o1>2000000000||(P.eggs|0)+e1>99999){full=true;continue} /* would overflow the save: stays in the box */
      P.coins+=c1;P.ore+=o1;P.eggs=(P.eggs|0)+e1;gc+=c1;go+=o1;ge+=e1;
      for(const k in (cr.pt||{})){const n=Math.max(0,Math.min(cr.pt[k]|0,99999));if(n<=0||!petKeyClean(k))continue;const p=petParse(k);if(p.s<0||p.s>=PET_SP.length)continue;petAdd(p.s,p.c,n);gp+=n}
      ids.push(cr.id);MK.seen.add(cr.id)}
    const c=Math.max(0,Math.min(+b.c||0,2000000000-P.coins)),o=Math.max(0,Math.min(+b.o||0,2000000000-P.ore)),e=Math.max(0,Math.min(+b.e||0,99999-(P.eggs|0)));
    P.coins+=c;P.ore+=o;P.eggs=(P.eggs|0)+e;ack.c=c;ack.o=o;ack.e=e;
    for(const k in (b.pt||{})){
      const n=Math.max(0,Math.min(b.pt[k]|0,99999));if(n<=0)continue;
      if(!petKeyClean(k)){ack.pt[k]=n;continue} /* not a pet this game knows: clear it from the box */
      const p=petParse(k);if(p.s<0||p.s>=PET_SP.length){ack.pt[k]=n;continue}petAdd(p.s,p.c,n);ack.pt[k]=n}
    if(!ids.length&&!c&&!o&&!e&&!Object.keys(ack.pt).length){if(full&&Date.now()-MK.warned>60000){MK.warned=Date.now();say('Your delivery box has items waiting, but your bag is full.','#e3b559',7000)}return}
    try{save()}catch(x){console.error(x)}
    MK.ackWait=true;MK.ackT=Date.now();MK.lastAck=ack;MK.ackN=0; /* v5_365 box replies that were already on their way are ignored until the server answers this ack */
    netSend({t:'mkt',m:'ack',tr:ack});
    const tc=c+gc,to=o+go,te=e+ge,bits=[];if(nItems)bits.push(nItems+' item'+(nItems>1?'s':''));if(tc)bits.push(trFmt(tc)+' coins');if(to)bits.push(trFmt(to)+' ore');if(te)bits.push(te+' pet egg'+(te>1?'s':''));if(Object.keys(ack.pt).length||gp)bits.push('pets');
    if(bits.length)say('Delivery box: received '+bits.join(', ')+'.','#8ff0b0',7000);
    if(full&&Date.now()-MK.warned>60000){MK.warned=Date.now();say('Some items stay in your delivery box until you free bag space.','#e3b559',7000)}
    if(typeof nestRender==='function')try{nestRender()}catch(x){}
    if(!$('bag').hidden)try{renderBag()}catch(x){}
  }finally{MK.claiming=false}}
/* ---------------- market board ---------------- */
function mktNet(m){
  switch(m.m){
    case 'l':MK.list=Array.isArray(m.l)?m.l:[];MK.t0=Date.now()-0;MK.now=+m.now||0;mkRender();break;
    case 'box':{
      MK.box=m.b||null;if(m.ak)MK.ackWait=false;
      if(MK.ackWait&&!m.ak&&Date.now()-MK.ackT>5000&&MK.lastAck){ /* v5_366 no answer yet: say it again (the server clamps to what is there) instead of collecting the same box a second time */
        if(MK.ackN<4){MK.ackN++;MK.ackT=Date.now();netSend({t:'mkt',m:'ack',tr:MK.lastAck})}else MK.ackWait=false}
      if(!MK.ackWait)boxApply(MK.box);mkRender();break}
    case 'ok':if(m.k==='sell'){say('Item listed on the market.','#8ff0b0');MK.pend=null;MK.sellU=null;MK.tab='m'}else if(m.k==='buy'){say('Purchased! The item is on its way to your bag.','#8ff0b0');MK.pend=null}else if(m.k==='cancel')say('Listing cancelled. The item is in your delivery box.','#e3b559');mkRender();break;
    case 'err':{
      say(String(m.x||'Market error'),'#d9503f',6000);
      if(MK.pend&&MK.pend.k==='buy'&&m.k==='buy'){P.coins=Math.min(2000000000,P.coins+MK.pend.price);save()} /* the purchase did not happen: the coins come back */
      if(m.k==='sell'||m.k==='buy')MK.pend=null;mkRender();break}
    case 'sale':say(String(m.n)+' bought your item for '+trFmt(m.p)+' coins. The coins are in your delivery box.','#ffd27a',8000);mktBoxPoll();break;
  }}
function mkLeft(l){const s=Math.max(0,(l.e||0)-(MK.now||0)-Math.floor((Date.now()-MK.t0)/1000));return s>=3600?Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m':Math.max(1,Math.floor(s/60))+'m'}
function mkOpen(tab){if(!trOnline()){say('The market needs the multiplayer server.','#8d9aa2');return}if(tab)MK.tab=tab;$('mkt').hidden=false;netSend({t:'mkt',m:'list'});mkRender()}
function mkClose(){$('mkt').hidden=true}
function mkBuy(l){
  if(MK.pend)return;if(P.coins<l.p){say('Not enough coins.','#d9503f');return}
  P.coins-=l.p;MK.pend={k:'buy',price:l.p};save();netSend({t:'mkt',m:'buy',tr:{id:l.id,p:l.p}});mkRender()}
function mkSell(){
  const it=trQ(MK.sellU);if(!it||MK.pend)return;const p=Math.floor(+MK.price||0);
  if(p<1||p>1000000000){say('Enter a price from 1 to 1,000,000,000 coins.','#d9503f');return}
  const A=bagArr(),i=A.indexOf(it);A.splice(i,1);MK.pend={k:'sell'};save();
  netSend({t:'mkt',m:'sell',tr:{it:trOut(it),p:p,h:MK.hrs}});if(!$('bag').hidden)try{renderBag()}catch(e){}mkRender()}
function mkRender(){
  const body=$('mkBody');if(!body||$('mkt').hidden)return;body.innerHTML='';
  const tabs=document.createElement('div');tabs.className='nesttabs';
  const boxN=MK.box?(MK.box.it||[]).length:0;
  for(const [k,t] of [['b','Browse'],['s','Sell'],['m','My listings'],['x','Delivery box'+(boxHas(MK.box)?' *':'')]]){const b=trBtn(t,()=>{MK.tab=k;mkRender()},MK.tab===k?'pri':'');tabs.appendChild(b)}
  body.appendChild(tabs);
  const cn=document.createElement('div');cn.className='trline';cn.textContent='Your coins: '+trFmt(P.coins);body.appendChild(cn);
  const list=document.createElement('div');list.className='mklist';
  if(MK.tab==='b'){
    const f=document.createElement('div');f.className='mkfilter';
    const q=document.createElement('input');q.type='text';q.placeholder='Search...';q.value=MK.q;q.addEventListener('change',()=>{MK.q=q.value;mkRender()});f.appendChild(q);
    const r=document.createElement('select');for(const [v,t] of [['','All rarities']].concat(RAR.map((x,i)=>[String(i),x.n]))){const o=document.createElement('option');o.value=v;o.textContent=t;r.appendChild(o)}r.value=MK.rar;r.addEventListener('change',()=>{MK.rar=r.value;mkRender()});f.appendChild(r);
    const s=document.createElement('select');for(const [v,t] of [['new','Newest'],['lo','Price: low'],['hi','Price: high']]){const o=document.createElement('option');o.value=v;o.textContent=t;s.appendChild(o)}s.value=MK.sort;s.addEventListener('change',()=>{MK.sort=s.value;mkRender()});f.appendChild(s);
    f.appendChild(trBtn('Refresh',()=>netSend({t:'mkt',m:'list'}),'sm'));body.appendChild(f);
    let rows=MK.list.map(l=>({l:l,it:trSan(l.it)})).filter(x=>x.it&&!x.l.o);
    const qq=MK.q.trim().toLowerCase();if(qq)rows=rows.filter(x=>(trName(x.it)+' '+statTxt(x.it.st,0,null)).toLowerCase().includes(qq));
    if(MK.rar!=='')rows=rows.filter(x=>String(x.it.r)===MK.rar);
    if(MK.sort==='lo')rows.sort((a,b)=>a.l.p-b.l.p);else if(MK.sort==='hi')rows.sort((a,b)=>b.l.p-a.l.p);
    if(!rows.length){const e=document.createElement('div');e.className='trempty';e.textContent='Nothing for sale.';list.appendChild(e)}
    for(const x of rows){
      const btn=trBtn(trFmt(x.l.p)+' coins',()=>mkBuy(x.l),'pri sm');btn.disabled=!!MK.pend||P.coins<x.l.p;
      const row=trItemRow(x.it,btn);const sm=document.createElement('small');sm.className='trsub';sm.textContent='Seller: '+x.l.n+' - '+mkLeft(x.l)+' left';row.firstChild.appendChild(sm);list.appendChild(row)}
  }else if(MK.tab==='s'){
    const spare=bagArr().filter(it=>!it.bd);
    if(!spare.length){const e=document.createElement('div');e.className='trempty';e.textContent='No spare gear in the bag to sell.';list.appendChild(e)}
    for(const it of spare){const r=trItemRow(it,null);r.classList.add('click');if(MK.sellU===it.u)r.classList.add('sel');r.addEventListener('click',()=>{MK.sellU=it.u;mkRender()});list.appendChild(r)}
    const f=document.createElement('div');f.className='mkfilter';
    const p=document.createElement('input');p.type='number';p.min=1;p.placeholder='Price in coins';p.value=MK.price;p.addEventListener('input',()=>{MK.price=p.value});f.appendChild(p);
    const h=document.createElement('select');for(const v of [6,24,72]){const o=document.createElement('option');o.value=v;o.textContent=v+' hours';h.appendChild(o)}h.value=MK.hrs;h.addEventListener('change',()=>{MK.hrs=+h.value});f.appendChild(h);
    const go=trBtn('List item',mkSell,'pri');go.disabled=!MK.sellU||!!MK.pend;f.appendChild(go);body.appendChild(list);body.appendChild(f);return
  }else if(MK.tab==='m'){
    const rows=MK.list.filter(l=>l.o).map(l=>({l:l,it:trSan(l.it)})).filter(x=>x.it);
    if(!rows.length){const e=document.createElement('div');e.className='trempty';e.textContent='You have nothing listed.';list.appendChild(e)}
    for(const x of rows){const row=trItemRow(x.it,trBtn('Cancel',()=>netSend({t:'mkt',m:'cancel',tr:{id:x.l.id}}),'sm'));const sm=document.createElement('small');sm.className='trsub';sm.textContent=trFmt(x.l.p)+' coins - '+mkLeft(x.l)+' left';row.firstChild.appendChild(sm);list.appendChild(row)}
  }else{
    const b=MK.box||{};
    if(!boxHas(b)){const e=document.createElement('div');e.className='trempty';e.textContent='Your delivery box is empty. Sales, returned items and trades arrive here and are collected automatically.';list.appendChild(e)}
    for(const bi of b.it||[]){const it=trSan(bi.it);if(it)list.appendChild(trItemRow(it,null))}
    const sm=boxSum(b);
    for(const [t,v] of [['Coins',sm.c],['Ore',sm.o],['Pet Eggs',sm.e]])if(v){const d=document.createElement('div');d.className='trline';d.textContent=t+': '+trFmt(v);list.appendChild(d)}
    for(const k in sm.pt){const p=petParse(k);if(p.s>=0&&p.s<PET_SP.length){const d=document.createElement('div');d.className='trline';d.textContent=petName(p.s,p.c)+' x'+sm.pt[k];list.appendChild(d)}}
    body.appendChild(list);if(boxHas(b)){const bt=document.createElement('div');bt.className='bagbtns';bt.appendChild(trBtn('Collect now',()=>boxApply(MK.box),'pri'));body.appendChild(bt)}return
  }
  body.appendChild(list)}
/* ---------------- wiring ---------------- */
$('trInvY').addEventListener('click',()=>{trSend('acc');trInvHide()});
$('trInvN').addEventListener('click',()=>{trSend('dec');trInvHide()});
$('trClose').addEventListener('click',()=>{if(TRS.stage>0){say('Hand-over in progress, please wait a moment.','#8d9aa2');return}if(TRS.a)trSend('can');trCloseUi()});
$('mkClose').addEventListener('click',mkClose);
$('trade').addEventListener('click',e=>{if(e.target===$('trade')&&TRS.stage===0&&!TRS.a)trCloseUi()});
$('mkt').addEventListener('click',e=>{if(e.target===$('mkt'))mkClose()});
$('bMkt').addEventListener('click',()=>{if(started){$('menu').hidden=true;$('mkt').hidden?mkOpen():mkClose()}});
$('bTrade').addEventListener('click',()=>{if(!started)return;$('menu').hidden=true;
  if(TRS.a){trOpenUi();return}
  say('To trade: tap a player standing next to you and choose Trade (or type /trade name).','#e3b559',6000)}); /* v5_370 no name prompt any more */
setInterval(()=>{if(started&&trOnline())mktBoxPoll()},45000);
setTimeout(()=>{if(started&&trOnline())mktBoxPoll()},4000);
/* ---------- loop ---------- */
let last=performance.now(),hudT=0,saveT=0,rafPrev=0,rafAvg=16.7;
function stepGame(dt){
  if(started&&$('title').hidden){
    time+=dt;HBCLK+=dt;
    updatePlayer(dt);if(MP){updateMonstersMP(dt);updatePeers(dt)}else updateMonsters(dt);updateMisc(dt);
    hudT+=dt;if(hudT>.08){hud();hudT=0}
    qTick(dt); /* v5_385 scout steps */
    saveT+=dt;if(saveT>8){save();saveT=0}
    if(window.SND)SND.tick(dt,true,combatNow(dt));
  }else if(window.SND)SND.tick(dt,false,false);
}
function frame(now){
  if(rafPrev){const d=now-rafPrev;if(d>0&&d<100)rafAvg+=(d-rafAvg)*.05}rafPrev=now;
  if(PHONE&&rafAvg<9.6&&now-last<14.5){requestAnimationFrame(frame);return} /* display runs at 120Hz+: render every other refresh (~60 fps) */
  /* v5_331 REAL-TIME ON SLOW PHONES: the game used to take ONE step of at most .05 s per frame, so below 20 fps everything (walking, combat, animation) ran in slow motion. Now the elapsed time (up to .15 s) is played as several steps of at most .05 s: same step size as before, but the clock keeps up with the real one. */
  const el=Math.min(.15,(now-last)/1000);last=now;
  if(!netFrozen()){const n=Math.max(1,Math.ceil(el/.05-1e-6)),dt=el/n;for(let i=0;i<n;i++)stepGame(dt);if(MP)peerMotion()}   /* v5_386 paused while there is no server world */
  netWallTick();   /* equal steps (no tiny left-over step), never more than .05 s each */
  drawFrame();
  requestAnimationFrame(frame);
}
/* ---------- background play ----------
   Browsers stop requestAnimationFrame (and throttle page timers) in a hidden tab. A Web Worker timer is not throttled that way, so while
   the tab is hidden the worker drives the game logic (auto-hunt, auto-mine, regen, combat) in small fixed steps; drawing is skipped. */
(function(){
  let w=null;
  try{
    const src='setInterval(function(){postMessage(0)},50)';
    w=new Worker(URL.createObjectURL(new Blob([src],{type:'text/javascript'})));
  }catch(e){return}
  w.onmessage=()=>{
    if(!document.hidden)return;
    const now=performance.now();let el=Math.min(120,(now-last)/1000);last=now;
    if(netFrozen())return; /* v5_386 */
    while(el>0){const dt=Math.min(.05,el);el-=dt;try{stepGame(dt)}catch(e){console.error(e);break}}
    if(MP)try{peerMotion()}catch(e){}
  };
  document.addEventListener('visibilitychange',()=>{last=performance.now()});
})();

/* ---------- start ---------- */
/* ----- permanent in-game name (IGN): checked for availability, then claimed once; the server refuses any later change ----- */
let ignT=0,ignSeq=0,ignBusy=false;
function ignMsg(t,good){const m=$('ignMsg');m.textContent=t||'';m.style.color=good?'#5fd3a5':'#d9503f'}
function applyIgnUI(){
  const i=$('nameIn'),l=document.querySelector('label[for=nameIn]');
  if(AUTH.ign){i.value=AUTH.ign;i.readOnly=true;i.title='Your in-game name is permanent.';if(l)l.textContent='Your name (permanent)';ignMsg('')}
  else{i.readOnly=false;i.title='';i.placeholder='Choose your name';if(l)l.textContent='Choose your name (permanent)';ignCheck()}
}
function ignCheck(){
  if(AUTH.ign||!AUTH.ok)return;
  clearTimeout(ignT);const v=$('nameIn').value.trim();
  if(!v){ignSeq++;ignMsg('');return}
  ignMsg('Checking\u2026',true);const seq=++ignSeq;
  ignT=setTimeout(async()=>{
    try{const r=await api('/api/ign/check?name='+encodeURIComponent(v));if(seq!==ignSeq)return;
      ignMsg(r.ok?'\u2713 "'+r.name+'" is available. It becomes permanent once you begin.':r.error,r.ok)}
    catch(e){if(seq===ignSeq)ignMsg(e.status?e.message:'Cannot check the name: server unreachable.')}
  },350);
}
/* resolves true when the account has its IGN (already set, or just claimed); false if the player must pick another */
async function ensureIgn(){
  if(AUTH.ign)return true;
  if(ignBusy)return false;
  const v=$('nameIn').value.trim();
  if(!v){ignMsg('Enter a name for your character.');$('nameIn').focus();return false}
  ignBusy=true;
  try{
    const c=await api('/api/ign/check?name='+encodeURIComponent(v));          /* 1) is it available? */
    if(!c.ok){ignMsg(c.error);return false}
    if(!confirm('Your in-game name will be "'+c.name+'".\n\nIt is permanent and cannot be changed later. Continue?'))return false;
    const r=await api('/api/ign',{name:c.name});                              /* 2) claim it (the server re-checks atomically) */
    AUTH.ign=r.ign;applyIgnUI();return true;
  }catch(e){ignMsg(e.status?e.message:'Cannot reach the server to save your name.');return false}
  finally{ignBusy=false}
}
/* v5_88 HP persistence: phone browsers often unload / reload a background tab, which used to restart the game with FULL HP (load + begin refilled it).
   The current HP/Qi is now stashed every second and restored on start (alive only, plus the natural out-of-hub regen for the time away, capped at 10 min). */
const hpKey=()=>saveKey()+'_hp';
function hpStash(){if(!started||!AUTH.ok||P.dead>0||P.hp<=0)return;try{localStorage.setItem(hpKey(),JSON.stringify({h:Math.round(P.hp),q:Math.round(P.qi),t:Date.now(),w:P.lvl}))}catch(e){}}
function hpRestore(){try{const o=JSON.parse(localStorage.getItem(hpKey())||'null');if(!o||!(o.h>0)||o.w!==P.lvl)return;const el=Math.min(600,Math.max(0,(Date.now()-o.t)/1000));
  P.hp=Math.min(maxHp(),Math.max(1,o.h+el*(1+P.lvl*.15)));P.qi=Math.min(maxQi(),Math.max(0,o.q+el*(3+P.lvl*.1+maxQi()*qrgVal()/100)))}catch(e){}}
setInterval(hpStash,4000);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hpStash()});window.addEventListener('pagehide',hpStash);
async function begin(){
  if(!AUTH.ok)return;
  if(!(await ensureIgn()))return;
  applyLook(SKIN);started=true;$('title').hidden=true;
  NET.name=AUTH.ign;authSet('al_name',NET.name);
  if(NET.on&&!NET.joined)netJoin();
  keepAwake();keepAliveStart(); /* v5_391 */
  fixBagOverflow();P.hp=maxHp();P.qi=maxQi();hpRestore();snapSeen();hud();
  say('Welcome to the Lotus Sanctum. Step outside and hunt.','#e8e0ca');
}
$('bStart').addEventListener('click',begin);

/* ---------- accounts (register / log in) ---------- */
function api(path,body){
  const o={method:body?'POST':'GET',headers:{}};
  if(body){o.headers['Content-Type']='application/json';o.body=JSON.stringify(body)}
  if(AUTH.token)o.headers.Authorization='Bearer '+AUTH.token;
  o.headers['X-Sid']=SID; /* v5_186 page id: /api/load makes this page the account's live session */
  return fetch(path,o).then(r=>r.text().then(t=>{
    let j=null;try{j=JSON.parse(t)}catch(e){}
    if(!r.ok)throw Object.assign(new Error((j&&j.error)||'Server error'),{status:r.status});
    return j;
  }));
}
function authMsg(msg,good){const m=$('authMsg');m.textContent=msg||'';m.style.color=good?'#5fd3a5':'#d9503f'}
function setAuthUI(){
  $('authBox').hidden=AUTH.ok;$('whoBox').hidden=!AUTH.ok;$('playBox').hidden=!AUTH.ok;
  $('whoEmail').textContent=AUTH.email;
}
function logout(){
  saveNow();pmSaveNow(); /* v5_186 save the CURRENT state first (it only pushed an already queued save before, so up to 20 s of play was lost) */
  authForget();
  location.reload();
}
/* v5_309 after login: every avatar (5 classes x He/She) is downloaded before the title / game screen is shown. There is no skip: if a file fails the player can only retry. */
async function loadAvatars(){
  const box=$('avl'),bar=$('avB'),txt=$('avS'),btn=$('avR');
  if(!window.VRM3D||!VRM3D.preloadAll)return;
  box.hidden=false;
  try{if(!T3.r)init3()}catch(e){}   /* the 3D engine (and VRM3D.init) must exist before the models can be built */
  for(;;){
    btn.style.display='none';bar.style.width='0%';txt.textContent='Loading avatars... 0%';
    let fails=[];
    try{fails=await VRM3D.preloadAll((d,t)=>{const p=Math.round(d/t*100);bar.style.width=p+'%';txt.textContent='Loading avatars... '+d+'/'+t})}catch(e){fails=['?']}
    if(!fails.length)break;
    txt.textContent='Could not load '+fails.length+' avatar'+(fails.length===1?'':'s')+'. Check your connection and retry.';
    btn.style.display='inline-block';
    await new Promise(r=>{btn.onclick=r});
  }
  bar.style.width='100%';box.hidden=true;
}
async function enterAccount(){
  let server=null,got=false,newerLocal=false;
  try{server=await api('/api/load');got=true}catch(e){if(e.status===401){authForget();AUTH.token='';setAuthUI();authMsg('Session expired. Please log in again.');return}
    /* v5_186 the account's save could not be loaded (network / server error): do NOT go on with an old browser copy, it could later overwrite newer progress from another device */
    AUTH.ok=false;setAuthUI();authMsg('Could not load your saved progress from the server. Check the connection and log in again.');return}
  AUTH.ver=server?(server._ver|0):0;
  try{
    const key=saveKey(),local=localStorage.getItem(key);
    let l=null;try{l=JSON.parse(local||'null')}catch(_){}
    if(got&&server&&l&&(+l.ts||0)>(+server.ts||0)&&(l.sv===undefined||(l.sv|0)>=(server._ver|0)))newerLocal=true; /* v5_186 only if the browser copy is based on the current account version: a copy from before another device saved is stale even when its clock is ahead */   /* this account's last cloud push never made it: keep its newer browser copy and push it now */
    if(got&&server&&!newerLocal){server.sv=server._ver;delete server._ver;localStorage.setItem(key,JSON.stringify(server));if(server.sk!==undefined)localStorage.setItem('al_look_'+AUTH.email,String(server.sk|0))}
    localStorage.removeItem('ashenlotus');localStorage.removeItem('al_acct');   /* old shared slot from earlier versions: never trusted again */
  }catch(e){}
  AUTH.ok=true;pmLoad();
  let has=false;try{has=!!localStorage.getItem(saveKey())}catch(e){}
  if(has){load();$('bStart').textContent='Continue';if(!(got&&server)||newerLocal)save()}
  else{$('bStart').textContent='Begin ascension'}
  try{const me=await api('/api/me');AUTH.ign=me.ign||''}catch(e){AUTH.ign=''}
  walletLoad();
  await loadAvatars();
  setAuthUI();applyIgnUI();hud();
}
async function doAuth(kind){
  const email=$('emailIn').value.trim(),password=$('passIn').value;
  if(!email||!password){authMsg('Enter your email and password.');return}
  const body={email,password};
  if(kind==='register'){
    const confirm=$('pass2In').value;
    if(password.length<8){authMsg('Password must be at least 8 characters.');return}
    if(!confirm){authMsg('Please confirm your password.');$('pass2In').focus();return}
    if(confirm!==password){authMsg('Passwords do not match. Please retype them.');$('pass2In').value='';$('pass2In').focus();return}
    body.confirm=confirm;
  }
  $('bLogin').disabled=$('bRegister').disabled=true;authMsg('Please wait\u2026',true);
  try{
    const r=await api('/api/'+kind,body);
    AUTH.token=r.token;AUTH.email=r.email;
    authSet('al_token',AUTH.token);authSet('al_email',AUTH.email);
    $('passIn').value=$('pass2In').value='';authMsg('');
    await enterAccount();
  }catch(e){authMsg(e.status?e.message:'Cannot reach the game server. Logging in needs the server to be running.')}
  $('bLogin').disabled=$('bRegister').disabled=false;
}
$('bLogin').addEventListener('click',()=>doAuth('login'));
$('bRegister').addEventListener('click',()=>doAuth('register'));
$('bLogout').addEventListener('click',logout);
async function forgotSend(){
  const email=$('emailIn').value.trim();
  if(!email){authMsg('Type your account email above first.');return}
  authMsg('Sending\u2026',true);
  try{
    await api('/api/forgot',{email,password:''});
    $('resetBox').hidden=false;$('codeIn').focus();
    authMsg('If that email is registered, a 6-digit code was sent to it (valid 15 minutes). Enter it below with a new password.',true);
  }catch(e){authMsg(e.status?e.message:'Cannot reach the game server.')}
}
$('bForgot').addEventListener('click',e=>{e.preventDefault();forgotSend()});
$('bResend').addEventListener('click',forgotSend);
$('bReset').addEventListener('click',async()=>{
  const email=$('emailIn').value.trim(),code=$('codeIn').value.trim(),password=$('newPassIn').value;
  if(!email||!code||!password){authMsg('Enter your email, the 6-digit code and a new password.');return}
  $('bReset').disabled=true;authMsg('Please wait\u2026',true);
  try{
    const r=await api('/api/reset',{email,code,password});
    AUTH.token=r.token;AUTH.email=r.email;
    authSet('al_token',AUTH.token);authSet('al_email',AUTH.email);
    $('codeIn').value=$('newPassIn').value=$('passIn').value='';$('resetBox').hidden=true;authMsg('');
    await enterAccount();
  }catch(e){authMsg(e.status?e.message:'Cannot reach the game server.')}
  $('bReset').disabled=false;
});
$('passIn').addEventListener('keydown',e=>{if(e.key==='Enter')doAuth('login')});
$('pass2In').addEventListener('keydown',e=>{if(e.key==='Enter')doAuth('register')});
$('emailIn').addEventListener('keydown',e=>{if(e.key==='Enter')$('passIn').focus()});
$('emailIn').value=AUTH.email;
if(AUTH.token)api('/api/me').then(enterAccount).catch(e=>{
  if(e.status===401){authForget();AUTH.token='';authMsg('Session expired. Please log in again.')}
  else authMsg('Cannot reach the game server. Logging in needs the server to be running.');
});
hud();
try{$('nameIn').value=authGet('al_name')||''}catch(e){}
/* v5_235 iPhone Safari: no pinch / double-tap page zoom (viewport max-scale + touch-action:manipulation do most of it; gesture events are the iOS pinch). The game's own two-finger camera uses pointer events and is not affected. */
for(const g of ['gesturestart','gesturechange','gestureend'])document.addEventListener(g,e=>e.preventDefault(),{passive:false});
netConnect();
/* v5_120 read-only bridge for tutorial.js (the guided tutorial). It only exposes state for reading; nothing here changes the game. */
window.WOA_API={get P(){return P},get SCD(){return SCD},get EQ(){return EQ},get AUTH(){return AUTH},get started(){return started},get MP(){return MP},PHONE:PHONE,
  inTown:()=>inTown(),pvpOnly:()=>pvpOnly(),say:(t,c)=>say(t,c)};
requestAnimationFrame(frame);
/* ---------- v5_391 STAY CONNECTED WHEN THE PHONE / PC IS LOCKED ----------
   A locked phone or PC hides the page; the browser / OS then throttles or freezes it and the connection dies. What this part does (best effort, a web page cannot force it):
   1. a looping near-silent <audio> + Media Session: the OS keeps a page that is playing audio alive with the screen off (Android Chrome, iOS Safari / home-screen app).
      It may show a small "World of Ascension" media card on the lock screen. ?ka=0 (or localStorage woa_ka='0') turns this part off.
   2. a Web Lock: Chrome does not freeze / discard a page that holds one.
   3. a Worker heartbeat (workers are not throttled): the ping + dead-connection watchdog + reconnect keep running while the page is hidden
      (main-thread timers of a hidden tab are slowed to 1 per minute, so the old reconnect could wait a minute).
   4. on waking (visible / pageshow / focus / online / resume): a ping probe. If the socket is still alive the game carries on at once (no 'Connection lost' wall);
      if nothing answers within 4 s the socket is closed and re-opened immediately.
   The server side (ws.go / game.go): a sleeping client now gets 90 s instead of 40 s before the server drops it. */
const KA={on:true,aud:null,lock:false,seq:0,tryAt:0};
try{KA.on=!/[?&]ka=0(&|$)/.test(location.search)&&localStorage.getItem('woa_ka')!=='0'}catch(e){}
function kaWavUrl(){
  const n=8000,b=new Uint8Array(44+n*2),dv=new DataView(b.buffer),w=(o,t)=>{for(let i=0;i<t.length;i++)b[o+i]=t.charCodeAt(i)};
  w(0,'RIFF');dv.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
  dv.setUint32(24,8000,true);dv.setUint32(28,16000,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,'data');dv.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)dv.setInt16(44+i*2,(i&1)?2:-2,true); /* about -84 dBFS: inaudible, but not digital silence (some systems stop a silent stream) */
  return URL.createObjectURL(new Blob([b],{type:'audio/wav'}));
}
function kaPlay(){
  if(!KA.on||!started||!KA.aud)return;
  if(KA.aud.paused){try{const p=KA.aud.play();if(p&&p.catch)p.catch(()=>{})}catch(e){}}
  try{if(navigator.mediaSession)navigator.mediaSession.playbackState='playing'}catch(e){}
}
function netProbe(){ /* just woke up: is the socket still alive? */
  if(!started||!AUTH.ok||NET.giveUp)return;
  const w=NET.ws;
  if(!w||w.readyState>1){NET.fails=0;netConnect();return}
  if(w.readyState===0)return;
  const t0=Date.now();NET.grace=t0+6000;
  netSend({t:'pg',i:t0%1000000000});
  setTimeout(()=>{
    if(NET.ws!==w||(NET.lastMsg||0)>=t0)return; /* answered (or already replaced): fine */
    try{w.close()}catch(e){}
    setTimeout(()=>{if(NET.ws===w&&w.onclose)w.onclose()},1000); /* a dead socket never fires onclose by itself */
  },4000);
}
function keepAliveStart(){
  if(!KA.on||KA.aud)return;
  try{
    const a=new Audio(kaWavUrl());a.loop=true;a.setAttribute('playsinline','');KA.aud=a;
    a.addEventListener('pause',()=>{setTimeout(kaPlay,300)}); /* an OS interruption (call, other app) must not end it for good */
    kaPlay();
    const ms=navigator.mediaSession;
    if(ms){
      try{ms.metadata=new MediaMetadata({title:'World of Ascension',artist:'Staying connected'})}catch(e){}
      try{ms.setActionHandler('pause',()=>{kaPlay()})}catch(e){}
      try{ms.setActionHandler('play',()=>{kaPlay()})}catch(e){}
    }
  }catch(e){KA.aud=null}
  try{if(navigator.locks&&!KA.lock){KA.lock=true;navigator.locks.request('woa-alive',()=>new Promise(()=>{})).catch(()=>{KA.lock=false})}}catch(e){KA.lock=false}
}
window.addEventListener('pointerdown',kaPlay,{passive:true}); /* if the browser refused to start the audio before a touch, the next touch starts it */
document.addEventListener('visibilitychange',()=>{if(!document.hidden){kaPlay();netProbe()}else if(KA.on)kaPlay()});
window.addEventListener('pageshow',()=>{kaPlay();netProbe()});
window.addEventListener('focus',netProbe);
window.addEventListener('online',netProbe);
document.addEventListener('resume',()=>{kaPlay();netProbe()}); /* Page Lifecycle: the page was frozen and is running again */
(function(){ /* heartbeat while the page is hidden */
  let w=null;
  try{w=new Worker(URL.createObjectURL(new Blob(['setInterval(function(){postMessage(0)},1000)'],{type:'text/javascript'})))}catch(e){return}
  w.onmessage=()=>{
    if(!document.hidden||!started||!AUTH.ok||NET.giveUp)return;
    const now=Date.now(),s=NET.ws;
    if(!NET.on&&!(s&&s.readyState<=1)){ /* no socket: reconnect from here, the main-thread retry timer may be a minute late */
      if(now-KA.tryAt>2500){KA.tryAt=now;NET.fails=0;try{netConnect()}catch(e){}}
      return;
    }
    if(!NET.joined)return;
    if(!(++KA.seq&1))netSend({t:'pg',i:now%1000000000}); /* every 2 s, like the visible tab */
    if(s&&now>=(NET.grace||0)&&now-(NET.lastMsg||0)>=20000){ /* the visible-tab watchdog, but not throttled */
      try{s.close()}catch(e){}
      setTimeout(()=>{if(NET.ws===s&&s.onclose)s.onclose()},3000);
    }
  };
})();
})();
