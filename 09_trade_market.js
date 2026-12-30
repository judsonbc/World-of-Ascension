/* v5_364 TRADING (server: trade.go).
   Tradable: spare gear in the bag, bag gems, coins, ore, pet eggs, pets, EXP Potions (v5_782). Not tradable: equipped gear, other potions, the warehouse, premium gold, anything flagged bound (it.bd).
   The server never opens the character save, so the things that are "in flight" sit in the server's escrow and arrive through the DELIVERY BOX:
   boxApply() adds what the box holds to the character, saves, and only then tells the server what it took ("ack"), so nothing is lost if the page closes in between. */
const TRS={tk:[0,0],tl:[0,0],peer:'',a:null,b:null,ra:false,rb:false,ph:0,stage:0,pick:false,inv:'',invTimer:0};
const TRR={x0:0,y0:0,sk0:0,abort:false}; /* v5_368 where you stood when the trade opened */
const trOpen=()=>!!TRS.a;
const trNew=()=>({u:[],c:0,o:0,e:0,pt:{},gm:{},xp:{},rt:0,dt:0}); /* v5_594 rt / dt = Rift / Dungeon Tickets (held by the server, not in the bag) */
const MK={lastAck:null,ackN:0,ackWait:false,ackT:0,seen:new Set(),tab:'b',list:[],t0:0,q:'',rar:'',sort:'new',pend:null,sellU:null,price:'',hrs:24,box:null,claiming:false,warned:0};
const trFmt=n=>(+n||0).toLocaleString();
/* v5_701 PET GEAR IN TRADE AND MARKET: spare, unlocked Pet Gear Bag pieces are offered like gear. They travel as {pg:1,s,g,r,st}. The upgrade level (up) travels with the piece. */
const petTr=()=>(P.petBag||[]).map(it=>{if(!it.u)it.u=bagUid++;it.pg=1;it.slot='pg'+it.s;it.col=RAR[it.r].c;return it});
const trAll=()=>bagArr().concat(petTr());
/* v5_731 GEMS IN TRADE AND MARKET: a bag gem (never a socketed one) travels as {gem:code,v:roll}, one gem per piece. Identical gems (same code and roll) show as one stack, key "code:roll". */
function gemTr(c,v){const t=c.slice(0,-1),r=+c.slice(-1);return{gem:c,v:v,r:r,g:0,slot:'gem_'+t,col:RAR[r].c,st:{},u:'m:'+c+':'+v}}
const trGemN=k=>{const p=k.split(':');return gemList(p[0]).filter(x=>x===+p[1]).length};
function trGems(){const out=[];for(const c in P.gems||{})for(const v of new Set(P.gems[c]))out.push(gemTr(c,v));return out.sort((a,b)=>b.r-a.r||a.gem.localeCompare(b.gem)||b.v-a.v)}
/* v5_782 EXP POTIONS IN TRADE AND MARKET: a stack travels as one piece {xpp:multiplier,n:count}, key "x:multiplier" */
const xpTr=(m,n)=>({xpp:+m,n:n,r:3,g:0,slot:'xpp'+m,col:XPB[m].c,st:{},u:'x:'+m});
const trXps=()=>Object.keys(XPB).filter(m=>P.xpp[m]>0).map(m=>xpTr(m,P.xpp[m]));
const trIsXp=id=>id.slice(0,2)==='x:';
const trGr=it=>it.gem||it.xpp?'':' (G'+it.g+')';
const trPieces=m=>m.u.length+Object.values(m.gm).reduce((a,b)=>a+b,0)+Object.values(m.xp).filter(n=>n>0).length;
function trDrop(it){if(it.xpp){P.xpp[it.xpp]=Math.max(0,(P.xpp[it.xpp]|0)-it.n);return}if(it.gem){const a=P.gems&&P.gems[it.gem],i=a?a.indexOf(it.v):-1;if(i>=0){a.splice(i,1);if(!a.length)delete P.gems[it.gem]}return}const A=it.pg?P.petBag:bagArr(),i=A.indexOf(it);if(i>=0)A.splice(i,1)}
const trStat=it=>it.xpp?'Monster EXP x'+it.xpp+' for 1 hour (each)':it.gem?GEMS[it.gem.slice(0,-1)]+' +'+it.v+'%':it.pg?petGrTxt(it):statTxt(it.st,0,null,it.g);
const trQ=(u)=>trAll().concat(trGems(),trXps()).find(x=>x.u===u);
const trOut=it=>{if(it.xpp)return{xpp:it.xpp,n:it.n};if(it.gem)return{gem:it.gem,v:it.v};if(it.pg)return{pg:1,slot:it.slot,s:it.s,g:it.g,r:it.r,st:it.st,up:it.up|0};const o={slot:it.slot,g:it.g,r:it.r,st:it.st};if(it.set>0)o.set=it.set;return o}; /* v5_487 the set tag travels with the piece */
function trSan(o){ /* an item that came from another player / the server: rebuilt field by field, exactly like a save is loaded */
  if(!o||typeof o!=='object')return null;
  if(o.xpp){const n=o.n|0;const m=xpbTier(o.xpp);return XPB[m]&&n>0?xpTr(m,Math.min(n,XPB_MAX)):null}
  if(o.gem){const c=String(o.gem);return gemOk(c)?gemTr(c,gemFix(+c.slice(-1),o.v,false)):null}
  if(o.pg){const p=parsePetGrItem(o);if(!p)return null;delete p.lk;p.pg=1;p.slot='pg'+p.s;p.col=RAR[p.r].c;return p}
  const q=GEAR.find(z=>z.k===o.slot);if(!q)return null;
  const it={slot:q.k,g:clamp(o.g|0,1,NW),r:clamp(o.r|0,0,RAR.length-1),st:{}};
  if(o.st&&typeof o.st==='object')for(const k in o.st)if(k in STATBASE||k in SPECIAL){const v=+o.st[k];if(v>=0&&v<1e6)it.st[k]=r2(v)}
  if(setOk(o.set|0)&&it.r>=2)it.set=o.set|0;
  addQrg(it,q);it.col=RAR[it.r].c;return it}
const trName=it=>{if(it.xpp)return 'EXP Potion x'+it.xpp+(it.n>1?' (\u00d7'+it.n+')':'');if(it.gem)return gemName(it.gem)+' +'+it.v+'%';if(it.pg)return RAR[it.r].n+' Pet '+PET_EQ[it.s].n+(it.up?' +'+it.up:'');const q=GEAR.find(z=>z.k===it.slot);return gearName(q,it)};
function trItemRow(it,right){
  const d=document.createElement('div');d.className='trit';
  const a=document.createElement('div');a.className='trin';const b=document.createElement('b');b.textContent=trName(it)+trGr(it);b.style.color=it.set>0&&setOk(it.set)?SETS[it.set-1].c:it.col;
  const s=document.createElement('small');s.textContent=trStat(it);a.appendChild(b);a.appendChild(s);const lf=document.createElement('div');lf.className='trlf';lf.appendChild(mkIcon(it));lf.appendChild(a);d.appendChild(lf);if(right)d.appendChild(right);return d} /* v5_565 every item row shows the item's real icon (same SVG as the bag) */
function trBtn(txt,fn,cls){const b=document.createElement('button');b.type='button';b.className='btn'+(cls?' '+cls:'');b.textContent=txt;b.addEventListener('click',e=>{e.stopPropagation();fn()});return b}
const trOnline=()=>NET.on&&NET.joined;
/* ---------------- the offer of this player ---------------- */
function trMine(){ /* the offer as it would be sent now; null when the character no longer owns something in it */
  const m=TRS.a,out={it:[],c:m.c|0,o:m.o|0,e:m.e|0,pt:{},rt:m.rt|0,dt:m.dt|0};
  for(const u of m.u){const it=trQ(u);if(!it||it.bd||it.lk)return null;out.it.push(trOut(it))}
  for(const k in m.gm){const n=m.gm[k]|0;if(n<=0)continue;if(n>trGemN(k))return null;const q=k.split(':');for(let i=0;i<n;i++)out.it.push({gem:q[0],v:+q[1]})}
  for(const k in m.xp){const n=m.xp[k]|0;if(n<=0)continue;if(n>(P.xpp[k]|0))return null;out.it.push({xpp:+k,n:n})}
  if(out.c>P.coins||out.o>P.ore||out.e>(P.eggs|0)||out.c<0||out.o<0||out.e<0)return null;
  if(out.rt<0||out.dt<0||out.rt>TRS.tk[0]||out.dt>TRS.tk[1])return null; /* v5_594 */
  for(const k in m.pt){const n=m.pt[k]|0;if(n<=0)continue;if(n>(petsObj()[k]||0))return null;out.pt[k]=n}
  return out}
function trSend(m,tr){netSend(tr===undefined?{t:'trade',m:m}:{t:'trade',m:m,tr:tr})}
function trSendOffer(){const o=trMine();if(!o){say('Something in your offer is no longer yours. Offer cleared.','#ff4b38');TRS.a=trNew();TRS.ra=false;trSend('off',{o:{}});return}trSend('off',{o:o})}
function trTakeOut(o){ /* the offer leaves the character (it is now held by the server) */
  for(const u of TRS.a.u){const it=trQ(u);if(it)trDrop(it)}
  for(const k in TRS.a.gm){const q=k.split(':');for(let i=0;i<TRS.a.gm[k];i++)trDrop(gemTr(q[0],+q[1]))}
  for(const k in TRS.a.xp)if(TRS.a.xp[k]>0)trDrop(xpTr(k,TRS.a.xp[k]));
  P.coins-=o.c;P.ore-=o.o;P.eggs=(P.eggs|0)-o.e;
  for(const k in o.pt){const p=petParse(k);petTake(p.s,p.c,o.pt[k])}
  if(typeof nestRender==='function')try{nestRender()}catch(e){}
  if(!$('bag').hidden)try{renderBag()}catch(e){}}
function trOpenUi(){const m=$('trade');if(m)m.hidden=false;trRender();trChatDraw()}
function trCloseUi(){const m=$('trade');if(m)m.hidden=true}
function tradeRequest(name){
  if(!trOnline()){say('Trading needs the multiplayer server.','#8d9aa2');return}
  name=String(name||'').trim();if(!name){say('Usage: /trade playername  (or tap a player and choose Trade)','#8d9aa2');return}
  netSend({t:'trade',m:'req',name:name})}
/* ---------------- stand still while trading (v5_368) ---------------- */
function trLockStart(){TRR.x0=P.x;TRR.y0=P.y;TRR.sk0=P.skTi|0;TRR.abort=false;P.mv=null;P.task=null;P.target=null} /* you stop; no auto attack or auto skill while the window is open */
function trAbort(why){if(!TRS.a||TRR.abort)return;TRR.abort=true;say('Trade cancelled: '+why+'.','#ffc43d',5000);trSend('can')}
function trWatch(){ /* every frame: moving, casting a skill or dying ends the trade */
  if(!TRS.a)return;
  if(P.dead>0){trAbort('you were defeated');return}
  if((P.skTi|0)!==TRR.sk0){trAbort('you used a skill');return}
  if(P.mv||Math.hypot(P.x-TRR.x0,P.y-TRR.y0)>12)trAbort('you moved')}
function trHit(){if(TRS.a)trAbort('you were attacked')}
/* ---------------- messages from the server ---------------- */
function tradeNet(m){
  switch(m.m){
    case 'sent':say('Trade request sent to '+m.n+'.','#ffc43d');break;
    case 'declined':say(m.n+' declined the trade.','#8d9aa2');break;
    case 'err':say(String(m.x||'Trade error'),'#ff4b38',6000);break;
    case 'inv':trInvShow(String(m.n));break;
    case 'st':{
      TRS.peer=String(m.n);TRS.ra=!!m.ra;TRS.rb=!!m.rb;TRS.ph=m.ph|0;
      /* my side keeps its own uid list; only the amounts echoed by the server are used to check it is in sync */
      if(!TRS.a){TRS.a=trNew();trLockStart();TRS.chat=[];trChatDraw()}
      const b=m.b||{};TRS.b={it:(b.it||[]).map(trSan).filter(Boolean),c:+b.c||0,o:+b.o||0,e:+b.e||0,pt:b.pt&&typeof b.pt==='object'?b.pt:{},rt:Math.max(0,b.rt|0),dt:Math.max(0,b.dt|0)};
      TRS.tk=Array.isArray(m.tk)?[Math.max(0,m.tk[0]|0),Math.max(0,m.tk[1]|0)]:[0,0];TRS.tl=Array.isArray(m.tl)?[Math.max(0,m.tl[0]|0),Math.max(0,m.tl[1]|0)]:[0,0]; /* v5_594 tickets I hold / can still receive this week */
      trInvHide();if($('trade').hidden){TRS.stage=0;TRS.pick=false}trOpenUi();break}
    case 'go':{
      const o=trMine();
      if(!o){say('Your offer changed, so the trade was cancelled.','#ff4b38');trSend('can');return}
      trTakeOut(o);TRS.stage=1;save();trSend('put',{o:o});trRender();break}
    case 'chat':{ /* v5_597 a line of trade chat (relayed by the server to both players) */
      if(!TRS.a)break;TRS.chat=(TRS.chat||[]).concat([{n:String(m.n||'?').slice(0,24),x:String(m.x||'').slice(0,120)}]).slice(-40);trChatDraw();break}
    case 'done':say('Trade complete. Collecting your items...','#8ff0b0',6000);trFinish();break;
    case 'end':say('Trade ended: '+String(m.x||''),'#ffc43d',6000);trFinish();break;
  }}
function trFinish(){TRS.chat=[];trChatDraw();TRR.abort=false;TRS.a=null;TRS.b=null;TRS.stage=0;TRS.ph=0;TRS.ra=TRS.rb=false;trCloseUi();setTimeout(mktBoxPoll,250);setTimeout(mktBoxPoll,2500)}
function trInvShow(n){
  trInvHide();TRS.inv=n;const t=$('trInvT');t.innerHTML='<b></b> wants to trade with you.';t.firstChild.textContent=n;
  $('trInv').hidden=false;TRS.invTimer=setTimeout(trInvHide,30000);say(n+' wants to trade. Accept or decline at the top of the screen.','#ffc43d',8000)}
function trInvHide(){clearTimeout(TRS.invTimer);TRS.inv='';const e=$('trInv');if(e)e.hidden=true}
/* ---------------- the trade window ---------------- */
/* v5_596 LAYOUT: "Your bag" on the LEFT (everything the bag window shows that can be traded: spare gear, coins, ore, pet eggs, pets, plus your Rift / Dungeon Tickets),
   "You offer" and "<name> offers" on the RIGHT. Everything is an ICON tile (no text rows). Tap a tile (yours or theirs) to select it: its name, stats and, for your own stacks,
   an amount editor show in the details strip under the grids. DRAG a tile from the bag onto "You offer" (or tap it and press "Add to offer"); drag an offered tile back onto the bag
   (or press "Remove"). Pointer events, so it works with a mouse and with a finger (touch: press and hold ~0.25 s, then drag; a quick swipe still scrolls the list).
   Tile ids: 'g:<uid>' gear, 'c' coins, 'o' ore, 'e' pet eggs, 'p:<s:c>' a pet stack, 'rt' / 'dt' tickets. Potions and equipped gear are not tradable (as before). */
const TRD={endT:0,ghost:null},TRSEL={side:'',id:''};
const trJustDragged=()=>Date.now()-TRD.endT<350;
const trIsGem=id=>id.slice(0,2)==='m:',trIsGear=id=>id.slice(0,2)==='g:',trIsPet=id=>id.slice(0,2)==='p:';
const trTkIc=col=>svgW('<path d="M7 19h50v10a4 4 0 0 0 0 8v10H7V37a4 4 0 0 0 0-8z" fill="'+col+'" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/><path d="M23 19v28" stroke="#fff" stroke-width="2.5" stroke-dasharray="3 3"/><path d="M38 27l3 6 6 1-4.5 4 1.5 6-6-3.5L32 44l1.5-6-4.5-4 6-1z" fill="#fff" opacity=".9"/>');
function trTotal(id){ /* how many of this you own in all (what is in the offer is still counted: it only leaves the character when the trade is handed over) */
  if(id==='c')return P.coins|0;if(id==='o')return P.ore|0;if(id==='e')return P.eggs|0;
  if(id==='rt')return TRS.tk[0]|0;if(id==='dt')return TRS.tk[1]|0;
  if(trIsPet(id))return petsObj()[id.slice(2)]|0;
  if(trIsGem(id))return trGemN(id.slice(2));
  if(trIsXp(id))return P.xpp[id.slice(2)]|0;
  return trIsGear(id)&&trGearByid(id)?1:0}
function trGearByid(id){return trAll().find(x=>'g:'+x.u===id)||null}
function trOffered(id,m){m=m||TRS.a;
  if(id==='c'||id==='o'||id==='e'||id==='rt'||id==='dt')return m[id]|0;
  if(trIsPet(id))return m.pt[id.slice(2)]|0;
  if(trIsGem(id))return m.gm[id.slice(2)]|0;
  if(trIsXp(id))return m.xp[id.slice(2)]|0;
  return trIsGear(id)&&m.u.some(u=>'g:'+u===id)?1:0}
function trInfo(id,it){ /* what a tile shows: icon, rarity class, little corner text, name, description, name colour */
  if(trIsGem(id)){const q=id.slice(2).split(':'),g=gemTr(q[0],+q[1]);return{ic:gemIcon(g.gem),cls:gemCls(g.gem),n:gemName(g.gem)+' +'+g.v+'%',d:trStat(g),col:g.col,t:'+'+g.v}}
  if(trIsXp(id)){const m=id.slice(2);return{ic:xpbIcon(m),cls:'leg',n:'EXP Potion x'+m,d:trStat(xpTr(m,1)),col:XPB[m].c}}
  if(trIsGear(id)){const q=GEAR.find(z=>z.k===it.slot),rc=RAR[it.r]||RAR[0],set=it.set>0&&setOk(it.set)?it.set:0;
    return{ic:it.pg?petGrIcon(it):ICONS[q.k](rc.c),cls:rc.cls||'rare',n:trName(it)+' (G'+it.g+')',d:trStat(it),col:set?SETS[set-1].c:rc.c,set:set,t:'G'+it.g}}
  if(id==='c')return{ic:ICONS.coin(),cls:'leg',n:'Coins',d:'Spend them at the Potion Merchant.',col:'#ffd27a'};
  if(id==='o')return{ic:ICONS.ore(),cls:'leg',n:'Darksteel Ore',d:'Temper your gear at the Lotus Forge (O in a hub).',col:'#7fe0ee'};
  if(id==='e')return{ic:ICONS.egg(),cls:'pu',n:'Pet Egg',d:'Open the Pet Nest to hatch it: '+EGG_SPECIAL_CHANCE+'% a special pet (Dragon, Fairy, Phoenix, Tiger or Wolf, Class F), '+(100-EGG_SPECIAL_CHANCE)+'% a Chicken.',col:'#c79bff'};
  if(id==='rt')return{ic:trTkIc('#9a55e0'),cls:'pu',n:'Rift Ticket',d:'One Raid Ticket for a Rift. By trade you can still receive '+TRS.tl[0]+' this week (max 99 held).',col:'#c79bff'};
  if(id==='dt')return{ic:trTkIc('#d4452c'),cls:'epic',n:'Dungeon Ticket',d:'One Raid Ticket for a Dungeon. By trade you can still receive '+TRS.tl[1]+' this week (max 99 held).',col:'#ff9a6a'};
  if(trIsPet(id)){const p=petParse(id.slice(2));
    return{ic:petIcon(p.s,p.c),cls:p.s===0?'cm':PET_CLS_SLOT[p.c],n:p.s===0?'Chicken':PET_SP[p.s].n+' (Class '+PET_CLS[p.c]+')',d:(p.s===0?'A common pet.':'Class '+PET_CLS[p.c]+' pet.')+petInfoText(p.s,p.c),col:petCol(p.s,p.c)}}
  return null}
function trGearU(id){const x=trGearByid(id);return x?x.u:null}
function trAddGear(u){
  if(!TRS.a||TRS.stage>0||TRS.ra||TRS.a.u.includes(u)||!trQ(u))return;
  if(trPieces(TRS.a)>=12){say('You can offer 12 gear pieces and gems at most.','#8d9aa2',2500);return}
  TRS.a.u.push(u);TRSEL.side='me';TRSEL.id='g:'+u;trSendOffer();trRender()}
function trDelGear(u){if(!TRS.a||TRS.stage>0||TRS.ra||!TRS.a.u.includes(u))return;TRS.a.u=TRS.a.u.filter(x=>x!==u);TRSEL.side='bag';TRSEL.id='g:'+u;trSendOffer();trRender()}
const trLocked=()=>!TRS.a||TRS.stage>0||TRS.ra;
function trPut(id){ /* bag -> offer. Gear: the piece. Coins / ore: the whole stack (lower it in the details strip). Eggs, pets, tickets: one more each time. */
  if(trLocked())return;const A=TRS.a;
  if(trIsGear(id)){const u=trGearU(id);if(u!==null)trAddGear(u);return}
  const tot=trTotal(id),cur=trOffered(id);if(cur>=tot)return;
  if(trIsGem(id)){trSetAmt(id,cur+1);return}
  if(trIsXp(id)){trSetAmt(id,cur+1);return}
  if(id==='c'||id==='o')A[id]=tot;
  else if(id==='e')A.e=cur+1;
  else if(id==='rt'||id==='dt')A[id]=cur+1;
  else if(trIsPet(id)){const k=id.slice(2);
    if(!(cur>0)&&Object.keys(A.pt).filter(x=>A.pt[x]>0).length>=8){say('You can offer 8 kinds of pet at most.','#8d9aa2',2500);return}
    A.pt[k]=cur+1}
  TRSEL.side='me';TRSEL.id=id;trSendOffer();trRender()}
function trSetAmt(id,n){ /* the amount editor of a stack in your offer */
  if(trLocked()||trIsGear(id))return;const A=TRS.a;n=clamp(Math.floor(+n||0),0,trTotal(id));
  if(trIsGem(id)){const k=id.slice(2),room=12-trPieces(A)+(A.gm[k]|0);
    if(n>room){say('You can offer 12 gear pieces and gems at most.','#8d9aa2',2500);n=room}
    if(n>0)A.gm[k]=n;else delete A.gm[k]}
  else if(trIsXp(id)){const k=id.slice(2);
    if(n>0&&!(A.xp[k]>0)&&trPieces(A)>=12){say('You can offer 12 gear pieces, gems and potion stacks at most.','#8d9aa2',2500);return}
    if(n>0)A.xp[k]=n;else delete A.xp[k]}
  else if(trIsPet(id)){const k=id.slice(2);
    if(n>0&&!(A.pt[k]>0)&&Object.keys(A.pt).filter(x=>A.pt[x]>0).length>=8){say('You can offer 8 kinds of pet at most.','#8d9aa2',2500);return}
    if(n>0)A.pt[k]=n;else delete A.pt[k]}
  else A[id]=n;
  if(n<=0){TRSEL.side='bag';TRSEL.id=id}
  trSendOffer();trRender()}
function trTake(id){ /* offer -> bag: the whole stack goes back */
  if(trLocked())return;
  if(trIsGear(id)){const u=trGearU(id);if(u!==null)trDelGear(u);return}
  if(trOffered(id)>0)trSetAmt(id,0)}
function trDropAt(x,y){const e=document.elementFromPoint(x,y);return e?e.closest('[data-trdrop]'):null}
function trDragBind(el,id,from){ /* from: 'bag' (a tile of the bag panel) or 'offer' (a tile of your offer) */
  el.addEventListener('contextmenu',e=>e.preventDefault());
  el.addEventListener('pointerdown',e=>{
    if(e.button>0||TRD.ghost||trLocked())return;
    const sx=e.clientX,sy=e.clientY,touch=e.pointerType!=='mouse',pid=e.pointerId;
    let drag=false,timer=0,over=null,x=sx,y=sy;
    const block=ev=>{if(drag&&ev.cancelable)ev.preventDefault()}; /* once the drag started, the finger must not scroll the page */
    const place=()=>{const g=TRD.ghost;if(g){g.style.left=x+'px';g.style.top=y+'px'}};
    const mark=z=>{if(over===z)return;if(over)over.classList.remove('dropon');over=z;if(z)z.classList.add('dropon')};
    const begin=()=>{
      if(drag||!el.isConnected)return;drag=true;clearTimeout(timer);
      const g=el.cloneNode(true);g.className=(g.className||'')+' trdrag';g.classList.remove('sel');g.removeAttribute('title');document.body.appendChild(g);TRD.ghost=g;
      el.classList.add('dragsrc');place();
      if(navigator.vibrate)try{navigator.vibrate(12)}catch(_){}};
    const move=ev=>{
      if(ev.pointerId!==pid)return;x=ev.clientX;y=ev.clientY;
      if(!drag){
        const d=Math.hypot(x-sx,y-sy);
        if(touch){if(d>9)stop(false)} /* a finger that moved before the hold = scrolling, not dragging */
        else if(d>5)begin();
        return}
      place();mark(trDropAt(x,y))};
    const up=ev=>{
      if(ev.pointerId!==pid)return;
      const z=drag?trDropAt(ev.clientX,ev.clientY):null,did=drag;
      stop(true);
      if(did){TRD.endT=Date.now();
        const k=z&&z.getAttribute('data-trdrop');
        if(k==='offer'&&from==='bag')trPut(id);
        else if(k==='bag'&&from==='offer')trTake(id)}};
    const stop=()=>{
      clearTimeout(timer);mark(null);
      document.removeEventListener('pointermove',move,true);document.removeEventListener('pointerup',up,true);document.removeEventListener('pointercancel',cancel,true);document.removeEventListener('touchmove',block,true);
      if(TRD.ghost){TRD.ghost.remove();TRD.ghost=null}el.classList.remove('dragsrc')};
    const cancel=ev=>{if(ev.pointerId===pid){if(drag)TRD.endT=Date.now();stop()}};
    document.addEventListener('pointermove',move,true);document.addEventListener('pointerup',up,true);document.addEventListener('pointercancel',cancel,true);
    document.addEventListener('touchmove',block,{capture:true,passive:false});
    if(touch)timer=setTimeout(begin,260);
  })}
/* the three lists the window draws: [{id,it,qty}] */
function trBagList(){
  const A=TRS.a,out=[],add=(id,it)=>{const n=trTotal(id)-trOffered(id);if(n>0)out.push({id:id,it:it||null,qty:n})};
  add('c');add('o');add('rt');add('dt');
  for(const it of trAll())if(!it.bd&&!it.lk&&!A.u.includes(it.u))out.push({id:'g:'+it.u,it:it,qty:1});
  for(const g of trGems())add(g.u);
  for(const x of trXps())add(x.u);
  add('e');
  const po=petsObj();for(const k of Object.keys(po).filter(k=>po[k]>0).sort((x,y)=>{const a=petParse(x),b=petParse(y);return b.c-a.c||a.s-b.s}))add('p:'+k);
  return out}
function trOfferList(off,mine){
  const out=[];
  if(mine){for(const u of off.u){const it=trQ(u);if(it)out.push({id:'g:'+u,it:it,qty:1})}}
  else off.it.forEach((it,i)=>{if(it.xpp){const e=out.find(x=>x.id===it.u);if(e)e.qty+=it.n;else out.push({id:it.u,qty:it.n});return}if(!it.gem){out.push({id:'g:x'+i,it:it,qty:1});return}const e=out.find(x=>x.id===it.u);if(e)e.qty++;else out.push({id:it.u,qty:1})});
  if(mine)for(const k in off.xp)if(off.xp[k]>0)out.push({id:'x:'+k,qty:off.xp[k]});
  if(mine)for(const k in off.gm)if(off.gm[k]>0)out.push({id:'m:'+k,qty:off.gm[k]});
  if(off.c>0)out.push({id:'c',qty:off.c});if(off.o>0)out.push({id:'o',qty:off.o});if(off.e>0)out.push({id:'e',qty:off.e});
  for(const k in off.pt){const n=Math.min(99999,off.pt[k]|0);if(n>0&&petKeyClean(k))out.push({id:'p:'+k,qty:n})}
  if(off.rt>0)out.push({id:'rt',qty:off.rt});if(off.dt>0)out.push({id:'dt',qty:off.dt});
  return out}
function trTile(e,side){ /* one icon tile (the same look as a bag slot) */
  const inf=trInfo(e.id,e.it);if(!inf)return null;
  const d=document.createElement('div');d.className='bslot mkbs trtile '+inf.cls+(TRSEL.side===side&&TRSEL.id===e.id?' sel':'');d.setAttribute('data-tid',e.id);d.innerHTML=inf.ic;
  const q=document.createElement('span');q.className='q';q.textContent=trIsGear(e.id)?inf.t:trIsGem(e.id)?inf.t+(e.qty>1?' \u00d7'+fmtQ(e.qty):''):(trIsXp(e.id)?'x':'')+fmtQ(e.qty);d.appendChild(q);
  if(inf.set){const sg=document.createElement('span');sg.className='stg';sg.textContent='SET';sg.style.background=SETS[inf.set-1].c;d.appendChild(sg)}
  d.addEventListener('click',()=>{if(trJustDragged())return;TRSEL.side=side;TRSEL.id=e.id;trRender()});
  return d}
function trBagPanel(list,gs){ /* LEFT: "Your bag"; also the drop zone for pieces taken back out of the offer */
  const p=document.createElement('div');p.className='trbag'+(trLocked()?' lock':'');if(!trLocked())p.setAttribute('data-trdrop','bag');
  const h=document.createElement('h3');h.textContent='Your bag ';const n=document.createElement('small');n.textContent=trLocked()?'(locked while ready)':'drag into your offer';h.appendChild(n);p.appendChild(h);
  const g=document.createElement('div');g.className='trgrid';
  if(!list.length){const e=document.createElement('div');e.className='trempty';e.textContent='Nothing left to offer.';g.appendChild(e)}
  for(const e of list){const t=trTile(e,'bag');if(!t)continue;if(!trLocked())trDragBind(t,e.id,'bag');g.appendChild(t)}
  p.appendChild(g);g.scrollTop=gs|0;return p}
function trOfferCol(list,mine){ /* RIGHT: "You offer" / "<name> offers": icons only */
  const col=document.createElement('div');col.className='trcol'+(mine?' me':'');
  const h=document.createElement('h3');h.textContent=mine?'You offer':(TRS.peer||'?')+' offers';col.appendChild(h);
  const ok=mine&&!trLocked();if(ok)col.setAttribute('data-trdrop','offer');
  const g=document.createElement('div');g.className='trgrid troff';
  if(!list.length){const e=document.createElement('div');e.className='trempty';e.textContent=ok?'Drag items here':'Nothing yet';g.appendChild(e)}
  for(const e of list){const t=trTile(e,mine?'me':'peer');if(!t)continue;if(ok)trDragBind(t,e.id,'offer');g.appendChild(t)}
  col.appendChild(g);return col}
function trAmtBox(id){ /* amount editor of one stack in your offer: - [n] + All Remove */
  const w=document.createElement('div'),tot=trTotal(id),cur=trOffered(id);w.className='tram';
  w.appendChild(trBtn('\u2212',()=>trSetAmt(id,cur-1),'sm'));
  const i=document.createElement('input');i.type='number';i.min=0;i.max=tot;i.value=cur;i.addEventListener('change',()=>trSetAmt(id,i.value));w.appendChild(i);
  w.appendChild(trBtn('+',()=>trSetAmt(id,cur+1),'sm'));w.appendChild(trBtn('All',()=>trSetAmt(id,tot),'sm'));
  const s=document.createElement('small');s.textContent=' / '+trFmt(tot);w.appendChild(s);return w}
function trDetails(bagL,meL,peL){ /* the strip under the grids: what the selected tile is */
  const box=document.createElement('div');box.className='trdet';
  const L=TRSEL.side==='bag'?bagL:TRSEL.side==='me'?meL:TRSEL.side==='peer'?peL:[],e=L.find(x=>x.id===TRSEL.id);
  if(!e){TRSEL.side='';TRSEL.id='';const t=document.createElement('div');t.className='tdt';t.style.color='#8d9aa2';t.textContent='Tap an item to see what it is. Drag items from your bag into your offer.';box.appendChild(t);return box}
  const inf=trInfo(e.id,e.it),t=document.createElement('div');t.className='tdt';
  const nm=document.createElement('b');nm.textContent=inf.n+(trIsGear(e.id)?'':' \u00d7 '+trFmt(e.qty));nm.style.color=inf.col;t.appendChild(nm);
  const sm=document.createElement('small');sm.textContent=inf.d;t.appendChild(sm);
  if(inf.set){const bx=document.createElement('div');bx.innerHTML=setTipHTML(inf.set);if(bx.firstChild)t.appendChild(bx.firstChild)}
  box.appendChild(t);
  const b=document.createElement('div');b.className='tdb';
  if(!trLocked()){
    if(TRSEL.side==='bag')b.appendChild(trBtn('Add to offer',()=>trPut(e.id),'pri'));
    else if(TRSEL.side==='me'){if(!trIsGear(e.id))b.appendChild(trAmtBox(e.id));b.appendChild(trBtn('Remove',()=>trTake(e.id)))}}
  if(b.childNodes.length)box.appendChild(b);
  return box}
function trRender(){
  const body=$('trBody');if(!body||$('trade').hidden)return;const og=body.querySelector('.trbag .trgrid'),gs=og?og.scrollTop:0;body.innerHTML='';
  if(!TRS.a){const m=document.createElement('div');m.className='trempty';m.textContent='No trade open. Tap a player and choose Trade, or type /trade name.';body.appendChild(m);return}
  const bagL=trBagList(),meL=trOfferList(TRS.a,true),peL=trOfferList(TRS.b,false);
  const main=document.createElement('div');main.className='trmain';
  main.appendChild(trBagPanel(bagL,gs));
  const wrap=document.createElement('div');wrap.className='trwrap';wrap.appendChild(trOfferCol(meL,true));wrap.appendChild(trOfferCol(peL,false));main.appendChild(wrap);
  body.appendChild(main);
  body.appendChild(trDetails(bagL,meL,peL));
  const nt=document.createElement('small');nt.className='trnote';nt.textContent='Tickets you can still receive by trade this week: '+TRS.tl[0]+' Rift, '+TRS.tl[1]+' Dungeon.';body.appendChild(nt);
  const st=document.createElement('div');st.className='trstat';
  st.textContent=TRS.stage>0?'Handing over... please wait.':TRS.ra&&TRS.rb?'Both ready':TRS.ra?'You are ready. Waiting for '+TRS.peer+'...':TRS.rb?TRS.peer+' is ready. Check their offer, then press Ready.':'Stay still: moving, using a skill or being attacked cancels the trade. Build your offer, check theirs, then press Ready.';
  body.appendChild(st);
  const bt=document.createElement('div');bt.className='bagbtns';
  if(TRS.stage===0){bt.appendChild(trBtn(TRS.ra?'Not ready':'Ready',()=>{if(!TRS.ra&&!trMine()){say('Something in your offer is no longer yours.','#ff4b38');return}trSend('rdy',{r:TRS.ra?0:1})},'pri'));bt.appendChild(trBtn('Cancel trade',()=>trSend('can')))}
  body.appendChild(bt)}
/* ---------------- v5_597 simple trade chat: a log and one line to type, under the grids (markup #trChat in index.html, server: "say" in trade.go) ---------------- */
function trChatDraw(){
  const box=$('trChat'),log=$('trLog');if(!box||!log)return;
  box.hidden=!TRS.a;log.innerHTML='';
  const L=TRS.chat||[];
  if(!L.length){const e=document.createElement('div');e.className='trempty';e.textContent='Chat with '+(TRS.peer||'the other player')+' here.';log.appendChild(e)}
  for(const c of L){const d=document.createElement('div'),b=document.createElement('b');d.className='trmsg';
    const me=c.n!==TRS.peer;b.textContent=(me?'You':c.n)+': ';b.style.color=me?'#ffd27a':'#7fe0ee';d.appendChild(b);d.appendChild(document.createTextNode(c.x));log.appendChild(d)}
  log.scrollTop=log.scrollHeight}
function trChatSend(){
  const i=$('trMsg');if(!i||!TRS.a)return;const t=i.value.replace(/[\u0000-\u001f]/g,'').trim().slice(0,120);if(!t)return;
  trSend('say',{x:t});i.value=''}
$('trSay').addEventListener('click',trChatSend);
$('trMsg').addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Enter'){e.preventDefault();trChatSend()}});
$('trMsg').addEventListener('keyup',e=>e.stopPropagation());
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
      if(it.xpp){if((P.xpp[it.xpp]|0)+it.n>XPB_MAX){full=true;continue}
        P.xpp[it.xpp]=(P.xpp[it.xpp]|0)+it.n;ids.push(bi.id);MK.seen.add(bi.id);nItems++;continue}
      if(it.gem){const a=(P.gems||(P.gems={}))[it.gem]||(P.gems[it.gem]=[]);if(a.length>=GEM_MAX){full=true;continue}
        a.push(it.v);a.sort((x,y)=>y-x);ids.push(bi.id);MK.seen.add(bi.id);nItems++;continue}
      if(it.pg?(P.petBag||(P.petBag=[])).length>=PET_BAG_CAP:bagCount()>=BAG_CAP){full=true;continue}
      it.u=bagUid++;(it.pg?P.petBag:bagArr()).push(it);ids.push(bi.id);MK.seen.add(bi.id);nItems++}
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
    if(!ids.length&&!c&&!o&&!e&&!Object.keys(ack.pt).length){if(full&&Date.now()-MK.warned>60000){MK.warned=Date.now();say('Your delivery box has items waiting, but your bag is full.','#ffc43d',7000)}return}
    try{save()}catch(x){console.error(x)}
    MK.ackWait=true;MK.ackT=Date.now();MK.lastAck=ack;MK.ackN=0; /* v5_365 box replies that were already on their way are ignored until the server answers this ack */
    netSend({t:'mkt',m:'ack',tr:ack});
    const tc=c+gc,to=o+go,te=e+ge,bits=[];if(nItems)bits.push(nItems+' item'+(nItems>1?'s':''));if(tc)bits.push(trFmt(tc)+' coins');if(to)bits.push(trFmt(to)+' ore');if(te)bits.push(te+' pet egg'+(te>1?'s':''));if(Object.keys(ack.pt).length||gp)bits.push('pets');
    if(bits.length)say('Delivery box: received '+bits.join(', ')+'.','#8ff0b0',7000);
    if(full&&Date.now()-MK.warned>60000){MK.warned=Date.now();say('Some items stay in your delivery box until you free bag space.','#ffc43d',7000)}
    if(typeof nestRender==='function')try{nestRender()}catch(x){}
    if(!$('bag').hidden)try{renderBag()}catch(x){}
  }finally{MK.claiming=false}}
/* ---------------- market board ---------------- */
function mktNet(m){
  switch(m.m){
    case 'l':MK.list=Array.isArray(m.l)?m.l:[];MK.t0=Date.now()-0;MK.now=+m.now||0;try{mkTrack()}catch(e){}mkRender();break;
    case 'box':{
      MK.box=m.b||null;if(m.ak)MK.ackWait=false;
      if(MK.ackWait&&!m.ak&&Date.now()-MK.ackT>5000&&MK.lastAck){ /* v5_366 no answer yet: say it again (the server clamps to what is there) instead of collecting the same box a second time */
        if(MK.ackN<4){MK.ackN++;MK.ackT=Date.now();netSend({t:'mkt',m:'ack',tr:MK.lastAck})}else MK.ackWait=false}
      if(!MK.ackWait)boxApply(MK.box);mkRender();break}
    case 'ok':if(m.k==='sell'){say('Item listed on the market.','#8ff0b0');MK.pend=null;MK.sellU=null;MK.tab='m';netSend({t:'mkt',m:'list'})}else if(m.k==='buy'){say('Purchased! The item is on its way to your bag.','#8ff0b0');if(MK.pend){MK.hist.unshift({n:MK.pend.n,p:MK.pend.price,t:Date.now(),it:MK.pend.it||null});MK.hist.length=Math.min(MK.hist.length,50);mkSave('woa_mkhist',MK.hist)}MK.pend=null}else if(m.k==='cancel')say('Listing cancelled. The item is in your delivery box.','#ffc43d');mkRender();break;
    case 'err':{
      say(String(m.x||'Market error'),'#ff4b38',6000);
      if(MK.pend&&MK.pend.k==='buy'&&m.k==='buy'){P.coins=Math.min(2000000000,P.coins+MK.pend.price);save()} /* the purchase did not happen: the coins come back */
      if(m.k==='sell'||m.k==='buy')MK.pend=null;mkRender();break}
    case 'sale':try{mkSaleNote(m)}catch(e){}say(String(m.n)+' bought your item for '+trFmt(m.p)+' coins. The coins are in your delivery box.','#ffd27a',8000);mktBoxPoll();break;
  }}
/* v5_565 SOLD LOG: the Settlement tab lists the items you sold. The server only says who paid how much, so the client remembers your own listings (MK.mine)
   and logs a listing as sold when a 'sale' message matches its price, or when it vanishes from the list without being cancelled or expiring. Kept in this browser only. */
function mkSoldAdd(id,it,p,n){if(MK.sold.some(x=>x.id===id))return;MK.sold.unshift({id:id,it:it||null,p:+p||0,n:String(n||''),t:Date.now()});MK.sold.length=Math.min(MK.sold.length,60);mkSave('woa_mksold',MK.sold)}
function mkSaleNote(m){let hit=null;for(const id in MK.mine){const e=MK.mine[id];if(e.p===(+m.p||0)&&!MK.sold.some(x=>x.id===id)){hit=id;break}}
  if(hit){mkSoldAdd(hit,MK.mine[hit].it,MK.mine[hit].p,m.n)}else mkSoldAdd('s'+Date.now(),null,m.p,m.n);
  if(MK.tab==='x')mkRender()}
function mkTrack(){const cur={};for(const l of MK.list)if(l&&l.o)cur[l.id]={it:l.it,p:l.p,e:l.e||0};
  for(const id in MK.mine){if(cur[id])continue;const e=MK.mine[id];
    if(MK.canc[id]||(e.e||0)<=(MK.now||0)+5||MK.sold.some(x=>x.id===id))continue; /* cancelled by you, expired, or already logged */
    mkSoldAdd(id,e.it,e.p,'')}
  MK.mine=cur;mkSave('woa_mkmine',cur)}
function mkLeft(l){const s=Math.max(0,(l.e||0)-(MK.now||0)-Math.floor((Date.now()-MK.t0)/1000));return s>=86400?Math.floor(s/86400)+'d '+Math.floor(s%86400/3600)+'h':s>=3600?Math.floor(s/3600)+'h '+Math.floor(s%3600/60)+'m':Math.max(1,Math.floor(s/60))+'m'}
function mkOpen(tab){if(!trOnline()){say('The market needs the multiplayer server.','#8d9aa2');return}if(tab)MK.tab=tab;$('mkt').hidden=false;netSend({t:'mkt',m:'list'});mkRender()}
function mkClose(){$('mkt').hidden=true}
function mkBuy(l,it){
  if(MK.pend)return;if(P.coins<l.p){say('Not enough coins.','#ff4b38');return}
  P.coins-=l.p;MK.pend={k:'buy',price:l.p,n:it?trName(it)+trGr(it):'Item',it:it?trOut(it):null};save();netSend({t:'mkt',m:'buy',tr:{id:l.id,p:l.p}});mkRender()}
function mkSell(){
  let it=trQ(MK.sellU);if(!it||it.lk||MK.pend)return;const p=Math.floor(+MK.price||0);
  if(it.xpp)it=xpTr(it.xpp,clamp(MK.qty|0,1,it.n));
  if(p<1||p>1000000000){say('Enter a price from 1 to 1,000,000,000 coins.','#ff4b38');return}
  trDrop(it);MK.pend={k:'sell'};save();
  netSend({t:'mkt',m:'sell',tr:{it:trOut(it),p:p,h:MK.hrs}});if(!$('bag').hidden)try{renderBag()}catch(e){}mkRender()}
/* v5_563 market polish: Search / Register / My listings / Settlement tabs, category sidebar, filter bar, grouped rows (lowest price + sale count) */
const MK_CATS=[['Weapon',['wpn','wpn2']],['Armor',['robe','legs','boot','glove','belt']],['Accessory',['ear','ring','neck','brace']],['Pet gear',['pg0','pg1','pg2']],['Gems',Object.keys(GEMS).map(t=>'gem_'+t)],['EXP Potions',['xpp5','xpp10','xpp25']]];
const mkLoad=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch(e){return null}},mkSave=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
MK.sold=mkLoad('woa_mksold')||[];MK.mine=mkLoad('woa_mkmine')||{};MK.canc={};MK.cat='';MK.open={};MK.gmin='';MK.gmax='';MK.fav=mkLoad('woa_mkfav')||{};MK.favOnly=false;MK.hist=mkLoad('woa_mkhist')||[];MK.qty=1;MK.col='new';MK.dir=1;
const mkEl=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const mkSlotName=k=>{if(k.slice(0,3)==='xpp')return 'x'+k.slice(3);if(k.slice(0,4)==='gem_')return GEMS[k.slice(4)];if(/^pg\d$/.test(k))return 'Pet '+PET_EQ[+k[2]].n;const q=GEAR.find(z=>z.k===k);return q?q.n:k};
const mkKey=it=>it.slot+'|'+it.g+'|'+it.r+'|'+(it.set|0)+(it.gem?'|'+it.v:'')+(it.xpp?'|'+it.n:'');
function mkIcon(it){ /* v5_565 the same item icon as the bag slot (rarity background + gear SVG + grade + SET tag) instead of a plain box with a letter */
  const q=GEAR.find(z=>z.k===it.slot),rc=RAR[it.r]||RAR[0],d=mkEl('div','bslot mkbs '+(rc.cls||'rare'));
  if(it.xpp){d.className='bslot mkbs leg';d.innerHTML=xpbIcon(it.xpp);d.appendChild(mkEl('span','q','x'+fmtQ(it.n)));return d}
  if(it.gem){d.className='bslot mkbs '+gemCls(it.gem);d.innerHTML=gemIcon(it.gem);d.appendChild(mkEl('span','q','+'+it.v));return d}
  if(it.pg)d.innerHTML=petGrIcon(it);else if(q&&ICONS[q.k])d.innerHTML=ICONS[q.k](rc.c);
  d.appendChild(mkEl('span','q','G'+it.g));
  if(it.set>0&&setOk(it.set)){const sg=mkEl('span','stg','SET');sg.style.background=SETS[it.set-1].c;d.appendChild(sg)}
  return d}
function mkCoin(n){const d=mkEl('span','mkprice');d.appendChild(mkEl('span','mkcoin'));d.appendChild(document.createTextNode(trFmt(n)));return d}
function mkRows(){
  let rows=MK.list.map(l=>({l:l,it:trSan(l.it)})).filter(x=>x.it&&!x.l.o);
  return rows}
function mkSearch(body){
  const all=mkRows(),cnt={};for(const x of all)cnt[x.it.slot]=(cnt[x.it.slot]||0)+1;
  const wrap=mkEl('div','mkwrap'),side=mkEl('div','mkside'),main=mkEl('div','mkmain');
  const mk=(label,val,n,cls)=>{const b=mkEl('button','mkcat'+(cls?' '+cls:'')+(MK.cat===val?' on':''));b.type='button';b.appendChild(mkEl('span','',label));if(n!=null)b.appendChild(mkEl('em','',n));b.addEventListener('click',()=>{MK.cat=val;mkRender()});return b};
  side.appendChild(mk('All items','',all.length));
  for(const [g,ks] of MK_CATS){
    const gn=ks.reduce((a,k)=>a+(cnt[k]||0),0),op=MK.cat===g||ks.includes(MK.cat);
    side.appendChild(mk((op?'▾ ':'▸ ')+g,g,gn,'grp'));
    if(op)for(const k of ks)side.appendChild(mk(mkSlotName(k),k,cnt[k]||0,'sub'))}
  const fb=mkEl('div','mkfbar');
  const q=mkEl('input');q.type='text';q.placeholder='Search item name or stat';q.value=MK.q;q.addEventListener('change',()=>{MK.q=q.value;mkRender()});
  const gl=mkEl('span','mklbl','Grade');
  const g1=mkEl('input','mknum');g1.type='number';g1.min=1;g1.placeholder='min';g1.value=MK.gmin;g1.addEventListener('change',()=>{MK.gmin=g1.value;mkRender()});
  const g2=mkEl('input','mknum');g2.type='number';g2.min=1;g2.placeholder='max';g2.value=MK.gmax;g2.addEventListener('change',()=>{MK.gmax=g2.value;mkRender()});
  const r=mkEl('select');for(const [v,t] of [['','All rarities']].concat(RAR.map((x,i)=>[String(i),x.n]))){const o=mkEl('option','',t);o.value=v;r.appendChild(o)}r.value=MK.rar;r.addEventListener('change',()=>{MK.rar=r.value;mkRender()});
  fb.appendChild(q);fb.appendChild(gl);fb.appendChild(g1);fb.appendChild(g2);fb.appendChild(r);
  fb.appendChild(trBtn('★ Favorites',()=>{MK.favOnly=!MK.favOnly;mkRender()},'sm'+(MK.favOnly?' pri':'')));
  fb.appendChild(trBtn('Refresh',()=>netSend({t:'mkt',m:'list'}),'sm'));
  fb.appendChild(trBtn('Reset',()=>{MK.q='';MK.rar='';MK.gmin='';MK.gmax='';MK.cat='';MK.favOnly=false;MK.col='new';MK.dir=1;mkRender()},'sm'));
  main.appendChild(fb);
  let rows=all;
  if(MK.cat){const ks=MK_CATS.find(c=>c[0]===MK.cat);const set=ks?ks[1]:[MK.cat];rows=rows.filter(x=>set.includes(x.it.slot))}
  const qq=MK.q.trim().toLowerCase();if(qq)rows=rows.filter(x=>(trName(x.it)+' '+trStat(x.it)).toLowerCase().includes(qq));
  if(MK.rar!=='')rows=rows.filter(x=>String(x.it.r)===MK.rar);
  const lo=parseInt(MK.gmin)||0,hi=parseInt(MK.gmax)||1e9;rows=rows.filter(x=>x.it.g>=lo&&x.it.g<=hi);
  if(MK.favOnly)rows=rows.filter(x=>MK.fav[mkKey(x.it)]);
  const gm=new Map();for(const x of rows){const k=mkKey(x.it);let g=gm.get(k);if(!g){g={k:k,it:x.it,ls:[],lo:Infinity,id:0};gm.set(k,g)}g.ls.push(x);g.lo=Math.min(g.lo,x.l.p);g.id=Math.max(g.id,x.l.id)}
  const gs=[...gm.values()];
  const cmp={name:(a,b)=>trName(a.it).localeCompare(trName(b.it))||a.it.g-b.it.g,price:(a,b)=>a.lo-b.lo,count:(a,b)=>a.ls.length-b.ls.length,new:(a,b)=>b.id-a.id}[MK.col]||(()=>0);
  gs.sort((a,b)=>cmp(a,b)*(MK.col==='new'?1:MK.dir));
  const head=mkEl('div','mkhead');
  for(const [c,t] of [['name','Item Name'],['price','Lowest Unit Price'],['count','Sale List']]){const h=mkEl('button','mkh'+(c==='name'?' l':''),t+(MK.col===c?(MK.dir>0?' ▲':' ▼'):''));h.type='button';h.addEventListener('click',()=>{if(MK.col===c)MK.dir=-MK.dir;else{MK.col=c;MK.dir=1}mkRender()});head.appendChild(h)}
  main.appendChild(head);
  const list=mkEl('div','mklist2');
  if(!gs.length)list.appendChild(mkEl('div','trempty','No items match your search.'));
  for(const g of gs){
    const row=mkEl('div','mkrow'+(MK.open[g.k]?' open':''));
    const star=mkEl('button','mkstar'+(MK.fav[g.k]?' on':''),MK.fav[g.k]?'★':'☆');star.type='button';
    star.addEventListener('click',e=>{e.stopPropagation();if(MK.fav[g.k])delete MK.fav[g.k];else MK.fav[g.k]=1;mkSave('woa_mkfav',MK.fav);mkRender()});
    row.appendChild(star);row.appendChild(mkIcon(g.it));
    const nm=mkEl('div','mknm'),b=mkEl('b','',trName(g.it));b.style.color=g.it.set>0&&setOk(g.it.set)?SETS[g.it.set-1].c:g.it.col;nm.appendChild(b);nm.appendChild(mkEl('small','',g.it.xpp?'Potion':RAR[g.it.r].n+(g.it.gem?' gem':' · Grade '+g.it.g)));row.appendChild(nm);
    row.appendChild(mkCoin(g.lo));row.appendChild(mkEl('span','mkcnt',g.ls.length));
    row.addEventListener('click',()=>{MK.open[g.k]=!MK.open[g.k];mkRender()});list.appendChild(row);
    if(MK.open[g.k]){
      const sub=mkEl('div','mksub');
      for(const x of g.ls.slice().sort((a,b)=>a.l.p-b.l.p)){
        const btn=trBtn('Buy',()=>mkBuy(x.l,x.it),'pri sm');btn.disabled=!!MK.pend||P.coins<x.l.p;
        const d=mkEl('div','mkoff');const inf=mkEl('div','mkinf');inf.appendChild(mkEl('span','',trStat(x.it)));inf.appendChild(mkEl('small','','Seller: '+x.l.n+' · '+mkLeft(x.l)+' left'));
        d.appendChild(inf);d.appendChild(mkCoin(x.l.p));d.appendChild(btn);sub.appendChild(d)}
      list.appendChild(sub)}}
  main.appendChild(list);wrap.appendChild(side);wrap.appendChild(main);body.appendChild(wrap)}
function mkRender(){
  const body=$('mkBody');if(!body||$('mkt').hidden)return;const keep=body.querySelector('.mklist2,.mklist'),sc=keep&&body.dataset.tab===MK.tab?keep.scrollTop:0;body.dataset.tab=MK.tab;body.innerHTML=''; /* v5_702 a redraw of the same tab keeps the scroll position */
  const top=mkEl('div','mktop');
  const tabs=mkEl('div','mktabs');
  for(const [k,t] of [['b','Search'],['s','Register Sales'],['m','My Listings'],['x','Settlement'+(boxHas(MK.box)?' •':'')],['h','Purchase History']]){const b=mkEl('button','mktab'+(MK.tab===k?' on':''),t);b.type='button';b.addEventListener('click',()=>{MK.tab=k;mkRender()});tabs.appendChild(b)}
  top.appendChild(tabs);const cn=mkEl('div','mkcoins');cn.appendChild(mkEl('span','mkcoin'));cn.appendChild(document.createTextNode(trFmt(P.coins)));top.appendChild(cn);body.appendChild(top);
  const list=mkEl('div','mklist');
  const back=()=>{const l=body.querySelector('.mklist2,.mklist');if(l)l.scrollTop=sc};
  queueMicrotask(back); /* runs once this redraw has filled the list, whichever tab */
  if(MK.tab==='b'){mkSearch(body);return}
  else if(MK.tab==='s'){
    const spare=trAll().filter(it=>!it.bd&&!it.lk).concat(trGems(),trXps());
    list.className='mklist mkbig';
    if(!spare.length)list.appendChild(mkEl('div','trempty','No spare gear, pet gear, gems or EXP potions to sell.'));
    for(const it of spare){const r=trItemRow(it,null);r.classList.add('click');if(it.gem&&trGemN(it.u.slice(2))>1)r.querySelector('b').textContent+=' \u00d7'+trGemN(it.u.slice(2));if(MK.sellU===it.u)r.classList.add('sel');r.addEventListener('click',()=>{if(MK.sellU!==it.u)MK.qty=1;MK.sellU=it.u;mkRender()});list.appendChild(r)}
    const f=mkEl('div','mkfilter');
    const p=mkEl('input');p.type='number';p.min=1;p.placeholder='Price in coins';p.value=MK.price;p.addEventListener('input',()=>{MK.price=p.value});f.appendChild(p);
    const sx=spare.find(x=>x.u===MK.sellU&&x.xpp);
    if(sx){const n=mkEl('input','mknum');n.type='number';n.min=1;n.max=sx.n;MK.qty=clamp(MK.qty|0,1,sx.n);n.value=MK.qty;n.addEventListener('input',()=>{MK.qty=n.value});f.appendChild(mkEl('span','mklbl','Quantity (price is for all)'));f.appendChild(n)}
    const h=mkEl('select');for(const v of [6,24,72,168,360]){const o=mkEl('option','',v<24?v+' hours':v===24?'1 day':v/24+' days');o.value=v;h.appendChild(o)}h.value=MK.hrs;h.addEventListener('change',()=>{MK.hrs=+h.value});f.appendChild(h);
    const go=trBtn('List item',mkSell,'pri');go.disabled=!spare.some(x=>x.u===MK.sellU)||!!MK.pend;f.appendChild(go);body.appendChild(list);body.appendChild(f);return
  }else if(MK.tab==='m'){
    list.className='mklist mkbig';
    const rows=MK.list.filter(l=>l.o).map(l=>({l:l,it:trSan(l.it)})).filter(x=>x.it);
    if(!rows.length)list.appendChild(mkEl('div','trempty','You have nothing listed.'));
    for(const x of rows){const row=trItemRow(x.it,trBtn('Cancel',()=>{MK.canc[x.l.id]=1;netSend({t:'mkt',m:'cancel',tr:{id:x.l.id}})},'sm'));const sm=mkEl('small','trsub',trFmt(x.l.p)+' coins - '+mkLeft(x.l)+' left');row.querySelector('.trin').appendChild(sm);list.appendChild(row)}
  }else if(MK.tab==='h'){
    list.className='mklist mkbig';
    if(!MK.hist.length)list.appendChild(mkEl('div','trempty','No purchases yet on this device.'));
    for(const h of MK.hist){const d=mkEl('div','trit');const lf=mkEl('div','trlf');const hi=h.it?trSan(h.it):null;if(hi)lf.appendChild(mkIcon(hi));const a=mkEl('div','trin');a.appendChild(mkEl('b','',h.n));a.appendChild(mkEl('small','',new Date(h.t).toLocaleString()));lf.appendChild(a);d.appendChild(lf);d.appendChild(mkCoin(h.p));list.appendChild(d)}
  }else{
    list.className='mklist mkbig';
    const b=MK.box||{};
    if(boxHas(b)){
      list.appendChild(mkEl('div','mkhd','Waiting in your delivery box'));
      for(const bi of b.it||[]){const it=trSan(bi.it);if(it)list.appendChild(trItemRow(it,null))}
      const sm=boxSum(b);
      for(const [t,v] of [['Coins',sm.c],['Ore',sm.o],['Pet Eggs',sm.e]])if(v)list.appendChild(mkEl('div','trline',t+': '+trFmt(v)));
      for(const k in sm.pt){const p=petParse(k);if(p.s>=0&&p.s<PET_SP.length)list.appendChild(mkEl('div','trline',petName(p.s,p.c)+' x'+sm.pt[k]))}}
    list.appendChild(mkEl('div','mkhd','Sold items'));
    if(!MK.sold.length)list.appendChild(mkEl('div','trempty','No sales logged on this device yet. Items you sell on the market appear here with their icon and price.'));
    for(const sd of MK.sold){const it=sd.it?trSan(sd.it):null;const d=mkEl('div','trit');const lf=mkEl('div','trlf');
      if(it)lf.appendChild(mkIcon(it));else lf.appendChild(mkEl('div','mkbs bslot cm'));
      const a=mkEl('div','trin'),nb=mkEl('b','',it?trName(it)+trGr(it):'Sold item');if(it)nb.style.color=it.set>0&&setOk(it.set)?SETS[it.set-1].c:it.col;a.appendChild(nb);
      a.appendChild(mkEl('small','',(sd.n?'Sold to '+sd.n+' · ':'Sold · ')+new Date(sd.t).toLocaleString()));
      lf.appendChild(a);d.appendChild(lf);d.appendChild(mkCoin(sd.p));list.appendChild(d)}
    body.appendChild(list);if(boxHas(b)){const bt=mkEl('div','bagbtns');bt.appendChild(trBtn('Collect now',()=>boxApply(MK.box),'pri'));body.appendChild(bt)}return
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
  say('To trade: tap a player standing next to you and choose Trade (or type /trade name).','#ffc43d',6000)}); /* v5_370 no name prompt any more */
setInterval(()=>{if(started&&trOnline())mktBoxPoll()},45000);
setTimeout(()=>{if(started&&trOnline())mktBoxPoll()},4000);
