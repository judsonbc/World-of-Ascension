/* ---------- v5_571 WORLD BOSS ----------
   A huge boss spawns every 4 hours (00:00, 04:00 ... UTC) in one realm (the realm rotates), after a warning 15 minutes before. Everybody who fights it is rewarded by their share of the damage (the server pays it:
   {"t":"wbrw"}, also at the next login for offline players). When it DIES, special chests lie where it fell: they are SHARED. Everybody in the realm sees them and anybody can take one. While you open a chest
   (6 / 8 / 10 / 12 s by rarity) it is LOCKED for the others; the only way to get it is to hit the one who is opening it (PvP works on him in every mode, except against his party): a hit cancels his opening.
   The server decides who holds the lock and who gets the chest, this part rolls the items. The chests are entries of TRE.list (04_treasure.js) so clicking / E / drawing / the 3D chest model are the same as for rooftop caches.
   Window: Menu > World Boss (chat /wb). Protocol: see the top of worldboss.go. */
const WB={st:0,w:0,s:0,e:0,i:-1,nk:0,nw:0,off:0,last:null,hp:0,mx:0,tp:[],tot:0,you:[0,0],ch:[],locked:new Set(),got:false,dT:0};
const WB_DUR=[6,8,10,12]; /* seconds to open a chest by rarity (keep equal to wbOpenS in worldboss.go) */
const wbNow=()=>Date.now()/1000+WB.off;
const wbLocked=id=>WB.locked.has(id);
function wbChestById(id){return WB.ch.find(c=>c.wid===id)}
function wbChestRemove(c){
  const i=WB.ch.indexOf(c);if(i>=0)WB.ch.splice(i,1);
  const j=TRE.list.indexOf(c);if(j>=0)TRE.list.splice(j,1);
  if(TRE.op&&TRE.op.t===c){TRE.op=null;treBar(0)}
}
function wbChestAdd(e){
  if(wbChestById(e[0]))return;
  const r=Math.max(0,Math.min(3,e[3]|0)),c={id:'wb'+e[0],wid:e[0],wb:1,x:+e[1],y:+e[2],z:0,ex:0,tier:0,found:false,rar:r,gear:true,set:r>=3,bonus:r>=3?2.5:1.5,near:false,w:curWorld,lockBy:0};
  WB.ch.push(c);if(TRE.gen===worldGen)TRE.list.push(c);
}
function wbBanner(txt,col){
  let b=$('wbBn');
  if(!b){b=document.createElement('div');b.id='wbBn';b.style.cssText='position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:60;max-width:min(92vw,640px);padding:10px 18px;border-radius:10px;background:rgba(14,18,24,.88);border:2px solid #ff6a4a;font:700 15px var(--body);text-align:center;pointer-events:none;transition:opacity .6s;opacity:0';document.body.appendChild(b)}
  b.textContent=txt;b.style.color=col||'#ffd24a';b.style.borderColor=col||'#ff6a4a';b.style.opacity='1';clearTimeout(b._t);b._t=setTimeout(()=>{b.style.opacity='0'},9000);
}
function wbNet(m){
  switch(m.t){
    case 'wbs':
      WB.st=m.st|0;WB.w=m.w|0;WB.s=+m.s||0;WB.e=+m.e||0;WB.i=m.i===undefined?-1:m.i|0;WB.nk=+m.nk||0;WB.nw=m.nw|0;WB.off=(+m.now||Date.now()/1000)-Date.now()/1000;WB.last=m.last||null;WB.got=true;
      if(WB.st!==2){WB.hp=0;WB.mx=0;WB.tp=[];WB.you=[0,0]}
      wbHud();wbRender();break;
    case 'wbn':say(String(m.m),m.c||'#ffd24a',m.b?12000:8000);if(m.b)wbBanner(String(m.m),m.c);break;
    case 'wbd':WB.hp=+m.hp||0;WB.mx=+m.mx||0;WB.tot=+m.tot||0;WB.tp=(m.tp||[]).map(e=>({n:String(e[0]),d:+e[1]||0}));WB.you=m.you||[0,0];wbHud();wbRender();break;
    case 'wbc':for(const e of (m.c||[]))wbChestAdd(e);break;
    case 'wbg':{const c=wbChestById(m.i);if(c&&c.req){c.req=0;treBegin(c,+m.d||WB_DUR[c.rar])}break}
    case 'wbl':{
      const c=wbChestById(m.i);if(!c)break;
      if(c.lockBy)WB.locked.delete(c.lockBy);
      c.lockBy=m.p|0;if(c.lockBy)WB.locked.add(c.lockBy);
      if(!c.lockBy)c.req=0;break}
    case 'wbx':{
      const c=wbChestById(m.i);if(!c)break;
      const mine=TRE.op&&TRE.op.t===c;
      if(c.lockBy)WB.locked.delete(c.lockBy);
      wbChestRemove(c);
      if(m.n)say(String(m.n)+' took a World Boss chest!'+(mine?' You were too slow.':''),'#ffc43d',6000);
      else say('A World Boss chest crumbled away.','#8d9aa2',4000);
      break}
    case 'wbok':{const c=wbChestById(m.i);if(c){c.rar=m.r|0;wbChestRemove(c);wbGive(c)}break}
    case 'wbrw':{
      const r={c:Math.max(0,+m.c||0),o:Math.max(0,+m.o||0),p:Math.max(0,m.p|0),tp:Math.max(0,m.tp|0),e:Math.max(0,m.e|0)*EGG_MULT,g:m.g===undefined?-1:m.g|0,gl:Array.isArray(m.gl)?m.gl.slice(0,8).map(x=>Math.max(0,Math.min(3,x|0))):[]};
      let t=dqPay(r);for(const f of r.gl)t+=(t?', ':'')+dqGear(f); /* v5_580 Rift: one gear piece per entry of gl (its rarity floor) */
      if(r.gl.length){const it=rollPetGear(Math.max(1,curWorld===ARENA?1:curWorld),.3+rnd()*.5,Math.max(rollRarity(),...r.gl));takePetGear(it);t+=(t?', ':'')+petGrName(it)} /* v5_669 */
      {const tt=tixTxt([m.rt|0,m.dt|0]);if(tt)t+=(t?', ':'')+tt} /* v5_589 the server already paid the tickets, this only shows them */
      if(m.gm){const g=gemTake(String(m.gm));if(g)t+=(t?', ':'')+g} /* v5_709 */
      if(RF.on){RF.rw={r,t};if(RF.rs)rfResult()} /* v5_574 a Rift reward: shown in the Rift result window */
      say(String(m.n||'World Boss reward')+': '+t+'.','#ffd24a',9000);bagLog(String(m.n||'World Boss reward')+': '+t,'#ffd24a');save();break}
  }
}
/* a chest you finished opening: the server said it is yours. Richer than a rooftop cache, Epic / Legendary. */
function wbGive(t){
  const w=W[curWorld],L=Math.round((w.lo+w.hi)/2),r=t.rar,k=[5,8,12,20][r],pk=[1.5,2,3,4][r],col=RAR[r].c;
  const coins=Math.round((2+L*2)*(35+rnd()*10)*k),ore=Math.max(3,Math.round((6+L/14)*k*(.8+rnd()*.4)));
  P.coins=Math.min(2e9,P.coins+coins);lootIcon('c','&#9679;',coins,'#ffc43d');
  P.ore=Math.min(2e9,P.ore+ore);lootIcon('o','&#9670;',ore,'#7fe0ee');
  addPot('hp',Math.round((4+Math.floor(rnd()*3))*pk));addPot('qi',Math.round((4+Math.floor(rnd()*3))*pk));addPot('tp',1+r);
  const eggs=(r>=3?3:1)*EGG_MULT;P.eggs=(P.eggs|0)+eggs;
  const gears=[];
  for(let i=0;i<(r>=3?2:1);i++){
    const useSet=(r>=3&&i===0)||rnd()<.4,sid=useSet?setForWorld(curWorld):0,q=GEAR[Math.floor(rnd()*GEAR.length)];
    let gr=sid?rollSetRarity():Math.max(2,rollRarity());if(!sid&&r>=3)gr=Math.max(gr,3);
    const it=rollGear(q,curWorld,Math.min(1,.5+rnd()*.5),gr,sid);gears.push(gearName(q,it));takeGear(it);
  }
  takePetGear(rollPetGear(Math.max(1,curWorld),Math.min(1,.5+rnd()*.5),Math.max(2,rollRarity()))); /* v5_669 */
  const gem=gemBoxRoll(); /* v5_710 gems (up to Legendary) come only from these chests */
  const nm='World Boss '+RAR[r].n+' chest',txt=nm+': +'+coins.toLocaleString()+' coins, +'+ore.toLocaleString()+' ore, '+eggs+' Pet Egg'+(eggs>1?'s':'')+', '+gears.join(', ')+(gem?', '+gem:'');
  say(txt,col,12000);bagLog(txt,col);
  const n=2+r;pop(P.x,P.y-50,nm+'!',col,18+r);ring(P.x,P.y,120+20*r,col);ring(P.x,P.y,70,'#ffffff');spark(P.x,P.y,col,24+8*n,240,1,3.4,130);spark(P.x,P.y,'#ffffff',12+4*n,160,.8,2.8,110);shake=Math.max(shake,.3);
  SFX('levelup');save();
}
/* ---- HUD: boss HP bar + top damage, only in the realm of the live boss ---- */
function wbHud(force){ /* v5_578 movable + foldable like the Rift panel (dragHudMake / dragHudSet in 04_rift.js, saved as woa_wbhud) */
  let h=$('wbHud');
  const on=WB.st===2&&curWorld===WB.w&&started&&WB.mx>0&&!RF.on; /* v5_573 not inside a Rift run */
  if(!on){if(h)h.hidden=true;return}
  if(!h)h=dragHudMake('wbHud','#ff6a4a','woa_wbhud','#ff9a6a');
  h.hidden=false;
  const pc=Math.max(0,Math.min(100,WB.hp/WB.mx*100)),left=Math.max(0,WB.e-wbNow());
  const tag=Math.floor(left/60)+':'+String(Math.floor(left%60)).padStart(2,'0');
  let s='<div style="height:9px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden;margin:3px 0"><i style="display:block;height:100%;width:'+pc.toFixed(1)+'%;background:linear-gradient(90deg,#ff6a4a,#ffc43d)"></i></div>'
   +'<div style="display:flex;justify-content:space-between"><span>'+lbFmt(WB.hp)+' / '+lbFmt(WB.mx)+'</span><span>You: '+lbFmt(WB.you[0])+(WB.you[1]?' (#'+WB.you[1]+')':'')+'</span></div>';
  if(WB.tp.length)s+='<div style="margin-top:3px;color:#9aa7ae">'+WB.tp.map((e,i)=>(i+1)+'. '+e.n+' '+lbFmt(e.d)).join(' \u00b7 ')+'</div>';
  dragHudSet(h,'WORLD BOSS','WORLD BOSS',tag,s,()=>wbHud(1),force);
}
/* ---- window ---- */
let WB_UI=null;
function wbUi(){
  if(WB_UI)return WB_UI;
  const el=document.createElement('div');el.className='modal';el.id='wbw';el.hidden=true;
  el.innerHTML='<div class="card panel" style="width:min(520px,96vw);max-height:92vh;display:flex;flex-direction:column;gap:8px;padding:12px;overflow:hidden"><div class="bagtop"><h2>World Boss</h2></div><div id="wbBody" style="overflow:auto;display:flex;flex-direction:column;gap:8px;font:500 13px var(--body);color:var(--paper)"></div><div class="bagbtns" style="display:flex;justify-content:space-between"><button class="btn pri" id="wbGo" type="button" style="min-height:0;padding:3px 12px;font-size:12px">Travel there</button><button class="btn" id="wbX" type="button" style="min-height:0;padding:3px 12px;font-size:12px">Close</button></div></div>';
  ($('wmap')?$('wmap').parentNode:document.body).appendChild(el);
  el.addEventListener('pointerdown',e=>{if(e.target===el)wbClose()});
  $('wbX').addEventListener('click',wbClose);
  $('wbGo').addEventListener('click',()=>{if(WB.w&&WB.w!==curWorld){wbClose();enterWorld(WB.w)}});
  addEventListener('keydown',e=>{if(e.key==='Escape'&&!el.hidden)wbClose()});
  WB_UI=el;return el;
}
function wbOpen(){
  if(!started)return;
  if(!(NET.on&&NET.joined)){say('The World Boss needs the multiplayer server.','#8d9aa2');return}
  const el=wbUi();$('menu').hidden=true;el.hidden=false;netSend({t:'wb'});wbRender();
}
function wbClose(){if(WB_UI)WB_UI.hidden=true}
const wbRealmName=i=>'World '+i+(W[i]?' \u00b7 '+W[i].n:'');
function wbRender(){
  if(!WB_UI||WB_UI.hidden)return;
  const b=$('wbBody'),row=(t,c)=>'<div'+(c?' style="color:'+c+'"':'')+'>'+t+'</div>',fmtT=s=>{s=Math.max(0,Math.floor(s));const h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+'h ':'')+m+'m '+String(s%60).padStart(2,'0')+'s'};
  if(!WB.got){b.innerHTML=row('Loading\u2026');return}
  let s='';
  if(WB.st===2){
    const left=WB.e-wbNow();
    s+=row('<b style="color:#ff6a4a">LIVE NOW</b> in <b>'+wbRealmName(WB.w)+'</b> \u00b7 '+fmtT(left)+' left');
    if(curWorld===WB.w&&WB.mx>0)s+=row('Boss HP '+lbFmt(WB.hp)+' / '+lbFmt(WB.mx)+' \u00b7 your damage '+lbFmt(WB.you[0])+(WB.you[1]?' (rank #'+WB.you[1]+')':''));
    if(WB.tp.length)s+=row('Top damage: '+WB.tp.map((e,i)=>(i+1)+'. '+e.n+' '+lbFmt(e.d)).join(' \u00b7 '),'#9aa7ae');
  }else{
    const left=WB.nk-wbNow();
    s+=row('Next World Boss in <b>'+fmtT(left)+'</b> in <b>'+wbRealmName(WB.nw)+'</b>'+(WB.st===1?' <b style="color:#ff9a6a">(soon!)</b>':''));
  }
  s+=row('A World Boss appears every 4 hours (00:00, 04:00 \u2026 UTC) in a different realm. Hit it as much as you can: everybody who deals at least 0.5% of the total damage gets coins, ore, potions, Pet Eggs and gear, more for a bigger share (2% / 5% / 10%+), and the top 3 get extra.','#9aa7ae');
  s+=row('When the boss dies it leaves <b>special chests</b> (Legendary and Epic) on the ground. Anybody can take one: stand next to it and keep still while it opens. While you open it the others cannot, unless they <b>hit you</b>, which cancels it. First to finish takes it. They crumble after 10 minutes.','#9aa7ae');
  if(WB.last){
    const l=WB.last;s+=row('<b>Last World Boss</b> ('+wbRealmName(l.w)+'): '+(l.ok?'<span style="color:#8ff0c4">defeated</span>':'<span style="color:#ff9a6a">time ran out</span>'));
    (l.top||[]).forEach((e,i)=>{s+=row((i+1)+'. '+e[0]+' \u2014 '+lbFmt(+e[1]),i<3?'#ffd24a':'')});
  }
  b.innerHTML=s;
  const go=$('wbGo'),tw=WB.st===2?WB.w:WB.nw;go.hidden=!(WB.st===2&&WB.w!==curWorld);go.textContent='Travel to '+wbRealmName(tw);
}
let wbT=0;
function wbTick(dt){
  wbT+=dt;if(wbT<1)return;wbT=0;
  if(WB.st===2||(WB_UI&&!WB_UI.hidden))wbHud();
  if(WB_UI&&!WB_UI.hidden)wbRender();
}
function wbCmd(){wbOpen()}
