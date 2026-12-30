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
function eqPack(){const o={};for(const q of GEAR){const g=P.gear[q.k];if(g&&g.g>0){const st={};for(const k in g.st){const v=+g.st[k];if(isFinite(v))st[k]=Math.round(v*100)/100}o[q.k]=g.set>0?[g.g|0,g.r|0,g.lv|0,st,g.set|0]:[g.g|0,g.r|0,g.lv|0,st]}}
  /* v5_733 working socketed gems, so Inspect can show them: gm = {slot: "atk2:2.5,cdb3:4.1"} (older clients ignore it) */
  const gm={};for(const q of GEAR){const a=gemKeysOf(q.k).filter(k=>P.gemS&&P.gemS[k]&&gemOpen(k)).map(k=>P.gemS[k].join(':'));if(a.length)gm[q.k]=a.join()}
  o.gm=gm;o.ps=psVal();const pi=petShare();if(pi){o.pet=pi;if(JSON.stringify(o).length>4000)delete o.pet} /* v5_771 the summoned pet, for View pet (game.go drops eq over 4096 bytes: gear comes first) */
  return o} /* v5_487 5th number = set id (older clients ignore it) */
function eqClean(raw){const o={};if(!raw||typeof raw!=='object')return o;
  for(const q of GEAR){const a=raw[q.k];if(!Array.isArray(a))continue;
    const g=clamp(a[0]|0,1,TIER.length),r=clamp(a[1]|0,0,RAR.length-1),lv=clamp(a[2]|0,0,500),st={};
    if(a[3]&&typeof a[3]==='object')for(const k in a[3]){if(Object.prototype.hasOwnProperty.call(STAT_LBL,k)){const v=+a[3][k];if(isFinite(v))st[k]=v}}
    o[q.k]={g,r,lv,st};if(setOk(a[4]|0)&&r>=2)o[q.k].set=a[4]|0}
  o.pet=petShareClean(raw.pet);o.ps=clamp(Math.floor(+raw.ps)||0,0,999999999);
  o.gm={};for(const q of GEAR){const s=raw.gm&&raw.gm[q.k];if(typeof s!=='string')continue;
    const a=s.split(',').slice(0,3).map(x=>x.split(':')).filter(x=>gemOk(x[0])&&gemFits(q.k,x[0])).map(x=>[x[0],gemFix(+x[0].slice(-1),x[1],false)]);if(a.length)o.gm[q.k]=a}
  return o}
function mkPeer(i){
  return {isPl:true,eq:eqClean(i.eq),id:i.id,name:String(i.n||'?').slice(0,16),sk:i.sk|0,lvl:clamp(i.lv|0,1,MAXLV),wlv:i.wl|0,alv:i.al|0,mh:Math.max(1,i.mh|0),hp:Math.max(1,i.mh|0),
    x:+i.x||C,y:+i.y||C,tx:+i.x||C,ty:+i.y||C,face:0,dir:1,mvAmt:0,anim:0,swing:0,hurt:0,bfT:0,sh:0,dead:0,r:14,mine:0,pvp:false,pm:0,pet:petKeyClean(i.pt),pf:null,seen:performance.now()};
}
function netInfo(force){
  if(!NET.joined)return;
  const o={t:'i',cl:P.cls,sk:SKW(),lv:P.lvl,wl:P.wlv,al:P.alv,mh:maxHp(),ps:psVal(),df:defVal(),sim:[evaVal(),cevVal(),cdrVal(),pdrVal()],eq:eqPack(),pt:P.pet||''},k=JSON.stringify(o);
  if(!force&&k===NET.infoKey)return;
  NET.infoKey=k;netSend(o);
}
function netJoin(){
  NET.joined=true;NET.infoKey='';CL.hc=''; /* v5_562 ask for the clan chat history again after a reconnect */
  netSend({t:'join',token:AUTH.token,sid:SID,name:NET.name,w:curWorld,cl:P.cls,sk:SKW(),lv:P.lvl,wl:P.wlv,al:P.alv,mh:maxHp(),ps:psVal(),df:defVal()});
  netSend({t:'pvpm',on:PVPLVL}); /* v5_158 tell the server my PvP mode */
  qbSend(true); /* v5_559 and which quest boss I need */
}
function setNetStatus(){
  const s=$('netStat');if(!s)return;
  if(NET.on){const on=Math.max(NET.online|0,NET.joined?1:0);s.textContent='Online \u00b7 '+on+' adventurer'+(on===1?'':'s')+' in the world';s.style.color='#34e6a4'}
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
    setParty([]);pinvHide();RF.on=false;rfHud(); /* v5_573 */
    if(P.xfer){NET.pendingEnter=-1;xferHide(true)} /* v5_341 */
    if(MP){ /* v5_386 NO SOLO MODE: the game is PAUSED (netFrozen + the 'Reconnecting' wall) instead of rebuilding a local world; the server's 'world' message resumes it */
      MP=false;NET.lost=true;NET.peers.clear();
      P.mv=null;P.target=null;P.task=null;P.mine=0;try{stopMine()}catch(e){}P.pvpT=0;
      say('Connection lost \u2014 reconnecting\u2026','#ff4b38');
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
    if(P.pet&&P.pf&&(P.mnt||(P.mk||0)>.01||(ppTick^=1))){   /* v5_551 while riding (and while getting off) the pet message goes out on EVERY tick, so the rider never drops off other players' screens between two messages */const f=P.pf,fg=!inTown()&&P.dead<=0&&(combatT>0||time-petFightAt<4);   /* v5_353 PET SYNC: where my pet really is (+ its attack counter / fight flag / facing in 'yw': NOT 'w', the server parses a top-level "w" as an int and drops the whole message on a fractional one), relayed to nearby players as a cosmetic fx message */
      fxs({k:'pp',x:+f.x.toFixed(1),y:+f.y.toFixed(1),n:petAtkN&1023,f:fg?1:0,rd:P.mnt?1:0,yw:f.yaw===undefined?undefined:+f.yaw.toFixed(2)})}   /* v5_515 rd = I am riding this pet (v5_552: was 'm', but the server reads a top-level "m" as the chat TEXT string, so every 'pp' message with a number there was dropped whole) */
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
const PARTY={m:[],ids:new Set(),key:'',lead:0,k:0}; /* v5_572 k: 0 = Rift party (simple raid, max 5), 1 = Dungeon party (boss raid, max 15); server: party.go */
const partyCap=()=>PARTY.k===1?15:5,partyName=()=>PARTY.k===1?'Dungeon party':'Rift party';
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
  if(c==='invite'){if(!arg){say('Usage: /invite playername [rift|dungeon]  (a Rift party holds 5, a Dungeon party 15; default Rift)','#8d9aa2');return}
    const km=/^(.*\S)\s+(rift|dungeon)$/i.exec(arg); /* v5_572 the type of a NEW party; an existing party keeps its own */
    if(km)netSend({t:'party',m:'invite',name:km[1],tx:km[2].toLowerCase()});else partySend('invite',arg)}
  else if(c==='ptype'){if(!/^(rift|dungeon)$/i.test(arg||'')){say('Usage: /ptype rift (up to 5 players) or /ptype dungeon (up to 15 players)  \u00b7 leader only','#8d9aa2');return}netSend({t:'party',m:'type',tx:arg.toLowerCase()})}
  else if(c==='accept'||c==='decline'||c==='leave'||c==='disband'){if((c==='accept'||c==='decline')&&rfInvAnswer(c==='accept'))return;partySend(c);if(c==='accept'||c==='decline')pinvHide()}
  else if(c==='kick'||c==='leader'||c==='promote'){if(!arg){say('Usage: /'+c+' playername','#8d9aa2');return}partySend(c==='promote'?'leader':c,arg)}
  else if((c==='p'||c==='party')&&arg){if(!PARTY.m.length){say('You are not in a party.','#8d9aa2');return}netSend({t:'party',m:'chat',tx:arg})}
  else say('Party: /invite name [rift|dungeon] \u00b7 /accept \u00b7 /decline \u00b7 /leave \u00b7 /p message (party chat)'+(isLeader()?' \u00b7 /ptype rift|dungeon \u00b7 /kick name \u00b7 /leader name \u00b7 /disband':''),'#ffc43d',9000);
}
function pinvHide(){if(pinvTimer){clearTimeout(pinvTimer);pinvTimer=0}$('pinv').hidden=true;RF.inv=null}
function pinvShow(name,secs,kind){
  pinvHide();
  $('pinvT').innerHTML='<b></b> invited you to a '+(kind===1?'Dungeon (15 players)':'Rift (5 players)')+' party.';$('pinvT').firstChild.textContent=String(name);
  $('pinv').hidden=false;pinvTimer=setTimeout(pinvHide,(+secs||30)*1000);
  say(String(name)+' invited you to a '+(kind===1?'Dungeon (up to 15 players)':'Rift (up to 5 players)')+' party. Type /accept or /decline.','#ffc43d',10000);
}
function setParty(list,lead,kind){
  const was=PARTY.m.length>1;PARTY.lead=lead|0;PARTY.k=kind===1?1:0;
  PARTY.m=list.map(e=>({id:e[0]|0,n:String(e[1]),lv:e[2]|0,hp:+e[3]||0,mh:Math.max(1,e[4]|0),w:e[5]|0,dead:!!e[6]}));
  if(P.fol){ /* v5_697 follow whoever leads now; it ends only if you have no party or lead it yourself */
    if(PARTY.m.length<2||PARTY.lead===NET.id){P.fol=null;say('Stopped following: no leader to follow.','#8d9aa2')}else P.fol.id=PARTY.lead}
  PARTY.ids=new Set(PARTY.m.map(x=>x.id));
  if(!was&&PARTY.m.length>1&&PUI.hidden){PUI.hidden=false;partyUiSave()} /* a new party shows the window again */
  if(was!==(PARTY.m.length>1)){if(PARTY.m.length<2&&CP.cur==='party')CP.cur='all';cpSched()}
  renderParty();NET.olKey='';
}
function renderParty(){
  const box=$('party'),inP=PARTY.m.length>1,btn=$('bPty'),bn=$('ptyN');
  btn.classList.toggle('on',inP&&!PUI.hidden);bn.style.display=inP?'':'none';if(inP)bn.textContent=PARTY.m.length;
  if(!inP||PUI.hidden){box.hidden=true;box.innerHTML='';PARTY.key='';return}
  const key=PARTY.m.map(x=>x.id+':'+x.n+':'+x.lv+':'+Math.round(x.hp/x.mh*50)+':'+x.w+':'+x.dead).join('|')+'@'+curWorld+'#'+PARTY.lead+'k'+PARTY.k;
  if(key===PARTY.key)return;
  PARTY.key=key;box.hidden=false;box.innerHTML='';
  const h=document.createElement('h4'),t=document.createElement('span'),lv=document.createElement('button'),hd=document.createElement('button'),bt=document.createElement('span');
  t.className='phd';t.title='Drag the window to move it \u00b7 double-click to reset';t.textContent=partyName()+' \u00b7 '+PARTY.m.length+'/'+partyCap();
  lv.type='button';lv.textContent='Leave';lv.title='Leave the party';lv.addEventListener('click',()=>partyCmd('leave'));
  hd.type='button';hd.textContent='\u2715';hd.title='Hide (use the Party button on the left to show it again)';hd.addEventListener('click',()=>partyHide(true));
  const ch=document.createElement('button');ch.type='button';ch.textContent='\u{1F4AC}';ch.title='Party chat';ch.addEventListener('click',()=>{if(cpOpen()&&CP.cur==='party')cpHide();else cpShow('party',!PHONE)});
  bt.className='pbt';
  if(isLeader()){const ty=document.createElement('button');ty.type='button';ty.textContent=PARTY.k===1?'Rift':'Dungeon';ty.title=PARTY.k===1?'Make this a Rift party (up to 5 players)':'Make this a Dungeon party (up to 15 players)';ty.addEventListener('click',()=>partyCmd('ptype',PARTY.k===1?'rift':'dungeon'));bt.appendChild(ty)} /* v5_572 */
  bt.appendChild(ch);bt.appendChild(lv);bt.appendChild(hd);h.appendChild(t);h.appendChild(bt);box.appendChild(h);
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
  mk('\u{1F43E} Pet',()=>{const q=pmPeer(x,'view the pet of');if(q)ppOpen(q)});
  /* v5_338 only the party LEADER's row offers Follow, and only to the other members */
  if(x.id===PARTY.lead&&!isLeader()){
    if(P.fol&&P.fol.id===x.id)mk('\u23F9 Stop following',()=>{P.fol=null;say('You stopped following '+x.n+'.','#8d9aa2')});
    else mk('\u{1F463} Follow',()=>{if(P.dead>0)return;const q=pmPeer(x,'follow');if(!q)return;P.sel=null;P.target=null;P.task=null;P.mv=null;stopMine('Auto-mine off.');P.fol={id:x.id,go:true};say('Following '+x.n+'. Tap Stop following on the leader to stop.','#34e6a4')});
  }
  m.style.display='flex';
  const hr=hud.getBoundingClientRect(),rr=r.getBoundingClientRect(),w=m.offsetWidth||130,h=m.offsetHeight||120;
  let lx=rr.right-hr.left+6;if(lx+w>hr.width)lx=Math.max(0,rr.left-hr.left-w-6);
  m.style.left=lx+'px';m.style.top=clamp(rr.top-hr.top,0,Math.max(0,hr.height-h))+'px';
}
/* v5_338 FOLLOW THE LEADER: run after the party leader (same world). It starts when you are more than FOL_FAR away and runs until you are within FOL_NEAR; in between your normal
   fighting / auto-hunt rules apply, so you can fight next to the leader. v5_697: only 'Stop following' (or no longer being in a party) ends it.
   Your own actions pause it; it resumes when they are done. */
const FOL_FAR=260,FOL_NEAR=110;
function folStep(dt,speed){
  const f=P.fol;if(!f)return false;
  if(!MP||PARTY.m.length<2||PARTY.lead!==f.id)return false;
  const q=NET.peers.get(f.id);
  if(!q||q.dead)return false; /* leader in another world or down: wait */
  /* v5_697 your own command comes first: joystick (handled by the caller), walking to a spot, mining, a monster you picked, teleporting, opening a chest */
  if(P.tp>0||TRE.op||P.mv||(P.task&&!amine)||(f.man&&P.target===f.man&&!f.man.dead)){f.go=false;return false}
  if(f.wait>0){f.wait-=dt;return false} /* v5_464 could not find a way round an obstacle: rest a few seconds, then try again */
  const d=dist(q.x,q.y,P.x,P.y);
  if(!f.go&&d>FOL_FAR){f.go=true;P.target=null;P.fatk=false;P.task=null;P.mine=0;P.arRun=null}
  if(!f.go)return false;
  /* v5_464 obstacles: moveToward sidesteps buildings / props like click-to-move (kind 'fol'); with no way round, mvGiveUp pauses the follow for a few seconds */
  if(moveToward(q.x,q.y,FOL_NEAR,dt,speed,'fol')){f.go=false;return false}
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
$('pinvY').addEventListener('click',()=>{if(!rfInvAnswer(true))partyCmd('accept')}); /* v5_583 the same panel also carries a raid invite */
$('pinvN').addEventListener('click',()=>{if(!rfInvAnswer(false))partyCmd('decline')});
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
  say('Friends: /friend name (send a request) \u00b7 /friend accept [name] \u00b7 /friend decline [name] \u00b7 /unfriend name \u00b7 /friends (open the window)','#ffc43d',9000);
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
/* v5_775 another player's POWER is the number their own client works out (psVal), shared in eq.ps. 0 = not received / older version. */
const peerPower=q=>(q.eq&&q.eq.ps)||0;
/* v5_663 bonus list of each set another player is wearing, counted from the gear they share (not from your own world unlocks) */
function pgSetBoxes(q){const r={},out=[];
  for(const g of GEAR){const o=q.eq&&q.eq[g.k];if(o&&setOk(o.set|0)){const e=r[o.set]||(r[o.set]={n:0,lv:1e9});e.n++;e.lv=Math.min(e.lv,o.lv|0)}}
  for(const id of Object.keys(r).map(Number).sort((a,b)=>r[b].n-r[a].n||b-a)){const e=r[id],S=SETS[id-1],box=frEl('div','setbox');
    const t=frEl('b','',S.n+' Set ');t.style.color=S.c;box.appendChild(t);box.appendChild(frEl('span','setn',e.n+' / '+SET_COUNTS[SET_COUNTS.length-1]+' worn'));
    for(const L of setLines(id,setPower(e.lv))){const on=e.n>=L.n;box.appendChild(frEl('div','setl'+(on?' on':''),(on?'\u2714 ':'\u25CB ')+L.n+' pieces: '+L.t))}
    out.push(box)}
  return out}
function pgSetLine(q){const r={};for(const g of GEAR){const o=q.eq&&q.eq[g.k];if(o&&setOk(o.set|0))r[o.set]=(r[o.set]||0)+1}
  const a=Object.keys(r).sort((x,y)=>r[y]-r[x]||y-x).map(id=>SETS[id-1].n+' \u00d7'+r[id]);return a.length?' \u00b7 Sets: '+a.join(', '):''}
/* v5_771 VIEW PET: look at another player's summoned pet, like Inspect. The model key comes with every player; level, bond, gear and stats come in eq.pet (older clients send none). */
function petShare(){
  const k=P.pet;if(!k)return null;
  const p=petParse(k),F=PET_FIGHT[p.s],L=petLvOf(k),r=v=>Math.round((+v||0)*100)/100,up=i=>petEqOn(k,i)*PET_EQ[i].k*100;
  const g=PET_GF[p.c]*(p.s===0?PET_CHICKEN_K:1)*petStatMul(L)*petGrowMul(k)*petEqMul(k,1);
  const hit=PET_ATK_PCT[p.s===0?0:p.c]*F.f*(P.cls===4?PET_SUMMONER_K:1)*PET_DMG_K*petAtkMul(L)*petGrowMul(k)*petEqMul(k,0);
  return {k,lv:L,bd:petHearts(k),ev:petEvolved(k)?1:0,hit:r(hit),iv:r(F.iv/(1+petGrStat(k,'aspd')/100)),
    st:(PET_PAIR[p.s]||[]).map(st=>r(PET_STAT_S[st]*g)),
    tb:[petGrStat(k,'atk'),up(0),(petEqMul(k,0)-1)*100,petGrStat(k,'sta'),up(1),(petEqMul(k,1)-1)*100,Math.min(PET_GR_CD_CAP,petGrStat(k,'cd')),up(2),(1-petCdMul(k))*100,petGrStat(k,'aspd'),0,petGrStat(k,'aspd'),petGrStat(k,'xp'),0,petGrStat(k,'xp')].map(r),
    gr:PET_EQ.map((e,i)=>{const it=P.petGr&&P.petGr[k]&&P.petGr[k][i];return it?[it.r|0,it.g|0,it.up|0]:0})};
}
function petShareClean(a){
  if(!a||typeof a!=='object'||!petKeyClean(a.k))return null;
  const n=v=>{v=+v;return isFinite(v)?clamp(v,0,1e6):0},list=(v,len)=>Array.from({length:len},(_,i)=>n(Array.isArray(v)?v[i]:0));
  return {k:a.k,lv:clamp(a.lv|0,1,999),bd:clamp(a.bd|0,0,Math.floor(PET_BD_MAX/PET_BD_STEP)),ev:a.ev?1:0,hit:n(a.hit),iv:n(a.iv),st:list(a.st,(PET_PAIR[petParse(a.k).s]||[]).length),tb:list(a.tb,15),
    gr:PET_EQ.map((e,i)=>{const x=Array.isArray(a.gr)&&a.gr[i];return Array.isArray(x)?[clamp(x[0]|0,0,RAR.length-1),clamp(x[1]|0,0,999),clamp(x[2]|0,0,PET_EQ_MAX)]:0})};
}
const PPW={id:-1,key:''};
function ppClose(){PPW.id=-1;ppRender()}
function ppOpen(t){if(!t||!t.isPl||!NET.peers.has(t.id))return;if(!t.pet){say(t.name+' has no pet summoned.','#8d9aa2');return}PPW.id=t.id;PPW.key='';ppRender()}
function ppRender(){
  const box=$('ppet'),q=PPW.id<0?null:NET.peers.get(PPW.id);
  if(!q){box.hidden=true;box.innerHTML='';PPW.id=-1;PPW.key='';return}
  const k=q.pet,i=k&&q.eq&&q.eq.pet&&q.eq.pet.k===k?q.eq.pet:null,key=q.id+'|'+k+'|'+JSON.stringify(i);
  if(key===PPW.key&&!box.hidden)return;PPW.key=key;
  const scroll=box.scrollTop;box.hidden=false;box.innerHTML='';
  const h=frEl('h4'),x=frBtn('\u2715','','Close',ppClose);x.className='';h.appendChild(frEl('span','',q.name+'\u2019s pet'));h.appendChild(x);box.appendChild(h);
  if(!k){box.appendChild(frEl('div','ppn','No pet is summoned right now.'));return}
  const p=petParse(k);
  const nm=frEl('div','ppname',petName(p.s,p.c)+(i&&i.ev?' \u2605 Evolved':''));nm.style.color=petCol(p.s,p.c);box.appendChild(nm);
  if(!i){box.appendChild(frEl('div','ppn','Level, gear and stats are not available. This player may be on an older version.'));return}
  box.appendChild(frEl('div','ppn','Level '+i.lv+' / '+PET_LV_CAP[p.c]));
  const ch=frEl('div','ppch'),lbl={atk:'ATK',hp:'HP',def:'DEF',acc:'accuracy',eva:'evasion'},d=v=>Math.round(v*10)/10,max=Math.floor(PET_BD_MAX/PET_BD_STEP);box.appendChild(ch);
  ch.appendChild(frEl('span','','Bond '+'\u2665'.repeat(i.bd)+'\u2661'.repeat(max-i.bd)));
  (PET_PAIR[p.s]||[]).forEach((st,n)=>ch.appendChild(frEl('span','','+'+d(i.st[n])+(PET_FLAT[st]&&st!=='eva'?'':'%')+' '+lbl[st])));
  ch.appendChild(frEl('span','','Hits '+d(i.hit)+'% ATK / '+i.iv+' s'));
  if(petMountable(p.s,p.c))ch.appendChild(frEl('span','','Ride +'+Math.round((mountSpdFor(p.s,p.c)-1)*100)+'% speed'));
  const tb=frEl('div','pptb');box.appendChild(tb);
  for(const c of ['','Gear','Upg.','All'])tb.appendChild(frEl('b','',c));
  ['Attack','Stats','Cooldown','Speed','Pet EXP'].forEach((n,r)=>{tb.appendChild(frEl('span','',n));for(let c=0;c<3;c++){const v=i.tb[r*3+c];tb.appendChild(frEl('span',c===2?'all':'',v?(r===2?'-':'+')+d(v)+'%':'\u2013'))}});
  box.appendChild(frEl('div','pph','Pet gear'));
  PET_EQ.forEach((e,n)=>{const g=i.gr[n],row=frEl('div','ppk',g?RAR[g[0]].n+' Pet '+e.n+' (G'+g[1]+')'+(g[2]?' +'+g[2]:''):e.n+': empty');if(g)row.style.color=RAR[g[0]].c;box.appendChild(row)});
  const sks=PET_SK[p.s]||[];
  if(sks.length){box.appendChild(frEl('div','pph','Skills'));
    for(const sk of sks){const got=i.lv>=sk.lv,row=frEl('div','ppk'+(got?'':' lock')),b=frEl('b','',sk.n+' ');b.style.color=sk.col;row.append(b,frEl('span','',petSkDesc(sk,p.c)));box.appendChild(row)}}
  box.scrollTop=scroll;
}
makeDrag($('ppet'),'h4');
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
    if(o.set>0&&setOk(o.set)){const c=SETS[o.set-1].c,sg=frEl('span','stg','SET '+o.set);sg.style.background=c;s.appendChild(sg);s.classList.add('isset');s.style.setProperty('--setc',c)}
    const t=frEl('div','pgt'),nm=frEl('div','pgn'),a=frEl('span','',o.name);if(o.col)a.style.color=o.col;nm.appendChild(a);
    if(o.ic)nm.appendChild(frEl('span','pgl','+'+o.lv));t.appendChild(nm);
    t.appendChild(frEl('div','pgr',o.sub));
    if(o.stats&&o.stats.length){const ul=frEl('ul','pgst');for(const z of o.stats)ul.appendChild(frEl('li','',z));t.appendChild(ul)}
    if(o.gems){const w=frEl('div','pggm');for(const [c,v] of o.gems){const z=frEl('span','pgg '+(gemCls(c)||'rare')),ic=frEl('i');ic.innerHTML=gemIcon(c);z.title=gemName(c);z.appendChild(ic);z.appendChild(document.createTextNode('+'+v+'% '+GEMS[c.slice(0,-1)]));w.appendChild(z)}t.appendChild(w)}
    d.appendChild(t);body.appendChild(d)};
  for(const k of PG_ORDER){
    const g=GEAR.find(z=>z.k===k),o=q.eq&&q.eq[k],gems=q.eq&&q.eq.gm&&q.eq.gm[k];
    if(o){n++;add({ic:ICONS[k](RAR[o.r].c),cls:RAR[o.r].cls||'rare',name:gearName(g,o),lv:o.lv,col:RAR[o.r].c,sub:RAR[o.r].n+' \u00b7 Grade '+o.g+' \u00b7 '+g.n,set:o.set|0,stats:pgStats(o.st,o.lv,g,o.g),gems})}
    else if(k==='wpn'&&q.wlv>0){n++;add({ic:ICONS.blade('#ffc43d'),cls:'epic',name:'Primary Weapon (Blade)',gems,lv:q.wlv,col:'#ffc43d',sub:'Starting blade \u00b7 forge level +'+q.wlv,stats:corePctArr(GQ.wpn,forgeFrac(q.wlv),q.wlv)})}
    else if(k==='robe'&&q.alv>0){n++;add({ic:ICONS.robe('#ffc43d'),cls:'epic',name:'Robe',gems,lv:q.alv,col:'#ffc43d',sub:'Starting robe \u00b7 forge level +'+q.alv,stats:corePctArr(GQ.robe,forgeFrac(q.alv),q.alv)})}
    else add({slotLetter:g.ic,name:g.n,sub:'Empty',gems});
  }
  body.append(...pgSetBoxes(q));
  if(q.pet){const b=frBtn('\u{1F43E} View pet','','See the summoned pet',()=>ppOpen(q));b.className='btn ppbtn';box.insertBefore(b,body)}
  pw.textContent='\u26A1 Power '+(peerPower(q)?peerPower(q).toLocaleString():'?');
  sub.textContent='Lv. '+q.lvl+(cls?' \u00b7 '+cls.n:'')+' \u00b7 HP '+q.mh.toLocaleString()+' \u00b7 '+n+'/'+PG_ORDER.length+' equipped'+pgSetLine(q);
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
    ['HP',m.dummy&&!m.copy?'Endless':Math.max(0,Math.ceil(m.hp)).toLocaleString()+' / '+m.maxhp.toLocaleString()],['ATK',Math.round(m.atk*MON_ATK_MUL).toLocaleString()],
    ['Hits you for',m.copy?'Does not fight back':'~'+hitDmg.toLocaleString()+' (x'+gap.toFixed(2)+' level gap)'],['DEF',effMonDef(m).toLocaleString()],['Your hit chance',(m.copy?Math.round((1-dummyDuelStats(DUMMY_COPY).dodge)*100):hc)+'%'],['EXP',m.exp.toLocaleString()]];
  const key=m.name+'|'+rows.map(r=>r[1]).join('|');
  if(key===MG.key&&!b.hidden)return;MG.key=key;b.hidden=false;b.innerHTML='';
  const h=frEl('h4'),x=frBtn('\u2715','','Close',mgClose);x.className='';h.appendChild(frEl('span','',m.name));h.appendChild(x);b.appendChild(h);
  for(const r of rows){const d=frEl('div','mr');d.appendChild(frEl('span','',r[0]));d.appendChild(frEl('span','',r[1]));b.appendChild(d)}
}
makeDrag($('mgear'),'h4');
/* action bar under the target frame when a PLAYER is selected (phone has no right click); v5_732 hidden while you are duelling */
let tgActKey='';
function tgActRender(t){
  const box=$('tgAct');
  if(!t||DUEL||pvpFight()){if(tgActKey){tgActKey='';box.classList.remove('on');box.innerHTML=''}return}
  const inP=PARTY.ids.has(t.id),isF=frIs(t.name),sent=FR.out.some(n=>n.toLowerCase()===t.name.toLowerCase());
  const canCl=!!CL.c&&!clIs(t.name)&&!CL.out.some(n=>n.toLowerCase()===t.name.toLowerCase());
  const key=[t.id,inP,isF,sent,canCl,PARTY.m.length,PVPLVL,inTown(),!!t.pet].join('|');
  if(key===tgActKey)return;
  tgActKey=key;box.innerHTML='';box.classList.add('on');
  const mk=(txt,cls,fn)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.textContent=txt;b.addEventListener('click',e=>{e.stopPropagation();fn()});b.addEventListener('pointerdown',e=>e.stopPropagation());box.appendChild(b)};
  mk('\u{1F50D} Inspect','',()=>pgOpen(t));
  if(t.pet)mk('\u{1F43E} Pet','',()=>ppOpen(t));
  if(!inP)mk('\u2694 Attack','atk',()=>startPvp(t));
  if(MP)mk('\u{1F93A} Duel','',()=>netSend({t:'chat',m:'/duel '+t.name})); /* challenges, or accepts their challenge (duel.go) */
  if(MP)mk('\u{1F4CB} Record','',()=>netSend({t:'chat',m:'/duel record '+t.name})); /* v5_647 */
  if(!inP&&PARTY.m.length<partyCap())mk('\uFF0B Party','',()=>partyCmd('invite',t.name));
  if(!isF&&!sent)mk('\u2665 Friend','',()=>frCmd('friend',t.name));
  if(canCl)mk('\u{1F3F0} Clan','',()=>clCmd('invite '+t.name)); /* v5_493 */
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
    if(f.on&&PARTY.m.length<partyCap()&&!PARTY.m.some(x=>x.n===f.n))r.appendChild(frBtn('+','sm','Invite '+f.n+' to your party',()=>partyCmd('invite',f.n)));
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
/* ---------- v5_493 clan: a copy of the friends window (clans.go). Chat: /clan create name · /clan playername (invite) · /clan accept [name] · /clan decline [name] · /clan cancel name · /clan role name officer|member|new (leader only) · /clan leave · /clan (open the window) ---------- */
const CL={c:'',r:0,f:[],inn:[],out:[],mj:false,mp:0,rq:[],my:[],open:false,timer:0,key:'',pend:'',invT:0}; /* v5_509 mj = manual approve, rq = join requests waiting [{n,lv}] (Leader / Officer only), my = clans you asked to join */
/* v5_494 positions: 3 Leader, 2 Officer, 1 Member, 0 New Member. Only the Leader can change them (for now). */
const CL_RK=['New Member','Member','Officer','Leader'],CL_RKS=['New Members','Members','Officers','Leader'];
function clRole(name,role){netSend({t:'clan',m:'role',name:name,tx:role})}
function clKick(name){if(confirm('Remove '+name+' from the clan '+CL.c+'?'))netSend({t:'clan',m:'kick',name:name})} /* v5_502 Leader only (the server checks) */
function clSend(m,name){netSend(name===undefined||name===''?{t:'clan',m:m}:{t:'clan',m:m,name:name})}
const clIs=n=>CL.f.some(x=>x.n.toLowerCase()===String(n).toLowerCase());
function clCmd(arg){
  if(!(NET.on&&NET.joined)){say('Clans need the multiplayer server.','#8d9aa2');return}
  arg=(arg||'').trim();
  if(!arg){cuOpen(true);return} /* v5_506 the old clan window is gone: no argument opens the Clan Info window */
  const sub=arg.match(/^(create|add|invite|accept|decline|deny|cancel|leave|list|role|kick|mode|ps|minps|approve|reject|war)(?:\s+(.*))?$/i);
  if(sub){
    const a=sub[1].toLowerCase(),n=(sub[2]||'').trim().replace(/^"(.*)"$/,'$1');
    if(a==='list'){lsOpen(true);return} /* v5_506 /clan list = the Clan List window */
    if(a==='role'){const rm=n.match(/^(.*?\S)\s+(officer|member|new member|newmember|new)$/i);if(!rm){say('Usage: /clan role playername officer|member|new','#8d9aa2');return}clRole(rm[1].replace(/^"(.*)"$/,'$1'),rm[2].toLowerCase().replace(/\s+/g,''));return}
    if(a==='kick'){if(!n){say('Usage: /clan kick playername','#8d9aa2');return}clKick(n);return}
    if(a==='mode'){const mv=n.toLowerCase();if(mv!=='auto'&&mv!=='manual'){say('Usage: /clan mode auto|manual','#8d9aa2');return}netSend({t:'clan',m:'mode',tx:mv});return} /* v5_509 Leader only (the server checks) */
    if(a==='ps'||a==='minps'){const pv=n.replace(/[,\s]/g,'').toLowerCase();if(!/^(\d{1,9}|off|none)$/.test(pv)){say('Usage: /clan ps number  (the PS a player needs to join, 0 = no requirement)','#8d9aa2');return}netSend({t:'clan',m:'minps',tx:pv});return} /* v5_510 Leader only (the server checks) */
    if(a==='approve'||a==='reject'){if(!n){say('Usage: /clan '+a+' playername','#8d9aa2');return}clSend(a,n);return} /* v5_509 Leader / Officer */
    if(a==='war'){if(!n){cuOpen(true);cuTab('War');return}cwDeclare(n);return} /* v5_557 Leader only (the server checks) */
    if(a==='leave'){if(CL.c&&!confirm('Leave the clan '+CL.c+'?'))return;clSend('leave');return}
    if(a==='create'){if(!n){say('Usage: /clan create clanname','#8d9aa2');return}clSend('create',n);return}
    if(a==='add'||a==='invite'){if(!n){say('Usage: /clan playername','#8d9aa2');return}clSend('add',n);return}
    clSend(a==='deny'?'decline':a,n);if(a==='accept'||a==='decline'||a==='deny')clinvHide();return}
  clSend('add',arg.replace(/^"(.*)"$/,'$1'));
}
function clinvHide(){if(CL.invT){clearTimeout(CL.invT);CL.invT=0}$('clinv').hidden=true}
function clinvShow(name,from){
  clinvHide();CL.pend=String(name);
  $('clinvT').innerHTML='<b></b> invited you to the clan <b></b>.';$('clinvT').children[0].textContent=String(from||'Someone');$('clinvT').children[1].textContent=CL.pend;
  $('clinv').hidden=false;CL.invT=setTimeout(clinvHide,25000);
}
$('clinvY').addEventListener('click',()=>{clSend('accept',CL.pend);clinvHide()});
$('clinvN').addEventListener('click',()=>{clSend('decline',CL.pend);clinvHide()});
function setClan(m){
  CL.c=String(m.c||'');CL.r=Math.max(0,Math.min(3,m.r|0));
  CL.f=(m.f||[]).map(e=>({n:String(e[0]),on:!!e[1],lv:e[2]|0,w:e[3]|0,k:Math.max(0,Math.min(3,e[4]===undefined?1:e[4]|0)),s:+e[5]||0})); /* v5_499 s = last seen (unix) */
  CL.inn=(m.in||[]).map(String);CL.out=(m.o||[]).map(String);
  CL.mj=!!m.mj;CL.mp=Math.max(0,+m.mp||0);CL.rq=(m.rq||[]).map(e=>({n:String(e[0]),lv:e[1]|0,ps:+e[2]||0}));CL.my=(m.my||[]).map(String); /* v5_509 */
  const bn=$('clN');bn.style.display=CL.inn.length?'':'none';bn.textContent=CL.inn.length;
  if(!CL.inn.some(n=>n===CL.pend))clinvHide();
  if(CL.c&&CL.c!==CL.hc){CL.hc=CL.c;netSend({t:'clan',m:'chist'})} /* v5_562 load the clan chat history once per clan */
  if(!CL.c){CL.hc='';if(CP.cur==='clan')CP.cur='all'}
  NET.olKey='';cuMembers();if(typeof lsRender==='function'&&LS&&!LS.box.hidden)lsRender(); /* v5_499 / v5_507 */
}
$('bCl').addEventListener('click',()=>{if(!(NET.on&&NET.joined)){say('Clans need the multiplayer server.','#8d9aa2');return}cuOpen(true)});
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
      if(entering)arriveWorld(m.w,m.mons,m.strip);else buildWorld(m.w,m.mons,m.strip);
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
    case 'k':{const o=monAt(m.i);if(o)rewardKill(o,m.l===0,!!m.tw);break}  /* l:0 = you hit this boss but someone else landed the last hit */
    case 'bs':{ /* boss wave: [id,x,y,bossIdx,maxHp,def,radius,hp,dead,level] */
      if(!MP)break;const out=[];
      for(const e of (m.b||[])){
        const b=BOSSES[e[3]];if(!b||!mons[e[0]])continue;
        const o=monsterAt(e[1],e[2],b,e[9]);
        o.id=e[0];o.maxhp=e[4];o.hp=e[7];o.def=e[5];o.r=e[6];o.tx=o.x;o.ty=o.y;
        mons[e[0]]=o;out.push(o);
      }
      announceBosses(out);break}
    case 'ms':{ /* v5_575 Rift boss minions appear round the boss: [id,x,y,-1,maxHp,def,radius,hp,dead,level] */
      if(!MP)break;
      for(const e of (m.b||[])){
        if(!mons[e[0]])continue;
        const o=monsterAt(e[1],e[2],null,e[9]);
        o.id=e[0];o.maxhp=e[4];o.hp=e[7];o.def=e[5];o.r=e[6];o.tx=o.x;o.ty=o.y;
        mons[e[0]]=o;spark(o.x,o.y,'#c58bff',12,190,.6,3);ring(o.x,o.y,44,'#c58bff');
      }
      break}
    case 'rcl':{ /* v5_575 Rift run over: the groups / minions that are left vanish (no reward) */
      for(let k=1;k<mons.length;k++){const o=mons[k];if(o&&!o.dead){o.dead=true;o.dieT=.5;o.respawn=1e9;o.pend=false;if(P.target===o)P.target=null;if(P.sel===o)P.sel=null}}  /* v5_586 index 0 is the final boss; the medium boss of a Dungeon vanishes too */
      break}
    case 'bx':{const o=monAt(m.i);if(o&&!o.dead){o.dead=true;o.dieT=0;o.respawn=1e9;o.pend=false;if(P.target===o)P.target=null;say(o.name+' (Lv '+o.lvl+') has vanished.','#8d9aa2')}break}
    case 'hurt':if(MP&&P.dead<=0&&!inTown()){const o=monAt(m.i); /* v5_340 the hub is safe: a hit the server sent before it learned you were in the hub (slow link) is ignored */
      if(overSolid())break; /* v5_383 up on a roof / platform: ground monsters (the server's included) cannot reach you */
      if(o&&!monCanReach(o))break; /* v5_382 the server does not know the buildings: its monster may stand inside one (next to you / under your feet) while the one you SEE is held outside by the wall. No reach on screen = no hit. */
      if(o)o.atkT=.25;hurtPlayer(Math.max(1,m.d|0),false,o?o.lvl:P.lvl,o);retaliate(o)}break;
    case 'bsk':if(MP){ /* v5_588 a raid boss starts a skill: gear rings on the ground, then the hit */
      const id=m.id|0,w=Math.max(.5,Math.min(5,+m.w||2)),zs=[];
      for(const q of (Array.isArray(m.z)?m.z.slice(0,8):[])){if(!Array.isArray(q))continue;const x=+q[0],y=+q[1],r=+q[2];if(!isFinite(x)||!isFinite(y)||!isFinite(r))continue;zs.push([x,y,clamp(r,30,600)])}
      const lf=Array.isArray(m.f)&&m.f.length>=2&&isFinite(+m.f[0])&&isFinite(+m.f[1])?[+m.f[0],+m.f[1]]:null; /* v5_593 Chain Link: the ring jumped here from the ring at f */
      for(const q of zs)if(btele.length<10)btele.push({x:q[0],y:q[1],r:q[2],t:0,max:w,id,f:lf});
      bskRec.set(id,{z:zs,at:performance.now()});
      const o=monAt(m.i);if(o&&!o.dead)pop(o.x,o.y-o.r-34,String(m.n||'Skill').slice(0,24),'#9fdbe8',15)}break;
    case 'bhit':if(MP&&P.dead<=0&&!inTown()){ /* v5_588 the ring landed on me: dodged on MY screen = no hit */
      if(overSolid())break;const rec=bskRec.get(m.id|0);
      if(rec&&!rec.z.some(q=>dist(P.x,P.y,q[0],q[1])<q[2]+24))break;
      const o=monAt(m.i);if(o)o.atkT=.25;hurtPlayer(Math.max(1,m.d|0),false,o?o.lvl:P.lvl,o)}break;
    case 'bskc':btele.length=0;break;
    case 'bph':if(MP){const t=String(m.n||'').slice(0,40),o=monAt(m.i); /* v5_592 a raid / world boss entered a new HP phase */
      if(t){say(t,'#9fdbe8',6500);if(o&&!o.dead){pop(o.x,o.y-o.r-56,t,'#8fb4ee',17);ring(o.x,o.y,200,'#9fdbe8','whirl');spark(o.x,o.y,'#9fdbe8',34,260,.8,3.2)}shake=Math.max(shake,.5);SFX('levelup')}}break;
    case 'o':if(ores[m.i])ores[m.i].cd=+m.cd||30;break;
    case 'pj':{const i=m.p;if(i&&i.id!==NET.id&&MP){NET.peers.set(i.id,mkPeer(i));say(String(i.n)+' entered the world.','#34e6a4')}break}
    case 'pl':{const q=NET.peers.get(m.id);if(q){NET.peers.delete(m.id);say(q.name+' left.','#8d9aa2');if(PG.id===m.id)pgClose();if(PPW.id===m.id)ppClose()}break}
    case 'pi':{const i=m.p,q=i&&NET.peers.get(i.id);if(q){q.sk=i.sk|0;q.lvl=clamp(i.lv|0,1,MAXLV);q.wlv=i.wl|0;q.alv=i.al|0;q.mh=Math.max(1,i.mh|0);{const pk=petKeyClean(i.pt);if(pk!==q.pet){q.pet=pk;q.pf=null}}if(i.eq!==undefined){q.eq=eqClean(i.eq);if(PG.id===q.id)pgRender()}if(PPW.id===q.id)ppRender()}break}
    case 'fx':if(MP)playFx(m);break;
    case 'pvp':break; /* v5_158 the 30 s flag is gone (PvP modes) */
    case 'pvpno':say(String(m.r||'PvP not allowed here.'),'#8d9aa2');break;
    case 'pvpw':break;
    case 'duelask':duelInvite(String(m.n));break;
    case 'duel':{duelSet(m.i|0,+m.x,+m.y,+m.r);const rc=Array.isArray(m.rec)?' \u00b7 '+(m.rec[0]|0)+'W '+(m.rec[1]|0)+'L '+(m.rec[2]|0)+'D':'';
      if(m.dr)duelBanner('DRAW'+rc,'#c8d6e5');else if(m.w!==undefined)duelBanner((m.w?'\u{1F3C6} YOU WIN':'YOU LOSE')+rc,m.w?'#ffd24a':'#ff6a5a');break}
    case 'pbf':if(MP&&P.dead<=0){ /* v5_159 shared party heal / ATK buff from a nearby party mate (server clamps the values) */
      const a=NET.peers.get(m.i|0),v=+m.v||0,who=a?a.name:'Ally';
      if(m.k==='heal'&&v>0){const h=Math.min(maxHp()-P.hp,Math.round(maxHp()*Math.min(.08,v)));if(h>0){P.hp+=h;pop(P.x,P.y-30,'+'+h,'#34e6a4',15);say(who+' healed you for '+h+'.','#34e6a4')}}
      else if(m.k==='atk'&&v>0){P.bf=Math.max(P.bfT>0?P.bf:0,Math.min(.15,v));P.bfT=Math.max(P.bfT,8);pop(P.x,P.y-34,'ATK +'+Math.round(Math.min(.15,v)*100)+'%','#ffd36b',14);say(who+' boosted your attack.','#ffd36b')}
    }break;
    case 'phurt':if(MP&&P.dead<=0){
      if(DUEL_SAFE&&(m.i|0)===DUEL_SAFE.id&&performance.now()<DUEL_SAFE.t)break;
      const a=NET.peers.get(m.i|0);if(a){a.swing=.2}
      let pd=Math.max(1,m.d|0);
      if(P.cls===2&&a&&dist(a.x,a.y,P.x,P.y)<=IG_GUARD_R)pd=Math.max(1,Math.round(pd*(1-IG_GUARD*(1-pvpDom(a.lv))))); /* v5_87 Iron Guardian: melee-range guard */
      if(a)PVP_AT=performance.now();
      DUEL_HIT=DUEL!==0&&(m.i|0)===DUEL&&Date.now()<DUEL_END;
      hurtPlayer(pd,true,(a&&a.lv)||P.lvl,null,!!m.c);
      DUEL_HIT=false;
      if(a&&(!P.target||P.target.dead)&&!inTown()&&P.tp<=0)P.target=a; /* fight back: auto-target whoever hit you */
    }break;
    case 'pdm':{const q=NET.peers.get(m.v|0);if(q){const c=m.c;q.hp=Math.max(0,q.hp-(m.d|0));pop(q.x,q.y-q.r-30,String(m.d|0)+(c?'!':''),c?'#ffd36b':'#ff9a8a',c?17:13)}break}
    case 'ph':{const q=NET.peers.get(m.v|0);if(q){q.hurt=.2;spark(q.x,q.y,'#ffb0a0',5,150,.3,2.4);pop(q.x,q.y-q.r-30,String(m.d|0)+(m.c?'!':''),'#c8d6e5',m.c?15:12)}break}
    case 'pk':{
      P.pvpKills++;achCount('pk');
      if(m.b){const g=Math.max(1,(m.lv|0))*PVP_BOUNTY;P.coins+=g;lootIcon('c','&#9679;',g,'#ffc43d');pop(P.x,P.y-30,'+'+g,'#ffc43d',13);bagLog('+'+g.toLocaleString()+' coins (PvP bounty)','#ffc43d');save()}
      say('You defeated '+String(m.n)+(m.b?'.':' (no bounty: killed again too soon).')+' PvP kills: '+(m.k||P.pvpKills),'#ff9a8a',8000);
      if(P.target&&P.target.isPl)P.target=null;break}
    case 'pkf':say(String(m.k)+' defeated '+String(m.v)+' in PvP'+(m.n>1?' (kill #'+m.n+')':'')+'.','#ff8a7a',8000);break;
    case 'sys':say(String(m.m),'#ffc43d',12000);if(RF_UI&&!RF_UI.hidden)rfToast(String(m.m));break; /* v5_574 the Rift window covers the chat: show the message in it too */
    case 'pmh':pmMerge(m.l);break; /* v5_708 */
    case 'pm':{const out=m.d==='to',nm=String(m.n);
      if(!out)PM_LAST=nm;
      {const Q=out?P:NET.peers.get(m.id);if(Q)setBubble(Q,String(m.m),out?'#d9b8ff':'#ff9ee8',true)}
      if(!out){const k=pcKey(nm),showing=cpOpen()&&CP.cur==='pm:'+k;if(!showing)feed('[Whisper] '+nm+': '+String(m.m),'#ff9ee8',12000)}
      pcAdd(nm,String(m.m),out,m.id,{off:!!m.off,ts:m.ts|0});break}
    case 'party':setParty(m.m||[],m.l,m.k|0);break;
    case 'kp':{const o=monAt(m.i);if(o){const x=Math.max(1,Math.round(o.exp*Math.max(.1,Math.min(1,1-(P.lvl-o.lvl)*.04))*clamp(+m.f||0,0,1)));gainExp(x,true,xpbMul())}break}
    case 'pchat':{
      const mine=m.id===NET.id,nm=String(m.n),txt=String(m.m),q=mine?P:NET.peers.get(m.id),pm=PARTY.m.find(x=>x.id===m.id),wi=CP.who.get(nm.toLowerCase());
      const sk=mine?SKIN:q?q.sk:wi?wi.sk:0,lv=mine?P.lvl:pm?pm.lv:q?q.lvl:0;
      if(!mine&&q)CP.who.set(nm.toLowerCase(),{sk:sk,lv:lv});
      const showing=cpOpen()&&(CP.cur==='party'||CP.cur==='all');
      if(!showing)feed('[Party] '+nm+': '+txt,'#8ff0b0',16000);
      cpPush({k:'pty',n:nm,m:txt,me:mine,sk:sk,lv:lv});
      if(q)setBubble(q,txt,'#8ff0b0',false);break}
    case 'pinv':pinvShow(m.n,m.s,m.k|0);break;
    case 'fl':setFriends(m);break;
    case 'dumst':dummyList(m);break; /* v5_658 */
    case 'trade':tradeNet(m);break; /* v5_364 */
    case 'mkt':mktNet(m);break; /* v5_364 */
    case 'freq':finvShow(m.n);break;
    case 'cl':setClan(m);break; /* v5_493 */
    case 'prs':case 'prl':case 'prg':case 'prf':case 'prk':case 'pri':petRaceNet(m);break; /* v5_618 */
    case 'rfl':case 'rfr':case 'rfo':case 'rfy':case 'rfd':case 'rfe':case 'rfc':case 'rfv':case 'rftg':case 'rfsh':rfNet(m);break; /* v5_573 Rift runs */
    case 'wbs':case 'wbn':case 'wbd':case 'wbc':case 'wbg':case 'wbl':case 'wbx':case 'wbok':case 'wbrw':wbNet(m);break; /* v5_571 World Boss */
    case 'lbd':lbNet(m);break; /* v5_570 Leaderboards */
    case 'cw':case 'cwb':case 'cwpay':case 'cwno':case 'cwrw':cwNet(m);break; /* v5_557 Clan War */
    case 'cchat':{ /* v5_562 clan chat */
      const mine=m.id===NET.id,nm=String(m.n),txt=String(m.m),q=mine?P:NET.peers.get(m.id),cm=CL.f.find(x=>x.n.toLowerCase()===nm.toLowerCase()),wi=CP.who.get(nm.toLowerCase());
      const sk=mine?SKIN:q?q.sk:wi?wi.sk:0,lv=mine?P.lvl:cm?cm.lv:q?q.lvl:0;
      if(!mine&&q)CP.who.set(nm.toLowerCase(),{sk:sk,lv:lv});
      const showing=cpOpen()&&(CP.cur==='clan'||CP.cur==='all');
      if(!showing)feed('[Clan] '+nm+': '+txt,'#ffb86b',16000);
      cpPush({k:'cln',n:nm,m:txt,me:mine,sk:sk,lv:lv,rk:m.r|0,ts:m.ts?cpFmt(m.ts|0):undefined});
      if(q)setBubble(q,txt,'#ffb86b',false);break}
    case 'cchist':{ /* the last lines of the clan chat, for a member who just logged in */
      CP.log=CP.log.filter(x=>!(x.k==='cln'&&x.old));
      const old=(m.l||[]).map(e=>({k:'cln',n:String(e[0]),m:String(e[1]),me:String(e[0]).toLowerCase()===String(NET.name).toLowerCase(),sk:0,lv:0,rk:e[3]|0,ts:cpFmt(e[2]|0),old:1}));
      CP.log.unshift(...old);cpSched();break}
    case 'clview':lvSet(m);break; /* v5_599 a clan visited from the Clan List */
    case 'clall':lsSet(m);break; /* v5_506 every clan, for the Clan List window */
    case 'creq':clinvShow(m.n,m.f);break;
    case 'cmd':runCmd(String(m.m));break;
    case 'chat':{
      const mine=m.id===NET.id,wt=(MP&&m.w!==curWorld)?(W[m.w]?W[m.w].n:'?'):'',tag=wt?' ['+wt+']':'';
      const nm=String(m.n),txt=String(m.m),q=mine?P:NET.peers.get(m.id);
      let info=CP.who.get(nm.toLowerCase());
      if(mine)info={sk:SKIN,lv:P.lvl};else if(q)info={sk:q.sk,lv:q.lvl};
      if(info)CP.who.set(nm.toLowerCase(),info);
      feed(nm+tag+': '+txt,mine?'#e8e0ca':'#bfe3ff',16000);
      cpPush({k:'chat',n:nm,m:txt,me:mine,sk:info?info.sk:0,lv:info?info.lv:0,wt:wt});
      if(q)setBubble(q,txt,mine?'#ffc43d':'#bfe3ff',false);break}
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
    if(q.djS){const u=(performance.now()/1000-q.djS)/DJ_ROLL_T;q.dju=u>=0&&u<1&&!q.dead?u:-1;if(u>=1)q.djS=0}else q.dju=-1   /* v5_459 their double-jump roll */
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
      q.pr={m:+m.rd===1?1:0,x:clamp(px,-1e5,1e5),y:clamp(py,-1e5,1e5),n,w:(m.yw===undefined||!isFinite(+m.yw))?undefined:+m.yw,t:performance.now()};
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
    case 'dj':if(q)q.djS=performance.now()/1000;break; /* v5_459 another player's double jump: roll starts now */
    case 'jz':if(q){q.jzT=clamp(+m.z||0,0,400);q.jzAt=performance.now()/1000}break; /* v5_170 another player's height above the ground (jumping / standing on a structure) */
    case 'ss':{ /* v5_451 another player's orb starts a strike: dash to that monster (visual only; the owner's client reports the damage). v5_452: fields s j u z x y (see spiritStrikeSend) */
      if(!q||!q.spx)break;const e=q.spx.list.filter(x=>x.k===(m.s|0))[m.j|0];if(!e)break;
      let tg=m.q!==undefined?((m.q|0)===NET.id?P:NET.peers.get(m.q|0)):m.u===undefined?null:monAt(m.u|0); /* v5_644 q = a player target */
      if(!tg||tg.dead){const tx=+m.x,ty=+m.y;if(!isFinite(tx)||!isFinite(ty))break;tg={x:tx,y:ty,r:20,dead:false}} /* monster not known here (or already dead): strike its spot */
      e.tg=tg;e.wu=e.wu0=clamp((+m.z||300)/1000,.05,.6);ring(tg.x,tg.y,(tg.r||20)+26,'#ff5a4a');break}
    case 'sp':{ /* v5_165 another player's spirits (visual only) */
      if(!q)break;const a=Array.isArray(m.a)?m.a:[],list=[];
      const vs=typeof m.v==='string'?m.v:'',ol=q.spx?q.spx.list:[],oc={};let vi=0;
      for(let kd=1;kd<=4;kd++){const n=clamp(a[kd-1]|0,0,6);for(let j=0;j<n;j++){const e={k:kd,col,fz:m.f?1:0,rv:clamp(+vs[vi++]||0,0,3)},o=ol.filter(x=>x.k===kd)[j];
        if(o){e.ox=o.ox;e.oy=o.oy;e.lx=o.lx;e.ly=o.ly;e.sd=o.sd;e.lt=o.lt;e.rt=o.rt;e.tg=o.tg;e.wu=o.wu;e.wu0=o.wu0;e.dsh=o.dsh;e.dfx=o.dfx;e.dfy=o.dfy;e.bk=o.bk} /* keep each orb where it is when the set changes */
        list.push(e)}}
      q.spx=list.length?{e:performance.now()/1000+clamp(+m.d||0,0,20)+.5,list}:null;break}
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
    if(CL.c&&!clIs(q.name)&&!CL.out.some(n=>n.toLowerCase()===q.name.toLowerCase())){const cv=document.createElement('span');cv.className='fadd2 cadd';cv.textContent='\u{1F3F0}';cv.title='Invite '+q.name+' to your clan';cv.addEventListener('click',e=>{e.stopPropagation();clCmd('invite '+q.name)});r.appendChild(cv)} /* v5_493 */
    if(!inP&&PARTY.m.length<partyCap()){const v=document.createElement('span');v.className='inv';v.textContent='+';v.title='Invite '+q.name+' to your party';v.addEventListener('click',e=>{e.stopPropagation();partyCmd('invite',q.name)});r.appendChild(v)}
    ol.appendChild(r);
  }
  ol.scrollTop=st;
}
