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
function qStoryStep(w,j,sp,beat){
  const k=sp[0],M=(j*2)%9,mons=[M,(M+1)%9],Z=n=>Array.from({length:n},(_,t)=>(j*3+t)%9);
  let s;
  if(k==='scout')s={k:'scout',zones:Z(sp[1]),to:'ren'};
  else if(k==='slay')s={k:'collect',mons:sp[2]!==undefined?[sp[2],sp[3]]:mons,n:sp[1],to:'ren'}; /* v5_412 ['slay',n,monA,monB] names the two monsters */
  else if(k==='collect')s={k:'collect',mons,n:sp[1],p:.35,item:sp[2],to:'hua'};
  else if(k==='boss')s={k:'boss',boss:sp[1],item:sp[2],to:'ren'};
  else if(k==='frags')s={k:'frags',bosses:[0,1,2],need:3,noun:'trophies',items:sp[1],to:'ren'};
  else if(k==='hunt')s={k:'hunt',mons:[sp[1]],n:sp[2],m:sp[3],item:sp[4],p:sp[5]||.6,to:'ren'}; /* v5_398 ['hunt',monsterIndex,kills,drops,itemName,dropChance] */
  else if(k==='mine')s={k:'mine',n:sp[1],to:'hua'};
  else if(k==='egg')s={k:'egg',n:sp[1],to:'ren'};
  else if(k==='hatch')s={k:'hatch',n:sp[1],sp:sp[2]?1:0,to:'ren'};
  else if(k==='pet')s={k:'pet',cls:sp[1],to:'ren'};
  else if(k==='forge')s={k:'forge',lv:sp[1],n:sp[2]||1,to:'hua'};
  else if(k==='gear')s={k:'gear',n:sp[1],r:sp[2]||0,g:sp[3]||0,lv:sp[4]||0,to:'hua'};
  else if(k==='pay'){const f=sp[1]||{};s={k:'pay',to:'ren',cost:{ore:f.o?qOre(w,f.o):0,coins:f.c?qCoins(w,f.c):0},btn:sp[2]}}
  else s={k:'pay',to:'ren',btn:sp[1]||'Continue'};
  s.say='<i>'+beat+'</i> '+qDefSay(s);
  return s;
}
function SQ(w,chapter,title,list,npc){
  const base=QDEF[w]||npc||QEND;
  const q=list.map((r,j)=>{
    const last=j===list.length-1,b=W[w];
    return {w,sq:j+1,n:list.length,name:r[0],tag:r[0],smith:base.smith,next:w+1,title:last?title:'',item:r[3],last,fin:'Complete the quest',
      minLv:Math.min(MAXLV,r[4]&&r[4].lv||b.lo),giver:(r[4]&&r[4].who)||base.giver,talk:r[4]&&r[4].talk,done:r[4]&&r[4].done,intro:r[1],outro:r[1],rCoins:qCoins(w,last?.4:.12)*10,rOre:qOre(w,last?.5:.15)*10,
      steps:[qStoryStep(w,j,r[2],r[1])]};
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
SQ(3,'Ch 2: The Awakened Gate','Gate-Awakener',[
 ['Voices Beyond the Pass','Through the stone he hears the distant sound of war.',['scout',3],'War-Horn Echo'],
 ['A Line of Gold','A line of gold runs through the rock and the Gate of Destiny awakens. Break the rock and follow it.',['mine',10],'Gold Vein Shard'],
 ['The Gate’s Guardian','The gate asks whether he truly learned to serve.',['boss',0,'Guardian’s Mark'],'Guardian’s Seal']]);
SQ(4,'Ch 3: The Crucible of Battle','Wall-Defender',[
 ['A Stranger at the Wall','He arrives as a stranger, but the suffering he sees makes that impossible.',['slay',25],'Burned Banner'],
 ['Standing Beside Others','He learns to trust that courage can be shared.',['slay',30],'Shieldmate’s Token'],
 ['Anger Makes a Poor Judge','Anger can make a sword quick but a judgment poor. Patience tempers steel: sharpen yours at the forge.',['forge',4],'Whetstone of Patience'],
 ['The Farms Beyond the Walls','He walks the fields the enemy burned beyond the walls.',['scout',3],'Ash Seed']]);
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
