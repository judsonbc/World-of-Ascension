/* ---------- v5_586 DUNGEON RAIDS: the same window with a Rift / Dungeon tab (RF.tab). A Dungeon (list rows with e[8]=1) holds up to 15 players (e[9] = max players, "mx" of the lobby), has 7 monster groups and a
   MEDIUM BOSS in the middle group (the HUD shows it: rfd "mb" 0 none / 1 alive / 2 down, "mg" = its group index) and a bigger final boss. Everything else (lobbies, invites, strip, result window) is shared with the Rifts: server dungeon logic = rift.go / riftstrip.go. /dungeon opens the Dungeon tab. ----------
   ---------- v5_573 RIFT RUNS (simple raid) + v5_574 RAID LOBBIES ----------
   v5_574: Menu > Raids (v5_587) is now the "Rift Raid" window: the rifts on the left (one per 20 boss levels), the open raids of the picked rift on the right (tap one to join, no approval by the
   leader; Private asks for the password), "Create a Raid" (introduction, Public / Private / Clan, PS requirement) opens a lobby with 5 slots: the leader can kick, toggle Auto-Start and Start.
   The window fits phones (landscape and portrait: own layout, no zoom). Server side: riftlobby.go. Messages: {"t":"rfo"} the list of open raids, {"t":"rfy"} your lobby.
   An instanced boss run for a Rift party (up to 5 players, see 08_network_social.js partyCap) or a lone player. Menu > Rift (chat /rift): pick a rift, check the required PS and your
   Raid Tickets, "Create a Raid" (the party leader starts it for the whole party, everybody spends 1 ticket). Inside, a HUD shows the boss HP, the time left and the top damage.
   The server does everything (rift.go): the run is its own realm, the reward is the same {"t":"wbrw"} message as the World Boss reward. Protocol: see the top of rift.go. */
const RF={on:false,n:'',hp:0,mx:0,e:0,tp:[],you:[0,0],gs:0,gg:0,gt:5,mn:false,tab:0,selTab:[],dg:false,mb:0,mg:-1,res:0,list:[],tk:0,tkMax:3,dk:0,dkMax:1,wk:0,sh:null,shopPend:null,shopChk:false,shopAsk:null,got:false,sel:0,inRun:false,selInit:false,lobbies:[],lobGot:false,lob:null,rw:null,rs:null,view:'list',pwFor:null,cr:{tx:'',pv:0,pw:'',ps:0},pk:{on:false,tab:0,got:false,a:[],f:[],c:[],sent:{}},inv:null,openOnJoin:false};
const rfEsc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
/* the server moves you into / out of a run by itself (a plain "world" message): put the player at the arrival spot of the new realm like arriveWorld() does */
/* v5_575 where you stand up (arrival, after a death): in a Rift strip the start pad, or the last group you cleared; anywhere else the hub */
function rfCp(){const s=STRIP;if(!s)return{x:C,y:C+110};const k=Math.min(RF.gs|0,s.g.length);return{x:C+(Math.random()*2-1)*180,y:k>0?C-s.g[k-1]:C-s.y0-110}}
function rfArrive(){{const q=rfCp();P.x=q.x;P.y=q.y}P.target=null;P.mv=null;P.task=null;P.mine=0;P.pvpT=0;P.fol=null;stopMine();ring(P.x,P.y,110,'#ffffff');ring(P.x,P.y,70,'#c58bff');spark(P.x,P.y,'#ffffff',26,240,.8,3.2,100)}
/* v5_586 tabs: the best entry of a tab = the highest one your PS qualifies for, else the first */
/* v5_589 RAID TICKETS AS REWARDS: [Rift Tickets, Dungeon Tickets] a source pays. The SERVER decides and pays each source once per period (day / week / month / once);
   this table is for the texts and to know what to ask for. Keep it equal to tixSources in raidtix.go (node tools/check_constants.js compares them). qm:W / qc:W: see tixOf. The World Boss pays its tickets itself (server). */
const RAID_TIX={'dq:all':[1,0],'wq:all':[2,1],'wq:boss':[1,0],'wq:chest':[1,0],'lg:7':[1,0],'lg:14':[1,0],'lg:21':[1,0],'lg:28':[2,1],'st:7':[1,0],'st:14':[1,1],'st:30':[2,1],'st:60':[3,1],'st:100':[5,2],
  'ach:l1':[1,0],'ach:l2':[2,0],'ach:l3':[3,1],'ach:l4':[5,2],'ach:b3':[2,1],'ach:t2':[1,0],'ach:c2':[2,0],'ach:o3':[2,0],'ach:h3':[2,0],'ach:g3':[2,0],'ach:p4':[2,1],'ach:r2':[3,1],'ach:v3':[2,0],'ach:q2':[2,0],'ach:w3':[3,1]};
function tixOf(k){if(RAID_TIX[k])return RAID_TIX[k];const m=/^q([mc]):([1-9]\d?)$/.exec(k);if(m){const w=+m[2];if(w>=1&&w<NW)return [1,(m[1]==='m'&&w%3===0)?1:0]}return null} /* qm:W main quest of world W (+1 Dungeon Ticket in every 3rd world), qc:W story chapter of world W */
const tixTxt=r=>{const o=[];if(r[0])o.push(r[0]+' Rift Ticket'+(r[0]>1?'s':''));if(r[1])o.push(r[1]+' Dungeon Ticket'+(r[1]>1?'s':''));return o.join(', ')};
function tixGrant(k){if(MP&&tixOf(k))netSend({t:'rift',m:'tix',tx:k})} /* ask the server for the ticket reward of source k (it pays once per period and answers "rftg") */
const rfTk=d=>d&&d.dg?RF.dk:RF.tk; /* v5_588 a Rift costs a Rift Ticket (3 a day), a Dungeon a Dungeon Ticket (1 a day) */
const rfTkName=d=>d&&d.dg?'Dungeon Ticket':'Rift Ticket';
const rfCat=x=>x.dg?1:x.n.startsWith('Endless Tower')?2:0; /* v5_650 the window's tabs: 0 Rift, 1 Dungeon, 2 Endless Tower (names from tower.go) */
function rfBest(tab){const ps=psVal();let b=-1,f=-1;RF.list.forEach((x,i)=>{if(rfCat(x)!==tab)return;if(f<0)f=i;if(x.ps<=ps)b=i});return b>=0?b:f}
function rfTab(t){
  if(RF.tab===t)return;const was=RF.tab;RF.selTab[RF.tab]=RF.sel;RF.tab=t;
  let k=RF.selTab[t];if(k===undefined||!RF.list[k]||rfCat(RF.list[k])!==t)k=rfBest(t);
  if(k<0){RF.tab=was;return}
  RF.sel=k;RF.lobbies=[];RF.lobGot=false;RF.pwFor=null;rfAskLobbies();rfScroll=true;rfRender(1);
}
/* v5_655 start countdown: the server sends "cd" (ms left). Until it ends you stay on the start pad and cannot attack. */
const rfHolding=()=>RF.on&&Date.now()<(RF.goAt||0);
function rfPin(){if(!rfHolding())return;P.x=RF.hx;P.y=RF.hy;P.target=null;P.mv=null;P.task=null}
function rfCount(ms){
  RF.goAt=Date.now()+ms;RF.hx=P.x;RF.hy=P.y;
  let c=$('rfCount');if(c)return;
  c=document.body.appendChild(document.createElement('div'));c.id='rfCount';c.className='prcount';
  const step=()=>{
    const left=RF.goAt-Date.now();
    if(!RF.on||left<=-800){c.remove();return}
    const txt=left>0?String(Math.ceil(left/1000)):'GO!';
    if(c.textContent!==txt)c.textContent=txt;
    setTimeout(step,50);
  };
  step();
}
function rfNet(m){
  switch(m.t){
    case 'rftg':{if(!m.ok)break;RF.tk=m.tk|0;RF.dk=m.dk|0;const t=tixTxt([m.r|0,m.d|0]); /* v5_589 a ticket reward was paid */
      if(t){say('Raid reward: '+t+'.','#c9a0ff',7000);bagLog('Raid reward: '+t,'#c9a0ff');pop(P.x,P.y-70,'+'+t,'#c9a0ff',14)}
      rfRender();break}
    case 'rfsh':{ /* v5_594 the ticket shop answered a purchase / a trade moved tickets (raidshop.go) */
      if(m.k==='buy'){
        const pd=RF.shopPend;RF.shopPend=null;RF.shopChk=false;RF.shopAsk=null;
        if(m.ok){
          RF.tk=m.tk|0;RF.dk=m.dk|0;if(Array.isArray(m.sh))RF.sh=m.sh;
          const t='1 '+(m.d?'Dungeon Ticket':'Rift Ticket');
          say('Ticket shop: bought '+t+' for '+(m.p|0).toLocaleString()+' coins.','#c9a0ff',7000);bagLog('Ticket shop: bought '+t,'#c9a0ff');pop(P.x,P.y-70,'+'+t,'#c9a0ff',14)}
        else{
          if(pd){P.coins=Math.min(2000000000,P.coins+pd.price);save()} /* the purchase did not happen: the coins come back */
          say(String(m.x||'The ticket shop refused the purchase.')+' Your coins were returned.','#ff4b38',7000)}
      }else if(m.k==='trade'&&m.ok){
        RF.tk=m.tk|0;RF.dk=m.dk|0;if(Array.isArray(m.sh))RF.sh=m.sh;
        const got=tixTxt([m.r|0,m.d|0]),gave=tixTxt([m.gr|0,m.gd|0]),bits=[];
        if(got)bits.push('received '+got);if(gave)bits.push('gave '+gave);
        if(bits.length){const t='Ticket trade: '+bits.join(', ')+'.';say(t,'#c9a0ff',7000);bagLog(t,'#c9a0ff')}}
      rfRender(1);break}
    case 'rfl':
      RF.list=(m.r||[]).map(e=>({i:e[0]|0,n:String(e[1]),d:String(e[2]),w:e[3]|0,lv:e[4]|0,ps:e[5]|0,o:e[6]|0,f:e[7]|0,dg:e[8]|0,mx:e[9]|0||5,fr:e[10]||null,rw:e[11]||null,ft:e[12]|0}));
      RF.tk=m.tk|0;RF.tkMax=m.mx|0||3;RF.dk=m.dk|0;RF.dkMax=m.dm|0||1;RF.wk=m.wk|0;RF.inRun=!!m.in;RF.got=true;RF.sh=Array.isArray(m.sh)?m.sh:null;
      rfShopSettle(); /* v5_594 a shop purchase that got no answer: the list says whether the server paid it */
      if(RF.sel>=RF.list.length)RF.sel=0;
      if(RF.list[RF.sel]&&rfCat(RF.list[RF.sel])!==RF.tab){const b=rfBest(RF.tab);if(b>=0)RF.sel=b}
      if(!RF.selInit&&RF.list.length){RF.selInit=true;const b=rfBest(RF.tab);RF.sel=b>=0?b:0;rfAskLobbies();rfScroll=true} /* first time: the best rift (or dungeon, /dungeon) you qualify for */
      rfRender();break;
    case 'rfo':{ /* the open raids of one rift */
      const d=RF.list[RF.sel];if(!d||(m.i|0)!==d.i)break;
      RF.lobbies=(m.r||[]).map(e=>({id:e[0]|0,t:String(e[1]),ln:String(e[2]),ll:e[3]|0,n:e[4]|0,mx:e[5]|0||5,ps:e[6]|0,pv:e[7]|0}));RF.lobGot=true;
      if(RF.view==='list')rfRender();break}
    case 'rfy':{ /* your lobby, or none */
      const was=!!RF.lob;
      if(m.x){RF.lob=null;if(RF.view==='lobby')RF.view='list';RF.pwFor=null;RF.openOnJoin=false;rfPkClose()}
      else{RF.lob={id:m.id|0,i:m.i|0,t:String(m.n||''),l:m.l|0,pv:m.pv|0,ps:m.ps|0,au:!!m.au,mx:m.mx|0||5,m:(m.m||[]).map(e=>({id:e[0]|0,n:String(e[1]),lv:e[2]|0,ps:e[3]|0,c:e[4]|0}))};RF.view='lobby';RF.pwFor=null}
      if(m.note){if(RF_UI&&!RF_UI.hidden)rfToast(String(m.note));else say(String(m.note),'#8fd0ff',6000)}
      if(RF.lob&&!was&&(!RF_UI||RF_UI.hidden))say('Raid lobby: '+RF.lob.t+' ('+RF.lob.m.length+'/'+RF.lob.mx+'). Open Menu > Rift to see it.','#8fd0ff',7000);
      rfRender(1);
      if(RF.lob&&RF.openOnJoin){RF.openOnJoin=false;rfOpen()} /* v5_583 you accepted an invite: show the lobby */
      if(RF.lob&&RF.pk.on)rfPkAsk(); /* somebody joined / left: the picker shows who can still be invited */
      break}
    case 'rfc': /* v5_583 the invite picker lists: online players / friends / clan mates */
      {const mp=a=>(a||[]).map(e=>({id:e[0]|0,n:String(e[1]),lv:e[2]|0,ps:e[3]|0,c:e[4]|0,why:String(e[5]||'')}));
      RF.pk.a=mp(m.a);RF.pk.f=mp(m.f);RF.pk.c=mp(m.c);RF.pk.got=true;rfPkRender()}
      break;
    case 'rfv': /* v5_583 a raid member invited you */
      rfInvShow(m);break;
    case 'rfd':
      if(!RF.on){rfArrive();rfClose()}
      RF.on=true;if(m.cd>0&&!rfHolding())rfCount(+m.cd);RF.res=0;RF.n=String(m.n||(m.dg?'Dungeon':'Rift'));RF.hp=+m.hp||0;RF.mx=+m.mx||0;RF.e=+m.e||0;
      RF.tp=(m.tp||[]).map(e=>({n:String(e[0]),d:+e[1]||0}));RF.you=m.you||[0,0];RF.gs=m.gs|0;RF.gg=m.gg===undefined?RF.gs:(m.gg|0);RF.gt=m.gt|0||5;RF.mn=!!m.mn;RF.dg=!!m.dg;RF.mb=m.mb|0;RF.mg=m.mg===undefined?-1:(m.mg|0);RF.tw=!!m.tw;
      rfHud();break;
    case 'rfr': /* the run is over: result window with your rewards, then you are taken out automatically */
      RF.rs={ok:!!m.ok,n:String(m.n||'Rift'),lv:m.lv|0,ct:m.ct|0,end:Date.now()+(m.left|0)*1000,got:!!m.rw,pt:(m.pt||[]).map(e=>({n:String(e[0]),d:+e[1]||0,s:+e[2]||0,r:e[3]|0,rw:e[4]||null,tr:e[5]|0,lh:!!e[6]})),tab:0};
      if(m.ok&&m.rw)qRaid(!!m.dg,m.lv|0); /* v5_590 counts for the main quest's raid steps */
      rfResult();break;
    case 'rfe':
      if(m.x){RF.on=false;RF.goAt=0;RF.res=0;RF.gs=0;RF.gg=0;RF.mn=false;RF.dg=false;RF.mb=0;RF.mg=-1;RF.rs=null;RF.rw=null;rfResClose();rfHud();rfArrive();break} /* taken out of the run (back in the world you came from) */
      RF.res=m.ok?1:2;rfHud();break;
  }
}
/* ---- v5_577 GATES + AUTO-HUNT in a Rift strip ----
   The groups must be cleared in order: while group RF.gg (0-based, sent by the server as "gg") still has monsters, nobody walks north of its gate (riftGateY in riftstrip.go; STRIP.gm = margin
   behind the group centre). stripGateY() is that line as a world y, or null when the way is open (no run / all 5 groups down). Auto-hunt reaches every monster of the group it stands in
   (RF_HUNT_R: a group is 1360 wide x 900 deep, so two monsters can be 1630 apart) and, when nothing is left in reach, walks on to the next group and finally the boss (rfAutoGo). */
const RF_HUNT_R=1700;
function stripGateY(){if(!STRIP||!RF.on)return null;const k=RF.gg|0;return k<STRIP.g.length?C-STRIP.g[k]-STRIP.gm:null}
function rfAutoGo(){ /* where auto-hunt walks when no monster is in reach: the centre of the first group that is not cleared, then the boss; s = how close it gets */
  if(!STRIP||!RF.on||RF.res)return null;
  const k=RF.gg|0;
  return k<STRIP.g.length?{x:C,y:C-STRIP.g[k],s:120}:{x:C,y:C-STRIP.by+520,s:100};
}
/* ---- v5_577/578 MOVABLE + FOLDABLE HUD PANEL (used by the Rift panel here and the World Boss panel in 04_worldboss.js) ----
   The panels sat at the top centre and covered the monster HP bars. Drag the title row anywhere (mouse or finger); the [-] button folds the panel into a small chip with only the title and the timer
   ([+] opens it again). Position and folded / open are remembered in this browser under localStorage[key] = {x,y,m}. dragHudMake builds it once, dragHudSet fills it each update. */
function dragHudPlace(h){ /* default = top centre; once moved = the saved spot, kept on screen */
  const pos=h._pos;
  if(!pos){h.style.left='50%';h.style.top='8px';h.style.transform='translateX(-50%)';return}
  const w=h.offsetWidth||200,hh=h.offsetHeight||40;
  h.style.transform='none';h.style.left=Math.round(Math.max(0,Math.min(innerWidth-Math.min(w,innerWidth),pos.x)))+'px';h.style.top=Math.round(Math.max(0,Math.min(innerHeight-Math.min(hh,innerHeight),pos.y)))+'px';
}
function dragHudMake(id,border,key,nameCol){
  const h=document.createElement('div');h.id=id;h._pos=null;h._min=false;h._drag=null;
  try{const o=JSON.parse(localStorage.getItem(key)||'null');if(o){if(typeof o.x==='number'&&typeof o.y==='number')h._pos={x:o.x,y:o.y};h._min=!!o.m}}catch(e){}
  const save=()=>{try{localStorage.setItem(key,JSON.stringify({x:h._pos?h._pos.x:null,y:h._pos?h._pos.y:null,m:h._min}))}catch(e){}};
  h.style.cssText='position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:30;width:min(92vw,360px);padding:6px 10px;border-radius:8px;background:rgba(14,18,24,.82);border:1px solid '+border+';font:600 11px var(--body);color:var(--paper);touch-action:none;user-select:none;-webkit-user-select:none';
  h.innerHTML='<div class="dhh" style="display:flex;align-items:center;gap:6px;cursor:grab"><span style="color:#8d8aa0;font-size:13px;line-height:1">\u283f</span><b class="dhn" style="flex:1 1 auto;min-width:0;color:'+nameCol+';white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></b><span class="dht"></span><button type="button" class="dhb" style="flex:0 0 auto;width:22px;height:20px;padding:0;border-radius:5px;border:1px solid #5b6478;background:#1d2230;color:'+nameCol+';font:700 14px/1 var(--body);cursor:pointer" title="Fold / open"></button></div><div class="dhc"></div>';
  document.body.appendChild(h);
  const hd=h.querySelector('.dhh'),bt=h.querySelector('.dhb');
  bt.addEventListener('pointerdown',e=>e.stopPropagation());
  bt.addEventListener('click',e=>{e.stopPropagation();h._min=!h._min;save();if(h._redraw)h._redraw()});
  hd.addEventListener('pointerdown',e=>{if(e.button>0)return;const r=h.getBoundingClientRect();h._drag={id:e.pointerId,dx:e.clientX-r.left,dy:e.clientY-r.top};try{hd.setPointerCapture(e.pointerId)}catch(_){}hd.style.cursor='grabbing';e.preventDefault()});
  hd.addEventListener('pointermove',e=>{const d=h._drag;if(!d||e.pointerId!==d.id)return;h._pos={x:e.clientX-d.dx,y:e.clientY-d.dy};dragHudPlace(h)});
  const end=e=>{const d=h._drag;if(!d||e.pointerId!==d.id)return;h._drag=null;hd.style.cursor='grab';if(h._pos){const r=h.getBoundingClientRect();h._pos={x:r.left,y:r.top}}save()};
  hd.addEventListener('pointerup',end);hd.addEventListener('pointercancel',end);
  addEventListener('resize',()=>{if(!h.hidden)dragHudPlace(h)});
  return h;
}
/* name = title when open, fullName ignored when folded (then just shortName); tag = html of the timer; body = html of the content; redraw = called when the fold button is pressed */
function dragHudSet(h,shortName,fullName,tag,body,redraw,force){
  h._redraw=redraw;
  const nm=h.querySelector('.dhn'),tg=h.querySelector('.dht'),bt=h.querySelector('.dhb'),ct=h.querySelector('.dhc');
  const nt=h._min?shortName:fullName;if(nm.textContent!==nt)nm.textContent=nt;
  if(tg._s!==tag){tg._s=tag;tg.innerHTML=tag}
  const bl=h._min?'+':'\u2013';if(bt.textContent!==bl){bt.textContent=bl;bt.title=h._min?'Open the panel':'Fold the panel (drag the title row to move it)'}
  h.style.width=h._min?'auto':'min(92vw,360px)';ct.style.display=h._min?'none':'block';
  if(ct._s!==body){ct._s=body;ct.innerHTML=body}
  const m=h._min?1:0;
  if(force||h._pl!==m||!h._c){h._pl=m;h._c=1;dragHudPlace(h)}
}
/* ---- HUD: boss HP bar, time left, top damage (only inside a run) ---- */
function rfHud(force){
  let h=$('rfHud');
  if(!RF.on||!started){if(h)h.hidden=true;return}
  if(!h)h=dragHudMake('rfHud','#c58bff','woa_rfhud','#d8b4ff');
  h.hidden=false;
  const pc=Math.max(0,Math.min(100,RF.mx>0?RF.hp/RF.mx*100:0)),left=Math.max(0,RF.e-Date.now()/1000);
  const tag=RF.res===1?'<span style="color:#8ff0c4">CLEARED</span>':RF.res===2?'<span style="color:#ff9a6a">TIME UP</span>':Math.floor(left/60)+':'+String(Math.floor(left%60)).padStart(2,'0');
  let s='<div style="height:9px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;margin:3px 0"><i style="display:block;height:100%;width:'+pc.toFixed(1)+'%;background:linear-gradient(90deg,#9b5cff,#ffc43d)"></i></div>'
   +'<div style="display:flex;justify-content:space-between"><span>'+lbFmt(RF.hp)+' / '+lbFmt(RF.mx)+'</span><span>You: '+lbFmt(RF.you[0])+(RF.you[1]?' ('+'#'+RF.you[1]+')':'')+'</span></div>';
  s+='<div style="margin-top:3px;color:#c9b6ff">Groups cleared '+RF.gs+'/'+RF.gt+(RF.mn?' \u00b7 boss minions are coming':(RF.gg<RF.gt?' \u00b7 clear group '+(RF.gg+1)+' to open the way':''))+'</div>'; /* v5_575 strip map progress; v5_577 which group holds the gate */
  if(RF.mb)s+='<div style="margin-top:3px;color:'+(RF.mb===2?'#8ff0c4':'#ffb86b')+'">'+(RF.mb===2?(RF.tw?'Both medium bosses down \u2713':'Medium boss down \u2713'):(RF.tw?'2 medium bosses in group ':'Medium boss in group ')+(RF.mg+1)+(RF.gg===RF.mg?(RF.tw?' \u00b7 kill both to clear the group':' \u00b7 kill it to clear the group'):''))+'</div>'; /* v5_586 Dungeon */
  if(RF.tp.length)s+='<div style="margin-top:3px;color:#9aa7ae">'+RF.tp.map((e,i)=>(i+1)+'. '+rfEsc(e.n)+' '+lbFmt(e.d)).join(' \u00b7 ')+'</div>';
  if(!RF.res)s+='<button type="button" class="rfleave" style="margin-top:5px;width:100%;min-height:26px;border-radius:6px;border:1px solid #c46a6a;background:linear-gradient(180deg,#7a3434,#53222a);color:var(--paper);font:600 11px var(--body);cursor:pointer">'+(Date.now()<rfLvT?'Tap again to leave (no reward)':'Leave raid')+'</button>'; /* v5_579 leave while the run is going */
  dragHudSet(h,RF.dg?'DUNGEON':'RIFT',(RF.dg?'DUNGEON':'RIFT')+' \u00b7 '+RF.n,tag,s,()=>rfHud(1),force);
  const lb=h.querySelector('.rfleave');if(lb)rfLeaveBind(lb);
}
/* v5_579 LEAVE RAID during a run: two taps (the second within 4 s) send {t:'rift',m:'exit'}; the server takes you back to the world you came from. The Raid Ticket is not refunded and there is no reward. */
let rfLvT=0;
function rfLeaveBind(b){
  b.onpointerdown=e=>e.stopPropagation();
  b.onclick=e=>{e.stopPropagation();
    if(Date.now()<rfLvT){rfLvT=0;netSend({t:'rift',m:'exit'});b.disabled=true;b.textContent='Leaving\u2026';return}
    rfLvT=Date.now()+4000;b.textContent='Tap again to leave (no reward)';
    setTimeout(()=>{if(b.isConnected&&!b.disabled&&Date.now()>=rfLvT)b.textContent='Leave raid'},4100)};
}
/* ---- window (v5_574: Raid Party) ---- */
const RF_CSS=`
#rfw.modal{padding:max(6px,env(safe-area-inset-top)) max(6px,env(safe-area-inset-right)) max(6px,env(safe-area-inset-bottom)) max(6px,env(safe-area-inset-left))}
#rfw .rfwin{position:relative;width:min(960px,100%);height:min(600px,100%);display:flex;flex-direction:column;background:linear-gradient(180deg,#131c30,#0a0f1a);border:1px solid #2c4372;border-radius:10px;color:var(--paper);font:500 13px var(--body);overflow:hidden;box-sizing:border-box}
#rfw .rfwin *{box-sizing:border-box}
#rfw .rfhead{display:flex;align-items:center;gap:8px;padding:6px 8px 6px 12px;background:linear-gradient(180deg,#203253,#131c32);border-bottom:1px solid #2c4372;flex:0 0 auto;min-height:44px}
#rfw .rfhead h2{margin:0;font:400 19px var(--display);letter-spacing:.05em;flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#rfw .rfst{display:flex;gap:12px;font-size:12px;color:#9fb0c8;white-space:nowrap}#rfw .rfst b{color:#e8e0ca}
#rfw .rfib{flex:0 0 auto;width:34px;height:34px;padding:0;border-radius:7px;border:1px solid #3a5586;background:#16233d;color:var(--paper);font:700 18px/1 var(--body);cursor:pointer}
#rfw .rfb{flex:0 0 auto;min-height:36px;padding:6px 16px;border-radius:7px;border:1px solid #4b6aa3;background:linear-gradient(180deg,#27406e,#1a2c4d);color:var(--paper);font:600 14px var(--body);cursor:pointer;white-space:nowrap}
#rfw .rfb.go{border-color:#5fcf9b;background:linear-gradient(180deg,#2f8a63,#1f604a)}#rfw .rfb.dg{border-color:#c46a6a;background:linear-gradient(180deg,#7a3434,#53222a)}
#rfw .rfb:disabled,#rfw .rfib:disabled{opacity:.42;cursor:default}
#rfw .rfib.on{border-color:#c9a0ff;background:#2b2150}#rfw .rfib[hidden]{display:none}
#rfw .rfbody{flex:1 1 auto;min-height:0;display:flex}
#rfw .rfside{flex:0 0 31%;max-width:250px;min-width:128px;display:flex;flex-direction:column;overflow-y:auto;-webkit-overflow-scrolling:touch;border-right:1px solid #22345a;background:rgba(6,10,18,.5)}
#rfw .rfside button{display:flex;align-items:center;justify-content:space-between;gap:6px;text-align:left;padding:9px 10px;border:0;border-bottom:1px solid rgba(80,110,160,.16);background:none;color:#c9d4e6;font:500 13px var(--body);cursor:pointer;flex:0 0 auto}
#rfw .rfside button.on{background:linear-gradient(90deg,#27447c,rgba(39,68,124,.1));color:#fff;box-shadow:inset 3px 0 0 #6ea8ff}
#rfw .rfside .lv{font-size:11px;color:#7f94b8;white-space:nowrap}#rfw .rfside .lk{color:#7f94b8}
#rfw .rfside .op{min-width:16px;padding:0 4px;border-radius:9px;background:#e0a83a;color:#2a1a00;font:700 10px/16px var(--body);text-align:center}
#rfw .rftabrow{display:flex;flex:0 0 auto;border-bottom:1px solid #22345a;background:rgba(6,10,18,.6)}
#rfw .rftabrow[hidden]{display:none}
#rfw .rftabrow button{flex:1 1 0;padding:8px 6px;border:0;border-bottom:3px solid transparent;background:none;color:#9fb0c8;font:600 13px var(--body);cursor:pointer}
#rfw .rftabrow button.on{color:#fff;background:rgba(39,68,124,.55);border-bottom-color:#6ea8ff}#rfw .rftabrow button.dgt.on{border-bottom-color:#ff9a4a;background:rgba(124,60,20,.45)}
#rfw .rftabrow button i{font-style:normal;font-size:11px;color:#7f94b8;margin-left:4px}
#rfw .rfslots.two{display:grid;grid-template-columns:1fr 1fr;align-content:start;gap:6px}#rfw .rfslots.two .rfslot{min-height:44px;padding:4px 8px}#rfw .rfslots.two .rfslot .nm i{font-size:10.5px}
#rfw .rfslots.two .rfslot .kk{padding:2px 6px;font-size:11px;min-height:24px;margin-top:12px}
#rfw .rfmain{flex:1 1 auto;min-width:0;display:flex;flex-direction:column}
#rfw .rfdesc{padding:6px 10px;font-size:11.5px;color:#9fb0c8;border-bottom:1px solid #22345a;display:flex;flex-wrap:wrap;gap:2px 12px}#rfw .rfdesc b{color:#e8e0ca}
#rfw .rfcols,#rfw .rfrow{display:grid;grid-template-columns:minmax(0,1fr) 54px 74px 30px;gap:6px;align-items:center;padding:0 10px}
#rfw .rfcols{min-height:28px;font-size:11px;color:#7f94b8;border-bottom:1px solid #22345a;background:rgba(10,16,30,.6)}#rfw .rfcols span+span,#rfw .rfrow>span+span{text-align:center}
#rfw .rflist{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch}
#rfw .rfrow{width:100%;min-height:54px;padding-top:6px;padding-bottom:6px;border:0;border-bottom:1px solid rgba(80,110,160,.18);background:none;color:inherit;text-align:left;cursor:pointer;font:inherit}
#rfw .rfrow:active{background:rgba(70,110,190,.2)}
#rfw .rfrow .t{display:block;font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rfw .rfrow .s{display:block;font-size:11.5px;color:#d9b24a;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rfw .rfrow .ps.ok{color:#5fe08c}#rfw .rfrow .ps.no{color:#ff7a7a}
#rfw .rfempty{padding:22px 14px;text-align:center;color:#7f94b8;font-size:12.5px}
#rfw .rffoot{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid #22345a;background:rgba(8,12,22,.7)}
#rfw .rffoot .rfst{flex:1 1 auto;min-width:0;flex-wrap:wrap;gap:2px 12px;white-space:normal}
#rfw .rfnote{margin:0;font-size:11.5px;color:#ff9a6a}
#rfw .rfform{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:10px;display:flex;flex-direction:column;gap:8px;max-width:520px;width:100%;margin:0 auto}
#rfw .rfbox{border:1px solid #22345a;border-radius:8px;background:rgba(10,16,30,.55);padding:8px 10px;display:flex;flex-direction:column;gap:5px}
#rfw .rfbox label,#rfw .rfbox .lb{font-size:12px;color:#9fb0c8}
#rfw input[type=text],#rfw input[type=number],#rfw input[type=password]{width:100%;min-height:34px;padding:5px 9px;border-radius:6px;border:1px solid #2c4372;background:#0a1020;color:var(--paper);font:500 14px var(--body)}
#rfw input:disabled{opacity:.4}
#rfw .rfseg{display:flex;gap:6px;align-items:center;flex-wrap:wrap}
#rfw .rfseg .sg{display:flex;border:1px solid #2c4372;border-radius:999px;overflow:hidden;flex:0 0 auto}
#rfw .rfseg .sg button{padding:7px 14px;border:0;background:#0f1830;color:#9fb0c8;font:600 13px var(--body);cursor:pointer}#rfw .rfseg .sg button.on{background:#2d4f8c;color:#fff}
#rfw .rfseg input{flex:1 1 100px;min-width:90px;width:auto}
#rfw .rflob{flex:1 1 auto;min-height:0;display:flex;gap:10px;padding:8px 10px}
#rfw .rfslots{flex:1 1 52%;min-width:0;display:flex;flex-direction:column;gap:6px;overflow-y:auto;-webkit-overflow-scrolling:touch}
#rfw .rfslot{position:relative;flex:1 0 auto;min-height:48px;display:flex;align-items:center;gap:8px;padding:5px 10px;border:1px solid #2c4372;border-radius:8px;background:linear-gradient(90deg,rgba(40,66,118,.55),rgba(14,22,40,.6))}
#rfw .rfslot.me{border-color:#6ea8ff}#rfw .rfslot.em{background:rgba(10,16,30,.45);border-style:dashed;color:#7f94b8}
#rfw .rfslot .ic{flex:0 0 28px;text-align:center;font-size:19px}
#rfw .rfslot .nm{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.25}
#rfw .rfslot .nm b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rfw .rfslot .nm i{font-style:normal;font-size:11.5px;color:#d9b24a}
#rfw .rfslot .tag{position:absolute;top:0;right:0;padding:1px 8px;border-radius:0 7px 0 7px;background:#2a8aa0;color:#fff;font:600 10px var(--body)}
#rfw .rfslot .cr{color:#ffc43d}
#rfw .rfslot .kk{flex:0 0 auto;min-height:30px;padding:3px 10px;font-size:12px;margin-top:10px}
#rfw .rfinfo{flex:1 1 44%;min-width:0;display:flex;flex-direction:column;gap:6px;overflow-y:auto;-webkit-overflow-scrolling:touch}
#rfw .rfban{padding:10px 12px;border-radius:8px;border:1px solid #2c4372;background:linear-gradient(90deg,rgba(60,40,30,.8),rgba(20,26,42,.8));display:flex;flex-direction:column;gap:2px}
#rfw .rfban b{font-size:15px}#rfw .rfban span{font-size:12px;color:#b9c6dc}
#rfw .rfrow2{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:13px}
#rfw .rfsw{position:relative;width:52px;height:28px;border-radius:15px;border:1px solid #4b6aa3;background:#1a2438;cursor:pointer;padding:0;flex:0 0 auto}
#rfw .rfsw i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#7f8da6;transition:left .15s}
#rfw .rfsw.on{background:#2a7a58}#rfw .rfsw.on i{left:27px;background:#fff}#rfw .rfsw:disabled{opacity:.5;cursor:default}
#rfw .rfchips{display:flex;flex-wrap:wrap;gap:5px}#rfw .rfchips span{padding:3px 8px;border-radius:999px;border:1px solid #2c4372;background:rgba(14,22,42,.7);font-size:11.5px;color:#c9d4e6}
#rfw .rffc{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:6px 10px;border-radius:8px;border:1px solid #6b5420;background:linear-gradient(90deg,rgba(74,52,24,.6),rgba(20,26,42,.7));flex-wrap:wrap}
#rfw .rffc .tt{display:flex;flex-direction:column;line-height:1.2;font-size:12px;color:#ffd98a;font-weight:600;min-width:64px}#rfw .rffc .tt i{font-style:normal;font-size:10.5px;font-weight:500;color:#7fe08c}#rfw .rffc.done .tt i{color:#8d9bb4}
#rfw .rffc.done .rwi{opacity:.45;filter:grayscale(.6)}
#rfw .rwis{display:flex;flex-wrap:wrap;gap:5px}
#rfw .rwi{position:relative;width:42px;height:42px;border-radius:7px;border:2px solid #3a5586;background:linear-gradient(180deg,#1a2a4a,#101a30);box-sizing:border-box;padding:3px}
#rfw .rwi svg{width:100%;height:100%;display:block}
#rfw .rwi b{position:absolute;right:1px;bottom:0;padding:0 3px;border-radius:5px;background:rgba(0,0,0,.72);font:700 10.5px var(--body);color:#fff;line-height:15px}
#rfw .rfrwa{flex:0 0 auto;display:flex;flex-direction:column;gap:5px;max-height:36vh;overflow-y:auto;-webkit-overflow-scrolling:touch;padding:5px 8px;border-bottom:1px solid #22345a}
#rfw .rfinfo .rfrwa{max-height:none;overflow:visible;padding:0;border:0}
#rfw .rfrw{display:flex;flex-direction:column;gap:3px;padding:6px 10px;border-radius:8px;border:1px solid #2c4372;background:rgba(14,22,42,.7)}
#rfw .rfrw .rh{font-size:11.5px;color:#9fb0c8;font-weight:600}
#rfw .rfrw .rl{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#rfw .rfrw .rl>span.n{flex:0 0 74px;font-size:11.5px;color:#c9d4e6;line-height:1.15}#rfw .rfrw .rl>span.n i{display:block;font-style:normal;font-size:10px;color:#7f94b8}
#rfw .rfrw .rwi,#rfw .rffc .rwi{width:36px;height:36px}#rfw .rfrw .rwi b,#rfw .rffc .rwi b{font-size:9.5px;line-height:13px}
#rfw .rfacts{flex:0 0 auto;display:flex;gap:8px;margin-top:auto}#rfw .rfacts .rfb{flex:1 1 0}
#rfw .rftoast{position:absolute;left:50%;top:46%;transform:translate(-50%,-50%);max-width:86%;padding:8px 18px;border-radius:8px;background:rgba(0,0,0,.82);color:#cfe6ff;font:600 14px var(--body);text-align:center;pointer-events:none;z-index:5;animation:rftIn .2s}
@keyframes rftIn{from{opacity:0}to{opacity:1}}
#rfw .rfpw{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;background:rgba(3,6,12,.72);padding:12px}
#rfw .rfpw>div{width:min(340px,100%);display:flex;flex-direction:column;gap:8px;padding:12px;border-radius:10px;border:1px solid #4b6aa3;background:#0f1830}
#rfw .rfpw .rfseg{flex-wrap:nowrap}
#rfw .rfslot.pl{cursor:pointer}#rfw .rfslot.pl:hover,#rfw .rfslot.pl:focus-visible{border-color:#6ea8ff;background:rgba(40,66,118,.35);outline:0}
#rfw .rfpk{position:absolute;inset:0;z-index:4;display:flex;align-items:center;justify-content:center;background:rgba(3,6,12,.72);padding:10px}
#rfw .rfpkb{width:min(460px,100%);max-height:100%;display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:10px;border:1px solid #4b6aa3;background:#0f1830}
#rfw .rfpkh{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:0 0 auto}#rfw .rfpkh b{font:400 17px var(--display);letter-spacing:.04em}
#rfw .rfpkb .sg{display:flex;flex:0 0 auto;border:1px solid #2c4372;border-radius:999px;overflow:hidden}
#rfw .rfpkb .sg button{flex:1;padding:7px 8px;border:0;background:#0f1830;color:#9fb0c8;font:600 13px var(--body);cursor:pointer}#rfw .rfpkb .sg button.on{background:#2d4f8c;color:#fff}#rfw .rfpkb .sg i{font-style:normal;opacity:.7;margin-left:3px}
#rfw .rfpkl{flex:1 1 auto;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;display:flex;flex-direction:column;gap:5px}
#rfw .rfpr{flex:0 0 auto;display:flex;align-items:center;gap:8px;padding:5px 8px;min-height:44px;border:1px solid #2c4372;border-radius:8px;background:rgba(20,34,62,.6)}#rfw .rfpr.no{opacity:.7}
#rfw .rfpr .ic{flex:0 0 26px;text-align:center;font-size:18px}
#rfw .rfpr .nm{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.25}#rfw .rfpr .nm b{font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}#rfw .rfpr .nm i{font-style:normal;font-size:11.5px;color:#d9b24a}
#rfw .rfpr .why{flex:0 0 auto;font-size:11.5px;color:#ff9a8a}#rfw .rfpr .rfb{min-height:30px;padding:3px 12px;font-size:12.5px}
@media (orientation:landscape) and (max-height:520px){
 #rfw .rffc{padding:3px 8px}#rfw .rfrw{padding:3px 8px}#rfw .rfrw .rwi,#rfw .rffc .rwi{width:30px;height:30px}#rfw .rfrwa{max-height:42vh;gap:3px;padding:3px 8px}
 #rfw .rfhead{min-height:36px;padding:3px 6px 3px 10px}#rfw .rfhead h2{font-size:16px}#rfw .rfib{width:30px;height:30px;font-size:16px}
 #rfw .rfb{min-height:30px;padding:3px 12px;font-size:12.5px}#rfw .rfside button{padding:6px 8px;font-size:12px}
 #rfw .rfrow{min-height:44px;padding-top:3px;padding-bottom:3px}#rfw .rfrow .t{font-size:12px}#rfw .rfrow .s{font-size:11px}
 #rfw .rfdesc{padding:3px 8px;font-size:11px}#rfw .rffoot{padding:3px 8px}#rfw .rfcols{min-height:22px}
 #rfw .rflob{padding:5px 8px;gap:8px}#rfw .rfslots{gap:4px}#rfw .rfslot{min-height:38px;padding:3px 8px}#rfw .rfslot .kk{min-height:26px;margin-top:8px}
 #rfw .rfban{padding:6px 10px}#rfw .rfban b{font-size:13px}#rfw .rfinfo{gap:4px}#rfw .rfform{padding:6px;gap:5px}#rfw .rfbox{padding:5px 8px;gap:3px}
 #rfw input[type=text],#rfw input[type=number],#rfw input[type=password]{min-height:28px;font-size:13px}#rfw .rfseg .sg button{padding:4px 12px;font-size:12px}
}
@media (max-width:640px) and (orientation:portrait){
 #rfw .rfwin{height:100%}
 #rfw .rfbody{flex-direction:column}
 #rfw .rfside{flex:0 0 auto;max-width:none;min-width:0;flex-direction:row;overflow-x:auto;overflow-y:hidden;border-right:0;border-bottom:1px solid #22345a}
 #rfw .rfside button{border-bottom:0;border-right:1px solid rgba(80,110,160,.16);white-space:nowrap;padding:10px 12px}#rfw .rfside button.on{box-shadow:inset 0 -3px 0 #6ea8ff;background:#27447c}
 #rfw .rfcols,#rfw .rfrow{grid-template-columns:minmax(0,1fr) 44px 60px 24px;gap:4px;padding:0 8px}
 #rfw .rflob{flex-direction:column;overflow-y:auto}#rfw .rfslots{flex:0 0 auto;overflow:visible}#rfw .rfinfo{flex:0 0 auto;overflow:visible}
 #rfw .rfhead .rfst{display:none}#rfw .rffoot{flex-wrap:wrap}
}
@media (max-width:360px){#rfw .rfcols,#rfw .rfrow{grid-template-columns:minmax(0,1fr) 40px 52px 22px}#rfw .rfb{padding:6px 10px}}
`;
let RF_UI=null,rfUid=0,rfScroll=false,rfToastT=0,rfPoll=0,rfPkN=0;
const RF_CLS=['\u262f','\ud83d\udde1','\ud83d\udee1','\ud83c\udff9','\ud83d\udc3a'],RF_PRIV=['Public','Private','Clan'];
function rfUi(){
  if(RF_UI)return RF_UI;
  const st=document.createElement('style');st.textContent=RF_CSS;document.head.appendChild(st);
  const el=document.createElement('div');el.className='modal';el.id='rfw';el.hidden=true;
  el.innerHTML='<div class="rfwin"><div class="rfhead"><h2 id="rfTitle">Rift Raid</h2><div class="rfst" id="rfHs"></div><button class="rfib" id="rfShop" type="button" title="Ticket Shop">\ud83c\udf9f</button><button class="rfib" id="rfRef" type="button" title="Refresh">\u21bb</button><button class="rfib" id="rfX" type="button" title="Close">\u2715</button></div><div class="rftabrow" id="rfTabs" hidden></div><div class="rfbody" id="rfBody"></div></div>';
  ($('wmap')?$('wmap').parentNode:document.body).appendChild(el);
  el.addEventListener('pointerdown',e=>{if(e.target===el)rfClose()});
  $('rfX').addEventListener('click',rfClose);
  $('rfShop').addEventListener('click',()=>{RF.view=RF.view==='shop'?'list':'shop';RF.shopAsk=null;if(RF.view==='shop')netSend({t:'rift',m:'list'});rfRender(1)}); /* v5_594 */
  $('rfTabs').addEventListener('click',e=>{const b=e.target.closest('[data-tab]');if(b)rfTab(+b.getAttribute('data-tab'))});
  $('rfRef').addEventListener('click',()=>{netSend({t:'rift',m:'list'});rfAskLobbies();if(RF.pk.on)rfPkAsk()});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.hidden){if(RF.pk.on){rfPkClose();return}if(RF.pwFor||RF.view==='create'){RF.pwFor=null;if(RF.view==='create')RF.view='list';rfRender(1)}else rfClose()}});
  RF_UI=el;return el;
}
function rfOpen(){
  if(!started)return;
  if(!(NET.on&&NET.joined)){say('Rift runs need the multiplayer server.','#8d9aa2');return}
  const el=rfUi();$('menu').hidden=true;el.hidden=false;
  if(RF.view==='create'&&!RF.lob)RF.view='list';
  netSend({t:'rift',m:'list'});rfAskLobbies();rfRender(1);
}
function rfClose(){rfPkClose();if(RF_UI)RF_UI.hidden=true}
function rfAskLobbies(){const d=RF.list[RF.sel];if(d&&NET.on&&NET.joined)netSend({t:'rift',m:'lobbies',i:d.i})}
function rfToast(t){
  if(!RF_UI)return;const w=RF_UI.firstChild;let e=w.querySelector('.rftoast');
  if(!e){e=document.createElement('div');e.className='rftoast';w.appendChild(e)}
  e.textContent=t;clearTimeout(rfToastT);rfToastT=setTimeout(()=>{e.remove()},2800);
}
/* ---- v5_583 INVITE PICKER: the + of an empty lobby slot opens Players / Friends / Clan tabs (everybody online / online friends / online clan mates, from {"t":"rfc"});
   Invite sends {t:'rift',m:'invite',i:playerId}; the other player gets {"t":"rfv"} and answers with Accept / Decline (or /accept /decline). The picker refreshes every 3 s. ---- */
function rfPkAsk(){if(NET.on&&NET.joined)netSend({t:'rift',m:'cands'})}
function rfPkOpen(){
  if(!RF_UI||!RF.lob)return;
  RF.pk.on=true;RF.pk.got=false;RF.pk.a=[];RF.pk.f=[];RF.pk.c=[];rfPkAsk();rfPkRender();
}
function rfPkClose(){RF.pk.on=false;const e=RF_UI&&RF_UI.querySelector('.rfpk');if(e)e.remove()}
function rfPkRender(){
  if(!RF_UI||!RF.pk.on)return;
  if(!RF.lob||RF.view!=='lobby'){rfPkClose();return}
  const w=RF_UI.firstChild,k=RF.pk;let e=w.querySelector('.rfpk');
  if(!e){e=document.createElement('div');e.className='rfpk';w.appendChild(e);e.addEventListener('pointerdown',ev=>{if(ev.target===e)rfPkClose()})}
  const old=e.querySelector('.rfpkl'),st=old?old.scrollTop:0,now=Date.now();
  const tabs=[['Players',k.a],['Friends',k.f],['Clan',k.c]],rows=tabs[k.tab][1];
  let s='<div class="rfpkb"><div class="rfpkh"><b>Invite to Raid</b><button class="rfib" data-pkx type="button" title="Close">\u2715</button></div>'
   +'<div class="sg">'+tabs.map((t,i)=>'<button type="button" data-pkt="'+i+'" class="'+(k.tab===i?'on':'')+'">'+t[0]+'<i>'+t[1].length+'</i></button>').join('')+'</div><div class="rfpkl">';
  if(!k.got)s+='<div class="rfempty">Loading\u2026</div>';
  else if(!rows.length)s+='<div class="rfempty">'+['No other players are online.','None of your friends is online.','None of your clan mates is online.'][k.tab]+'</div>';
  rows.forEach((r,i)=>{
    const sent=(k.sent[r.id]||0)>now;
    s+='<div class="rfpr'+(r.why?' no':'')+'"><span class="ic">'+(RF_CLS[r.c]||'')+'</span><span class="nm"><b>'+rfEsc(r.n)+'</b><i>Lv. '+r.lv+' \u00b7 PS '+r.ps.toLocaleString()+'</i></span>'
     +(r.why?'<span class="why">'+rfEsc(r.why)+'</span>':'<button type="button" class="rfb go" data-pki="'+i+'"'+(sent?' disabled':'')+'>'+(sent?'Invited':'Invite')+'</button>')+'</div>';
  });
  e.innerHTML=s+'</div></div>';
  const nl=e.querySelector('.rfpkl');if(nl)nl.scrollTop=st;
  e.querySelector('[data-pkx]').addEventListener('click',rfPkClose);
  e.querySelectorAll('[data-pkt]').forEach(b=>b.addEventListener('click',()=>{k.tab=+b.getAttribute('data-pkt');rfPkRender()}));
  e.querySelectorAll('[data-pki]').forEach(b=>b.addEventListener('click',()=>{
    const r=tabs[k.tab][1][+b.getAttribute('data-pki')];if(!r)return;
    k.sent[r.id]=Date.now()+25000;netSend({t:'rift',m:'invite',i:r.id});rfPkRender()}));
}
/* ---- v5_583 an invite you received: a panel (the same one as a party invite) or, with the Rift window open, a box inside it ---- */
function rfInvShow(m){
  const id=m.id|0,secs=+m.s||30,who=String(m.f||'Someone'),d=RF.list.find(x=>x.i===(m.i|0));
  const txt=' invited you to the raid "'+String(m.n||'Raid')+'"'+(d?' ('+d.n+')':'')+'. Required PS '+(m.ps|0).toLocaleString()+'.';
  pinvHide();RF.inv={id:id,until:Date.now()+secs*1000};
  if(RF_UI&&!RF_UI.hidden){
    const w=RF_UI.firstChild;let e=w.querySelector('.rfiv');if(e)e.remove();
    e=document.createElement('div');e.className='rfpw rfiv';
    e.innerHTML='<div><b>Raid invite</b><span style="font-size:12.5px;color:#cfe0ff"></span><div class="rfseg"><button class="rfb go" data-y type="button">Accept</button><button class="rfb dg" data-n type="button">Decline</button></div></div>';
    e.querySelector('span').textContent=who+txt;w.appendChild(e);
    e.querySelector('[data-y]').addEventListener('click',()=>rfInvAnswer(true));e.querySelector('[data-n]').addEventListener('click',()=>rfInvAnswer(false));
    setTimeout(()=>{if(RF.inv&&RF.inv.id===id){RF.inv=null;e.remove()}},secs*1000);
  }else{
    $('pinvT').innerHTML='<b></b><span></span>';$('pinvT').firstChild.textContent=who;$('pinvT').lastChild.textContent=txt;
    $('pinv').hidden=false;pinvTimer=setTimeout(pinvHide,secs*1000);
    say(who+txt+' Type /accept or /decline.','#8fd0ff',10000);
  }
}
/* true = there was a raid invite and it was answered (so /accept, /decline and the panel buttons do not touch a party invite) */
function rfInvAnswer(yes){
  if(!RF.inv||Date.now()>RF.inv.until){RF.inv=null;return false}
  RF.inv=null;pinvHide();
  const w=RF_UI&&RF_UI.firstChild,e=w&&w.querySelector('.rfiv');if(e)e.remove();
  netSend({t:'rift',m:yes?'invyes':'invno'});
  if(yes){RF.openOnJoin=true;setTimeout(()=>{RF.openOnJoin=false},6000)}
  return true;
}
function rfPick(i){RF.sel=i;RF.lobbies=[];RF.lobGot=false;RF.pwFor=null;rfAskLobbies();rfRender()}
function rfCreateOpen(){
  const d=RF.list[RF.sel];if(!d)return;
  RF.cr={tx:'Recruiting Raid',pv:0,pw:'',ps:d.ps};RF.view='create';rfRender(1);
}
function rfJoin(l,pw){
  const ps=psVal();
  if(ps<l.ps){rfToast('You need '+l.ps.toLocaleString()+' PS (yours: '+ps.toLocaleString()+')');return}
  {const dd=RF.list[RF.sel];if(rfTk(dd)<1){rfToast('No '+rfTkName(dd)+' left today');return}}
  if(l.pv===1&&pw===undefined){RF.pwFor=l;rfRender();return}
  netSend({t:'rift',m:'join',i:l.id,name:pw||''});
}
const rfRow=(a,b)=>'<div class="rfrow2"><span>'+a+'</span><b>'+b+'</b></div>';
function rfRender(force){
  if(!RF_UI||RF_UI.hidden)return;
  const b=$('rfBody'),title=$('rfTitle'),hs=$('rfHs');
  if(!force&&RF.pwFor&&RF_UI.querySelector('.rfpw'))return; /* keep the password box while somebody types */
  if(!RF.got){title.textContent='Rift Raid';b.innerHTML='<div class="rfempty" style="flex:1">Loading\u2026</div>';return}
  const ps=psVal(),d=RF.list[RF.sel];
  if(!force&&RF.view==='create'&&$('rfTx')){hs.innerHTML='<span>PS <b>'+ps.toLocaleString()+'</b></span><span>Rift Tickets <b>'+RF.tk+'/'+RF.tkMax+'</b></span><span>Dungeon Tickets <b>'+RF.dk+'/'+RF.dkMax+'</b></span>';return} /* never rebuild the form while somebody types in it */
  const keep=[];b.querySelectorAll('.rfside,.rflist,.rfslots,.rfinfo,.rfform,.rfrwa').forEach(e=>keep.push([e.className.split(' ')[0],e.scrollTop,e.scrollLeft]));
  hs.innerHTML='<span>PS <b>'+ps.toLocaleString()+'</b></span><span>Rift Tickets <b>'+RF.tk+'/'+RF.tkMax+'</b></span><span>Dungeon Tickets <b>'+RF.dk+'/'+RF.dkMax+'</b></span>';
  let s='';
  {const tb=$('rfTabs'),show=RF.view==='list'&&RF.list.some(x=>rfCat(x)>0);
   if(tb){tb.hidden=!show;if(show){
     tb.innerHTML='<button type="button" data-tab="0" class="'+(RF.tab===0?'on':'')+'">Rift <i>5 players</i></button><button type="button" data-tab="1" class="dgt '+(RF.tab===1?'on':'')+'">Dungeon <i>15 players</i></button><button type="button" data-tab="2" class="'+(RF.tab===2?'on':'')+'">Endless Tower <i>5 players</i></button>'}}}
  if(RF.view==='lobby'&&RF.lob)s=rfLobbyHtml(ps);
  else if(RF.view==='create'&&d)s=rfCreateHtml(ps,d);
  else if(RF.view==='shop')s=rfShopHtml();
  else s=rfListHtml(ps,d);
  title.textContent=RF.view==='lobby'&&RF.lob?'Create a Raid':RF.view==='create'?'Create a Raid':RF.view==='shop'?'Ticket Shop':(RF.tab===2?'Endless Tower':RF.tab===1?'Dungeon Raid':'Rift Raid');
  {const sb=$('rfShop');if(sb){sb.hidden=!(RF.view==='list'||RF.view==='shop');sb.classList.toggle('on',RF.view==='shop')}} /* v5_594 */
  b.innerHTML=s;
  if(RF.pwFor&&RF.view==='list')rfPwHtml();
  rfWire();
  keep.forEach(([c,t,l])=>{const e=b.querySelector('.'+c);if(e){e.scrollTop=t;e.scrollLeft=l}});
  if(rfScroll){rfScroll=false;const on=b.querySelector('.rfside .on');if(on)on.scrollIntoView({block:'center',inline:'center'})}
}
/* v5_587 REWARDS as icon tiles (exact numbers from the server: list row [10] first clear, [11] the other rewards). A reward row = [coins,ore,potions,scrolls,eggs,[gear rarity floors]] (the first clear is an object c,o,p,tp,e,gl). */
function rfUq(h){const k=++rfUid;return h.replace(/fg[0-9a-f]{6}/g,m=>m+'u'+k)} /* the flask icons share one gradient id: the browser then uses the first copy in the page (a hidden one in the bag) and paints the potion black; every tile gets its own id */
function rfTiles(c,o,p,tp,e,gl){
  const t=[],add=(ic,n,tip,col)=>t.push('<span class="rwi" title="'+rfEsc(tip)+'"'+(col?' style="border-color:'+col+'"':'')+'>'+ic+(n?'<b>'+rfEsc(n)+'</b>':'')+'</span>');
  const fm=n=>n>=1e7?(n/1e6).toFixed(1).replace(/\.0$/,'')+'M':n>=1e4?Math.round(n/1e3)+'K':n.toLocaleString();
  if(c)add(ICONS.coin(),fm(c),'Coins +'+c.toLocaleString(),'#ffc43d');
  if(o)add(ICONS.ore(),fm(o),'Darksteel Ore +'+o.toLocaleString(),'#7fe0ee');
  if(p){add(rfUq(ICONS.hp()),'x'+p,p+' Health Potions');add(rfUq(ICONS.qi()),'x'+p,p+' Mana Potions')}
  if(tp)add(ICONS.tp(),'x'+tp,tp+' Home Scrolls');
  if(e)add(ICONS.egg(),'x'+e,e+' Pet Eggs','#c07bff');
  const g={};(gl||[]).forEach(k=>{g[k]=(g[k]||0)+1});
  Object.keys(g).sort((a,b)=>b-a).forEach(k=>{const q=RAR[Math.min(3,k|0)];add(ICONS.wpn(q.c),g[k]>1?'x'+g[k]:'',q.n+(k>=3?'':' or better')+' gear piece'+(g[k]>1?'s ('+g[k]+')':''),q.c)});
  return '<span class="rwis">'+t.join('')+'</span>';
}
function rfRowTiles(r){return r?rfTiles(r[0]|0,r[1]|0,r[2]|0,r[3]|0,r[4]|0,r[5]):''}
function rfFcHtml(d){
  const r=d&&d.fr;if(!r)return '';
  return '<div class="rffc'+(d.f?'':' done')+'"><span class="tt">\u2605 First Clear<i>'+(d.f?'Not claimed yet':'Claimed')+'</i></span>'+rfTiles(r.c|0,r.o|0,r.p|0,r.tp|0,r.e|0,r.gl)+'</div>';
}
/* the damage reward (best damage tier), the top damage ranks, the last hit and (Dungeon) the medium boss bonus */
function rfRwHtml(d){
  const w=d&&d.rw;if(!w)return '';
  const ln=(n,sub,r)=>'<div class="rl"><span class="n">'+n+(sub?'<i>'+sub+'</i>':'')+'</span>'+rfRowTiles(r)+'</div>';
  let s='<div class="rfrw"><div class="rh">Rewards <span style="font-weight:500;color:#7f94b8">(best case; coins and ore scale with your damage)</span></div>'+ln('Damage','every player',w[0]);
  (w[1]||[]).forEach((r,i)=>{s+=ln('Top '+(i+1)+' damage','extra',r)});
  s+=ln('Last hit','extra',w[2]);
  if(w[3])s+=ln('Medium boss','extra',w[3]);
  return s+'</div>';
}
function rfRwAll(d){return '<div class="rfrwa">'+rfRwHtml(d)+rfFcHtml(d)+'</div>'}
function rfListHtml(ps,d){
  let s='<div class="rfside">';
  RF.list.forEach((x,i)=>{if(rfCat(x)!==RF.tab)return;s+='<button type="button" data-pick="'+i+'" class="'+(i===RF.sel?'on':'')+'"><span>'+(x.ft?'<span title="'+(x.dg?'Featured this week':'Boss Rush today')+'" style="color:#ffd24a">\u2694 </span>':'')+rfEsc(x.n)+'</span><span style="display:flex;gap:5px;align-items:center">'+(x.f?'<span title="First clear reward still open" style="color:#ffd24a">\u2605</span>':'')+(x.o>0?'<span class="op">'+x.o+'</span>':'')+'<span class="lv">'+(x.ps>ps?'<span class="lk">\u{1F512}</span> ':'')+'Lv.'+x.lv+'</span></span></button>'});
  s+='</div><div class="rfmain">';
  if(d){
    s+='<div class="rfdesc"><span><b>'+rfEsc(d.n)+'</b> \u00b7 Boss Lv.'+d.lv+'</span><span>Max players <b>'+d.mx+'</b></span>'+(d.dg?(d.ft?'<span style="color:#ffd24a">\u2694 Featured this week \u00b7 2 medium bosses in group 4 \u00b7 +50% coins and ore</span>':'<span>7 groups \u00b7 medium boss in group 4</span>'):(d.ft?'<span style="color:#ffd24a">\u2694 Boss Rush today \u00b7 boss 3 times \u00b7 3x coins and ore</span>':''))+'<span>Required PS <b style="color:'+(ps<d.ps?'#ff7a7a':'#5fe08c')+'">'+d.ps.toLocaleString()+'</b></span></div>'+rfRwAll(d)
     +'<div class="rfcols"><span>Party Introduction</span><span>Members</span><span>PS Required</span><span></span></div><div class="rflist">';
    if(!RF.lobGot)s+='<div class="rfempty">Loading\u2026</div>';
    else if(!RF.lobbies.length)s+='<div class="rfempty">No open '+(d.dg?'dungeon raids':'raids')+' for '+rfEsc(d.n)+' yet.<br>Press <b>Create a Raid</b> and others can join you.</div>';
    RF.lobbies.forEach((l,i)=>{const low=ps<l.ps;s+='<button type="button" class="rfrow" data-join="'+i+'"><span><span class="t">['+rfEsc(d.n)+'] '+rfEsc(l.t)+'</span><span class="s">Lv. '+l.ll+' '+rfEsc(l.ln)+'</span></span><span>\u{1F465} '+l.n+'/'+l.mx+'</span><span class="ps '+(low?'no':'ok')+'">'+l.ps.toLocaleString()+'</span><span title="'+RF_PRIV[l.pv]+'">'+(l.pv?'\u{1F512}':'<span style="opacity:.35">\u{1F513}</span>')+'</span></button>'});
    s+='</div><div class="rffoot"><div class="rfst">'+(RF.inRun?'<span style="color:#ff9a6a">You are inside a run.</span>':ps<d.ps?'<span style="color:#ff7a7a">Your PS is too low for this '+(d.dg?'dungeon':'rift')+'.</span>':rfTk(d)<1?'<span style="color:#ff7a7a">No '+rfTkName(d)+' left (refills 00:00 UTC).</span>':'<span>1 '+rfTkName(d)+' is spent when the raid starts.</span>')+'</div><button class="rfb" id="rfNew" type="button"'+(RF.inRun||rfTk(d)<1||ps<d.ps?' disabled':'')+'>Create a Raid</button></div>';
  }else s+='<div class="rfempty">No rifts.</div>';
  return s+'</div>';
}
/* ---- v5_594 TICKET SHOP: coins buy a limited number of extra Rift / Dungeon Tickets per week (price rises with every ticket bought). The SERVER owns price and limit (raidshop.go);
   the coins go out of the character first (like the market) and come back if the server refuses. Players can also trade tickets in the trade window (09_trade_market.js). ---- */
function rfShopRow(k){
  const r=RF.sh&&RF.sh[k],nm=k?'Dungeon Ticket':'Rift Ticket',have=k?RF.dk:RF.tk;
  if(!r)return '<div class="rfbox"><b>'+nm+'</b><span class="lb">Loading\u2026</span></div>';
  const b=r[0]|0,mx=r[1]|0,pr=r[2]|0,ask=RF.shopAsk===k,left=mx-b;
  const why=!pr?'Sold out this week':P.coins<pr?'Not enough coins':have>=99?'You hold the maximum (99)':'';
  const dis=!!(why||RF.shopPend);
  return '<div class="rfbox"><div class="rfrow2"><b style="font-size:15px">'+nm+'</b><span style="color:#9fb0c8">you have <b style="color:#e8e0ca">'+have+'</b></span></div>'
   +'<div class="rfrow2"><span style="color:#9fb0c8">Bought this week <b style="color:#e8e0ca">'+b+'/'+mx+'</b>'+(left>0?' \u00b7 next price':'')+'</span>'+(pr?'<b style="color:#ffc43d">'+pr.toLocaleString()+' coins</b>':'')+'</div>'
   +'<div class="rfrow2"><span style="font-size:11.5px;color:#ff9a6a">'+rfEsc(why)+'</span><button type="button" class="rfb go" data-shop="'+k+'"'+(dis?' disabled':'')+'>'+(RF.shopPend&&RF.shopPend.k===k?'Buying\u2026':ask?'Tap again to buy':'Buy 1')+'</button></div></div>';
}
function rfShopHtml(){
  const r=RF.sh&&RF.sh[0],d=RF.sh&&RF.sh[1];
  return '<div class="rfform"><div class="rfbox"><div class="lb">Ticket Shop</div><span style="font-size:12px;color:#b9c6dc">Extra Raid Tickets for coins, a few each week. Every ticket you buy makes the next one more expensive. The limits start again every Monday 00:00 UTC; your daily tickets are not affected.</span><div class="rfrow2"><span style="color:#9fb0c8">Your coins</span><b style="color:#ffc43d">'+(P.coins|0).toLocaleString()+'</b></div></div>'
   +rfShopRow(0)+rfShopRow(1)
   +'<div class="rfbox"><div class="lb">Trade tickets</div><span style="font-size:12px;color:#b9c6dc">Tickets can be traded like coins: stand next to a player, tap them and choose Trade (or type /trade name), then add tickets to your offer.'
   +(r&&d?' By trade you can still receive <b>'+Math.max(0,(r[4]|0)-(r[3]|0))+' Rift</b> and <b>'+Math.max(0,(d[4]|0)-(d[3]|0))+' Dungeon</b> Tickets this week.':'')+'</span></div>'
   +'<div class="rfrow2"><button class="rfb" id="rfShopBack" type="button" style="flex:1">Back</button></div></div>';
}
function rfShopBuy(k){
  if(RF.shopPend)return;
  const r=RF.sh&&RF.sh[k];if(!r)return;const pr=r[2]|0;
  if(!pr||P.coins<pr||(k?RF.dk:RF.tk)>=99)return;
  if(!(NET.on&&NET.joined)){rfToast('Not connected to the server');return}
  if(RF.shopAsk!==k){RF.shopAsk=k;rfRender(1);setTimeout(()=>{if(RF.shopAsk===k){RF.shopAsk=null;rfRender(1)}},3000);return} /* two taps: the prices are high */
  RF.shopAsk=null;
  const pd={k:k,price:pr,b:r[0]|0};RF.shopPend=pd;RF.shopChk=false;
  P.coins-=pr;save();
  netSend({t:'rift',m:'shop',tx:k?'d':'r',i:pr});
  setTimeout(()=>{if(RF.shopPend===pd){RF.shopChk=true;netSend({t:'rift',m:'list'})}},8000); /* no answer: ask the list, rfShopSettle() sees whether the server paid */
  rfRender(1);
}
function rfShopSettle(){ /* only for a purchase that got no answer (RF.shopChk): the list was asked AFTER it, so the server has handled it. Bought count up = paid, unchanged = never arrived -> refund */
  const pd=RF.shopPend;if(!pd||!RF.shopChk)return;
  RF.shopPend=null;RF.shopChk=false;
  const r=RF.sh&&RF.sh[pd.k];
  if(r&&(r[0]|0)<=pd.b){P.coins=Math.min(2000000000,P.coins+pd.price);save();say('Ticket shop: the purchase never arrived. Your coins were returned.','#ffc43d',7000)}
  else say('Ticket shop: your purchase went through.','#c9a0ff',6000);
}
function rfPwHtml(){
  const w=RF_UI.firstChild,l=RF.pwFor;if(!l)return;
  const e=document.createElement('div');e.className='rfpw';
  e.innerHTML='<div><b>'+rfEsc(l.t)+'</b><span style="font-size:12px;color:#9fb0c8">This raid is Private. Enter the password.</span><div class="rfseg"><input type="password" id="rfPwIn" maxlength="12" placeholder="Password" autocomplete="off"><button class="rfb go" id="rfPwGo" type="button">Join</button></div><button class="rfb" id="rfPwNo" type="button">Cancel</button></div>';
  w.appendChild(e);
  const go=()=>{const v=$('rfPwIn').value;if(!v)return;const lb=RF.pwFor;RF.pwFor=null;e.remove();netSend({t:'rift',m:'join',i:lb.id,name:v})};
  $('rfPwGo').addEventListener('click',go);$('rfPwIn').addEventListener('keydown',ev=>{if(ev.key==='Enter')go()});
  $('rfPwNo').addEventListener('click',()=>{RF.pwFor=null;e.remove()});
  setTimeout(()=>{try{$('rfPwIn').focus()}catch(_){}},30);
}
function rfCreateHtml(ps,d){
  const c=RF.cr,mine=Math.max(d.ps,ps);
  return '<div class="rfform"><div class="rfbox"><div class="lb">'+(d.dg?'Dungeon':'Rift')+'</div><b style="font-size:15px">'+rfEsc(d.n)+' <span style="font-weight:500;color:#9fb0c8;font-size:12px">Boss Lv.'+d.lv+'</span></b></div>'
   +'<div class="rfbox"><label for="rfTx">Raid Introduction</label><input type="text" id="rfTx" maxlength="28" value="'+rfEsc(c.tx)+'"></div>'
   +'<div class="rfbox"><div class="lb">Privacy Settings</div><div class="rfseg"><div class="sg">'+RF_PRIV.map((n,i)=>'<button type="button" data-pv="'+i+'" class="'+(c.pv===i?'on':'')+'">'+n+'</button>').join('')+'</div><input type="text" id="rfPw" maxlength="12" placeholder="'+(c.pv===1?'Password':c.pv===2?'Clan mates only':'Anyone can join')+'" value="'+rfEsc(c.pw)+'"'+(c.pv===1?'':' disabled')+'></div></div>'
   +'<div class="rfbox"><label for="rfPs">PS Requirement <span style="color:#7f94b8">(min '+d.ps.toLocaleString()+', max your PS '+ps.toLocaleString()+')</span></label><input type="number" id="rfPs" inputmode="numeric" min="'+d.ps+'" max="'+mine+'" value="'+c.ps+'"></div>'
   +'<div class="rfrow2" style="gap:8px"><button class="rfb" id="rfBack" type="button" style="flex:1">Back</button><button class="rfb go" id="rfMk" type="button" style="flex:2">Create a Raid</button></div></div>';
}
function rfLobbyHtml(ps){
  const L=RF.lob,d=RF.list.find(x=>x.i===L.i)||RF.list[0]||{n:'Rift',lv:0,ps:0,dg:0},lead=L.l===NET.id,me=NET.id;
  let sl='<div class="rfslots'+(L.mx>6?' two':'')+'">';
  for(let i=0;i<L.mx;i++){
    const m=L.m[i];
    if(!m){sl+='<div class="rfslot em pl" data-inv="1" role="button" tabindex="0" title="Invite a player, friend or clan mate"><span class="ic" style="font-size:16px">All</span><span class="nm"><b style="font-weight:500">Any</b></span><span style="font-size:22px;color:#6f86ad">+</span></div>';continue}
    sl+='<div class="rfslot'+(m.id===me?' me':'')+'">'+(m.id===me?'<span class="tag">My Character</span>':'')+'<span class="ic">'+(m.id===L.l?'<span class="cr">\u265b</span>':RF_CLS[m.c]||'')+'</span><span class="nm"><b>'+rfEsc(m.n)+'</b><i>Lv. '+m.lv+' \u00b7 PS '+m.ps.toLocaleString()+'</i></span>'
     +(lead&&m.id!==me?'<button type="button" class="rfb dg kk" data-kick="'+m.id+'">Kick</button>':'')+'</div>';
  }
  sl+='</div>';
  const full=L.m.length>=L.mx;
  return '<div class="rflob">'+sl+'<div class="rfinfo"><div class="rfban"><b>'+rfEsc(L.t)+'</b><span>'+rfEsc(d.n)+' \u00b7 Boss Lv.'+d.lv+' \u00b7 '+RF_PRIV[L.pv]+'</span><span>Required PS <b style="color:#e8e0ca">'+L.ps.toLocaleString()+'</b></span></div>'
   +rfRow(d.dg?'My Dungeon Tickets':'My Rift Tickets',d.dg?RF.dk+'/'+RF.dkMax:RF.tk+'/'+RF.tkMax)
   +(d.dg?rfRow('Weekly Dungeon bonus',RF.wk?'ready: your first Dungeon clear this week':'claimed (new one every Monday, UTC)'):'') /* v5_591 */
   +'<div class="rfrow2"><span>Auto-Start When Party Is Full</span><button type="button" class="rfsw'+(L.au?' on':'')+'" id="rfAuto"'+(lead?'':' disabled')+'><i></i></button></div>'
   +'<div class="lb" style="font-size:12px;color:#9fb0c8">Available Rewards</div>'+rfRwAll(d)
   +'<div style="font-size:11.5px;color:#7f94b8">'+(lead?'Anyone who fits can join without your approval. You can kick players.':'The leader starts the raid when ready.')+'<br>Tap + on an empty slot to invite online players, friends or clan mates.</div>'
   +'<div class="rfacts"><button class="rfb" id="rfLeave" type="button">Leave</button><button class="rfb go" id="rfStart" type="button"'+(lead?'':' disabled')+'>Start'+(lead&&!full?'':'')+'</button></div></div></div>';
}
function rfWire(){
  const b=$('rfBody');
  b.querySelectorAll('[data-pick]').forEach(e=>e.addEventListener('click',()=>rfPick(+e.getAttribute('data-pick'))));
  b.querySelectorAll('[data-join]').forEach(e=>e.addEventListener('click',()=>{const l=RF.lobbies[+e.getAttribute('data-join')];if(l)rfJoin(l)}));
  const nw=$('rfNew');if(nw)nw.addEventListener('click',rfCreateOpen);
  b.querySelectorAll('[data-shop]').forEach(e=>e.addEventListener('click',()=>rfShopBuy(+e.getAttribute('data-shop')))); /* v5_594 */
  const sbk=$('rfShopBack');if(sbk)sbk.addEventListener('click',()=>{RF.view='list';RF.shopAsk=null;rfRender(1)});
  b.querySelectorAll('[data-inv]').forEach(e=>{e.addEventListener('click',rfPkOpen);e.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();rfPkOpen()}})});
  b.querySelectorAll('[data-kick]').forEach(e=>e.addEventListener('click',()=>netSend({t:'rift',m:'kick',i:+e.getAttribute('data-kick')})));
  const lv=$('rfLeave');if(lv)lv.addEventListener('click',()=>netSend({t:'rift',m:'leave'}));
  const sg=$('rfStart');if(sg)sg.addEventListener('click',()=>netSend({t:'rift',m:'start'}));
  const au=$('rfAuto');if(au)au.addEventListener('click',()=>netSend({t:'rift',m:'auto',on:RF.lob&&RF.lob.au?0:1}));
  if(RF.view==='create'){
    const d=RF.list[RF.sel],c=RF.cr,sync=()=>{c.tx=$('rfTx').value;c.pw=$('rfPw').value;c.ps=Math.floor(+$('rfPs').value)||0};
    $('rfTx').addEventListener('input',sync);$('rfPw').addEventListener('input',sync);$('rfPs').addEventListener('input',sync);
    b.querySelectorAll('[data-pv]').forEach(e=>e.addEventListener('click',()=>{sync();c.pv=+e.getAttribute('data-pv');rfRender(1)}));
    $('rfBack').addEventListener('click',()=>{RF.view='list';rfRender(1)});
    $('rfMk').addEventListener('click',()=>{sync();const ps=psVal();
      if(c.pv===1&&!c.pw){rfToast('Type a password for a Private raid');return}
      netSend({t:'rift',m:'create',i:d.i,tx:c.tx,w:c.pv,name:c.pw,ps:Math.min(Math.max(c.ps,d.ps),Math.max(d.ps,ps))})});
  }
}
let rfT=0;
function rfTick(dt){
  rfT+=dt;if(rfT<1)return;rfT=0;
  if(RF.on)rfHud();
  if(RF.rs)rfResTick();
  if(RF.pk.on&&RF_UI&&!RF_UI.hidden&&++rfPkN>=3){rfPkN=0;rfPkAsk()} /* v5_583 the picker refreshes by itself every 3 s */
  if(RF_UI&&!RF_UI.hidden&&RF.view==='list'&&!RF.pwFor&&++rfPoll>=3){rfPoll=0;rfAskLobbies();netSend({t:'rift',m:'list'})} /* the open raids refresh by themselves every 3 s */
}
function rfCmd(tab){ /* v5_586 /rift opens the Rifts, /dungeon the Dungeons */
  if(tab===1&&!RF.got)RF.tab=1; /* the list is not here yet: rfNet picks the best dungeon when it arrives */
  rfOpen();
  if(tab!==undefined&&RF.got&&RF.view==='list')rfTab(tab?1:0);
}

/* ---- result window (v5_574): Success / Failed, clear time, your rewards, Party Rewards (damage of everybody), OK = leave now, otherwise you are moved out when the countdown ends ---- */
const RES_CSS=`#rfRes{position:fixed;inset:0;z-index:60;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));background:radial-gradient(ellipse at 50% 30%,rgba(20,40,80,.92),rgba(3,6,12,.96));color:var(--paper);font:500 13px var(--body);text-align:center;box-sizing:border-box;overflow-y:auto}
#rfRes .bn{width:min(640px,100%);padding:12px 8px;border-top:1px solid #6ea8ff;border-bottom:1px solid #6ea8ff;background:linear-gradient(90deg,transparent,rgba(40,90,180,.55),transparent)}
#rfRes .bn b{display:block;font:400 26px var(--display);letter-spacing:.06em}#rfRes .bn span{font-size:17px;color:#cfe0ff}#rfRes .bn.bad b{color:#ff9a6a}
#rfRes h3{margin:2px 0 0;font:600 19px var(--body);color:#5aa0e0}
#rfRes .st{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 16px;font-size:12.5px;color:#cfd8e8}#rfRes .st b{color:#7fe08c}
#rfRes .gr{width:min(640px,100%);flex:1 1 auto;min-height:60px;max-height:42vh;overflow-y:auto;display:flex;flex-wrap:wrap;gap:6px;justify-content:center;align-content:flex-start;padding:8px 0;border-top:1px solid rgba(110,168,255,.25);border-bottom:1px solid rgba(110,168,255,.25)}
#rfRes .it{min-width:84px;padding:7px 10px;border-radius:8px;border:1px solid #3a5586;background:linear-gradient(180deg,#1a2a4a,#101a30);display:flex;flex-direction:column;gap:1px}
#rfRes .it i{font-style:normal;font-size:11px;color:#9fb0c8}#rfRes .it b{font-size:15px}#rfRes .it.gear{border-color:#d9b24a}
#rfRes .pt{width:min(640px,100%);display:flex;flex-direction:column;gap:3px;text-align:left}
#rfRes .pt{max-height:50vh;overflow-y:auto;-webkit-overflow-scrolling:touch}
#rfRes .pt .pp{display:flex;flex-direction:column;gap:4px;padding:5px 8px;border-radius:6px;background:rgba(20,32,60,.7);font-size:12.5px;flex:0 0 auto}#rfRes .pt .pp.me{outline:1px solid #6ea8ff}
#rfRes .pt .pl{display:grid;grid-template-columns:26px 1fr auto auto;gap:8px}
#rfRes .pt .bd{font-style:normal;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;margin-left:4px;vertical-align:1px}#rfRes .pt .bd.top{background:#6b5420;color:#ffd98a}#rfRes .pt .bd.lh{background:#7a2d2d;color:#ffb0a0}
#rfRes .pt .nr{font-size:11px;color:#7f94b8}
#rfRes .rwis{display:flex;flex-wrap:wrap;gap:4px}
#rfRes .rwi{position:relative;width:34px;height:34px;border-radius:6px;border:2px solid #3a5586;background:linear-gradient(180deg,#1a2a4a,#101a30);box-sizing:border-box;padding:3px}
#rfRes .rwi svg{width:100%;height:100%;display:block}
#rfRes .rwi b{position:absolute;right:1px;bottom:0;padding:0 3px;border-radius:5px;background:rgba(0,0,0,.72);font:700 9.5px var(--body);color:#fff;line-height:13px}
#rfRes .cd{font-size:12.5px;color:#cfd8e8}#rfRes .cd b{color:#fff}
#rfRes .bt{display:flex;gap:10px;width:min(560px,100%)}
#rfRes .bt button{flex:1;min-height:42px;padding:8px 10px;border-radius:999px;font:600 15px var(--body);color:var(--paper);cursor:pointer;border:1px solid #4b9fd0;background:linear-gradient(180deg,#1d3c5e,#10243c)}#rfRes .bt button.ok{border-color:#d9b24a;color:#ffd98a;background:linear-gradient(180deg,#4a3418,#2a1c0c)}
@media (orientation:landscape) and (max-height:520px){#rfRes{gap:4px;padding-top:4px;padding-bottom:4px}#rfRes .bn{padding:4px}#rfRes .bn b{font-size:20px}#rfRes .bn span{font-size:14px}#rfRes h3{font-size:15px}#rfRes .gr{max-height:34vh;padding:4px 0}#rfRes .it{padding:4px 8px}#rfRes .bt button{min-height:34px;font-size:13px}}`;
const rfFmtT=s=>Math.floor(s/60)+'min '+String(s%60).padStart(2,'0')+'sec';
function rfResClose(){const e=$('rfRes');if(e)e.remove()}
function rfResult(){
  const R=RF.rs;if(!R)return;
  rfClose();
  let e=$('rfRes');
  if(!e){
    if(!$('rfResCss')){const st=document.createElement('style');st.id='rfResCss';st.textContent=RES_CSS;document.head.appendChild(st)}
    e=document.createElement('div');e.id='rfRes';document.body.appendChild(e);
  }
  const rw=RF.rw,r=rw&&rw.r,chips=[];
  if(r){
    if(r.c)chips.push(['Coins','+'+r.c.toLocaleString()]);if(r.o)chips.push(['Ore','+'+r.o.toLocaleString()]);if(r.p)chips.push(['Potions','x'+r.p]);
    if(r.tp)chips.push(['Home Scrolls','x'+r.tp]);if(r.e)chips.push(['Pet Eggs','x'+r.e]);const gn=(r.g>=0?1:0)+(r.gl?r.gl.length:0);if(gn)chips.push(['Gear',gn+' piece'+(gn>1?'s':''),1]);
  }
  const me=NET.name,mine=R.pt.find(x=>x.n===me);
  let body='';
  if(R.tab===1){
    body='<div class="pt">'+(R.pt.length?R.pt.map(x=>'<div class="pp'+(x.n===me?' me':'')+'"><div class="pl"><span>#'+x.r+'</span><span>'+rfEsc(x.n)+(x.tr?' <em class="bd top">Top '+x.tr+'</em>':'')+(x.lh?' <em class="bd lh">Last hit</em>':'')+'</span><span>'+lbFmt(x.d)+'</span><span>'+x.s+'%</span></div>'+(x.rw?rfRowTiles(x.rw):'<span class="nr">No reward</span>')+'</div>').join(''):'<div class="pp"><div class="pl"><span></span><span>Nobody dealt damage.</span></div></div>')+'</div>';
  }else{
    body='<div class="gr">'+(chips.length?chips.map(c=>'<div class="it'+(c[2]?' gear':'')+'"><i>'+c[0]+'</i><b>'+rfEsc(c[1])+'</b></div>').join(''):'<div style="align-self:center;color:#9fb0c8">'+(R.got?'Reward received.':R.ok?'No reward: you dealt too little damage (under 2% of the total).':'No reward this time.')+'</div>')+'</div>';
  }
  e.innerHTML='<div class="bn'+(R.ok?'':' bad')+'"><b>'+(R.ok?'Success':'Failed')+'</b><span>'+rfEsc(R.n)+'</span></div><h3>'+(R.tab===1?'Party Rewards':'Raid Rewards')+'</h3>'
   +'<div class="st"><span>Clear Time: <b>'+rfFmtT(R.ct)+'</b></span>'+(mine?'<span>Your damage: <b>'+lbFmt(mine.d)+'</b> ('+mine.s+'%)</span>':'')+'</div>'+body
   +'<div class="cd" id="rfCd"></div><div class="bt"><button type="button" id="rfRP">'+(R.tab===1?'My Rewards':'Party Rewards')+'</button><button type="button" class="ok" id="rfRO">OK</button></div>';
  $('rfRP').addEventListener('click',()=>{R.tab=R.tab?0:1;rfResult()});
  $('rfRO').addEventListener('click',()=>{netSend({t:'rift',m:'exit'});$('rfRO').disabled=true});
  rfResTick();
}
function rfResTick(){
  const R=RF.rs,c=$('rfCd');if(!R||!c)return;
  const s=Math.max(0,Math.ceil((R.end-Date.now())/1000));
  c.innerHTML='<b>'+s+'sec</b>, you will be moved to your previous location.';
}
