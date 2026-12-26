/* v5_664 PET ARENA: pet-only free-for-all on the World 0 (Arena) map. petarena.go runs the fight; this only draws it. Lobby, invites and Close are shared with the pet race.
   Positions from the server are relative to the middle of the map. Event kinds (keep equal to petarena.go): 0 hit, 1 critical, 2 burn, 3 heal, 4 dodge, 5 signature skill [caster, target, species]. */
const PA_R=420,PA_RANGED=[0,1,1,1,0,0],PA_SKILL=['Frantic Peck','Inferno','Blessing','Flame Dive','Pounce','Howl'],PA_COL=['#ffe9a8','#ff6a1e','#ff9ad5','#ffb02e','#ffd23f','#9fc4ff'];
function petArenaOpen(m){
  petRaceShut();
  const el=nestEl('div'),head=nestEl('div','prh');el.id='petRace';el.className='arena';el.appendChild(head);document.body.appendChild(el);
  el.appendChild(nestBtn('Close','',()=>{petR3Shut=m.id;petRaceShut()}));
  const v=petR3={id:m.id,ar:true,el,head,pets:[],geos:[],mats:[],me:0,raf:0,rd:null,last:0,mons:[],fx:[],cam:{yaw:0,pitch:0,zoom:1}};
  m.r.forEach((x,i)=>{
    const tag=el.appendChild(nestEl('div','prn pat')),p=petParse(x.pet);
    tag.appendChild(nestEl('b','',x.n));const bar=tag.appendChild(nestEl('i')).appendChild(nestEl('s'));
    v.pets.push({tag,bar,s:p.s,c:p.c,x:x.x,y:x.y,tx:x.x,ty:x.y,h:x.h,mh:x.mh,foe:-1,atkAt:-9,atkN:0,st:false,rg:false,dg:9,jt:9,jl:1,jh:0,lx:0,ly:0,ox:x.x,oy:x.y,it:9,vx:0,vy:0,face:Math.atan2(-x.x,-x.y),dead:0,pr:null});
    if(x.id===m.you)v.me=i;
  });
  try{petArena3d(v,m)}catch(e){
    console.error('pet arena 3d',e);if(v.rd){v.rd.dispose();v.rd.domElement.remove();v.rd=null}petArena2d(v);
  }
}
/* the fight on the real Arena map: floor, wall, beacons and buildings come from the game's own builder; the hub statue in the middle is taken out so the pets have the floor */
function petArena3d(v,m){
  const T=window.THREE,el=v.el;if(!petRigFor.ok){PET3D.init(T,LOW);petRigFor.ok=1}
  const rd=v.rd=new T.WebGLRenderer({antialias:true});rd.setPixelRatio(Math.min(2,window.devicePixelRatio||1));el.appendChild(rd.domElement);
  petCamBind(v,rd.domElement);
  const map=petWorldGrab(ARENA,null);if(map.hub)map.wg.remove(map.hub);
  const sc=new T.Scene(),cam=new T.PerspectiveCamera(50,1,10,9000);sc.add(map.wg);sc.background=map.fog;sc.fog=new T.FogExp2(map.fog.getHex(),.00028);
  sc.add(new T.AmbientLight(0xffffff,.7*LK));const sun=new T.DirectionalLight(0xfff1d8,.8*LK);sun.position.set(300,700,250);sc.add(sun);
  const geo=g=>(v.geos.push(g),g),basic=o=>{const x=new T.MeshBasicMaterial(o);v.mats.push(x);return x};
  const ring=new T.Mesh(geo(new T.RingGeometry(PA_R+22,PA_R+34,96).rotateX(-Math.PI/2)),basic({color:0xffc43d,transparent:true,opacity:.75,depthWrite:false,side:T.DoubleSide}));ring.position.y=2;sc.add(ring);
  const mine=new T.Mesh(geo(new T.RingGeometry(27,34,32).rotateX(-Math.PI/2)),basic({color:0x6ea8ff,transparent:true,opacity:.9,depthWrite:false,side:T.DoubleSide}));sc.add(mine);
  const shot=geo(new T.SphereGeometry(7,10,8)),shotMat={};
  const star=new T.Shape();for(let k=0;k<10;k++){const a=Math.PI/2+k*Math.PI/5,r=k%2?2.3:5.5;star[k?'lineTo':'moveTo'](Math.cos(a)*r,Math.sin(a)*r)}
  const sg=geo(new T.ShapeGeometry(star)),sm=basic({color:0xffd23f,side:T.DoubleSide}),ag=geo(new T.RingGeometry(36,46,24).rotateX(-Math.PI/2));
  for(const q of v.pets){const pr=q.pr=PET3D.make(q.s,q.c);pr.root.scale.setScalar(34/(pr.fr||1));sc.add(pr.root);
    q.stars=new T.Group();for(let k=0;k<3;k++)q.stars.add(new T.Mesh(sg,sm));q.stars.visible=false;sc.add(q.stars);
    q.aura=new T.Mesh(ag,basic({color:0xff5a3a,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide}));q.aura.visible=false;sc.add(q.aura)}
  petArenaKit(v,sc,geo);
  const V=new T.Vector3(),look=new T.Vector3();let W=0,H=0,dist=0;
  const project=(x,y,z)=>{V.set(x,y,z).project(cam);return V.z<1?{x:(V.x+1)*W/2,y:(1-V.y)*H/2}:null};v.project=(q,up)=>project(q.x,up,q.y);
  petArenaLoop(v,(t,dt)=>{
    if(el.clientWidth!==W||el.clientHeight!==H){W=el.clientWidth;H=el.clientHeight;rd.setSize(W,H);cam.aspect=W/H;cam.updateProjectionMatrix()}
    const live=v.pets.filter(q=>q.h>0),set=live.length?live:v.pets,cx=set.reduce((a,q)=>a+q.x,0)/set.length,cz=set.reduce((a,q)=>a+q.y,0)/set.length;
    const spread=Math.max(...set.map(q=>Math.hypot(q.x-cx,q.y-cz))),want=Math.max(400,(spread+80)*2.1/Math.min(1.25,cam.aspect));
    dist=dist?dist+(want-dist)*Math.min(1,dt*2):want;look.x+=(cx-look.x)*Math.min(1,dt*3);look.z+=(cz-look.z)*Math.min(1,dt*3);
    for(const q of v.pets){
      const o=q.pr.root;o.position.set(q.x,q.up,q.y);
      q.aura.visible=q.rg&&q.h>0;if(q.aura.visible){q.aura.position.set(q.x,3,q.y);q.aura.scale.setScalar(1+Math.sin(t*12)*.12)}
      petStunFx(q,t,cam);
      if(q.h>0){o.rotation.z=0;
        if(q.mv&&(q.dust-=dt)<=0){q.dust=.09;v.puff(q.x,q.y,'#e8d3a0',1,18,8,.45)}const da=q.face-o.rotation.y;o.rotation.y+=Math.atan2(Math.sin(da),Math.cos(da))*Math.min(1,dt*11);q.pr.anim(t,q.mv?1:0,1,q.atkAt,q.atkN)}
      else{q.dead=Math.min(1,q.dead+dt*3);o.rotation.z=q.dead*1.45;o.position.y=q.dead*9}
    }
    const me=v.pets[v.me];mine.visible=me.h>0;mine.position.set(me.x,2.5,me.y);
    const c=v.cam,pitch=Math.max(.15,Math.min(1.45,.66+c.pitch)),r=dist*c.zoom;
    cam.position.set(look.x+Math.sin(c.yaw)*Math.cos(pitch)*r,Math.sin(pitch)*r+20,look.z+Math.cos(c.yaw)*Math.cos(pitch)*r);cam.lookAt(look.x,20,look.z);
    if(v.shake>0){v.shake=Math.max(0,v.shake-dt*3);const s=v.shake*v.shake*14;cam.position.x+=(Math.random()-.5)*s;cam.position.y+=(Math.random()-.5)*s}
    cam.updateMatrixWorld();
    rd.render(sc,cam);
  });
}
/* no 3D on this device: the same fight seen from above on a plain canvas */
function petArena2d(v){
  const el=v.el,c=el.appendChild(nestEl('canvas')),g=c.getContext('2d');let W=0,H=0,k=1;
  const at=(x,y)=>({x:W/2+x*k,y:H/2+y*k});v.project=q=>at(q.x,q.y);
  petArenaLoop(v,()=>{
    if(el.clientWidth!==W||el.clientHeight!==H){W=c.width=el.clientWidth;H=c.height=el.clientHeight;k=Math.min(W,H)/(PA_R*2.3)}
    g.fillStyle='#07101f';g.fillRect(0,0,W,H);g.beginPath();g.arc(W/2,H/2,(PA_R+30)*k,0,6.2832);g.fillStyle='#c9ab73';g.fill();g.lineWidth=4;g.strokeStyle='#ff5a4a';g.stroke();
    v.pets.forEach((q,i)=>{const p=at(q.x,q.y);g.globalAlpha=q.h>0?1:.35;g.beginPath();g.arc(p.x,p.y,Math.max(8,24*k),0,6.2832);g.fillStyle=petCol(q.s,q.c);g.fill();g.lineWidth=i===v.me?4:1.5;g.strokeStyle=i===v.me?'#2f6fe0':'#222';g.stroke();
      g.fillStyle='#111';g.font='bold 11px sans-serif';g.textAlign='center';g.fillText(PET_SP[q.s].n,p.x,p.y+4);g.globalAlpha=1});
  });
}
/* shared per-frame work: ease toward the server positions, run effects, keep the name / HP tags over the pets */
function petArenaLoop(v,draw){
  const frame=ms=>{
    if(petR3!==v)return;v.raf=requestAnimationFrame(frame);
    const t=ms/1000,dt=Math.min(.1,Math.max(0,t-v.last));v.last=t;v.now=t;
    for(const q of v.pets){
      const px=q.x,py=q.y;q.it+=dt;q.jt+=dt;q.dg+=dt;q.up=0;
      if(q.jt<q.jl){const k=q.jt/q.jl;q.x=q.lx+(q.tx-q.lx)*k;q.y=q.ly+(q.ty-q.ly)*k;q.up=Math.sin(k*Math.PI)*q.jh}
      else{const k=Math.min(1,q.it/.2);q.x=q.ox+(q.tx-q.ox)*k;q.y=q.oy+(q.ty-q.oy)*k;if(q.dg<.35)q.up=Math.sin(q.dg/.35*Math.PI)*26} /* even speed between the server's updates (one every 0.2 s) */
      /* it looks where it runs; it faces its enemy to strike, dodge, spring back, or when it stands almost still */
      const ease=Math.min(1,dt*10);q.vx+=((q.x-px)/(dt||.016)-q.vx)*ease;q.vy+=((q.y-py)/(dt||.016)-q.vy)*ease;
      const sp=Math.hypot(q.vx,q.vy),f=v.pets[q.foe];q.mv=sp>14;
      if(f&&f.h>0&&(sp<28||q.dg<.35||(f.x-q.x)*q.vx+(f.y-q.y)*q.vy<0||t-q.atkAt<.25))q.face=Math.atan2(f.x-q.x,f.y-q.y);else if(q.mv)q.face=Math.atan2(q.vx,q.vy);
    }
    for(let i=v.fx.length-1;i>=0;i--){const f=v.fx[i];f.t+=dt;f.step(Math.min(1,f.t/f.life));if(f.t>=f.life){f.end();v.fx.splice(i,1)}}
    draw(t,dt);
    for(const q of v.pets){const p=v.project(q,q.h>0?78:40);q.tag.style.display=p?'':'none';if(p){q.tag.style.left=p.x+'px';q.tag.style.top=p.y+'px'}}
  };
  v.raf=requestAnimationFrame(frame);
}
function petArenaNum(v,q,txt,cls){
  if(!v.project||v.el.querySelectorAll('.padm').length>30)return;
  const p=v.project(q,62);if(!p)return;
  const d=v.el.appendChild(nestEl('span','padm '+cls,txt));d.style.left=p.x+(Math.random()*28-14)+'px';d.style.top=p.y+'px';setTimeout(()=>d.remove(),900);
}
function petArenaDraw(m){
  if(m.id===petR3Shut)return;
  if(!petR3||petR3.id!==m.id||!petR3.ar){const t0=Date.now();petArenaOpen(m);if(m.t==='prg'&&!m.s)petRaceCount(petR3,t0)}
  const v=petR3,now=v.now||0;
  m.r.forEach((x,i)=>{const q=v.pets[i];if(!q)return;if(q.h>0&&x.h<=0&&v.puff){v.puff(x.x,x.y,'#cfd6dd',14,90,60,.9);v.ring(x.x,x.y,'#ffffff',10,110,.5);v.shake=1}
    q.ox=q.x;q.oy=q.y;q.it=0;q.tx=x.x;q.ty=x.y;q.st=x.st;q.rg=x.rg;q.h=x.h;q.mh=x.mh;q.foe=x.foe;
    q.bar.style.width=Math.max(0,100*x.h/x.mh)+'%';q.tag.classList.toggle('ko',x.h<=0);q.tag.classList.toggle('me',x.id===m.you);q.tag.firstChild.textContent=(x.h<=0?'KO #'+x.pl+' ':'')+x.n});
  const casting=new Set();
  for(const [a,b,n,k] of m.ev){
    const from=v.pets[a],to=v.pets[b];if(!from||!to)continue;
    if(k===3){petArenaNum(v,to,'+'+n.toLocaleString(),'heal');if(v.puff)v.puff(to.x,to.y,'#8ee07a',3,26,60,.7);continue}
    if(k===2){petArenaNum(v,to,n.toLocaleString(),'burn');if(v.puff)v.puff(to.x,to.y,'#ff8a2a',4,20,55,.5);continue}
    if(k===4){to.dg=0;petArenaNum(v,to,'DODGE','dodge');if(v.puff){v.puff(to.x,to.y,'#ffffff',6,34,14,.4);v.ring(to.x,to.y,'#bfe6ff',8,48,.3)}continue}
    if(k===5){casting.add(a);from.atkAt=now;from.atkN++;petArenaSkill(v,from,to,n);continue}
    const fresh=now-from.atkAt>.3;if(fresh){from.atkAt=now;from.atkN++}
    const big=k===1,land=()=>{if(!v.puff)return;v.puff(to.x,to.y,big?'#ffd23f':'#ffffff',big?10:5,big?55:32,30,.35);v.ring(to.x,to.y,big?'#ffd23f':PA_COL[from.s],6,big?70:36,.25);if(big||b===v.me)v.shake=Math.max(v.shake,big?.8:.35)};
    if(PA_RANGED[from.s]&&v.shoot&&!casting.has(a))v.shoot(from,to,PA_COL[from.s],land);else{land();if(v.slash&&!casting.has(a))v.slash(to,PA_COL[from.s])}
    petArenaNum(v,to,n.toLocaleString()+(big?'!':''),big?'crit':b===v.me?'me':'');
  }
  const left=m.r.filter(x=>x.h>0).length,me=m.r.find(x=>x.id===m.you),s=Math.floor(m.s);
  v.head.textContent='Pet Arena | '+(m.t==='prf'?[...m.r].sort((a,b)=>a.pl-b.pl).map(x=>x.pl+'. '+x.n).join('   '):
    !m.s?'Get ready...':left+' of '+m.r.length+' pets standing | '+s+' s'+(m.s>m.rush?' | SUDDEN DEATH':'')+(me&&me.h<=0?' | Your pet is out':''));
}
/* signature skills: the name over the caster, then the effect of the species */
function petArenaSkill(v,from,to,s){
  petArenaNum(v,from,PA_SKILL[s]+'!','skill');
  if(!v.puff)return;
  const leap=(t,h)=>{from.lx=from.x;from.ly=from.y;from.jt=0;from.jl=t;from.jh=h};
  if(s===0){for(let i=0;i<3;i++)v.later(i*.12,()=>{from.atkAt=v.now;from.atkN++;v.slash(to,PA_COL[0]);v.puff(to.x,to.y,'#fff4c0',5,30,35,.35)})}
  else if(s===1){v.shoot(from,to,'#ff6a1e',()=>{v.pillar(to.x,to.y,'#ff5a14',95,150,.7);v.pillar(to.x,to.y,'#ffd23f',50,190,.5);v.ring(to.x,to.y,'#ff8a2a',20,140,.5);v.puff(to.x,to.y,'#ff7a22',26,130,110,.8);v.shake=1.2},2.6)}
  else if(s===2){v.ring(from.x,from.y,'#ff9ad5',15,140,.6);v.ring(from.x,from.y,'#ffffff',5,100,.45);v.pillar(from.x,from.y,'#ffc4ea',34,170,.8);v.puff(from.x,from.y,'#ffd1ef',20,80,130,1)}
  else if(s===3){leap(.45,110);v.later(.4,()=>{v.pillar(to.x,to.y,'#ff9a1e',80,120,.6);v.ring(to.x,to.y,'#ffb02e',15,125,.5);v.puff(to.x,to.y,'#ffb02e',24,110,90,.8);v.shake=1.1});
    for(let i=1;i<7;i++)v.later(i*.06,()=>v.puff(from.x,from.y,'#ffb02e',3,14,20,.45))}
  else if(s===4){leap(.35,75);v.later(.32,()=>{for(let i=-1;i<2;i++)v.slash(to,'#ffd23f',i*16);v.ring(to.x,to.y,'#ffd23f',10,95,.4);v.puff(to.x,to.y,'#e8d3a0',16,80,25,.6);v.shake=1.1})}
  else{for(let i=0;i<3;i++)v.later(i*.16,()=>v.ring(from.x,from.y,'#9fc4ff',12,120,.55));v.puff(from.x,from.y,'#cfe0ff',12,50,90,.8);v.shake=.6}
}
/* the 3D effects kit: short-lived glowing shapes, capped so a phone keeps its frame rate */
function petArenaKit(v,sc,geo){
  const T=window.THREE,CAP=LOW?70:190;v.shake=0;
  const dot=geo(new T.SphereGeometry(1,7,5)),flat=geo(new T.RingGeometry(.84,1,40).rotateX(-Math.PI/2)),col=geo(new T.CylinderGeometry(.6,1,1,20,1,true).translate(0,.5,0)),arc=geo(new T.TorusGeometry(24,3.2,6,20,2.3));
  const add=(g,color,life,step,force)=>{
    if(!force&&v.fx.length>=CAP)return;
    const m=new T.MeshBasicMaterial({color,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),o=new T.Mesh(g,m);o.frustumCulled=false;sc.add(o);
    const f={t:0,life,step(k){step(o,m,k)},end(){sc.remove(o);m.dispose()}};f.step(0);v.fx.push(f);
  };
  v.later=(sec,fn)=>v.fx.push({t:0,life:sec,step(){},end:fn});
  v.puff=(x,y,color,n,spread,up,life)=>{for(let i=0;i<(LOW?Math.ceil(n/2):n);i++){const a=Math.random()*6.2832,r=spread*(.35+Math.random()*.65),h=up*(.4+Math.random()*.8),s=2.5+Math.random()*3.5;
    add(dot,color,life*(.7+Math.random()*.5),(o,m,k)=>{o.position.set(x+Math.cos(a)*r*k,16+h*k*(1.6-k),y+Math.sin(a)*r*k);o.scale.setScalar(s*(1-k*.6));m.opacity=1-k})}};
  v.ring=(x,y,color,r0,r1,life)=>add(flat,color,life,(o,m,k)=>{o.position.set(x,5,y);o.scale.setScalar(r0+(r1-r0)*(1-(1-k)*(1-k)));m.opacity=1-k},true);
  v.pillar=(x,y,color,r,h,life)=>add(col,color,life,(o,m,k)=>{o.position.set(x,0,y);o.scale.set(r*(.4+k*.8),h*Math.min(1,k*4),r*(.4+k*.8));o.rotation.y=k*5;m.opacity=.65*(1-k)},true);
  v.slash=(q,color,off)=>{const tilt=Math.random()*3-1.5,face=Math.random()*6.28;
    add(arc,color,.22,(o,m,k)=>{o.position.set(q.x+(off||0),30,q.y);o.rotation.set(tilt,face,-1.2+k*2.6);o.scale.setScalar(.8+k*.6);m.opacity=1-k*k},true)};
  v.shoot=(a,b,color,land,size)=>{const x=a.x,y=a.y,z=size||1;let tail=0;
    add(dot,color,.22,(o,m,k)=>{const px=x+(b.x-x)*k,py=y+(b.y-y)*k,h=30+Math.sin(k*Math.PI)*34;o.position.set(px,h,py);o.scale.setScalar(8*z);
      if(k>tail){tail+=.16;add(dot,color,.22,(t,tm,j)=>{t.position.set(px,h,py);t.scale.setScalar(6*z*(1-j));tm.opacity=.7*(1-j)})}},true);
    if(land)v.later(.22,land)};
}
