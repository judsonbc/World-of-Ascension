/* ---------- update ---------- */
/* v5_464 ONE WALKING PRIMITIVE FOR EVERY AUTOMATIC MOVE (click / world-map move, follow the leader, auto-hunt chase, auto-mine, run back after a death, ...).
   moveToward records the real target of the frame in MVQ (kind = which command asked), and while P.mvDet is set it walks to that sidestep point instead. The solid-structure block
   at the end of the player update (search "v5_464 OBSTACLES") starts / ends the sidestep and calls mvGiveUp(kind) when there is no way round. */
const MVQ={on:false,x:0,y:0,k:''};
function moveToward(tx,ty,stop,dt,speed,kind){
  MVQ.on=true;MVQ.x=tx;MVQ.y=ty;MVQ.k=kind||'';
  const dx=tx-P.x,dy=ty-P.y,d=Math.hypot(dx,dy);
  if(d<=stop){P.mvDet=null;P.pp=null;return true}
  if(P.mvDet){
    const ex=P.mvDet.x-P.x,ey=P.mvDet.y-P.y,ed=Math.hypot(ex,ey);
    if(P.mvDetK!==MVQ.k||(P.mvDet.t-=dt)<=0||ed<=6)P.mvDet=null;
    else{const s2=Math.min(speed*dt,ed);P.x+=ex/ed*s2;P.y+=ey/ed*s2;P.face=Math.atan2(ey,ex);return false}
  }
  /* v5_467 PATHFINDER: when the straight line is blocked, follow a planned route (see ppUpdate); the sidestep above / in the obstacle block stays as the fallback */
  ppUpdate(tx,ty,stop,dt,MVQ.k,d);
  const pp=P.pp;
  if(pp&&pp.pts){
    while(pp.i<pp.pts.length&&Math.hypot(pp.pts[pp.i].x-P.x,pp.pts[pp.i].y-P.y)<=3)pp.i++; /* v5_468 exact arrival (the step is clamped onto the waypoint): no corner cutting */
    if(pp.i>=pp.pts.length)P.pp={k:pp.k,tx:pp.tx,ty:pp.ty,pts:null,mk:'done'}; /* route walked: straight on to the target (not planned again for the same target) */
    else{
      const w=pp.pts[pp.i],wx=w.x-P.x,wy=w.y-P.y,wd=Math.hypot(wx,wy),s3=Math.min(speed*dt,wd);
      P.x+=wx/wd*s3;P.y+=wy/wd*s3;P.face=Math.atan2(wy,wx);return false;
    }
  }
  const s=Math.min(speed*dt,d-stop+.01);
  P.x+=dx/d*s;P.y+=dy/d*s;P.face=Math.atan2(dy,dx);
  return false;
}
/* ---------- v5_467 PATHFINDER (client only, no server / bandwidth cost) ----------
   Every automatic move (click / world-map move, follow, chase, ore, run back after a death ...) walks straight. When the straight line to the target is blocked by a wall / building / prop,
   ppUpdate plans a route: A* (wide pass, then a tight pass for narrow gaps) whose blocked cells come from the same solidPush the walking uses, limited to a window round the start and target (800+ units margin) and to
   PF_MAX cells, then string-pulled to a few waypoints. If no route is found (closed pocket, water edge, search too big) nothing changes: the old sidestep + mvGiveUp take over.
   Moving targets (chase / follow) are re-planned at most twice a second; fixed ones are planned once. Not used while standing on a roof / in the air. */
const PF_O={x:0,y:0,jz:0,air:false,sr:0}; /* sr is set at use: SOL_R is declared further down in this file */
let pfSr=0;
function pfBlocked(x,y){
  if(Math.hypot(x-C,y-C)>RIM-30)return true;
  if(STRIP&&!stripIn(x,y,-30))return true; /* v5_575 */
  PF_O.x=x;PF_O.y=y;PF_O.jz=0;PF_O.air=false;PF_O.sr=pfSr;return solidPush(PF_O);
}
function pfLos(x0,y0,x1,y1){
  const d=Math.hypot(x1-x0,y1-y0),n=Math.max(1,Math.ceil(d/8));
  for(let i=1;i<n;i++){const t=i/n;if(pfBlocked(x0+(x1-x0)*t,y0+(y1-y0)*t))return false}
  return true;
}
/* v5_468 two passes: 1) wide (player radius + 8, 24-unit grid): keeps well clear of corners; 2) tight (radius + 1, 14-unit grid) for narrow gaps between buildings. The route ends exactly on every waypoint
   (no corner cutting) and its last leg to the real target is checked too. */
function pfPlan(sx,sy,tx,ty,stop){
  let part=null;
  for(const [CS,sr,mx] of [[24,SOL_R+8,9000],[14,SOL_R+1,12000]]){
    pfSr=sr;const r=pfPlan1(sx,sy,tx,ty,stop,CS,mx);
    if(r&&r.full)return r.pts;
    if(r&&(!part||r.hv<part.hv))part=r; /* remember the route that gets closest */
  }
  return part?part.pts:null; /* target not reachable (inside a solid / closed pocket): walk to the nearest point that can be reached */
}
function pfPlan1(sx,sy,tx,ty,stop,CS,PFMAX){
  const M=Math.max(800,Math.hypot(tx-sx,ty-sy)*.6),minX=Math.min(sx,tx)-M,maxX=Math.max(sx,tx)+M,minY=Math.min(sy,ty)-M,maxY=Math.max(sy,ty)+M,
    K=131071,cell=v=>Math.round(v/CS),goalR=Math.max(stop*.8,CS*1.2),
    bc=new Map(),isB=(ix,iy)=>{const k=ix*K+iy;let v=bc.get(k);if(v===undefined){v=pfBlocked(ix*CS,iy*CS);bc.set(k,v)}return v},
    six=cell(sx),siy=cell(sy),sk=six*K+siy,g=new Map([[sk,0]]),par=new Map(),xy=new Map([[sk,[six,siy]]]),closed=new Set(),
    h=(ix,iy)=>{const a=Math.abs(ix*CS-tx),b=Math.abs(iy*CS-ty);return(a+b+(Math.SQRT2-2)*Math.min(a,b))/CS},
    heap=[[h(six,siy),six,siy]];
  const push=n=>{heap.push(n);let i=heap.length-1;while(i>0){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}},
    pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){heap[0]=last;let i=0;for(;;){let l=i*2+1,r=l+1,m=i;if(l<heap.length&&heap[l][0]<heap[m][0])m=l;if(r<heap.length&&heap[r][0]<heap[m][0])m=r;if(m===i)break;[heap[m],heap[i]]=[heap[i],heap[m]];i=m}}return top};
  const DIR=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,Math.SQRT2],[1,-1,Math.SQRT2],[-1,1,Math.SQRT2],[-1,-1,Math.SQRT2]];
  let n=0,goal=null,best=null,bestH=1e9,full=true;
  while(heap.length&&n<PFMAX){
    const [,ix,iy]=pop(),k=ix*K+iy;if(closed.has(k))continue;closed.add(k);n++;
    {const hv=h(ix,iy);if(hv<bestH){bestH=hv;best=[ix,iy]}}
    if(Math.hypot(ix*CS-tx,iy*CS-ty)<=goalR&&!(k!==sk&&isB(ix,iy))){goal=[ix,iy];break}
    const gk=g.get(k);
    for(const [dx,dy,c] of DIR){
      const nx=ix+dx,ny=iy+dy,nk=nx*K+ny;if(closed.has(nk))continue;
      const wx=nx*CS,wy=ny*CS;if(wx<minX||wx>maxX||wy<minY||wy>maxY)continue;
      if(isB(nx,ny))continue;
      if(dx&&dy&&(isB(ix+dx,iy)||isB(ix,iy+dy)))continue; /* no cutting a corner */
      const ng=gk+c,og=g.get(nk);if(og!==undefined&&og<=ng)continue;
      g.set(nk,ng);par.set(nk,k);xy.set(nk,[nx,ny]);push([ng+h(nx,ny),nx,ny]);
    }
  }
  if(!goal){if(best&&bestH<h(six,siy)-2){goal=best;full=false}else return null}
  const cells=[];let k=goal[0]*K+goal[1];
  while(k!==undefined){const q=xy.get(k);cells.push({x:q[0]*CS,y:q[1]*CS});k=par.get(k)}
  cells.reverse();cells[0]={x:sx,y:sy};
  const last=cells[cells.length-1];
  if(full&&!pfBlocked(tx,ty)&&pfLos(last.x,last.y,tx,ty))cells.push({x:tx,y:ty}); /* the last leg to the real target must be clear as well */
  const out=[];let i=0;
  while(i<cells.length-1){ /* string pulling: the farthest waypoint (within 12 cells) that is in a clear line */
    let j=Math.min(cells.length-1,i+12);while(j>i+1&&!pfLos(cells[i].x,cells[i].y,cells[j].x,cells[j].y))j--;
    out.push(cells[j]);i=j;
  }
  return out.length?{pts:out,full:full,hv:bestH}:null;
}
function ppUpdate(tx,ty,stop,dt,kind,d){
  if((P.jz||0)>STEP||P.air){P.pp=null;return}
  const mov=kind==='target'||kind==='fol';let pp=P.pp;
  if(pp&&(pp.k!==kind||Math.hypot(tx-pp.tx,ty-pp.ty)>(mov?90:50))){P.pp=pp=null;P.ppT=0} /* another command / the target moved */
  P.ppT=(P.ppT||0)-dt;
  if(pp&&(pp.pts||pp.mk))return; /* following a route, or already tried for this target */
  if(P.ppT>0||d<=stop+40)return;
  P.ppT=mov?.5:.25;
  pfSr=SOL_R+4;if(pfLos(P.x,P.y,tx,ty))return; /* clear line (with a small margin): just walk */
  const pts=pfPlan(P.x,P.y,tx,ty,stop);
  P.pp=pts?{k:kind,tx:tx,ty:ty,pts:pts,i:0}:{k:kind,tx:tx,ty:ty,pts:null,mk:'none'};
  if(!pts)P.ppT=3; /* no route: do not search again for 3 s (the sidestep fallback handles it) */
}
/* what each command does when it cannot find a way (24 sidesteps without getting closer): the same things the stuck-target watchdog / click-to-move already did */
function mvGiveUp(k){
  P.mvDet=null;P.mvIt=0;P.mvTg=null;
  switch(k){
    case 'mv':P.mv=null;say('Cannot find a way there.','#8d9aa2');break;
    case 'fol':if(P.fol){P.fol.go=false;P.fol.wait=4}break; /* rest a few seconds, then try again */
    case 'arrun':P.arRun=null;break;
    case 'task':{const o=P.task;P.task=null;P.mine=0;if(o){P.skipO=o;P.skipOT=15}if(!amine)say('Cannot reach that ore vein.','#8d9aa2');break} /* auto-mine picks another vein (this one is skipped for 15 s) */
    case 'target':{const m=P.target;if(m&&auto&&!m.isPl){P.skipM=m;P.skipT=10}P.target=null;P.tgM=null;P.fatk=false;if(!auto)say('Cannot reach that target.','#8d9aa2');break}
    case 'oor':P.rsv=-1;break;
  }
}
/* ---------- v5_167 GROUND TEXTURE + SOLID STRUCTURES ----------
   groundTile(): a tileable 256 px canvas of soil patches, grass tufts, rocks and pebbles, drawn in light grey / warm tones so that it MULTIPLIES with each world's own ground colour
   (grass worlds stay green, sand worlds stay sand ...). plazaTile(): cobblestone pavers for the town. The same tiles are used by the 3D terrain (texture map) and the 2D ground (pattern, multiply). */
let PT=null;
/* ---------- v5_253 GROUND SKINS: every world gets its own tile (multiplied with the world's ground colour, see groundTile) ---------- */
const GTC={};
const GBASE=['#f0e6d2','#e6e4e2','#efe3dc','#e9edf6','#dcd5cf','#f6f3ec','#eee8d8','#eef0e4','#e2e5ea','#ece0e0','#f4ead2','#efeaf6','#e8e4ee','#f2eee2','#f0e8d4','#f6f0e0'];
function groundTile(wi){
  wi=((wi|0)%16+16)%16;if(GTC[wi])return GTC[wi];
  const S=256,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
  let sd=20241117+wi*7919;const R=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  g.fillStyle=GBASE[wi];g.fillRect(0,0,S,S);
  const wrap=fn=>{for(const ox of[-S,0,S])for(const oy of[-S,0,S]){g.save();g.translate(ox,oy);fn();g.restore()}}; /* every element is drawn 9x so the tile has no seams */
  const blobs=(n,r0,r1,c0,c1)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0),a=R()*3,sq=.45+R()*.4;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.scale(1,sq);const gr=g.createRadialGradient(0,0,r*.12,0,0,r);gr.addColorStop(0,c0);gr.addColorStop(1,c1);g.fillStyle=gr;g.beginPath();g.arc(0,0,r,0,6.2832);g.fill();g.restore()})}};
  const dots=(n,r0,r1,col)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0);wrap(()=>{g.fillStyle=col;g.beginPath();g.arc(x,y,r,0,6.2832);g.fill()})}};
  const crack=(n,len,col,lw,glow)=>{for(let i=0;i<n;i++){let x=R()*S,y=R()*S,a=R()*6.28;const pts=[[x,y]];for(let s=0;s<len;s++){a+=(R()-.5)*1.1;x+=Math.cos(a)*(8+R()*10);y+=Math.sin(a)*(8+R()*10);pts.push([x,y]);if(R()<.18){const bx=x,by=y,ba=a+(R()<.5?1:-1)*(.6+R()*.7);pts.push(null,[bx,by],[bx+Math.cos(ba)*(10+R()*16),by+Math.sin(ba)*(10+R()*16)],null,[x,y])}}
    wrap(()=>{g.lineCap='round';g.lineJoin='round';const draw=(w,c)=>{g.strokeStyle=c;g.lineWidth=w;let pen=false;g.beginPath();for(const p of pts){if(!p){pen=false;continue}if(!pen){g.moveTo(p[0],p[1]);pen=true}else g.lineTo(p[0],p[1])}g.stroke()};if(glow)draw(lw*2.6,glow);draw(lw,col)})}};
  const ripples=(rows,amp,freq,col,lw,tilt)=>{for(let r=0;r<rows;r++){const y0=(r+.5)*S/rows+(R()-.5)*6,ph=R()*6.28;wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();for(let x=0;x<=S;x+=4){const y=y0+Math.sin(x/S*6.2832*freq+ph)*amp+(tilt||0)*x/S;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()})}};
  const flag=(n,jit,fillFn,edge,lw,tri)=>{const c=S/n,J=[];for(let i=0;i<n;i++){J[i]=[];for(let j=0;j<n;j++)J[i][j]=[(R()-.5)*c*jit,(R()-.5)*c*jit]}const P=(i,j)=>{const a=J[((i%n)+n)%n][((j%n)+n)%n];return[i*c+a[0],j*c+a[1]]};
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){const p=[P(i,j),P(i+1,j),P(i+1,j+1),P(i,j+1)],polys=tri?[[p[0],p[1],p[2]],[p[0],p[2],p[3]]]:[p];for(const q of polys){const f=fillFn(i,j);wrap(()=>{g.beginPath();g.moveTo(q[0][0],q[0][1]);for(let k=1;k<q.length;k++)g.lineTo(q[k][0],q[k][1]);g.closePath();g.fillStyle=f;g.fill();g.strokeStyle=edge;g.lineWidth=lw;g.stroke()})}}};
  const stars=(n,r0,r1,col)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0);wrap(()=>{g.fillStyle=col;g.beginPath();for(let k=0;k<8;k++){const a=k*.7854,rr=k%2?r*.28:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.closePath();g.fill()})}};
  const rings=(n,r0,r1,col,lw)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,r=r0+R()*(r1-r0);wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;for(let k=0;k<3;k++){g.beginPath();g.ellipse(x,y,r*(1-k*.3),r*(1-k*.3)*.6,0,0,6.2832);g.stroke()}})}};
  const scratches=(n,len,col,lw)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,a=R()*6.28,L=len*(.5+R());wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()})}};
  const gear=(x,y,r,teeth,col,lw)=>{wrap(()=>{g.strokeStyle=col;g.lineWidth=lw;g.beginPath();for(let k=0;k<teeth*2;k++){const a=k/(teeth*2)*6.2832,rr=k%2?r*.82:r;g.lineTo(x+Math.cos(a)*rr,y+Math.sin(a)*rr)}g.closePath();g.stroke();g.beginPath();g.arc(x,y,r*.32,0,6.2832);g.stroke()})};
  const tufts=(n,cols,Lmin,Lmax)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,L=Lmin+R()*(Lmax-Lmin),a=-1.5708+(R()-.5)*.9,c=cols[(R()*cols.length)|0],lw=1+R()*.5;wrap(()=>{g.strokeStyle=c;g.lineWidth=lw;g.lineCap='round';for(let b=0;b<3;b++){const bx=x+(b-1)*2.2,la=a+(b-1)*.35;g.beginPath();g.moveTo(bx,y);g.lineTo(bx+Math.cos(la)*L,y+Math.sin(la)*L);g.stroke()}})}};
  const rocks=(n,rmin,rmax,body,hi,edge)=>{for(let i=0;i<n;i++){const x=R()*S,y=R()*S,rx=rmin+R()*(rmax-rmin),ry=rx*(.6+R()*.3),a=R()*3.14;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(50,46,40,.3)';g.beginPath();g.ellipse(2,3,rx,ry,0,0,6.2832);g.fill();g.fillStyle=body;g.beginPath();g.ellipse(0,0,rx,ry,0,0,6.2832);g.fill();g.strokeStyle=edge;g.lineWidth=1.1;g.stroke();g.fillStyle=hi;g.beginPath();g.ellipse(-rx*.25,-ry*.3,rx*.5,ry*.4,0,0,6.2832);g.fill();g.restore()})}};
  switch(wi){
  case 0: /* Arena: raked sand, dark stains, scuffs, bones */
    ripples(11,3,3,'rgba(120,92,58,.2)',1.6,0);blobs(5,24,44,'rgba(112,44,34,.4)','rgba(112,44,34,0)');blobs(6,30,52,'rgba(150,118,76,.32)','rgba(150,118,76,0)');scratches(40,16,'rgba(70,52,34,.5)',1.3);rocks(7,4,8,'#d8cfbb','#efe8d8','rgba(80,70,56,.8)');dots(220,.6,1.4,'rgba(90,74,54,.45)');break;
  case 1: /* Ashen Reach: ash drifts, charred cracks, embers */
    blobs(11,30,60,'rgba(86,84,88,.32)','rgba(86,84,88,0)');crack(5,9,'rgba(36,30,30,.6)',1.3);scratches(70,9,'rgba(60,56,58,.45)',1.4);dots(40,.8,1.8,'rgba(255,150,70,.85)');dots(240,.6,1.3,'rgba(48,44,46,.4)');rocks(5,3,6,'#b4b2b4','#d6d4d6','rgba(50,48,50,.8)');break;
  case 2: /* Crimson Dominion: sun-baked cracked mud */
    blobs(8,30,56,'rgba(150,68,46,.4)','rgba(150,68,46,0)');crack(16,8,'rgba(62,24,18,.72)',1.5);dots(160,.7,1.7,'rgba(110,50,34,.5)');rocks(6,4,8,'#b8a090','#d8c4b4','rgba(70,40,32,.8)');break;
  case 3: /* Starfall: cratered stardust */
    blobs(8,34,60,'rgba(110,140,225,.34)','rgba(110,140,225,0)');blobs(5,26,48,'rgba(150,110,220,.28)','rgba(150,110,220,0)');rings(8,10,26,'rgba(70,92,170,.5)',1.4);stars(26,4,9,'rgba(70,100,210,.6)');dots(200,.6,1.4,'rgba(50,70,150,.45)');break;
  case 4: /* Ember Throne: basalt plates with lava cracks */
    blobs(10,28,54,'rgba(34,28,26,.5)','rgba(34,28,26,0)');flag(5,.55,(i,j)=>'rgba(30,26,24,'+(.12+((i*7+j*13)%5)*.07)+')','rgba(20,16,14,.55)',1.2);crack(11,8,'rgba(255,214,90,.95)',1.1,'rgba(255,110,30,.8)');dots(60,.8,1.8,'rgba(255,150,40,.85)');break;
  case 5: /* Heavenfall: cloud swirls, feathers, golden threads */
    blobs(14,34,64,'rgba(150,170,210,.3)','rgba(150,170,210,0)');for(let i=0;i<10;i++){const x=R()*S,y=R()*S,r=20+R()*40,a=R()*6;wrap(()=>{g.strokeStyle='rgba(205,160,70,.45)';g.lineWidth=1.5;g.beginPath();g.arc(x,y,r,a,a+2.4);g.stroke();g.beginPath();g.arc(x,y,r*.6,a+1,a+3.2);g.stroke()})}for(let i=0;i<14;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(176,168,150,.55)';g.beginPath();g.ellipse(0,0,10,2.6,0,0,6.2832);g.fill();g.strokeStyle='rgba(120,110,90,.6)';g.lineWidth=.8;g.beginPath();g.moveTo(-10,0);g.lineTo(10,0);g.stroke();g.restore()})}dots(60,.7,1.5,'rgba(190,150,60,.6)');break;
  case 6: /* Tideglass: wet rippled sand, tide pools, shells */
    ripples(14,2.5,4,'rgba(110,98,66,.26)',1.5,0);for(let i=0;i<6;i++){const x=R()*S,y=R()*S,rx=14+R()*22,ry=rx*.55;wrap(()=>{g.fillStyle='rgba(60,130,164,.45)';g.beginPath();g.ellipse(x,y,rx,ry,0,0,6.2832);g.fill();g.strokeStyle='rgba(230,240,240,.9)';g.lineWidth=1.4;g.stroke();g.strokeStyle='rgba(40,96,126,.6)';g.beginPath();g.ellipse(x+1,y+1,rx*.6,ry*.6,0,0,6.2832);g.stroke()})}for(let i=0;i<20;i++){const x=R()*S,y=R()*S,r=3+R()*4,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(210,180,160,.9)';g.beginPath();g.arc(0,0,r,Math.PI,0);g.fill();g.strokeStyle='rgba(120,90,70,.8)';g.lineWidth=.8;for(let k=-2;k<=2;k++){g.beginPath();g.moveTo(0,0);g.lineTo(k*r*.4,-r);g.stroke()}g.restore()})}dots(180,.6,1.3,'rgba(70,62,44,.4)');break;
  case 7: /* Verdant Eternity: lush moss, clover, flowers, leaves */
    blobs(10,30,56,'rgba(70,130,60,.4)','rgba(70,130,60,0)');blobs(5,26,44,'rgba(120,90,50,.3)','rgba(120,90,50,0)');tufts(420,['rgba(86,140,60,.8)','rgba(140,190,90,.75)','rgba(60,110,50,.8)','rgba(180,214,110,.65)'],5,12);for(let i=0;i<26;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.fillStyle='rgba(50,130,60,.85)';for(let k=0;k<3;k++){g.beginPath();g.arc(x+Math.cos(a+k*2.094)*2.6,y+Math.sin(a+k*2.094)*2.6,2.4,0,6.2832);g.fill()}})}const FC=['rgba(224,110,160,.9)','rgba(236,200,70,.95)','rgba(110,130,232,.9)','rgba(240,150,70,.9)'];for(let i=0;i<34;i++){const x=R()*S,y=R()*S,c=FC[(R()*4)|0];wrap(()=>{g.fillStyle=c;for(let k=0;k<5;k++){g.beginPath();g.arc(x+Math.cos(k*1.2566)*2.4,y+Math.sin(k*1.2566)*2.4,1.8,0,6.2832);g.fill()}g.fillStyle='rgba(120,80,20,.9)';g.beginPath();g.arc(x,y,1.1,0,6.2832);g.fill()})}for(let i=0;i<16;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='rgba(170,110,48,.65)';g.beginPath();g.ellipse(0,0,6,3,0,0,6.2832);g.fill();g.restore()})}rocks(4,4,7,'#a4a490','#c4c4ae','rgba(50,60,40,.8)');break;
  case 8: /* Stormcrown: wet slate, puddle rings, scorch marks */
    flag(6,.4,(i,j)=>'rgba(40,48,60,'+(.1+((i*5+j*11)%6)*.06)+')','rgba(30,36,46,.5)',1.1);blobs(6,26,48,'rgba(90,110,140,.34)','rgba(90,110,140,0)');rings(9,8,20,'rgba(70,92,120,.55)',1.2);for(let i=0;i<3;i++){const x=R()*S,y=R()*S;wrap(()=>{g.strokeStyle='rgba(30,26,34,.7)';g.lineWidth=1.3;for(let k=0;k<9;k++){const a=k*.698+R()*.3,L=8+R()*14;g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()}g.fillStyle='rgba(24,22,28,.55)';g.beginPath();g.arc(x,y,5,0,6.2832);g.fill()})}scratches(60,10,'rgba(70,90,120,.4)',1);break;
  case 9: /* Bloodmoon: veins, blood pools, bones, thorns */
    blobs(7,26,50,'rgba(130,24,36,.45)','rgba(130,24,36,0)');crack(9,9,'rgba(110,16,28,.8)',1.6,'rgba(60,8,16,.4)');for(let i=0;i<14;i++){const x=R()*S,y=R()*S,a=R()*6.28,L=8+R()*10;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.fillStyle='#d6d0c2';g.strokeStyle='rgba(60,40,36,.85)';g.lineWidth=1;g.beginPath();g.rect(-L,-2.4,L*2,4.8);g.fill();g.stroke();g.beginPath();g.arc(-L,0,3.4,0,6.2832);g.arc(L,0,3.4,0,6.2832);g.fill();g.stroke();g.restore()})}for(let i=0;i<30;i++){const x=R()*S,y=R()*S,L=8+R()*12,a=-1.5708+(R()-.5)*1.2;wrap(()=>{g.strokeStyle='rgba(42,16,22,.85)';g.lineWidth=1.8;g.lineCap='round';g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+Math.cos(a)*L*.4+4,y+Math.sin(a)*L*.5,x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()})}dots(160,.6,1.4,'rgba(70,20,26,.5)');break;
  case 10: /* Sunforged Wastes: salt flats cracked into plates, dune ripples */
    ripples(9,3,2,'rgba(170,126,62,.28)',1.8,0);flag(5,.6,(i,j)=>'rgba(190,150,86,'+(.06+((i*3+j*7)%5)*.05)+')','rgba(120,92,50,.6)',1.4);dots(70,.8,1.7,'rgba(255,248,220,.9)');dots(160,.6,1.3,'rgba(120,90,52,.45)');rocks(4,3,6,'#e2d4b0','#f6ecd0','rgba(110,86,50,.8)');break;
  case 11: /* Mirrorveil: prism facets and glints */
    flag(7,.5,(i,j)=>{const t=(i*5+j*9)%5;return['rgba(190,160,230,.2)','rgba(150,210,240,.2)','rgba(240,170,210,.18)','rgba(150,150,225,.22)','rgba(200,230,250,.16)'][t]},'rgba(255,255,255,.55)',1,true);stars(18,4,10,'rgba(120,90,200,.55)');scratches(30,14,'rgba(90,80,170,.4)',1);dots(120,.6,1.2,'rgba(100,90,170,.4)');break;
  case 12: /* Voidmaw: void cracks, whirl rings, star dust */
    blobs(7,28,52,'rgba(26,14,50,.5)','rgba(26,14,50,0)');rings(6,16,36,'rgba(52,26,96,.5)',1.4);crack(9,8,'rgba(176,100,255,.95)',1,'rgba(90,40,160,.7)');dots(90,.6,1.4,'rgba(130,90,210,.85)');dots(140,.6,1.3,'rgba(30,18,50,.5)');break;
  case 13: /* Dragonbone: overlapping scales, ribs, claw gouges */
    for(let r=0;r<11;r++)for(let c=0;c<9;c++){const sz=S/9,x=c*sz+(r%2)*sz/2,y=r*(S/11),sh=.1+((r*7+c*3)%4)*.045;wrap(()=>{g.fillStyle='rgba(120,98,66,'+sh+')';g.strokeStyle='rgba(96,76,50,.55)';g.lineWidth=1.2;g.beginPath();g.arc(x,y,sz*.58,0,Math.PI);g.fill();g.stroke()})}for(let i=0;i<5;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.save();g.translate(x,y);g.rotate(a);g.strokeStyle='rgba(60,50,38,.75)';g.lineWidth=7;g.lineCap='round';g.beginPath();g.arc(0,0,22,.3,2.5);g.stroke();g.strokeStyle='#f1ece0';g.lineWidth=4.6;g.beginPath();g.arc(0,0,22,.3,2.5);g.stroke();g.restore()})}for(let i=0;i<4;i++){const x=R()*S,y=R()*S,a=R()*6.28;wrap(()=>{g.strokeStyle='rgba(60,44,30,.65)';g.lineWidth=1.6;g.lineCap='round';for(let k=-1;k<=1;k++){g.beginPath();g.moveTo(x+Math.cos(a+1.57)*k*5,y+Math.sin(a+1.57)*k*5);g.lineTo(x+Math.cos(a+1.57)*k*5+Math.cos(a)*30,y+Math.sin(a+1.57)*k*5+Math.sin(a)*30);g.stroke()}})}dots(150,.6,1.3,'rgba(90,72,48,.45)');break;
  case 14: /* Chronos Spiral: gears, clock rings, sand swirls */
    blobs(7,28,52,'rgba(200,160,90,.32)','rgba(200,160,90,0)');for(let i=0;i<5;i++)gear(R()*S,R()*S,14+R()*18,8+((R()*6)|0),'rgba(110,80,40,.55)',1.6);for(let i=0;i<3;i++){const x=R()*S,y=R()*S,r=24+R()*14;wrap(()=>{g.strokeStyle='rgba(100,72,36,.55)';g.lineWidth=1.4;g.beginPath();g.arc(x,y,r,0,6.2832);g.stroke();for(let k=0;k<12;k++){const a=k*.5236;g.beginPath();g.moveTo(x+Math.cos(a)*r*.82,y+Math.sin(a)*r*.82);g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.stroke()}g.beginPath();g.moveTo(x,y);g.lineTo(x+r*.5,y-r*.2);g.moveTo(x,y);g.lineTo(x-r*.1,y-r*.62);g.stroke()})}for(let i=0;i<6;i++){const x=R()*S,y=R()*S;wrap(()=>{g.strokeStyle='rgba(186,146,80,.5)';g.lineWidth=1.3;g.beginPath();for(let t=0;t<40;t++){const a=t*.3,r=1+t*.7;g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}g.stroke()})}dots(70,.9,1.7,'rgba(150,110,50,.8)');break;
  case 15: /* Heaven-Sundering: golden fractures, rune circles, sparks */
    blobs(8,32,60,'rgba(232,192,92,.34)','rgba(232,192,92,0)');for(let i=0;i<3;i++){const cx=R()*S,cy=R()*S;wrap(()=>{for(let k=0;k<7;k++){let x=cx,y=cy,a=R()*6.28;g.lineCap='round';const pts=[[x,y]];for(let s=0;s<6;s++){a+=(R()-.5)*.7;x+=Math.cos(a)*(10+R()*12);y+=Math.sin(a)*(10+R()*12);pts.push([x,y])}for(const [w,c] of [[3.4,'rgba(240,190,70,.35)'],[1.2,'rgba(190,120,20,.9)']]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();pts.forEach((p,n)=>n?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.stroke()}}})}for(let i=0;i<2;i++){const x=R()*S,y=R()*S,r=26+R()*10;wrap(()=>{g.strokeStyle='rgba(140,100,40,.55)';g.lineWidth=1.3;g.beginPath();g.arc(x,y,r,0,6.2832);g.stroke();g.beginPath();g.arc(x,y,r*.72,0,6.2832);g.stroke();for(let k=0;k<12;k++){const a=k*.5236+.2;g.beginPath();g.moveTo(x+Math.cos(a)*r*.76,y+Math.sin(a)*r*.76);g.lineTo(x+Math.cos(a+.1)*r*.94,y+Math.sin(a+.1)*r*.94);g.lineTo(x+Math.cos(a+.2)*r*.78,y+Math.sin(a+.2)*r*.78);g.stroke()}})}dots(60,.9,1.8,'rgba(230,170,40,.85)');dots(140,.6,1.3,'rgba(130,96,44,.4)');break;
  }
  return GTC[wi]=cv;
}
function plazaTile(){
  if(PT)return PT;
  const S=128,cv=document.createElement('canvas');cv.width=cv.height=S;const g=cv.getContext('2d');
  let sd=777;const R=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  g.fillStyle='#7d7a70';g.fillRect(0,0,S,S); /* mortar */
  const n=4,w=S/n;
  for(let r=0;r<n;r++)for(let c=0;c<n;c++){const off=(r%2)*w/2,x=c*w+off,y=r*w,sh=.82+R()*.3;
    for(const ex of[-S,0,S]){g.fillStyle='rgb('+(210*sh|0)+','+(206*sh|0)+','+(192*sh|0)+')';g.fillRect(x+ex+1.5,y+1.5,w-3,w-3);
      g.fillStyle='rgba(255,255,255,.18)';g.fillRect(x+ex+1.5,y+1.5,w-3,2.5);g.fillStyle='rgba(0,0,0,.14)';g.fillRect(x+ex+1.5,y+w-4,w-3,2.5)}}
  for(let i=0;i<70;i++){g.fillStyle='rgba(60,56,50,.2)';g.fillRect(R()*S,R()*S,1.5,1.5)}
  return PT=cv;
}
/* 2D: ground + plaza overlays (pattern, multiply), scrolled with the camera */
function pat2d(cv,k,ox,oy){
  const pt=ctx.createPattern(cv,'repeat'),w=cv.width*k,h=cv.height*k;
  try{pt.setTransform(new DOMMatrix([k,0,0,k,((ox%w)+w)%w,((oy%h)+h)%h]))}catch(e){}
  return pt;
}
/* SOLID STRUCTURES: the player cannot walk through them (and is pushed out if a dash / teleport ends inside one). Offsets are from the hub centre (C, C).
   The 3D hub (pagoda, forge, world gate, potion stall, lanterns) and the 2D hub (shrine, anvil, healer flowers, stall) are drawn differently, so each has its own list.
   rect = [cx, cy, halfW, halfH], circle = [cx, cy, r].  Monsters and other players are not affected (their own client moves them). */
/* ---------- v5_169 / v5_170 JUMP + STANDING ON STRUCTURES ----------
   Space or the JUMP button above Dodge. Real (symmetric) jump physics: up speed JUMP_V0, gravity JUMP_G, apex JUMP_H (+10% in v5_170), about JUMP_T seconds from flat ground.
   Every solid has a TOP HEIGHT H (world units). Below its top it blocks you; once you are higher than its top you pass over it, and if you come down on it you LAND and stand on it (P.jz = your height above the
   ground). Low tops (<= STEP, e.g. the pagoda's base platform) are simply walked up. Walk off an edge and you fall. Trees, tall crystals and pillars you cannot reach are always solid.
   Other players see your height: one small 'jz' effect message (rate limited, only while you are off the ground). */
const JUMP_T=.7,JUMP_H=88,JUMP_CD=.25,STEP=12,JUMP_V0=4*JUMP_H/JUMP_T,JUMP_G=8*JUMP_H/(JUMP_T*JUMP_T);
/* v5_459 DOUBLE JUMP: press jump again in the air (also after walking off an edge) for a second, higher jump with a tumbling roll. The second jump launches you JUMP2_H above where you pressed it (vz is SET, not added),
   so pressing it near the top of the first jump reaches about 88 + JUMP2_H = 206 units: enough for the tall tops. P.jn = jumps used (0 on the ground, 1, 2). P.dju = roll progress 0..1 while the roll plays, else -1
   (the 3D rig plays the Roll move from it, the 2D body spins; other players get it from the 'dj' effect message). */
const JUMP2_H=118,JUMP2_V0=Math.sqrt(2*JUMP_G*JUMP2_H),DJ_ROLL_T=.5;
function doJump(){
  if(!started||P.dead>0||P.xfer)return;
  if(P.mnt){if(P.air||P.jcd>0)return;petUnmount('You jumped off your '+PET_SP[petParse(P.pet).s].n.toLowerCase()+'.')}   /* v5_556 jump while riding = jump AND get off (v5_528 blocked jumping on a pet). The pet walks out from under you, then the normal first jump below runs (the second jump stays available in the air). */
  if(!P.air){ /* first jump: from the ground or from a top */
    if(P.jcd>0)return;
    P.air=true;P.vz=JUMP_V0;P.jn=1;P.dju=-1;
    ring(P.x,P.y,34,'#d9f2ff');spark(P.x,P.y,'#e8f6ff',8,90,.35,2.8);SFX('dodge');
    return;
  }
  if((P.jn|0)>=2||P.dashT>0)return; /* only one extra jump per airtime; not in the middle of a dodge roll */
  P.jn=2;P.vz=JUMP2_V0;P.djS=performance.now()/1000;P.dju=0;
  if(MP)fxs({k:'dj'}); /* other players play the same roll */
  ring(P.x,P.y,46,'#ffe9a8');ring(P.x,P.y,74,'#ffffff');spark(P.x,P.y,'#ffe9a8',14,130,.4,3.2);spark(P.x,P.y,'#ffffff',8,80,.5,2.6);SFX('dodge');
}
const SOL_R=14;
/* rect = [cx, cy, halfW, halfH, H], circle = [cx, cy, r, H]; offsets from the hub centre (C, C). The 3D hub (pagoda, forge, world gate, potion stall, lanterns) and the 2D hub are drawn differently, so each has its own list. */
const SOL3={rects:[[0,0,78,78,9],[0,0,48,48,54],[225,90,39,32,42],[225,150,15,14,19],[-165,-99,36,22,21]],circ:[[0,-255,52,12],[0,-255,26,81],[0,-210,9,262],[-39,-277,9,262],[39,-277,9,262],[-270,90,10,105],[-180,90,10,105]]};
for(let i=0;i<12;i++){const a=i/12*Math.PI*2,r=(TOWN/1.5-6)*1.5;SOL3.circ.push([Math.cos(a)*r,Math.sin(a)*r,8,39])}
const QSOL=[[-225,165,11,60],[185,155,11,60]]; /* v5_384 quest NPCs (QNPC in 03_quests.js) */
const SOL2={rects:[[0,-36,69,51,60],[-169,50,26,20,22],[NPC.x-C,NPC.y-C+6,26,13,24]],circ:[[180,45,16,14],[0,-255,52,12],[0,-255,26,81],[0,-210,9,262],[-39,-277,9,262],[39,-277,9,262]]};
SOL3.circ.push(...QSOL);SOL2.circ.push(...QSOL);
/* scenery: collision radius (fraction of drawn size 28 x scale) and top height per world kit (forest, crystal, ruins, fungal, snow) and prop; null height = never standable; radius 0 = walk-through.
   2D draws every prop the same way (tree, rock, flat flowers), so it has its own numbers. */
const DECO_N=54; /* props per kit (v5_255: 24 -> 54); keep equal to the number of props AL3D.kit() builds */
const DECO_R3=[[.45,.7,.65,.6,.35,.45,0,0,.9,.4,.45,.6,.65,.5,.5,.15,.6,0,0,.6,.55,0,.8,.4,.5,.4,.5,0,.45,0,0,0,.2,.4,.8,.65,.9,0,0,.35,.2,0,.7,.8,.8,.3,.4,.4,.75,.45,.9,.9,.9,1],[.5,.85,.4,.7,.8,0,.4,.75,.3,.9,.7,.85,0,.35,1,.3,.5,.85,0,.4,.6,.25,.6,.6,0,.4,0,0,0,.5,0,.65,0,.5,0,.55,.2,.4,0,0,.4,0,.6,1.1,0,.8,.9,1,.5,0,.45,.4,.5,.8],[.8,.8,.9,.55,.9,1.1,.5,.9,1.1,.9,.4,.9,.4,.7,.45,0,1.1,.9,.3,.85,1,1,.7,1.2,.55,.4,.5,0,.7,.4,.4,.9,0,0,.9,.35,.55,0,.8,.4,.4,.65,.5,.8,.9,.8,0,.5,1,.3,.9,.3,.7,.7],[.5,0,.8,.35,.55,0,.5,.6,.45,0,1,.6,.45,1.1,.3,0,.25,0,.55,1.2,.55,.75,.85,.8,0,.5,0,0,0,0,.4,.5,.4,0,.4,.2,0,0,.55,.4,0,.65,.8,.7,.6,.6,.9,0,.3,.9,.4,.45,.6,.5],[.4,.25,.7,.6,.8,0,.45,.3,.45,.45,.8,0,.55,.9,.75,.8,0,.4,1.2,.8,.75,.45,.15,.55,0,.65,.2,.4,.65,0,0,.3,.7,.4,0,0,.7,.3,0,.9,.3,.8,1,.7,0,.5,.5,.3,.6,.7,.9,.6,.8,.2]]; /* collision radius per prop, as a fraction of drawn size 28 x scale (0 = walk-through) */
const DECO_H3=[[null,0.95,0.8,0.45,null,0.5,0,0,1.2,null,null,0.4,0.8,null,1.1,null,null,0,0,0.3,null,0,null,null,null,null,null,null,null,null,null,null,null,null,null,0.8,0.5,null,null,null,null,null,0.55,1,0.6,null,null,2.4,0.4,0.98,null,0.8,0.75,0.9],[null,1.1,null,null,0.5,0,null,0.9,null,null,0.8,1.1,0,null,0.6,null,null,0.3,0,3,null,null,0.7,null,null,null,null,null,null,null,null,0.8,null,null,null,null,null,null,null,null,null,null,null,0.3,null,null,null,1,0.5,null,0.4,null,null,0.4],[2.7,1.3,1.5,1.2,0.8,2.55,null,0.7,1.1,0.9,null,0.75,null,0.6,null,0,1,0.8,null,0.8,1,2.3,0.7,0.45,null,null,null,null,0.5,null,null,null,null,null,null,null,null,null,0.55,null,0.3,0.8,null,0.7,null,0.5,null,null,0.7,null,1.45,null,0.35,0.4],[null,0,0.6,null,0.6,0,1.85,1.2,null,0,0.6,null,null,0.5,null,0,null,0,0.85,0.9,null,0.7,1,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,null,0.8,0.9,0.4,null,0.9,null,null,null,null,null,null,0.5,0.6],[null,null,0.8,null,1,0,null,null,null,null,0.9,0,1.1,null,0.9,0.65,0,null,0.65,null,1.25,0.55,null,null,null,0.8,null,null,0.8,null,null,null,0.5,null,null,null,0.8,null,null,null,1.85,0.5,1,0.3,null,0.8,null,2.4,0.3,0.65,null,1.4,null,null]]; /* standable top height per prop (null = never standable). v5_459: the 9 flat-topped props that were still solid (posts, slabs, stumps, a bench-like block) are standable now */
function decoR(d,is3,kit){return is3?DECO_R3[kit][d.k]*28*d.s:(d.k%3===0?9*d.s:d.k%3===1?14*d.s:0)} /* 2D draws every prop as one of 3 shapes: k%3 */
function decoH(d,is3,kit){if(is3){const h=DECO_H3[kit][d.k];return h==null?Infinity:h*28*d.s}return d.k%3===1?20*d.s:Infinity}
/* highest standable top under (x,y) that is at most `z0 + STEP` above my previous height (0 = the ground) */
function supportH(x,y,z0){
  const is3=!!(MODE3D&&T3.r),lim=z0+STEP+.01;let best=0;
  if(Math.abs(x-C)<=520&&Math.abs(y-C)<=520){
    const L=is3?SOL3:SOL2;
    for(const q of L.rects)if(q[4]<=lim&&q[4]>best&&Math.abs(x-(C+q[0]))<=q[2]+3&&Math.abs(y-(C+q[1]))<=q[3]+3)best=q[4];
    for(const q of L.circ)if(q[3]<=lim&&q[3]>best&&Math.hypot(x-(C+q[0]),y-(C+q[1]))<=q[2]+3)best=q[3];
  }
  {const a=BG.get(((x/256)|0)*512+((y/256)|0));if(a)for(const b of a)if(b.H<=lim&&b.H>best&&(b.rd?Math.hypot(x-b.x,y-b.y)<=b.hw+3:Math.abs(x-b.x)<=b.hw+3&&Math.abs(y-b.y)<=b.hh+3))best=b.H} /* v5_171 / v5_172 standable tops (watchtowers, ziggurat tiers, wells) */
  const kit=is3?kitOf(curWorld):0,cx=(x/256)|0,cy=(y/256)|0;
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++){const a=DG.get(gx*512+gy);if(!a)continue;
    for(const ix of a){if(is3&&LOW&&ix%3)continue;const d=deco[ix],r=decoR(d,is3,kit);if(r<=0)continue;const h=decoH(d,is3,kit);if(h>lim||h<=best)continue;
      if(Math.hypot(x-d.x,y-d.y)<=r+3)best=h}}
  return best;
}
/* ---------- v5_172 2D drawing of one building. (x,y) = footprint centre on screen, ex = how far its top is drawn above the ground ---------- */
function drawB2(b,x,y,ex){
  const k=b.k,hw=b.hw,hh=b.hh,c=ctx,R=(a,bb,w,h,f)=>{c.fillStyle=f;c.fillRect(a,bb,w,h)},
    poly=(pts,f)=>{c.fillStyle=f;c.beginPath();c.moveTo(pts[0],pts[1]);for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);c.closePath();c.fill()},
    circ=(a,bb,r,f)=>{c.fillStyle=f;c.beginPath();c.arc(a,bb,r,0,6.2832);c.fill()},
    dark=a=>R(x-hw,y+hh-ex,hw*2,ex,a),sh=()=>{c.fillStyle='rgba(0,0,0,.28)';if(b.rd){c.beginPath();c.arc(x+9,y+10,hw,0,6.2832);c.fill()}else c.fillRect(x-hw+9,y-hh+10,hw*2,hh*2)};
  sh();
  const lit='rgba(255,214,120,.85)',door=()=>R(x-9,y+hh-26,18,26,'#17120f');
  if(k===0){
    const wall=b.v===3?b.wh*.62:b.wh*.55;
    if(b.v===2){R(x-hw,y+hh-wall,hw*2,wall,b.wc);R(x-hw,y-hh-wall,hw*2,hh*2,b.tc);R(x-hw+4,y-hh-wall+4,hw*2-8,hh*2-8,b.rc);R(x-hw*.5,y-hh*.4-wall,hw*.5,hh*.5,b.wc)}
    else{R(x-hw,y+hh-wall,hw*2,wall,b.wc);
      if(b.v===1)poly([x-hw-8,y+hh-wall+4,x+hw+8,y+hh-wall+4,x,y-hh-wall*.95],b.rc);else poly([x-hw-8,y+hh-wall+4,x-hw*.55,y-hh-wall*.45,x+hw*.55,y-hh-wall*.45,x+hw+8,y+hh-wall+4],b.rc);
      c.fillStyle='rgba(255,255,255,.1)';c.fillRect(x-hw*.3,y-hh-wall*.3,hw*.6,hh*1.2);if(b.sd%2)R(x+hw*.3,y-hh-wall*.45-12,10,16,'#3a3532')}
    door();c.fillStyle=lit;if(hw>=60){c.fillRect(x-hw*.62,y+hh-wall*.72,11,11);c.fillRect(x+hw*.62-11,y+hh-wall*.72,11,11)}else c.fillRect(x+hw*.45-5,y+hh-wall*.72,10,10);
  }else if(k===1||k===12){
    const wall=k===1?b.wh*.6:b.wh*.7;R(x-hw,y+hh-wall,hw*2,wall,b.wc);
    if(k===1){poly([x-hw-12,y+hh-wall+5,x-hw*.6,y-hh-wall*.55,x+hw*.6,y-hh-wall*.55,x+hw+12,y+hh-wall+5],b.rc);R(x-hw*.62,y-hh-wall*.65,hw*1.24,7,b.ac);
      for(let q=-1;q<=1;q+=2)R(x+q*hw*.72-4,y+hh-wall,8,wall,b.tc);circ(x-hw*.6,y-hh-wall*.55,5,b.ac);circ(x+hw*.6,y-hh-wall*.55,5,b.ac)}
    else{poly([x-hw-8,y+hh-wall+4,x-hw+14,y-hh-wall*1.2,x+hw-14,y-hh-wall*1.2,x+hw+8,y+hh-wall+4],b.rc);R(x-hw+14,y-hh-wall*1.2,hw*2-28,4,b.ac)}
    R(x-14,y+hh-30,28,30,'#17120f');c.fillStyle=lit;for(let q=-2;q<=2;q+=1)if(q)c.fillRect(x+q*hw*.33-5,y+hh-wall*.7,10,10);
  }else if(k===2){
    R(x-hw,y-hh,hw*2,hh*2,b.wc);c.fillStyle='rgba(0,0,0,.22)';c.fillRect(x-hw,y+hh-ex*.6,hw*2,ex*.6);
    R(x-hw-4,y-hh-4,hw*2+8,hh*2-ex*.3,b.rc);const m=Math.max(3,Math.round(hw/9));for(let q=0;q<m;q++)R(x-hw+(q+.5)*(hw*2/m)-4,y-hh-10,8,8,b.wc);R(x-8,y+hh-24,16,22,'#14110f');
  }else if(k===3){
    const n=b.n,w0=hw*2;R(x-hw*1.05,y+hh-14,hw*2.1,14,'#6a625a');
    for(let t=0;t<n;t++){const wi=w0*(1-.15*t),yb=y+hh-14-t*34,tw=wi*.74,rw=wi*1.15;R(x-tw/2,yb-30,tw,30,b.wc);R(x-tw/2+4,yb-22,tw-8,6,b.ac);
      poly([x-rw/2,yb-24,x-rw*.22,yb-48,x+rw*.22,yb-48,x+rw/2,yb-24],b.rc)}
    const top=y+hh-14-n*34-36;R(x-2,top-30,4,34,b.ac);circ(x,top-32,5,b.ac);door();
  }else if(k===4){
    const tot=Math.min(b.wh*.6,300),gcl='rgba(190,230,255,.55)',win=(x0,w,yTop,h)=>{for(let r=0;r<h/14;r++)for(let q=0;q<w/12;q++){c.fillStyle=((r*7+q*13+b.sd)%5)<2?lit:gcl;c.fillRect(x0+q*12+3,yTop+r*14+3,7,8)}};
    if(b.v===0){const sec=[[1,tot*.55],[.74,tot*.28],[.5,tot*.17]];let yb=y+hh;
      for(const [f,h] of sec){const w=hw*2*f;R(x-w/2,yb-h,w,h,b.wc);win(x-w/2,w,yb-h,h);R(x-w/2-2,yb-h-4,w+4,5,b.tc);yb-=h}
      R(x-2,yb-50,4,50,'#3a3a3a');circ(x,yb-50,4,'#ff4a3a')}
    else if(b.v===1){R(x-hw,y+hh-tot,hw*2,tot,b.wc);win(x-hw,hw*2,y+hh-tot,tot);poly([x-hw-4,y+hh-tot,x-hw*.35,y+hh-tot-hw*.95,x+hw*.35,y+hh-tot-hw*.95,x+hw+4,y+hh-tot],b.rc);R(x-2,y+hh-tot-hw*.95-30,4,32,b.ac)}
    else{R(x-hw,y-tot,hw*2,tot,b.wc);circ(x,y,hw,b.wc);circ(x,y-tot,hw,b.tc);win(x-hw,hw*2,y-tot,tot);c.fillStyle=b.rc;c.beginPath();c.arc(x,y-tot,hw*.7,Math.PI,0);c.fill();R(x-2,y-tot-hw*.7-30,4,32,b.ac)}
    R(x-hw-3,y+hh-18,hw*2+6,18,b.tc);R(x-9,y+hh-18,18,18,'#17120f');
  }else if(k===5){
    const wall=b.wh*.6;R(x-hw,y+hh-wall,hw*2,wall,b.wc);R(x-hw-4,y+hh-wall-6,hw*2+8,8,b.tc);
    for(const q of[-1,1]){R(x+q*(hw-4)-6,y+hh-wall-60,12,wall+56,b.wc);poly([x+q*(hw-4)-9,y+hh-wall-60,x+q*(hw-4)+9,y+hh-wall-60,x+q*(hw-4),y+hh-wall-86],b.rc)}
    c.fillStyle=b.rc;c.beginPath();c.arc(x,y+hh-wall-6,hw*.66,Math.PI,0);c.fill();c.fillStyle='rgba(255,255,255,.14)';c.beginPath();c.arc(x-hw*.2,y+hh-wall-hw*.2,hw*.28,Math.PI,Math.PI*1.7);c.fill();R(x-2,y+hh-wall-6-hw*.66-22,4,24,b.ac);circ(x,y+hh-wall-6-hw*.66-24,4,b.ac);
    c.fillStyle='#17120f';c.beginPath();c.arc(x,y+hh,13,Math.PI,0);c.fill();
  }else if(k===6||k===13||k===10){
    const r=hw,H2=Math.min(b.wh*.62,260);circ(x,y,r,'#3a3530');
    if(k===13){const bands=4;for(let q=0;q<bands;q++){const w=r*(1-.1*q),yy=y-H2*q/bands;R(x-w,yy-H2/bands,w*2,H2/bands+1,q%2?b.rc:'#e8e4dc')}circ(x,y-H2-4,r*.5,'#ffe9a0');poly([x-r*.7,y-H2-4,x,y-H2-r*1.1,x+r*.7,y-H2-4],b.rc)}
    else if(k===10){poly([x-r,y,x-r*.68,y-H2,x+r*.68,y-H2,x+r,y],b.wc);poly([x-r*.8,y-H2+4,x,y-H2-r*.95,x+r*.8,y-H2+4],b.rc);
      const bx=x,by=y-H2*.8;c.strokeStyle='#a8895f';c.lineWidth=7;c.beginPath();c.moveTo(bx-62,by-62);c.lineTo(bx+62,by+62);c.moveTo(bx+62,by-62);c.lineTo(bx-62,by+62);c.stroke();circ(bx,by,7,b.tc)}
    else{R(x-r,y-H2,r*2,H2,b.wc);circ(x,y-H2,r,b.tc);R(x-r-5,y-H2-4,r*2+10,10,b.tc);poly([x-r-8,y-H2,x,y-H2-r*1.5,x+r+8,y-H2],b.rc);c.fillStyle=lit;for(let q=1;q<4;q++)c.fillRect(x-4+((q%2)?-r*.3:r*.3),y-H2*q/4,8,10)}
    R(x-7,y-4,14,16,'#17120f');
  }else if(k===7){
    circ(x,y,hw,b.wc);R(x-hw,y-34,hw*2,34,b.wc);c.fillStyle=b.ac;c.fillRect(x-hw,y-18,hw*2,4);circ(x,y-34,hw,b.rc);circ(x,y-44,hw*.55,'rgba(255,255,255,.12)');circ(x,y-52,5,b.tc);R(x-6,y-4,12,16,'#17120f');
  }else if(k===8){
    const H2=Math.min(b.wh*.62,270);R(x-hw*1.6,y+hh-10,hw*3.2,10,'#6a625a');poly([x-hw,y+hh-10,x-hw*.7,y+hh-H2,x+hw*.7,y+hh-H2,x+hw,y+hh-10],b.wc);
    poly([x-hw*.7,y+hh-H2,x,y+hh-H2-hw*1.4,x+hw*.7,y+hh-H2],b.ac);c.fillStyle='rgba(0,0,0,.25)';for(let q=1;q<=3;q++)c.fillRect(x-4,y+hh-10-q*H2*.22,8,12);
  }else if(k===9){
    const H2=b.H*.9;R(x-hw,y+hh-H2,hw*2,H2,b.zt?b.wc:b.tc);R(x-hw,y-hh-H2,hw*2,hh*2,b.zt===2?b.rc:b.wc);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(x-hw,y+hh-H2,hw*2,5);
    if(b.zt===0){R(x-14,y+hh-24,28,24,'#17120f')}
    if(b.zt===2){R(x-14,y-14-H2,28,22,b.tc);poly([x-20,y-14-H2,x,y-34-H2,x+20,y-14-H2],b.rc);circ(x,y-40-H2,5,b.ac)}
  }else if(k===11){
    const H2=Math.min(b.wh*.62,260);R(x-hw*1.4,y+hh-8,hw*2.8,8,b.tc);
    for(const s of[[-1,.5],[1,.42],[.0,1]]){const cx=x+s[0]*hw*.9,h=H2*s[1],w=hw*(s[1]>.9?.85:.45);const base=y+hh-6;
      poly([cx,base,cx+w,base-h*.45,cx,base-h,cx-w,base-h*.45],b.ac);poly([cx,base,cx+w,base-h*.45,cx,base-h],'rgba(255,255,255,.25)')}
  }else if(k===14){
    circ(x,y,hw,'#6a625a');circ(x,y,hw*.62,'#1d3a50');R(x-hw*.8-2,y-40,4,40,'#5a4a3a');R(x+hw*.8-2,y-40,4,40,'#5a4a3a');poly([x-hw*1.1,y-38,x,y-56,x+hw*1.1,y-38],b.rc);
  }else if(k>=15){
    const H2=Math.min(b.wh*.62,260),base=y+hh,line=(w,col)=>{c.strokeStyle=col;c.lineWidth=w},BONE='#e8e4dc',gl=b.ac;
    if(k===15){circ(x,y,hw,'rgba(70,66,56,.55)');for(let q=0;q<9;q++){const a=q/9*6.2832,px=x+Math.cos(a)*hw*.82,py=y+Math.sin(a)*hw*.82,hs=Math.min(b.wh,90)*(.8+((b.sd+q*37)%10)/25);R(px-9,py-hs,18,hs,q%2?b.wc:b.tc);R(px-9,py-hs,18,5,'rgba(255,255,255,.18)')}R(x-hw*.25,y-24,hw*.5,24,b.tc);circ(x,y-30,hw*.12,b.ac)}
    else if(k===16){circ(x,y,hw*.9,'rgba(0,0,0,.18)');R(x-hw*.34,y-H2*.7,hw*.68,H2*.7+4,'#efe6d2');c.fillStyle=b.rc;c.beginPath();c.ellipse(x,y-H2*.72,hw*1.3,H2*.36,0,Math.PI,0);c.fill();c.beginPath();c.ellipse(x,y-H2*.72,hw*1.3,hw*.3,0,0,Math.PI);c.fill();for(let q=0;q<6;q++){circ(x-hw*.9+((b.sd+q*53)%100)/100*hw*1.8,y-H2*.72-((b.sd+q*29)%10)/10*H2*.24,5,'#fff4e0')}R(x-6,y-18,12,20,'#17120f')}
    else if(k===17){const ph=44,wall=Math.min(b.wh*.5,80);for(const sx of[-1,1])R(x+sx*(hw-8)-4,base-ph,8,ph,'#5a4630');R(x-hw-4,base-ph-6,hw*2+8,8,'#6b5236');R(x-hw*.8,base-ph-6-wall,hw*1.6,wall,b.wc);poly([x-hw-6,base-ph-6-wall+3,x-hw*.45,base-ph-wall-6-hh*.9,x+hw*.45,base-ph-wall-6-hh*.9,x+hw+6,base-ph-6-wall+3],b.rc);R(x-9,base-ph-6-wall*.55,18,wall*.55,'#17120f');R(x+hw*.5,base-ph,6,ph,'#8a6a42')}
    else if(k===18){R(x-hw*1.05,base-8,hw*2.1,8,'#6a625a');poly([x-hw,base-8,x,base-H2*1.25,x,base-8],b.wc);poly([x+hw,base-8,x,base-H2*1.25,x,base-8],b.tc);poly([x-hw*.17,base-H2*1.05,x,base-H2*1.25,x+hw*.17,base-H2*1.05],b.ac);R(x-12,base-30,24,30,'#17120f')}
    else if(k===19){line(8,BONE);c.lineCap='round';for(let q=0;q<6;q++){const px=x+(q-2.5)*hw*.36;c.beginPath();c.ellipse(px,base,hh*.9,H2*.9,0,Math.PI,0);c.stroke()}line(10,'#f4f0e6');c.beginPath();c.moveTo(x-hw,base-H2*.9);c.lineTo(x+hw,base-H2*.9);c.stroke();for(let q=-3;q<=3;q++)circ(x+q*hw*.28,base-H2*.9,8,'#f4f0e6')}
    else if(k===20){circ(x,y,hw*1.2,'rgba(0,0,0,.2)');R(x-hw*.7,y-26,hw*1.4,26,b.tc);poly([x,y-H2*1.1,x+hw*.7,y-H2*.55-26,x,y-34,x-hw*.7,y-H2*.55-26],b.ac);poly([x,y-H2*1.1,x+hw*.7,y-H2*.55-26,x,y-34],'rgba(255,255,255,.28)');c.fillStyle='rgba(255,255,255,.18)';c.beginPath();c.arc(x,y-H2*.55-20,hw*1.1,0,6.2832);c.fill()}
    else if(k===21){const bh=Math.min(b.wh*.6,250),cw=hw*2;R(x-hw*1.1,base-12,cw*1.1,12,'#6a625a');R(x-hw,base-bh,cw,bh,b.wc);R(x-hw-6,base-bh-8,cw+12,10,b.tc);R(x-hw,base-bh-cw*.95,cw,cw*.95,b.wc);circ(x,base-bh-cw*.48,hw*.72,'#f3ecd2');c.strokeStyle='#222';c.lineWidth=2.5;c.beginPath();c.moveTo(x,base-bh-cw*.48);c.lineTo(x,base-bh-cw*.48-hw*.5);c.moveTo(x,base-bh-cw*.48);c.lineTo(x+hw*.34,base-bh-cw*.48);c.stroke();poly([x-hw-6,base-bh-cw*.95,x,base-bh-cw*.95-cw*.9,x+hw+6,base-bh-cw*.95],b.rc);R(x-2,base-bh-cw*.95-cw*.9-24,4,26,b.ac);R(x-9,base-26,18,26,'#17120f')}
    else if(k===22){R(x-hw,base-8,hw*2,8,'#6c675d');for(let q=0;q<5;q++){const px=x+(q-2)*hw*.4,h=Math.min(b.wh,150)*(.3+((b.sd+q*41)%10)/14);R(px-8,base-h-8,16,h,b.wc);if(h>b.wh*.55)R(px-10,base-h-14,20,7,b.tc)}R(x-hw*.6,base-Math.min(b.wh*.4,60)-8,hw*.55,Math.min(b.wh*.4,60),b.wc);R(x+hw*.3,base-18,hw*.3,10,b.tc)}
    else if(k===23){const wall=Math.min(b.wh*.42,110);R(x-hw,base-wall,hw*2,wall,b.wc);poly([x-hw-8,base-wall+4,x-hw*.5,base-wall-hh*.45,x+hw*.5,base-wall-hh*.45,x+hw+8,base-wall+4],b.rc);for(const sx of[-1,1]){R(x+sx*hw*.7-(hw*2)*.15,base-b.wh*.8,(hw*2)*.3,b.wh*.8-4,b.wc);poly([x+sx*hw*.7-(hw*2)*.19,base-b.wh*.8,x+sx*hw*.7,base-b.wh*1.1,x+sx*hw*.7+(hw*2)*.19,base-b.wh*.8],b.rc)}R(x-13,base-34,26,34,'#17120f');circ(x,base-wall*.8,9,gl)}
    else if(k===24){circ(x,y,hw*1.1,'rgba(0,0,0,.25)');for(let q=0;q<6;q++){const a=q*1.0472,px=x+Math.cos(a)*hw*.7,py=y+Math.sin(a)*hw*.5,hs=H2*(.35+((b.sd+q*31)%10)/16),w=hw*.28;poly([px,py,px+w,py-hs*.5,px,py-hs,px-w,py-hs*.5],q%2?b.rc:b.ac)}poly([x,y,x+hw*.5,y-H2*.5,x,y-H2*1.15,x-hw*.5,y-H2*.5],b.ac);poly([x,y,x+hw*.5,y-H2*.5,x,y-H2*1.15],'rgba(255,255,255,.28)')}
    else if(k===25){const wall=Math.min(b.wh*.5,120);R(x-hw,base-wall,hw*2,wall,b.wc);poly([x-hw-6,base-wall+4,x-hw*.6,base-wall-hh*.6,x+hw*.6,base-wall-hh*.6,x+hw+6,base-wall+4],b.rc);for(const sx of[-1,1]){R(x+sx*hw*.55-9,base-wall-hh*.6-44,18,wall+hh*.6+40,b.tc);circ(x+sx*hw*.55,base-wall-hh*.6-46,9,'#ff6a2a')}R(x-14,base-28,28,28,'#ff7a2a');R(x-6,base-22,12,10,'#ffd24a')}
    else if(k===26){const gap=22,wall=Math.min(b.wh*.7,150);c.fillStyle='rgba(0,0,0,.2)';c.fillRect(x-hw+10,y-hh+14,hw*2,hh*2);R(x-hw*.7,base-gap+2,hw*1.4,14,'#7a7e89');R(x-hw,base-gap-10,hw*2,12,b.tc);for(let q=0;q<4;q++)R(x-hw*.8+q*hw*1.6/3-6,base-gap-wall,12,wall,b.wc);R(x-hw-4,base-gap-wall-10,hw*2+8,10,b.tc);poly([x-hw-8,base-gap-wall-8,x,base-gap-wall-hh*1.1,x+hw+8,base-gap-wall-8],b.rc)}
    else if(k===27){circ(x,y,hw*1.1,'#e8d9c0');c.fillStyle=b.wc;c.beginPath();c.arc(x,y,hw,Math.PI,0);c.fill();R(x-hw,y-1,hw*2,hw*.5,b.wc);for(let q=0;q<7;q++){const px=x+(q-3)*hw*.28,h=H2*(.35+((b.sd+q*17)%10)/16);poly([px-7,y-hw*.3,px,y-hw*.3-h,px+7,y-hw*.3],q%2?b.rc:b.ac)}circ(x,y-hw-8,9,'#fff6ff')}
    else if(k===28){circ(x,y,hw*1.5,'rgba(0,0,0,.22)');const th=Math.min(b.wh*.62,280);poly([x-hw*.9,y,x-hw*.45,y-th,x+hw*.45,y-th,x+hw*.9,y],b.wc);for(let q=1;q<5;q++)R(x-hw*(.9-q*.1),y-th*q/5,hw*(1.8-q*.2),5,b.tc);circ(x,y-th-12,hw*.9,b.ac);line(2.5,'#fff6a8');c.beginPath();c.moveTo(x,y-th-30);c.lineTo(x-6,y-th-14);c.lineTo(x+5,y-th-10);c.lineTo(x-2,y-th+4);c.stroke()}
    else if(k===29){R(x-hw,base-10,hw*2,10,'#6a625a');const wall=Math.min(b.wh*.4,56);R(x-hw*.6,base-10-wall-hh*.4,hw*1.2,wall,b.wc);poly([x-hw*.7,base-10-wall-hh*.4+3,x-hw*.4,base-10-wall-hh*.4-24,x+hw*.4,base-10-wall-hh*.4-24,x+hw*.7,base-10-wall-hh*.4+3],b.rc);for(const sx of[-1,1])R(x+sx*hw*.62-4,base-10-Math.min(b.wh*.7,92),8,Math.min(b.wh*.7,92),'#c4302b');R(x-hw*.8,base-10-Math.min(b.wh*.7,92)-6,hw*1.6,9,'#c4302b');R(x-hw*.95,base-10-Math.min(b.wh*.7,92)-16,hw*1.9,8,'#1d150f')}
    else if(k===30){R(x-hw*1.05,base-8,hw*2.1,8,'#cfc8b8');const ph=Math.min(b.wh*.8,150);for(const sx of[-1,1])R(x+sx*hw*.76-hw*.21,base-ph,hw*.42,ph,BONE);R(x-hw,base-ph-24,hw*2,26,BONE);R(x-hw*.25,base-ph-24-Math.min(b.wh*.26,42),hw*.5,Math.min(b.wh*.26,42),'#f0ece2');for(const sx of[-1,1]){R(x+sx*hw*.13-6,base-ph-24-30,12,12,'#16120f');poly([x+sx*hw*.2-6,base-ph-24-Math.min(b.wh*.26,42),x+sx*hw*.2,base-ph-24-Math.min(b.wh*.26,42)-22,x+sx*hw*.2+6,base-ph-24-Math.min(b.wh*.26,42)],'#d8d0bd')}}
    else if(k===31){c.fillStyle='#d6cbb0';c.beginPath();c.ellipse(x,y,hw,hw*.62,0,0,6.2832);c.fill();c.fillStyle=b.tc;c.beginPath();c.ellipse(x,y,hw*.86,hw*.52,0,0,6.2832);c.fill();for(let q=0;q<12;q++){circ(x+Math.cos(q*.5236)*hw*.72,y+Math.sin(q*.5236)*hw*.44,3.5,b.ac)}poly([x-hw*.12,y,x,y-Math.min(b.wh*.9,90),x+hw*.5,y+hw*.1],b.ac)}
    else if(k===32){const th=Math.min(b.wh*.55,150);poly([x-hw*1.3,y+hw*.4,x-hw*.9,y-th,x+hw*.9,y-th,x+hw*1.3,y+hw*.4],b.wc);R(x-hw*1.4,y-th-8,hw*2.8,10,b.tc);R(x-hw*1.1,y-th-18,hw*2.2,12,'#6a625a');poly([x-hw*.8,y-th-16,x,y-th-hw*2.9,x+hw*.8,y-th-16],'#ff7a1c');poly([x-hw*.45,y-th-16,x,y-th-hw*2.2,x+hw*.45,y-th-16],'#ffd24a')}
    else if(k===33){const ph=34,wall=Math.min(b.wh*.4,40);for(const sx of[-1,1])R(x+sx*(hw-6)-3,base-ph,6,ph,'#8a6a3a');R(x-hw-3,base-ph-5,hw*2+6,6,'#a8854f');R(x-hw*.86,base-ph-5-wall,hw*1.72,wall,'#c9ad6a');R(x-5,base-ph-5-wall*.7,10,wall*.7,'#3a2a18');poly([x-hw*1.2,base-ph-2-wall,x-hw*.25,base-ph-wall-hh*1.1,x+hw*.25,base-ph-wall-hh*1.1,x+hw*1.2,base-ph-2-wall],'#b59a5a');for(let q=0;q<5;q++)R(x+hw*.5,base-ph+q*7,12,3,'#8a6a3a')}
    else if(k===34){const g1=Math.min(b.wh*.4,46),g2=Math.min(b.wh*.36,42);R(x-hw,base-g1,hw*2,g1,'#d2cab6');R(x-hw-5,base-g1-5,hw*2+10,6,'#5e4128');R(x-hw,base-g1-5-g2,hw*2,g2,'#5e4128');for(let q=-2;q<=2;q++)R(x+q*hw*.38-hw*.1,base-g1-g2*.85,hw*.2,g2*.5,'#f2ecd8');poly([x-hw-8,base-g1-g2-4,x-hw*.5,base-g1-g2-hh*.7,x+hw*.5,base-g1-g2-hh*.7,x+hw+8,base-g1-g2-4],'#a8472e');door()}
    else if(k===35){R(x-hw,base-8,hw*2,8,'#8d826b');for(let q=0;q<6;q++){const px=x+(q-2.5)*hw*.38,h=Math.min(b.wh,150)*(.5+((b.sd+q*41)%10)/20);R(px-8,base-h-8,16,h,'#dccaa4');if(q<5&&((b.sd+q)%3))R(px+9,base-h*.7-8,hw*.38-18,8,'#dccaa4')}R(x-hw*.7,base-Math.min(b.wh*.5,70)-8,hw*.4,Math.min(b.wh*.5,70),'rgba(60,40,30,.5)');for(let q=0;q<5;q++)R(x-hw+((b.sd+q*57)%100)/100*hw*2,base-30-q*9,5,16,'#4f7a3a')}
    else if(k===36){const wall=Math.min(b.wh*.45,120);R(x-hw,base-wall,hw*2,wall,'#ece4cf');poly([x-hw-6,base-wall+3,x-hw*.5,base-wall-hh*.4,x+hw*.5,base-wall-hh*.4,x+hw+6,base-wall+3],'#a8442e');for(const sx of[-1,1]){const tx=x+sx*hw*.62,tw=hw*.3,th=Math.min(b.wh*.8,210);R(tx-tw,base-th,tw*2,th,'#ece4cf');R(tx-tw-3,base-th-6,tw*2+6,7,'#c9bfa5');poly([tx-tw-2,base-th-6,tx,base-th-tw*2.6,tx+tw+2,base-th-6],'#a8442e');R(tx-1.5,base-th-tw*2.6-12,3,14,'#e8e4dc');R(tx-5,base-th-tw*2.6-8,10,3,'#e8e4dc');R(tx-5,base-th*.7,10,16,'#7aa0c8')}R(x-12,base-30,24,30,'#17120f');circ(x,base-wall*.7,9,'#7aa0c8')}
    else if(k===37){const th=Math.min(b.wh*.85,330),fh=Math.min(b.wh*.3,90),cx=x+hw*.55;R(x-hw,base-fh,hw*2,fh,'#9a4a32');poly([x-hw-4,base-fh+2,x-hw*.4,base-fh-24,x+hw*.4,base-fh-24,x+hw+4,base-fh+2],'#7d8791');poly([cx-hw*.17,base-fh,cx-hw*.12,base-th,cx+hw*.12,base-th,cx+hw*.17,base-fh],'#9a4a32');for(let q=1;q<5;q++)R(cx-hw*.17+q*.4,base-fh-(th-fh)*q/5,hw*.34-q*.8,4,'#d9d2c0');R(cx-hw*.15,base-th-6,hw*.3,8,'#3a3330');c.fillStyle='rgba(215,212,205,.7)';for(let q=0;q<3;q++){c.beginPath();c.arc(cx+q*8,base-th-22-q*22,12+q*6,0,6.2832);c.fill()}R(x-14,base-30,28,30,'#17120f')}
    else if(k===38){const cols=['#e63946','#2ec4b6','#ff9f1c','#7b2cbf','#06d6a0'],ph=Math.min(b.wh*.35,90),fr=hw*.9;circ(x,y,hw*1.2,'rgba(0,0,0,.2)');R(x-hw*.3,y-ph,hw*.6,ph,'#cfc6b2');circ(x,y-ph-fr,fr,'#ffd23a');for(let q=-3;q<=3;q++)poly([x+q*fr*.28-6,y-ph-fr*1.7,x+q*fr*.28,y-ph-fr*(2.1+(3-Math.abs(q))*.14),x+q*fr*.28+6,y-ph-fr*1.7],cols[(q+3)%5]);circ(x-fr*.35,y-ph-fr*1.15,fr*.1,'#1a1a1a');circ(x+fr*.35,y-ph-fr*1.15,fr*.1,'#1a1a1a');c.strokeStyle='#b8202e';c.lineWidth=4;c.beginPath();c.arc(x,y-ph-fr*.95,fr*.5,.15,Math.PI-.15);c.stroke()}
    else if(k===39){const wall=Math.min(b.wh*.5,100);R(x-hw*1.02,base-8,hw*2.04,8,'#cfc8b8');R(x-hw,base-wall-8,hw*2,wall,'#f1ecdf');R(x-hw*1.02,base-wall-14,hw*2.04,7,'#d8d1c0');for(let q=0;q<6;q++)R(x+(q-2.5)*hw*.24-4,base-wall-6,8,wall,'#e8e2d2');poly([x-hw*.35,base-wall-14,x,base-wall-hh*.55,x+hw*.35,base-wall-14],'#f1ecdf');R(x-hw*.17,base-wall-14-Math.min(b.wh*.14,26),hw*.34,Math.min(b.wh*.14,26),'#f1ecdf');c.fillStyle='#9fb8c8';c.beginPath();c.arc(x,base-wall-14-Math.min(b.wh*.14,26),hw*.17,Math.PI,0);c.fill();R(x-1.5,base-wall-14-Math.min(b.wh*.14,26)-hw*.17-14,3,14,'#ffc43d')}
    else if(k===40){const th=Math.min(b.wh*.6,190);circ(x,y,hw*1.1,'rgba(0,0,0,.2)');poly([x-hw*1.1,y,x-hw*.8,y-th,x+hw*.8,y-th,x+hw*1.1,y],'#b8ae96');R(x-hw*.9,y-th-24,hw*1.8,26,'#b8ae96');R(x-hw*1.1,y-th-4,hw*2.2,8,'#8d826b');poly([x-hw*1.1,y-th-24,x,y-th-24-hw*1.5,x+hw*1.1,y-th-24],'#9a4a32');R(x-1,y-th-24-hw*1.5-18,2,18,'#8d826b');R(x,y-th-24-hw*1.5-18,10,5,'#0038a8');R(x,y-th-24-hw*1.5-13,10,5,'#ce1126');R(x-hw*.2,y-th*.5,hw*.4,12,'#17120f')}
    else if(k===41){const th=Math.min(b.wh*.75,330);poly([x-hw*1.1,y+hh*.3,x-hw*.14,y-th,x+hw*.14,y-th,x+hw*1.1,y+hh*.3],'#4f7d3e');poly([x-hw*.7,y-th*.28,x-hw*.14,y-th,x+hw*.14,y-th,x+hw*.7,y-th*.28],'#7d7870');poly([x-hw*.35,y-th*.7,x-hw*.14,y-th,x+hw*.14,y-th,x+hw*.35,y-th*.7],'#5a5550');c.fillStyle='rgba(215,212,205,.7)';for(let q=0;q<4;q++){c.beginPath();c.arc(x+q*9,y-th-14-q*26,14+q*7,0,6.2832);c.fill()}}
  }
}
/* vertical movement of the player: jump, landing, standing on a top, stepping up, falling off an edge */
function playerVert(dt){
  const z0=P.jz||0,S=supportH(P.x,P.y,z0);
  if(P.air&&P.jn===2){const u=(performance.now()/1000-P.djS)/DJ_ROLL_T;P.dju=u<1?u:-1;if(u<1)spark(P.x,P.y,'#ffe9a8',2,36,.3,2.6)}else P.dju=-1; /* v5_459 roll progress */
  if(P.air){
    P.vz-=JUMP_G*dt;const z1=z0+P.vz*dt;
    if(P.vz<=0&&z1<=S){P.jz=S;P.vz=0;P.air=false;P.jn=0;P.dju=-1;P.jcd=JUMP_CD;ring(P.x,P.y,30,'#d9f2ff');spark(P.x,P.y,'#cdbfa0',6,70,.3,2.4)}
    else P.jz=Math.max(0,z1);
  }else{
    if(P.jcd>0)P.jcd-=dt;
    if(S>z0+.01)P.jz=S;                   /* walked / landed onto a low top: step up */
    else if(S<z0-.01){P.air=true;P.vz=0;P.jn=1}  /* walked off an edge: fall (v5_459 counts as the first jump, one air jump is left) */
    else P.jz=S;
  }
  /* tell the other players my height (only while off the ground, plus the final 0) */
  const now=performance.now()/1000,jz=Math.round(P.jz||0);
  if(MP&&(!P.jzT||now-P.jzT>=.1)&&(Math.abs(jz-(P.jzS||0))>=3||(jz!==(P.jzS||0)&&(jz===0||P.jzS===0))||(jz>0&&now-(P.jzT||0)>1.5))){P.jzS=jz;P.jzT=now;fxs({k:'jz',z:jz})}
}
/* push (x,y) out of every solid that is higher than me; returns true when it had to move */
function decoPush(o,is3){
  const SR=o.sr||SOL_R,kit=is3?kitOf(curWorld):0,z=o.jz||0;let hit=false;
  const cx=(o.x/256)|0,cy=(o.y/256)|0;
  for(let gx=cx-1;gx<=cx+1;gx++)for(let gy=cy-1;gy<=cy+1;gy++){
    const a=DG.get(gx*512+gy);if(!a)continue;
    for(const ix of a){
      if(is3&&LOW&&ix%3)continue; /* phones draw only every 3rd prop in 3D, so only those are solid */
      const d=deco[ix],rr=decoR(d,is3,kit);if(rr<=0)continue;
      const H=decoH(d,is3,kit);if(z>=H-1||(!o.air&&H-z<=STEP))continue; /* above it, or a low step I simply walk up */
      const r=rr+SR,dx=o.x-d.x,dy=o.y-d.y,d2=dx*dx+dy*dy;if(d2>=r*r)continue;
      hit=true;const dd=Math.sqrt(d2);o.x=d.x+(dd>1e-3?dx/dd:1)*r;o.y=d.y+(dd>1e-3?dy/dd:0)*r;
    }
  }
  return hit;
}
function solidPush(o){
  const SR=o.sr||SOL_R,is3=!!(MODE3D&&T3.r);let hit=false;
  for(let it=0;it<2;it++)if(decoPush(o,is3))hit=true;
  for(let it=0;it<2;it++){ /* v5_171 village buildings (rects, same rules as the hub structures) */
    const a=BG.get(((o.x/256)|0)*512+((o.y/256)|0));if(!a)break;const z=o.jz||0;let any=false;
    for(const b of a){
      if(z>=b.H-1||(!o.air&&b.H-z<=STEP))continue;
      if(b.rd){const dx=o.x-b.x,dy=o.y-b.y,R=b.hw+SR,d2=dx*dx+dy*dy;if(d2>=R*R)continue;hit=any=true;const d=Math.sqrt(d2);o.x=b.x+(d>1e-3?dx/d:1)*R;o.y=b.y+(d>1e-3?dy/d:0)*R;continue}
      const x0=b.x-b.hw,x1=b.x+b.hw,y0=b.y-b.hh,y1=b.y+b.hh,qx=clamp(o.x,x0,x1),qy=clamp(o.y,y0,y1),dx=o.x-qx,dy=o.y-qy,d2=dx*dx+dy*dy;
      if(d2>=SR*SR)continue;hit=any=true;
      if(d2>1e-6){const d=Math.sqrt(d2);o.x=qx+dx/d*SR;o.y=qy+dy/d*SR}
      else{const l=o.x-x0,r=x1-o.x,t=o.y-y0,bt=y1-o.y,m=Math.min(l,r,t,bt);
        if(m===l)o.x=x0-SR;else if(m===r)o.x=x1+SR;else if(m===t)o.y=y0-SR;else o.y=y1+SR}
    }
    if(!any)break;
  }
  if(Math.abs(o.x-C)>520||Math.abs(o.y-C)>520)return hit;
  const L=is3?SOL3:SOL2,z=o.jz||0;
  for(let it=0;it<2;it++){
    for(const q of L.rects){
      if(z>=q[4]-1||(!o.air&&q[4]-z<=STEP))continue;
      const cx=C+q[0],cy=C+q[1],x0=cx-q[2],x1=cx+q[2],y0=cy-q[3],y1=cy+q[3],qx=clamp(o.x,x0,x1),qy=clamp(o.y,y0,y1),dx=o.x-qx,dy=o.y-qy,d2=dx*dx+dy*dy;
      if(d2>=SR*SR)continue;hit=true;
      if(d2>1e-6){const d=Math.sqrt(d2);o.x=qx+dx/d*SR;o.y=qy+dy/d*SR}
      else{const l=o.x-x0,r=x1-o.x,t=o.y-y0,b=y1-o.y,m=Math.min(l,r,t,b); /* centre is inside: leave by the nearest side */
        if(m===l)o.x=x0-SR;else if(m===r)o.x=x1+SR;else if(m===t)o.y=y0-SR;else o.y=y1+SR}
    }
    for(const q of L.circ){
      if(z>=q[3]-1||(!o.air&&q[3]-z<=STEP))continue;
      const dx=o.x-(C+q[0]),dy=o.y-(C+q[1]),R=q[2]+SR,d2=dx*dx+dy*dy;
      if(d2>=R*R)continue;hit=true;const d=Math.sqrt(d2);o.x=C+q[0]+(d>1e-3?dx/d:1)*R;o.y=C+q[1]+(d>1e-3?dy/d:0)*R;
    }
  }
  return hit;
}
/* v5_466 FREE DESTINATION: a click / world-map Move / chat location that lands INSIDE a building, hub structure or solid prop is moved to the nearest spot outside it (a small margin
   from the wall), so the walk can arrive. Uses the same push-out as walking (solidPush), repeated in case the nearest edge is inside the next building. */
function freeDest(x,y){
  const o={x:x,y:y,jz:0,air:false,sr:SOL_R+8};
  for(let n=0;n<8&&solidPush(o);n++){}
  return{x:o.x,y:o.y};
}
/* v5_381 MONSTERS ARE SOLID-BLOCKED TOO: the same push-out the player gets (buildings, props, hub structures), with the monster's own body radius. A chasing monster slides along a wall instead of walking through it.
   Only monsters near you are checked (far ones cannot be seen or touched; they are pushed out as soon as they come within MON_SOLID_D). */
const MON_SOLID_D=1500;
/* v5_383 OUT OF MELEE REACH: while you stand on (or jump over) a structure taller than a step, ground monsters cannot hit you: they cannot climb and the walls now keep them out. The server and the old distance rule only measured flat distance, so a monster at the foot of a wall still hit you on the roof. */
function overSolid(){return supportH(P.x,P.y,P.jz||0)>STEP}
function monSolid(m){
  if(m.dead||m.pend)return false;
  if(Math.abs(m.x-P.x)>MON_SOLID_D||Math.abs(m.y-P.y)>MON_SOLID_D)return false;
  m.sr=Math.max(10,Math.min(40,m.r*.9));m.jz=0;m.air=false;
  return solidPush(m);
}
function updatePlayer(dt){
  if(P.dead>0){P.air=false;P.vz=0;P.jz=0;P.jn=0;P.dju=-1;P.dead-=dt;if(P.dead<=0)respawn();return}
  if(P.xfer){P.mv=null;P.target=null;P.task=null;P.mine=0;P.arRun=null;return} /* v5_341 world transfer: standing still while the next world loads */
  P.atkCd-=dt;P.hurt-=dt;P.swing-=dt;
  P.pvpT=(MP&&(PVPLVL>0||CW.en.size>0||DUEL)&&P.dead<=0&&!inTown())?1:0; /* v5_158 legacy flag, now simply 'my mode lets me attack players' (the old 30 s flag and the always-on Arena are gone) */
  const ox0=P.x,oy0=P.y;
  pot.hp=Math.max(0,pot.hp-dt);pot.qi=Math.max(0,pot.qi-dt);pot.tp=Math.max(0,pot.tp-dt);pot.ck=Math.max(0,pot.ck-dt);
  if(P.tp>0){if(dist(P.x,P.y,P.tpx,P.tpy)>30)cancelTp('Teleport cancelled: you moved.');else{P.tp-=dt;tpFx(dt);if(P.tp<=0)finishTp()}}
  autoPot();for(let i=0;i<SCD.length;i++)if(SCD[i]>0)SCD[i]-=dt;P.bfT-=dt;P.vlT-=dt;P.drT-=dt;P.ceT-=dt;if(P.lsT>0)P.lsT-=dt;if(P.rfT>0)P.rfT-=dt;if(P.linkT>0)P.linkT-=dt;if(P.markT>0)P.markT-=dt;if(P.absT>0)P.absT-=dt;if(P.gsT>0)P.gsT-=dt;if(P.slowT>0)P.slowT-=dt;if(P.sprT>0)P.sprT-=dt;if(P.galeLock>0)P.galeLock-=dt;P.inv-=dt;if(P.shT>0){P.shT-=dt;if(P.shT<=0)P.sh=0}
  P.qi=Math.min(maxQi(),P.qi+dt*(3+P.lvl*.1+maxQi()*qrgVal()/100));
  if(P.hubSkMsg>0)P.hubSkMsg-=dt;
  if(P.rngMsg>0)P.rngMsg-=dt;
  if(inTown()){P.hp=Math.min(maxHp(),P.hp+maxHp()*.08*dt);P.qi=Math.min(maxQi(),P.qi+dt*8)}
  else P.hp=Math.min(maxHp(),P.hp+dt*(1+P.lvl*.15));

  if(amine&&!P.task&&!P.target&&!P.mv&&P.tp<=0&&!inTown()){
    amT-=dt;if(amT<=0){amT=.5;const o=nearestOre();if(o){P.task=o;P.mine=0;amWait=false}else if(!amWait){amWait=true;say('Auto-mine: waiting for an ore vein to respawn.','#8d9aa2')}}
  }
  {const rd=Math.hypot(P.x-(P.rlx===undefined?P.x:P.rlx),P.y-(P.rly===undefined?P.y:P.rly));P.rlx=P.x;P.rly=P.y; /* v5_278 how long you have been running without stopping (teleports / knock-backs are ignored) */
   if(rd>dt*40&&rd<dt*moveSpd()*4)P.runT=(P.runT||0)+dt;else if(rd<=dt*40)P.runT=0}
  MVQ.on=false;P.arMvNow=false;const mx0=P.x,my0=P.y; /* v5_397 position at the start of the frame: the reserved-skill approach only walks when nothing else moved you */
  const speed=P.cast>0?0:moveSpd(); /* rooted while casting */
  let ix=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0)+joy.x;
  let iy=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0)+joy.y;
  /* v5_307 JOYSTICK RESPONSE: only a push very near the centre (JOY_WALK = 35% of its range, after the 12% dead zone) WALKS (slow, 30% -> 60% speed, small steps);
     anything beyond that is the normal full speed at once (before: speed grew in step with the push, so full speed needed a full push). Keyboard / tap-to-move are not affected. */
  const JOY_WALK=.35,kbHeld=!!(keys['d']||keys['arrowright']||keys['a']||keys['arrowleft']||keys['s']||keys['arrowdown']||keys['w']||keys['arrowup']),
    jm=Math.hypot(joy.x,joy.y),joyOn=joy.id!==null&&!kbHeld&&jm>.12,joyWalk=joyOn&&jm<JOY_WALK,
    sf=joyWalk?.3+.3*clamp((jm-.12)/(JOY_WALK-.12),0,1):1;
  P.walkSm=(PHONE&&joyWalk)?1:0;   /* v5_302 the 3D avatar takes small steps while walking */
  if(Math.abs(ix)>.12||Math.abs(iy)>.12){
    {const r=camRot(ix,iy);ix=r[0];iy=r[1]}
    const l=Math.max(.001,Math.hypot(ix,iy));   /* v5_307 unit direction: the speed no longer follows the push, only the walk zone slows it (sf) */
    P.x+=ix/l*speed*sf*dt;P.y+=iy/l*speed*sf*dt;if(!(P.dashT>0&&P.dg===3))P.face=Math.atan2(iy,ix);   /* v5_304 a back dive keeps facing the front */
    P.mv=null;P.task=null;P.mine=0;P.fatk=false;P.arRun=null;stopMine('Auto-mine off.');P.arMvNow=true; /* v5_311 you are steering by hand */
  }else if(P.fol&&folStep(dt,speed)){
    /* v5_338 following the party leader (see folStep): out of range -> run to the leader; in range the normal fight / auto-hunt rules below apply */
  }else if(P.arRun){
    /* v5_335 running back to the auto-hunt anchor after a death (set in respawn). Steering by hand cancels it (the branch above), auto-hunt off / another world / no way round at all ends it
       (the realm clamp then puts the player back as before). v5_466: no 40 s limit any more. Monsters are ignored on the way; the anchor itself is not changed. */
    const r=P.arRun;
    /* v5_465 no stuck watchdog any more: a building / structure in the way is walked around (moveToward sidestep, see v5_464 OBSTACLES), so the run back is no longer given up after a few
       seconds without getting closer. It still ends with auto-hunt off, in another world, and when mvGiveUp('arrun') finds no way round at all (24 sidesteps, no progress). v5_466: the 40 s limit is gone too. */
    if(!auto||curWorld===ARENA||!autoAnc||moveToward(r.x,r.y,40,dt,speed,'arrun'))P.arRun=null;
  }else if(P.task){
    const o=P.task;
    if(o.cd>0){P.task=null;P.mine=0}
    else if(moveToward(o.x,o.y,46,dt,speed,'task')){
      P.mine+=dt;
      if(P.mine>=1.6){
        const n=1+(rnd()<.4?1:0)+(P.lvl>20?1:0)+Math.floor(P.lvl/60);
        P.ore+=n;achCount('om',n);lootIcon('o','&#9670;',n,'#7fe0ee');o.cd=30;P.task=null;P.mine=0;if(MP)netSend({t:'mine',i:ores.indexOf(o)});
        pop(o.x,o.y-20,'+'+n+' ore','#7fe0ee',14);say('Mined '+n+' darksteel ore.','#7fe0ee');qCount('mine',1);
      }
    }else P.mine=0;
  }else if(P.target&&!P.target.dead){
    const m=P.target,rng=BASIC_RANGE[P.cls]||0,reach=rng?rng+m.r:P.r+m.r+30;
    /* v5_315 STUCK-TARGET WATCHDOG (auto-hunt): a target that never loses health is dropped and skipped for 10 s, so the character looks for another monster instead of swinging at nothing for hours.
       Causes: the server already killed it but the client missed the kill message (ghost), a predicted kill that was never confirmed (pend), a monster that cannot be reached or hit. */
    if(auto&&!m.isPl&&!m.dummy){
      const cur=MP&&m.hpAuth!==undefined?m.hpAuth:m.hp;
      if(P.tgM!==m){P.tgM=m;P.tgHp=cur;P.tgT=0}
      else if(cur<P.tgHp-.5){P.tgT=0;P.tgHp=cur}else{P.tgT+=dt;P.tgHp=Math.min(P.tgHp,cur)}
      if(dist(m.x,m.y,P.x,P.y)>650)P.tgT=0; /* v5_699 still running to a far monster: not stuck */
      if(m.pend||P.tgT>5){P.skipM=m;P.skipT=10;P.target=null;P.tgM=null;P.fatk=false}
    }else P.tgM=null;
    if(!P.target){/* dropped by the watchdog: nothing to do this frame, the next frame picks a new target */}
    else if(inTown())P.target=null; /* v5_90 no attacking inside the hub */
    else if(m.isPl&&(!MP||!NET.peers.has(m.id)||!pvpOk(m)))P.target=null; /* v5_158 a player target is only valid while my PvP mode allows it (outside the hub) */
    else if(dist(m.x,m.y,P.x,P.y)>(m.isPl?900:STRIP?RF_HUNT_R+150:AUTO_SEE+150)){P.target=null}
    else if(moveToward(m.x,m.y,rng?rng*BASIC_STAND:reach-6,dt,speed,'target')===false){/* chasing */}
    if(P.target&&dist(m.x,m.y,P.x,P.y)<=reach&&P.atkCd<=0&&!(P.atkBlk>0)&&!trOpen()){ /* v5_362 no normal attack for SKILL_ATK_BLOCK (1 s) after a skill cast starts; it comes back by itself */
      P.face=Math.atan2(m.y-P.y,m.x-P.x);
      const c=rnd()<critChance(),dd=dist(m.x,m.y,P.x,P.y);let d=Math.round(atkVal()*(.9+rnd()*.2)*(c?critMul():1)*(1+babVal()/100));
      if(rng){d=Math.max(1,Math.round(d*(1-BASIC_FALL*clamp(dd/reach,0,1))));{const l=Math.max(.06,dd/BASIC_PSPD);projs.push({x:P.x,y:P.y,vx:Math.cos(P.face)*BASIC_PSPD,vy:Math.sin(P.face)*BASIC_PSPD,life:l,l0:l,dmg:0,hit:new Set(),ang:P.face,col:BASIC_COL[P.cls],cos:true,sc:BASIC_PSC})}} /* ranged normal attack: damage falloff + a visible bolt (v5_343: cosmetic projectile flying to the target, replaces the old 6-spark trail; cos:true = it never hits anything) */
      if(m.isPl)hitPeer(m,d,c);else hitMonster(m,d,c);
      P.qi=Math.min(maxQi(),P.qi+3);P.atkCd=atkCd();P.skT='';P.swing=.18;SFX('swing');fxs({k:'sw',f:+P.face.toFixed(2)});if(!rng)skfxCast({t:(basicSwN^=1)?'basic_a':'basic_b',cls:P.cls,x:P.x,y:P.y,face:P.face,tx:m.x,ty:m.y,r:70,col:MELEE_BASIC_COL[P.cls]}); /* v5_343 small sword slash on a melee normal attack */
    }
  }else if(P.mv){
    P.arMvNow=true; /* v5_311 click / tap to move is a move command too */
    if(moveToward(P.mv.x,P.mv.y,6,dt,speed,'mv')){P.mv=null;P.mvDet=null}
  }else if(auto&&P.tp<=0&&inTown()&&!pvpOnly()&&curWorld!==ARENA){
    /* v5_100 auto-hunt inside the hub: attacking is blocked there, so walk out of the hub (toward the nearest monster) and fight outside. Not used in PvP. */
    P.target=null;const m0=nearest(6000),an=m0?Math.atan2(m0.y-C,m0.x-C):Math.atan2(P.y-C,P.x-C);
    moveToward(C+Math.cos(an)*(TOWN+60),C+Math.sin(an)*(TOWN+60),4,dt,speed,'hub');
  }else if(auto&&P.tp<=0){
    P.target=nearest(STRIP?RF_HUNT_R:AUTO_SEE); /* v5_577 Rift: the reach covers a whole group (RF_HUNT_R) */
    if(!P.target&&STRIP){const w=rfAutoGo();if(w)moveToward(w.x,w.y,w.s,dt,speed,'rfgo')} /* v5_577 group cleared: auto-hunt walks on to the next group (then the boss) */
    if(!P.target&&curWorld===ARENA){let b=null,bd=1000;for(const q of foes()){const d=dist(q.x,q.y,P.x,P.y);if(d<bd){bd=d;b=q}}P.target=b}
  }
  if(P.target&&P.target.dead)P.target=null;
  if(!P.target)P.fatk=false; /* F attack mode ends when the target is gone or you walk away */
  if(P.sel&&(P.sel.dead||(P.sel.isPl&&(!MP||!NET.peers.has(P.sel.id)))))P.sel=null;

  P.rsvA=-1;
  if(P.rsv>=0){const rid=EQ[P.rsv];P.rsvT-=dt;
    if(P.dead>0||P.rsvT<=0||rid<0||SCD[rid]>0||!skCanPay(SKILLS[rid]))P.rsv=-1;
    else{
      const oor=skOor(rid); /* v5_397 target out of THIS skill's reach: keep the reservation and walk into range, cast on arrival */
      if(oor){
        if(wantsMove())P.rsv=-1; /* steering by hand cancels it */
        else if(P.tp<=0&&!P.pend&&!(P.cast>0)&&P.x===mx0&&P.y===my0&&!(P.dashT>0)){P.mv=null;P.arMvNow=true;moveToward(oor.t.x,oor.t.y,oor.stop,dt,speed,'oor')}
      }else if(!(P.skLock>0)||P.rsv>=AUTO_SLOTS){const r=P.rsv;P.rsv=-1;useSkill(r)}}} /* v5_189 reserved skill fires first, as soon as it is ready */
  if((auto||P.fatk||(P.target&&!P.target.dead))&&P.tp<=0){ /* v5_111 skills with AUTO lit cast in EVERY attack mode: auto-hunt, F, Space, click / double-click attack, Attack button, PvP attack and fight-back */
    const t=P.target;
    if(t&&!t.dead){
      const d=dist(t.x,t.y,P.x,P.y);
      let near=0;for(const m of (pvpOnly()?foes():mons))if(!m.dead&&dist(m.x,m.y,P.x,P.y)<120)near++;
      {let bs=1e9;for(let i=0;i<AUTO_SLOTS;i++){const id=EQ[i];if(id<0||!AUTOSK[i])continue;const k=SKILLS[id];if(!autoWants(k.t,d,t,near)||!skCanPay(k))continue;const w=Math.max(0,SCD[id]);if(w<bs){bs=w;P.rsvA=i}}} /* v5_189 next auto skill = ready soonest (slot order breaks ties) */
      if(!(P.skLock>0)&&!(P.rsv>=0)&&!wantsMove())for(let i=0;i<AUTO_SLOTS;i++){ /* v5_190 a manually reserved skill is the NEXT cast: auto skills wait for it */ /* v5_153 AUTO skills wait while you steer (keys / joystick): stop moving and they cast again */const id=EQ[i];if(id<0||!AUTOSK[i])continue;const ty=SKILLS[id].t; /* slot 1 first, then 2, 3 ... */
        const u=autoWants(ty,d,t,near);
        if(u&&useSkill(i,true))break} /* first skill that really fired wins; the rest wait for the next cast */
    }
  }
  if(P.cast>0)P.cast-=dt;
  if(P.pend){const q=P.pend;q.t+=dt;if(P.dead>0){P.pend=null;teleClearOwn()}else if(q.t>=q.D){P.pend=null;P.teleOn=q.spec;try{useSkill(q.i,q.auto,true)}finally{P.teleOn=null}}} /* v5_349 second half of a telegraphed cast: the hit, only inside the shown area */
  if(P.skipT>0){P.skipT-=dt;if(P.skipT<=0)P.skipM=null} /* v5_315 */
  if(P.skipOT>0){P.skipOT-=dt;if(P.skipOT<=0)P.skipO=null} /* v5_464 an ore vein that could not be reached is skipped for a while */
  blinkTick(dt); /* v5_363 blink glide + trails */
  trWatch(); /* v5_368 an open trade ends when you move, cast or die */
  P.dcd=Math.max(0,(P.dcd||0)-dt);P.skLock=Math.max(0,(P.skLock||0)-dt);P.atkBlk=Math.max(0,(P.atkBlk||0)-dt);
  if(P.dashT>0){const e0=1-P.dashT/DASH_T;P.dashT-=dt;const e1=1-Math.max(0,P.dashT)/DASH_T,st=DASH_DIST*(dashEase(e1,P.dg)-dashEase(e0,P.dg));P.x+=P.dvx*st;P.y+=P.dvy*st;P.dgU=e1;
    /* v5_142 dash animation: ghost trail left along the path (fades behind you), streak sparks flung backwards, soft landing ring */
    spark(P.x,P.y,'#bfe9ff',3,18,.5,3.6);spark(P.x,P.y,'#ffffff',1,10,.35,2.4);spark(P.x-P.dvx*18,P.y-P.dvy*18,'#7fc4ff',2,70,.3,2.2);
    if(P.dashT<=0){ring(P.x,P.y,58,'#bfe9ff');spark(P.x,P.y,'#e8f6ff',12,110,.4,3);P.dg=0}}
  const d=dist(P.x,P.y,C,C);
  if(d>RIM-20){P.x=C+(P.x-C)/d*(RIM-20);P.y=C+(P.y-C)/d*(RIM-20)}
  if(STRIP){const gy0=stripGateY();if(gy0!==null&&P.y<gy0-2&&time-(P.gateMsgAt===undefined?-99:P.gateMsgAt)>4){P.gateMsgAt=time;say('Clear group '+((RF.gg|0)+1)+' first: the way on opens when every monster of it is down.','#ffc43d',4000)} /* v5_577 the gate */
    const q=stripClamp(P.x,P.y);P.x=q.x;P.y=q.y} /* v5_575 a Rift run is a strip: walls, dashes and teleports all end inside it */
  /* v5_311 moving by hand during auto-hunt: no clamp while you walk; the zone where you stop becomes the new starting realm (silent, no prompt) */
  if(auto){if(P.arMvNow)P.arMoving=true;else if(P.arMoving){P.arMoving=false;autoAnchorNow()}}else P.arMoving=false;
  autoRealmClamp(); /* v5_283 auto-hunt stays within 1 zone of where it was started */
  /* v5_167 solid structures. v5_461 a click-to-move (also from the world map) that runs into a wall / building / prop no longer stops: after a moment pressing on it, it sidesteps along the obstacle (130 units, then straight on again;
     the side flips after 12 tries) and walks around it. It only gives up when it made no progress for 24 tries (water edge, world rim, a closed pocket). */
  /* v5_464 OBSTACLES: the sidestep of v5_461 now works for EVERY automatic move (see moveToward): when a wall / building / prop blocks the walk for a moment, the player sidesteps along it (130 units, side flips
     after 12 tries) and goes on; with no progress for 24 tries mvGiveUp(kind) decides what each command does. Steering by hand is not touched. */
  const mq=MVQ.on?MVQ:null;
  if(!mq){P.mvDet=null;P.mvTg=null;P.mvBest=0;P.mvIt=0;P.mvBlk=0;P.pp=null;P.ppT=0;solidPush(P)}
  else{
    if(!P.mvTg||P.mvK!==mq.k||Math.hypot(mq.x-P.mvTg.x,mq.y-P.mvTg.y)>250){P.mvBest=Math.hypot(mq.x-P.x,mq.y-P.y);P.mvIt=0;P.mvDet=null;P.mvBlk=0} /* a new command / a target that jumped */
    P.mvTg={x:mq.x,y:mq.y};P.mvK=mq.k;
    if(solidPush(P)){
      P.mvBlk=(P.mvBlk||0)+dt;
      if(P.mvBlk>.12){
        P.mvBlk=0;const dd=Math.hypot(mq.x-P.x,mq.y-P.y);
        if(dd<P.mvBest-40){P.mvBest=dd;P.mvIt=0}
        P.mvIt=(P.mvIt|0)+1;
        if(P.mvIt>24)mvGiveUp(mq.k);
        else{
          if(P.mvIt%12===0)P.mvSide=-(P.mvSide||1);
          const sd=P.mvSide||(P.mvSide=1),an=Math.atan2(mq.y-P.y,mq.x-P.x)+sd*Math.PI*.46;
          P.mvDet={x:P.x+Math.cos(an)*130,y:P.y+Math.sin(an)*130,t:.55};P.mvDetK=mq.k;P.pp=null;P.ppT=0; /* v5_467 pushed into something while following a route: plan again after the sidestep */
        }
      }
    }else P.mvBlk=0;
  }
  playerVert(dt);
  const mvd=Math.hypot(P.x-ox0,P.y-oy0);
  P.mvAmt+=((mvd>.05?1:0)-P.mvAmt)*Math.min(1,dt*10);P.anim+=mvd*.07;
  if(Math.cos(P.face)>.1)P.dir=1;else if(Math.cos(P.face)<-.1)P.dir=-1;
}
function updateMonsters(dt){
  const town=inTown();
  if(curWorld!==ARENA){
    if(bossWaveT>20){const qn=qBossNeed();if(qn&&[0,1,2,3].some(t=>(qn.m&(1<<t))&&!mons.some(m=>m.boss&&!m.dead&&m.name===BOSSES[t].n&&m.lvl>=qn.lv)))bossWaveT=20} /* v5_559 the quest needs a boss that is not here: the next wave comes within 20 s */
    bossWaveT-=dt;
    if(bossWaveT<=0){bossWaveT=BOSS_WAIT_MIN+rnd()*(BOSS_WAIT_MAX-BOSS_WAIT_MIN);spawnBossWave()}
    for(let i=mons.length-1;i>=0;i--){
      const m=mons[i];if(!m.boss||m.dummy)continue;
      if(m.dead){if((m.dieT||0)<=0&&!STRIP)mons.splice(i,1);continue}
      if(m.state!=='chase')m.life-=dt; /* vanish timer is paused while the boss is in attack (chase) mode */
      if(m.life<=0){if(P.target===m)P.target=null;say(m.name+' (Lv '+m.lvl+') has vanished.','#8d9aa2');mons.splice(i,1)}
    }
  }
  for(const m of mons){
    if(m.flash>0)m.flash-=dt;if(m.hitT>0)m.hitT-=dt;
    if(m.dummy)continue;
    if(m.dead){
      m.dieT=Math.max(0,(m.dieT||0)-dt);
      m.respawn-=dt;
      if(m.respawn<=0){m.dead=false;m.hp=m.maxhp;m.x=m.hx;m.y=m.hy;m.state='idle'}
      continue;
    }
    m.cd-=dt;m.atkT=Math.max(0,(m.atkT||0)-dt);
    const dp=dist(P.x,P.y,m.x,m.y);
    if(m.state==='chase'){
      /* v5_113 bosses have a MUCH larger leash (BOSS_LEASH from home, BOSS_LOSE from you) so they cannot be dragged out and reset easily; normal monsters unchanged */
      if(P.dead>0||town||dp>(m.boss?BOSS_LOSE:MON_LOSE)||dist(m.x,m.y,m.hx,m.hy)>(m.boss?BOSS_LEASH:MON_LEASH))m.state='return';
    }else if(m.state==='idle'){
      if(P.dead<=0&&!town&&dp<m.aggro)m.state='chase';
      else{
        m.wt-=dt;
        if(m.wt<=0){m.wt=2+rnd()*3;const a=rnd()*6.28;const s=rnd()<.5?0:30;m.wx=Math.cos(a)*s;m.wy=Math.sin(a)*s}
        const nx=m.x+m.wx*dt,ny=m.y+m.wy*dt;
        if(dist(nx,ny,m.hx,m.hy)<120){m.x=nx;m.y=ny}
      }
    }
    if(m.state==='return'){
      const dx=m.hx-m.x,dy=m.hy-m.y,d=Math.hypot(dx,dy);
      if(d<8)m.state='idle';else{m.x+=dx/d*m.spd*1.4*dt;m.y+=dy/d*m.spd*1.4*dt}
      m.hp=Math.min(m.maxhp,m.hp+m.maxhp*.2*dt);
    }else if(m.state==='chase'){
      const reach=m.r+P.r+4;
      if(dp>reach){const dx=P.x-m.x,dy=P.y-m.y;m.x+=dx/dp*m.spd*dt;m.y+=dy/dp*m.spd*dt}
      else if(m.cd<=0&&!overSolid()){ /* v5_383 not while you are up on a roof / platform */
        m.cd=m.boss?1.4:1.2;m.atkT=.25;
        hurtPlayer(Math.max(1,Math.round(m.atk*MON_ATK_MUL*(.85+rnd()*.3)*(1-defRedAt(defVal(),m.lvl))*monGap(m.lvl,P.lvl))),false,m.lvl,m);retaliate(m);
      }
    }
    if(monSolid(m)&&m.state==='return'&&dist(m.x,m.y,m.hx,m.hy)<60)m.state='idle'; /* v5_381 monsters cannot walk into buildings / trees / hub structures; blocked right next to a home spot that is inside one = home */
  }
}
/* ---------- v5_165 SPIRIT VISUALS ----------
   Summons used to be one tiny orbiting spark. Now every spirit is a bright, large body (wolf = head / body / tail + glowing eyes, guardian = big orb with 4 satellites, Dao clone = a tall light figure,
   sentinel = a glowing pillar) with a ground ring that pulses beneath it, and it marks its target SPIRIT_WU seconds before it strikes (line + red ring on the target).
   Other players see them too: the owner sends ONE small 'sp' effect message when the set of spirits changes (kinds, counts, seconds left); the receivers draw them locally. Purely visual. */
const SPIRIT_WU=.35,SPV={1:{r:84,w:1.1},2:{r:104,w:.5},3:{r:66,w:0},4:{r:92,w:.4}}; /* v5_183 orbit speeds roughly halved (were 2.4 / 1.1 / 0 / .9 rad/s) */
/* ---------- v5_447 FIRE ORBS ----------
   Spirit Wolves, Phantom Guardian, Pack Frenzy and Phantom Legion no longer draw a cluster of small sparks per spirit: every spirit is now ONE big glowing fire orb (like fire_guardian_spirit_sample.html).
   It orbits you with a pulsing core and a rising ember trail, and when it strikes it dashes to its target (the 0.35 s strike warning), bursts, and flies back to its orbit slot.
   ORBS is refilled every frame by spiritViz; drawOrbs2D (2D) and the T3.orbs sprites (3D) draw it. Damage, cooldown and range are untouched. */
const ORBS=[],TRAIL=[];
/* v5_449 one fire colour per skill: 0 Spirit Wolves = orange fire, 1 Phantom Guardian = azure, 2 Pack Frenzy (every spirit while the frenzy lasts) = crimson, 3 Phantom Legion = violet.
   g1/g2/g3 = outer glow / mid glow / core (2D and the 3D sprite texture), tr = the four colours of a tail puff over its life */
const ORB_PAL=[
 {g1:[255,120,25],g2:[255,185,60],g3:[255,245,205],tr:[[255,238,170],[255,170,50],[235,70,22],[110,18,10]]},
 {g1:[40,110,255],g2:[90,190,255],g3:[225,247,255],tr:[[215,240,255],[90,185,255],[40,90,235],[12,25,110]]},
 {g1:[200,20,30],g2:[255,80,60],g3:[255,225,205],tr:[[255,215,190],[255,90,60],[210,25,35],[90,5,12]]},
 {g1:[120,45,225],g2:[190,115,255],g3:[248,228,255],tr:[[240,215,255],[190,110,255],[120,45,220],[45,12,100]]}];
const orbHex=v=>'#'+ORB_PAL[v].g2.map(x=>x.toString(16).padStart(2,'0')).join('');
const orbVar=q=>q.rv!==undefined?q.rv:q.fz?2:Math.max(0,Math.min(3,q.v|0));
function fireOrb(q,bx,by,dt,emit,k){
  if(q.ox===undefined){q.ox=bx;q.oy=by;q.lx=bx;q.ly=by;q.sd=rnd()*6.2832}
  const tg=q.tg;
  if(q.wu>0&&tg&&!tg.dead&&!tg.pend){ /* strike warning running: dash to the target (ease-in, like the sample) */
    if(!q.dsh){q.dsh=1;q.dfx=q.ox;q.dfy=q.oy}
    const kk=clamp(1-q.wu/(q.wu0||SPIRIT_WU),0,1),e=kk*kk*kk;
    q.ox=q.dfx+(tg.x-q.dfx)*e;q.oy=q.dfy+(tg.y-q.dfy)*e;q.bk=0;
  }else if(q.dsh){ /* the hit just landed (or the target vanished): burst, then fly back */
    q.dsh=0;q.dfx=q.ox;q.dfy=q.oy;q.bk=0;
    ring(q.ox,q.oy,24,orbHex(orbVar(q)));
  }
  if(!q.dsh){
    if(q.bk===undefined||q.bk>=1){q.ox=bx;q.oy=by}
    else{q.bk=Math.min(1,q.bk+dt/.7);const e=1-Math.pow(1-q.bk,3);q.ox=q.dfx+(bx-q.dfx)*e;q.oy=q.dfy+(by-q.dfy)*e}
  }
  if(emit){ /* v5_448 fire tail: soft glowing puffs left along the path (no small sprites) */
    const edt=Math.max(.016,time-(q.lt||time-.033)),mx=q.ox-q.lx,my=q.oy-q.ly,n=Math.min(3,1+Math.round(Math.hypot(mx,my)/8)),sc=(k===2?7.5:5.5)/17,pv=orbVar(q),hh=46+Math.sin(time*2.5+q.sd)*4;
    for(let i=0;i<n;i++){const f=(i+rnd())/n;if(TRAIL.length>=(LOW?50:120))TRAIL.shift();
      TRAIL.push({x:q.lx+mx*f,y:q.ly+my*f,h:hh,vx:-mx/edt*.22+(rnd()-.5)*26*sc,vy:-my/edt*.22+(rnd()-.5)*26*sc,vh:(30+rnd()*40)*sc,age:0,life:.45+rnd()*.4,r:(9+rnd()*9)*sc,v:pv})}
    q.lx=q.ox;q.ly=q.oy;q.lt=time;
  }
  q.px=q.ox;q.py=q.oy;
  ORBS.push({x:q.ox,y:q.oy,h:46+Math.sin(time*2.5+q.sd)*4,r:k===2?7.5:5.5,v:orbVar(q),sd:q.sd});
}
function fireRgb(t,v){const T=ORB_PAL[v|0].tr;let i=t<.25?0:t<.65?1:2,t0=i===0?0:i===1?.25:.65,t1=i===0?.25:i===1?.65:1,u=(t-t0)/(t1-t0),a=T[i],b=T[i+1];return[a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,a[2]+(b[2]-a[2])*u]} /* tail colour over its life, per palette */
function updTrail(dt){for(let i=TRAIL.length-1;i>=0;i--){const p=TRAIL[i];p.age+=dt;if(p.age>=p.life){TRAIL.splice(i,1);continue}p.x+=p.vx*dt;p.y+=p.vy*dt;p.h+=p.vh*dt;p.vh+=24*dt}}
function orbGlow(x,y,r,c,a){const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+c+','+a+')');g.addColorStop(1,'rgba('+c+',0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fill()}
function drawOrbs2D(ox,oy){
  if(!ORBS.length&&!TRAIL.length)return;
  const ga=ctx.globalAlpha,gc=ctx.globalCompositeOperation;ctx.globalAlpha=1;
  ctx.globalCompositeOperation='lighter';
  for(const p of TRAIL){const t=p.age/p.life,c=fireRgb(t,p.v);orbGlow(p.x+ox,p.y+oy-p.h*.55,p.r*(1-.7*t),Math.round(c[0])+','+Math.round(c[1])+','+Math.round(c[2]),Math.pow(1-t,1.2)*.8)}
  for(const b of ORBS){
    const x=b.x+ox,y=b.y+oy-b.h*.55,R=b.r*(1+.06*Math.sin(time*31+b.sd)+.04*Math.sin(time*17+b.sd));
    ctx.globalCompositeOperation='source-over';ctx.fillStyle='rgba(0,0,0,.2)';ctx.beginPath();ctx.ellipse(b.x+ox,b.y+oy,R*.9,R*.35,0,0,6.2832);ctx.fill(); /* ground shadow */
    ctx.globalCompositeOperation='lighter';
    const pl=ORB_PAL[b.v];orbGlow(x,y,R*2.8,pl.g1.join(','),.5);orbGlow(x,y,R*1.5,pl.g2.join(','),.95);orbGlow(x,y,R*.8,pl.g3.join(','),1);
  }
  ctx.globalAlpha=ga;ctx.globalCompositeOperation=gc;
}
function spiritViz(o,list,dt){
  if(!list.length)return;
  const emit=((o.spvT=(o.spvT||0)-dt)<=0);if(emit)o.spvT=LOW?.05:.033;
  const cnt={},idx={};for(const q of list)cnt[q.k]=(cnt[q.k]||0)+1;
  for(const q of list){
    const k=q.k,n=cnt[k],i=idx[k]=(idx[k]||0)+1,j=i-1,v=SPV[k]||SPV[1],col=q.col||'#9fe0ff',hot=q.fz?'#ff9a7a':col;
    let x,y,an=time*v.w*(q.fz?1.5:1)+j*6.2832/n;
    if(k===3){const f=(o.face||0)+1.5708;x=o.x+Math.cos(f)*v.r;y=o.y+Math.sin(f)*v.r}
    else{const rr=v.r+Math.sin(time*2.5+j*1.7)*7;x=o.x+Math.cos(an)*rr;y=o.y+Math.sin(an)*rr}
    q.px=x;q.py=y;
    if(k===1||k===2){ /* wolves + guardian: one big fire orb each */
      fireOrb(q,x,y,dt,emit,k);
      if(emit&&(!q.rt||time>q.rt)){q.rt=time+.5+j*.07;ring(q.ox,q.oy,k===2?11:8,orbHex(orbVar(q)))} /* ground ring pulsing under every orb */
      continue}
    if(!emit)continue; /* Dao Clone / Stone Sentinels (other classes) keep their spark look */
    if(k===3){for(let m=0;m<4;m++)spark(x,y-m*9,m?col:'#ffffff',1,5,.3,m?8:6);spark(x,y,'#ffffff',1,4,.3,5)}
    else{spark(x,y,hot,1,5,.34,10);for(let m=0;m<4;m++){const g=m*1.5708+.785;spark(x+Math.cos(g)*11,y+Math.sin(g)*11,col,1,3,.3,5)}spark(x,y,'#ffffff',1,3,.28,3.5)}
    if(!q.rt||time>q.rt){q.rt=time+.5+j*.07;ring(x,y,26,hot)}
  }
}
/* tell the other players about my spirits (only when they change) */
function spiritSync(){
  if(!MP)return;
  const sig=P.spirits.map(q=>q.k+(q.fz?'f':'')+orbVar(q)).sort().join(),now=performance.now()/1000;let mx=0;for(const q of P.spirits)mx=Math.max(mx,q.t);
  const stale=P.spirits.length>0&&now>(P.spAt||0)+2.5; /* v5_450 re-announce every 2.5 s while spirits are out, so players who walk into range or join later see them too */
  if(sig===P.spSig&&!stale&&!(mx>0&&now+mx>(P.spExp||0)+1.5))return;
  P.spSig=sig;P.spAt=now;P.spExp=now+mx;const a=[0,0,0,0];let c='',f=0;for(const q of P.spirits){a[q.k-1]++;if(!c)c=q.col;if(q.fz)f=1}
  fxs({k:'sp',a,d:Math.ceil(mx),c:c||'#9fe0ff',f,v:P.spirits.slice().sort((x,y)=>x.k-y.k).map(orbVar).join('')}) /* v5_449 colour of every spirit, in kind order. v5_450: the seconds left are sent as d (fxs() overwrites any field named t with 'fx', so receivers always read 0 s and dropped the orbs at once) */
}
/* v5_451 tell the other players when one of my orbs starts a strike (kind, slot among that kind, target monster id, warning seconds): their copy of the orb dashes to the same monster, bursts and flies back */
function spiritStrikeSend(sp,b){
  if(!MP||sp.k>2)return;
  const j=P.spirits.filter(q=>q.k===sp.k).indexOf(sp);if(j<0)return;
  /* v5_452 field names matter: the server decodes every message into inMsg (game.go) and DROPS it on a type clash (m is a string there, w an int, d / x / y / f floats). So: s, j, u, z are not in inMsg; x / y are floats there. */
  fxs({k:'ss',s:sp.k,j,u:b.isPl?undefined:b.id,q:b.isPl?b.id:undefined,x:Math.round(b.x),y:Math.round(b.y),z:Math.round(sp.wu*1000)})
}
/* v5_644 what a spirit within r of me strikes: my target, else my duel opponent, else the nearest player I may hit (ATK Players Only / Arena), else the nearest monster.
   Players come from foes(), so the PvP mode, party, hub and duel rules apply exactly as for my own hits. */
function spiritTarget(r){
  const near=q=>dist(q.x,q.y,P.x,P.y)<r,pl=foes(),T=P.target;
  if(T&&!T.dead&&!T.pend&&near(T)&&(!T.isPl||pl.includes(T)))return T;
  const d=DUEL?pl.find(q=>q.id===DUEL&&near(q)):null;if(d)return d;
  let b=null,bd=r;
  if(pvpOnly()||curWorld===ARENA)for(const q of pl){const n=dist(q.x,q.y,P.x,P.y);if(n<bd){bd=n;b=q}}
  if(!b&&!pvpOnly())for(const m of mons){if(m.dead||m.pend||m.dummy)continue;const n=dist(m.x,m.y,P.x,P.y);if(n<bd){bd=n;b=m}}
  return b;
}
function updateMisc(dt){
  dummyTick();
  for(let i=delayed.length-1;i>=0;i--){const q=delayed[i];q.t-=dt;if(q.t<=0){delayed.splice(i,1);q.f()}}
  /* Spirit Summoner: spirits orbit you and strike monsters or players (spiritTarget) */
  if(P.spirits.length){
    if(P.dead>0)P.spirits.length=0;
    else for(let i=P.spirits.length-1;i>=0;i--){const sp=P.spirits[i];sp.t-=dt;sp.cd-=dt;
      if(sp.t<=0){P.spirits.splice(i,1);continue}
      if(sp.wu>0){ /* v5_165 strike warning: the spirit marks its target SPIRIT_WU seconds before the hit lands */
        sp.wu-=dt;const b=sp.tg;
        if(!b||b.dead||b.pend||(b.isPl&&(NET.peers.get(b.id)!==b||!pvpOk(b)))){sp.wu=0;sp.tg=null}
        else{if(!sp.wr||sp.wr<=0){sp.wr=.12;ring(b.x,b.y,b.r+26,'#ff5a4a');if(sp.px!==undefined&&sp.k>2)sigLine(sp.px,sp.py,b.x,b.y,sp.col,8)}sp.wr-=dt;
          if(sp.wu<=0){sp.tg=null;SPIRIT_HIT=true;hitAny(b,sp.dmg*(sp.k<3?SPIRIT_DMG_MUL:1));SPIRIT_HIT=false;spark(b.x,b.y,sp.col,14,200,.4,3.4);ring(b.x,b.y,44,sp.col);spark(sp.px||P.x,sp.py||P.y,'#ffffff',8,120,.3,4)}}
        continue}
      if(sp.cd<=0&&!inTown()){const b=spiritTarget(sp.r);
        if(b){sp.cd=sp.iv;sp.tg=b;sp.wu=Math.min(SPIRIT_WU,sp.iv*.6);sp.wu0=sp.wu;sp.wr=0;spiritStrikeSend(sp,b)}}}
  }
  petFight(dt);petUpdate(dt); /* v5_454 the pet walks in the game step, so it also follows you under the screen saver / in a hidden tab */
  ORBS.length=0;updTrail(dt);spiritViz(P,P.spirits,dt);spiritSync();
  if(MP)for(const q of NET.peers.values())if(q.spx){if(performance.now()/1000>q.spx.e){q.spx=null;continue}if(Math.hypot(q.x-P.x,q.y-P.y)<1100){
      for(const e of q.spx.list)if(e.wu>0){ /* v5_451 their orb is striking: count the warning down, burst on the target when it ends (visual only, no damage here) */
        e.wu-=dt;const tg=e.tg;
        if(!tg||tg.dead||tg.pend){e.wu=0;e.tg=null}
        else if(e.wu<=0){e.tg=null;spark(tg.x,tg.y,e.col,14,200,.4,3.4);ring(tg.x,tg.y,44,e.col)}}
      spiritViz(q,q.spx.list,dt)}}
  for(let i=projs.length-1;i>=0;i--){
    const p=projs[i];p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt;
    spark(p.x,p.y,'#cfe8ff',1,30,.3,2.2);
    for(const m of ((p.cos||pvpOnly())?NONE:mons)){
      if(m.dead||p.hit.has(m)||dist(m.x,m.y,p.x,p.y)>m.r+14)continue;
      p.hit.add(m);const c=rnd()<critChance();
      hitMonster(m,rangedDmg(m,Math.round(p.dmg*(c?critMul():1)*(.9+rnd()*.2)),1-p.life/p.l0),c);
    }
    if(!p.cos)for(const q of foes()){
      if(p.hit.has(q)||dist(q.x,q.y,p.x,p.y)>q.r+14)continue;
      p.hit.add(q);const c=rnd()<critChance();
      hitPeer(q,Math.round(p.dmg*(c?critMul():1)*(.9+rnd()*.2)*(1-RANGE_FALL*clamp(1-p.life/p.l0,0,1))),c);
    }
    if(p.life<=0)projs.splice(i,1);
  }
  for(let i=fx.length-1;i>=0;i--){fx[i].t+=dt;if(fx[i].t>=fx[i].max)fx.splice(i,1)}
  for(let i=tele.length-1;i>=0;i--){tele[i].t+=dt;if(tele[i].t>=tele[i].max||(P.dead>0&&tele[i].own))tele.splice(i,1)} /* v5_345 */
  bossTeleStep(dt); /* v5_588 */
  for(let i=texts.length-1;i>=0;i--){const t=texts[i];t.t+=dt;t.y-=28*dt;if(t.t>1)texts.splice(i,1)}
  for(let i=items.length-1;i>=0;i--){
    const it=items[i];it.t+=dt;
    const d=dist(it.x,it.y,P.x,P.y);
    if(P.dead<=0&&d<90&&it.t>.3){
      it.x+=(P.x-it.x)/d*320*dt;it.y+=(P.y-it.y)/d*320*dt;
      if(d<18){
        if(it.k==='c'){P.coins+=it.a;lootIcon('c','&#9679;',it.a,'#ffc43d');pop(P.x,P.y-30,'+'+it.a,'#ffc43d',12)}
        else if(it.k==='g')takeGear(it);
        else{P.ore+=it.a;lootIcon('o','&#9670;',it.a,'#7fe0ee');pop(P.x,P.y-30,'+'+it.a+' ore','#7fe0ee',12)}
        items.splice(i,1);continue;
      }
    }
    if(it.t>(it.k==='g'?900:90))items.splice(i,1);
  }
  for(const o of ores){if(o.cd>0)o.cd-=dt;else if(rnd()<dt*.8)parts.push({x:o.x+(rnd()-.5)*18,y:o.y-8,vx:0,vy:-18,life:.9,max:.9,col:'#9aefff',size:1.8})}
  if(P.mine>0&&P.task&&rnd()<dt*30)spark(P.task.x,P.task.y,'#9aefff',1,120,.35,2);
  for(let i=parts.length-1;i>=0;i--){const q=parts[i];q.life-=dt;if(q.life<=0){parts.splice(i,1);continue}q.x+=q.vx*dt;q.y+=q.vy*dt;const dr=Math.pow(.04,dt);q.vx*=dr;q.vy*=dr}
  for(let i=beams.length-1;i>=0;i--){beams[i].t+=dt;if(beams[i].t>=beams[i].max)beams.splice(i,1)}
  shake*=Math.pow(.02,dt);
}

/* ---------- draw ---------- */
/* v5_575 Rift strip: the outline path, the glowing wall + labels drawn over the ground (2D) */
function stripPath2(ox,oy){ctx.beginPath();stripPts().forEach((p,k)=>k?ctx.lineTo(p[0]+ox,p[1]+oy):ctx.moveTo(p[0]+ox,p[1]+oy));ctx.closePath()}
function stripDraw2(ox,oy){
  const s=STRIP;
  ctx.save();
  ctx.fillStyle='rgba(197,139,255,.07)';
  for(let k=0;k<s.g.length;k++)ctx.fillRect(C-s.w1+ox,C-s.g[k]-450+oy,s.w1*2,900); /* the ground of each monster group */
  ctx.fillStyle='rgba(255,196,61,.08)';ctx.fillRect(C-s.w2+ox,C-s.y2+oy,s.w2*2,s.y2-s.y1);
  ctx.strokeStyle='rgba(197,139,255,.9)';ctx.lineWidth=7;ctx.lineJoin='round';stripPath2(ox,oy);ctx.stroke();
  ctx.fillStyle='rgba(232,224,202,.55)';ctx.font='700 30px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText('START',C+ox,C-s.y0-40+oy);
  for(let k=0;k<s.g.length;k++)ctx.fillText('GROUP '+(k+1)+(k===s.mg?' \u00b7 MEDIUM BOSS':''),C+ox,C-s.g[k]-470+oy);
  ctx.fillText('BOSS ARENA',C+ox,C-s.y1-60+oy);
  ctx.restore();
}
function circle(x,y,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(x,y,r,0,6.2832);ctx.fill()}
function drawWorld(){
  ctx.fillStyle='#0b0e11';ctx.fillRect(0,0,VW,VH);
  const ox=-cam.x,oy=-cam.y;
  if(STRIP){ctx.save();stripPath2(ox,oy);ctx.clip()} /* v5_575 the ground is drawn only inside the strip */
  circle(C+ox,C+oy,RIM+30,'#1b1f26');
  for(let i=ZONES.length-1;i>=0;i--)circle(C+ox,C+oy,Math.min(RIM,ZONES[i].d),ZONES[i].fill);
  {ctx.save();ctx.beginPath();ctx.arc(C+ox,C+oy,RIM,0,6.2832);ctx.clip();ctx.globalCompositeOperation='multiply';ctx.fillStyle=pat2d(groundTile(curWorld),1.5,ox,oy);ctx.fillRect(0,0,VW,VH);ctx.restore()} /* v5_167 soil / grass / rock texture */
  if(STRIP){ctx.restore();stripDraw2(ox,oy)}
  if(curWorld===ARENA){ctx.strokeStyle='rgba(255,90,70,.85)';ctx.lineWidth=8;ctx.beginPath();ctx.arc(C+ox,C+oy,RIM,0,6.2832);ctx.stroke()}
  if(!STRIP){ // town plaza
  circle(C+ox,C+oy,TOWN,'#41413a');
  circle(C+ox,C+oy,TOWN-14,'#4b4a41');
  {ctx.save();ctx.beginPath();ctx.arc(C+ox,C+oy,TOWN-14,0,6.2832);ctx.clip();ctx.globalCompositeOperation='multiply';ctx.fillStyle=pat2d(plazaTile(),.6,ox,oy);ctx.fillRect(C+ox-TOWN,C+oy-TOWN,TOWN*2,TOWN*2);ctx.restore()} /* cobblestones */
  ctx.strokeStyle='rgba(232,224,202,.18)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(C+ox,C+oy,TOWN-14,0,6.2832);ctx.stroke();
  ctx.strokeStyle='rgba(255,196,61,.35)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(C+ox,C+oy,TOWN,0,6.2832);ctx.stroke();
  }
  // decorations
  const dp=W[curWorld].dp||['#16241d','#1c2f25','#4d5258','#5d636a'];for(const d of deco){
    const x=d.x+ox,y=d.y+oy;
    if(x<-40||y<-40||x>VW+40||y>VH+40)continue;
    const kk=d.k%3;
    if(kk===0){
      ctx.fillStyle=dp[0];
      const wsw=(.3+.42*Math.sin(performance.now()/1000*1.15+(d.x*.8+d.y*.6)*.0021)+.26*Math.sin(performance.now()/1000*2.4+(d.x*.8+d.y*.6)*.0038+1.3))*d.s; /* v5_404 the treetops lean with the wind (3D has the full wind) */
      ctx.beginPath();ctx.moveTo(x+wsw*5,y-34*d.s);ctx.lineTo(x+15*d.s,y);ctx.lineTo(x-15*d.s,y);ctx.fill();
      ctx.fillStyle=dp[1];
      ctx.beginPath();ctx.moveTo(x+wsw*9,y-48*d.s);ctx.lineTo(x+11*d.s+wsw*3,y-18*d.s);ctx.lineTo(x-11*d.s+wsw*3,y-18*d.s);ctx.fill();
    }else if(kk===1){
      ctx.fillStyle=dp[2];ctx.beginPath();ctx.ellipse(x,y,16*d.s,10*d.s,0,0,6.2832);ctx.fill();
      ctx.fillStyle=dp[3];ctx.beginPath();ctx.ellipse(x-3*d.s,y-3*d.s,9*d.s,5*d.s,0,0,6.2832);ctx.fill();
    }else{
      ctx.fillStyle='rgba(60,110,120,.55)';ctx.beginPath();ctx.ellipse(x,y,26*d.s,14*d.s,0,0,6.2832);ctx.fill();
      ctx.fillStyle='rgba(230,150,170,.8)';ctx.beginPath();ctx.arc(x-6*d.s,y-2,4*d.s,0,6.2832);ctx.fill();
    }
  }
  // v5_172 buildings (15 kinds, drawn with an upward 'extrusion' so tall ones rise up the screen)
  for(const b of bld){
    const x=b.x+ox,y=b.y+oy,ex0=Math.min(b.wh*.62,270);
    if(x<-b.hw-80||y<-b.hh-ex0-120||x>VW+b.hw+80||y>VH+b.hh+80)continue;
    drawB2(b,x,y,ex0);
  }
  treDraw2(ox,oy); /* v5_567 treasure caches on the roofs */
  // sanctum buildings
  const px=C+ox,py=C+oy;
  ctx.save();ctx.translate(px,py);ctx.scale(1.5,1.5);ctx.translate(-px,-py);
  ctx.fillStyle='#6b2a26';ctx.fillRect(px-46,py-30,92,40);
  ctx.fillStyle='#8a352f';ctx.fillRect(px-38,py-58,76,30);
  ctx.fillStyle='#ffc43d';
  ctx.beginPath();ctx.moveTo(px-60,py-30);ctx.lineTo(px,py-48);ctx.lineTo(px+60,py-30);ctx.lineTo(px+50,py-24);ctx.lineTo(px,py-40);ctx.lineTo(px-50,py-24);ctx.fill();
  ctx.beginPath();ctx.moveTo(px-50,py-58);ctx.lineTo(px,py-84);ctx.lineTo(px+50,py-58);ctx.lineTo(px+40,py-52);ctx.lineTo(px,py-72);ctx.lineTo(px-40,py-52);ctx.fill();
  // forge anvil + lotus
  ctx.fillStyle='#2a2d31';ctx.fillRect(px-130,py+20,34,14);ctx.fillRect(px-122,py+34,18,12);
  ctx.fillStyle='#ff4b38';circle(px-113,py+14,4,'#ff4b38');
  ctx.fillStyle='#e6a0b8';
  for(let i=0;i<6;i++){const a=i*1.047;ctx.beginPath();ctx.ellipse(px+120+Math.cos(a)*9,py+30+Math.sin(a)*9,8,4,a,0,6.2832);ctx.fill()}
  circle(px+120,py+30,5,'#ffc43d');
  ctx.fillStyle='#e8e0ca';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText('Lotus Forge',px-113,py+62);ctx.fillText('Lotus Healer',px+120,py+56);
  { /* v5_263c Kabankalan City pylon (hub-local 0,-170), side view of the symmetric tripod: triangular ramp, railings, 3 poles with a gap at the top, plain red beam + crown panel, lamps */
    const qx=px,qy=py-170,H=140,Y0=8;ctx.save();ctx.translate(qx,qy);ctx.scale(1.25,1.25);ctx.translate(-qx,-qy); /* pylon enlarged 25% */
    const rd=y=>24-14*(y-Y0)/(H-Y0);
    ctx.fillStyle='#6f6d62';ctx.beginPath();ctx.moveTo(qx-57,qy+14);ctx.lineTo(qx+57,qy+14);ctx.lineTo(qx+33,qy+2);ctx.lineTo(qx-33,qy+2);ctx.fill();
    ctx.fillStyle='#8a3a30';ctx.fillRect(qx-28,qy+1,56,2);
    ctx.strokeStyle='#e8e4d8';ctx.lineWidth=.8;ctx.lineCap='butt';
    for(const hh of[3.2,7]){ctx.beginPath();ctx.moveTo(qx-rd(hh+Y0)*.866,qy-hh+2);ctx.lineTo(qx+rd(hh+Y0)*.866,qy-hh+2);ctx.stroke()}
    for(let i=0;i<=16;i++){const x=qx-20.8+i*2.6;ctx.beginPath();ctx.moveTo(x,qy+2);ctx.lineTo(x,qy-5.5);ctx.stroke()}
    ctx.strokeStyle='#7d6a58';ctx.lineCap='round';ctx.lineWidth=5;
    ctx.beginPath();ctx.moveTo(qx-20.8,qy);ctx.lineTo(qx-8.7,qy-H);ctx.moveTo(qx+20.8,qy);ctx.lineTo(qx+8.7,qy-H);ctx.stroke();
    const my=H*.265,mw=rd(my)*.866,ty=H*.86,tw=rd(ty)*.866;
    ctx.fillStyle='#b3342a';ctx.fillRect(qx-mw-1,qy-my-6,mw*2+2,12);ctx.fillStyle='#6b5440';ctx.fillRect(qx-mw-2,qy-my-6.6,mw*2+4,2.6);ctx.fillStyle='#b3342a';ctx.fillRect(qx-tw-1,qy-ty-7.5,tw*2+2,15);
    ctx.strokeStyle='#7d6a58';ctx.lineWidth=5.5;ctx.beginPath();ctx.moveTo(qx,qy+10);ctx.lineTo(qx,qy-H);ctx.stroke();
    ctx.strokeStyle='#3a3f45';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(qx-rd(H*.93)*.866,qy-H*.93);ctx.lineTo(qx-rd(H*.93)*.866-13,qy-H*1.04);ctx.moveTo(qx+rd(H*.93)*.866,qy-H*.93);ctx.lineTo(qx+rd(H*.93)*.866+13,qy-H*1.04);ctx.stroke();
    for(const sg of[-1,1]){const lx=qx+sg*(rd(H*.93)*.866+15),ly=qy-H*1.04,gr=ctx.createRadialGradient(lx,ly,1,lx,ly,22);gr.addColorStop(0,'rgba(255,255,255,.95)');gr.addColorStop(.35,'rgba(255,240,190,.5)');gr.addColorStop(1,'rgba(255,220,140,0)');ctx.fillStyle=gr;ctx.fillRect(lx-22,ly-22,44,44);ctx.fillStyle='#fff';ctx.fillRect(lx-4,ly-1.5,8,3)}
    ctx.restore();
    ctx.fillStyle='#e8e0ca';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.fillText('Kabankalan Pylon',qx,qy+40);
  }
  ctx.restore();
  // potion merchant stall
  {const nx=NPC.x+ox,ny=NPC.y+oy;
   ctx.fillStyle='#4a3a2e';ctx.fillRect(nx-26,ny+2,52,16);
   ctx.fillStyle='#3f5a4a';ctx.fillRect(nx-6,ny-20,12,22);circle(nx,ny-26,7,'#e9c9a4');
   ctx.fillStyle='#d9b24a';ctx.beginPath();ctx.moveTo(nx-10,ny-30);ctx.lineTo(nx,ny-44);ctx.lineTo(nx+10,ny-30);ctx.fill();
   circle(nx-14,ny+2,5,'#ff5a4a');circle(nx+14,ny+2,5,'#5aa8ff');
   ctx.fillStyle='#ffc43d';ctx.fillText('Potion Merchant',nx,ny+34);ctx.fillStyle='#8d9aa2';ctx.fillText('click or press N',nx,ny+47);ctx.fillStyle='#e8e0ca'}
  qDraw2(ox,oy); /* v5_384 quest NPCs */
  // ore
  for(const o of ores){
    const x=o.x+ox,y=o.y+oy;
    if(x<-30||y<-30||x>VW+30||y>VH+30)continue;
    const live=o.cd<=0;
    ctx.fillStyle=live?'#2e6f7d':'#2b3236';
    ctx.beginPath();ctx.moveTo(x,y-18);ctx.lineTo(x+12,y-2);ctx.lineTo(x+6,y+9);ctx.lineTo(x-8,y+9);ctx.lineTo(x-13,y-4);ctx.fill();
    ctx.fillStyle=live?'#7fe0ee':'#4a545a';
    ctx.beginPath();ctx.moveTo(x,y-18);ctx.lineTo(x+5,y-4);ctx.lineTo(x-5,y-2);ctx.fill();
  }
}
function drawItems(){
  const ox=-cam.x,oy=-cam.y;
  for(const it of items){
    const x=it.x+ox,y=it.y+oy+Math.sin(it.t*5)*2;
    if(it.k==='c'){circle(x,y,5,'#ffc43d');circle(x,y,2.4,'#a8812c')}
    else if(it.k==='g'){
      ctx.save();ctx.globalAlpha=.28+.14*Math.sin(it.t*4);circle(x,y,19,it.col);ctx.restore();
      ctx.save();ctx.fillStyle=it.col;ctx.strokeStyle='#fff';ctx.lineWidth=1.6;ctx.beginPath();
      for(let i=0;i<6;i++){const a=i*Math.PI/3;ctx.lineTo(x+Math.cos(a)*10,y+Math.sin(a)*10)}
      ctx.closePath();ctx.fill();ctx.stroke();
      ctx.fillStyle='#10161a';ctx.font='700 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(GEAR.find(q=>q.k===it.slot).ic,x,y+.5);ctx.restore()}
    else{ctx.fillStyle='#7fe0ee';ctx.beginPath();ctx.moveTo(x,y-7);ctx.lineTo(x+6,y);ctx.lineTo(x,y+7);ctx.lineTo(x-6,y);ctx.fill()}
  }
}
function bar(x,y,w,pct,col){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(x-w/2,y,w,5);ctx.fillStyle=col;ctx.fillRect(x-w/2,y,w*clamp(pct,0,1),5)}
function limb(x1,y1,x2,y2,w,col){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke()}
function drawMonster(m){
  const x=m.x-cam.x,y=m.y-cam.y;
  if(x<-100||y<-120||x>VW+100||y>VH+90)return;
  if(m.lx===undefined){m.lx=m.x;m.ly=m.y;m.ph=Math.random()*6;m.mv=0;m.dir=1}
  const dd=Math.min(6,Math.hypot(m.x-m.lx,m.y-m.ly));
  m.mv+=((dd>.1?1:0)-m.mv)*.2;m.ph+=dd*.11;
  if(Math.abs(m.x-m.lx)>.05)m.dir=m.x>m.lx?1:-1;
  else if(m.state==='chase'&&!m.dead)m.dir=P.x>=m.x?1:-1;
  m.lx=m.x;m.ly=m.y;
  if(m.dummy){drawDummy2D(m,x,y);return}
  const st=TYPES.indexOf(m.t),sc=m.boss?(m.lvl>60?2.3:1.9):m.r/14,col=m.flash>0?'#ffffff':m.col;
  const k=m.dead?Math.max(0,(m.dieT||0)/.5):m.pend?Math.max(0,1-(m.pendT||0)/.35):1; /* v5_339 predicted kill fades out */
  if(m.boss&&!m.dead){
    ctx.strokeStyle='rgba(255,196,61,'+(.35+.2*Math.sin(time*3))+')';ctx.lineWidth=3;
    ctx.beginPath();ctx.ellipse(x,y+8*sc,30*sc*.8,10*sc*.8,0,0,6.2832);ctx.stroke();
  }
  ctx.fillStyle='rgba(0,0,0,'+(.3*k)+')';ctx.beginPath();ctx.ellipse(x,y+8*sc,(st===4?10:15)*sc,5*sc,0,0,6.2832);ctx.fill();
  const bob=(st!==3&&st!==4&&st!==6)?Math.abs(Math.sin(m.ph))*2*m.mv:0;
  const lg=m.atkT>0?Math.sin((1-m.atkT/.25)*Math.PI)*5:0;
  ctx.save();
  let hr=0,hox=0,hoy=0;if(m.hitT>0&&m.hitT0>0){const q=1-m.hitT/m.hitT0;hr=Math.sin(q*Math.PI)*(1-q*.3)*(m.hitK||1)*(m.boss?.45:1);hox=(m.hitDx||0)*hr*8;hoy=(m.hitDy||0)*hr*8} /* v5_380 hit reaction: jolt away + squash */
  ctx.translate(x+hox,y-bob*sc+hoy);ctx.scale(m.dir*sc*(1+.1*hr),sc*(.45+.55*k)*(1-.16*hr));
  ctx.globalAlpha=k;ctx.translate(lg,0);
  const mv=m.mv;
  if(st===0||st===5){
    const sw=Math.sin(m.ph)*5*mv;
    limb(-10,3,-10-sw,10,3.2,'rgba(0,0,0,.35)');limb(8,3,8+sw,10,3.2,'rgba(0,0,0,.35)');
    ctx.strokeStyle=col;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-14,-4);ctx.quadraticCurveTo(-20,-8,-24,-9+Math.sin(time*6+m.ph)*3);ctx.stroke();
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-2,15,8,0,0,6.2832);ctx.fill();
    ctx.fillStyle='rgba(255,255,255,.18)';ctx.beginPath();ctx.ellipse(1,1,11,4,0,0,6.2832);ctx.fill();
    if(st===5){
      ctx.strokeStyle='rgba(30,10,0,.6)';ctx.lineWidth=2;
      for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(i*4,-9);ctx.lineTo(i*4+2,-1);ctx.stroke()}
      ctx.fillStyle='rgba(255,170,60,'+(.5+.3*Math.sin(time*8))+')';
      for(let i=0;i<4;i++){ctx.beginPath();ctx.moveTo(-8+i*6,-9);ctx.lineTo(-6+i*6,-15-Math.sin(time*9+i)*3);ctx.lineTo(-4+i*6,-9);ctx.fill()}
    }
    limb(-6,3,-6+sw,10,3.4,col);limb(12,3,12-sw,10,3.4,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(16,-6,7,5.5,-.15,0,6.2832);ctx.fill();
    ctx.beginPath();ctx.moveTo(20,-8);ctx.lineTo(28,-4);ctx.lineTo(20,-2);ctx.fill();
    ctx.beginPath();ctx.moveTo(12,-10);ctx.lineTo(14,-17);ctx.lineTo(17,-10);ctx.fill();
    circle(19,-7,1.4,'#ffdf6b');circle(27.5,-4.2,1.3,'#111');
  }else if(st===1){
    const sw=Math.sin(m.ph)*4*mv;
    limb(-2,5,-2+sw,12,4.5,'#33261c');limb(3,5,3-sw,12,4.5,'#33261c');
    limb(-5,-10,-8,-2+Math.sin(m.ph+3)*3*mv,3.5,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-7,-12);ctx.lineTo(7,-12);ctx.lineTo(9,6);ctx.lineTo(-9,6);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.3)';ctx.fillRect(-8,0,16,3);
    circle(1,-17,6.5,'#e0b790');
    ctx.fillStyle='#2b2118';ctx.beginPath();ctx.arc(1,-18,7.4,3.3,6.1);ctx.fill();
    ctx.fillStyle='#a33';ctx.fillRect(-4,-14,10,3);
    circle(4,-17.5,1,'#111');
    const atk=m.atkT>0,da=atk?-.1:.9+Math.sin(m.ph)*.3*mv,hx=7+(atk?6:0),hy=-7;
    limb(5,-10,hx,hy,3.5,col);
    ctx.strokeStyle='#d5dde3';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(hx,hy);ctx.lineTo(hx+Math.cos(da)*12,hy+Math.sin(da)*12);ctx.stroke();
  }else if(st===2||st===8){
    const sw=Math.sin(m.ph)*4*mv;
    limb(-9,4,-9-sw,11,4.5,'rgba(0,0,0,.4)');limb(10,4,10+sw,11,4.5,'rgba(0,0,0,.4)');
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(0,-2,18,11,0,0,6.2832);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.35)';
    for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(i*4-2,-10);ctx.lineTo(i*4,-16);ctx.lineTo(i*4+2,-10);ctx.fill()}
    limb(-4,4,-4+sw,11,5,col);limb(14,4,14-sw,11,5,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.ellipse(18,0,9,8,0,0,6.2832);ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(25,2,4,3.5,0,0,6.2832);ctx.fill();
    ctx.fillStyle='#f1ead6';ctx.beginPath();ctx.moveTo(22,4);ctx.lineTo(29,0);ctx.lineTo(25,6);ctx.fill();
    if(st===8){
      ctx.fillStyle='#ffe29a';ctx.beginPath();ctx.moveTo(17,-6);ctx.lineTo(24,-18);ctx.lineTo(20,-5);ctx.fill();
      ctx.fillStyle='rgba(255,200,120,'+(.5+.3*Math.sin(time*7))+')';
      for(let i=-3;i<=3;i++){ctx.beginPath();ctx.moveTo(i*4-2,-10);ctx.lineTo(i*4,-20-Math.sin(time*8+i)*3);ctx.lineTo(i*4+2,-10);ctx.fill()}
    }
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(13,-6);ctx.lineTo(15,-12);ctx.lineTo(18,-6);ctx.fill();
    circle(20,-3,1.5,'#200');
    ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.arc(-19,-4,3,0,5);ctx.stroke();
  }else if(st===3){
    const w=m.ph*.9+time*2,amp=3+mv*4;
    for(let i=8;i>=1;i--){
      const px=-i*6,py=Math.sin(w-i*.8)*amp,rr=7.5-i*.55;
      circle(px,py,rr,col);
      circle(px,py+rr*.3,rr*.5,'rgba(255,240,170,.35)');
      if(i%2)circle(px,py-rr*.4,rr*.35,'rgba(0,0,0,.22)');
    }
    const hy=Math.sin(w)*amp;
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(-1,hy-1,6,10,0,0,6.2832);ctx.fill();
    circle(2,hy,7.5,col);
    circle(5,hy-2.5,1.6,'#ffe066');circle(5,hy+2.5,1.6,'#ffe066');
    if(Math.sin(time*9+m.ph)>.5){
      ctx.strokeStyle='#e0403a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(9,hy);ctx.lineTo(15,hy);ctx.lineTo(18,hy-2);ctx.moveTo(15,hy);ctx.lineTo(18,hy+2);ctx.stroke();
    }
  }else if(st===7){
    const sw=Math.sin(m.ph)*4*mv;
    limb(-5,4,-5+sw,12,7,'rgba(0,0,0,.4)');limb(6,4,6-sw,12,7,col);
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-12,-18);ctx.lineTo(12,-18);ctx.lineTo(14,2);ctx.lineTo(-14,2);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.moveTo(-12,-18);ctx.lineTo(-3,-18);ctx.lineTo(-6,2);ctx.lineTo(-14,2);ctx.fill();
    circle(0,-8,4.5,'rgba(255,110,80,'+(.6+.4*Math.sin(time*3+m.ph))+')');
    circle(-13,-17,6,col);circle(13,-17,6,col);
    ctx.fillStyle=col;ctx.fillRect(-5,-28,10,9);circle(2,-24,1.6,'#ff7a5a');
    const fa=m.atkT>0?1:0;
    limb(-13,-15,-18,-4-Math.sin(m.ph+2)*2*mv,6,'rgba(0,0,0,.35)');circle(-18,-3,5,'rgba(0,0,0,.35)');
    limb(13,-15,19+fa*8,-4+fa*2+Math.sin(m.ph+2)*2*mv,6,col);circle(20+fa*8,-3+fa*2,5,col);
  }else{
    ctx.translate(0,-9+Math.sin(time*2+m.ph)*3);
    ctx.globalAlpha=k*.92;
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-8,-14);ctx.quadraticCurveTo(-14,0,-12,10);
    for(let j=0;j<=4;j++)ctx.lineTo(-12+j*6,10+((j%2)?5:0)+Math.sin(time*5+j+m.ph)*2);
    ctx.quadraticCurveTo(14,0,8,-14);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(0,-4,5,10,0,0,6.2832);ctx.fill();
    ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,-17,8,3.1,6.3);ctx.lineTo(8,-12);ctx.lineTo(-8,-12);ctx.fill();
    ctx.fillStyle='#0b0812';ctx.beginPath();ctx.ellipse(1,-16,5,5,0,0,6.2832);ctx.fill();
    circle(0,-16.5,1.5,'#e9d6ff');circle(4,-16.5,1.5,'#e9d6ff');
    const ax=18+(m.atkT>0?8:0);
    ctx.strokeStyle='rgba(233,214,255,.6)';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(6,-8);ctx.quadraticCurveTo(14,-8+Math.sin(time*4)*3,ax,-6);ctx.stroke();
    circle(ax+1,-6,3,'rgba(190,150,255,.9)');
    if(st===6){
      ctx.fillStyle='rgba(220,245,255,.9)';
      for(let i=-2;i<=2;i++){ctx.beginPath();ctx.moveTo(i*3-1.5,-23);ctx.lineTo(i*3,-30+Math.abs(i)*2);ctx.lineTo(i*3+1.5,-23);ctx.fill()}
    }
  }
  ctx.restore();
  if(m.dead||m.pend)return;
  const topY=y-(m.boss?32.6*sc:26*sc);
  if(m.state==='chase'||m.hp<m.maxhp)bar(x,topY,m.boss?56:34,m.hp/m.maxhp,m.boss?'#ffc43d':'#ff4b38');
  ctx.fillStyle=m.lvl>P.lvl+4?'#ff8a7a':'#e8e0ca';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  ctx.fillText('Lv'+m.lvl+' '+m.name+' \u00b7 DEF '+effMonDef(m),x,topY-5);
  if(P.target===m){ctx.strokeStyle='#ffc43d';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.ellipse(x,y+8*sc,m.r+8,(m.r+8)*.45,0,0,6.2832);ctx.stroke();ctx.setLineDash([])}
  else if(P.sel===m){ctx.strokeStyle='#f4efe0';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+8*sc,m.r+8,(m.r+8)*.45,0,0,6.2832);ctx.stroke()}
}
/* ---------- 2D look parts (hair styles, headwear, outfit extras, aura). c = canvas context already translated to the feet/hip origin, dir = -1/1 side facing, 0 = front view (wardrobe preview) ---------- */
function hexA(h,a){const n=parseInt(h.slice(1),16);return 'rgba('+(n>>16)+','+((n>>8)&255)+','+(n&255)+','+a+')'}
function cDot(c,x,y,r,f){c.fillStyle=f;c.beginPath();c.arc(x,y,r,0,6.2832);c.fill()}
function cTri(c,x1,y1,x2,y2,x3,y3,f){c.fillStyle=f;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.lineTo(x3,y3);c.closePath();c.fill()}
function cLine(c,x1,y1,x2,y2,w,col){c.strokeStyle=col;c.lineWidth=w;c.lineCap='round';c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
function look2Back(c,S,dir,t,mv){
  const d=dir||1,sw=Math.sin(t*2)*1.4*mv-d*mv*2.4,hood=S.ot===2;
  if(hood){cDot(c,0,-20,9.4,S.robe);cDot(c,-d*2,-12.5,6,S.robe);return}
  if(S.hs===0){c.strokeStyle=S.hair;c.lineWidth=3.2;c.lineCap='round';c.beginPath();c.moveTo(-d*3,-25);c.quadraticCurveTo(-d*10+sw,-18,-d*8+sw*1.5,-8);c.stroke();cDot(c,-d*8+sw*1.5,-7.5,2.4,S.hair)}
  else if(S.hs===2){c.fillStyle=S.hair;c.beginPath();c.moveTo(-7.4,-22);c.quadraticCurveTo(-10.6+sw,-8,-7+sw*1.4,3);c.lineTo(7+sw*1.4,3);c.quadraticCurveTo(10.6+sw,-8,7.4,-22);c.closePath();c.fill()}
  else if(S.hs===6){c.strokeStyle=S.hair;c.lineWidth=3.6;c.lineCap='round';c.setLineDash([3.4,1.1]);c.beginPath();c.moveTo(-d*4,-23);c.quadraticCurveTo(-d*10+sw,-14,-d*8+sw*1.6,-2);c.stroke();c.setLineDash([]);cDot(c,-d*8+sw*1.6,-1.6,1.8,S.trim)}
}
function look2Front(c,S,dir,t,mv){look2Hair(c,S,dir,t,mv);look2Face(c,S,dir);look2Wear(c,S,dir)}
function look2Hair(c,S,dir,t,mv){
  const d=dir||1,hood=S.ot===2,hw=S.hw,flat=hw===2||hw===7||hw===10;
  if(!hood&&S.hs!==7){c.fillStyle=S.hair;c.beginPath();c.arc(0,-22,7.5,3.14,6.28);c.fill();
    if(S.hs===5){for(let i=-3;i<=3;i++)if(!flat)cTri(c,i*2.3-1.6,-26.5,i*2.3+1.6,-26.5,i*2.8,-33-(i&1?3:0)+Math.abs(i)*.8,S.hair)}
    else if(S.hs===4){if(!flat){cDot(c,-5.4,-27,3.2,S.hair);cDot(c,5.4,-27,3.2,S.hair)}}
    else if((S.hs===0||S.hs===1)&&!flat)cDot(c,-d*1,-29,3,S.hair)}
  if(hood){c.strokeStyle=S.trim;c.lineWidth=1.6;c.beginPath();c.arc(0,-20.6,8.4,3.55,5.87);c.stroke();c.fillStyle=S.robe;c.beginPath();c.arc(0,-21,8.8,3.3,6.1);c.arc(0,-21,6.6,6.1,3.3,true);c.closePath();c.fill()}
}
function look2Face(c,S,dir){
  const d=dir||1;
  if(dir)cDot(c,d*2.5,-20,1.1,'#2a1d14');else{cDot(c,-2.6,-20,1.1,'#2a1d14');cDot(c,2.6,-20,1.1,'#2a1d14')}
  if(S.ge){if(dir){cLine(c,d*2.5,-21.4,d*4.3,-22.6,.8,'#2a1d14');cLine(c,d*3.1,-18,d*3.9,-18,1.2,'#c8566a')}else{cLine(c,-2.6,-21.4,-4.4,-22.6,.8,'#2a1d14');cLine(c,2.6,-21.4,4.4,-22.6,.8,'#2a1d14');cLine(c,-1.2,-16.6,1.2,-16.6,1.2,'#c8566a')}}
}
function look2Wear(c,S,dir){
  const d=dir||1,hw=S.hw;
  /* headwear */
  const gem=mixc(S.robe,'#ffffff',.55);
  switch(hw){
    case 1:c.fillStyle=S.trim;c.fillRect(-7.2,-25.6,14.4,1.8);cDot(c,0,-24.6,1.7,gem);break;
    case 2:cTri(c,-15,-24.5,0,-37,15,-24.5,'#caa45c');c.strokeStyle='#8a6a30';c.lineWidth=1;c.beginPath();c.moveTo(-15,-24.5);c.lineTo(15,-24.5);c.stroke();break;
    case 3:c.fillStyle=S.trim;c.beginPath();c.moveTo(-7,-25);c.lineTo(-7,-33);c.lineTo(-3.5,-28);c.lineTo(0,-34);c.lineTo(3.5,-28);c.lineTo(7,-33);c.lineTo(7,-25);c.closePath();c.fill();cDot(c,0,-26.6,1.3,gem);break;
    case 4:cTri(c,-4,-26,-10,-36,-1.5,-27,'#e8dfc6');cTri(c,4,-26,10,-36,1.5,-27,'#e8dfc6');break;
    case 5:cTri(c,-7,-25,-5,-36,-.5,-26.5,S.hair);cTri(c,7,-25,5,-36,.5,-26.5,S.hair);cTri(c,-5.6,-26,-5,-32.5,-2.4,-26.8,'#f2eee2');cTri(c,5.6,-26,5,-32.5,2.4,-26.8,'#f2eee2');break;
    case 6:c.fillStyle='#f2eee2';c.beginPath();c.ellipse(-3.6,-34,2.2,7.6,-.12,0,6.2832);c.fill();c.beginPath();c.ellipse(3.6,-34,2.2,7.6,.12,0,6.2832);c.fill();c.fillStyle='#f2a5b8';c.beginPath();c.ellipse(-3.6,-33.6,1,5.4,-.12,0,6.2832);c.fill();c.beginPath();c.ellipse(3.6,-33.6,1,5.4,.12,0,6.2832);c.fill();break;
    case 7:c.fillStyle='#23232d';c.fillRect(-6.4,-30,12.8,5.4);c.fillRect(-d*1-3,-36,6,7);c.fillStyle=S.trim;c.fillRect(-6.4,-26,12.8,1);break;
    case 8:for(let i=-2;i<=2;i++)cTri(c,i*3-2,-26,i*3.8,-34-(2-Math.abs(i))*.9,i*3+2,-26,S.sash);cDot(c,0,-27.5,1.5,gem);break;
    case 9:c.fillStyle='#1d1d27';c.beginPath();c.arc(0,-20,7.05,.18,Math.PI-.18);c.closePath();c.fill();c.fillStyle=S.trim;c.fillRect(-6.6,-19.2,13.2,.8);break;
    case 10:c.fillStyle='#59606e';c.beginPath();c.arc(0,-21.5,8,3.14,6.28);c.closePath();c.fill();c.fillStyle=S.trim;c.fillRect(-1,-31,2,9);cTri(c,-7,-26,-12,-34,-5,-28,S.trim);cTri(c,7,-26,12,-34,5,-28,S.trim);break;
    case 11:for(const sx of [-1,1]){cLine(c,sx*3.6,-25.6,sx*7.4,-35,1.6,'#e8dfc6');cLine(c,sx*5.6,-30,sx*9.4,-30.6,1.3,'#e8dfc6');cLine(c,sx*6.6,-33,sx*5,-37.6,1.3,'#e8dfc6');cLine(c,sx*7.4,-35,sx*9.6,-37.4,1.3,'#e8dfc6')}break;
    case 12:for(let i=0;i<6;i++){const a=i*1.0472;cDot(c,6.4+Math.cos(a)*2.1,-25.4+Math.sin(a)*2.1,1.5,'#f2a5b8')}cDot(c,6.4,-25.4,1.4,S.trim);break;
    case 13:cTri(c,0,-26,-1.4,-23.8,0,-21.6,gem);cTri(c,0,-26,1.4,-23.8,0,-21.6,gem);break;
  }
}
function look2Outfit(c,S,dir,sway,top){
  const ot=S.ot;if(!ot||ot===2||ot===4)return;
  const plate=mixc(S.trim,'#8d96a4',.6);
  if(!top){
    if(ot===1){c.fillStyle=plate;c.fillRect(-6.4,-13,12.8,9);c.fillStyle=S.trim;c.fillRect(-6.4,-13,12.8,1.4);c.fillRect(-2.6+sway*.3,2,5.2,7);cDot(c,-9,-13,4.2,plate);cDot(c,9,-13,4.2,plate)}
    else if(ot===3){c.fillStyle=mixc(S.robe,'#ffffff',.08);c.beginPath();c.moveTo(-12,-12);c.quadraticCurveTo(-13,-17,-5,-16);c.lineTo(5,-16);c.quadraticCurveTo(13,-17,12,-12);c.quadraticCurveTo(0,-7,-12,-12);c.closePath();c.fill();c.strokeStyle=S.trim;c.lineWidth=1.3;c.beginPath();c.moveTo(-12,-12);c.quadraticCurveTo(0,-7,12,-12);c.stroke()}
    else if(ot===5){c.strokeStyle='rgba(0,0,0,.28)';c.lineWidth=.9;for(let r=0;r<5;r++)for(let k=-2;k<=2;k++){const px=k*4+(r&1)*2+sway*.3*r/5,py=-9+r*3.6;c.beginPath();c.arc(px,py,2.2,0,Math.PI);c.stroke()}cTri(c,-10,-13,-13,-22,-5,-15,S.trim);cTri(c,10,-13,13,-22,5,-15,S.trim)}
    else if(ot===6){c.fillStyle=S.sash;c.fillRect(-3.6+sway*.2,-12,7.2,20);c.fillStyle=S.trim;c.fillRect(-3.6+sway*.2,7,7.2,1.4);c.fillRect(-.5+sway*.2,-12,1,19);c.fillRect(-10,-6,20,1.2);c.fillStyle=S.sash;c.fillRect(-6,-18,12,4);c.fillStyle=S.trim;c.fillRect(-6,-18.6,12,1.1)}
  }
}
function look2Aura(c,S,x,y,time){
  const A=window.AL3D&&AL3D.AURA_CFG[S.au];if(!A||!A.g)return;
  const N=7;c.save();c.globalCompositeOperation='lighter';
  for(let i=0;i<N;i++){
    const ang=time*A.sp+i*6.2832/N,f=((time*.35*A.sp+i/N)%1),fade=A.rise?Math.sin(f*3.1416):1;
    const px=x+Math.cos(ang)*(20+Math.sin(time*1.3+i)*2.5),py=y+(A.rise>0?10-f*52:A.rise<0?-40+f*50:-14+Math.sin(time*1.5+i*1.1)*14)+Math.sin(ang)*5;
    const r=(1.6+A.sc[1]*.28)*(.4+.6*fade);c.fillStyle=hexA(A.col,(A.op||.85)*(.4+.6*fade));
    c.beginPath();
    if(A.g==='oct'){c.moveTo(px,py-r*1.5);c.lineTo(px+r,py);c.lineTo(px,py+r*1.5);c.lineTo(px-r,py)}
    else if(A.g==='cone4'){c.moveTo(px+Math.sin(time*7+i)*r,py-r*2.4);c.lineTo(px+r*.5,py);c.lineTo(px-r*.5,py)}
    else if(A.g==='plane')c.ellipse(px,py,r*1.2,r*.7,ang,0,6.2832);
    else c.arc(px,py,r,0,6.2832);
    c.closePath();c.fill();
  }
  c.restore();
}
/* ---------- 2D CLASS LOOKS: same palettes and silhouettes as the 3D class models (models3d.js, cls 1-4) ---------- */
const CLPAL=[null,{r:'#1a1824',t:'#9a6cff',s:'#4a0f66',b:'#0c0b12'},{r:'#3b4350',t:'#e0b852',s:'#8f1d2c',b:'#2a2f38'},{r:'#2a5a6c',t:'#7fe8ff',s:'#1c3a52',b:'#2a2418'},{r:'#2c3466',t:'#7ff5d0',s:'#e8e4d0',b:'#1a1c34'}],_cpm=new WeakMap();
function clsPal(S,cl){let m=_cpm.get(S);if(!m){m=[];_cpm.set(S,m)}
  if(!m[cl]){const c=CLPAL[cl]||null,A=window.AL3D,
      sc=(S.ar>0&&A)?A.ARMOR_POOL[(S.ar-1)%A.ARMOR_POOL.length]:(c?(A?A.CLS_SCHEMES[cl][0]:{r:c.r,s:c.s,b:c.b}):null),
      ac=(S.ax>0&&A)?A.ACCENTS[S.ax%A.ACCENTS.length].c:(c?c.t:null);
    m[cl]=(sc||ac)?Object.assign({},S,{robe:sc?mixc(sc.r,S.robe,cl?.13:.12):S.robe,trim:ac||S.trim,sash:sc?sc.s:S.sash,boot:sc?sc.b:S.boot}):S}return m[cl]}
let CS={robe:'#2a5a6c',trim:'#7fe8ff',sash:'#1c3a52'}; /* colours of the class being drawn (set by drawPlayerE / the avatar painter) */
/* behind the body: cloaks, scarves, quiver, shield, spirit wolf */
function clsBack(cl,dir,mv){const d=dir||1,w=Math.sin(time*9),fl=-d*(8+mv*9);ctx.lineCap='round';
  if(cl===1){ctx.strokeStyle=CS.sash;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-d*2,-13);ctx.quadraticCurveTo(fl*.6,-9+w*2,fl*1.2,-4+Math.sin(time*9+1)*3);ctx.stroke();
    ctx.fillStyle='#14111c';ctx.beginPath();ctx.moveTo(-d*2,-14);ctx.lineTo(-d*(9+mv*5),8);ctx.lineTo(-d*3,5);ctx.lineTo(-d*5,10);ctx.lineTo(d*3,5);ctx.closePath();ctx.fill()}
  else if(cl===2){ctx.fillStyle=CS.sash;ctx.beginPath();ctx.moveTo(-8,-14);ctx.lineTo(8,-14);ctx.lineTo(10+fl*.3,11);ctx.lineTo(-10+fl*.3,11);ctx.closePath();ctx.fill();
    const sx=-d*11;ctx.fillStyle='#6b7684';ctx.fillRect(sx-5,-12,10,18);ctx.strokeStyle=CS.trim;ctx.lineWidth=1.6;ctx.strokeRect(sx-5,-12,10,18);ctx.fillStyle=CS.sash;ctx.fillRect(sx-1,-9,2,12)}
  else if(cl===3){ctx.save();ctx.translate(-d*7,-9);ctx.rotate(d*.5);ctx.fillStyle='#2a2418';ctx.fillRect(-3,-7,6,14);ctx.strokeStyle=CS.trim;ctx.lineWidth=1.3;
    for(let i=-1;i<=1;i++){ctx.beginPath();ctx.moveTo(i*1.8,-7);ctx.lineTo(i*1.8-.5,-12);ctx.stroke()}ctx.restore()}
  else if(cl===4){const ga=ctx.globalAlpha;ctx.globalAlpha=ga*.6;ctx.strokeStyle=CS.trim;ctx.lineWidth=2.4;
    for(let i=0;i<2;i++){ctx.beginPath();ctx.moveTo(-d*3,-2+i*3);ctx.quadraticCurveTo(fl*.6,2+w*2+i*3,fl*1.4,6+Math.sin(time*7+i)*3);ctx.stroke()}
    /* v5_453 the ghost wolf beside the Spirit Summoner was removed */
    ctx.globalAlpha=ga}}
/* over the head and chest */
function clsFront(cl,dir){const d=dir||1;ctx.lineCap='round';
  if(cl===1){circle(0,-20,8.3,'#1a1824');ctx.fillStyle='#1a1824';ctx.beginPath();ctx.moveTo(-d*3,-26);ctx.lineTo(-d*12,-33);ctx.lineTo(-d*7,-20);ctx.closePath();ctx.fill();
    circle(d*1.5,-20.4,1.3,'#d9b8ff');circle(d*5,-20.4,1.3,'#d9b8ff');
    for(let i=0;i<3;i++){const a=time*2+i*2.1;circle(Math.cos(a)*15,-4+Math.sin(a)*8,1.6,hexA(CS.trim,.7))}}
  else if(cl===2){circle(6.5*-1,-12,4.4,'#7d8896');circle(6.5,-12,4.4,'#7d8896');ctx.strokeStyle=CS.trim;ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(-6.5,-12,4.4,3.4,5.9);ctx.arc(6.5,-12,4.4,3.4,5.9);ctx.stroke();
    ctx.strokeStyle=CS.sash;ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(0,-28);ctx.quadraticCurveTo(-d*8,-31,-d*11,-24);ctx.stroke();
    circle(0,-20,8.2,'#7d8896');ctx.strokeStyle=CS.trim;ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,-20,8.2,3.5,5.9);ctx.stroke();ctx.fillStyle='#ff5a4a';ctx.fillRect(d>0?-1:-7,-21.5,8,2.2)}
  else if(cl===3){ctx.strokeStyle=CS.trim;ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(-6,-13);ctx.lineTo(6,-3);ctx.stroke();
    ctx.fillStyle=CS.robe;ctx.beginPath();ctx.arc(0,-21.5,8,Math.PI,6.2832);ctx.closePath();ctx.fill();ctx.fillRect(-9,-22,18,2);
    ctx.strokeStyle=CS.trim;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-d*4,-28);ctx.quadraticCurveTo(-d*8,-33,-d*10,-36);ctx.stroke();
    circle(d*3,-20.5,2.8,'#0d2a38');ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(d*3,-20.5,2.8,0,6.2832);ctx.stroke()}
  else if(cl===4){ctx.strokeStyle=CS.sash;ctx.lineWidth=1.4;for(let i=0;i<3;i++){ctx.beginPath();ctx.moveTo(-5,-11+i*3.2);ctx.lineTo(5,-11+i*3.2);ctx.stroke()}
    circle(0,-27.5,5,CS.sash);ctx.fillStyle=CS.sash;ctx.fillRect(-3,-25,6,3);ctx.beginPath();ctx.ellipse(d*4,-25.5,3.5,2,0,0,6.2832);ctx.fill();
    circle(-1.8,-27.8,1.2,'#1a1c34');circle(1.8,-27.8,1.2,'#1a1c34');
    const oy=-31+Math.sin(time*2.5)*2,ox=-d*15,g=ctx.createRadialGradient(ox,oy,1,ox,oy,9);g.addColorStop(0,hexA(CS.trim,.8));g.addColorStop(1,hexA(CS.trim,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(ox,oy,9,0,6.2832);ctx.fill();circle(ox,oy,3,CS.trim)}}
/* the weapon in the hand (replaces the sword) */
function clsWeapon(cl,ex,ey,sa,bl){const c=Math.cos(sa),s=Math.sin(sa);ctx.lineCap='round';
  if(cl===1){for(const o of [0,.9]){const a=sa+o,ca=Math.cos(a),sn=Math.sin(a);ctx.strokeStyle='#d9d4ee';ctx.lineWidth=2.6;ctx.beginPath();ctx.moveTo(ex,ey);ctx.quadraticCurveTo(ex+ca*9-sn*3,ey+sn*9+ca*3,ex+ca*17,ey+sn*17);ctx.stroke();
      ctx.strokeStyle=CS.trim;ctx.lineWidth=3.5;ctx.beginPath();ctx.moveTo(ex-ca*2,ey-sn*2);ctx.lineTo(ex+ca*2,ey+sn*2);ctx.stroke()}}
  else if(cl===2){ctx.strokeStyle='#5a4630';ctx.lineWidth=3.2;ctx.beginPath();ctx.moveTo(ex-c*4,ey-s*4);ctx.lineTo(ex+c*(bl-4),ey+s*(bl-4));ctx.stroke();
    ctx.save();ctx.translate(ex+c*(bl-4),ey+s*(bl-4));ctx.rotate(sa);ctx.fillStyle='#7d8896';ctx.fillRect(-3,-7,9,14);ctx.strokeStyle=CS.trim;ctx.lineWidth=1.4;ctx.strokeRect(-3,-7,9,14);ctx.restore()}
  else if(cl===3){const cx=ex-c*10,cy=ey-s*10,a0=sa-.95,a1=sa+.95;ctx.strokeStyle=CS.trim;ctx.lineWidth=3;ctx.beginPath();ctx.arc(cx,cy,16,a0,a1);ctx.stroke();
    ctx.strokeStyle='#cfe8ff';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx+Math.cos(a0)*16,cy+Math.sin(a0)*16);ctx.lineTo(ex-c*3,ey-s*3);ctx.lineTo(cx+Math.cos(a1)*16,cy+Math.sin(a1)*16);ctx.stroke();
    ctx.strokeStyle='#e8f6ff';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(ex-c*3,ey-s*3);ctx.lineTo(ex+c*20,ey+s*20);ctx.stroke();circle(ex+c*20,ey+s*20,1.8,CS.trim)}
  else if(cl===4){const tx=ex+c*(bl+4),ty=ey+s*(bl+4);ctx.strokeStyle='#5a4630';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ex-c*8,ey-s*8);ctx.lineTo(tx,ty);ctx.stroke();
    const g=ctx.createRadialGradient(tx,ty,1,tx,ty,11);g.addColorStop(0,hexA(CS.trim,.6));g.addColorStop(1,hexA(CS.trim,0));ctx.fillStyle=g;ctx.beginPath();ctx.arc(tx,ty,11,0,6.2832);ctx.fill();circle(tx,ty,3.6,CS.trim)}}
/* ---------- FORGE GLOW 2D (v5_54): weapon + outfit glow from forge level 10; colour and size step every 10 levels (colours: AL3D.FORGE_GLOW, same as 3D) ---------- */
const fgTier=l=>l>=10?Math.min(10,Math.floor(l/10)):0;
const fgCol=t=>(window.AL3D&&AL3D.FORGE_GLOW&&AL3D.FORGE_GLOW[t])||'#cfe8ff';
function fgBody(c,x,y,t){ /* soft ring of light on the ground around the character, drawn behind the body. (x,y) = feet origin */
  if(!t)return;const col=fgCol(t),pu=.8+.2*Math.sin(time*(2+t*.5)),rx=(14+t*.8)*1.35,ry=rx*.42;
  c.save();c.translate(x,y+12);c.scale(1,ry/rx);
  const g=c.createRadialGradient(0,0,rx*.3,0,0,rx);g.addColorStop(0,hexA(col,0));g.addColorStop(.45,hexA(col,0));g.addColorStop(.7,hexA(col,Math.min(.5,(.2+.02*t)*pu*1.6)));g.addColorStop(1,hexA(col,0));
  c.fillStyle=g;c.beginPath();c.arc(0,0,rx,0,6.2832);c.fill();c.restore();
}
function fgLine(c,x1,y1,x2,y2,t){ /* soft-fade halo: stacked wide-to-narrow low-alpha strokes, no bright core, so the weapon itself stays readable */
  const col=fgCol(t),pu=.75+.25*Math.sin(time*(3+t*.6)),w0=7+t*1.3;
  for(let i=0;i<4;i++){c.strokeStyle=hexA(col,(.035+.004*t)*pu);c.lineWidth=w0*(1-i*.22);c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
}
function fgOrb(c,x,y,r,t){const col=fgCol(t),pu=.8+.2*Math.sin(time*(3+t*.6)),g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,hexA(col,.3*pu));g.addColorStop(.5,hexA(col,.12*pu));g.addColorStop(1,hexA(col,0));c.fillStyle=g;c.beginPath();c.arc(x,y,r,0,6.2832);c.fill()}
/* glow along the weapon held at (ex,ey) pointing sa; cl = class (0 = Blade) */
function fgWeapon(c,cl,ex,ey,sa,bl,t){
  if(!t)return;const cs=Math.cos(sa),sn=Math.sin(sa),k=1+(t-1)*.16;
  c.save();c.lineCap='round';
  if(cl===0){fgLine(c,ex,ey,ex+cs*bl,ey+sn*bl,t);fgOrb(c,ex+cs*bl,ey+sn*bl,5+t*1.8,t)}
  else if(cl===1){for(const o of [0,.9]){const a=sa+o,ca=Math.cos(a),sa2=Math.sin(a);fgLine(c,ex,ey,ex+ca*16,ey+sa2*16,t);fgOrb(c,ex+ca*16,ey+sa2*16,4+t*1.4,t)}}
  else if(cl===2){const hx=ex+cs*(bl-4),hy=ey+sn*(bl-4);fgLine(c,ex-cs*4,ey-sn*4,hx,hy,t);fgOrb(c,hx+cs*3,hy+sn*3,9+t*1.6,t)}
  else if(cl===3){const bx=ex-cs*10,by=ey-sn*10,a0=sa-.95,a1=sa+.95,col=fgCol(t),pu=.75+.25*Math.sin(time*(3+t*.6));
    for(let i=0;i<4;i++){c.strokeStyle=hexA(col,(.035+.004*t)*pu);c.lineWidth=(7+t*1.3)*(1-i*.22);c.beginPath();c.arc(bx,by,16,a0,a1);c.stroke()}fgOrb(c,ex+cs*20,ey+sn*20,4+t*1.4,t)}
  else if(cl===4){const tx=ex+cs*(bl+4),ty=ey+sn*(bl+4);fgLine(c,ex-cs*8,ey-sn*8,tx,ty,t);fgOrb(c,tx,ty,10+t*1.8,t)}
  c.restore();
}
function drawPlayerE(Q,S){
  const cl=Q===P?P.cls:(((Q.sk|0)>>21)&7);if(cl>0&&cl<CLPAL.length){S=clsPal(S,cl);CS=S}else S=clsPal(S,0);
  const x=Q.x-cam.x,y=Q.y-cam.y,mv=Q.mvAmt,t=Q.anim,dir=Q.dir;
  const ri=Math.floor((Q.lvl-1)/10),rl=mixc(S.robe,'#ffffff',.14);
  if(Q.bfT>0){ctx.strokeStyle='rgba(255,180,80,'+(.5+.3*Math.sin(time*8))+')';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,26,0,6.2832);ctx.stroke()}
  if(Q.sh>0){ctx.strokeStyle='rgba(169,184,255,.75)';ctx.lineWidth=3;ctx.beginPath();ctx.arc(x,y,32,0,6.2832);ctx.stroke()}
  const AC=(window.AL3D&&AL3D.AURA_CFG[S.au])||{ring:'#34e6a4'};
  if((ri>0||S.au>0)&&!(Q.jz>2)){ /* v5_170 the ground ring is hidden while jumping */
    const g=ctx.createRadialGradient(x,y,6,x,y,30+Math.min(ri,12)*4);
    g.addColorStop(0,hexA(AC.ring,0));g.addColorStop(.4,hexA(AC.ring,0));g.addColorStop(.72,hexA(AC.ring,.34));g.addColorStop(1,hexA(AC.ring,0));
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,30+Math.min(ri,12)*4,0,6.2832);ctx.fill();
  }
  ctx.fillStyle='rgba(0,0,0,.32)';ctx.beginPath();ctx.ellipse(x,y+13,15,6,0,0,6.2832);ctx.fill();
  if(!(Q.jz>2))fgBody(ctx,x,y,fgTier(Q.alv|0));
  const sw=Q.swing>0?1-Q.swing/.2:0;
  const bob=Math.abs(Math.sin(t))*3*mv+Math.sin(time*2.2)*.9*(1-mv);
  const lunge=Q.swing>0?Math.sin(sw*Math.PI)*6:0;
  const sa=Q.face+(Q.swing>0?(sw-.5)*3.2:0),bl=26+Math.min(Q.wlv,15)*1.2;
  const hx=dir*7,hy=-8;
  ctx.save();
  ctx.translate(x+Math.cos(Q.face)*lunge,y-bob-(Q.jz||0)*.75+Math.sin(Q.face)*lunge*.5);
  if(Q.dju>=0&&Q.dju<1){ctx.translate(0,-2);ctx.rotate(dir*Q.dju*6.2832);ctx.translate(0,2)} /* v5_459 double jump: the body tumbles once */
  if(Q.dead>0){ctx.globalAlpha=.55;ctx.rotate(dir*Math.min(1.4,(2.5-Q.dead)*3));ctx.translate(0,6)}
  const stride=Math.sin(t)*5*mv;
  limb(-3,6,-3+stride,13,5,S.boot);limb(3,6,3-stride,13,5,S.boot);
  circle(-3+stride,13.5,3,mixc(S.boot,'#000000',.4));circle(3-stride,13.5,3,mixc(S.boot,'#000000',.4));
  const flow=-dir*(4+mv*7);
  ctx.strokeStyle=S.sash;ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-1);
  ctx.quadraticCurveTo(flow*.5,2+Math.sin(time*9)*2,flow,6+Math.sin(time*9+1)*3);ctx.stroke();
  const sway=-dir*mv*2.5+Math.sin(t*2)*mv;
  ctx.fillStyle=Q.hurt>0?'#ff9a8a':S.robe;
  ctx.beginPath();ctx.moveTo(-8,-14);ctx.quadraticCurveTo(-9,-4,-12+sway,9);ctx.lineTo(12+sway,9);ctx.quadraticCurveTo(9,-4,8,-14);ctx.closePath();ctx.fill();
  ctx.fillStyle=rl;ctx.beginPath();ctx.moveTo(-2,-14);ctx.lineTo(2,-14);ctx.lineTo(3+sway,9);ctx.lineTo(-3+sway,9);ctx.fill();
  ctx.fillStyle=S.sash;ctx.fillRect(-8,-3,16,3);
  ctx.fillStyle=S.trim;ctx.fillRect(-9,-14,18,3);
  const aw=S.ot===4?8:4;
  look2Outfit(ctx,S,dir,sway,0);
  limb(-dir*7,-12,-dir*10,-4+Math.sin(t+3)*3*mv,aw,S.robe);
  if(cl)clsBack(cl,dir,mv);look2Back(ctx,S,dir,t,mv);
  circle(0,-20,7,S.skin);
  if(cl){look2Hair(ctx,S,dir,t,mv);clsFront(cl,dir);look2Wear(ctx,S,dir)}else look2Front(ctx,S,dir,t,mv);
  const ex=hx+Math.cos(sa)*7,ey=hy+Math.sin(sa)*5;
  limb(dir*5,-12,ex,ey,aw,S.robe);
  if(cl)clsWeapon(cl,ex,ey,sa,bl);else{
  ctx.strokeStyle='#cfe3f0';ctx.lineWidth=3;ctx.lineCap='round';
  ctx.beginPath();ctx.moveTo(ex,ey);ctx.lineTo(ex+Math.cos(sa)*bl,ey+Math.sin(sa)*bl);ctx.stroke();
  ctx.strokeStyle=S.trim;ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(ex-Math.cos(sa)*2,ey-Math.sin(sa)*2);ctx.lineTo(ex+Math.cos(sa)*3,ey+Math.sin(sa)*3);ctx.stroke()}
  circle(ex,ey,2.6,S.skin);
  fgWeapon(ctx,cl,ex,ey,sa,bl,fgTier(Q.wlv|0));
  look2Outfit(ctx,S,dir,sway,1);
  ctx.restore();
  ctx.globalAlpha=1;
  if(S.au>0)look2Aura(ctx,S,x,y,time);
  if(Q.swing>0&&cl!==3){
    ctx.save();ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
    for(let i=0;i<3;i++){
      ctx.strokeStyle='rgba(190,225,255,'+((.5-i*.15)*(Q.swing/.2))+')';ctx.lineWidth=7-i*2;
      ctx.beginPath();ctx.arc(x+hx,y+hy,bl-2,sa-.9+i*.15,sa-.05);ctx.stroke();
    }
    ctx.restore();
  }
  if(Q.mine>0){
    ctx.strokeStyle='#7fe0ee';ctx.lineWidth=4;ctx.beginPath();ctx.arc(x,y-42,10,-1.57,-1.57+6.2832*(Q.mine/1.6));ctx.stroke();
  }
}
/* ---------- speech bubbles above heads: public chat shows over the sender, a whisper only over the sender for the receiver (and over you for the sender) ---------- */
function setBubble(Q,txt,col,wh){const n=performance.now();Q.bub={t:txt,col:col,wh:!!wh,until:n+Math.min(9000,4000+txt.length*60),lines:null}}
function drawBubble(x,y,Q){
  const b=Q.bub;if(!b)return;const now=performance.now();if(now>=b.until){Q.bub=null;return}
  ctx.save();ctx.font='600 12px Figtree,system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='alphabetic';
  if(!b.lines){const MW=150,L=[];let cur='';
    for(let w of b.t.split(/\s+/)){
      while(ctx.measureText(w).width>MW){let k=w.length;while(k>1&&ctx.measureText(w.slice(0,k)).width>MW)k--;if(cur){L.push(cur);cur=''}L.push(w.slice(0,k));w=w.slice(k)}
      const t=cur?cur+' '+w:w;if(ctx.measureText(t).width>MW&&cur){L.push(cur);cur=w}else cur=t}
    if(cur)L.push(cur);if(L.length>4){L.length=4;L[3]=L[3].replace(/.{0,2}$/,'')+'\u2026'}b.lines=L}
  const lh=15,pw=9,ph=6,tw=Math.max(...b.lines.map(l=>ctx.measureText(l).width)),w=tw+pw*2,h=b.lines.length*lh+ph*2;
  const bx=clamp(x-w/2,4,VW-w-4),by=y-h-7,r=7;
  ctx.globalAlpha=Math.min(1,(b.until-now)/500);
  ctx.beginPath();ctx.moveTo(bx+r,by);ctx.arcTo(bx+w,by,bx+w,by+h,r);ctx.arcTo(bx+w,by+h,bx,by+h,r);ctx.arcTo(bx,by+h,bx,by,r);ctx.arcTo(bx,by,bx+w,by,r);ctx.closePath();
  ctx.fillStyle='rgba(10,14,18,.84)';ctx.fill();
  ctx.lineWidth=1.5;ctx.strokeStyle=b.col;if(b.wh)ctx.setLineDash([4,3]);ctx.stroke();ctx.setLineDash([]);
  ctx.beginPath();ctx.moveTo(x-5,by+h);ctx.lineTo(x,by+h+7);ctx.lineTo(x+5,by+h);ctx.closePath();ctx.fillStyle='rgba(10,14,18,.84)';ctx.fill();
  ctx.fillStyle=b.wh?b.col:'#f3ecd8';
  b.lines.forEach((l,i)=>ctx.fillText(l,bx+w/2,by+ph+12+i*lh));
  ctx.restore();
}
function drawPlayer(){if((P.mk||0)>.02&&P.pet){const lf=MOUNT_LIFT2D*P.mk;petDraw2D();ctx.save();ctx.translate(0,-lf);drawPlayerE(P,SK());ctx.restore();if(P.bub)drawBubble(P.x-cam.x,P.y-cam.y-56-lf,P);return} /* v5_513 riding: wolf first, rider lifted */
  const pb=P.pet&&P.pf&&P.pf.y<=P.y;if(pb)petDraw2D();drawPlayerE(P,SK());if(!pb)petDraw2D();if(P.bub)drawBubble(P.x-cam.x,P.y-cam.y-56,P)}
function drawRemote(q){
  const x=q.x-cam.x,y=q.y-cam.y;
  if(x<-90||y<-130||x>VW+90||y>VH+90)return;
  const lf=MOUNT_LIFT2D*(q.mk||0),rid=(q.mk||0)>.02&&!!q.pet;let pb=false;
  if(rid){peerPetDraw2D(q);ctx.save();ctx.translate(0,-lf);drawPlayerE(q,skinOf(q.sk));ctx.restore()} /* v5_515 riding: pet first, rider lifted */
  else{pb=q.pet&&q.pf&&q.pf.y<=q.y;if(pb)peerPetDraw2D(q);
  drawPlayerE(q,skinOf(q.sk));if(q.pet&&!pb)peerPetDraw2D(q)} /* v5_201 other players' pets */
  const ty=y-54-lf;
  if(q.dead<=0)bar(x,ty,34,q.hp/q.mh,cwEnemy(q)?CW_RED:q.pvp?'#ff6a5a':'#34e6a4');
  {const en=cwEnemy(q);ctx.fillStyle=en?CW_RED:q.pvp?'#ff8a7a':PARTY.ids.has(q.id)?'#8ff0b0':'#bfe3ff';ctx.font='600 11px Figtree,system-ui,sans-serif';ctx.textAlign='center';
  const tx=(en||q.pvp?'\u2694 ':'')+'Lv'+q.lvl+' '+q.name;if(en){ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.8)';ctx.strokeText(tx,x,ty-4)}ctx.fillText(tx,x,ty-4)}
  if(q.bub)drawBubble(x,ty-18,q);
  if(P.target===q){ctx.strokeStyle='#ff6a5a';ctx.lineWidth=2;ctx.setLineDash([5,4]);ctx.beginPath();ctx.ellipse(x,y+8,q.r+10,(q.r+10)*.45,0,0,6.2832);ctx.stroke();ctx.setLineDash([])}
  else if(P.sel===q){ctx.strokeStyle='#ffc2b8';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+8,q.r+10,(q.r+10)*.45,0,0,6.2832);ctx.stroke()}
}
function drawFx(){
  const ox=-cam.x,oy=-cam.y;
  for(const p of projs){
    const x=p.x+ox,y=p.y+oy;
    ctx.save();ctx.translate(x,y);ctx.rotate(p.ang);if(p.sc)ctx.scale(p.sc,p.sc);
    ctx.globalAlpha=.88;ctx.fillStyle=p.col||'#cfe3f0';
    ctx.beginPath();ctx.moveTo(18,0);ctx.quadraticCurveTo(0,-16,-10,0);ctx.quadraticCurveTo(0,-6,-10,0);ctx.quadraticCurveTo(0,16,18,0);ctx.fill();
    ctx.restore();
  }
  ctx.save();ctx.globalCompositeOperation='lighter';
  for(const b of beams){
    const k=b.t/b.max,w=34*(1-k)+6,hg=320,g=ctx.createLinearGradient(0,b.y+oy-hg,0,b.y+oy);
    g.addColorStop(0,'rgba(255,215,120,0)');g.addColorStop(1,'rgba(255,225,150,'+(.7*(1-k))+')');
    ctx.fillStyle=g;ctx.fillRect(b.x+ox-w/2,b.y+oy-hg,w,hg);
  }
  if(DUEL_AREA){const d=DUEL_AREA;ctx.save();ctx.beginPath();ctx.arc(d.x+ox,d.y+oy,d.r,0,6.2832);ctx.fillStyle='rgba(255,210,74,.08)';ctx.fill();
    ctx.lineWidth=16;ctx.strokeStyle='#000';ctx.stroke();ctx.lineWidth=9;ctx.strokeStyle='#ffd21a';ctx.stroke();ctx.restore()} /* duel ring */
  for(const e of tele){   /* v5_345 telegraph: flashing area of the skill being cast */
    const k=e.t/e.max,env=Math.min(1,(1-k)*5),fl=.5+.5*Math.sin(e.t*22);
    ctx.save();ctx.translate(e.x+ox,e.y+oy);ctx.fillStyle='#ff2a1a';ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();
    if(e.k==='c')ctx.arc(0,0,e.r,0,6.2832);
    else if(e.k==='l'){ctx.rotate(e.ang);ctx.rect(0,-e.w,e.L,e.w*2)}
    else{ctx.rotate(e.ang);ctx.moveTo(0,0);ctx.arc(0,0,e.r,-e.h,e.h);ctx.closePath()}
    ctx.globalAlpha=env*(.15+.2*fl);ctx.fill();ctx.globalAlpha=env*(.35+.25*fl);ctx.stroke();ctx.restore(); /* v5_346 solid */
  }
  ctx.globalAlpha=1;bossTeleDraw2D(ox,oy); /* v5_588 boss gear rings */
  for(const f of fx){
    const k=f.t/f.max;ctx.globalAlpha=1-k;
    if(f.kind==='whirl'){
      ctx.save();ctx.translate(f.x+ox,f.y+oy);ctx.rotate(k*9);
      for(let i=0;i<3;i++){
        ctx.rotate(2.0944);const rr=f.r*(.55+.4*k);
        ctx.strokeStyle='rgba(255,140,110,.9)';ctx.lineWidth=7;ctx.beginPath();ctx.arc(0,0,rr,0,1.5);ctx.stroke();
        ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,rr,.2,1.3);ctx.stroke();
      }
      ctx.restore();continue;
    }
    ctx.strokeStyle=f.col;ctx.lineWidth=4;ctx.beginPath();ctx.arc(f.x+ox,f.y+oy,f.r*(.35+.65*k),0,6.2832);ctx.stroke();
  }
  drawBlink(ox,oy); /* v5_363 */
  for(const q of parts){
    const k=q.life/q.max;ctx.globalAlpha=Math.min(1,k*1.2);ctx.fillStyle=q.col;
    ctx.beginPath();ctx.arc(q.x+ox,q.y+oy,q.size*(.4+k*.8),0,6.2832);ctx.fill();
  }
  drawOrbs2D(ox,oy); /* v5_447 */
  ctx.restore();
  ctx.textAlign='center';
  for(const t of texts){
    ctx.globalAlpha=1-t.t;ctx.font='700 '+t.size+'px Figtree,system-ui,sans-serif';
    ctx.fillStyle='#000';ctx.fillText(t.txt,t.x+ox+1,t.y+oy+1);
    ctx.fillStyle=t.col;ctx.fillText(t.txt,t.x+ox,t.y+oy);
  }
  ctx.globalAlpha=1;
  if(P.dead>0){
    ctx.fillStyle='rgba(120,20,15,.35)';ctx.fillRect(0,0,VW,VH);
    ctx.fillStyle='#e8e0ca';ctx.font='400 34px "Marcellus SC",Georgia,serif';ctx.fillText('YOU HAVE FALLEN',VW/2,VH/2);
  }
}
/* minimap: centred on you, shows a 2000-unit radius. Light blue = monsters, light red = bosses (same size as players), red = other players, gold = ore, white = you */
let MINI_R=2000,MINI_MAX=false; /* MINI_MAX: radar radius follows the current map radius (RIM) */
function drawMini(){
  const S=mm.width;mctx.clearRect(0,0,S,S);
  const MR=MINI_MAX?RIM:MINI_R,k=(S/2)/MR,cx=S/2,cy=S/2,ox=cx-P.x*k,oy=cy-P.y*k,wx=x=>ox+x*k,wy=y=>oy+y*k,R2=MR*MR;
  mctx.save();mctx.beginPath();mctx.arc(cx,cy,S/2-2,0,6.2832);mctx.clip();
  mctx.fillStyle='#12161b';mctx.fillRect(0,0,S,S);
  if(STRIP){mctx.save();mctx.beginPath();stripPts().forEach((p,q)=>q?mctx.lineTo(wx(p[0]),wy(p[1])):mctx.moveTo(wx(p[0]),wy(p[1])));mctx.closePath();mctx.clip()} /* v5_575 the radar shows only the strip */
  mctx.fillStyle='#1b1f26';mctx.beginPath();mctx.arc(wx(C),wy(C),(RIM+30)*k,0,6.2832);mctx.fill();
  ZONES.map(z=>[Math.min(RIM,z.d),z.fill]).reverse().concat(STRIP?[]:[[TOWN,'#6b6a58']]).forEach(([r,c])=>{mctx.fillStyle=c;mctx.beginPath();mctx.arc(wx(C),wy(C),r*k,0,6.2832);mctx.fill()});
  if(STRIP){mctx.restore();mctx.strokeStyle='#c58bff';mctx.lineWidth=2;mctx.beginPath();stripPts().forEach((p,q)=>q?mctx.lineTo(wx(p[0]),wy(p[1])):mctx.moveTo(wx(p[0]),wy(p[1])));mctx.closePath();mctx.stroke()}
  const near=(x,y)=>{const dx=x-P.x,dy=y-P.y;return dx*dx+dy*dy<=R2};
  for(const o of ores)if(o.cd<=0&&near(o.x,o.y)){mctx.fillStyle='#ffc43d';mctx.fillRect(wx(o.x)-2,wy(o.y)-2,4,4)}
  try{treMini(wx,wy)}catch(e){} /* v5_567 */
  for(const m of mons){if(m.dead||!near(m.x,m.y))continue;if(m.boss){mctx.fillStyle='#ff9a9a';mctx.beginPath();mctx.arc(wx(m.x),wy(m.y),4.5,0,6.2832);mctx.fill()}else{mctx.fillStyle='#8fd8ff';mctx.fillRect(wx(m.x)-1.5,wy(m.y)-1.5,3,3)}}
  if(MP)for(const q of NET.peers.values()){if(!near(q.x,q.y))continue;mctx.fillStyle=PARTY.ids.has(q.id)?'#5fa8ff':'#ff3b3b';mctx.beginPath();mctx.arc(wx(q.x),wy(q.y),4.5,0,6.2832);mctx.fill()}
  mctx.save();mctx.translate(cx,cy);mctx.rotate(MODE3D&&window.THREE?Math.atan2(-Math.cos(camView.yaw),-Math.sin(camView.yaw)):P.face); /* v5_182 arrow = where the 3D camera looks (the camera orbits at (sin yaw, cos yaw) from you, so it looks along (-sin yaw, -cos yaw)); 2D mode keeps your facing */
  mctx.beginPath();mctx.moveTo(11,0);mctx.lineTo(-7,-7);mctx.lineTo(-3,0);mctx.lineTo(-7,7);mctx.closePath();
  mctx.fillStyle='#ffe9a8';mctx.fill();mctx.lineWidth=2;mctx.strokeStyle='#1a1408';mctx.stroke();mctx.restore();
  mctx.restore();
}
function drawFrame(){
  if(SV.on)return; /* v5_109 screen saver: the world is not drawn while it covers the screen (saves battery and lag); the game keeps running */
  if(MODE3D&&window.THREE&&render3D())return;
  cam.x=clamp(P.x-VW/2,C-RIM-80,C+RIM+80-VW);cam.y=clamp(P.y-VH/2,C-RIM-80,C+RIM+80-VH);
  if(VW>RIM*2+160)cam.x=C-VW/2;if(VH>RIM*2+160)cam.y=C-VH/2;
  cam.x+=(Math.random()-.5)*shake*14;cam.y+=(Math.random()-.5)*shake*14;
  drawWorld();drawItems();
  const list=mons.filter(m=>!m.dead||m.dieT>0);
  if(MP)for(const q of NET.peers.values())if(q.x>cam.x-120&&q.x<cam.x+VW+120&&q.y>cam.y-160&&q.y<cam.y+VH+120)list.push(q);
  list.sort((a,b)=>a.y-b.y);
  let drewP=false;
  for(const m of list){if(!drewP&&m.y>P.y){drawPlayer();drewP=true}if(m.isPl)drawRemote(m);else drawMonster(m)}
  if(!drewP)drawPlayer();
  if(P.mv){const x=P.mv.x-cam.x,y=P.mv.y-cam.y;ctx.strokeStyle='rgba(232,224,202,.6)';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,8,0,6.2832);ctx.stroke()}
  drawMist();drawLighting();drawFx();drawMotes();drawVitals();drawMini();
}


