/* ---------- PETS (v5_195): eggs drop from bosses, hatch in the bag, combine F > E > D > C > B > A > S. v5_219: the summoned pet gives its owner 2 stats (by pet species, see PET_PAIR in 01_core.js) and attacks monsters (petFight below). ----------
   P.eggs  = number of eggs (one stacked bag slot).
   P.pets  = { 's:c': count } stacks, s = species index (0 chicken, 1-5 special), c = class index (0 F ... 6 S). One bag slot per stack.
   Chicken is the common pet: it has no class and cannot be combined. */
const EGG_DROP_CHANCE=1,EGG_DROP_MIN=2,EGG_DROP_MAX=10,EGG_ORE=10,EGG_MULT=10;  /* v5_478 a boss drops a random 1-5 eggs; quest eggs: qEggN(world) = x2 (World 1) .. x10 (World 15) */                /* boss egg drop (bag full: the egg is sold for ore) */
const EGG_SPECIAL_CHANCE=20;                                    /* % chance a hatched egg is a special pet (else a chicken); v5_482: 20 (was 5) */
const PET_CLS=['F','E','D','C','B','A','S'],PET_CLS_COL=['#c4cdd2','#5aa9ff','#c07bff','#ff6a4a','#ffb02e','#4de3b0','#ff7ae0'],PET_CLS_SLOT=['cm','','pu','epic','leg','pa','ps'];
const PET_UP=[20,16,12,8,4,2];                                    /* % chance to combine class i + class i into class i+1 (v5_482 x4: F>E 20, E>D 16, D>C 12, C>B 8, B>A 4, A>S 2; original 5 / 4 / 3 / 2 / 1 / .5) */
const PET_SP=[{n:'Chicken',col:'#f3e6c4'},{n:'Dragon',col:'#f4b6cc'},{n:'Fairy',col:'#ff9ad5'},{n:'Phoenix',col:'#ff7a2a'},{n:'Tiger',col:'#ffb347'},{n:'Wolf',col:'#b9a38a'}];
P.eggs=0;P.pets={};P.petLv={};P.petEv={};P.petBd={};P.petEq={};P.petBag=[];P.petWh=[];P.gemW={};P.petGr={};P.petEx=[];P.petRc={};P.petAr={};P.pet=null;P.pf=null;P.mnt=false; /* P.pet = key of the summoned pet ('s:c') or null; P.pf = where it is (follows you) */
let petComb=null; /* combine mode: {a:'s:c' first pet, b:'s:c' second pet or null} */
const petKey=(s,c)=>s+':'+c,petParse=k=>{const a=k.split(':');return{s:a[0]|0,c:a[1]|0}};
const petsObj=()=>P.pets||(P.pets={});
/* v5_201: validate a pet key received from another player ("s:c"); returns '' for anything invalid */
function petKeyClean(k){if(typeof k!=='string'||!/^[0-5]:[0-6]$/.test(k))return '';return k[0]==='0'&&k[2]!=='0'?'':k}
const petStacks=()=>Object.keys(petsObj()).filter(k=>petsObj()[k]>0).length;
const petName=(s,c)=>s===0?'Chicken':PET_SP[s].n+' [Class '+PET_CLS[c]+']';
const petCol=(s,c)=>s===0?PET_SP[0].col:PET_CLS_COL[c];
function petAdd(s,c,n){const o=petsObj(),k=petKey(s,c);o[k]=(o[k]||0)+n}
function petTake(s,c,n){const o=petsObj(),k=petKey(s,c);o[k]=(o[k]||0)-n;if(o[k]<=0){delete o[k];if(P.petLv)delete P.petLv[k];if(P.petEv)delete P.petEv[k];if(P.petBd)delete P.petBd[k];petGrReturn(k);if(P.petEq)delete P.petEq[k]}} /* v5_601 the last copy of a type is gone: its level goes with it */
function parsePets(o){const out={};if(o&&typeof o==='object')for(const k in o){const p=petParse(k);if(p.s<0||p.s>=PET_SP.length||p.c<0||p.c>=PET_CLS.length)continue;if(p.s===0&&p.c!==0)continue;const n=Math.min(99999,o[k]|0);if(n>0)out[petKey(p.s,p.c)]=n}return out}
/* ---- icons ---- */
ICONS.egg=()=>svgW('<path d="M32 5C20 5 11 28 11 40c0 12 9 19 21 19s21-7 21-19C53 28 44 5 32 5z" fill="#f4ecd8" stroke="#8a7a56" stroke-width="2"/><circle cx="24" cy="38" r="4" fill="#ffc43d"/><circle cx="39" cy="30" r="3.5" fill="#7fb0e8"/><circle cx="36" cy="47" r="4" fill="#e88aa8"/><path d="M20 22q4-9 10-12" stroke="#fff" stroke-width="3" fill="none" opacity=".7" stroke-linecap="round"/>');
ICONS.pet=[
 c=>svgW('<ellipse cx="30" cy="40" rx="18" ry="15" fill="#f6efd8" stroke="#8a7a56" stroke-width="2"/><circle cx="44" cy="25" r="10" fill="#f6efd8" stroke="#8a7a56" stroke-width="2"/><path d="M40 11q4-6 8 0q4-5 6 2z" fill="#e0412f" stroke="#7a1c14" stroke-width="1.5"/><path d="M53 26l8 3-8 3z" fill="#f0a030" stroke="#8a5a10" stroke-width="1.5"/><circle cx="46" cy="23" r="2" fill="#222"/><path d="M13 36q-6 2-6 10 8-2 10-6z" fill="#e9dfbf" stroke="#8a7a56" stroke-width="1.5"/><path d="M26 54v6M34 54v6" stroke="#f0a030" stroke-width="3"/>'),
 c=>svgW('<path d="M6 30l16-16 6 14-10 8z" fill="#f2a7c3" stroke="#6b2a44" stroke-width="2"/><path d="M58 30L42 14l-6 14 10 8z" fill="#f2a7c3" stroke="#6b2a44" stroke-width="2"/><ellipse cx="32" cy="38" rx="12" ry="14" fill="#fbe9f0" stroke="#6b2a44" stroke-width="2"/><path d="M24 14l4 10M40 14l-4 10" stroke="#ffc43d" stroke-width="3" stroke-linecap="round"/><ellipse cx="32" cy="44" rx="7" ry="5" fill="#ffffff"/><circle cx="26" cy="34" r="2.5" fill="#ffe14a" stroke="#222"/><circle cx="38" cy="34" r="2.5" fill="#ffe14a" stroke="#222"/><circle cx="29" cy="44" r="1.2" fill="#6b2a44"/><circle cx="35" cy="44" r="1.2" fill="#6b2a44"/>'),
 c=>svgW('<path d="M30 30L8 12q-2 18 12 26z" fill="#bfe8ff" stroke="#6aa8d8" stroke-width="1.5" opacity=".9"/><path d="M34 30l22-18q2 18-12 26z" fill="#bfe8ff" stroke="#6aa8d8" stroke-width="1.5" opacity=".9"/><circle cx="32" cy="18" r="8" fill="#ffd9c0" stroke="#8a5a40" stroke-width="1.5"/><path d="M23 16q4-12 18 0q-2-4-9-4t-9 4z" fill="#ff9ad5" stroke="#a04070" stroke-width="1.5"/><path d="M26 26h12l5 22H21z" fill="#ff9ad5" stroke="#a04070" stroke-width="2"/><path d="M28 48v10M36 48v10" stroke="#ffd9c0" stroke-width="3"/><path d="M50 40l2 5 5 1-4 4 1 5-5-3-5 3 1-5-4-4 5-1z" fill="#ffe14a" stroke="#a07a10" stroke-width="1"/>'),
 c=>svgW('<path d="M32 36L4 18q4 24 28 28z" fill="#ff7a2a" stroke="#7a2a08" stroke-width="2"/><path d="M32 36l28-18q-4 24-28 28z" fill="#ff7a2a" stroke="#7a2a08" stroke-width="2"/><path d="M32 40q-12 6-6 22 6-8 6-12 0 4 6 12 6-16-6-22z" fill="#ffd23a" stroke="#c0500a" stroke-width="1.5"/><ellipse cx="32" cy="32" rx="9" ry="12" fill="#ff9a3a" stroke="#7a2a08" stroke-width="2"/><circle cx="32" cy="16" r="8" fill="#ffb347" stroke="#7a2a08" stroke-width="2"/><path d="M26 10q2-8 6-8-1 4 2 6 2-4 6-4-2 6-4 8z" fill="#e0412f"/><path d="M30 18l-2 6 4-2 4 2-2-6z" fill="#ffe14a" stroke="#8a5a10" stroke-width="1"/><circle cx="29" cy="15" r="1.6" fill="#222"/><circle cx="35" cy="15" r="1.6" fill="#222"/>'),
 c=>svgW('<path d="M12 22L9 6l14 8zM52 22l3-16-14 8z" fill="#ffb347" stroke="#7a4a08" stroke-width="2"/><ellipse cx="32" cy="34" rx="22" ry="21" fill="#ffb347" stroke="#7a4a08" stroke-width="2"/><path d="M32 13v9M22 15l3 8M42 15l-3 8M10 32h8M54 32h-8M12 42l7-2M52 42l-7-2" stroke="#2a1a08" stroke-width="3" stroke-linecap="round"/><ellipse cx="32" cy="44" rx="11" ry="8" fill="#fff4dc"/><circle cx="23" cy="31" r="3" fill="#ffe14a" stroke="#222" stroke-width="1.5"/><circle cx="41" cy="31" r="3" fill="#ffe14a" stroke="#222" stroke-width="1.5"/><path d="M29 40h6l-3 4z" fill="#e0707a" stroke="#222" stroke-width="1"/><path d="M32 44v4M26 48q6 4 12 0" stroke="#222" stroke-width="1.5" fill="none"/>'),
 c=>svgW('<path d="M12 28L8 4l16 12zM52 28l4-24-16 12z" fill="#aab7c4" stroke="#33414f" stroke-width="2"/><path d="M12 28q-4 18 12 28h16q16-10 12-28-8-10-20-10t-20 10z" fill="#aab7c4" stroke="#33414f" stroke-width="2"/><path d="M24 40q8-6 16 0l-4 16H28z" fill="#e8eef4" stroke="#33414f" stroke-width="1.5"/><path d="M28 44h8l-4 7z" fill="#222"/><circle cx="23" cy="32" r="2.8" fill="#ffd23a" stroke="#222"/><circle cx="41" cy="32" r="2.8" fill="#ffd23a" stroke="#222"/><path d="M20 22l3 5M44 22l-3 5" stroke="#6b7a88" stroke-width="2"/>')];
const petIcon=(s,c)=>ICONS.pet[s](petCol(s,c));
/* ---- boss drop ---- */
const qEggN=w=>(2+Math.round((Math.max(1,Math.min(15,w|0))-1)*8/14))*EGG_MULT; /* v5_478 eggs a quest of world w pays: 2 (World 1) .. 10 (World 15) */
function giveEgg(m,cnt){
  const n=cnt>0?Math.floor(cnt):EGG_DROP_MIN+Math.floor(rnd()*(EGG_DROP_MAX-EGG_DROP_MIN+1)); /* v5_483 a boss drops 2-10 eggs (EGG_MULT now only scales quest + achievement eggs) */
  if(P.eggs===0&&bagCount()>=BAG_CAP){
    const ore=EGG_ORE*n;P.ore+=ore;lootIcon('o','&#9670;',ore,'#7fe0ee');
    say('Bag full. Sold '+n+' Pet Egg'+(n>1?'s':'')+' for '+ore+' ore.','#7fe0ee');bagLog('Bag full: sold '+n+' Pet Egg'+(n>1?'s':'')+' \u2192 '+ore+' ore','#7fe0ee');save();return}
  P.eggs+=n;if(typeof nestRender==='function')nestRender();lootIcon('egg','&#9711;',n,'#f4ecd8');pop(P.x+28,P.y-52,'+'+n+' Pet Egg'+(n>1?'s':''),'#f4ecd8',13);
  say((m?m.name+' dropped '+(n>1?n+' Pet Eggs':'a Pet Egg')+'! ':'')+'Open the Pet Nest (U, or Menu > Pet Nest) to hatch it.','#f4ecd8',6000);bagLog('+'+n+' Pet Egg'+(n>1?'s':''),'#f4ecd8');qCount('egg',n);save();
}
/* ---- hatching ---- */
function hatchRoll(){return rnd()*100<EGG_SPECIAL_CHANCE?1+Math.floor(rnd()*5):0}
function hatchEggs(n){
  n=Math.min(n,P.eggs);if(n<=0)return;
  const got={};let done=0,first=null;
  for(let i=0;i<n;i++){
    const s=hatchRoll(),k=petKey(s,0),isNew=!(petsObj()[k]>0),freed=P.eggs===1;
    if(isNew&&!got[k]&&bagCount()>=BAG_CAP&&!freed){if(!done)say('Your bag is full. Make room to hatch this egg.','#8d9aa2',4000);break}
    P.eggs--;petAdd(s,0,1);got[k]=(got[k]||0)+1;done++;achCount('eh');if(!first)first=k;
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
    const lose=rnd()<.5?A:B;achCombineFail(c);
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
  if(P.eggs>0)a.push({id:'egg',n:'Pet Egg',v:P.eggs,t:fmtQ(P.eggs),r:'pu',ic:ICONS.egg(),d:'Dropped by world bosses.\nHatch it in the Pet Nest.\n\nChances:\n'+EGG_SPECIAL_CHANCE+'% special pet, Class F (Dragon, Fairy, Phoenix, Tiger or Wolf)\n'+(100-EGG_SPECIAL_CHANCE)+'% Chicken',egg:1});
  const o=petsObj(),ks=Object.keys(o).filter(k=>o[k]>0).sort((x,y)=>{const a=petParse(x),b=petParse(y);return b.c-a.c||a.s-b.s});
  for(const k of ks){const p=petParse(k),n=o[k];
    a.push({id:'pet_'+k,n:p.s===0?'Chicken':PET_SP[p.s].n+' (Class '+PET_CLS[p.c]+')',v:n,t:p.s===0?'\u00d7'+fmtQ(n):PET_CLS[p.c]+(n>1?' \u00d7'+n:''),r:p.s===0?'cm':PET_CLS_SLOT[p.c],ic:petIcon(p.s,p.c),
      d:(P.pet===k?'SUMMONED: fighting beside you\n':'')+(p.s===0?'Common pet. Cannot be combined.':'Class '+PET_CLS[p.c]+' pet')+'\n'+petInfoText(p.s,p.c)+(p.s===0?'':(petCanCombine(p)?'\n\nCombine (in the Pet Nest):\n2 Class '+PET_CLS[p.c]+' '+PET_SP[p.s].n+'s (same pet only)\n'+PET_UP[p.c]+'% chance of Class '+PET_CLS[p.c+1]+'\nOn failure 1 of the 2 is destroyed':'\n\nThis is the highest class.')),pet:{key:k,s:p.s,c:p.c,n:n}})}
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
  if(sel.gem){mk('Gem Combine','pri',()=>{nestOpen('gems');gemPick(sel.gem)})} /* v5_756 every gem shows it; gemPick ignores Legendary */
  else if(sel.egg){mk('Pet Nest','pri',()=>nestOpen('hatch'))}
  else if(sel.pet){
    const on=P.pet===sel.pet.key;
    mk(on?'Dismiss':'Summon',on?'':'pri',()=>on?petDismiss():petSummon(sel.pet.key));
    if(petMountable(sel.pet.s,sel.pet.c)&&on)mk(P.mnt?'Dismount':'Mount','pri',petMountToggle);
    if(sel.pet.s===0){ /* v5_744 frying asks first; Cancel sits after Confirm */
      const c=bagConfirm==='fry1'?1:bagConfirm==='fryall'?sel.pet.n:0;
      if(c){mk('Confirm fry '+c,'pri',()=>{bagConfirm=null;fryChicken(c);renderBag()});mk('Cancel','',()=>{bagConfirm=null;renderBag()})}
      else{mk('Fry (\u2192 Fried Chicken)','pri',()=>{bagConfirm='fry1';renderBag()});if(sel.pet.n>1)mk('Fry all ('+sel.pet.n+')','',()=>{bagConfirm='fryall';renderBag()})}
    }
    mk('Pet Menu','',()=>nestOpen('pets')) /* v5_603 one button for pets (v5_605: the separate Pet Nest button was the same window); Combine is inside it */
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
  return atk*PET_ATK_PCT[p.s===0?0:p.c]/100*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K*petAtkMul(petLvOf(P.pet))*petGrowMul(P.pet)*petEqMul(P.pet,0)};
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
const petTgtOk=m=>!!m&&!m.dead&&!m.pend&&dist(m.x,m.y,P.x,P.y)<PET_CHASE&&(!m.isPl||petPlOk(m)); /* v5_601 a player counts when you may hit him (PvP) */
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
/* ---------- PET LEVELS (v5_601) ----------
   The SUMMONED pet earns PET_XP_SHARE of the progress you make: every EXP you gain counts as (EXP / EXP needed for your level) player levels, and the pet gets that fraction x PET_XP_SHARE.
   Pet level L -> L+1 needs petLvNeed(L) of those units (tune the two numbers), so it stays the same speed whatever your own level is. The class caps the level (PET_LV_CAP in 01_core.js: F 10 ... S 100).
   Each level: +PET_LV_STAT_K stats given to you and +PET_LV_ATK_K attack damage. The level belongs to the pet TYPE (species + class), shared by every copy of it. Saved as pl in the save. */
const PET_XP_SHARE=.5,petLvNeed=l=>4+.5*l; /* v5_681 x10 (was .4+.05*l) */
function parsePetLv(o,pets){const out={};if(o&&typeof o==='object')for(const k in o){if(!(pets&&pets[k]>0))continue;const p=petParse(k);if(p.s<0||p.s>=PET_SP.length||p.c<0||p.c>=PET_CLS.length)continue;const e=o[k];if(!e||typeof e!=='object')continue;const cap=PET_LV_CAP[p.c],lv=Math.max(1,Math.min(cap,e.lv|0)),xp=+e.xp;out[k]={lv,xp:lv>=cap||!isFinite(xp)?0:Math.max(0,Math.min(xp,petLvNeed(lv)))}}return out}
function petAddUnits(k,u){ /* adds EXP units to the pet type k, levels it up inside its class cap; returns the level before and after */
  const p=petParse(k),cap=PET_LV_CAP[p.c],o=(P.petLv||(P.petLv={}))[k]||(P.petLv[k]={lv:1,xp:0}),from=o.lv;
  if(o.lv>=cap){o.xp=0;return {from,to:from}}
  o.xp+=u;while(o.lv<cap&&o.xp>=petLvNeed(o.lv)){o.xp-=petLvNeed(o.lv);o.lv++}
  if(o.lv>=cap)o.xp=0;
  return {from,to:o.lv};
}
function parsePetBd(o,pets){const out={};if(o&&typeof o==='object')for(const k in o){const v=Math.min(PET_BD_MAX,o[k]|0);if(v>0&&pets&&pets[k]>0)out[k]=v}return out}
function petAddBond(k,v){
  const h=petHearts(k);(P.petBd||(P.petBd={}))[k]=Math.min(PET_BD_MAX,petBond(k)+v);
  if(petHearts(k)>h){const p=petParse(k);say('Your bond with your '+petName(p.s,p.c)+' grew: '+petHearts(k)+' / '+PET_BD_MAX/PET_BD_STEP+' hearts (+'+Math.round(petHearts(k)*PET_BD_K*100)+'% stats and attack).','#ff9ad5',5000);P.hp=Math.min(P.hp,maxHp())}
}
function petGainXp(n){
  const k=P.pet;if(!k||!(n>0)||!(petsObj()[k]>0))return;
  petAddBond(k,1);
  const r=petAddUnits(k,n/Math.max(1,expNext())*PET_XP_SHARE*(1+petGrStat(k,'xp')/100));
  if(r.to>r.from)petLvUp(k,r.from,r.to);
}
/* v5_602 PET FOOD (potion key 'pf' in P.pots, stock / shop / drops in 03_items_forge_bag.js + 02_combat.js): each one is PET_FOOD_U EXP units, the same units as petLvNeed(L) (4.5 at level 1, 53.5 at level 99),
   so a level-1 pet needs 2 foods per level and a level-99 pet 18. Fed to the SUMMONED pet; nothing is used up when the pet is already at its class cap. */
const PET_FOOD_U=.3,ICON_PF=()=>svgW('<path d="M10 30h44q-1 20-22 24Q11 50 10 30z" fill="#b9854f" stroke="#5a3a18" stroke-width="2"/><ellipse cx="32" cy="30" rx="22" ry="6" fill="#d9a46a" stroke="#5a3a18" stroke-width="2"/><circle cx="22" cy="24" r="5" fill="#9a5a2a" stroke="#4a2a0c" stroke-width="1.5"/><circle cx="33" cy="20" r="5.5" fill="#b8723a" stroke="#4a2a0c" stroke-width="1.5"/><circle cx="43" cy="25" r="5" fill="#9a5a2a" stroke="#4a2a0c" stroke-width="1.5"/><path d="M20 38q12 8 24 0" stroke="#7a4a20" stroke-width="2" fill="none" opacity=".6"/>');
ICONS.pf=ICON_PF;
function petFeed(n){
  n=Math.max(1,n|0);const k=P.pet;
  if(!k||!(petsObj()[k]>0)){say('Summon a pet first, then feed it.','#8d9aa2');return}
  const p=petParse(k),nm=p.s===0?'Chicken':PET_SP[p.s].n,cap=PET_LV_CAP[p.c];
  if(P.pots.pf<=0){say('No Pet Food. Monsters drop it and the Potion Merchant sells it (N in your hub).','#8d9aa2');return}
  if(petLvOf(k)>=cap&&petBond(k)>=PET_BD_MAX){say('Your '+nm+' is at the highest level its class can reach ('+cap+'). Combine it into a higher class to raise the cap.','#8d9aa2',5000);return}
  const from=petLvOf(k);let used=0,to=from;
  while(used<n&&P.pots.pf>0&&(to<cap||petBond(k)<PET_BD_MAX)){P.pots.pf--;used++;petAddBond(k,PET_BD_FOOD);to=petAddUnits(k,PET_FOOD_U).to}
  const col=PET_SP[p.s].col;SFX('potion');
  if(P.pf)spark(P.pf.x,P.pf.y,'#9ee08a',10,100,.6,3);pop(P.x,P.y-50,'-'+used+' Pet Food','#9ee08a',13);
  say('Fed '+used+' Pet Food to your '+nm+(to>from?'.':to>=cap?'. Your bond grows.':'. It is still level '+to+' ('+Math.min(99,Math.floor(((P.petLv[k]&&P.petLv[k].xp)||0)/petLvNeed(to)*100))+'% to the next).'),'#9ee08a',3500);
  if(to>from)petLvUp(k,from,to);else{save();if(!$('bag').hidden)renderBag()}
}
function petLvUp(k,from,to){
  const p=petParse(k),nm=p.s===0?'Chicken':PET_SP[p.s].n,col=petCol(p.s,p.c);
  say('Your '+nm+' reached level '+to+'!',col,4500);pop(P.x,P.y-62,'PET LV '+to,col,15);
  if(P.pf)spark(P.pf.x,P.pf.y,col,14,140,.6,3);
  for(const sk of (PET_SK[p.s]||[]))if(sk.lv>from&&sk.lv<=to)say('Your '+nm+' learned '+sk.n+'!','#ffe14a',7000);
  petValidate();P.hp=Math.min(P.hp,maxHp());save();if(!$('bag').hidden)renderBag();
}
function parsePetEv(o,pets){const out={};if(o&&typeof o==='object')for(const k in o)if(o[k]&&pets&&pets[k]>0)out[k]=1;return out}
const petEvCost=k=>{const food=PET_EV_FOOD[petParse(k).c];return{food,coins:food*5*potPrice()}}; /* v5_688 coins x50 of the old price (food is already x10) */
function petEvolve(k){
  const p=petParse(k),cap=PET_LV_CAP[p.c],q=petEvCost(k);
  if(!(petsObj()[k]>0)||petEvolved(k))return;
  if(petLvOf(k)<cap){say('Your pet must be level '+cap+' to evolve.','#8d9aa2',4000);return}
  if((P.pots.pf|0)<q.food||P.coins<q.coins){say('Evolving needs '+q.food+' Pet Food and '+q.coins.toLocaleString()+' coins.','#8d9aa2',5000);return}
  P.pots.pf-=q.food;P.coins-=q.coins;(P.petEv||(P.petEv={}))[k]=1;P.hp=Math.min(P.hp,maxHp());
  say('Your '+petName(p.s,p.c)+' evolved! Its stats and attack are '+Math.round((PET_EV_MUL-1)*100)+'% stronger.','#ffd36b',6000);
  SFX('levelup');spark(P.x,P.y,'#ffd36b',40,220,.9,3.2);ring(P.x,P.y,90,'#ffd36b');save();if(!$('bag').hidden)renderBag();
}
function parsePetEq(o,pets){const out={};if(o&&typeof o==='object')for(const k in o)if(Array.isArray(o[k])&&pets&&pets[k]>0)out[k]=PET_EQ.map((e,i)=>clamp(o[k][i]|0,0,PET_EQ_MAX));return out}
const PET_EQ_RAR=[.25,.5,1,2]; /* v5_740 price x by rarity of the worn piece: Common, Rare, Epic, Legendary */
const petGrCost=it=>{const l=it?it.up|0:0,x=it?PET_EQ_RAR[it.r]*it.g/8:1;return{ore:Math.round(PET_EQ_ORE[l]*x),coins:Math.round(PET_EQ_COIN[l]*2000*x)}}; /* v5_742 rarity x grade (G8 = x1), not tied to character level */
const petEqCost=(k,i)=>petGrCost(P.petGr&&P.petGr[k]&&P.petGr[k][i]);

let petUpT=0;
function petUpPop(ok,nm,lv){ /* v5_684 small SUCCESS / FAILED popup over the Pet Nest; does not block taps and hides after ~1.7 s */
  const e=$('petUpRes');if(!e)return;
  e.className=ok?'ok':'bad';e.firstChild.textContent=ok?'SUCCESS':'FAILED';
  e.lastChild.textContent=ok?'Pet '+nm+' upgraded to +'+lv:'Pet '+nm+' stays +'+lv+' \u00b7 materials lost';
  e.hidden=false;e.style.animation='none';void e.offsetWidth;e.style.animation='frPop .25s ease-out';
  clearTimeout(petUpT);petUpT=setTimeout(()=>{e.hidden=true},1700);
}
function petGrUpgrade(it){ /* v5_745 works on any piece, worn or spare (Pet Gear Bag) */
  if(!it||(it.up|0)>=PET_EQ_MAX)return;
  const q=petGrCost(it),nm=PET_EQ[it.s].n,l=it.up|0;
  if(P.ore<q.ore||P.coins<q.coins){say('This upgrade needs '+q.ore+' Darksteel Ore and '+q.coins.toLocaleString()+' coins.','#8d9aa2',5000);return}
  P.ore-=q.ore;P.coins-=q.coins;
  if(Math.random()*100>=PET_EQ_CHANCE[l]){ /* v5_683 a failed upgrade burns the materials and keeps the level */
    say('Pet '+nm+' upgrade failed. Materials lost, level '+l+' kept.','#ff4b38',4000);SFX('fail');petUpPop(false,nm,l)}
  else{it.up=l+1;P.hp=Math.min(P.hp,maxHp());say('Pet '+nm+' is now level '+it.up+'.','#ffd36b',4000);SFX('levelup');petUpPop(true,nm,it.up)}
  save();if(!$('bag').hidden)renderBag();
}
function petEqUp(k,i){
  if(!(petsObj()[k]>0))return;
  const it=P.petGr&&P.petGr[k]&&P.petGr[k][i];
  if(!it){say('Equip a '+PET_EQ[i].n+' before upgrading that slot.','#8d9aa2',4000);return}
  petGrUpgrade(it);
}
function petLvLine(s,c){ /* v5_737 returns lines: level, then skills */
  const k=petKey(s,c),L=petLvOf(k),cap=PET_LV_CAP[c],o=P.petLv&&P.petLv[k],pc=o&&L<cap?Math.min(99,Math.floor(o.xp/petLvNeed(L)*100)):0,sks=PET_SK[s]||[];
  return {lv:'Level '+L+'/'+cap+(L<cap?' (EXP '+pc+'%)':' (max for this class)'),
    sk:sks.map(sk=>sk.n+' (Lv '+sk.lv+(L>=sk.lv?', learned':sk.lv>cap?', needs a higher class':'')+')\n\u2022 '+petSkDesc(sk,c))};
}
/* ---------- PET SKILLS (v5_601) ----------
   Each species has up to 3 skills that the pet casts BY ITSELF, each with its own cooldown, once the pet's level reaches the skill's level (Lv 10 / 25 / 50; a class only reaches the later ones if its cap allows it).
   Kinds: hit = one big hit (m x the pet's hit) | nova = a hit on the target and everything within rad | dot = a hit, then t ticks of tm x the hit every .8 s | multi = h quick hits (a nova each when rad is set) |
   heal = heals YOU p% of max HP (only when below 75%) | shield = gives YOU a p% max HP shield (when you were just hit). Damage skills follow your attack rules (not while you move; players only when you may hit them).
   Heal / shield % scale with the pet's class (half at F ... full at S). All numbers are here. */
const PET_SK=[
 [{lv:10,n:'Lucky Peck',k:'hit',m:3,cd:12,col:'#f3e6c4'}],
 [{lv:10,n:'Flame Nova',k:'nova',m:2.2,rad:130,cd:10,col:'#ff7a22'},{lv:25,n:'Dragon Scales',k:'shield',p:8,cd:20,col:'#f4b6cc'},{lv:50,n:'Inferno',k:'multi',m:1.5,h:5,rad:140,cd:30,col:'#ff5a1a'}],
 [{lv:10,n:'Healing Light',k:'heal',p:12,cd:16,col:'#7dffb0'},{lv:25,n:'Fairy Ward',k:'shield',p:10,cd:22,col:'#ff9ad5'},{lv:50,n:'Starfall',k:'nova',m:3,rad:150,cd:28,col:'#ffe9a0'}],
 [{lv:10,n:'Ember Burst',k:'dot',m:2.5,t:4,tm:.6,cd:9,col:'#ffb02e'},{lv:25,n:'Rebirth Ash',k:'heal',p:10,cd:24,col:'#ff9a3a'},{lv:50,n:'Solar Flare',k:'nova',m:4,rad:160,cd:40,col:'#ffd23a'}],
 [{lv:10,n:'Pounce',k:'hit',m:3.5,cd:8,col:'#ffb347'},{lv:25,n:'Savage Roar',k:'shield',p:6,cd:22,col:'#ffb347'},{lv:50,n:'Rending Frenzy',k:'multi',m:1.4,h:5,cd:25,col:'#ff8a3a'}],
 [{lv:10,n:'Bleeding Bite',k:'dot',m:2,t:4,tm:.5,cd:9,col:'#e04a4a'},{lv:25,n:'Pack Howl',k:'shield',p:7,cd:22,col:'#aab7c4'},{lv:50,n:'Alpha Hunt',k:'multi',m:1.6,h:4,cd:24,col:'#c9d4de'}]];
function petSkDesc(sk,c){
  const pc=sk.p?Math.round(sk.p*(.5+.5*PET_GF[c])*10)/10:0,cd=' every '+sk.cd+' s';
  return {hit:Math.round(sk.m*100)+'% pet damage in one hit'+cd,nova:Math.round(sk.m*100)+'% damage to the target and everything within '+sk.rad+cd,dot:Math.round(sk.m*100)+'% damage, then '+sk.t+' ticks of '+Math.round(sk.tm*100)+'%'+cd,
    multi:sk.h+' quick hits of '+Math.round(sk.m*100)+'%'+(sk.rad?' (area)':'')+cd,heal:'heals you '+pc+'% max HP when you are hurt'+cd,shield:'a '+pc+'% max HP shield when you are hit'+cd}[sk.k];
}
const PET_PVP_K=1,PET_PVP_REACH=380; /* v5_601 pet hits on players: damage factor (1 = as on monsters) and how close YOU must be (the server accepts player hits up to your class range + 160) */
const petHitPl=(q,d)=>hitPeer(q,Math.max(1,Math.round(d*PET_PVP_K)),false); /* goes through hitPeer: PvP rules, the server's damage rules and its hit rate limit apply as for your own hits */
function petPlOk(q){return !!q&&!!q.isPl&&!q.dead&&dist(q.x,q.y,P.x,P.y)<PET_PVP_REACH&&foes().includes(q)} /* a player you may hit right now (PvP mode, Arena or the one you targeted) */
function petNearFoe(){ /* nearest player I may hit, in Players Only mode and in the Arena */
  if(!(pvpOnly()||curWorld===ARENA))return null;
  let b=null,bd=PET_RANGE;for(const q of foes()){const d=dist(q.x,q.y,P.x,P.y);if(d<bd&&d<PET_PVP_REACH){bd=d;b=q}}return b;
}
function petPickFoe(){ /* what the pet shoots at: your target (monster or a player you may hit), else the nearest player (PvP / Arena), else the nearest monster */
  const T=P.target;
  if(T&&!T.dead&&!T.pend&&dist(T.x,T.y,P.x,P.y)<PET_RANGE&&(!T.isPl||petPlOk(T)))return T;
  const a=petNearFoe();if(a)return a;
  if(pvpOnly())return null;
  let b=null,bd=PET_RANGE;for(const m of mons){if(m.dead||m.pend||m.isPl||m.dummy)continue;const d=dist(m.x,m.y,P.x,P.y);if(d<bd){bd=d;b=m}}return b;
}
const petSkCd=[0,0,0];let petSkKey='';
function petSkHit(b,d){ /* one skill hit on a monster or a player; returns damage dealt (0 = nothing) */
  if(!b||b.dead||b.pend)return 0;
  if(b.isPl)return petPlOk(b)?petHitPl(b,d):0;
  const r=hitMonster(b,d,false,true);if(r>0&&P.pf)monHitFx(b,false,false,P.pf.x,P.pf.y);return r;
}
function petSkArea(b,rad){const a=[b];if(b.isPl){for(const q of foes())if(q!==b&&dist(q.x,q.y,b.x,b.y)<rad)a.push(q)}else for(const m of mons)if(m!==b&&!m.dead&&!m.pend&&!m.isPl&&dist(m.x,m.y,b.x,b.y)<rad)a.push(m);return a}
function petSkillStep(f,p,dt,moving){
  if(petSkKey!==P.pet){petSkKey=P.pet;petSkCd[0]=petSkCd[1]=petSkCd[2]=3} /* a freshly summoned pet waits 3 s before its first cast */
  for(let i=0;i<3;i++)if(petSkCd[i]>0)petSkCd[i]-=dt;
  const sks=PET_SK[p.s]||[],L=petLvOf(P.pet);
  for(let i=0;i<sks.length;i++){
    const sk=sks[i];if(L<sk.lv||petSkCd[i]>0)continue;
    const pc=sk.p?sk.p*(.5+.5*PET_GF[p.c]):0,mh=maxHp();
    if(sk.k==='heal'){
      if(P.hp>=mh*.75)continue;
      const h=Math.max(1,Math.round(mh*pc/100));P.hp=Math.min(mh,P.hp+h);
      pop(P.x,P.y-40,'+'+h,'#7dffb0',13);ring(P.x,P.y,46,sk.col);spark(f.x,f.y,sk.col,12,120,.5,3);
    }else if(sk.k==='shield'){
      if(!(P.slowT>0)||(P.shT>0&&P.sh>0))continue;
      sigShield(pc/100,6);ring(P.x,P.y,50,sk.col);spark(P.x,P.y,sk.col,12,140,.4,2.6);
    }else{
      if(moving)continue;
      const b=petPickFoe();if(!b)continue;
      const base=petHitDmg(),dm=m=>Math.max(1,Math.round(base*m*(.9+rnd()*.2)));
      if(sk.k==='hit'){petSkHit(b,dm(sk.m));ring(b.x,b.y,40,sk.col);spark(b.x,b.y,sk.col,14,170,.4,3)}
      else if(sk.k==='nova'){for(const t of petSkArea(b,sk.rad))petSkHit(t,dm(sk.m*(t===b?1:.7)));ring(b.x,b.y,sk.rad,sk.col,'whirl');spark(b.x,b.y,sk.col,22,sk.rad*1.4,.5,3)}
      else if(sk.k==='dot'){petSkHit(b,dm(sk.m));spark(b.x,b.y,sk.col,12,150,.4,3);const tk=dm(sk.tm);for(let j=1;j<=sk.t;j++)delayed.push({t:.8*j,f:()=>{if(!b.dead&&!b.pend){petSkHit(b,tk);spark(b.x,b.y,sk.col,5,90,.3,2.6)}}})}
      else if(sk.k==='multi'){for(let j=0;j<sk.h;j++){const d1=dm(sk.m);delayed.push({t:.3*j,f:()=>{if(b.dead||b.pend||P.dead>0)return;if(sk.rad){for(const t of petSkArea(b,sk.rad))petSkHit(t,Math.round(d1*(t===b?1:.7)));ring(b.x,b.y,sk.rad*.8,sk.col)}else petSkHit(b,d1);spark(b.x,b.y,sk.col,9,150,.3,2.8)}})}}
      petFightAt=time;petAtkN++;petTgt=b.isPl?petTgt:b;
    }
    petSkCd[i]=sk.cd*petCdMul(P.pet);pop(f.x,f.y-46,sk.n,sk.col,13);return; /* one cast per frame */
  }
}
function petFight(dt){
  if(P.pf)P.pf.tgt=null; /* melee target is set again below every frame it still applies */
  const moving=petPlayerMoving(dt);
  if(P.mnt)return; /* v5_513 riding: the pet carries you, it does not fight */
  if(!P.pet||!P.pf||P.dead>0||inTown())return;
  const p=petParse(P.pet),F=PET_FIGHT[p.s];if(!F)return;
  const f=P.pf;petCd-=dt;
  petSkillStep(f,p,dt,moving); /* v5_601 pet skills (own cooldowns) */
  if(petIsMelee(F)){
    if(moving)return; /* v5_283 you are moving: no target, the pet follows you instead (petStep) */
    let b=petTgtOk(P.target)?P.target:(petTgtOk(petTgt)&&!petTgt.dead?petTgt:null);
    if(!b&&(pvpOnly()||curWorld===ARENA))b=petNearFoe(); /* v5_601 PvP: players first in Players Only mode and in the Arena */
    if(!b&&!pvpOnly()){let bd=PET_RANGE;for(const m of mons){if(m.dead||m.pend||m.dummy)continue;const d=dist(m.x,m.y,P.x,P.y);if(d<bd){bd=d;b=m}}}
    if(!b)return;
    f.tgt=b;petTgt=b;
    if(petCd>0||dist(f.x,f.y,b.x,b.y)>b.r+PET_HIT_REACH)return; /* still running up to it, or recovering */
    petCd=F.iv/(1+petGrStat(P.pet,'aspd')/100);petFightAt=time;petAtkN++;
    const d=Math.max(1,Math.round(petHitDmg()*(.9+rnd()*.2)));if(b.isPl)petHitPl(b,d);else if(hitMonster(b,d,false)>0)monHitFx(b,false,false,f.x,f.y); /* v5_380 the enemy recoils away from the pet */
    spark(b.x,b.y,F.col,8,150,.35,3);
    return;
  }
  if(F.heal){petHc-=dt;if(petHc<=0){petHc=F.hiv;const mh=maxHp();if(P.hp<mh*.95){const h=Math.max(1,Math.round(mh*F.heal[p.c]/100));P.hp=Math.min(mh,P.hp+h);pop(P.x,P.y-40,'+'+h,'#7dffb0',13);spark(f.x,f.y,'#ff9ad5',10,110,.5,3);ring(P.x,P.y,40,'#7dffb0')}}}
  if(petCd>0||moving)return; /* v5_283 no attacks while you are moving */
  const b=petPickFoe();
  if(!b)return;
  petCd=F.iv/(1+petGrStat(P.pet,'aspd')/100);petFightAt=time;petAtkN++;petTgt=b;
  const base=petHitDmg(),one=(m,mul)=>{const d=Math.max(1,Math.round(base*(mul||1)*(.9+rnd()*.2)));if(m.isPl)return petHitPl(m,d)>0?d:0;if(hitMonster(m,d,false)>0)monHitFx(m,false,false,f.x,f.y);return d};
  sigLine(f.x,f.y,b.x,b.y,F.col,6);spark(b.x,b.y,F.col,8,150,.35,3);
  const d=one(b);
  if(F.kind==='fire'&&!b.isPl){ /* breath also scorches up to 2 other enemies near the target */
    ring(b.x,b.y,90,F.col);let n=0;
    for(const m of mons){if(n>=2)break;if(m===b||m.dead||m.pend)continue;if(dist(m.x,m.y,b.x,b.y)<110){one(m,.6);spark(m.x,m.y,F.col,6,120,.3,3);n++}}
  }else if(F.kind==='burn'&&d>0){ /* 3 burn ticks (no accuracy roll) */
    const tick=Math.max(1,Math.round(base*.25));
    for(let j=1;j<=3;j++)delayed.push({t:.8*j,f:()=>{if(b.dead||b.pend)return;if(b.isPl){if(petPlOk(b)){petHitPl(b,tick);spark(b.x,b.y,'#ff5a2a',5,90,.3,2.6)}}else{hitMonster(b,tick,false,true);spark(b.x,b.y,'#ff5a2a',5,90,.3,2.6)}}});
  }
}
/* text for the bag panel: what this pet gives YOU (fixed by its species) and how it attacks */
function petInfoText(s,c){
  const g=PET_GF[c]*(s===0?PET_CHICKEN_K:1)*petStatMul(petLvOf(petKey(s,c)))*petGrowMul(petKey(s,c))*petEqMul(petKey(s,c),1),st=PET_PAIR[s]||[],lbl={atk:'ATK',hp:'HP',def:'DEF',acc:'accuracy',eva:'evasion'};
  const gives=st.map(k=>'+'+(Math.round(PET_STAT_S[k]*g*10)/10)+(PET_FLAT[k]?(k==='eva'?'% ':' '):'% ')+lbl[k]).join('\n');
  const F=PET_FIGHT[s],pc=PET_ATK_PCT[s===0?0:c]*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K*petAtkMul(petLvOf(petKey(s,c)))*petGrowMul(petKey(s,c))*petEqMul(petKey(s,c),0);
  const how=F.kind==='spark'?'Weak sparks. Heals you '+F.heal[c]+'% HP every '+F.hiv+' s when hurt':{peck:'Weak pecks',fire:'Fire breath, also scorches 2 nearby enemies',burn:'Hits that also burn',claw:'Fast claw strikes (runs up to the enemy)',bite:'Fast bites (runs up to the enemy)'}[F.kind];
  const spd=Math.round((mountSpdFor(s,c)-1)*100),lv=petLvLine(s,c);
  const out=[lv.lv,'','Gives you:',gives,'','Attack:',(Math.round(pc*10)/10)+'% of your ATK every '+F.iv+' s',how];
  if(lv.sk.length)out.push('','Skills:',...lv.sk);
  if(petMountable(s,c))out.push('','Mount:','+'+spd+'% move speed (no other bonus)');
  else out.push('','Mount:','Rideable from Class '+PET_CLS[MOUNT_MIN_CLS]+' (+'+spd+'% move speed)');
  out.push('','Pet EXP:','Earns '+Math.round(PET_XP_SHARE*100)+'% of your EXP while summoned','Pet Food gives EXP at once','Each level adds stats and damage');
  return out.join('\n');
}

/* ---------- summon: ONE pet follows beside you (any pet, common or special). Summoning another replaces it. Summoning does not use the pet up. ---------- */
/* v5_514 MOUNT: the summoned TIGER or WOLF of Class D or better can be ridden (v5_513 Wolf only, any class). Riding gives ONLY move speed (MOUNT_SPD in 01_core.js), no stat.
   The pet carries you and does not fight while you ride. You get off by yourself when you attack, cast a skill, die, or dismiss / swap the pet. Not saved: you are on foot after a reload. */
/* v5_532 THE HIGHER THE PET CLASS, THE FASTER YOU RIDE: bonus = MOUNT_SPD_BASE + MOUNT_SPD_STEP x class index (F 0 ... S 6): F +30% ... S +90% (the Chicken starts at +10%: F +10% ... S +70%). Used by moveSpd() in 01_core.js (MOUNT_SPD there is no longer used). */
const MOUNT_SPD_BASE=.3,MOUNT_SPD_STEP=.1,MOUNT_SPD_BASE_S={0:.1},mountSpdFor=(sp,c)=>1+(MOUNT_SPD_BASE_S[sp]!==undefined?MOUNT_SPD_BASE_S[sp]:MOUNT_SPD_BASE)+MOUNT_SPD_STEP*(c|0),mountSpd=()=>{if(!P.pet)return 1;const p=petParse(P.pet);return mountSpdFor(p.s,p.c)};   /* v5_533 MOUNT_SPD_BASE_S = own base per species (0 Chicken = +10%); the class step is the same */
const MOUNT_MIN_CLS=0,petMountable=(s,c)=>c>=MOUNT_MIN_CLS; /* v5_521 EVERY pet can be ridden. MOUNT_MIN_CLS = lowest class index (0 F, 1 E, 2 D ...): set 2 for 'Class D or better' like v5_514 */
const petCanMount=()=>{if(!P.pet||P.dead>0)return false;const p=petParse(P.pet);return petMountable(p.s,p.c)};
/* v5_525 DRAGON FLIES OUTSIDE THE HUB: a summoned Dragon (ridden or following you) is in flight mode whenever you are outside the safe hub; inside the hub it lands and walks. Checked every frame. */
const petFliesPhx=()=>!!(P.pet&&P.dead<=0&&petParse(P.pet).s===3&&!inTown());   /* v5_537 the Phoenix also flies outside the hub (its model reads flyT through setFly) */
const petFlies=()=>!!(P.pet&&P.dead<=0&&petParse(P.pet).s===1&&!inTown());
function petUnmount(msg){if(!P.mnt)return;P.mnt=false;if(msg)say(msg,'#8d9aa2',3000);if(P.pf){P.pf.mode='r';P.pf.wx=undefined;P.pf.spd=0}}   /* the pet walks out from under you (no jump) */
/* v5_585 the Mount button (above Auto-hunt): lit while riding, dim while no pet can be ridden; a tap = the same as the Mount button in the pet window */
let mntSt=-1;
function mntBtn(){const b=$('bMnt');if(!b)return;const s=P.mnt?2:petCanMount()?1:0;if(s===mntSt)return;mntSt=s;b.classList.toggle('on',s===2);b.classList.toggle('dim',s===0);b.title=s===2?'Dismount':s===1?'Mount your pet':'Summon a pet first, then you can ride it'}
{const b=$('bMnt');if(b)b.addEventListener('click',()=>{if(started)petMountToggle()})}
function petMountToggle(){
  if(P.mnt){petUnmount('You got off your '+PET_SP[petParse(P.pet).s].n.toLowerCase()+'.');renderBag();return}
  if(!petCanMount()){say(MOUNT_MIN_CLS>0?'Only a summoned pet of Class '+PET_CLS[MOUNT_MIN_CLS]+' or better can be ridden.':'Summon a pet first, then you can ride it.','#8d9aa2',3000);return}
  P.mnt=true;P.mv=null;spark(P.x,P.y,'#aab7c4',12,120,.5,3);say(petParse(P.pet).s===2?'Your fairy lifts you into the air and you fly: +'+Math.round((mountSpd()-1)*100)+'% move speed. Attacking or casting brings you down.':'You are riding your '+PET_SP[petParse(P.pet).s].n+': +'+Math.round((mountSpd()-1)*100)+'% move speed. Attacking or casting makes you get off.'+(petParse(P.pet).s===1?' It flies outside the hub.':''),'#aab7c4',5000);renderBag();
}
function petValidate(){if(P.pet&&!(petsObj()[P.pet]>0)){P.pet=null;P.pf=null}if(P.mnt&&!petCanMount())P.mnt=false}
let mntDust=0;
function petLoad(k){return typeof k==='string'&&petsObj()[k]>0?k:null}
function petSummon(k){
  if(!(petsObj()[k]>0))return;const p=petParse(k),old=P.pet;
  if(petAway(k)&&petsObj()[k]<2){say('That pet is away on an expedition.','#8d9aa2');return} /* v5_617 */
  P.mnt=false;P.pet=k;P.pf=null;P.hp=Math.min(P.hp,maxHp()); /* the pet's HP bonus changes max HP */
  say((old&&old!==k?'You swapped your pet. ':'')+(p.s===0?'Chicken':PET_SP[p.s].n+' (Class '+PET_CLS[p.c]+')')+' is now by your side.',petCol(p.s,p.c),5000);
  bagLog('Summoned '+petName(p.s,p.c).replace(/ \[Class (.)\]/,' (Class $1)'),petCol(p.s,p.c));save();netInfo(true);renderBag();
}
function petDismiss(){if(!P.pet)return;const p=petParse(P.pet);P.mnt=false;P.pet=null;P.pf=null;P.hp=Math.min(P.hp,maxHp());say('Pet dismissed.','#8d9aa2',3000);bagLog('Dismissed pet','#8d9aa2');save();netInfo(true);renderBag()}
/* v5_606 the bag follows the pet: whatever changes the summoned pet, its level, your Pet Food, riding or your pet list (Nest, bag, a hatch, a combine, a level-up), an open bag redraws within 0.4 s */
let petSyncSig='';
setInterval(()=>{
  if(!started)return;
  const sig=(P.pet||'-')+'#'+(P.pet?petLvOf(P.pet):0)+'#'+(P.pots.pf|0)+'#'+(P.mnt?1:0)+'#'+Object.keys(P.petEv||{}).join(',')+JSON.stringify(P.petEq||{})+'#'+(P.pet?petHearts(P.pet):0)+'#'+Object.keys(petsObj()).filter(k=>petsObj()[k]>0).join(',')+'#'+(P.eggs|0);
  if(sig===petSyncSig)return;petSyncSig=sig;
  if(!$('bag').hidden)renderBag();
},400);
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
/* v5_454 THE PET MOVES IN THE GAME STEP, NOT WHILE DRAWING. Before, its walking / following (petStep) ran inside the draw code, so whenever nothing was drawn (screen saver /
   lock, or a hidden tab where only the background worker steps the game) the pet froze where it was, did not follow you, and a Tiger / Wolf could not even reach an enemy to bite it.
   petUpdate(dt) is called from updateMisc right after petFight; petStep (used by the 2D / 3D drawing) now only returns the hop height of that last step. */
let petHop=0;
function petUpdate(dt){
  petValidate();mntBtn();if(!P.pet){petHop=0;P.mk=0;P.mfly=false;return}
  if(P.pf&&petEvolved(P.pet)&&Math.random()<dt*5)spark(P.pf.x,P.pf.y,'#ffd36b',1,45,.6,2.4); /* v5_611 */
  mountEase(P,P.mnt,dt);
  if(P.mnt)P.mfly=petParse(P.pet).s===2;else if((P.mk||0)<.02)P.mfly=false;   /* v5_527 */
  if(P.mnt&&(P.dashT>0||P.dg>0))petUnmount('You slid off your '+PET_SP[petParse(P.pet).s].n.toLowerCase()+'.');
  if(P.mnt&&(P.swing>0||P.cast>0))petUnmount('You got off your '+PET_SP[petParse(P.pet).s].n.toLowerCase()+' to fight.');
  if(P.mnt&&!P.mfly){ /* v5_513 the wolf is under you: same spot, gait follows your own speed */
    if(!P.pf)P.pf={x:P.x,y:P.y,mv:0};
    const f=P.pf,ox=f.x,oy=f.y;f.x=P.x;f.y=P.y;f.tgt=null;f.mode='r';f.wx=undefined;
    f.vx=f.x-ox;f.vy=f.y-oy;f.dt=dt;const sp=Math.hypot(f.vx,f.vy)/Math.max(dt,.001);
    f.mv+=((sp>40&&sp<2000?1:0)-f.mv)*Math.min(1,dt*10);f.ph=(f.ph||0)+dt*(2.5+f.mv*7);f.spd=sp;
    petHop=0;
    mntDust-=dt;if(f.mv>.6&&mntDust<=0&&!P.air&&(P.jz||0)<2&&!petFlies()&&!petFliesPhx()){mntDust=.11;const a=P.face+Math.PI;spark(P.x+Math.cos(a)*16,P.y+Math.sin(a)*16,P.mfly?'#ffd6f5':'#cdbfa0',2,55,.4,2.2)}   /* dust behind a running mount */
    return}
  if(!P.pf||Math.hypot(P.pf.x-P.x,P.pf.y-P.y)>PET_SNAP)P.pf={x:P.x+54,y:P.y,mv:0};
  petHop=(P.pf.tgt&&petTgtOk(P.pf.tgt))?petMeleeStep(P.pf,P.pf.tgt,dt) /* v5_281 Tiger / Wolf: go to the enemy */
    :petRoamStep(P.pf,P.x,P.y,dt,petMvT>0,P.face||0);
}
function petStep(is3){
  petValidate();if(!P.pet)return 0;
  if(!P.pf)petUpdate(.016); /* summoned a moment ago and no game step has run yet */
  return petHop;
}
/* ---- 3D pet models (web/pets3d.js). Each view (world, bag, forge) owns its own rig; the model is rebuilt only when the summoned pet changes. ---- */
const PET_WORLD_K=1.15,MOUNT_LIFT2D=16;
/* v5_516 SEATED ON THE BACK. A ridden pet is drawn at ONE size whatever its class (its back is MOUNT_BACK units high), the rider plays the sitting clip and is lowered
   so the hips (MOUNT_SEAT = hip height of Sitting_Idle_Loop, measured from the clip) rest on the back, a little forward (MOUNT_FWD, the clip moves the hips back) so nobody floats or sinks.
   k = 0..1 eased in / out (P.mk, q.mk) so mounting and dismounting glide. */
const MOUNT_BACK=34,MOUNT_SEAT=17,MOUNT_FWD=8,MOUNT_BACKF=.88;   /* MOUNT_BACKF: default back height = this share of the pet's hh (a species can set bk in pets3d.js) */
const MOUNT_SMIN=.7,MOUNT_SMAX=1.6;   /* v5_521 every species: the pet is scaled so its back is about MOUNT_BACK high, within [MOUNT_SMIN, MOUNT_SMAX] (a chicken cannot grow past x1.6, a huge pet shrinks to x.7 at most) */
const mountFull=rig=>{const v=Math.min(MOUNT_SMAX,Math.max(MOUNT_SMIN,MOUNT_BACK/Math.max(6,rig.back)));return rig.sp===4?Math.max(v,PET_WORLD_K):v};   /* v5_546 the TIGER is never scaled down when ridden: its ridden size is at least its normal size (PET_WORLD_K); small classes still grow to fit the seat. mbk / mountScale both use this, so the rider's seat follows the real size */
const mountScale=(rig,k)=>PET_WORLD_K+(mountFull(rig)-PET_WORLD_K)*k;
/* v5_527 FAIRY = FLIGHT, NOT A SEAT: riding a Fairy (species 2) does not put you on its back. The fairy just follows you like an unmounted pet and you fly FAIRY_LIFT units above the ground in an airborne pose (anim3d.js FLY_IDLE / FLY_MOVE), like Peter Pan with Tinker Bell.
   P.mfly / q.mfly = 'this rider is flying with a fairy' (kept while the lift eases out). fl = that flag; k = 0..1 ease. Tune FAIRY_LIFT (rider height). The fairy itself is not positioned: it follows you like an unmounted pet. */
const FAIRY_LIFT=56;   /* v5_530 was 40 */   /* v5_529 the fairy is NOT placed anywhere special: it follows you like an unmounted pet (petRoamStep); only the rider is lifted */
/* v5_531 FLIGHT POSE: while you fly with a fairy and move, the whole body leans forward (FLY_LEAN radians, pitched around the feet) over the held air pose FLY_MOVE of anim3d.js; eased in / out.
   o = the avatar's Object3D (own / peer), on = flying + moving. Returns the current lean; the caller sets rotation.order 'YXZ' and rotation.x while it is > 0. */
const FLY_LEAN=.5;
const flyLeanStep=(o,on)=>{const t=time,dt=Math.min(.1,Math.max(0,t-(o.lnT===undefined?t:o.lnT)));o.lnT=t;o.lean=(o.lean||0)+((on?FLY_LEAN:0)-(o.lean||0))*Math.min(1,dt*7);if(o.lean<.01&&!on)o.lean=0;return o.lean};
const mountRide=(k,bk,fl)=>fl?{y:(FAIRY_LIFT+Math.sin(time*2.6)*3)*k,f:0}:{y:((bk||MOUNT_BACK)-MOUNT_SEAT+1)*k,f:MOUNT_FWD*k};   /* bk = back height of the ridden pet (P.mbk / q.mbk, set where the pet is drawn) */
/* v5_547 THE RIDER MOVES WITH THE PET: rideRm copies the pet's body rhythm (rig.rm: bounce y, nose down p, roll r, yaw w) into o.rm (o = P or a peer q), scaled by the pet's world size and the mount ease mk; animPlayer / VRM3D.pose (anim3d.js, vrm3d.js) bob and rock the rider's hips with it */
function rideRm(o,rig,mk){const r=rig.rm;if(!r||mk<.01){o.rm=null;return}const k=mountScale(rig,mk)*(rig.rmK||1),x=o.rmo||(o.rmo={y:0,p:0,r:0,w:0});x.y=r.y*k*mk;x.p=r.p*mk;x.r=r.r*mk;x.w=r.w*mk;o.rm=x}
const mountEase=(o,on,dt)=>{o.mk=(o.mk||0)+((on?1:0)-(o.mk||0))*Math.min(1,dt*7);if(!on&&o.mk<.01)o.mk=0;return o.mk};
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
/* v5_770 Fly / Land in the Bag, Pet Gear Bag and Pet Nest (Dragon and Phoenix). V.fly = the button, V.ak eases 0..1 as the pet takes off. The Dragon flies while its anim() gets fight=1, the Phoenix through setFly. */
function pvFlies(k){if(!k)return false;const s=petParse(k).s;return s===1||s===3}
function pvAir(V,rig,t){
  const on=V.fly&&pvFlies(V.pk)?1:0,dt=Math.min(.1,Math.max(0,t-(V.at===undefined?t:V.at)));V.at=t;V.ak=(V.ak||0)+(on-(V.ak||0))*Math.min(1,dt*3);
  if(rig.setFly)rig.setFly(on);rig.anim(t,0,on);return V.ak;
}
function petPreview(V,t){
  petValidate();
  const rig=petRigFor(V,V.g||V.sc,P.pet); /* V.g: a turntable shared with the avatar */
  if(!rig)return false;
  const ak=V.ak||0;rig.root.position.set(26+10*ak,0,12); /* a flying pet moves out and shrinks a little to make room for its wings */rig.root.rotation.y=-.6+(V.g?0:Math.sin(t*.5)*.08);rig.root.scale.setScalar(1.25*Math.min(1,90/rig.h)*(1-.2*ak));   /* v5_223 big classes shrink to fit the preview */
  pvAir(V,rig,t);return true;
}
/* v5_555 SMOOTH TURNING OF EVERY PET (own and other players'): the pet's heading no longer snaps exponentially toward where it wants to face; its turn SPEED is eased in and out (f.yv, rad/s) and capped (MAX), so it starts a turn gently, swings round and settles without a jerk, also when the walking direction flips or its enemy changes. While ridden it follows the rider's own turn (the same rate as smoothYaw in 06_render3d.js) so the pet and the rider stay aligned.
   Tune GAIN (turn speed per radian left), ACC (how fast the turn speed builds up, lower = smoother) and MAX (rad/s) below. */
function petTurn(f,want,fight,ridden){
  const dt=Math.min(.1,Math.max(.001,f.dt||.016));
  if(f.yaw===undefined||!isFinite(f.yaw)){f.yaw=want;f.yv=0;return}
  let d=want-f.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));
  if(ridden){f.yaw+=d*(1-Math.exp(-dt*18));f.yv=0;return}
  const GAIN=fight?7:5,ACC=fight?13:9,MAX=fight?8:4.5,tv=Math.max(-MAX,Math.min(MAX,d*GAIN));
  f.yv=(f.yv||0)+(tv-(f.yv||0))*(1-Math.exp(-dt*ACC));
  const st=f.yv*dt;f.yaw+=Math.abs(st)>Math.abs(d)&&st*d>0?d:st;   /* never past the target in one step */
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
    if(P.mnt&&!P.mfly)want=Math.PI/2-P.face;   /* v5_529 a fairy does not carry you: it follows you like an unmounted pet */
    const mk=P.mk||0; /* v5_513 riding: the wolf faces where you face */
    if(f.yaw===undefined)f.yaw=want;
    petTurn(f,want,fighting,P.mnt&&!P.mfly&&mk>.3);
    rig.root.visible=true;rig.root.scale.setScalar(mountScale(rig,P.mfly?0:mk));if(rig.setRide)rig.setRide(P.mfly?0:mk);if(rig.setFly)rig.setFly(petFliesPhx()?1:0);   /* v5_527 a flying fairy keeps its own size and hovers beside you */
    rig.root.position.set(f.x-C,gh3(f.x,f.y)+(P.mfly?0:(P.jz||0)*mk),f.y-C);rig.root.rotation.y=f.yaw;
    rig.anim(time,f.mv,petFlies()||(mk>.5&&!P.mfly?false:fighting),petFightAt,petAtkN);P.mbk=(rig.back+(rig.lift?rig.lift():0))*mountFull(rig);rideRm(P,rig,P.mfly?0:mk);return;   /* v5_525 a dragon outside the hub always flies; a rider sits on its raised back */   /* v5_221 fighting = in combat or the pet attacked in the last 4 s: the dragon flies, otherwise it lands. v5_222 every pet plays its fight animation */   /* v5_221 fighting = in combat or the pet attacked in the last 4 s: the dragon flies, otherwise it lands */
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
  const f=P.pf,x=f.x-cam.x,y=f.y-cam.y,sz0=petParse(P.pet).s===0?36:46,sz=sz0+(64-sz0)*(P.mfly?0:(P.mk||0));
  ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(x,y+2,sz*.3,sz*.11,0,0,6.2832);ctx.fill();
  ctx.drawImage(e.cv,x-sz/2,y-sz*.9-hop,sz,sz);
}

/* ---------- OTHER PLAYERS' PETS (v5_201): each peer reports its summoned pet key (q.pet, from the server 'pt' field); it is drawn following that player. ---------- */
/* follower position for a peer (same roaming as your own pet, see petRoamStep) */
const peerPetLive=q=>!!(q.pr&&performance.now()-q.pr.t<1500);   /* v5_353 the owner's real pet position arrived in the last 1.5 s */
/* v5_515 OTHER PLAYERS SEE YOU RIDE: the owner's 'pp' message carries m=1 while they ride; only a Tiger / Wolf of Class D or better counts (checked here too) */
const peerMnt=q=>{if(!q.pet||!q.pr||!q.pr.m||performance.now()-q.pr.t>4000)return false;const p=petParse(q.pet);return petMountable(p.s,p.c)};   /* v5_551 a rider stays on for 4 s without news (was 1.5 s): a late / dropped 'pp' message no longer throws them off the pet */
function peerPetStep(q,is3){
  if(!q.pet){q.mk=0;q.rideF=false;q.mfly=false;return 0}
  const now=performance.now(),dt=Math.min(.1,q.pfT?(now-q.pfT)/1000:.016);q.pfT=now;
  q.rideF=peerMnt(q);mountEase(q,q.rideF,dt);
  if(q.rideF)q.mfly=petParse(q.pet).s===2;else if((q.mk||0)<.02)q.mfly=false;   /* v5_527 */
  if(peerMnt(q)&&!q.mfly){ /* the pet is under its rider: same spot, gait follows the rider's speed */
    if(!q.pf)q.pf={x:q.x,y:q.y,mv:0};
    const f=q.pf,ox=f.x,oy=f.y;f.x=q.x;f.y=q.y;f.vx=f.x-ox;f.vy=f.y-oy;f.dt=dt;
    const sp=Math.hypot(f.vx,f.vy)/Math.max(dt,.001);f.mv=f.mv||0;f.mv+=((sp>40&&sp<2000?1:0)-f.mv)*Math.min(1,dt*10);f.ph=(f.ph||0)+dt*(2.5+f.mv*7);
    return 0}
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
    const mk=q.mk||0,rid=mk>.5&&!q.mfly;
    const want=rid?Math.PI/2-q.face:f.mv>.3&&Math.hypot(f.vx||0,f.vy||0)>.05?Math.atan2(f.vx,f.vy):(peerPetLive(q)&&q.pr.w!==undefined?q.pr.w:Math.PI/2-q.face);   /* v5_353 standing: face where the owner's pet faces (its enemy) */
    if(f.yaw===undefined)f.yaw=want;
    petTurn(f,want,false,rid);
    const fly=petParse(q.pet).s===1&&!inHubAt(q.x,q.y);   /* v5_525 another player's dragon (ridden or not) flies outside the hub */
    rig.root.visible=true;rig.root.scale.setScalar(mountScale(rig,q.mfly?0:mk));if(rig.setRide)rig.setRide(q.mfly?0:mk);if(rig.setFly)rig.setFly(petParse(q.pet).s===3&&!inHubAt(q.x,q.y)?1:0);q.mbk=(rig.back+(rig.lift?rig.lift():0))*mountFull(rig);rideRm(q,rig,q.mfly?0:mk);
    rig.root.position.set(f.x-C,gh3(f.x,f.y)+(q.mfly?0:(q.jz||0)*mk),f.y-C);rig.root.rotation.y=f.yaw;
    if(rid)q.fightUntil=0;
    if(!peerPetLive(q)&&(q.swing>0||q.hurt>0))q.fightUntil=time+5;   /* v5_221 a peer is fighting while it swings / gets hurt (+5 s): its dragon flies */
    if(!peerPetLive(q)&&q.swing>.1&&time-(q.petAtkAt||-99)>1.2){q.petAtkAt=time;q.petAtkN=(q.petAtkN|0)+1}   /* v5_222 their pet strikes along with each of their swings (at most every 1.2 s) */
    {const ps=ALOD&&(LOW||T.al)?(PQ.lock?PQ.am:2)+(T.al>1?1:0):1;if(ps<2||(T.fr+pn++)%ps===0||fly||time<(q.fightUntil||0))rig.anim(time,f.mv,fly||time<(q.fightUntil||0),q.petAtkAt,q.petAtkN)}   /* v5_331 a peer's pet moves every 2nd frame on a weak device (its pose is a function of time); never while it fights */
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
  const f=q.pf,x=f.x-cam.x,y=f.y-cam.y,sz0=petParse(q.pet).s===0?36:46,sz=sz0+(64-sz0)*(q.mk||0);
  ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(x,y+2,sz*.3,sz*.11,0,0,6.2832);ctx.fill();
  ctx.drawImage(e.cv,x-sz/2,y-sz*.9-hop,sz,sz);
}
