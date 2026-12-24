/* ---------- v5_568 DAILY / WEEKLY QUESTS, LOGIN STREAK AND LOGIN CALENDAR ----------
   Window: Menu > Daily (or chat /daily). Three tabs:
     Daily     5 quests that renew every day at local midnight (same for every player, picked from the date), plus a bonus for 3 and another for all 5 (v5_631).
     Weekly    5 bigger quests that renew every Monday, plus a bonus for 3 and a bonus chest (gear piece, eggs, Home Scrolls) for all 5.
     Calendar  this month with a stamp on every day you claimed the login reward. One claim per day. Claiming the day after the last claim keeps the STREAK going, a missed day starts it again at 1.
   STREAK BONUS: +5% on every quest reward and login reward per streak day after the first, up to +50% (streak 11+). Streak milestones (7 / 14 / 30 / 60 / 100 days) pay extra eggs and Home Scrolls once.
   Login rewards grow with the number of days claimed this month; the 7th, 14th, 21st and 28th claim also hold a gear piece (Rare or better) and Pet Eggs.
   Progress comes from small hooks (dqCount): kills / bosses (achKill), forge successes, hatches, fast travels, mined veins (achCount), potions (usePot), dodges (doDodge), treasure caches (treOpen).
   The saved block is 'dq' (older clients ignore it). The clock is the device clock, but it can never go backwards (DQ.ts keeps the latest time seen), so setting it back gains nothing.
   Tune everything in DQ_DAILY / DQ_WEEKLY (quest pools) and dqQuestReward / dqLoginReward (rewards). */
const DQ={d:'',q:[],w:'',wq:[],ad:0,aw:0,hd:0,hw:0,pt:0,pc:0,lc:0,s:0,b:0,l:'',ts:0,c:{},ms:0}; /* d day key, q daily quests, w week key (Monday), wq weekly quests, ad / aw 'all done' bonus claimed, s streak, b best streak, l last login-claim day, ts latest time seen, c {'YYYY-MM':[days claimed]}, ms last streak milestone paid */
const DQ_DAILY=[ /* k = counter, n = text with {n}, lo..hi goal (multiples of st), w = reward weight */
  {k:'kill',n:'Defeat {n} monsters',lo:40,hi:100,st:10,w:1},
  {k:'boss',n:'Defeat {n} boss(es)',lo:1,hi:2,st:1,w:1.6},
  {k:'mine',n:'Mine {n} ore veins',lo:6,hi:14,st:2,w:1},
  {k:'forge',n:'Succeed at {n} forge strikes',lo:2,hi:5,st:1,w:1.1},
  {k:'pot',n:'Use {n} potions',lo:4,hi:8,st:1,w:.8},
  {k:'dodge',n:'Dodge-roll {n} times',lo:15,hi:40,st:5,w:.8},
  {k:'ft',n:'Fast travel {n} times',lo:2,hi:4,st:1,w:.8}];
const DQ_N=5,DQ_HALF=3; /* quests per day / week, and how many claimed quests open the first bonus */
const DQ_WEEKLY=[
  {k:'kill',n:'Defeat {n} monsters',lo:500,hi:900,st:50,w:1},
  {k:'boss',n:'Defeat {n} bosses',lo:4,hi:8,st:1,w:1.2},
  {k:'mine',n:'Mine {n} ore veins',lo:50,hi:90,st:5,w:1},
  {k:'forge',n:'Succeed at {n} forge strikes',lo:15,hi:30,st:5,w:1},
  {k:'pot',n:'Use {n} potions',lo:25,hi:50,st:5,w:.9},
  {k:'chest',n:'Open {n} treasure cache(s) on the rooftops',lo:1,hi:3,st:1,w:1.6},
  {k:'hatch',n:'Hatch {n} Pet Eggs',lo:3,hi:6,st:1,w:1.1},
  {k:'ft',n:'Fast travel {n} times',lo:5,hi:10,st:1,w:.8},
  {k:'dodge',n:'Dodge-roll {n} times',lo:150,hi:300,st:25,w:.8}];
const DQ_MS=[7,14,30,60,100]; /* streak milestones */
const DQ_CAL_MS=[7,14,21,28]; /* login claims in a month that hold a gear piece */
function dqNow(){const n=Date.now();if(n>DQ.ts)DQ.ts=n;return DQ.ts} /* never goes back */
const dqPad=n=>(n<10?'0':'')+n;
function dqDayKey(ms){const d=new Date(ms);return d.getFullYear()+'-'+dqPad(d.getMonth()+1)+'-'+dqPad(d.getDate())}
function dqWeekKey(ms){const d=new Date(ms);d.setHours(12,0,0,0);d.setDate(d.getDate()-((d.getDay()+6)%7));return dqDayKey(d.getTime())} /* the Monday of that week */
const dqMonthKey=k=>k.slice(0,7);
function dqDayNum(k){const p=k.split('-');return Math.round(Date.UTC(+p[0],+p[1]-1,+p[2])/864e5)} /* days since 1970, from a key */
function dqHash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
function dqRoll(pool,seed,n){
  const R=rngSeed(dqHash(seed)),P2=pool.slice(),out=[];R();R();
  while(out.length<n&&P2.length){
    const d=P2.splice(Math.floor(R()*P2.length),1)[0],steps=Math.floor((d.hi-d.lo)/d.st),g=d.lo+Math.floor(R()*(steps+1))*d.st;
    out.push({k:d.k,g:g,p:0,c:0,w:d.w,t:d.n.replace('{n}',g.toLocaleString()).replace('(es)',g===1?'':'es').replace('(s)',g===1?'':'s')});
  }
  return out;
}
const dqStreakBonus=()=>Math.min(.5,.05*Math.max(0,DQ.s-1)); /* +5% per streak day after the first, up to +50% */
/* ---- rollover (called every second and at load) ---- */
/* v5_631 fill a list up to DQ_N without touching the quests already in it (a save from the 3-quest days keeps its progress and claims) */
function dqFill(list,pool,seed){
  for(const q of dqRoll(pool,seed,pool.length)){if(list.length>=DQ_N)break;if(!list.some(x=>x.k===q.k))list.push(q)}
  return list;
}
function dqRefresh(){
  const now=dqNow(),dk=dqDayKey(now),wk=dqWeekKey(now);let ch=false;
  if(DQ.d!==dk){DQ.d=dk;DQ.q=dqRoll(DQ_DAILY,'daily'+dk,DQ_N);DQ.ad=0;DQ.hd=0;DQ.pt=0;DQ.pc=0;ch=true}
  if(DQ.w!==wk){DQ.w=wk;DQ.wq=dqRoll(DQ_WEEKLY,'weekly'+wk,DQ_N);DQ.aw=0;DQ.hw=0;DQ.lc=0;ch=true}
  if(DQ.q.length<DQ_N){dqFill(DQ.q,DQ_DAILY,'daily'+dk);ch=true}
  if(DQ.wq.length<DQ_N){dqFill(DQ.wq,DQ_WEEKLY,'weekly'+wk);ch=true}
  /* the streak lapses when yesterday was not claimed (checked live so the window shows the truth) */
  if(DQ.s>0&&DQ.l&&dqDayNum(dk)-dqDayNum(DQ.l)>1){DQ.s=0;DQ.ms=0;ch=true}
  if(ch&&started)dqBadge();
  return ch;
}
/* ---- progress ---- */
function dqCount(k,n){
  if(!started||!DQ.q.length)return;
  n=n===undefined?1:n;let any=false;
  for(const L of [DQ.q,DQ.wq])for(const q of L)if(q.k===k&&q.p<q.g){q.p=Math.min(q.g,q.p+n);any=true;if(q.p>=q.g)say('Quest complete: '+q.t+'. Menu > Daily to claim it.','#8ff0c4',6000)}
  if(any)dqBadge();
}
/* ---- rewards ---- */
function dqGear(floor){
  const g=Math.max(1,curWorld===ARENA?1:curWorld),q=GEAR[Math.floor(rnd()*GEAR.length)];
  let r=rollRarity();if(r<floor)r=floor;
  const it=rollGear(q,g,.3+rnd()*.5,r,0);takeGear(it);return gearName(q,it);
}
function dqPay(r){ /* r = {c coins, o ore, p potions each, tp scrolls, e eggs, g gear floor or -1}; returns the text */
  const o=[];
  if(r.c){P.coins=Math.min(2e9,P.coins+r.c);o.push(r.c.toLocaleString()+' coins');lootIcon('c','&#9679;',r.c,'#ffc43d')}
  if(r.o){P.ore=Math.min(2e9,P.ore+r.o);o.push(r.o.toLocaleString()+' ore');lootIcon('o','&#9670;',r.o,'#7fe0ee')}
  if(r.p){addPot('hp',r.p);addPot('qi',r.p);o.push(r.p+' Health + '+r.p+' Mana Potions')}
  if(r.tp){addPot('tp',r.tp);o.push(r.tp+' Home Scroll'+(r.tp>1?'s':''))}
  if(r.e){P.eggs=(P.eggs|0)+r.e;o.push(r.e+' Pet Egg'+(r.e>1?'s':''))}
  if(r.g>=0)o.push(dqGear(r.g));
  return o.join(', ');
}
function dqMul(){return 1+dqStreakBonus()}
function dqQuestReward(q,weekly){
  const m=dqMul()*(weekly?6:1)*q.w,L=Math.max(1,P.lvl);
  const x=weekly&&RAID_TIX['wq:'+q.k]||[0,0]; /* v5_589 a weekly boss / treasure quest also pays a Rift Ticket */
  return {c:Math.round((300+L*60)*m),o:Math.round((8+L/8)*m),p:Math.max(1,Math.round((weekly?10:2)*dqMul())),tp:weekly?1:0,e:0,g:-1,rt:x[0],dt:x[1]};
}
function dqAllReward(weekly){
  const m=dqMul(),L=Math.max(1,P.lvl),x=RAID_TIX[weekly?'wq:all':'dq:all'];
  return Object.assign({rt:x[0],dt:x[1]},weekly?{c:Math.round((300+L*60)*14*m),o:Math.round((8+L/8)*14*m),p:Math.round(15*m),tp:3,e:3*EGG_MULT,g:1}:{c:Math.round((300+L*60)*3*m),o:Math.round((8+L/8)*3*m),p:Math.round(4*m),tp:1,e:1*EGG_MULT,g:-1});
}
function dqClaimQuest(weekly,i){
  dqRefresh();const q=(weekly?DQ.wq:DQ.q)[i];if(!q||q.c||q.p<q.g)return false;
  q.c=1;const t=dqPay(dqQuestReward(q,weekly));if(weekly)tixGrant('wq:'+q.k); /* v5_589 */
  say((weekly?'Weekly':'Daily')+' quest claimed: '+q.t+' \u2014 '+t+(dqStreakBonus()>0?' (streak bonus +'+Math.round(dqStreakBonus()*100)+'%)':'')+'.','#8ff0c4',7000);
  bagLog((weekly?'Weekly':'Daily')+' quest: '+q.t,'#8ff0c4');save();dqBadge();if(typeof renderBag==='function')renderBag();return true;
}
function dqClaimAll(weekly){
  dqRefresh();const L=weekly?DQ.wq:DQ.q;if(!L.length||!L.every(q=>q.c)||(weekly?DQ.aw:DQ.ad))return false;
  if(weekly)DQ.aw=1;else DQ.ad=1;
  const t=dqPay(dqAllReward(weekly));tixGrant(weekly?'wq:all':'dq:all'); /* v5_589 */
  say((weekly?'Weekly bonus chest: ':'All daily quests done! Bonus: ')+t+'.','#ffd24a',9000);
  bagLog((weekly?'Weekly':'Daily')+' bonus: '+t,'#ffd24a');
  pop(P.x,P.y-60,weekly?'Weekly bonus!':'Daily bonus!','#ffd24a',16);ring(P.x,P.y,90,'#ffd24a');spark(P.x,P.y,'#ffd24a',26,220,1,3.2,120);SFX('levelup');
  save();dqBadge();if(typeof renderBag==='function')renderBag();return true;
}
/* v5_631 the first bonus: DQ_HALF claimed quests */
const dqHalfOk=weekly=>(weekly?DQ.wq:DQ.q).filter(q=>q.c).length>=DQ_HALF&&!(weekly?DQ.hw:DQ.hd);
function dqHalfReward(weekly){
  const m=dqMul(),L=Math.max(1,P.lvl),k=weekly?7:1.5;
  return {c:Math.round((300+L*60)*k*m),o:Math.round((8+L/8)*k*m),p:Math.round((weekly?8:2)*m),tp:weekly?2:0,e:weekly?EGG_MULT:0,g:-1};
}
function dqClaimHalf(weekly){
  dqRefresh();if(!dqHalfOk(weekly))return false;
  if(weekly)DQ.hw=1;else DQ.hd=1;
  const t=dqPay(dqHalfReward(weekly)),n=(weekly?'Weekly':'Daily')+' '+DQ_HALF+'-quest bonus';
  say(n+': '+t+'.','#ffd24a',8000);bagLog(n+': '+t,'#ffd24a');SFX('levelup');
  save();dqBadge();if(typeof renderBag==='function')renderBag();return true;
}
/* v5_632 PLAY TIME bonuses (daily) and DAYS LOGGED IN bonuses (weekly). pc / lc = bit mask of the claimed steps. A day counts when its login reward was claimed. */
const DQ_PLAY=[15,30,60],DQ_DAYS=[3,5,7]; /* minutes today / days this week */
function dqWeekDays(){
  if(!DQ.w)return 0;const p=DQ.w.split('-');let n=0;
  for(let i=0;i<7;i++){const k=dqDayKey(new Date(+p[0],+p[1]-1,+p[2]+i,12).getTime());if((DQ.c[dqMonthKey(k)]||[]).includes(+k.slice(8)))n++}
  return n;
}
const dqStepHave=weekly=>weekly?dqWeekDays():Math.floor(DQ.pt/60);
const dqStepOk=(weekly,i)=>dqStepHave(weekly)>=(weekly?DQ_DAYS:DQ_PLAY)[i]&&!((weekly?DQ.lc:DQ.pc)>>i&1);
const dqSteps=weekly=>[0,1,2].filter(i=>dqStepOk(weekly,i)).length;
function dqStepReward(weekly,i){
  const m=dqMul(),L=Math.max(1,P.lvl),k=(weekly?[3,5,8]:[.5,1,2])[i];
  return {c:Math.round((300+L*60)*k*m),o:Math.round((8+L/8)*k*m),p:Math.round((weekly?5:2)*(i+1)*m),tp:i===2?1:0,e:weekly&&i>0?i*EGG_MULT:0,g:-1};
}
const dqStepName=(weekly,i)=>weekly?'Log in '+DQ_DAYS[i]+' days this week':'Play '+DQ_PLAY[i]+' minutes today';
function dqClaimStep(weekly,i){
  dqRefresh();if(!dqStepOk(weekly,i))return false;
  if(weekly)DQ.lc|=1<<i;else DQ.pc|=1<<i;
  const t=dqPay(dqStepReward(weekly,i)),n=dqStepName(weekly,i);
  say(n+': '+t+'.','#ffd24a',8000);bagLog(n+': '+t,'#ffd24a');SFX('levelup');
  save();dqBadge();if(typeof renderBag==='function')renderBag();return true;
}
/* ---- login calendar ---- */
const dqClaimed=()=>(DQ.c[dqMonthKey(DQ.d)]||[]);
const dqCanLogin=()=>DQ.d&&DQ.l!==DQ.d;
function dqLoginReward(n){ /* n = which claim of this month (1-31) */
  const m=dqMul(),L=Math.max(1,P.lvl),ms=DQ_CAL_MS.indexOf(n);
  return {c:Math.round((200+L*40)*(1+n*.03)*m),o:Math.round((6+L/10)*(1+n*.03)*m),p:Math.round((3+Math.floor(n/7))*m),tp:ms>=0?2:0,e:ms>=0?(ms+1)*EGG_MULT:0,g:ms>=0?(ms>=2?2:1):-1,rt:(RAID_TIX['lg:'+n]||[0,0])[0],dt:(RAID_TIX['lg:'+n]||[0,0])[1]};
}
function dqClaimLogin(){
  dqRefresh();if(!dqCanLogin())return false;
  const yk=DQ.l,gap=yk?dqDayNum(DQ.d)-dqDayNum(yk):99;
  if(gap===1)DQ.s++;else{DQ.s=1;DQ.ms=0}if(DQ.s>DQ.b)DQ.b=DQ.s;DQ.l=DQ.d;
  const mk=dqMonthKey(DQ.d),L=DQ.c[mk]=DQ.c[mk]||[];L.push(+DQ.d.slice(8));
  const n=L.length,r=dqLoginReward(n);let t=dqPay(r);tixGrant('lg:'+n); /* v5_589 */
  say('Login reward (day '+n+' this month, streak '+DQ.s+(dqStreakBonus()>0?', +'+Math.round(dqStreakBonus()*100)+'%':'')+'): '+t+'.','#8ff0c4',9000);
  bagLog('Login reward #'+n+': '+t,'#8ff0c4');
  for(const m of DQ_MS)if(DQ.s>=m&&DQ.ms<m){ /* each streak milestone is paid once per run of that length (the marker resets when the streak does) */
    DQ.ms=m;tixGrant('st:'+m);const k=Math.round(dqMul()*(1+DQ_MS.indexOf(m)));const t2=dqPay({c:Math.round((500+P.lvl*100)*k*m/7),o:Math.round((10+P.lvl/5)*k),p:5*k,tp:k,e:(1+DQ_MS.indexOf(m))*EGG_MULT,g:m>=30?2:m>=14?1:-1});
    say('Streak milestone: '+m+' days in a row! '+t2+'.','#ffd24a',10000);bagLog('Streak '+m+': '+t2,'#ffd24a');
  }
  pop(P.x,P.y-60,'Day '+n+' \u00b7 streak '+DQ.s,'#8ff0c4',16);ring(P.x,P.y,80,'#8ff0c4');spark(P.x,P.y,'#8ff0c4',20,200,1,3,110);
  save();dqBadge();if(typeof renderBag==='function')renderBag();return true;
}
/* ---- save / load ---- */
function dqSave(){
  const sq=L=>L.map(q=>[q.k,q.g,Math.round(q.p),q.c,q.w,q.t]);
  const c={};for(const m of Object.keys(DQ.c).slice(-14))c[m]=DQ.c[m].slice(0,31);
  return {d:DQ.d,q:sq(DQ.q),w:DQ.w,wq:sq(DQ.wq),ad:DQ.ad,aw:DQ.aw,hd:DQ.hd,hw:DQ.hw,pt:Math.round(DQ.pt),pc:DQ.pc,lc:DQ.lc,s:DQ.s,b:DQ.b,l:DQ.l,ts:DQ.ts,c:c,ms:DQ.ms};
}
function dqLoad(o){
  DQ.d='';DQ.q=[];DQ.w='';DQ.wq=[];DQ.ad=0;DQ.aw=0;DQ.hd=0;DQ.hw=0;DQ.pt=0;DQ.pc=0;DQ.lc=0;DQ.s=0;DQ.b=0;DQ.l='';DQ.ts=0;DQ.c={};DQ.ms=0;
  if(o&&typeof o==='object'){
    const key=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:'',n=v=>{v=+v;return isFinite(v)&&v>0?Math.floor(v):0};
    const lq=a=>Array.isArray(a)?a.slice(0,DQ_N).filter(r=>Array.isArray(r)&&typeof r[0]==='string'&&n(r[1])>0).map(r=>({k:r[0].slice(0,8),g:n(r[1]),p:Math.min(n(r[1]),n(r[2])),c:r[3]?1:0,w:Math.min(3,Math.max(.1,+r[4]||1)),t:String(r[5]||'').slice(0,90)})):[];
    DQ.d=key(o.d);DQ.q=lq(o.q);DQ.w=key(o.w);DQ.wq=lq(o.wq);DQ.ad=o.ad?1:0;DQ.aw=o.aw?1:0;DQ.hd=o.hd?1:0;DQ.hw=o.hw?1:0;DQ.pt=n(o.pt);DQ.pc=n(o.pc)&7;DQ.lc=n(o.lc)&7;DQ.s=n(o.s);DQ.b=n(o.b);DQ.l=key(o.l);DQ.ts=n(o.ts);DQ.ms=n(o.ms);
    if(o.c&&typeof o.c==='object')for(const m of Object.keys(o.c).slice(-14))if(/^\d{4}-\d{2}$/.test(m)&&Array.isArray(o.c[m]))DQ.c[m]=o.c[m].slice(0,31).map(n).filter(x=>x>=1&&x<=31);
  }
  if(DQ.d&&DQ.q.length<3)DQ.d=''; /* a damaged block is simply re-rolled */
  if(DQ.w&&DQ.wq.length<3)DQ.w='';
  dqRefresh();
}
/* ---- badge: number of things to claim ---- */
function dqReady(){
  let n=dqCanLogin()?1:0;
  for(const q of DQ.q)if(q.p>=q.g&&!q.c)n++;
  for(const q of DQ.wq)if(q.p>=q.g&&!q.c)n++;
  if(dqHalfOk(false))n++;
  if(dqHalfOk(true))n++;
  n+=dqSteps(false)+dqSteps(true);
  if(DQ.q.length&&DQ.q.every(q=>q.c)&&!DQ.ad)n++;
  if(DQ.wq.length&&DQ.wq.every(q=>q.c)&&!DQ.aw)n++;
  return n;
}
function dqBadge(){
  const n=dqReady(),t=n>99?'99+':String(n),d=n?'':'none',b=$('dqN');
  if(b){if(b.textContent!==t)b.textContent=t;if(b.style.display!==d)b.style.display=d;b.title=n?n+' daily reward'+(n>1?'s':'')+' ready':''}
  if(typeof achBadge==='function')achBadge();
  if(DQ_UI&&!DQ_UI.hidden)dqRender();
}
/* ---- window ---- */
let DQ_UI=null,dqTab=0,dqSeen='';
const DQ_MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
function dqUi(){
  if(DQ_UI)return DQ_UI;
  const st=document.createElement('style');
  st.textContent='#dq .dqcard{width:min(560px,96vw);max-height:92vh;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:hidden}'
   +'#dqTabs{display:flex;gap:6px}#dqTabs button{flex:1;font:600 12px var(--body);min-height:0;padding:5px 8px;border-radius:6px;position:relative}#dqTabs button.on{outline:2px solid #8ff0c4}'
   +'#dqTabs em{position:absolute;top:-5px;right:-3px;background:#ff8a3d;color:#fff;border-radius:8px;font:700 10px var(--body);padding:1px 5px;font-style:normal}'
   +'#dqHead{font:500 12px var(--body);color:var(--paper);display:flex;flex-wrap:wrap;gap:4px 12px;align-items:center}#dqHead b{color:#8ff0c4}'
   +'#dqBody{overflow:auto;display:flex;flex-direction:column;gap:6px;min-height:0;-webkit-overflow-scrolling:touch}'
   +'.dqr{display:grid;grid-template-columns:1fr auto;gap:2px 8px;align-items:center;padding:7px 9px;border-radius:8px;border:1px solid rgba(232,224,202,.18);background:rgba(16,22,28,.7)}'
   +'.dqr.rdy{border-color:#8ff0c4;box-shadow:0 0 8px rgba(143,240,196,.35)}.dqr.dn{opacity:.6}'
   +'.dqr .an{font:700 13px var(--body);color:var(--paper)}.dqr .ar{grid-column:1/3;font:500 11px var(--body);color:#ffc43d}'
   +'.dqr .ab{grid-column:1/3;height:6px;border-radius:3px;background:rgba(255,255,255,.1);overflow:hidden}.dqr .ab i{display:block;height:100%;background:linear-gradient(90deg,#8ff0c4,#5aa9ff)}'
   +'.dqr button{grid-row:1/2;grid-column:2;font:600 12px var(--body);min-height:0;padding:3px 10px;border-radius:6px;white-space:nowrap}'
   +'#dqCal{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}.dqc{aspect-ratio:1/.85;border-radius:6px;border:1px solid rgba(232,224,202,.16);background:rgba(16,22,28,.7);font:600 11px var(--body);color:var(--paper);display:flex;flex-direction:column;align-items:center;justify-content:center;position:relative}'
   +'.dqc.h{aspect-ratio:auto;border:0;background:none;color:#9aa7ae;font-size:10px}.dqc.e{border:0;background:none}.dqc.ok{border-color:#8ff0c4;background:rgba(60,140,110,.35)}.dqc.td{outline:2px solid #ffd24a}.dqc.ms{color:#ffd24a}.dqc.fu{opacity:.45}.dqc.mi{opacity:.5}.dqc i{font-style:normal;color:#8ff0c4;font-size:13px;line-height:1}'
   /* v5_582 PHONE FIT: html.phone gives every modal card zoom 1.3, which with max-height 92vh pushed the window (and its Close button) off the screen. Here: no zoom, the card fills the screen (6px margin), the body scrolls, the Close row always stays visible. */
   +'html.phone #dq.modal{padding:6px}'
   +'html.phone #dq .dqcard{zoom:1;width:min(560px,100%);max-height:100%;padding:8px 10px;gap:6px;box-sizing:border-box}'
   +'html.phone #dq .bagtop{display:flex;flex-wrap:wrap;align-items:baseline;gap:0 8px}html.phone #dq .bagtop h2{font-size:17px;margin:0}'
   +'html.phone #dqTabs button{min-height:34px}html.phone #dqHead{font-size:11px;line-height:1.35}'
   +'html.phone #dq .dqr{padding:6px 8px}html.phone #dq .dqr .an{font-size:12.5px}html.phone #dq .dqr button{min-height:30px;padding:3px 12px}'
   +'html.phone #dq .bagbtns{flex:0 0 auto}html.phone #dqX{min-height:34px;padding:3px 18px}'
   +'@media (max-width:420px){html.phone .dqc{font-size:10px}html.phone #dqCal{gap:3px}}'
   +'@media (orientation:landscape) and (max-height:520px){html.phone #dq.modal{padding:3px}html.phone #dq .dqcard{width:min(780px,100%);height:100%;padding:5px 8px;gap:4px}'
   +'html.phone #dq .bagtop h2{font-size:15px}html.phone #dqTabs button{min-height:28px}html.phone #dqHead{font-size:10.5px}html.phone #dqX{min-height:28px}'
   +'html.phone #dqBody.cal{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:4px 8px;align-content:start}html.phone #dqBody.cal #dqCal{grid-column:2;grid-row:1/4;gap:2px}'
   +'html.phone .dqc{aspect-ratio:auto;height:21px;font-size:10px}html.phone .dqc.h{height:14px}html.phone .dqc i{font-size:10px}}';
  document.head.appendChild(st);
  const el=document.createElement('div');el.className='modal';el.id='dq';el.hidden=true;
  el.innerHTML='<div class="card panel dqcard"><div class="bagtop"><h2>Daily &amp; Weekly</h2><span id="dqSum" style="font:500 11px var(--body);color:var(--mist,#9aa7ae)"></span></div><div id="dqTabs"><button class="btn" type="button" data-t="0">Daily<em id="dqT0"></em></button><button class="btn" type="button" data-t="1">Weekly<em id="dqT1"></em></button><button class="btn" type="button" data-t="2">Calendar<em id="dqT2"></em></button></div><div id="dqHead"></div><div id="dqBody"></div><div class="bagbtns" style="display:flex;justify-content:flex-end"><button class="btn" id="dqX" type="button" style="min-height:0;padding:3px 12px;font-size:12px">Close</button></div></div>';
  ($('wmap')?$('wmap').parentNode:document.body).appendChild(el);
  el.addEventListener('pointerdown',e=>{if(e.target===el)dqClose()});
  $('dqX').addEventListener('click',dqClose);
  el.querySelectorAll('#dqTabs button').forEach(b=>b.addEventListener('click',()=>{dqTab=+b.dataset.t;dqRender()}));
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.hidden)dqClose()});
  DQ_UI=el;return el;
}
function dqOpen(tab){if(!started)return;const el=dqUi();dqRefresh();if(tab!==undefined)dqTab=tab;else if(dqCanLogin())dqTab=2;$('menu').hidden=true;el.hidden=false;dqRender()}
function dqClose(){if(DQ_UI)DQ_UI.hidden=true}
function dqRewText(r){const o=[];if(r.c)o.push(r.c.toLocaleString()+' coins');if(r.o)o.push(r.o.toLocaleString()+' ore');if(r.p)o.push(r.p+'+'+r.p+' potions');if(r.tp)o.push(r.tp+' Home Scroll'+(r.tp>1?'s':''));if(r.e)o.push(r.e+' Pet Egg'+(r.e>1?'s':''));if(r.g>=0)o.push('a '+RAR[Math.max(r.g,0)].n+'+ gear piece');if(r.rt||r.dt)o.push(tixTxt([r.rt|0,r.dt|0]));return o.join(', ')}
function dqRow(title,sub,prog,goal,btn,cls,rew){
  const r=document.createElement('div');r.className='dqr'+cls;
  const a=document.createElement('div');a.className='an';a.textContent=title;r.appendChild(a);
  if(btn)r.appendChild(btn);
  if(goal){const b=document.createElement('div');b.className='ab';const i=document.createElement('i');i.style.width=Math.min(100,prog/goal*100)+'%';b.appendChild(i);r.appendChild(b)}
  if(sub){const s=document.createElement('div');s.className='ar';s.style.color='#9aa7ae';s.textContent=sub;r.appendChild(s)}
  if(rew){const s=document.createElement('div');s.className='ar';s.textContent='Reward: '+rew;r.appendChild(s)}
  return r;
}
function dqBtn(txt,fn,pri,dis){const b=document.createElement('button');b.type='button';b.className='btn'+(pri?' pri':'');b.textContent=txt;b.disabled=!!dis;if(fn)b.addEventListener('click',()=>{fn();dqRender()});return b}
function dqRender(){
  if(!DQ_UI||DQ_UI.hidden)return;
  dqRefresh();
  const body=$('dqBody'),head=$('dqHead'),bonus=Math.round(dqStreakBonus()*100),
    rd=L=>L.filter(q=>q.p>=q.g&&!q.c).length+((L.length&&L.every(q=>q.c)&&!(L===DQ.q?DQ.ad:DQ.aw))?1:0),n0=rd(DQ.q)+(dqHalfOk(false)?1:0)+dqSteps(false),n1=rd(DQ.wq)+(dqHalfOk(true)?1:0)+dqSteps(true),n2=dqCanLogin()?1:0;
  DQ_UI.querySelectorAll('#dqTabs button').forEach(b=>b.classList.toggle('on',+b.dataset.t===dqTab));
  [n0,n1,n2].forEach((n,i)=>{const e=$('dqT'+i);e.textContent=n||'';e.style.display=n?'':'none'});
  $('dqSum').textContent='Streak '+DQ.s+' day'+(DQ.s===1?'':'s')+(bonus?' \u00b7 +'+bonus+'% rewards':'')+' \u00b7 best '+DQ.b;
  body.innerHTML='';head.innerHTML='';body.className=dqTab===2?'cal':''; /* v5_582 the class lets a landscape phone put the calendar next to the login reward */
  if(dqTab<2){
    const wk=dqTab===1,L=wk?DQ.wq:DQ.q,now=new Date(dqNow());
    let reset;if(wk){const nx=new Date(now);nx.setHours(0,0,0,0);nx.setDate(nx.getDate()+(8-((nx.getDay()+6)%7+1)));reset=nx.getTime()-now.getTime()}else{const nx=new Date(now);nx.setHours(24,0,0,0);reset=nx.getTime()-now.getTime()}
    const h=Math.floor(reset/36e5),m=Math.floor(reset%36e5/6e4),dd=Math.floor(h/24);
    head.innerHTML=(wk?'New weekly quests on Monday':'New daily quests at midnight')+' in <b>'+(dd?dd+'d '+(h%24)+'h':h+'h '+m+'m')+'</b>. '+(bonus?'Streak bonus <b>+'+bonus+'%</b> is included in the rewards below.':'Claim the login reward on the Calendar tab every day to build a streak bonus (+5% per day, up to +50%).');
    L.forEach((q,i)=>{
      const rdy=q.p>=q.g&&!q.c,btn=q.c?dqBtn('Claimed \u2713',null,0,1):rdy?dqBtn('Claim',()=>dqClaimQuest(wk,i),1):dqBtn(Math.floor(q.p/q.g*100)+'%',null,0,1);
      body.appendChild(dqRow(q.t+'  ('+Math.floor(q.p).toLocaleString()+' / '+q.g.toLocaleString()+')',null,q.p,q.g,btn,(rdy?' rdy':'')+(q.c?' dn':''),dqRewText(dqQuestReward(q,wk))));
    });
    const all=L.length&&L.every(q=>q.c),got=wk?DQ.aw:DQ.ad,ar=dqAllReward(wk),done=L.filter(q=>q.c).length;
    const half=wk?DQ.hw:DQ.hd,ok=dqHalfOk(wk),hn=Math.min(done,DQ_HALF);
    body.appendChild(dqRow((wk?'Weekly ':'Daily ')+DQ_HALF+'-quest bonus',hn+' of '+DQ_HALF+' quests claimed',hn,DQ_HALF,half?dqBtn('Claimed \u2713',null,0,1):ok?dqBtn('Claim',()=>dqClaimHalf(wk),1):dqBtn(hn+'/'+DQ_HALF,null,0,1),(ok?' rdy':'')+(half?' dn':''),dqRewText(dqHalfReward(wk))));
    body.appendChild(dqRow(wk?'Weekly bonus chest':'Daily bonus',done+' of '+L.length+' quests claimed',done,L.length||1,got?dqBtn('Claimed \u2713',null,0,1):all?dqBtn('Claim',()=>dqClaimAll(wk),1):dqBtn(done+'/'+L.length,null,0,1),(all&&!got?' rdy':'')+(got?' dn':''),dqRewText(ar)));
    (wk?DQ_DAYS:DQ_PLAY).forEach((goal,i)=>{
      const have=Math.min(goal,dqStepHave(wk)),got=(wk?DQ.lc:DQ.pc)>>i&1,ok=dqStepOk(wk,i);
      body.appendChild(dqRow(dqStepName(wk,i)+'  ('+have+' / '+goal+')',null,have,goal,got?dqBtn('Claimed \u2713',null,0,1):ok?dqBtn('Claim',()=>dqClaimStep(wk,i),1):dqBtn(have+'/'+goal,null,0,1),(ok?' rdy':'')+(got?' dn':''),dqRewText(dqStepReward(wk,i))));
    });
  }else{
    const now=dqNow(),d=new Date(now),y=d.getFullYear(),mo=d.getMonth(),dim=new Date(y,mo+1,0).getDate(),first=(new Date(y,mo,1).getDay()+6)%7,cl=dqClaimed(),today=d.getDate(),n=cl.length;
    head.innerHTML='<span><b>'+DQ_MON[mo]+' '+y+'</b> \u00b7 '+n+' day'+(n===1?'':'s')+' claimed</span>'+(dqCanLogin()?'':'<span>Today\u2019s reward is claimed. Come back tomorrow!</span>');
    const nxt=dqLoginReward(n+1);
    const top=dqRow((dqCanLogin()?'Today\u2019s':'Next')+' login reward (claim #'+(n+1)+' this month)',DQ.s>0&&dqCanLogin()?'Claim today to keep your '+DQ.s+'-day streak going.':'',0,0,dqCanLogin()?dqBtn('Claim',()=>dqClaimLogin(),1):dqBtn('Claimed \u2713',null,0,1),dqCanLogin()?' rdy':' dn',dqRewText(nxt));
    body.appendChild(top);
    const g=document.createElement('div');g.id='dqCal';
    for(const w of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']){const c=document.createElement('div');c.className='dqc h';c.textContent=w;g.appendChild(c)}
    for(let i=0;i<first;i++){const c=document.createElement('div');c.className='dqc e';g.appendChild(c)}
    for(let day=1;day<=dim;day++){
      const c=document.createElement('div'),ok=cl.indexOf(day)>=0;
      c.className='dqc'+(ok?' ok':'')+(day===today?' td':'')+(day>today?' fu':'')+(day<today&&!ok?' mi':'')+(DQ_CAL_MS.indexOf(day)>=0?' ms':'');
      c.textContent=day;if(ok){const i=document.createElement('i');i.textContent='\u2713';c.appendChild(i)}
      g.appendChild(c);
    }
    body.appendChild(g);
    const ms=document.createElement('div');ms.className='dqr';ms.style.display='block';
    const sm=DQ_MS.find(m=>m>DQ.s);
    ms.innerHTML='<div class="an">Milestones</div><div class="ar" style="color:#9aa7ae">Gear piece (Rare or better) + Pet Eggs on your '+DQ_CAL_MS.join(', ')+'th login claim of a month ('+DQ_CAL_MS.filter(m=>n>=m).length+'/'+DQ_CAL_MS.length+' this month). Streak bonuses at '+DQ_MS.join(' / ')+' days'+(sm?' \u2014 next at '+sm+' ('+DQ.s+' now)':'')+'.</div>';
    body.appendChild(ms);
  }
}
/* once a second: roll the day over, announce, keep the window fresh */
let dqT=0;
function dqTick(dt){
  dqT+=dt;if(dqT<1)return;const sec=Math.min(5,dqT);dqT=0;
  if(!started)return;
  const ch=dqRefresh();
  {const b=dqSteps(false);DQ.pt+=sec;if(dqSteps(false)>b){say('Play time bonus ready. Menu > Daily to claim it.','#8ff0c4',6000);dqBadge()}}
  if(ch||dqSeen!==DQ.d){
    if(dqSeen!==DQ.d){dqSeen=DQ.d;if(dqCanLogin())say('Your daily login reward is ready! Menu > Daily (or type /daily).','#8ff0c4',9000)}
    dqBadge();
  }
  if(DQ_UI&&!DQ_UI.hidden)dqRender();
}
/* chat: /daily [weekly|calendar|claim]  -  claim = take the login reward and every finished quest */
function dqCmd(a){
  if(!started)return;dqRefresh();
  const s=String(a||'').toLowerCase().trim();
  if(s==='claim'){
    let n=0;if(dqClaimLogin())n++;
    for(let i=0;i<DQ.q.length;i++)if(dqClaimQuest(false,i))n++;
    for(let i=0;i<DQ.wq.length;i++)if(dqClaimQuest(true,i))n++;
    if(dqClaimHalf(false))n++;if(dqClaimHalf(true))n++;
    for(let i=0;i<3;i++){if(dqClaimStep(false,i))n++;if(dqClaimStep(true,i))n++}
    if(dqClaimAll(false))n++;if(dqClaimAll(true))n++;
    if(!n)say('Nothing to claim right now.','#8d9aa2');return;
  }
  dqOpen(/^w/.test(s)?1:/^c/.test(s)?2:/^d/.test(s)?0:undefined);
}
/* ---- admin: /dq status | done | reset | streak N | day +N (pretend N days passed) | login (allow another claim) ---- */
function dqAdmin(a){
  if(!started)return;dqRefresh();
  const s=String(a[0]||'status').toLowerCase();
  if(s==='done'){for(const q of DQ.q.concat(DQ.wq))q.p=q.g;DQ.pt=Math.max(DQ.pt,DQ_PLAY[2]*60);say('All daily and weekly quests are complete.','#8ff0c4')}
  else if(s==='reset'){DQ.d='';DQ.w='';DQ.q=[];DQ.wq=[];DQ.l='';DQ.s=0;DQ.b=0;DQ.ms=0;DQ.c={};dqRefresh();say('Daily / weekly state reset.','#8ff0c4')}
  else if(s==='streak'){DQ.s=Math.max(0,Math.min(999,(+a[1]||0)|0));if(DQ.s>DQ.b)DQ.b=DQ.s;DQ.ms=0;if(DQ.s>0&&!DQ.l)DQ.l=dqDayKey(dqNow()-864e5);say('Streak set to '+DQ.s+'.','#8ff0c4')}
  else if(s==='day'){const n=Math.max(1,Math.min(400,(+a[1]||1)|0));DQ.ts=dqNow()+n*864e5;dqRefresh();dqSeen='';say('The game clock moved forward '+n+' day(s): it is now '+DQ.d+' (the clock never goes back).','#8ff0c4')}
  else if(s==='login'){DQ.l='';say('You can claim the login reward again.','#8ff0c4')}
  else say('Day '+DQ.d+', week of '+DQ.w+', streak '+DQ.s+' (best '+DQ.b+'). Admin: /dq done | reset | streak N | day N | login','#8d9aa2',9000);
  dqBadge();save();
}
