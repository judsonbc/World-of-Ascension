/* ---------- v5_557 CLAN WAR window (the "War" tab of the Clan window). Server side: clanwar.go (read the header comment there). ----------
   The Leader declares war on another clan for CW.cost coins (paid here FIRST, given back when the server refuses with {t:'cwno'}). A clan can be in 5 wars at once.
   After a 2 minute countdown the war is live for 60 minutes: members of the two clans can attack each other outside the hub (pvpRule), every PvP kill that pays a bounty scores 1 point.
   The clan with more points wins: clan points (clan level), coins + ore for every winning member who scored, wins / losses / draws and a title on the War Ranking board. */
const CW={w:[],en:new Set(),cp:0,lv:1,st:[0,0,0],tt:'',cost:10000000,h:[],off:0,pend:null,board:null,key:''}; /* w = [{id,enemy,state 0 countdown / 1 live,s,e,my,their,mine}], en = enemy member names (lower case) while a war is live */
const CW_RED='#b3121b'; /* v5_558 dark red name + health bar of a player from a clan you are at war with (live war) */
const cwEnemy=q=>CW.en.size>0&&CW.en.has(String(q.name).toLowerCase());
const cwNow=()=>Date.now()/1000+CW.off;
function cwFmt(sec){sec=Math.max(0,Math.floor(sec));const h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),s=sec%60;return h>0?h+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'):m+':'+String(s).padStart(2,'0')}
function cwNet(m){
  switch(m.t){
    case 'cw':{
      CW.off=(+m.now||Date.now()/1000)-Date.now()/1000;CW.cost=+m.cost||CW.cost;
      CW.w=(m.w||[]).map(e=>({id:e[0],enemy:String(e[1]),state:e[2]|0,s:+e[3]||0,e:+e[4]||0,my:e[5]|0,their:e[6]|0,mine:!!e[7]}));
      CW.en=new Set((m.en||[]).map(n=>String(n).toLowerCase()));
      CW.cp=m.cp|0;CW.lv=m.lv|0||1;CW.st=(m.st||[0,0,0]).map(x=>x|0);CW.tt=String(m.tt||'');CW.h=(m.h||[]).map(String);
      if(P.target&&P.target.isPl&&!pvpOk(P.target))P.target=null;
      if(!CW.en.size&&PVPLVL<=0&&PVPMODE){PVPMODE=false;pvpUI(true)} /* v5_558 the war ended while 'ATK Players Only' was on in Peaceful mode */
      cwRender();break}
    case 'cwb':CW.board=(m.b||[]).map(e=>({n:String(e[0]),tt:String(e[1]),w:e[2]|0,l:e[3]|0,d:e[4]|0,cp:e[5]|0,lv:e[6]|0,m:e[7]|0}));CW.key='';cwRender();break;
    case 'cwpay':if(CW.pend){CW.pend=null}save();say('War declared on '+String(m.n)+' ('+(+m.c).toLocaleString()+' coins paid). Fighting starts soon!','#ff8a7a',9000);bagLog('-'+(+m.c).toLocaleString()+' coins (Clan War declared on '+String(m.n)+')','#ff8a7a');break;
    case 'cwno':if(CW.pend){P.coins+=CW.pend.cost;CW.pend=null;save()}CW.key='';cwRender();break; /* the server said why with a normal message */
    case 'cwrw':{const c=Math.max(0,+m.c||0),o=Math.max(0,+m.o||0);if(c||o){P.coins+=c;P.ore+=o;save();say('Clan War reward: +'+c.toLocaleString()+' coins, +'+o+' ore','#ffc43d',9000);bagLog('+'+c.toLocaleString()+' coins, +'+o+' ore (Clan War reward)','#ffc43d')}break}
  }
}
function cwDeclare(name){
  name=String(name).trim();if(!name)return;
  if(!(NET.on&&NET.joined)){say('Clans need the multiplayer server.','#8d9aa2');return}
  if(CL.r!==3){say('Only the clan Leader can declare war.','#8d9aa2');return}
  if(CW.pend){say('Your last declaration is still being processed.','#8d9aa2');return}
  if(CW.w.length>=5){say('Your clan is already in 5 wars.','#8d9aa2');return}
  if(P.coins<CW.cost){say('A declaration of war costs '+CW.cost.toLocaleString()+' coins (you have '+P.coins.toLocaleString()+').','#ff9a8a',6000);return}
  if(!confirm('Declare war on the clan "'+name+'"?\n\nIt costs '+CW.cost.toLocaleString()+' coins, paid now and not refunded. Fighting starts in 2 minutes and lasts 60 minutes. The clan with more PvP kills wins.'))return;
  CW.pend={cost:CW.cost};P.coins-=CW.cost;netSend({t:'clan',m:'war',name:name});
  setTimeout(()=>{if(CW.pend&&CW.pend.cost===CW.cost){CW.pend=null}},20000); /* no answer at all: the coins are not given back automatically (the server may have taken the declaration); ask an admin */
}
function cwRender(){
  const pg=$('cuWr');if(!pg)return;
  const lead=CL.r===3&&!!CL.c;
  const key=JSON.stringify([NET.on&&NET.joined,CL.c,lead,CW.w,CW.cp,CW.lv,CW.st,CW.tt,CW.h,CW.board,CW.cost,!!CW.pend]);
  if(key===CW.key)return;
  let draft='',focus=false;const old=pg.querySelector('input');if(old){draft=old.value;focus=document.activeElement===old}
  CW.key=key;pg.innerHTML='';
  if(!(NET.on&&NET.joined)){const b=cuBox('Clan War');b.appendChild(cuEl('span','cu-hint','Clan War needs the multiplayer server.'));pg.appendChild(b);return}
  let inp=null;
  if(CL.c){
    const sb=cuBox('Your clan at war');
    const r1=cuEl('div','cu-req');r1.appendChild(cuEl('span','cu-nm',CL.c+(CW.tt?' · '+CW.tt:'')));r1.appendChild(cuEl('span','cu-lv','Clan Lv '+CW.lv));sb.appendChild(r1);
    const r2=cuEl('div','cu-req');r2.appendChild(cuEl('span','cu-nm','Clan points'));r2.appendChild(cuEl('span','cu-lv',CW.cp.toLocaleString()));sb.appendChild(r2);
    const r3=cuEl('div','cu-req');r3.appendChild(cuEl('span','cu-nm','Record (won / lost / drawn)'));r3.appendChild(cuEl('span','cu-lv',CW.st[0]+' / '+CW.st[1]+' / '+CW.st[2]));sb.appendChild(r3);
    pg.appendChild(sb);
    const wb=cuBox('Wars ('+CW.w.length+'/5)');
    if(!CW.w.length)wb.appendChild(cuEl('span','cu-hint','No wars right now.'));
    for(const w of CW.w){
      const r=cuEl('div','cu-req');
      r.appendChild(cuEl('span','cu-nm',(w.state?'⚔ ':'⏳ ')+w.enemy));
      const sc=cuEl('span','cu-lv',w.state?w.my+' : '+w.their:'');r.appendChild(sc);
      const t=cuEl('span','cu-lv cw-t');t.dataset.s=String(w.s);t.dataset.e=String(w.e);t.dataset.st=String(w.state);r.appendChild(t);
      wb.appendChild(r);
    }
    wb.appendChild(cuEl('span','cu-hint','Countdown: starts in 2 minutes. Live: the two clans can attack each other outside the hub (even in Lawful mode, not Peaceful) and every PvP kill scores 1 point (the same player only once a minute). The war lasts 60 minutes.'));
    pg.appendChild(wb);
    if(lead){
      const d=cuBox('Declare war');
      inp=cuAdd(d,'Clan name','Declare','Declare war on this clan',v=>cwDeclare(v));
      d.appendChild(cuEl('span','cu-hint','Costs '+CW.cost.toLocaleString()+' coins each (paid now, not refunded). Up to 5 wars at once. Only the Leader can declare. Exact clan name: see the Clan List.'));
      d.appendChild(cuBtn('Open the Clan List','','See every clan',()=>lsOpen(true)));
      pg.appendChild(d);
    }else pg.appendChild(cuEl('span','cu-hint','Only the clan Leader can declare war.'));
    const rw=cuBox('Rewards');
    rw.appendChild(cuEl('span','cu-hint','Winner: +50 clan points (+5 per point scored), and every member who scored gets 200,000 coins + 100,000 per point (max 10) and 20 ore + 5 per point. Loser +10 clan points. A tie is a draw (+10 each, no coins). Clan Lv = 1 + sqrt(points / 25).'));
    pg.appendChild(rw);
    if(CW.h.length){const hb=cuBox('Last results');for(const x of CW.h.slice().reverse()){const r=cuEl('div','cu-req');r.appendChild(cuEl('span','cu-nm',x));hb.appendChild(r)}pg.appendChild(hb)}
  }else pg.appendChild(cuEl('span','cu-hint','Join or found a clan to take part in Clan Wars.'));
  const bd=cuBox('War ranking');
  bd.appendChild(cuBtn(CW.board?'Refresh ranking':'Show ranking','','Top 30 clans by wins',()=>clSend('wboard')));
  if(CW.board){
    if(!CW.board.length)bd.appendChild(cuEl('span','cu-hint','No clan has fought a war yet.'));
    CW.board.forEach((c,i)=>{const r=cuEl('div','cu-req');r.appendChild(cuEl('span','cu-rk',(i+1)+'.'));r.appendChild(cuEl('span','cu-nm',c.n+(c.tt?' · '+c.tt:'')));r.appendChild(cuEl('span','cu-lv',c.w+'-'+c.l+'-'+c.d+' · Lv '+c.lv));r.title=c.cp.toLocaleString()+' clan points · '+c.m+' members';bd.appendChild(r)});
  }
  pg.appendChild(bd);
  cwTick();
  if(inp&&draft){inp.value=draft;if(focus)inp.focus()}
}
function cwTick(){
  const now=cwNow();
  for(const t of document.querySelectorAll('#cuWr .cw-t')){const s=+t.dataset.s,e=+t.dataset.e,st=t.dataset.st==='1'||now>=s;t.textContent=now>=e?'ending…':st?'ends in '+cwFmt(e-now):'starts in '+cwFmt(s-now)}
}
setInterval(()=>{if(!CU.box.hidden)cwTick()},1000);
