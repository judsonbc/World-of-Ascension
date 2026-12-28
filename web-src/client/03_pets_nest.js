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
  clearTimeout(nestT);nestBusy=false;nestRes=null;nestInit();gemReset();
  nestTab=tab||'pets'; /* v5_750 the Pet Nest opens on My Pets unless a button asks for another tab */
  $('nest').hidden=false;
  if(key&&nestTab==='combine'&&petsObj()[key]>0&&petCanCombine(petParse(key)))nestPick(key);
  nestRender();
}
function nestClose(){nestGearSel=-1;clearTimeout(nestT);nestBusy=false;nestRes=null;nestInit();gemReset();const n=$('nest');if(n)n.hidden=true;if(!$('bag').hidden)renderBag();if(!$('pgw').hidden)petBagRender()} /* v5_604 the bag shows what the Nest changed (summoned pet, levels, Pet Food) */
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
  if(nestTab==='gems')gemValidate();
  w.querySelector('h2').textContent=nestTab==='gems'?'Gem Combine':'Pet Nest';w.classList.toggle('gemonly',nestTab==='gems');
  w.classList.toggle('wide',nestTab==='combine'||nestTab==='gems');w.classList.toggle('petstab',nestTab==='pets'||nestTab==='adv');$('nTabA').classList.toggle('on',nestTab==='adv');
  w.classList.toggle('hatchtab',nestTab==='hatch');   /* v5_272: hook for the compact landscape-phone hatch layout */
  $('nTabH').classList.toggle('on',nestTab==='hatch');$('nTabC').classList.toggle('on',nestTab==='combine');$('nTabP').classList.toggle('on',nestTab==='pets');
  $('nestCnt').textContent=nestTab==='gems'?'':nestTab==='pets'?'Pet Food: '+(P.pots.pf|0):'Eggs: '+P.eggs;
  const b=$('nestBody');b.textContent='';
  if(nestTab==='hatch')nestHatchUi(b);else if(nestTab==='pets')nestPetsUi(b);else if(nestTab==='adv')nestAdvUi(b);else if(nestTab==='gems')gemCombUi(b);else nestCombUi(b);
  const tip=b.querySelector('.pg.show');if(tip)nestTipPlace(tip);
}
/* ---- v5_603 MY PETS tab: the summoned pet (level, EXP bar, stats, Pet Food), its skills and every pet you own (tap one to summon it) ---- */
const PET_EQ_TXT=['pet attack','pet stats','skill cooldown'];
const PET_EQ_IC=[
 '<svg viewBox="0 0 24 24" fill="none" stroke="#ff8a6a" stroke-width="2.4" stroke-linecap="round"><ellipse cx="12" cy="9" rx="9" ry="5"/><circle cx="12" cy="17.5" r="3" fill="#ffd36b" stroke="none"/></svg>',
 '<svg viewBox="0 0 24 24" fill="#5aa9ff" stroke="#cfe6ff" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.500-2-8-6-8-11V5z"/></svg>',
 '<svg viewBox="0 0 24 24" fill="#c07bff" stroke="#ecd9ff" stroke-width="1.6" stroke-linejoin="round"><path d="M12 2l2.6 6.8L22 12l-7.400 3.200L12 22l-2.600-6.800L2 12l7.400-3.200z"/></svg>'];
let nestPSnap='';
const nestPetSnap=()=>(P.pet||'-')+'#'+(P.pet?petLvOf(P.pet):0)+'#'+(P.pots.pf|0)+'#'+(P.mnt?1:0)+'#'+Object.keys(P.petEv||{}).join(',')+JSON.stringify(P.petEq||{})+JSON.stringify(P.petGr||{})+(P.petBag||[]).length+'#'+(P.pet?petHearts(P.pet):0)+'#'+Object.keys(petsObj()).length+'#'+(P.pet?PET_EQ.map((e,i)=>petEqLv(P.pet,i)<PET_EQ_MAX&&petEqAfford(P.pet,i)?1:0).join(''):'');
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
    const side=nestEl('div','pwsd');card.appendChild(side); /* v5_690 icon top left, stats below it */
    const ic=nestEl('div','pwi');side.appendChild(ic);pvShow(NPV,ic,k);
    if(ic.querySelector('canvas')){ic.title='Drag to rotate. Scroll or pinch to zoom. Right-drag or two fingers to move.';const rs=nestBtn('Reset view','pwrs',()=>pvReset(NPV));ic.appendChild(rs);if(pvFlies(k))ic.appendChild(pvFlyBtn(NPV))}if(!NPV.raf)NPV.raf=requestAnimationFrame(nestPvFrame); /* v5_763 the live 3D pet, like the Pet Gear Bag */
    const info=nestEl('div','pwinfo');side.appendChild(info);
    const m=nestEl('div','pwm');card.appendChild(m);
    m.appendChild(nestEl('div','pwn',petName(p.s,p.c)+(petEvolved(k)?' \u2605 Evolved':'')));
    const lr=nestEl('div','pwl'),lv=nestEl('span','','Level '+L+' / '+cap),ex=nestEl('span','');lv.id='pwLv';ex.id='pwEx';lr.append(lv,ex);m.appendChild(lr);
    const bar=nestEl('div','pwx'),fill=nestEl('i');fill.id='pwFill';bar.appendChild(fill);m.appendChild(bar);
    const g=PET_GF[p.c]*(p.s===0?PET_CHICKEN_K:1)*petStatMul(L)*petGrowMul(k)*petEqMul(k,1),lbl={atk:'ATK',hp:'HP',def:'DEF',acc:'accuracy',eva:'evasion'};
    const ch=nestEl('div','pwch');
    ch.appendChild(nestEl('span','','Bond '+'\u2665'.repeat(petHearts(k))+'\u2661'.repeat(PET_BD_MAX/PET_BD_STEP-petHearts(k))+(petHearts(k)?' +'+Math.round(petHearts(k)*PET_BD_K*1000)/10+'% stats & ATK':'')));
    for(const st of (PET_PAIR[p.s]||[]))ch.appendChild(nestEl('span','','+'+(Math.round(PET_STAT_S[st]*g*10)/10)+(PET_FLAT[st]&&st==='eva'?'%':PET_FLAT[st]?'':'%')+' '+lbl[st]));
    const pc=PET_ATK_PCT[p.s===0?0:p.c]*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K*petAtkMul(L)*petGrowMul(k)*petEqMul(k,0);
    ch.appendChild(nestEl('span','','Hits '+(Math.round(pc*10)/10)+'% ATK / '+Math.round(F.iv/(1+petGrStat(k,'aspd')/100)*100)/100+' s'));
    if(petMountable(p.s,p.c))ch.appendChild(nestEl('span','','Ride +'+Math.round((mountSpdFor(p.s,p.c)-1)*100)+'% speed'));
    info.appendChild(ch);
    /* v5_691 worn gear, upgrade and overall bonuses in percent. Overall multiplies gear by upgrade, as the game does. */
    const tb=nestEl('div','pwst');info.appendChild(tb);
    const num=(v,sg)=>v?sg+Math.round(v*10)/10+'%':'\u2013',up=i=>petEqOn(k,i)*PET_EQ[i].k*100;
    for(const c of ['','Gear','Upg.','All'])tb.appendChild(nestEl('b','',c));
    for(const [n,gv,uv,all,sg] of [['Attack',petGrStat(k,'atk'),up(0),(petEqMul(k,0)-1)*100,'+'],['Stats',petGrStat(k,'sta'),up(1),(petEqMul(k,1)-1)*100,'+'],
      ['Cooldown',Math.min(PET_GR_CD_CAP,petGrStat(k,'cd')),up(2),(1-petCdMul(k))*100,'-'],['Speed',petGrStat(k,'aspd'),0,petGrStat(k,'aspd'),'+'],['Pet EXP',petGrStat(k,'xp'),0,petGrStat(k,'xp'),'+']]){
      tb.appendChild(nestEl('span','',n));for(const [v,c] of [[gv,''],[uv,''],[all,'all']])tb.appendChild(nestEl('span',c,num(v,sg)))}
    /* v5_679 one tile per slot: the worn gear (or empty) and the upgrade level. A tap opens its details with Upgrade and Gear buttons. */
    const gr=nestEl('div','pgr');m.appendChild(gr);
    PET_EQ.forEach((e,i)=>{
      const l=petEqLv(k,i),full=l>=PET_EQ_MAX,q=full?null:petEqCost(k,i),sg=i===2?'-':'+';
      const it=P.petGr&&P.petGr[k]&&P.petGr[k][i];
      const g2=nestEl('div','pg'+(it?' on worn':' none')+(it&&!full&&petEqAfford(k,i)?' can':'')+(nestGearSel===i?' show':''));g2.tabIndex=0;g2.setAttribute('role','button');
      if(it){g2.innerHTML=petGrIcon(it);g2.style.borderColor=RAR[it.r].c}else g2.appendChild(nestEl('em','','Empty'));
      g2.appendChild(nestEl('b','',(it?l:petEqKept(k,i))+'/'+PET_EQ_MAX));
      const t=nestEl('span','pgt');
      const hd=t.appendChild(nestEl('span','pghd'));hd.appendChild(nestEl('strong','',e.n+' \u00b7 Upgrade '+(it?l:petEqKept(k,i))+'/'+PET_EQ_MAX));
      const have=hd.appendChild(nestEl('span','pghv')); /* v5_686 your coins and ore, top right */
      for(const [ic,v,n] of [[ICONS.coin,P.coins,'Coins'],[ICONS.ore,P.ore,'Darksteel Ore']]){const c=have.appendChild(nestEl('span'));c.title=n;c.innerHTML=ic();c.appendChild(nestEl('i','',v.toLocaleString()))}
      if(it){const n=nestEl('span','',petGrName(it)+': '+petGrTxt(it));n.style.color=RAR[it.r].c;t.appendChild(n)}else t.appendChild(nestEl('span','','No gear equipped'));
      if(!it)t.appendChild(nestEl('span','no',petEqKept(k,i)?'Your saved +'+petEqKept(k,i)+' upgrade goes to the next piece you equip here.':'Equip gear to upgrade it. Levels stay on that piece.'));
      else{
        t.appendChild(nestEl('span','','Upgrade bonus: '+sg+Math.round(l*e.k*100)+'% '+PET_EQ_TXT[i]+(full?' (max)':', next '+sg+Math.round((l+1)*e.k*100)+'%')));
        if(!full){
          t.appendChild(nestEl('span',petEqAfford(k,i)?'ok':'no','Cost: '+q.ore+' Ore + '+q.coins.toLocaleString()+' coins'));
          t.appendChild(nestEl('span','',PET_EQ_CHANCE[l]+'% success. A failed upgrade burns the materials but keeps your level.'));
          t.appendChild(nestBtn('Upgrade','pri',()=>{petEqUp(k,i);nestRender()},!petEqAfford(k,i)));
        }
      }
      t.appendChild(nestBtn(it?'Change gear':'Equip gear','',()=>{nestGearSel=-1;petBagOpen(k);if(it){pgwSel=it;petBagRender()}nestRender()}));
      g2.appendChild(t);
      g2.addEventListener('pointerenter',()=>nestTipPlace(g2));g2.addEventListener('focus',()=>nestTipPlace(g2));
      const tap=()=>{nestGearSel=nestGearSel===i?-1:i;nestRender()};
      g2.addEventListener('click',ev=>{if(!t.contains(ev.target))tap()});
      g2.addEventListener('keydown',ev=>{if(ev.target===g2&&(ev.key==='Enter'||ev.key===' ')){ev.preventDefault();tap()}});
      gr.appendChild(g2);
    });
    gr.appendChild(nestBtn('Pet Gear Bag ('+(P.petBag||[]).length+')','pri',()=>petBagOpen(k)));
    const bt=nestEl('div','pwb');
    bt.appendChild(nestBtn('Feed 1','pri',()=>{petFeed(1);nestRender()},(P.pots.pf|0)<1||(L>=cap&&petBond(k)>=PET_BD_MAX)));
    bt.appendChild(nestBtn('Feed 10','',()=>{petFeed(10);nestRender()},(P.pots.pf|0)<2||(L>=cap&&petBond(k)>=PET_BD_MAX)));
    bt.appendChild(nestBtn('Feed all','',()=>{petFeed(9999);nestRender()},(P.pots.pf|0)<1||(L>=cap&&petBond(k)>=PET_BD_MAX)));
    if(petMountable(p.s,p.c))bt.appendChild(nestBtn(P.mnt?'Dismount':'Mount','',()=>{petMountToggle();nestRender()}));
    if(!petEvolved(k)){const q=petEvCost(k);bt.appendChild(nestBtn(L<cap?'Evolve at Lv '+cap:'Evolve: '+q.food+' Food + '+q.coins.toLocaleString()+' coins','ev',()=>{petEvolve(k);nestRender()},L<cap))} /* v5_611 */
    if(petCanCombine(p))bt.appendChild(nestBtn('Combine','',()=>nestOpen('combine',k))); /* v5_605 */
    bt.appendChild(nestBtn('Dismiss','',()=>{petDismiss();nestRender()}));
    const pf=nestEl('small','','Pet Food: '+(P.pots.pf|0));bt.appendChild(pf);
    m.appendChild(bt);
    /* skills */
    const sks=PET_SK[p.s]||[];
    if(sks.length){
      const host=window.matchMedia('(min-width:600px)').matches?m:b; /* v5_696 beside the stats; below the card on an upright phone */
      host.appendChild(nestEl('div','pwh','Skills (cast by themselves)'));
      const sl=nestEl('div','pws');host.appendChild(sl);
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
/* v5_706 the top buttons showing around the open Pet Nest work: a tap on one closes the Nest and presses it (Nest itself just closes) */
$('nest').addEventListener('click',e=>{
  if(e.target!==$('nest')||e.clientY>100)return;
  const b=document.elementsFromPoint(e.clientX,e.clientY).map(x=>x.closest('button')).find(x=>x&&!$('nest').contains(x));
  if(!b)return;e.stopPropagation();const gems=nestTab==='gems';nestClose();if(gems||b.id!=='bNest')b.click()});

/* v5_671 pet gear icons: one drawing per slot, the metal takes the rarity colour; Epic adds a gem glow, Legendary a star */
function petGrIcon(it){
  const c=RAR[it.r].c,o='stroke="#0b1424" stroke-width="1.5" stroke-linejoin="round"';
  const body=[
    '<path d="M4 11c3 12 21 12 24 0l-3-2c-3 8-15 8-18 0z" fill="'+c+'" '+o+'/><circle cx="16" cy="23" r="5" fill="#ffd36b" '+o+'/><path d="M13 23h6M16 23v4" stroke="#0b1424" stroke-width="1.3"/>',
    '<path d="M7 5l5 3h8l5-3 3 8-3 3v8l-9 5-9-5v-8l-3-3z" fill="'+c+'" '+o+'/><path d="M12 13h8v7l-4 3-4-3z" fill="#26344f" '+o+'/>',
    '<path d="M9 3l7 10 7-10" fill="none" stroke="#c9a45c" stroke-width="2"/><path d="M16 11l8 9-8 10-8-10z" fill="'+c+'" '+o+'/><path d="M16 14l4 6h-8z" fill="#fff" opacity=".55"/>'][it.s];
  return '<svg viewBox="0 0 32 32" aria-hidden="true">'+body+(it.r>=2?'<circle cx="16" cy="'+[13,17,22][it.s]+'" r="2" fill="#fff" opacity=".9"/>':'')+(it.r>=3?'<path d="M27 1l1.3 3.2L31.5 5.5l-3.2 1.3L27 10l-1.3-3.2-3.2-1.3 3.2-1.3z" fill="#fff3b0"/>':'')+'</svg>';
}
/* v5_675 compare a spare piece with the worn one of the same slot, drawn like the Bag's cmpBox */
function petCmpBox(it,o){
  const a=it.st,b=o?o.st:{},box=nestEl('div','cmp');
  let n=0;
  for(const x of new Set([...Object.keys(a),...Object.keys(b)])){
    const d=Math.round(((a[x]||0)-(b[x]||0))*10)/10;if(!d)continue;n++;
    box.appendChild(nestEl('span',d>0?'up':'dn',(d>0?'\u25B2 +':'\u25BC \u2212')+Math.abs(d)+PET_GR_STAT[x][1]));
  }
  if(!n)box.appendChild(nestEl('span','','Same stats'));
  return box;
}
/* v5_671 PET GEAR BAG: same window layout as the Bag (worn slots at the pet, tile grid, details below) */
let pgwPet=null,pgwSel=null,pgwMulti=false,pgwConfirm=null; /* v5_743 pgwConfirm = the piece (or 'multi') waiting for a second tap */const pgwPick=new Set();
/* v5_760 the pet strip sits above the gear tiles, split into tabs: Egg & Chicken, (shown as Common), then one tab per class F to S */
let pgwTab='egg';
const pgwTabOf=k=>{const x=petParse(k);return x.s===0?'egg':PET_CLS[x.c]};
const pgwScore=it=>Object.keys(it.st).reduce((v,x)=>v+it.st[x]/PET_GR_STAT[x][0],(it.up|0)*PET_EQ[it.s].k*100/PET_GR_STAT[PET_GR_MAIN[it.s]][0]); /* v5_741 upgrades count, so Auto-equip keeps an upgraded piece */
function petBagOpen(k){pgwPet=k||P.pet;pgwSel=null;pgwMulti=false;pgwConfirm=null;pgwPick.clear();{const q=petsObj()[pgwPet]>0?pgwPet:P.pet;pgwTab=q?pgwTabOf(q):'egg'}$('pgw').hidden=false;petBagRender();if(!PGV.raf)PGV.raf=requestAnimationFrame(pgwFrame)}
function petBagRender(){
  const own=Object.keys(petsObj()).filter(k=>petsObj()[k]>0);if(!own.includes(pgwPet))pgwPet=own.includes(P.pet)?P.pet:own[0]||null;
  const strip=$('pgwPets'),sx=strip.scrollLeft;strip.innerHTML='';
  /* v5_674 every pet you own: summoned first, then by class; the number is how many gear pieces it wears */
  const tabs=$('pgwTabs');tabs.innerHTML='';
  for(const t of ['egg',...PET_CLS]){
    const has=own.filter(q=>pgwTabOf(q)===t),b=nestEl('button','btn'+(t===pgwTab?' on':'')+(has.length?'':' none'),t==='egg'?'Common':t);b.type='button';
    if(t!=='egg')b.title='Class '+t;
    b.addEventListener('click',()=>{pgwTab=t;pgwSel=null;pgwConfirm=null;if(has.length&&!has.includes(pgwPet))pgwPet=has.includes(P.pet)?P.pet:has[0];strip.scrollLeft=0;petBagRender()});tabs.appendChild(b);
  }
  own.filter(q=>pgwTabOf(q)===pgwTab).sort((a,b)=>(b===P.pet)-(a===P.pet)||petParse(a).s-petParse(b).s).forEach(q=>{
    /* v5_762 the same tile as the Bag's pets: the colour and letter show the class */
    const x=petParse(q),have=petsObj()[q],n=((P.petGr&&P.petGr[q])||[]).filter(Boolean).length,b=nestEl('button','bslot '+(x.s===0?'cm':PET_CLS_SLOT[x.c])+(q===pgwPet?' sel':''));b.type='button';
    b.innerHTML=petIcon(x.s,x.c);b.title=petName(x.s,x.c)+' \u00b7 Lv '+petLvOf(q)+(q===P.pet?' (summoned)':'')+' \u00b7 gear '+n+'/3';b.setAttribute('aria-label',b.title);
    if(q===P.pet){b.appendChild(nestEl('span','pout','OUT'));b.classList.add('pout-on')}
    if(n)b.appendChild(nestEl('i','',n+'/3'));
    b.appendChild(nestEl('span','q',x.s===0?'\u00d7'+have.toLocaleString():PET_CLS[x.c]+(have>1?' \u00d7'+have:'')));
    b.addEventListener('click',()=>{pgwPet=q;pgwSel=null;pgwConfirm=null;petBagRender()});strip.appendChild(b);
  });
  if(!strip.firstChild)strip.appendChild(nestEl('span','',pgwTab==='egg'?'No common pets.':'No Class '+pgwTab+' pets.'));
  strip.scrollLeft=sx;
  const k=pgwPet,p=k&&petParse(k),bag=P.petBag||[],worn=(k&&P.petGr&&P.petGr[k])||[null,null,null];
  if(pgwSel&&!bag.includes(pgwSel)&&!worn.includes(pgwSel))pgwSel=null;
  const done=()=>{petBagRender();if(!$('bag').hidden)renderBag();if(!$('nest').hidden)nestRender()};
  const tile=(it,i)=>{
    const b=nestEl('button','bslot '+(it?RAR[it.r].cls+((pgwMulti?pgwPick.has(it):pgwSel===it)?(pgwMulti?' msel':' sel'):''):'empty'));b.type='button';
    if(!it){if(i===undefined)b.disabled=true;else{b.title=PET_EQ[i].n+' (empty)';b.appendChild(nestEl('span','sl',PET_EQ[i].n[0]))}return b}
    b.innerHTML=petGrIcon(it);b.title=petGrName(it);b.appendChild(nestEl('span','q','G'+it.g+(it.up?' +'+it.up:'')));if(it.lk)lockBadge(b);
    b.addEventListener('click',()=>{pgwConfirm=null;if(pgwMulti){if(bag.includes(it)&&!it.lk&&!it.up)pgwPick.has(it)?pgwPick.delete(it):pgwPick.add(it)}else pgwSel=it;petBagRender()});return b};
  pgwShow(k);pgwHead(k);
  $('pgwCnt').textContent=bag.length+' / '+PET_BAG_CAP;$('pgwOre').textContent=P.ore.toLocaleString();$('pgwCoins').textContent=P.coins.toLocaleString();
  const eq=$('pgwEq');eq.innerHTML='';worn.forEach((it,i)=>eq.appendChild(tile(it,i)));
  const g=$('pgwItems');g.innerHTML='';
  const list=bag.slice().sort((a,b)=>a.s-b.s||b.r-a.r||b.g-a.g);
  for(let i=0;i<Math.max(PET_BAG_CAP,list.length);i++)g.appendChild(tile(list[i]));
  const left=bagWide.matches&&!document.documentElement.classList.contains('phone');
  const info=$('pgwInfo');$('pgw').querySelector(left?'.bwhero':'.bwside').appendChild(info);$('pgw').classList.toggle('dleft',left);info.innerHTML='';
  $('pgwMulti').textContent=pgwMulti?'Done':'Salvage many';
  const text=(title,sm,col)=>{const d=nestEl('div','',''),h=nestEl('b','',title);if(col)h.style.color=col;d.appendChild(h);d.appendChild(nestEl('small','',sm));info.appendChild(d)};
  const acts=nestEl('div','bagact');
  const it=pgwSel;
  if(pgwMulti){
    const sel=[...pgwPick],ore=sel.reduce((v,x)=>v+petGrOre(x),0);
    text(sel.length+' selected','Tap spare pieces to tick them. Locked and upgraded pieces cannot be picked.');
    if(pgwConfirm==='multi'&&sel.length){
      info.lastChild.lastChild.textContent='Salvage '+sel.length+' piece'+(sel.length>1?'s':'')+' for '+ore+' ore? This cannot be undone.';
      acts.appendChild(nestBtn('Confirm salvage','pri',()=>{pgwConfirm=null;P.petBag=bag.filter(x=>!pgwPick.has(x));P.ore+=ore;pgwPick.clear();save();done()}));
      acts.appendChild(nestBtn('Cancel','',()=>{pgwConfirm=null;petBagRender()}));
    }else{const b=nestBtn('Salvage +'+ore,'pri',()=>{pgwConfirm='multi';petBagRender()});b.disabled=!sel.length;acts.appendChild(b)}
  }else if(it){
    const isWorn=worn.includes(it),cur=worn[it.s];
    text(petGrName(it),petGrTxt(it).split(', ').join('\n'),RAR[it.r].c);
    if(!isWorn){ /* v5_746 the piece's stats on the left, the change against the worn piece on the right */
      const d=info.lastChild,row=nestEl('div','pgcmp');row.appendChild(d.children[1]);row.appendChild(petCmpBox(it,cur));d.appendChild(row)}
    if(pgwConfirm===it&&!isWorn&&!it.lk){
      info.lastChild.appendChild(nestEl('small','','Salvage '+petGrName(it)+' for '+petGrOre(it)+' ore? This cannot be undone.'));
      acts.appendChild(nestBtn('Confirm salvage','pri',()=>{pgwConfirm=null;petGrSalvage(bag.indexOf(it));done()}));
      acts.appendChild(nestBtn('Cancel','',()=>{pgwConfirm=null;petBagRender()}));
    }else{
    { /* v5_745 upgrade the selected piece right here */
      const l=it.up|0,e=PET_EQ[it.s],sg=it.s===2?'-':'+',full=l>=PET_EQ_MAX,q=petGrCost(it),can=!full&&P.ore>=q.ore&&P.coins>=q.coins;
      info.lastChild.appendChild(nestEl('small','','Upgrade '+l+'/'+PET_EQ_MAX+': '+sg+Math.round(l*e.k*100)+'% '+PET_EQ_TXT[it.s]+(full?' (max)':', next '+sg+Math.round((l+1)*e.k*100)+'%')+(full?'':'\nCost: '+q.ore.toLocaleString()+' ore + '+q.coins.toLocaleString()+' coins\n'+PET_EQ_CHANCE[l]+'% success. Failure loses the materials.')));
      if(!full){const u=nestBtn('Upgrade','pri',()=>{petGrUpgrade(it);done()});u.disabled=!can;acts.appendChild(u)}
    }
    if(isWorn)acts.appendChild(nestBtn('Unequip','',()=>{petGrOff(k,it.s);done()}));
    else if(k)acts.appendChild(nestBtn('Equip','',()=>{petGrEquip(k,bag.indexOf(it));done()}));
    acts.appendChild(nestBtn(it.lk?'Unlock':'Lock','',()=>{if(it.lk)delete it.lk;else it.lk=1;save();done()}));
    if(!isWorn){const b=nestBtn('Salvage +'+petGrOre(it),'pri',()=>{pgwConfirm=it;petBagRender()});b.disabled=!!it.lk;acts.appendChild(b)}
    }
  }else text('Pet gear','Tap a piece to see its stats. Bosses drop pet gear.');
  info.appendChild(acts);
}
function pgwAutoEquip(){
  const k=pgwPet;if(!k)return;
  for(let i=0;i<3;i++){
    const cur=P.petGr&&P.petGr[k]&&P.petGr[k][i];let best=cur,at=-1;
    (P.petBag||[]).forEach((it,n)=>{if(it.s===i&&(!best||pgwScore(it)>pgwScore(best))){best=it;at=n}});
    if(at>=0)petGrEquip(k,at);
  }
  petBagRender();if(!$('nest').hidden)nestRender();
}
$('bagPetGear').addEventListener('click',()=>petBagOpen());
$('mnPetGear').addEventListener('click',e=>{e.stopPropagation();if(!started)return;$('menu').hidden=true;petBagOpen()});
$('pgwClose').addEventListener('click',()=>{$('pgw').hidden=true});
$('pgwAuto').addEventListener('click',pgwAutoEquip);
$('pgwMulti').addEventListener('click',()=>{pgwMulti=!pgwMulti;pgwConfirm=null;pgwPick.clear();petBagRender()});

/* v5_672 the pet's live 3D model in the Pet Gear Bag; the flat icon is used only when 3D is not available */
/* v5_763 one viewer per window (Pet Gear Bag, Pet Nest): size = how big the pet is, dy = how far below the middle it sits */
const pvNew=(size,dy)=>({raf:0,rd:null,sc:null,cam:null,pk:null,pr:null,fit:null,fail:false,size,dy});
const PGV=pvNew(102,-9),NPV=pvNew(100,0);NPV.ctl=PGV.ctl=true;
/* v5_764 the Pet Nest pet can be turned (drag), moved (right-drag, Shift-drag or two fingers) and zoomed (wheel or pinch) */
const pvClamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pvReset=V=>{const h=V.home||{yaw:-.5,tilt:.2325};V.u={yaw:h.yaw,tilt:h.tilt,zoom:1,x:0,y:0,held:false}}; /* V.home / V.span: the Bag avatar has its own front view and camera */
const pvPan=(V,x,y)=>{V.u.x=pvClamp(x,-150,150);V.u.y=pvClamp(y,-100,100);V.u.held=true};
const pvZoom=(V,c,k,px,py)=>{ /* v5_765 the spot under the pointer (px, py on screen) stays under it */
  const r=c.getBoundingClientRect(),z=V.u.zoom,nz=pvClamp(z*k,.5,3),f=(V.span||123)/Math.max(1,r.height)*(1/nz-1/z);
  V.u.zoom=nz;pvPan(V,V.u.x+(px-r.left-r.width/2)*f,V.u.y+(py-r.top-r.height/2)*f);
};
const pvMove=(V,c,dx,dy)=>{const k=(V.span||123)/(Math.max(1,c.clientHeight)*V.u.zoom);pvPan(V,V.u.x+dx*k,V.u.y+dy*k)};
const pvFlyText=(b,V)=>{const x=V.fly?'Land':'Fly';if(b.textContent!==x)b.textContent=x};
const pvFlyBtn=V=>{const b=nestBtn('Fly','pwfly',()=>{V.fly=!V.fly;pvFlyText(b,V)});pvFlyText(b,V);return b};
function pvControls(V,c,view=c){ /* c takes the pointer, view is the canvas being drawn */
  const pts=new Map();
  c.addEventListener('pointerdown',ev=>{if(!V.u||ev.target.closest('.bslot,button.btn'))return;ev.preventDefault();try{c.setPointerCapture(ev.pointerId)}catch(e){}pts.set(ev.pointerId,{x:ev.clientX,y:ev.clientY,pan:ev.button>0||ev.shiftKey})});
  c.addEventListener('pointermove',ev=>{
    const p=pts.get(ev.pointerId);if(!p)return;
    const dx=ev.clientX-p.x,dy=ev.clientY-p.y,o=[...pts].find(q=>q[0]!==ev.pointerId);
    if(o){ /* two fingers: pinch zooms, moving them together moves the pet */
      const q=o[1],was=Math.hypot(p.x-q.x,p.y-q.y),now=Math.hypot(ev.clientX-q.x,ev.clientY-q.y);
      if(was>0&&now>0)pvZoom(V,view,now/was,(ev.clientX+q.x)/2,(ev.clientY+q.y)/2);pvMove(V,view,dx/2,dy/2);
    }else if(p.pan)pvMove(V,view,dx,dy);
    else{V.u.yaw+=dx*.012;V.u.tilt=pvClamp(V.u.tilt+dy*.006,-.2,1.2);V.u.held=true}
    p.x=ev.clientX;p.y=ev.clientY;
  });
  for(const n of ['pointerup','pointercancel','lostpointercapture'])c.addEventListener(n,ev=>pts.delete(ev.pointerId));
  c.addEventListener('wheel',ev=>{if(!V.u||ev.target.closest('.bslot'))return;ev.preventDefault();ev.stopPropagation();pvZoom(V,view,Math.exp(-pvClamp(ev.deltaY*(ev.deltaMode?32:1),-200,200)*.0015),ev.clientX,ev.clientY)},{passive:false});
  c.addEventListener('contextmenu',ev=>{if(!V.u||ev.target.closest('.bslot'))return;ev.preventDefault();ev.stopPropagation()});
  c.addEventListener('dblclick',ev=>{if(V.u&&!ev.target.closest('.bslot,button.btn'))pvReset(V)});
}
function pvShow(V,el,k){
  const T=window.THREE;
  if(k&&!V.fail&&T&&window.PET3D){try{
    if(!V.rd){
      V.rd=new T.WebGLRenderer({antialias:true,alpha:true});V.rd.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
      V.sc=new T.Scene();V.cam=new T.PerspectiveCamera(35,1,1,2000);V.cam.position.set(0,45,190);V.cam.lookAt(0,0,0);
      if(V.ctl)pvControls(V,V.rd.domElement);
      V.sc.add(new T.AmbientLight(0xffffff,.8*LK));const sun=new T.DirectionalLight(0xfff1d8,.85*LK);sun.position.set(120,220,200);V.sc.add(sun);
    }
    const old=V.pr,pr=petRigFor(V,V.sc,k);
    if(pr){
      if(V.ctl&&(pr!==old||!V.u))pvReset(V); /* another pet starts from the front again */
      if(pr!==old){ /* size and centre every species and class the same way */
        pr.root.scale.setScalar(1);pr.root.position.set(0,0,0);if(pr.nearGround)pr.nearGround();pr.anim(0,0);pr.root.updateMatrixWorld(true);
        const box=new T.Box3().setFromObject(pr.root),size=box.getSize(new T.Vector3()),m=box.getCenter(new T.Vector3()),s=V.size/Math.max(1,size.x,size.y,size.z);
        V.fit={s,y:-m.y*s+V.dy}; /* v5_675 the Pet Gear Bag pet sits a little lower */pr.root.scale.setScalar(s);
      }
      if(el.firstChild!==V.rd.domElement){el.innerHTML='';el.appendChild(V.rd.domElement)}
      return;
    }
  }catch(e){console.error('pet preview',e);V.fail=true}}
  if(k){const p=petParse(k);el.innerHTML=petIcon(p.s,p.c)}else el.innerHTML='';
}
function pvDraw(V,ms){
  const c=V.rd&&V.rd.domElement;if(!c||!c.isConnected||!V.pr)return;
  const w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
  if(V.w!==w||V.h!==h){V.w=w;V.h=h;V.rd.setSize(w,h,false);V.cam.aspect=w/h;V.cam.updateProjectionMatrix()}
  const t=ms/1000,o=V.pr.root;o.rotation.y=-.5+Math.sin(t*.5)*.35;
  const u=V.u;if(u){if(u.held)o.rotation.y=u.yaw;else u.yaw=o.rotation.y; /* the idle sway stops once you take hold */
    V.cam.position.set(0,Math.sin(u.tilt)*195,Math.cos(u.tilt)*195);V.cam.lookAt(0,0,0);V.cam.translateX(-u.x);V.cam.translateY(u.y);
    if(V.cam.zoom!==u.zoom){V.cam.zoom=u.zoom;V.cam.updateProjectionMatrix()}}
  const ak=pvAir(V,V.pr,t),sc=V.fit.s*(1-.25*ak); /* v5_770 flying: smaller for the spread wings, and the lift is taken out so it stays in the middle */
  o.scale.setScalar(sc);o.position.y=V.fit.y*(1-.25*ak)-(V.pr.lift?V.pr.lift():0)*sc;
  V.rd.render(V.sc,V.cam);
}
const pgwRs=nestBtn('Reset view','pwrs',()=>pvReset(PGV));pgwRs.id='pgwRs';$('pgwPet').parentNode.appendChild(pgwRs);
const pgwFly=pvFlyBtn(PGV);pgwFly.id='pgwFly';$('pgwPet').parentNode.appendChild(pgwFly);
const pgwShow=k=>{const el=$('pgwPet');pvShow(PGV,el,k);pgwRs.hidden=!el.querySelector('canvas');pgwFly.hidden=pgwRs.hidden||!pvFlies(k)};
function pgwFrame(ms){
  if($('pgw').hidden){PGV.raf=0;return}
  PGV.raf=requestAnimationFrame(pgwFrame);pvDraw(PGV,ms);
}
function nestPvFrame(ms){
  if($('nest').hidden||nestTab!=='pets'){NPV.raf=0;return}
  NPV.raf=requestAnimationFrame(nestPvFrame);pvDraw(NPV,ms);
}

/* v5_676 title and description above the pet: the same stat lines as the Pet Nest card */
function pgwHead(k){
  const t=$('pgwName'),d=$('pgwDesc');
  if(!k){t.textContent='No pet yet';d.textContent='Hatch an egg in the Pet Nest.';return}
  const p=petParse(k),L=petLvOf(k),F=PET_FIGHT[p.s],lbl={atk:'ATK',hp:'HP',def:'DEF',acc:'accuracy',eva:'evasion'};
  const g=PET_GF[p.c]*(p.s===0?PET_CHICKEN_K:1)*petStatMul(L)*petGrowMul(k)*petEqMul(k,1);
  const gives=(PET_PAIR[p.s]||[]).map(st=>'+'+(Math.round(PET_STAT_S[st]*g*10)/10)+(PET_FLAT[st]&&st!=='eva'?'':'%')+' '+lbl[st]);
  const pc=PET_ATK_PCT[p.s===0?0:p.c]*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K*petAtkMul(L)*petGrowMul(k)*petEqMul(k,0);
  t.textContent=petName(p.s,p.c)+(petEvolved(k)?' \u2605 Evolved':'');
  d.textContent=['Level '+L+' / '+PET_LV_CAP[p.c],...gives,'Hits '+(Math.round(pc*10)/10)+'% ATK every '+F.iv+' s'].join(' \u00b7 ');
}

/* v5_680 close the gear details on a tap / click outside them, or with Escape. Capture phase, so other handlers cannot swallow it; no re-render, so the tapped button still gets its click. */
function nestTipClose(){
  nestGearSel=-1;
  for(const el of document.querySelectorAll('#nest .pgr .pg')){el.classList.remove('show');if(el.contains(document.activeElement))document.activeElement.blur()}
}
document.addEventListener('pointerdown',ev=>{if(!$('nest').hidden&&!(ev.target.closest&&ev.target.closest('#nest .pgr .pg')))nestTipClose()},true);
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!$('nest').hidden)nestTipClose()},true);
