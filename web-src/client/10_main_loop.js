/* ---------- loop ---------- */
let last=performance.now(),hudT=0,saveT=0,rafPrev=0,rafAvg=16.7;
function stepGame(dt){
  if(started&&$('title').hidden){
    time+=dt;HBCLK+=dt;
    updatePlayer(dt);rfPin();if(MP){updateMonstersMP(dt);updatePeers(dt)}else updateMonsters(dt);updateMisc(dt);
    hudT+=dt;if(hudT>.08){hud();hudT=0}
    qTick(dt); /* v5_385 scout steps */
    wpTick(dt);achTick(dt);treTick(dt);dqTick(dt);wbTick(dt);rfTick(dt); /* v5_469 waypoint discovery + fast-travel cooldown */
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
function ignMsg(t,good){const m=$('ignMsg');m.textContent=t||'';m.style.color=good?'#34e6a4':'#ff4b38'}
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
function authMsg(msg,good){const m=$('authMsg');m.textContent=msg||'';m.style.color=good?'#34e6a4':'#ff4b38'}
function setAuthUI(){
  $('authBox').hidden=AUTH.ok;$('whoBox').hidden=!AUTH.ok;$('playBox').hidden=!AUTH.ok;
  $('whoEmail').textContent=AUTH.email;
}
function logout(){
  saveNow();pmSaveNow(); /* v5_186 save the CURRENT state first (it only pushed an already queued save before, so up to 20 s of play was lost) */
  authForget();
  location.reload();
}
/* v5_440 the avatars are no longer loaded after login: the start-up loading screen (index.html) loads them (with the welcome video, the music, the sounds and the other game files) before the welcome page is shown.
   This is its hook: it starts the 3D engine (VRM3D.init needs it) and downloads every avatar (5 classes x He/She, all outfits, weapons, the hub NPCs and the animation pack).
   It resolves with the list of keys that failed ([] = all ready); the loading screen offers a Retry for those. */
window.WOA_preloadAvatars=function(onProgress){
  try{if(!T3.r)init3()}catch(e){}   /* the 3D engine (and VRM3D.init) must exist before the models can be built */
  if(!window.VRM3D||!VRM3D.preloadAll)return Promise.resolve([]);
  return Promise.resolve(VRM3D.preloadAll(onProgress,true)).catch(()=>['?']);
};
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
  if(has){load();$('bStart').textContent='Continue Journey';if(!(got&&server)||newerLocal)save()}
  else{$('bStart').textContent='Begin Your Ascension'}
  try{const me=await api('/api/me');AUTH.ign=me.ign||''}catch(e){AUTH.ign=''}
  walletLoad();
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
if(!AUTH.token&&LASTLOGIN){const b=$('bContinue');b.textContent='Continue as '+LASTLOGIN.email;b.hidden=false;
  b.addEventListener('click',()=>{AUTH.token=LASTLOGIN.token;AUTH.email=LASTLOGIN.email;authSet('al_token',AUTH.token);authSet('al_email',AUTH.email);b.hidden=true;
    api('/api/me').then(enterAccount).catch(e=>{if(e.status===401){authForget();AUTH.token='';b.hidden=true;authMsg('Session expired. Please log in again.')}else authMsg('Cannot reach the game server. Logging in needs the server to be running.')})});
  authMsg('Playing another account in this tab? Log in below. Continuing as '+LASTLOGIN.email+' signs that account out of any other tab.',true)}
if(AUTH.token)api('/api/me').then(enterAccount).catch(e=>{
  if(e.status===401){authForget();AUTH.token='';authMsg('Session expired. Please log in again.')}
  else authMsg('Cannot reach the game server. Logging in needs the server to be running.');
});
hud();
try{$('nameIn').value=authGet('al_name')||''}catch(e){}
/* v5_235 iPhone Safari: no pinch / double-tap page zoom (viewport max-scale + touch-action:manipulation do most of it; gesture events are the iOS pinch). The game's own two-finger camera uses pointer events and is not affected. */
for(const g of ['gesturestart','gesturechange','gestureend'])document.addEventListener(g,e=>e.preventDefault(),{passive:false});
/* v5_584 iPhone Safari still zoomed the picture on a double tap (touch-action and the viewport tag are not always obeyed there): a second tap within 350 ms of the first, close to it, on anything that is not a button / field / link
   gets its default cancelled, and so does a two-finger pinch (touchmove with scale != 1). Buttons and fields are skipped on purpose (they keep touch-action:manipulation), so their clicks are never swallowed. */
(function(){
  let lt=0,lx=0,ly=0;
  const keep=t=>t&&t.closest&&t.closest('button,input,textarea,select,a,label,[role=button],[contenteditable]');
  document.addEventListener('touchend',e=>{
    if(e.touches.length||e.changedTouches.length!==1)return;
    const t=e.changedTouches[0],n=Date.now();
    if(n-lt<350&&Math.hypot(t.clientX-lx,t.clientY-ly)<45&&!keep(e.target)&&e.cancelable)e.preventDefault();
    lt=n;lx=t.clientX;ly=t.clientY;
  },{passive:false});
  document.addEventListener('touchmove',e=>{if(e.touches.length>1&&e.scale!==undefined&&e.scale!==1&&e.cancelable)e.preventDefault()},{passive:false});
})();
/* v5_598 if the page IS zoomed anyway (iOS Safari can still do it, and then offers no way back because it ignores user-scalable=no), put it back: when the visual viewport scale is above 1 and no field is being typed in,
   re-write the viewport tag (that makes iOS re-apply initial-scale=1) and scroll to the top-left. Checked on viewport resize and when a field loses focus. */
(function(){
  const vv=window.visualViewport,VP='width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
  let busy=false;
  function unzoom(){
    if(busy||!vv||vv.scale<=1.02)return;
    const a=document.activeElement;if(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return;
    busy=true;
    const m=document.querySelector('meta[name=viewport]');
    if(m){m.setAttribute('content','width=device-width,initial-scale=1,maximum-scale=1.0001,user-scalable=yes');
      setTimeout(()=>{m.setAttribute('content',VP);window.scrollTo(0,0);busy=false},120)}
    else busy=false}
  if(vv)vv.addEventListener('resize',()=>setTimeout(unzoom,60));
  document.addEventListener('focusout',()=>setTimeout(unzoom,350),true);
})();
netConnect();
/* v5_120 read-only bridge for tutorial.js (the guided tutorial). It only exposes state for reading; nothing here changes the game. */
window.WOA_API={get P(){return P},get SCD(){return SCD},get EQ(){return EQ},get AUTH(){return AUTH},get started(){return started},get MP(){return MP},PHONE:PHONE,
  inTown:()=>inTown(),pvpOnly:()=>pvpOnly(),say:(t,c)=>say(t,c)};
requestAnimationFrame(frame);
