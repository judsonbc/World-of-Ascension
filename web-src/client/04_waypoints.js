/* ---------- v5_469 REALM WAYPOINTS (fast travel) ----------
   The first time you step into a realm (zone ring) of a world, the spot where you entered it becomes that realm's WAYPOINT (diamond on the world map, saved with the character).
   World map (click the minimap): click a diamond -> menu with Move and Fast travel; or chat: /wp lists them, /wp 2 travels to number 2.
   Fast travel = the Home Scroll channel (stand still TP_CHANNEL s, moving cancels it) with its own cooldown. Same world only; not in the Arena. Positions are stored as the player stood there (checked with freeDest). */
/* ---------- v5_470 EXTRA WAYPOINTS (bought) ----------
   Besides the free realm waypoint, each world allows WPX_MAX (5) extra waypoints that you BUY with coins at the spot where you stand
   (world map: 'Add waypoint here', or chat: /wp add). The price grows with the distance from the hub (WPX_BASE x level x (0.5 .. 3.0)).
   They are gold diamonds on the map (the free realm waypoints stay green). A bought waypoint can be deleted from its map menu (/wp del N), no refund,
   which frees the slot. Fast travel works the same as for realm waypoints. Saved with the character as 'wx'. */
const WPX_MAX=5,WPX_BASE=40,WPX_MIN_GAP=300,WPX_COL='#ffcf5a';
const WP={d:{},x:{},cd:0,t:0,dest:null,ask:null},WP_CD=30;
function wpSave(){const o=[];for(const w in WP.d)for(const z in WP.d[w]){const p=WP.d[w][z];o.push([w|0,z|0,Math.round(p[0]),Math.round(p[1])])}return o}
function wpxSave(){const o=[];for(const w in WP.x)for(const p of WP.x[w])o.push([w|0,Math.round(p[0]),Math.round(p[1])]);return o}
function wpxLoad(a){
  WP.x={};if(!Array.isArray(a))return;
  for(const r of a.slice(0,200)){
    if(!Array.isArray(r))continue;const w=r[0]|0,x=+r[1],y=+r[2];
    if(!(w>=0&&w<NW)||w===ARENA||!isFinite(x)||!isFinite(y))continue;
    const L=WP.x[w]=WP.x[w]||[];if(L.length<WPX_MAX)L.push([x,y]);
  }
}
function wpLoad(a){
  WP.d={};WP.dest=null;if(!Array.isArray(a))return;
  for(const r of a.slice(0,400)){
    if(!Array.isArray(r))continue;const w=r[0]|0,z=r[1]|0,x=+r[2],y=+r[3];
    if(!(w>=0&&w<NW)||w===ARENA||!(z>=0&&z<=20)||!isFinite(x)||!isFinite(y))continue;
    (WP.d[w]=WP.d[w]||{})[z]=[x,y];
  }
}
/* the waypoints of the current world: [{k ('r3' realm waypoint / 'e1' bought), z (realm), x, y, n (name), lv, extra}], realm waypoints first (nearest realm first), then the bought ones */
function wpList(){
  const m=WP.d[curWorld]||{},out=[];
  if(curWorld===ARENA)return out;
  for(const z in m){const zi=z|0,p=m[z],Z=ZONES[zi];out.push({k:'r'+zi,z:zi,x:p[0],y:p[1],n:(Z&&Z.n)||('Realm '+(zi+1)),lv:Z?Z.lv:0,extra:false})}
  out.sort((a,b)=>a.z-b.z);
  (WP.x[curWorld]||[]).forEach((p,i)=>{const zi=zoneIdxAt(p[0],p[1]),Z=ZONES[zi];out.push({k:'e'+i,z:zi,x:p[0],y:p[1],n:'Waypoint '+(i+1)+' \u00b7 '+((Z&&Z.n)||('Realm '+(zi+1))),lv:Z?Z.lv:0,extra:true})});
  return out;
}
/* price of a bought waypoint where you stand: distance from the hub decides (0.5x next to the hub .. 3x at the rim) */
function wpxCost(x,y){const f=clamp((dist(x,y,C,C)-TOWN)/Math.max(1,RIM-TOWN),0,1);return Math.max(100,Math.round(P.lvl*WPX_BASE*(.5+2.5*f)))}
/* can a waypoint be bought here? returns '' or the reason it cannot */
function wpxWhy(){
  if(!started||P.dead>0||P.xfer)return 'You cannot do that right now.';
  if(curWorld===ARENA)return 'No waypoints in the Arena.';
  if(inTown())return 'The hub is safe ground: use the Home Scroll. Walk out into a realm to add a waypoint.';
  if((WP.x[curWorld]||[]).length>=WPX_MAX)return 'All '+WPX_MAX+' extra waypoints of this world are used. Delete one first (world map: click a gold diamond > Delete, or /wp del N).';
  for(const q of wpList())if(dist(P.x,P.y,q.x,q.y)<WPX_MIN_GAP)return 'There is already a waypoint here ('+q.n+'). Move a little further away.';
  return '';
}
function wpxBuy(){
  const why=wpxWhy();if(why){say(why,'#ff9a7a');return false}
  const f=freeDest(P.x,P.y),c=wpxCost(f.x,f.y);
  if(P.coins<c){say('A waypoint here costs '+c.toLocaleString()+' coins (you have '+P.coins.toLocaleString()+').','#ff9a7a');return false}
  P.coins-=c;achCount('wx');const L=WP.x[curWorld]=WP.x[curWorld]||[];L.push([f.x,f.y]);
  const n='Waypoint '+L.length;
  say(n+' added where you stand (-'+c.toLocaleString()+' coins). It is a gold diamond on the world map.',WPX_COL,7000);
  bagLog('Bought '+n+' (-'+c.toLocaleString()+' coins)',WPX_COL);
  pop(P.x,P.y-50,n,WPX_COL,15);ring(P.x,P.y,80,WPX_COL);ring(P.x,P.y,50,'#ffffff');spark(P.x,P.y,WPX_COL,22,200,.9,3,100);
  save();return true;
}
function wpxDel(i){
  const L=WP.x[curWorld]||[];if(!(i>=0&&i<L.length))return false;
  L.splice(i,1);if(!L.length)delete WP.x[curWorld];
  say('Waypoint deleted (no refund). Extra waypoints left to use: '+(WPX_MAX-L.length)+'.','#8d9aa2');save();return true;
}
function wpTick(dt){
  if(WP.cd>0)WP.cd-=dt;
  if(P.dead>0&&WP.dest){WP.dest=null;P.tp=0} /* died while channelling */
  WP.t+=dt;if(WP.t<.5)return;WP.t=0;
  if(!started||P.dead>0||P.xfer||curWorld===ARENA||inTown()||(P.jz||0)>STEP)return;
  const z=zoneIdxAt(P.x,P.y),m=WP.d[curWorld]||(WP.d[curWorld]={});
  if(m[z])return;
  const f=freeDest(P.x,P.y);m[z]=[f.x,f.y];
  const n=(ZONES[z]&&ZONES[z].n)||'this realm';
  say('Waypoint discovered: '+n+'. Open the world map (click the minimap) or type /wp to fast travel.','#8ff0c4',7000);
  pop(P.x,P.y-50,'Waypoint: '+n,'#8ff0c4',15);ring(P.x,P.y,80,'#8ff0c4');ring(P.x,P.y,50,'#ffffff');spark(P.x,P.y,'#8ff0c4',22,200,.9,3,100);
  saveSoon();
}
function wpGo(k){
  if(!started||P.dead>0||P.xfer)return;
  if(typeof k==='number')k='r'+k;
  const q=wpList().find(w=>w.k===k),p=q?[q.x,q.y]:null,z=q?q.z:0;
  if(!p||curWorld===ARENA){say('That waypoint is not discovered yet.','#8d9aa2');return}
  if(P.tp>0){say('You are already teleporting.','#8d9aa2');return}
  if(WP.cd>0){say('Fast travel is recharging ('+Math.ceil(WP.cd)+'s).','#8d9aa2');return}
  if(dist(P.x,P.y,p[0],p[1])<250){say('You are already close to that waypoint. Just walk.','#8d9aa2');return}
  const n=q.n||'the waypoint';
  WP.dest={x:p[0],y:p[1],n:n};P.tp=TP_CHANNEL;P.tpx=P.x;P.tpy=P.y;P.target=null;P.task=null;P.mine=0;P.mv=null;P.arRun=null;P.fol=null;
  say('Fast travel to '+n+' in '+TP_CHANNEL+'s\u2026 stay still.','#8ff0c4');
}
/* called by finishTp when the channel was a fast travel (no scroll is used) */
function wpFinish(){
  const d=WP.dest;WP.dest=null;if(!d)return;
  WP.cd=WP_CD;achCount('ft');
  spark(P.x,P.y,'#ffffff',30,260,.9,3.4,120);ring(P.x,P.y,90,'#ffffff');ring(P.x,P.y,60,'#8ff0c4');
  const f=freeDest(d.x,d.y);P.x=f.x;P.y=f.y;P.target=null;P.mv=null;P.task=null;P.mine=0;P.arRun=null;stopMine();
  if(auto){auto=false;$('bAuto').classList.remove('on');say('Auto-hunt turned off after teleporting.','#8d9aa2')}
  spark(P.x,P.y,'#ffffff',30,260,1,3.4,120);spark(P.x,P.y,'#8ff0c4',24,180,1,3,90);ring(P.x,P.y,100,'#ffffff');ring(P.x,P.y,70,'#8ff0c4');shake=Math.max(shake,.2);pop(P.x,P.y-40,d.n,'#8ff0c4',16);
  save();
}
/* chat: /wp (list), /wp N (travel to number N of the list), /wp add (price), /wp add yes (buy here), /wp del N (delete bought waypoint number N of the list) */
function wpCmd(a,b){
  const L=wpList(),sub=(a||'').toString().toLowerCase();
  if(sub==='add'){
    const why=wpxWhy();if(why){say(why,'#ff9a7a');return}
    const c=wpxCost(P.x,P.y),left=WPX_MAX-(WP.x[curWorld]||[]).length;
    if((b||'').toString().toLowerCase()==='yes'){wpxBuy();return}
    say('A waypoint where you stand costs '+c.toLocaleString()+' coins ('+left+' of '+WPX_MAX+' free slots). Type /wp add yes to buy it.',WPX_COL,8000);return}
  if(sub==='del'||sub==='delete'){
    const q=L[(b|0)-1];if(!q||!q.extra){say('Pick a bought (gold) waypoint: /wp del N, with N from the /wp list.','#ff9a7a');return}
    wpxDel(+q.k.slice(1));return}
  if(!L.length){say('No waypoints in this world yet. Walk into a realm to discover its waypoint, or type /wp add to buy one where you stand.','#8d9aa2');return}
  if(sub!==''&&/^\d+$/.test(sub)){const q=L[(sub|0)-1];if(!q){say('No waypoint number '+sub+'. Type /wp for the list.','#8d9aa2');return}wpGo(q.k);return}
  say('Waypoints in '+W[curWorld].n+': '+L.map((q,i)=>(i+1)+') '+q.n+(q.extra?' [bought]':' (Lv '+q.lv+'+)')).join(' \u00b7 ')+'   \u2014 /wp N travels, /wp add buys one here, /wp del N deletes a bought one.',WPX_COL,10000);
}
