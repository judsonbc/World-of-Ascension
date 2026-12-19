/* ---------- v5_567 HIDDEN TREASURE CACHES (rooftops), v5_568 RARITY + OPEN BY CLICK ----------
   Every world hides treasure caches on top of its buildings. They are worked out from the world's own seed (same spots and same contents for everybody, nothing is sent over the network)
   and the ones you opened are saved with the character as 'tr' ([world, x, y] per cache).
   Tier 1 (a roof of height 96-149): one jump is not enough (88), so you need the DOUBLE JUMP from the ground.
   Tier 2 (a tall roof of height 150-240 with a LOWER roof (up to 80, one jump) right next to it): climb the low roof first, then double jump from it.
   v5_568: each cache has seeded CONTENTS (a gear piece, a set piece, a rich purse) and its RARITY follows from what is inside: Common / Rare / Epic / Legendary (the chest colour and the height of its
   column of light show it from afar). It no longer opens by itself: stand on the roof within reach, then CLICK / TAP the chest (or press E / the Mine button) and keep still for 5 s (Common),
   6.5 s (Rare), 8 s (Epic) or 10 s (Legendary). Being hit, moving, jumping, attacking or dying cancels the opening (the bar starts again next time).
   A pulsing ring shows on the minimap when one is within 650 units. Chat: /treasure (how many you found + a hint toward the nearest). Rewards scale with the world's level range. */
const TRE={f:{},list:[],gen:-1,hint:0,op:null};
const TRE_T1=14,TRE_T2=6; /* caches per world: tier 1 / tier 2 (fewer when the world has too few suitable roofs) */
const TRE_DUR=[5,6.5,8,10]; /* seconds to open, by rarity (RAR index 0-3) */
const TRE_REACH=64,TRE_DZ=26; /* you must be within this many units (ground distance) and at about the chest's height */
const TRE_RK=[1,2,3,5],TRE_PK=[1,1.5,2,3]; /* reward multipliers by rarity: coins / ore, potions */
function treCount(){let n=0,f=0;if(TRE.gen===worldGen)for(const t of TRE.list){if(t.wb)continue;n++;if(t.found)f++}return {n:n,f:f}}
function treTotal(){let n=0;for(const w in TRE.f)n+=Object.keys(TRE.f[w]).length;return n}
function treSave(){const o=[];for(const w in TRE.f)for(const id in TRE.f[w]){const p=id.split(',');o.push([w|0,+p[0],+p[1]])}return o}
function treLoad(a){
  TRE.f={};TRE.gen=-1;TRE.op=null;if(!Array.isArray(a))return;
  for(const r of a.slice(0,3000)){
    if(!Array.isArray(r))continue;const w=r[0]|0,x=Math.round(+r[1]),y=Math.round(+r[2]);
    if(!(w>=0&&w<NW)||w===ARENA||!isFinite(x)||!isFinite(y))continue;
    (TRE.f[w]=TRE.f[w]||{})[x+','+y]=1;
  }
}
/* what is inside, from the chest's own seed: gear = holds a gear piece, set = that piece is a set piece, bonus = a rich purse (1 / 1.5 / 2.5). The rarity is the value of those contents. */
function treContents(b,tier){
  const q=rngSeed(55117+curWorld*977+Math.round(b.x)*31+Math.round(b.y)*17);q();q();
  const big=tier===2,gear=big||q()<.55,set=gear&&curWorld>=1&&q()<SET_DROP_CHANCE,r=q(),bonus=r<.05?2.5:r<.25?1.5:1;
  const score=(big?2:0)+(gear?1:0)+(set?3:0)+(bonus>=2.5?2:bonus>1?1:0);
  return {gear:gear,set:set,bonus:bonus,rar:score>=6?3:score>=4?2:score>=2?1:0};
}
function treBuild(){
  TRE.gen=worldGen;TRE.list=[];TRE.op=null;
  if(curWorld===ARENA||!bld.length){WB.ch=[];return}
  const R=rngSeed(88123+curWorld*3571),fm=TRE.f[curWorld]||{};
  const ext=q=>q.rd?q.hw:Math.max(q.hw,q.hh);
  const shuf=a=>{const k=a.map(v=>[R(),v]);k.sort((p,q)=>p[0]-q[0]);return k.map(p=>p[1])};
  const t1=[],t2=[];
  for(const b of bld){
    if(b.k===9||!(b.H>0)||!isFinite(b.H))continue; /* ziggurat tiers are low and nested: skipped */
    if(b.H>=96&&b.H<150)t1.push(b);
    else if(b.H>=150&&b.H<=240){
      let ok=false;
      for(const s of bld){if(s===b||!(s.H>=18&&s.H<=80&&s.H>=b.H-160))continue;if(Math.hypot(s.x-b.x,s.y-b.y)-ext(s)-ext(b)<=70){ok=true;break}}
      if(ok)t2.push(b);
    }
  }
  const taken=[],pick=(src,n,tier)=>{
    for(const b of shuf(src)){
      if(n<=0)break;
      if(taken.some(q=>Math.hypot(q.x-b.x,q.y-b.y)<220))continue;
      const id=Math.round(b.x)+','+Math.round(b.y),c=treContents(b,tier);
      taken.push(b);n--;
      TRE.list.push({id:id,x:b.x,y:b.y,z:b.H,tier:tier,ex:Math.min(b.wh*.62,270),found:!!fm[id],rar:c.rar,gear:c.gear,set:c.set,bonus:c.bonus,near:false});
    }};
  pick(t2,TRE_T2,2);pick(t1,TRE_T1,1);
  WB.ch=WB.ch.filter(c=>c.w===curWorld);for(const c of WB.ch)TRE.list.push(c); /* v5_571 shared World Boss chests of this world */
}
function treName(t){return t.wb?'World Boss '+RAR[t.rar].n+' chest':RAR[t.rar].n+(t.tier===2?' sky cache':' roof cache')}
function treOpen(t){
  if(t.wb){TRE.op=null;treBar(0);t.req=0;netSend({t:'wbc',m:'claim',i:t.wid});return} /* v5_571 shared chest: the server decides who gets it (wbok) */
  dqCount('chest');t.found=true;(TRE.f[curWorld]=TRE.f[curWorld]||{})[t.id]=1;TRE.op=null;treBar(0);
  const w=W[curWorld],L=Math.round((w.lo+w.hi)/2),r=t.rar,k=TRE_RK[r],pk=TRE_PK[r],col=RAR[r].c;
  const coins=Math.round((2+L*2)*(28+rnd()*14)*k),ore=Math.max(3,Math.round((6+L/14)*k*(.8+rnd()*.4)));
  P.coins=Math.min(2000000000,P.coins+coins);lootIcon('c','&#9679;',coins,'#ffc43d');
  P.ore=Math.min(2000000000,P.ore+ore);lootIcon('o','&#9670;',ore,'#7fe0ee');
  addPot('hp',Math.round((3+Math.floor(rnd()*3))*pk));addPot('qi',Math.round((3+Math.floor(rnd()*3))*pk));
  if(r>=1)addPot('tp',Math.max(1,Math.round(r*(.7+rnd()*.6))));
  let gear='';
  if(t.gear){
    const sid=t.set?setForWorld(curWorld):0,q=GEAR[Math.floor(rnd()*GEAR.length)];
    let gr=0;if(sid)gr=rollSetRarity();else{gr=[0,0,1,2][r];for(let i=0;i<=r;i++)gr=Math.max(gr,rollRarity())} /* better chests roll more times and have a floor: Epic holds at least a Rare piece, Legendary at least an Epic one */
    const it=rollGear(q,curWorld,Math.min(1,.2+rnd()*.6+.08*r),gr,sid);
    gear=gearName(q,it);takeGear(it);
  }
  const nm=treName(t),c=treCount();
  say(nm+' opened! +'+coins.toLocaleString()+' coins, +'+ore.toLocaleString()+' ore, potions'+(gear?', '+gear:'')+'. ('+c.f+'/'+c.n+' in '+W[curWorld].n+')',col,9000);
  bagLog(nm+': +'+coins.toLocaleString()+' coins, +'+ore.toLocaleString()+' ore'+(gear?', '+gear:''),col);
  const n=1+r;pop(P.x,P.y-50,nm+'!',col,16+r);ring(P.x,P.y,90+20*r,col);ring(P.x,P.y,56,'#ffffff');spark(P.x,P.y,col,20+8*n,230,1,3.2,120);spark(P.x,P.y,'#ffffff',10+4*n,150,.8,2.6,100);shake=Math.max(shake,.2+.08*r);
  if(r>=2)SFX('levelup');
  save();
}
/* the opening bar (HUD element #trBar, same place as the teleport bar) */
let trBarP=-1,trBarC='';
function treBar(p,t){
  const b=$('trBar');if(!b)return;
  if(p<=0){if(trBarP!==0){trBarP=0;b.hidden=true}return}
  const w=Math.round(p*100);
  if(b.hidden)b.hidden=false;
  if(t&&trBarC!==RAR[t.rar].c){trBarC=RAR[t.rar].c;b.style.setProperty('--tc',trBarC);$('trN').textContent='OPENING '+treName(t).toUpperCase()}
  if(w!==trBarP){trBarP=w;$('trFill').style.width=w+'%'}
}
function treInReach(t){const dx=P.x-t.x,dy=P.y-t.y;return dx*dx+dy*dy<TRE_REACH*TRE_REACH&&Math.abs((P.jz||0)-t.z)<=TRE_DZ}
function treNearest(){if(TRE.gen!==worldGen)return null;let b=null,bd=1e18;for(const t of TRE.list){if(t.found||!treInReach(t))continue;const d=(P.x-t.x)*(P.x-t.x)+(P.y-t.y)*(P.y-t.y);if(d<bd){bd=d;b=t}}return b}
/* click / tap / E: start opening a chest. Out of reach: say what is needed instead. */
function treStart(t){
  if(!started||P.dead>0||P.xfer||t.found)return false;
  if(TRE.op&&TRE.op.t===t)return true;
  if(!treInReach(t)){
    const flat=Math.hypot(P.x-t.x,P.y-t.y)<TRE_REACH*2.2;
    say(flat?'Too far from the '+RAR[t.rar].n+' cache: get onto its roof ('+(t.tier===2?'climb the low roof beside it, then double jump':'double jump from the ground')+') and stand next to it.':'The '+RAR[t.rar].n+' cache is up on a distant roof. Get next to it first.','#8d9aa2',5000);
    return false;
  }
  if(t.wb){ /* v5_571 shared World Boss chest: ask the server for the lock first (it answers wbg, or tells who is opening it) */
    if(t.lockBy&&t.lockBy!==NET.id){const pe=NET.peers.get(t.lockBy);say((pe?pe.name:'Somebody')+' is opening this chest. Hit '+(pe?pe.name:'him')+' to interrupt!','#ffc43d',5000);return false}
    if(!(NET.on&&NET.joined)||t.req)return false;
    t.req=1;setTimeout(()=>{t.req=0},3000);netSend({t:'wbc',m:'open',i:t.wid});return true;
  }
  treBegin(t,TRE.fast?.5:TRE_DUR[t.rar]);return true;
}
function treBegin(t,dur){
  if(P.tp>0)cancelTp();
  if(auto){auto=false;$('bAuto').classList.remove('on')}
  stopMine();P.mv=null;P.task=null;P.target=null;P.fol=null;P.mine=0;
  TRE.op={t:t,el:0,dur:dur,x:P.x,y:P.y,ft:0,act:0};
  P.act={n:'open',id:(P.act?P.act.id:0)+1};fxs({k:'ac',e:'open'});
  say('Opening the '+treName(t)+'… stand still for '+Math.round(dur)+' s. Being hit cancels it.',RAR[t.rar].c,4500);
}
function treCancel(why){
  if(!TRE.op)return;const wc=TRE.op.t.wb?TRE.op.t:null;TRE.op=null;treBar(0);
  if(wc)netSend({t:'wbc',m:'stop',i:wc.wid}); /* v5_571 release the lock */
  if(why)say(why,'#ff4b38',4500);
}
/* called from hurtPlayer when a hit lands */
function treHit(){if(TRE.op)treCancel('Opening cancelled: you were hit!')}
function treTick(dt){
  if(!started||curWorld===ARENA)return;
  if(TRE.gen!==worldGen)treBuild();
  const op=TRE.op;
  if(op){
    const t=op.t;
    if(P.dead>0||P.xfer){treCancel();return}
    if(P.tp>0){treCancel('Opening cancelled: you are teleporting.');return}
    if(P.air||(P.jz||0)<t.z-TRE_DZ){treCancel('Opening cancelled: you jumped.');return}
    if(P.mv||P.target||dist(P.x,P.y,op.x,op.y)>14){treCancel('Opening cancelled: you moved.');return}
    op.el+=dt;op.ft-=dt;op.act+=dt;
    const k=Math.min(1,op.el/op.dur),col=RAR[t.rar].c;
    if(op.act>2.2){op.act=0;P.act={n:'open',id:(P.act?P.act.id:0)+1}} /* the opening move repeats while you work on the lock */
    if(op.ft<=0){op.ft=.28-.04*t.rar;spark(t.x,t.y-t.ex,col,3+t.rar*2,60+30*k,.6,2.2,60);spark(P.x,P.y,col,2+t.rar,50,.5,2,40)}
    treBar(k,t);
    if(op.el>=op.dur)treOpen(t);
    return;
  }
  if(P.dead>0||P.xfer||!TRE.list.length)return;
  for(const t of TRE.list){ /* a one-time hint when you reach a chest */
    if(t.found)continue;
    if(treInReach(t)){if(!t.near){t.near=true;say('A '+RAR[t.rar].n+' cache! Click / tap it (or press E) to open it: '+(t.wb?WB_DUR[t.rar]:TRE_DUR[t.rar])+' s, stand still.',RAR[t.rar].c,6000)}}
    else if(t.near&&Math.hypot(P.x-t.x,P.y-t.y)>TRE_REACH*3)t.near=false;
  }
}
/* which chest was clicked: in 3D the nearest to the click on the SCREEN (the chest sits on a roof, so the ground under the click is somewhere else), in 2D the click on the drawn chest */
function trePick(e,wx,wy){
  if(TRE.gen!==worldGen||!TRE.list.length)return null;
  let best=null,bd=1e18;
  if(MODE3D&&T3.r){
    const r=cv.getBoundingClientRect();if(!r.width)return null;
    const k=r.width/VW,cx=e.clientX-r.left,cy=e.clientY-r.top,rad=(PHONE?64:50),lim=rad*rad;
    for(const t of TRE.list){
      if(t.found||Math.abs(t.x-P.x)>1700||Math.abs(t.y-P.y)>1600)continue;
      for(const h of [6,22,48]){const sp=proj3(t.x,t.y,t.z+h);if(!sp)continue;const dx=sp.x*k-cx,dy=sp.y*k-cy,d=dx*dx+dy*dy;if(d<lim&&d<bd){bd=d;best=t}}
    }
  }else{
    for(const t of TRE.list){if(t.found)continue;const dx=wx-t.x,dy=wy-(t.y-t.ex-8),d=dx*dx+dy*dy;if(d<(PHONE?44:34)*(PHONE?44:34)&&d<bd){bd=d;best=t}}
  }
  return best;
}
const TRE_PAL=[['#5a4630','#6b5238','#c4cdd2','196,205,210'],['#243a63','#2c4a80','#5aa9ff','90,169,255'],['#3d2c5c','#4c3772','#c07bff','192,123,255'],['#5b2a1c','#7a3a22','#ffb02e','255,176,46']]; /* wood, lid, trim, glow rgb by rarity */
/* 2D mode: a small chest on the roof (the building is drawn pushed up the screen by t.ex) */
function treDraw2(ox,oy){
  if(TRE.gen!==worldGen)return;
  const tm=performance.now()/1000;
  for(const t of TRE.list){
    if(t.found)continue;
    const x=t.x+ox,y=t.y+oy-t.ex;if(x<-60||y<-90||x>VW+60||y>VH+60)continue;
    const pl=.5+.5*Math.sin(tm*3+t.x),pc=TRE_PAL[t.rar],wd=pc[0],lid=pc[1],tr=pc[2],op=TRE.op&&TRE.op.t===t?TRE.op.el/TRE.op.dur:0,sh=op>0?Math.sin(tm*40)*2*op:0;
    ctx.fillStyle='rgba('+pc[3]+','+(.12+.12*pl+.25*op)+')';ctx.beginPath();ctx.arc(x,y-8,28+6*pl+10*op,0,6.2832);ctx.fill();ctx.save();ctx.translate(sh,0);
    ctx.fillStyle=wd;ctx.fillRect(x-13,y-9,26,13);ctx.fillStyle=lid;ctx.beginPath();ctx.ellipse(x,y-9,13,7,0,Math.PI,0);ctx.fill();
    ctx.fillStyle=tr;ctx.fillRect(x-13,y-2,26,2);ctx.fillRect(x-9,y-13,3,17);ctx.fillRect(x+6,y-13,3,17);ctx.fillRect(x-2,y-8,4,5);
    ctx.fillStyle='rgba(255,255,255,'+(.5+.5*pl)+')';ctx.fillRect(x+10,y-22-pl*4,2,2);ctx.fillRect(x-14,y-18+pl*3,2,2);ctx.restore();
    if(op>0){ctx.fillStyle='rgba(10,14,18,.8)';ctx.fillRect(x-20,y-34,40,6);ctx.fillStyle=tr;ctx.fillRect(x-19,y-33,38*op,4)}
  }
}
/* minimap: a pulsing ring where an unopened cache is within 650 units (the spot itself is only a hint) */
function treMini(wx,wy){
  if(TRE.gen!==worldGen||curWorld===ARENA)return;
  const pl=.5+.5*Math.sin(performance.now()/300);
  for(const t of TRE.list){
    if(t.found)continue;const dx=t.x-P.x,dy=t.y-P.y;if(dx*dx+dy*dy>650*650)continue;
    mctx.strokeStyle='rgba('+TRE_PAL[t.rar][3]+','+(.35+.45*pl)+')';mctx.lineWidth=1.5;mctx.beginPath();mctx.arc(wx(t.x),wy(t.y),3+3*pl,0,6.2832);mctx.stroke();
  }
}
function treCmd(){
  if(!started)return;
  if(curWorld===ARENA){say('There are no treasure caches in the Arena.','#8d9aa2');return}
  if(TRE.gen!==worldGen)treBuild();
  const c=treCount();
  if(!c.n){say('This world has no treasure caches.','#8d9aa2');return}
  let m='Treasure caches in '+W[curWorld].n+': '+c.f+' of '+c.n+' opened. They sit on rooftops (gold ones need a double jump, sky ones a climb up a low roof first). Click / tap one (or press E) and stand still to open it: Common 5 s, Rare 6.5 s, Epic 8 s, Legendary 10 s; a hit cancels it.';
  const left=TRE.list.filter(t=>!t.found);
  if(left.length){
    const cn=[0,0,0,0];for(const t of left)cn[t.rar]++;
    m+=' Still closed: '+cn.map((n,i)=>n?n+' '+RAR[i].n:'').filter(Boolean).join(', ')+'.';
    let b=null,bd=1e9;for(const t of left){const d=dist(P.x,P.y,t.x,t.y);if(d<bd){bd=d;b=t}}
    const dir=['east','south-east','south','south-west','west','north-west','north','north-east'][((Math.round(Math.atan2(b.y-P.y,b.x-P.x)/(Math.PI/4))%8)+8)%8];
    m+=' Nearest one ('+RAR[b.rar].n+'): about '+(Math.max(100,Math.round(bd/100)*100)).toLocaleString()+' units to the '+dir+'.';
  }else m+=' You have found them all here!';
  say(m,'#ffd24a',13000);
}

/* v5_568 ADMIN: /chest <list | goto [rarity] | open | openall | reset | fast [on|off]>  (also /cache, /treasure, /tre; plain /chest with no argument is the player command above) */
function treAdmin(a){
  if(!started)return;
  if(curWorld===ARENA){say('There are no treasure caches in the Arena.','#8d9aa2');return}
  if(TRE.gen!==worldGen)treBuild();
  const sub=String(a[0]||'list').toLowerCase(),want=a[1]!==undefined?['common','rare','epic','legendary'].indexOf(String(a[1]).toLowerCase()):-1;
  const closed=()=>TRE.list.filter(t=>!t.found),near=(L)=>L.slice().sort((p,q)=>dist(p.x,p.y,P.x,P.y)-dist(q.x,q.y,P.x,P.y));
  if(sub==='list'){
    const L=near(TRE.list);if(!L.length){say('No chests in this world.','#8d9aa2');return}
    say('Chests in '+W[curWorld].n+' ('+closed().length+' closed of '+L.length+'): '+L.map(t=>(t.found?'[open] ':'')+RAR[t.rar].n+(t.tier===2?' sky':'')+' '+Math.round(dist(P.x,P.y,t.x,t.y))+'u z'+Math.round(t.z)).join(' \u00b7 '),'#ffd24a',20000);
  }else if(sub==='goto'||sub==='tp'){
    const L=near(closed().filter(t=>want<0||t.rar===want));
    if(!L.length){say('No closed chest'+(want>=0?' of that rarity':'')+' here.','#8d9aa2');return}
    const t=L[0];treCancel();P.x=t.x+12;P.y=t.y;P.jz=t.z;P.vz=0;P.air=false;P.mv=null;P.target=null;P.task=null;
    say('Teleported onto the '+treName(t)+'. Click it or press E.',RAR[t.rar].c);
  }else if(sub==='open'||sub==='openall'){
    const L=near(closed().filter(t=>want<0||t.rar===want));
    if(!L.length){say('No closed chest'+(want>=0?' of that rarity':'')+' here.','#8d9aa2');return}
    for(const t of sub==='open'?[L[0]]:L)treOpen(t);
  }else if(sub==='reset'){
    treCancel();delete TRE.f[curWorld];for(const t of TRE.list)t.found=false;save();say('All chests in '+W[curWorld].n+' are closed again.','#ffd24a');
  }else if(sub==='fast'){
    const v=String(a[1]||'').toLowerCase();TRE.fast=v==='on'||v==='1'||(v!=='off'&&v!=='0'&&!TRE.fast);
    say('Instant chest opening (0.5 s): '+(TRE.fast?'ON':'OFF')+'.','#ffd24a');
  }else say('Chest admin: /chest list | goto [common|rare|epic|legendary] | open [rarity] | openall | reset | fast [on|off]','#8d9aa2',9000);
}
