/* v5_617 PET ADVENTURES: expeditions (P.petEx = [{k,t:end ms,h:hours}]) and races (P.petRc = {d:UTC day,n:runs today}). Client only, saved with the character. */
const PET_EX_MAX=3,PET_EX_H=[1,4,8],PET_RACE_DAY=5;
let petExPick='',petAdvSnap='';
function parsePetEx(a){return (Array.isArray(a)?a:[]).filter(x=>x&&petKeyClean(x.k)&&x.t>0&&PET_EX_H.includes(x.h)).slice(0,PET_EX_MAX).map(x=>({k:x.k,t:+x.t,h:x.h}))}
function parsePetRc(o){return{d:(o&&o.d)|0,n:(o&&o.n)|0}} /* also used for P.petAr (Pet Arena runs today) */
const petExList=()=>P.petEx||(P.petEx=[]),petAway=k=>petExList().some(x=>x.k===k);
function petExReward(k,h){const c=petParse(k).c,m=h*(1+petLvOf(k)/100);return{food:Math.round((1+c*.5)*m),ore:Math.round((2+c)*m),coins:Math.round((1+c*.5)*m)*potPrice()}}
const petRewTxt=r=>r.food+' Food'+(r.ore?', '+r.ore+' Ore':'')+(r.coins?', '+r.coins.toLocaleString()+' coins':'');
function petGive(r){P.pots.pf=(P.pots.pf|0)+r.food;P.ore+=r.ore;P.coins+=r.coins}
function petExSend(k,h){
  if(!(petsObj()[k]>0)||k===P.pet||petAway(k)||petExList().length>=PET_EX_MAX)return;
  petExList().push({k,t:Date.now()+h*36e5,h});petExPick='';save();petDepart(k,h);
}
/* v5_633 a picture of the world where you stand, without your own character and pet (they would cover the pet that leaves). '' = no picture. */
function petShot(){
  const hidden=[];
  try{
    if(!MODE3D)return cv.toDataURL('image/jpeg',.85);
    if(!T3.r)return '';
    for(const o of [T3.pl,T3.pr&&T3.pr.root,T3.petSp])if(o&&o.visible){o.visible=false;hidden.push(o)}
    T3.r.render(T3.sc,T3.cam);
    return T3.r.domElement.toDataURL('image/jpeg',.85); /* read in the same tick: the 3D canvas is cleared afterwards */
  }catch(e){console.warn('world picture',e);return ''}
  finally{for(const o of hidden)o.visible=true}
}
/* v5_629 a 3 s clip after sending a pet: it turns round, hops and runs off down the road */
function petDepart(k,h){
  const T=window.THREE;if(!T||!window.PET3D)return;
  let rd=null,pr=null,raf=0,done=false;const el=nestEl('div'),geos=[],mats=[];el.id='petDep';
  const shut=()=>{if(done)return;done=true;cancelAnimationFrame(raf);if(pr)pr.dispose();geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());if(rd){rd.dispose();rd.forceContextLoss()}el.remove()};
  try{
    if(!petRigFor.ok){PET3D.init(T,LOW);petRigFor.ok=1}
    const p=petParse(k),w=el.appendChild(nestEl('div','pdw'));
    const shot=petShot();
    rd=new T.WebGLRenderer({antialias:true,alpha:!!shot});rd.setPixelRatio(Math.min(2,window.devicePixelRatio||1));w.appendChild(rd.domElement);
    if(shot)rd.domElement.style.background='center/cover no-repeat url('+shot+')';
    w.appendChild(nestEl('b','',petName(p.s,p.c)+' sets out on a '+h+' h expedition'));w.appendChild(nestBtn('Skip','',shut));document.body.appendChild(el);
    const W=rd.domElement.clientWidth,H=rd.domElement.clientHeight;rd.setSize(W,H,false);
    const sc=new T.Scene(),cam=new T.PerspectiveCamera(45,W/H,1,3000);if(!shot){sc.background=new T.Color('#8cc4e8');sc.fog=new T.Fog('#8cc4e8',350,900)}
    cam.position.set(0,105,250);cam.lookAt(0,30,-60);
    sc.add(new T.AmbientLight(0xffffff,.75*LK));const sun=new T.DirectionalLight(0xfff1d8,.8*LK);sun.position.set(200,400,250);sc.add(sun);
    const geo=g=>(geos.push(g),g),mat=c=>{const m=new T.MeshLambertMaterial({color:c});mats.push(m);return m};
    const add=(g,m,x,y,z)=>{const o=new T.Mesh(g,m);o.position.set(x,y,z);sc.add(o);return o};
    let shadow=null;
    if(shot){const m=new T.MeshBasicMaterial({color:0x000000,transparent:true,opacity:.35,depthWrite:false});mats.push(m);shadow=add(geo(new T.CircleGeometry(20,20).rotateX(-Math.PI/2)),m,0,.5,40)}
    else{ /* no picture: a simple road with trees */
    add(geo(new T.PlaneGeometry(2400,2400).rotateX(-Math.PI/2)),mat('#5f9c4a'),0,0,-600);
    add(geo(new T.PlaneGeometry(90,1600).rotateX(-Math.PI/2)),mat('#c9a86a'),0,.6,-600);
    const leaf=geo(new T.ConeGeometry(30,85,7)),lm=mat('#2f6b3a'),trunk=geo(new T.CylinderGeometry(6,8,24,6)),tm=mat('#6b4a2f');
    for(let i=0;i<14;i++){const x=(i%2?1:-1)*(95+(i*37)%80),z=80-i*58;add(trunk,tm,x,12,z);add(leaf,lm,x,62,z)}
    }
    const puff=geo(new T.SphereGeometry(6,8,6)),puffs=[];
    for(let i=0;i<10;i++){const m=new T.MeshBasicMaterial({color:0xf3e6c4,transparent:true,opacity:0,depthWrite:false});mats.push(m);puffs.push(add(puff,m,0,-50,0))}
    pr=PET3D.make(p.s,p.c);const o=pr.root;o.scale.setScalar(34/(pr.fr||1));sc.add(o);
    let t0=0,next=0,n=0;
    const frame=ms=>{
      if(done)return;raf=requestAnimationFrame(frame);if(!t0)t0=ms;
      const t=(ms-t0)/1000,run=Math.max(0,t-1.1),z=40-run*run*150-run*90;
      o.rotation.y=Math.PI*Math.max(0,Math.min(1,(t-.7)/.4));
      o.position.set(Math.sin(run*3)*10,t<.7?Math.abs(Math.sin(t*Math.PI/.35))*22:0,z);
      pr.anim(t,run>0?1:0,0);
      if(shadow)shadow.position.set(o.position.x,.5,z);
      if(run>0&&t>next){next=t+.09;const q=puffs[n++%puffs.length];q.position.set(o.position.x+(Math.random()-.5)*18,6,z+14);q.userData.t=t}
      for(const q of puffs)if(q.userData.t!==undefined){const a=t-q.userData.t;q.material.opacity=Math.max(0,.7-a*1.4);q.scale.setScalar(1+a*3)}
      rd.render(sc,cam);if(t>3.4)shut();
    };
    raf=requestAnimationFrame(frame);
  }catch(e){console.error('pet departure',e);shut()}
}
function petExClaim(i){
  const x=petExList()[i];if(!x||Date.now()<x.t)return;
  const r=petExReward(x.k,x.h),p=petParse(x.k);petExList().splice(i,1);petGive(r);
  say('Your '+petName(p.s,p.c)+' returned with '+petRewTxt(r)+'.','#9ee08a',6000);save();
}
const petRaceUsed=ar=>{const d=Math.floor(Date.now()/864e5),o=ar?P.petAr:P.petRc;return o&&o.d===d?o.n:0};
/* v5_618 live races against players (petrace.go). The server moves the pets; this draws them. */
let petRooms=[],petRoom=null,petFin=null;
/* lv = the pet's growth 0..100. The Arena also counts its Collar and Armor. */
const petStr=ar=>Math.round(Math.max(0,Math.min(100,(petStatMul(petLvOf(P.pet))*petGrowMul(P.pet)*(ar?(petEqMul(P.pet,0)+petEqMul(P.pet,1))/2:1)-1)*(ar?50:30))))||0;
const petPr=(w,i,ar)=>netSend({t:'prc',w,i:i|0,lv:petStr(ar)});
function petRaceNet(m){
  if(m.t==='prk'){petLobCands=m.a;petLobUi();return}
  if(m.t==='pri'){petInviteUi(m);return}
  if(m.t==='prs'){petRooms=m.rooms;petRoom=null}else if(m.t==='prl')petRoom=m;else{petRoom=null;petLobUi();if(m.ar)petArenaDraw(m);else petRaceDraw(m);if(m.t!=='prf')return;petRaceBanner(m,petRaceWin(m))}
  petLobUi();if(nestTab==='adv')nestRender();
}
/* v5_621 the race lobby, laid out like the Rift raid lobby: racer slots on the left, race info, rewards and Leave / Start on the right */
let petLobCands=null;
const petInvited=new Map(); /* 'lobby:player' -> when the invite was sent; it lasts as long as the invite popup (30 s) */
function petInviteUi(m){
  const d=nestEl('div');d.id='petInv';d.appendChild(nestEl('span','',m.n+' invites you to a pet '+(m.ar?'arena fight':'race')+'.'));
  d.append(nestBtn('Join','pri',()=>{d.remove();if(P.pet)petPr(2,m.id,m.ar);else say('Summon a pet first.','#8d9aa2')}),nestBtn('No','',()=>d.remove()));
  const old=$('petInv');if(old)old.remove();document.body.appendChild(d);setTimeout(()=>d.remove(),30000);
}
function petLobUi(){
  let w=$('petLob');
  if(!petRoom){if(w)w.remove();petLobCands=null;return}
  if(!w){w=nestEl('div');w.id='petLob';document.body.appendChild(w)}
  w.textContent='';
  const L=petRoom,lead=L.r[0].id===L.you,sl=w.appendChild(nestEl('div','plsl')),inf=w.appendChild(nestEl('div','plin'));
  for(let i=0;i<6;i++){
    const x=L.r[i],d=sl.appendChild(nestEl(x?'div':'button','plslot'+(!x?' em':x.id===L.you?' me':'')));
    d.appendChild(nestEl('b','',x?(i?'':'\u265b ')+x.n:'All  Any  +'));
    if(x){const p=petParse(x.pet);d.appendChild(nestEl('i','','Lv. '+x.lv+' \u00b7 PS '+x.ps.toLocaleString()+' \u00b7 '+petName(p.s,p.c)));if(x.id===L.you)d.appendChild(nestEl('small','','My Character'))}
    else d.onclick=()=>petPr(5);
  }
  if(petLobCands){
    inf.appendChild(nestEl('b','','Invite a player'));
    const free=petLobCands.filter(q=>!L.r.some(x=>x.id===q.id)); /* whoever has accepted leaves the list */
    if(!free.length)inf.appendChild(nestEl('span','','Nobody with a summoned pet is free right now.'));
    for(const q of free){
      const key=L.id+':'+q.id,sent=Date.now()-(petInvited.get(key)||0)<30000,r=inf.appendChild(nestEl('div','plrow'));
      r.append(nestEl('span','',q.n+' \u00b7 Lv. '+q.lv),nestBtn(sent?'Invited':'Invite','',()=>{petPr(6,q.id);petInvited.set(key,Date.now());say('Invite sent to '+q.n+'.','#8fd0ff');petLobUi();setTimeout(petLobUi,30100)},sent));
    }
    inf.appendChild(nestBtn('Back','',()=>{petLobCands=null;petLobUi()}));return;
  }
  const ban=inf.appendChild(nestEl('div','plban'));ban.append(nestEl('b','',L.ar?'Pet Arena \u00b7 pets only':'Recruiting Race'),nestEl('span','',L.ar?'Arena (World 0) \u00b7 2 to 6 pets \u00b7 last pet standing wins':'Rift strip \u00b7 2 to 6 racers \u00b7 Public'));
  inf.appendChild(nestEl('div','plrow','Rewarded '+(L.ar?'fights':'races')+' left today: '+(PET_RACE_DAY-petRaceUsed(L.ar))+' / '+PET_RACE_DAY));
  const au=inf.appendChild(nestEl('div','plrow','Auto-Start When Full')).appendChild(nestBtn(L.auto?'On':'Off',L.auto?'pri':'',()=>petPr(7),!lead));au.setAttribute('aria-pressed',!!L.auto);
  const c=petParse(L.r.find(x=>x.id===L.you).pet).c+1;
  for(const [n,food,ore,coin] of [['1st place',5,3*c,2*c*potPrice()],['2nd place',2,0,0],['3rd and below',1,0,0]]){
    const r=inf.appendChild(nestEl('div','plrow plrw',n));
    for(const [ic,v] of [[ICONS.pf,food],[ICONS.ore,ore],[ICONS.coin,coin]])if(v){const e=r.appendChild(nestEl('span','plic'));e.innerHTML=ic();e.appendChild(nestEl('b','',v.toLocaleString()))}
  }
  const bt=inf.appendChild(nestEl('div','plbt'));
  bt.append(nestBtn('Leave','',()=>petPr(3)),nestBtn('Start','pri',()=>petPr(4),!lead||L.r.length<2));
}
function petRaceWin(m){
  const at=m.r.find(x=>x.id===m.you);if(!at||petRaceUsed(m.ar)>=PET_RACE_DAY)return;
  const c=petParse(at.pet).c+1,r=at.pl===1?{food:5,ore:3*c,coins:2*c*potPrice()}:{food:at.pl===2?2:1,ore:0,coins:0};
  P[m.ar?'petAr':'petRc']={d:Math.floor(Date.now()/864e5),n:petRaceUsed(m.ar)+1};petGive(r);say((m.ar?'Pet Arena':'Pet race')+': you finished #'+at.pl+' and won '+petRewTxt(r)+'.','#ffd36b',6000);save();return petRewTxt(r);
}
/* v5_628 winners banner over the finished race; the race view leaves by itself after a few seconds or with Close */
function petRaceBanner(m,won){
  const v=petR3;if(!v||v.id!==m.id)return;
  setTimeout(()=>{
    if(petR3!==v)return;
    const b=v.el.appendChild(nestEl('div','prwin'));b.appendChild(nestEl('h3','',m.ar?'Arena results':'Race results'));
    for(const x of [...m.r].sort((a,c)=>a.pl-c.pl)){
      const row=b.appendChild(nestEl('div',(x.pl===1?'w1':'')+(x.id===m.you?' me':'')));
      row.append(nestEl('span','',['\ud83e\udd47','\ud83e\udd48','\ud83e\udd49'][x.pl-1]||'#'+x.pl),nestEl('span','',x.n));
    }
    if(won)b.appendChild(nestEl('span','','You won '+won+'.'));
    let left=8;const shut=()=>{clearInterval(timer);if(petR3===v){petR3Shut=v.id;petRaceShut()}};
    const btn=b.appendChild(nestBtn('Close ('+left+')','pri',shut));
    const timer=setInterval(()=>{if(petR3!==v)return clearInterval(timer);if(--left<=0)shut();else btn.textContent='Close ('+left+')'},1000);
  },900);
}
/* v5_619 the race in 3D: its own small scene with the game's PET3D models in a Rift-style corridor. Server messages only set targets. */
let petR3=null,petR3Shut=0;
const PR_LEN=200;
/* v5_621 builds the real Rift strip (terrain, walls, pillars, trees) with the game's own builder, takes the 3D group and puts every global back in the same tick, so the world you are in is untouched */
function petWorldGrab(wi,strip){
  if(!T3.r)init3();
  const arrs=[mons,ores,items,projs,fx,tele,texts,deco,parts,beams,delayed,bld],keep=arrs.map(a=>a.slice()),t3=Object.assign({},T3);
  const g={curWorld,RIM,TYPES,ZONES,BOSSES,STRIP,worldGen,hfn,sel:P.sel,pend:P.pend};
  try{
    buildWorld(wi,[],strip);T3.world=null;rebuild3();
    const wg=T3.world,h=T3.hg,fog=T3.fog.clone();T3.sc.remove(wg);
    /* v5_622 everything solid (same radius rule as walking) and the Rift's own monsters, read while the strip is loaded */
    const kit=kitOf(wi),solid=[],at=p=>strip.y0+p*(strip.y2-strip.y0);
    deco.forEach((d,ix)=>{if(LOW&&ix%3)return;const r=decoR(d,true,kit);if(r>0)solid.push({x:d.x-C,y:C-d.y,rx:r,ry:r})});
    for(const q of bld)solid.push({x:q.x-C,y:C-q.y,rx:q.hw,ry:q.hh||q.hw});
    const types=TYPES,look=(p,boss)=>{const d=at(p);let k=0;while(k<8&&d>=ZD[k])k++;const t=types[boss?boss.ti:k],a={t,col:boss?boss.c:t.c,boss:!!boss,r:boss?30:t.r};return{ti:Math.max(0,types.indexOf(a.t)),col:a.col,boss:a.boss,size:a.r*(a.boss?1.15:1)}};
    return{wg,fog,solid,look,hub:T3.hub,boss:BOSSES,gh:!h?()=>0:(x,z)=>{const c=v=>Math.max(0,Math.min(h.N,Math.round((v+h.S)/h.c)));return h.h[c(z)*(h.N+1)+c(x)]}};
  }finally{
    ({curWorld,RIM,TYPES,ZONES,BOSSES,STRIP,worldGen,hfn}=g);P.sel=g.sel;P.pend=g.pend;Object.assign(T3,t3);
    arrs.forEach((a,i)=>{a.length=0;for(const x of keep[i])a.push(x)});buildDecoGrid();buildBldGrid();
  }
}
/* v5_622 one route per lane that never enters a solid: cheapest way forward row by row (30 units), at most 40 units sideways per row */
function petPath(S,solid,lane){
  const DY=30,DX=20,R=24,rows=Math.ceil((S.y2-S.y0)/DY)+1,half=Math.ceil(S.w2/DX),n=half*2+1,from=[];
  let cost=new Float64Array(n);for(let c=0;c<n;c++)cost[c]=Math.abs((c-half)*DX-lane);
  for(let r=0;r<rows;r++){
    const y=S.y0+r*DY,w=(y<S.y1?S.w1:S.w2)-40,near=solid.filter(s=>Math.abs(s.y-y)<s.ry+R+DY/2),nc=new Float64Array(n),fr=new Int16Array(n);
    for(let c=0;c<n;c++){
      const x=(c-half)*DX;let best=1e12,bc=c;
      for(let k=Math.max(0,c-2);k<=Math.min(n-1,c+2);k++){const v=cost[k]+Math.abs(k-c)*3;if(v<best){best=v;bc=k}}
      const hit=Math.abs(x)>w||near.some(s=>Math.hypot((x-s.x)/(s.rx+R),(y-s.y)/(s.ry+R+DY/2))<1);
      nc[c]=best+Math.abs(x-lane)*.02+(hit?1e7:0);fr[c]=bc;
    }
    cost=nc;from.push(fr);
  }
  const hit=(r,x)=>{const y=S.y0+r*DY;return Math.abs(x)>(y<S.y1?S.w1:S.w2)-40||solid.some(s=>Math.abs(s.y-y)<s.ry+R+DY/2&&Math.hypot((x-s.x)/(s.rx+R),(y-s.y)/(s.ry+R+DY/2))<1)};
  let c=0;for(let k=1;k<n;k++)if(cost[k]<cost[c])c=k;
  const xs=new Array(rows);for(let r=rows-1;r>=0;r--){xs[r]=(c-half)*DX;c=from[r][c]}
  /* v5_627 the grid route zigzags: pull it tight into long soft curves, never into a solid */
  for(let it=0;it<300;it++)for(let r=1;r<rows-1;r++){let x=(xs[r-1]+xs[r+1])/2;x+=(lane-x)*.001;if(!hit(r,x))xs[r]=x}
  const at=i=>xs[Math.max(0,Math.min(rows-1,i))];
  return p=>{const f=Math.max(0,Math.min(rows-1,p*(S.y2-S.y0)/DY)),a=Math.floor(f),u=f-a,p0=at(a-1),p1=at(a),p2=at(a+1),p3=at(a+2);
    return p1+.5*u*(p2-p0+u*(2*p0-5*p1+4*p2-p3+u*(3*(p1-p2)+p3-p0)))};
}
/* v5_623 drag to turn the race camera, wheel or pinch to zoom, double tap to reset */
function petCamBind(v,cv){
  const c=v.cam,pts=new Map();let span=0,tap=0;
  const zoom=k=>{c.zoom=Math.max(.45,Math.min(1.8,c.zoom*k))};
  const gap=()=>{const a=[...pts.values()];return Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)};
  cv.style.touchAction='none';cv.style.cursor='grab';
  cv.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pts.size===2)span=gap();else{const now=Date.now();if(now-tap<300){c.yaw=c.pitch=0;c.zoom=1}tap=now}});
  cv.addEventListener('pointermove',e=>{const q=pts.get(e.pointerId);if(!q)return;e.stopPropagation();const dx=e.clientX-q.x,dy=e.clientY-q.y;q.x=e.clientX;q.y=e.clientY;
    if(pts.size===1){c.yaw-=dx*.007;c.pitch=Math.max(-.5,Math.min(1.2,c.pitch+dy*.005))}
    else if(pts.size===2){const g=gap();if(g>0&&span>0)zoom(span/g);span=g}});
  const up=e=>{pts.delete(e.pointerId)};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
  cv.addEventListener('wheel',e=>{e.preventDefault();e.stopPropagation();zoom(e.deltaY>0?1.1:1/1.1)},{passive:false});
}
/* v5_623 one monster, one frame: wander near home; when a pet comes, walk at it, face it and attack (never past its leash, so it cannot run over the lanes) */
function petMonStep(v,x,t,dt){
  const g=x.g,p=g.position,s=x.s;let near=null,best=x.boss?520:280;
  for(const q of v.pets){const o=q.pr.root.position,k=Math.hypot(o.x-x.hx,o.z-x.hz);if(k<best&&o.z>x.hz-40){best=k;near=o}}
  let tx,tz,sp=x.spd;
  if(near){
    const dx=near.x-x.hx,dz=near.z-x.hz,k=Math.min(x.boss?90:35,Math.max(0,best-70))/(best||1);tx=x.hx+dx*k;tz=x.hz+dz*k;sp*=1.5;
  }else{
    if((x.wait-=dt)<=0){x.wait=1+Math.random()*2.5;const a=Math.random()*Math.PI*2,r=Math.random()*x.roam,nx=x.hx+Math.cos(a)*r,nz=x.hz+Math.sin(a)*r*(x.roam<40?.5:1);if(x.free(nx,nz)){x.tx=nx;x.tz=nz}}
    tx=x.tx;tz=x.tz;
  }
  const mx=tx-p.x,mz=tz-p.z,len=Math.hypot(mx,mz),go=len>2;
  if(go){const k=Math.min(1,sp*dt/len);p.x+=mx*k;p.z+=mz*k;p.y=v.gh(p.x,p.z)}
  const fight=near&&Math.hypot(near.x-p.x,near.z-p.z)<(x.boss?220:120);
  if(fight)s.atkT=((t+g.userData.seed)%1.1)<.25?.25-((t+g.userData.seed)%1.1):0;else s.atkT=0;
  const want=near?Math.atan2(near.x-p.x,near.z-p.z):go?Math.atan2(mx,mz):g.rotation.y;
  const da=want-g.rotation.y;g.rotation.y+=Math.atan2(Math.sin(da),Math.cos(da))*Math.min(1,dt*8);
  s.state=go&&near?'chase':'idle';s.wx=go?1:0;
  const me=v.pets[v.me].pr.root.position;AL3D.animMonster(g,s,t,Math.hypot(me.x-p.x,me.z-p.z));
}
/* v5_626 stun: the pet stays standing, with small stars circling over its head */
function petStunFx(q,t,cam){
  q.stars.visible=!!q.st;if(!q.st)return;
  const o=q.pr.root.position;q.stars.position.set(o.x,o.y+52,o.z);
  q.stars.children.forEach((c,i)=>{const a=t*4+i*2.094;c.position.set(Math.cos(a)*13,Math.sin(a*2)*2,Math.sin(a)*13);c.quaternion.copy(cam.quaternion)});
}
/* v5_627 the boss slam uses the gear rings of the real boss skills, as wide as the whole area it can hit */
function petGear(v,sc,z,R){
  const T=window.THREE;let y=v.gh(0,z);for(let j=0;j<24;j++){const a=j/24*6.2832;for(const k of [.35,.7,1])y=Math.max(y,v.gh(Math.cos(a)*R*k,z+Math.sin(a)*R*k))}
  const mk=(g,col,o)=>{const x=new T.MeshBasicMaterial({color:col,transparent:true,depthWrite:false,side:T.DoubleSide});v.geos.push(g);v.mats.push(x);
    const m=new T.Mesh(g,x);m.position.set(0,y+8+o,z);m.scale.set(R,1,R);m.visible=false;m.frustumCulled=false;sc.add(m);return m};
  return{R,k:0,on:0,b:mk(bossDiscGeo(),'#24466e',0),p:mk(bossDiscGeo(),'#5fc7d6',1),g1:mk(bossGearGeo(48,.95,.975,1.02),'#d4f3f7',2),g2:mk(bossGearGeo(32,.93,.955,.99),'#8fb4ee',3)};
}
function petGearStep(v,t,dt){
  const g=v.gear;g.k=v.sw?Math.min(1,g.k+dt/1.2):g.k;g.on=Math.max(0,Math.min(1,g.on+(v.sw?dt*6:-dt*3)));if(!g.on)g.k=0;
  for(const m of [g.b,g.p,g.g1,g.g2])m.visible=g.on>0;
  if(!g.on)return;
  g.b.material.opacity=g.on*.2;g.p.material.opacity=g.on*(.22+.16*g.k);g.g1.material.opacity=g.on*.9;g.g2.material.opacity=g.on*.75;
  g.p.scale.set(Math.max(1,g.R*g.k),1,Math.max(1,g.R*g.k));g.g1.rotation.y=t*.5;g.g2.scale.set(g.R*.72,1,g.R*.72);g.g2.rotation.y=-t*.7;
}
function petRaceShut(){const v=petR3;if(!v)return;petR3=null;cancelAnimationFrame(v.raf);for(const q of v.pets)if(q.pr)q.pr.dispose();v.geos.forEach(g=>g.dispose());for(const x of v.mons)x.g.userData.mat.dispose();v.mats.forEach(x=>x.dispose());if(v.rd){v.rd.dispose();v.rd.forceContextLoss()}v.el.remove()}
function petRaceOpen(m){
  petRaceShut();
  const el=nestEl('div'),head=nestEl('div','prh');el.id='petRace';el.appendChild(head);document.body.appendChild(el);
  el.appendChild(nestBtn('Close','',()=>{petR3Shut=m.id;petRaceShut()}));
  const v=petR3={id:m.id,el,head,pets:[],geos:[],mats:[],me:0,raf:0,rd:null,last:0,mons:[],cam:{yaw:0,pitch:0,zoom:1}};
  try{
    const T=window.THREE;if(!petRigFor.ok){PET3D.init(T,LOW);petRigFor.ok=1}
    const rd=v.rd=new T.WebGLRenderer({antialias:true});rd.setPixelRatio(Math.min(2,window.devicePixelRatio||1));el.appendChild(rd.domElement);
    petCamBind(v,rd.domElement);
    if(!(typeof T3!=='undefined'&&T3.rig))AL3D.init(T,LOW);
    const sc=new T.Scene(),cam=new T.PerspectiveCamera(55,1,10,9000),acc=new T.Color(WORLDS[m.wi]?WORLDS[m.wi].acc:'#ffc43d');
    const map=petWorldGrab(m.wi,m.strip);v.world=map.wg;sc.add(map.wg);sc.background=map.fog;sc.fog=new T.FogExp2(map.fog.getHex(),.00055);
    sc.add(new T.AmbientLight(0xffffff,.7*LK));const sun=new T.DirectionalLight(0xfff1d8,.8*LK);sun.position.set(300,700,250);sc.add(sun);
    const S=m.strip,n=m.r.length,Z=p=>-(S.y0+p*(S.y2-S.y0)),X=i=>(i-(n-1)/2)*110;v.Z=Z;v.gh=map.gh;
    const mat=c=>{const x=new T.MeshBasicMaterial({color:c,transparent:true,opacity:.75,depthWrite:false});v.mats.push(x);return x};
    const plane=(x,z,w,d,c)=>{const g=new T.PlaneGeometry(w,d).rotateX(-Math.PI/2);v.geos.push(g);const o=new T.Mesh(g,mat(c));o.position.set(x,map.gh(x,z)+6,z);sc.add(o);return o};
    for(let k=0;k<n*2;k++)for(let r=0;r<2;r++)plane((k-n+.5)*55,Z(1)+200-r*40,55,40,(k+r)%2?0xffffff:0x111111);
    const boss=map.boss[m.bi],bz=Z(m.boss);
    const paths=m.r.map((x,i)=>petPath(S,map.solid.concat({x:0,y:-bz,rx:55,ry:55}),X(i)));
    /* v5_623 the monsters are alive: one blocks each lane, the rest of the pack roams beside the lanes */
    const free=(x,z)=>!map.solid.some(q=>Math.hypot((x-q.x)/(q.rx+20),(-z-q.y)/(q.ry+20))<1);
    const mon=(l,x,z,roam)=>{const g=AL3D.makeMonster(l.ti,l.col,l.boss,m.wi);g.scale.setScalar(l.size);g.position.set(x,map.gh(x,z),z);sc.add(g);
      v.mons.push({g,boss:l.boss,hx:x,hz:z,tx:x,tz:z,wait:Math.random()*1.5,roam,spd:l.boss?40:65,s:{state:'idle',wx:0,wy:0,atkT:0},free})};
    /* v5_624 one monster per spot in each lane (the server picks the spots), and many more scattered over the whole map beside the lanes */
    m.r.forEach((q,i)=>(q.ob||[]).forEach(o=>mon(map.look(o),paths[i](o),Z(o),20)));
    const clear=(x,z)=>{const p=(-z-S.y0)/(S.y2-S.y0);return free(x,z)&&paths.every(f=>Math.abs(x-f(p))>80)};
    for(let k=0,left=LOW?24:70;k<600&&left;k++){
      const p=.04+Math.random()*.92,z=Z(p),x=(Math.random()*2-1)*((p<m.arena?S.w1:S.w2)-60);
      if(!clear(x,z)||Math.hypot(x,z-bz)<200||v.mons.some(o=>Math.hypot(x-o.hx,z-o.hz)<70))continue;
      mon(map.look(p),x,z,90);v.mons[v.mons.length-1].free=clear;left--;
    }
    mon(map.look(m.boss,boss),0,bz,110);
    v.gear=petGear(v,sc,bz,Z(m.arena)-bz);
    const star=new T.Shape();for(let k=0;k<10;k++){const a=Math.PI/2+k*Math.PI/5,r=k%2?2.3:5.5;star[k?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}
    const sg=new T.ShapeGeometry(star),sm=new T.MeshBasicMaterial({color:0xffd23f,side:T.DoubleSide});v.geos.push(sg);v.mats.push(sm);
    m.r.forEach((x,i)=>{
      const p=petParse(x.pet),pr=PET3D.make(p.s,p.c),tag=el.appendChild(nestEl('b','prn',x.n));
      pr.root.scale.setScalar(34/(pr.fr||1));pr.root.position.x=paths[i](0);pr.root.rotation.y=Math.PI;sc.add(pr.root);const stars=new T.Group();for(let k=0;k<3;k++)stars.add(new T.Mesh(sg,sm));stars.visible=false;sc.add(stars);
      v.pets.push({pr,tag,stars,path:paths[i],x:x.x,to:x.x});
      if(x.id===m.you)v.me=i;
    });
    const V=new T.Vector3();let W=0,H=0;
    const frame=ms=>{
      if(petR3!==v)return;v.raf=requestAnimationFrame(frame);
      const t=ms/1000,dt=Math.min(.1,t-v.last);v.last=t;
      if(el.clientWidth!==W||el.clientHeight!==H){W=el.clientWidth;H=el.clientHeight;rd.setSize(W,H);cam.aspect=W/H;cam.updateProjectionMatrix()}
      for(const q of v.pets){const mv=q.to-q.x>.0005;q.x+=(q.to-q.x)*Math.min(1,dt*5);const o=q.pr.root;o.position.x=q.path(q.x);o.position.z=v.Z(q.x);{const want=Math.atan2(q.path(q.x+.008)-o.position.x,v.Z(q.x+.008)-o.position.z),da=want-o.rotation.y;o.rotation.y+=Math.atan2(Math.sin(da),Math.cos(da))*Math.min(1,dt*6)}q.y=Math.max(0,Math.min(1,(q.y||0)+(q.hp?dt:-dt)*3));o.position.y=v.gh(o.position.x,o.position.z)+Math.sin(q.y*Math.PI/2)*95;petStunFx(q,t,cam);q.pr.anim(t,mv&&!q.st?1:0,0)}
      for(const x of v.mons)petMonStep(v,x,t,dt);
      petGearStep(v,t,dt);
      const me=v.pets[v.me],z=v.Z(me.x),d=Math.max(430,(n*55+60)/(.52*cam.aspect)),gy=v.gh(0,z);
      const cx=me.pr.root.position.x*.6,ty=gy+20,tz=z-220,oy=d*.5-20,oz=d+220,c=v.cam;
      const r=Math.hypot(oy,oz)*c.zoom,pt=Math.max(.08,Math.min(1.45,Math.atan2(oy,oz)+c.pitch)),px=cx+Math.sin(c.yaw)*Math.cos(pt)*r,pz=tz+Math.cos(c.yaw)*Math.cos(pt)*r;
      cam.position.set(px,Math.max(ty+Math.sin(pt)*r,v.gh(px,pz)+40),pz);cam.lookAt(cx,ty,tz);cam.updateMatrixWorld();
      for(const q of v.pets){V.set(q.pr.root.position.x,q.pr.root.position.y+80,q.pr.root.position.z).project(cam);q.tag.style.left=(V.x+1)*W/2+'px';q.tag.style.top=(1-V.y)*H/2+'px';q.tag.style.display=V.z<1?'':'none'}
      rd.render(sc,cam);
    };
    v.raf=requestAnimationFrame(frame);
  }catch(e){console.error('pet race 3d',e);head.dataset.err='1'}
}
/* v5_653 3-2-1-GO overlay. petrace.go holds the pets for 5 s from the first race message (t0), so this counts from the same moment, not from when the 3D scene finished loading. */
function petRaceCount(v,t0){
  const c=v.el.appendChild(nestEl('div','prcount'));
  const step=()=>{
    if(petR3!==v)return;
    const left=5000-(Date.now()-t0);
    if(left<=-800){c.remove();return}
    const txt=left>0?String(Math.ceil(left/1000)):'GO!';
    if(c.textContent!==txt)c.textContent=txt;
    setTimeout(step,50);
  };
  step();
}
function petRaceDraw(m){
  if(m.id===petR3Shut)return;
  if(!petR3||petR3.id!==m.id){const t0=Date.now();petRaceOpen(m);if(m.t==='prg'&&m.r.every(x=>!x.x))petRaceCount(petR3,t0)}
  const v=petR3,me=m.r.find(x=>x.id===m.you)||m.r[0];
  v.sw=m.sw;
  m.r.forEach((x,i)=>{const q=v.pets[i];if(!q)return;q.to=x.x;q.st=x.st;q.hp=x.hp;q.tag.textContent=(x.st?'Hit! ':'')+x.n});
  v.head.textContent=m.map+(m.t==='prf'?' | '+[...m.r].sort((a,b)=>a.pl-b.pl).map(x=>x.pl+'. '+x.n).join('   '):me.x?' | '+(m.sw?'BOSS SLAM! | ':'')+'You are #'+(1+m.r.filter(x=>x.x>me.x).length)+' of '+m.r.length+' | '+Math.round(me.x*100)+'%':' | Get ready...')+(v.head.dataset.err?' | 3D is not available on this device':'');
}
const petLeft=t=>{const m=Math.ceil((t-Date.now())/6e4);return m<=0?'Ready':m>=60?Math.floor(m/60)+' h '+m%60+' m':m+' m'};
const petAdvState=()=>petExList().map(x=>petLeft(x.t)).join()+'#'+petRaceUsed()+'#'+petRaceUsed(true)+'#'+P.pet;
function nestAdvUi(b){
  petAdvSnap=petAdvState();
  const row=(title,sub)=>{const d=nestEl('div','pwk');d.append(nestEl('b','',title),nestEl('small','',sub));b.appendChild(d);return d};
  const nm=k=>{const p=petParse(k);return petName(p.s,p.c)};
  const has=P.pet&&petsObj()[P.pet]>0;
  if(petRoom){
    b.appendChild(nestEl('div','pwh',petRoom.ar?'Pet Arena lobby':'Pet race lobby'));
    row(petRoom.ar?'You are in an arena lobby':'You are in a race lobby',petRoom.r.length+' / 6 pets').appendChild(nestBtn('Open','pri',()=>petLobUi()));
  }else for(const ar of [true,false]){ /* v5_664 the pet-only arena above the races */
    b.appendChild(nestEl('div','pwh',(ar?'Pet Arena (':'Pet race lobby (')+(PET_RACE_DAY-petRaceUsed(ar))+' rewards left today)'));
    const d=row(has?nm(P.pet):'No pet summoned',has?(ar?'Pets only, on the Arena map':'Create a race or join one'):'Summon a pet in My Pets to '+(ar?'fight':'race'));
    d.appendChild(nestBtn('Create','pri',()=>petPr(1,ar?1:0,ar),!has));d.appendChild(nestBtn('Refresh','',()=>petPr(0)));
    for(const r of petRooms.filter(r=>!!r.ar===ar))row(r.n+(ar?"'s fight":"'s race"),r.c+' / 6').appendChild(nestBtn('Join','',()=>petPr(2,r.id,ar),!has));
  }
  b.appendChild(nestEl('div','pwh','Expeditions ('+petExList().length+' / '+PET_EX_MAX+')'));
  petExList().forEach((x,i)=>row(nm(x.k),petLeft(x.t)+' | brings '+petRewTxt(petExReward(x.k,x.h)))
    .appendChild(nestBtn('Claim','',()=>{petExClaim(i);nestRender()},Date.now()<x.t)));
  if(petExList().length>=PET_EX_MAX)return;
  const free=Object.keys(petsObj()).filter(k=>petsObj()[k]>0&&k!==P.pet&&!petAway(k));
  if(!free.length){b.appendChild(nestEl('div','pwe','No pet is free to send. Your summoned pet stays with you.'));return}
  for(const k of free){
    const d=row(nm(k),'Level '+petLvOf(k));
    if(petExPick!==k){d.appendChild(nestBtn('Send','',()=>{petExPick=k;nestRender()}));continue}
    for(const h of PET_EX_H)d.appendChild(nestBtn(h+' h','',()=>{petExSend(k,h);nestRender()}));
  }
}
setInterval(()=>{const w=$('nest');if(w&&!w.hidden&&nestTab==='adv'&&petAdvState()!==petAdvSnap)nestRender()},1000);
$('nTabA').addEventListener('click',()=>{if(nestBusy)return;nestTab='adv';nestRes=null;petPr(0);nestRender()});
