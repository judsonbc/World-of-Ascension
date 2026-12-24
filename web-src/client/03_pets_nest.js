/* ---------- PET NEST (v5_237, v5_239 multi-combine): one window for hatching eggs and combining pets (10 combines at once). Key U, Menu > Pet Nest, or the Pet Nest button in the bag. ----------
   Same rules as the bag (hatchRoll / EGG_SPECIAL_CHANCE / PET_UP / petAdd / petTake in 03_pets.js); the roll is made at once and saved, the animation only reveals it,
   so closing the window during the animation loses nothing. */
const NEST_ROWS=10;
let nestTab='hatch',nestBusy=false,nestRes=null,nestT=0,nestRows=[],nestOut=[],nestSnap=null,nestGearSel=-1,nestTouch=false;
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
function nestClose(){nestGearSel=-1;clearTimeout(nestT);nestBusy=false;nestRes=null;nestInit();const n=$('nest');if(n)n.hidden=true;if(!$('bag').hidden)renderBag()} /* v5_604 the bag shows what the Nest changed (summoned pet, levels, Pet Food) */
/* v5_616: details open below the icon; above only if there is no room below. Keeps them out from under the tabs. */
function nestTipPlace(g){
  const b=$('nestBody'),t=g.querySelector('.pgt');g.classList.remove('up');
  if(!t.offsetHeight)return;
  const v=b.getBoundingClientRect(),r=g.getBoundingClientRect(),over=t.getBoundingClientRect().bottom-v.bottom;
  if(over<=0)return;
  if(r.top-v.top>=t.offsetHeight+6)g.classList.add('up');else b.scrollTop+=Math.min(over,r.top-v.top);
}
function nestRender(){
  const w=$('nest');if(!w||w.hidden)return;
  if(nestTab==='combine')nestValidate();
  w.classList.toggle('wide',nestTab==='combine');w.classList.toggle('petstab',nestTab==='pets'||nestTab==='adv');$('nTabA').classList.toggle('on',nestTab==='adv');
  w.classList.toggle('hatchtab',nestTab==='hatch');   /* v5_272: hook for the compact landscape-phone hatch layout */
  $('nTabH').classList.toggle('on',nestTab==='hatch');$('nTabC').classList.toggle('on',nestTab==='combine');$('nTabP').classList.toggle('on',nestTab==='pets');
  $('nestCnt').textContent=nestTab==='pets'?'Pet Food: '+(P.pots.pf|0):'Eggs: '+P.eggs;
  const b=$('nestBody');b.textContent='';
  if(nestTab==='hatch')nestHatchUi(b);else if(nestTab==='pets')nestPetsUi(b);else if(nestTab==='adv')nestAdvUi(b);else nestCombUi(b);
  const tip=b.querySelector('.pg.show');if(tip)nestTipPlace(tip);
}
/* ---- v5_603 MY PETS tab: the summoned pet (level, EXP bar, stats, Pet Food), its skills and every pet you own (tap one to summon it) ---- */
const PET_EQ_TXT=['pet attack','pet stats','skill cooldown'];
const PET_EQ_IC=[
 '<svg viewBox="0 0 24 24" fill="none" stroke="#ff8a6a" stroke-width="2.4" stroke-linecap="round"><ellipse cx="12" cy="9" rx="9" ry="5"/><circle cx="12" cy="17.5" r="3" fill="#ffd36b" stroke="none"/></svg>',
 '<svg viewBox="0 0 24 24" fill="#5aa9ff" stroke="#cfe6ff" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.500-2-8-6-8-11V5z"/></svg>',
 '<svg viewBox="0 0 24 24" fill="#c07bff" stroke="#ecd9ff" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2l2.6 6.8L22 12l-7.400 3.200L12 22l-2.600-6.800L2 12l7.400-3.200z"/></svg>'];
let nestPSnap='';
const nestPetSnap=()=>(P.pet||'-')+'#'+(P.pet?petLvOf(P.pet):0)+'#'+(P.pots.pf|0)+'#'+(P.mnt?1:0)+'#'+Object.keys(P.petEv||{}).join(',')+JSON.stringify(P.petEq||{})+'#'+(P.pet?petHearts(P.pet):0)+'#'+Object.keys(petsObj()).length+'#'+(P.pet?PET_EQ.map((e,i)=>petEqLv(P.pet,i)<PET_EQ_MAX&&petEqAfford(P.pet,i)?1:0).join(''):'');
const petEqAfford=(k,i)=>{const q=petEqCost(k,i);return P.ore>=q.ore&&P.coins>=q.coins};
function nestPetsUi(b){
  nestPSnap=nestPetSnap();
  const k=P.pet,own=petsObj(),have=k&&own[k]>0;
  const card=nestEl('div','pwc');b.appendChild(card);
  if(!have){
    card.appendChild(nestEl('div','pwe','No pet is summoned. Tap one of your pets below to summon it. A summoned pet fights beside you, gives you stats and earns EXP.'));
  }else{
    const p=petParse(k),F=PET_FIGHT[p.s],L=petLvOf(k),cap=PET_LV_CAP[p.c],o=P.petLv&&P.petLv[k],col=petCol(p.s,p.c);
    card.style.setProperty('--pc',col);
    const ic=nestEl('div','pwi');ic.innerHTML=petIcon(p.s,p.c);card.appendChild(ic);
    const m=nestEl('div','pwm');card.appendChild(m);
    m.appendChild(nestEl('div','pwn',petName(p.s,p.c)+(petEvolved(k)?' \u2605 Evolved':'')));
    const lr=nestEl('div','pwl'),lv=nestEl('span','','Level '+L+' / '+cap),ex=nestEl('span','');lv.id='pwLv';ex.id='pwEx';lr.append(lv,ex);m.appendChild(lr);
    const bar=nestEl('div','pwx'),fill=nestEl('i');fill.id='pwFill';bar.appendChild(fill);m.appendChild(bar);
    const g=PET_GF[p.c]*(p.s===0?PET_CHICKEN_K:1)*petStatMul(L)*petGrowMul(k)*petEqMul(k,1),lbl={atk:'ATK',hp:'HP',def:'DEF',acc:'accuracy',eva:'evasion'};
    const ch=nestEl('div','pwch');
    ch.appendChild(nestEl('span','','Bond '+'\u2665'.repeat(petHearts(k))+'\u2661'.repeat(PET_BD_MAX/PET_BD_STEP-petHearts(k))));
    for(const st of (PET_PAIR[p.s]||[]))ch.appendChild(nestEl('span','','+'+(Math.round(PET_STAT_S[st]*g*10)/10)+(PET_FLAT[st]&&st==='eva'?'%':PET_FLAT[st]?'':'%')+' '+lbl[st]));
    const pc=PET_ATK_PCT[p.s===0?0:p.c]*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K*petAtkMul(L)*petGrowMul(k)*petEqMul(k,0);
    ch.appendChild(nestEl('span','','Hits '+(Math.round(pc*10)/10)+'% ATK / '+F.iv+' s'));
    if(petMountable(p.s,p.c))ch.appendChild(nestEl('span','','Ride +'+Math.round((mountSpdFor(p.s,p.c)-1)*100)+'% speed'));
    m.appendChild(ch);
    /* v5_615 pet gear: three icons, details on hover (touch: first tap shows them, second tap upgrades) */
    const gr=nestEl('div','pgr');m.appendChild(gr);
    PET_EQ.forEach((e,i)=>{
      const l=petEqLv(k,i),full=l>=PET_EQ_MAX,q=full?null:petEqCost(k,i),sg=i===2?'-':'+';
      const g2=nestEl('button','pg'+(l?' on':'')+(!full&&petEqAfford(k,i)?' can':'')+(nestGearSel===i?' show':''));g2.type='button';
      g2.innerHTML=PET_EQ_IC[i];g2.appendChild(nestEl('b','',l+'/'+PET_EQ_MAX));
      const t=nestEl('span','pgt');
      t.appendChild(nestEl('strong','',e.n+' \u00b7 Lv '+l+'/'+PET_EQ_MAX));
      t.appendChild(nestEl('span','','Now: '+sg+Math.round(l*e.k*100)+'% '+PET_EQ_TXT[i]));
      if(full)t.appendChild(nestEl('span','ok','Max level'));
      else{
        t.appendChild(nestEl('span','','Next: '+sg+Math.round((l+1)*e.k*100)+'%'));
        t.appendChild(nestEl('span',petEqAfford(k,i)?'ok':'no','Cost: '+q.ore+' Ore + '+q.coins.toLocaleString()+' coins'));
        t.appendChild(nestEl('small','',nestTouch?'Tap again to upgrade':'Click to upgrade'));
      }
      g2.setAttribute('aria-label',t.textContent);g2.appendChild(t);
      g2.addEventListener('pointerdown',ev=>{nestTouch=ev.pointerType==='touch'});
      g2.addEventListener('pointerenter',()=>nestTipPlace(g2));g2.addEventListener('focus',()=>nestTipPlace(g2));
      g2.addEventListener('click',ev=>{if(t.contains(ev.target))return; /* v5_616 a tap on the details box itself never spends */if(nestTouch&&nestGearSel!==i){nestGearSel=i;nestRender();return}if(!full)petEqUp(k,i);nestRender()});
      gr.appendChild(g2);
    });
    const bt=nestEl('div','pwb');
    bt.appendChild(nestBtn('Feed 1','pri',()=>{petFeed(1);nestRender()},(P.pots.pf|0)<1||(L>=cap&&petBond(k)>=PET_BD_MAX)));
    bt.appendChild(nestBtn('Feed 10','',()=>{petFeed(10);nestRender()},(P.pots.pf|0)<2||(L>=cap&&petBond(k)>=PET_BD_MAX)));
    bt.appendChild(nestBtn('Feed all','',()=>{petFeed(9999);nestRender()},(P.pots.pf|0)<1||(L>=cap&&petBond(k)>=PET_BD_MAX)));
    if(petMountable(p.s,p.c))bt.appendChild(nestBtn(P.mnt?'Dismount':'Mount','',()=>{petMountToggle();nestRender()}));
    if(!petEvolved(k)){const q=petEvCost(k);bt.appendChild(nestBtn(L<cap?'Evolve at Lv '+cap:'Evolve: '+q.food+' Food + '+q.coins.toLocaleString()+' coins','',()=>{petEvolve(k);nestRender()},L<cap))} /* v5_611 */
    if(petCanCombine(p))bt.appendChild(nestBtn('Combine','',()=>nestOpen('combine',k))); /* v5_605 */
    bt.appendChild(nestBtn('Dismiss','',()=>{petDismiss();nestRender()}));
    const pf=nestEl('small','','Pet Food: '+(P.pots.pf|0));bt.appendChild(pf);
    m.appendChild(bt);
    /* skills */
    const sks=PET_SK[p.s]||[];
    if(sks.length){
      b.appendChild(nestEl('div','pwh','Skills (cast by themselves)'));
      const sl=nestEl('div','pws');b.appendChild(sl);
      sks.forEach((sk,i)=>{
        const got=L>=sk.lv,row=nestEl('div','pwk'+(got?'':' lock')),nm=nestEl('b','',sk.n);nm.style.color=got?sk.col:'#b9c6dc';
        const st=nestEl('em',got?'ok':'',got?'Ready':(sk.lv>cap?'Needs a higher class':'Unlocks at Lv '+sk.lv));if(got)st.id='pwSk'+i;
        row.append(nm,nestEl('small','',petSkDesc(sk,p.c)),st);sl.appendChild(row);
      });
    }
    nestPetsLive();
  }
  /* every pet you own */
  b.appendChild(nestEl('div','pwh','Your pets ('+Object.keys(own).filter(x=>own[x]>0).length+')'));
  const keys=Object.keys(own).filter(x=>own[x]>0).sort((x,y)=>{const a=petParse(x),c=petParse(y);return (c.c-a.c)||(a.s-c.s)});
  if(!keys.length){b.appendChild(nestEl('div','pwe','You have no pets yet. World bosses drop Pet Eggs: hatch them in the Hatch tab.'));return}
  const grid=nestEl('div','pwg');b.appendChild(grid);
  for(const x of keys){
    const p=petParse(x),t=nestEl('button','pwt'+(x===k?' sel':''));t.type='button';t.title=petName(p.s,p.c);
    const sl=nestEl('div','bslot '+PET_CLS_SLOT[p.c]);sl.innerHTML=petIcon(p.s,p.c);t.appendChild(sl);
    const n=nestEl('span','pn',p.s===0?'Chicken':PET_SP[p.s].n+' '+PET_CLS[p.c]);n.style.color=petCol(p.s,p.c);t.appendChild(n);
    t.appendChild(nestEl('span','pl','Lv '+petLvOf(x)+(own[x]>1?' \u00d7'+own[x]:'')));
    t.addEventListener('click',()=>{if(x!==P.pet)petSummon(x);nestRender()});grid.appendChild(t);
  }
}
function nestPetsLive(){ /* refresh the EXP bar and the skill cooldowns without redrawing the tab */
  const k=P.pet;if(!k||!petsObj()[k])return;
  const p=petParse(k),L=petLvOf(k),cap=PET_LV_CAP[p.c],o=P.petLv&&P.petLv[k],f=$('pwFill'),e=$('pwEx');
  if(f&&e){const pc=L>=cap?100:Math.max(0,Math.min(100,(o?o.xp:0)/petLvNeed(L)*100));f.style.width=pc+'%';e.textContent=L>=cap?'MAX for this class':'EXP '+Math.floor(pc)+'%'}
  (PET_SK[p.s]||[]).forEach((sk,i)=>{const el=$('pwSk'+i);if(!el)return;const cd=petSkCd[i]||0;el.textContent=cd>0?Math.ceil(cd)+' s':'Ready';el.className=cd>0?'cd':'ok'});
}
setInterval(()=>{const w=$('nest');if(!w||w.hidden||nestTab!=='pets'||nestBusy)return;if(nestPetSnap()!==nestPSnap)nestRender();else nestPetsLive()},500);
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
    P.eggs--;petAdd(s,0,1);got[k]=(got[k]||0)+1;done++;achCount('eh');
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
      const lose=rnd()<.5?A:B;petTake(lose.s,c,1);bad++;achCombineFail(c);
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
$('nTabP').addEventListener('click',()=>{if(nestBusy)return;nestTab='pets';nestRes=null;nestRender()}); /* v5_603 */
$('nTabC').addEventListener('click',()=>{if(nestBusy)return;nestTab='combine';nestRes=null;nestOut=[];nestRender()});
$('nestClose').addEventListener('click',nestClose);
$('nest').addEventListener('click',e=>{if(e.target===$('nest'))nestClose()});
$('bNest').addEventListener('click',()=>{if(started){$('menu').hidden=true;nestOpen()}});
