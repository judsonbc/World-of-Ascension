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
