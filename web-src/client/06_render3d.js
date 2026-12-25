/* ---------- 3D renderer (Three.js): same game state, new view; every world gets its own terrain, props and sky ---------- */
let MODE3D=true;try{MODE3D=localStorage.getItem('al3d')!=='0'}catch(e){}
const PRS=[1,1.15,1.3,1.5]; /* phone render scale steps (was a fixed 0.85); auto-lowered if the phone cannot hold ~45 fps */
const prWant=()=>LOW?Math.min(PRS[T3.lv],Math.max(1,window.devicePixelRatio||1))*(PQ.lock&&PQ.rs?PQ.rs:1):T3.pr0; /* very low: render at 0.5x resolution */
const ZOOM_MIN=.22; /* v5_319 closest camera (was .55): camera distance = 497 x zoom */
const T3={r:null,fr:0,zoom:1,mp:new Map(),rp:new Map(),it:new Map(),or:new Map(),tc:new Map(),pj:new Map(),built:-1,cc:{}};let G3,hfn=()=>0;
/* v5_404 WIND: trees, bushes, grass, ferns, reeds and flowers sway. One shared clock (WIND3D.value, seconds) and one vertex-shader snippet used by the primitive plants (here), the grass tufts on the trail
   (05_terrain3d.js) and the real tree models (web/trees3d.js). The wind blows one way (WIND3D.dir) in slow gusts that travel across the land (phase from the instance's world position), so a whole
   meadow ripples instead of every plant wobbling on its own. The bend grows with the square of the height (roots stay put, tips move) and is worked out in WORLD units and turned back into the
   instance's local space (inverse of its matrix), so random rotation / scale of an instance never changes the wind direction. Leaves also flutter a little (uWF). ?wind=0 switches it off. */
const WIND3D=window.WIND3D=window.WIND3D||{value:0,off:/[?&]wind=0/.test(location.search)};
WIND3D.vs='uniform float uWT,uWH,uWA,uWF;\n';
WIND3D.body='#include <begin_vertex>\n#ifdef USE_INSTANCING\n'+
  'vec3 wA0=instanceMatrix[0].xyz,wA1=instanceMatrix[1].xyz,wA2=instanceMatrix[2].xyz;\n'+
  'float wH=clamp(position.y/uWH,0.,1.5);\n'+
  'float wP=(instanceMatrix[3].x*.8+instanceMatrix[3].z*.6)*.0021;\n'+
  'float wG=.3+.42*sin(uWT*1.15+wP)+.26*sin(uWT*2.4+wP*1.8+1.3);\n'+
  'wG*=.8+.2*sin(uWT*.29+wP*.35);\n'+
  'vec3 wD=vec3(.9,0.,.44),wS=vec3(-.44,0.,.9);\n'+
  'float wAm=wG*wH*wH*uWA*uWH*length(wA1);\n'+
  'float wSd=sin(uWT*1.7+wP*1.4)*wH*wH*uWA*.3*uWH*length(wA1);\n'+
  'vec3 wW=wD*wAm+wS*wSd;\n'+
  'transformed.x+=dot(wA0,wW)/dot(wA0,wA0);transformed.z+=dot(wA2,wW)/dot(wA2,wA2);\n'+
  'transformed.x+=sin(uWT*5.3+position.y*9.+position.z*7.+wP*2.)*uWF*wH*uWH;\n'+
  'transformed.z+=cos(uWT*4.6+position.x*8.+position.y*6.+wP*2.)*uWF*wH*uWH;\n#endif';
/* a MeshLambert material that sways: h = height of the prop's geometry in its own units, a = tip lean as a fraction of the height, f = leaf flutter (fraction of the height) */
function windMat(base,h,a,f){
  if(WIND3D.off)return base;
  const m=base.clone();
  m.onBeforeCompile=sh=>{sh.uniforms.uWT=WIND3D;sh.uniforms.uWH={value:h};sh.uniforms.uWA={value:a};sh.uniforms.uWF={value:f};
    sh.vertexShader=WIND3D.vs+sh.vertexShader.replace('#include <begin_vertex>',WIND3D.body)};
  m.customProgramCacheKey=()=>'woaWind2';
  return m}
(function tickWind(){WIND3D.value=performance.now()/1000;requestAnimationFrame(tickWind)})();
/* which scenery props are living plants: [kit][prop index]. Props 24-41 of every kit are the flora; the first 24 are mixed (see models3d.js), so the plants among them are listed here. */
const PLANT_EX=[[],[37,40],[25,26,31,38,39,40],[],[]]; /* flora that stays still: crystal limbs (kit 1); cacti, wall, pots (kit 2) */
const PLANT_LOW=[[0,2,4,6,7,9,10,12,16,17,20,23],[12,16,18],[],[9,11,15],[3,14,16,19]];
const BUSHES=[[2,12,20,34,35],[31],[41],[41],[14,25,28]]; /* the leafy bushes (models3d.js leafy()), per kit */
const isPlant=(kit,k)=>k>=24&&k<=41?!PLANT_EX[kit].includes(k+0):PLANT_LOW[kit].includes(k);
const WMAP=[['hills',40,.0017],['mesas',60,.0013],['ridged',55,.0021],['spires',90,.0011],['isles',50,.0012],['isles',60,.0019],['hills',55,.0015],['spires',100,.0013],['crater',70,.0014],['dunes',45,.0018],['mesas',70,.0017],['ridged',80,.0013]];
const KITS=[[['Cone',1,3.2,1,1.6,0],['Dodeca',1.2,.8,1.2,.4,2],['Sphere',.9,.6,.9,.3,1]],[['Octa',.8,3,.8,1.5,1],['Octa',1.2,1,1.2,.5,0],['Dodeca',.6,.5,.6,.2,3]],[['Box',.8,3.4,.8,1.7,2],['Box',1.4,.7,1.4,.35,3],['Cyl',.5,1.2,.5,.6,0]],[['Cyl',.35,1.8,.35,.9,3],['Sphere',1.4,.9,1.4,1.6,0],['Sphere',.7,.5,.7,.25,1]],[['Cone',.5,3.8,.5,1.9,0],['Cyl',.45,2.2,.45,1.1,1],['Dodeca',1,.6,1,.3,2]]];
const KOF=[0,2,4,1,3,3,0,1,4,2,3,1];
const kitOf=i=>i===ARENA?1:KOF[tIx(i)%12]%5; /* scenery kit of a world; v5_260 the PvP Arena uses the CRYSTAL kit (1) again (v5_259 had the forest kit) */
/* v5_107 gh3 = the height of the DRAWN terrain mesh (triangle interpolation of its vertex grid), not the smooth height function. The mesh cells are 90-200 units wide, so on
   narrow hills the true function and the mesh disagreed and a character / monster could sink into the hill (and be hidden). Same triangles as THREE.PlaneGeometry. */
/* v5_348 telegraph mesh DRAPED on the terrain: a grid (about 30 units) whose every vertex takes the ground height under it (+6), so no part of a lane / circle / fan sinks into a hill.
   Built once per cast (the area never moves). edge=1: thin band along the rim of a circle. */
/* v5_588 raid boss rings in 3D: flat unit-radius geometries (XZ plane), scaled / turned per frame. bossGearGeo = a toothed ring (inner circle rIn, tooth base rBase, tooth tip rTip), bossDiscGeo = a filled circle */
function bossGearGeo(teeth,rIn,rBase,rTip){
  const pos=[],idx=[],n=teeth*4,s=6.2832/teeth,out=[];
  for(let i=0;i<teeth;i++){const a=i*s;out.push([a,rBase],[a+s*.12,rTip],[a+s*.38,rTip],[a+s*.5,rBase])}
  for(const q of out)pos.push(Math.cos(q[0])*q[1],0,Math.sin(q[0])*q[1]);
  for(const q of out)pos.push(Math.cos(q[0])*rIn,0,Math.sin(q[0])*rIn);
  for(let j=0;j<n;j++){const j1=(j+1)%n;idx.push(j,n+j,j1,j1,n+j,n+j1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
function bossLineGeo(){ /* v5_593 a flat unit bar along X (length 1, width 1): the Chain Link line, scaled and turned per frame */
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute([-.5,0,-.5,.5,0,-.5,.5,0,.5,-.5,0,.5],3));g.setIndex([0,1,2,0,2,3]);return g}
function bossDiscGeo(){
  const pos=[0,0,0],idx=[],n=48;
  for(let i=0;i<n;i++){const a=i/n*6.2832;pos.push(Math.cos(a),0,Math.sin(a))}
  for(let i=0;i<n;i++)idx.push(0,1+i,1+(i+1)%n);
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
function teleGeom(e,edge){
  const LIFT=6,pos=[],idx=[];let rows,cols,fn;
  if(e.k==='c'){cols=48;rows=edge?1:Math.max(3,Math.ceil(e.r/32));fn=(i,j)=>{const a=j/cols*6.2832,rr=edge?Math.max(0,e.r-2.5+2.5*i):e.r*i/rows;return [e.x+Math.cos(a)*rr,e.y+Math.sin(a)*rr]}}
  else if(e.k==='l'){rows=Math.max(1,Math.ceil(e.L/30));cols=Math.max(1,Math.ceil(e.w*2/30));fn=(i,j)=>{const u=e.L*i/rows,v=-e.w+2*e.w*j/cols,c=Math.cos(e.ang),s=Math.sin(e.ang);return [e.x+c*u-s*v,e.y+s*u+c*v]}}
  else{rows=Math.max(3,Math.ceil(e.r/32));cols=Math.max(2,Math.ceil(e.h*2/.1));fn=(i,j)=>{const a=e.ang-e.h+2*e.h*j/cols,rr=e.r*i/rows;return [e.x+Math.cos(a)*rr,e.y+Math.sin(a)*rr]}}
  for(let i=0;i<=rows;i++)for(let j=0;j<=cols;j++){const q=fn(i,j);pos.push(q[0]-C,gh3(q[0],q[1])+LIFT,q[1]-C)}
  const w=cols+1;for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){const a=i*w+j;idx.push(a,a+w,a+1,a+1,a+w,a+w+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);return g}
const RSEG=32,RING_LIFT=2.5; /* v5_359 skill ripple: segments around, height above the ground */
const gh3=(x,y)=>{const g=T3.hg;if(!g)return hfn(x-C,y-C);
  const u=(x-C+g.S)/g.c,v=(y-C+g.S)/g.c,N=g.N;let ix=Math.floor(u),iz=Math.floor(v);
  if(ix<0)ix=0;else if(ix>N-1)ix=N-1;if(iz<0)iz=0;else if(iz>N-1)iz=N-1;
  let fx=u-ix,fz=v-iz;if(fx<0)fx=0;else if(fx>1)fx=1;if(fz<0)fz=0;else if(fz>1)fz=1;
  const W1=N+1,H=g.h,ha=H[iz*W1+ix],hb=H[(iz+1)*W1+ix],hc=H[(iz+1)*W1+ix+1],hd=H[iz*W1+ix+1];
  return fx+fz<=1?ha+fx*(hd-ha)+fz*(hb-ha):hc+(1-fx)*(hb-hc)+(1-fz)*(hd-hc)};
const tIx=i=>i===0?11:i<=11?i-1:i; /* keeps each world's terrain look from before the Arena moved to World 0 */
function mkH(i){if(i===ARENA)return ()=>0; /* v5_444 the new Arena is perfectly flat */
  const [t,a,sc]=WMAP[tIx(i)%12],ph=tIx(i)*1.37;
  return (x,z)=>{const u=x*sc+ph,v=z*sc*1.1+ph*1.7,n=Math.sin(u)*Math.cos(v*1.3)+.5*Math.sin(u*2.3+v*1.9)+.25*Math.sin(v*4.1-u*3.3);let h;
    if(t==='hills')h=a*n*.5;else if(t==='dunes')h=a*(1-Math.abs(Math.sin(u*1.2+v*.6+n*.5)))*1.2-a*.4;
    else if(t==='mesas'){const q=n*1.6,f=Math.floor(q),tt=Math.min(1,Math.max(0,(q-f-.25)/.5));h=a*(f+tt*tt*(3-2*tt)+.0)*.45;} /* v5_184 terraces with sloped (not vertical) steps */else if(t==='crater')h=Math.abs(n)<.35?-a:a*.3*n;
    else if(t==='spires'){const ns=Math.sin(u)*Math.cos(v*1.3)+.35*Math.sin(u*1.7+v*1.3),m=Math.max(0,ns);h=a*m*m*1.4;} /* v5_184 broad rounded mountains: was a*n^3*1.6 (needle-thin, slopes up to 4+, peaks ~800); now peaks ~230-250 with slopes under ~0.5 (the fine-detail terms are dropped so there are no spikes) */
    else if(t==='isles')h=n>.25?a*.4*n:-a*.5;else h=a*(1-Math.abs(n));
    /* v5_108 EXTRA HILLS AND VALLEYS on every world: broad rolling relief (wavelength ~9000 units, +-75) plus medium hills and hollows (~2800 units, +-32) on top of the world's own terrain */
    const bx=x*.0007+ph*2.1,bz=z*.00077+ph*.8,mx=x*.0023+ph*3.3,mz=z*.0021+ph*1.1;
    h+=75*(Math.sin(bx)*Math.cos(bz*1.2)+.45*Math.sin(bx*2.1+bz*1.7))/1.45+32*(Math.sin(mx*1.1+Math.cos(mz))*Math.cos(mz*.9-Math.sin(mx*.7)));
    const d=Math.hypot(x,z),f=Math.min(1,Math.max(0,(d-TOWN)/220));return h*f*f*(3-2*f)}}
/* v5_231 World 1 is built at start-up in 01_core, BEFORE WMAP / mkH exist, so its villages were placed without the terrain checks (flat ground only, no houses in the water)
   and differed from every later rebuild of World 1 (joining a shared world, reconnecting, 'You are here'). Rebuild it once now that the terrain functions exist, so every build of a world is identical. */
buildWorld(curWorld);
function init3(){
  const r=new THREE.WebGLRenderer({canvas:$('g3'),antialias:LOW&&PQ.lock?PQ.aa:true,stencil:false,powerPreference:'high-performance'});T3.lv=LOW&&PQ.lock?PQ.lv:PRS.length-1;T3.pr0=Math.min(window.devicePixelRatio||1,2);r.setPixelRatio(prWant());T3.cpr=prWant();
  T3.r=r;if(VIB>0&&!LOW)$('g3').style.filter='saturate('+(1+.18*VIB).toFixed(3)+') contrast('+(1+.04*VIB).toFixed(3)+')'; /* v5_446 vibrant 3D view (world, trees, characters, effects); not on low-end devices, where a filter over the whole canvas costs speed */
  T3.sc=new THREE.Scene();T3.sc.matrixAutoUpdate=false;T3.frus=new THREE.Frustum();T3.pm=new THREE.Matrix4();T3.sph=new THREE.Sphere();T3.skyC=new THREE.Color();T3.skyB=new THREE.Color(vibHex('#8fa6b8',1+.8*VIB));T3.cam=new THREE.PerspectiveCamera(50,1,10,9000);T3.v=new THREE.Vector3();
  T3.amb=new THREE.AmbientLight(0xffffff,.7*LK);T3.sun=new THREE.DirectionalLight(VIB>0?0xfff1d8:0xffffff,.8*LK);T3.sun.position.set(300,700,250);
  T3.sc.add(T3.amb,T3.sun);T3.sc.fog=new THREE.FogExp2(0x000000,.0007);
  G3={box:new THREE.BoxGeometry(1,1,1),cyl:new THREE.CylinderGeometry(.5,.5,1,8),cone:new THREE.ConeGeometry(.5,1,7),sph:new THREE.SphereGeometry(.5,10,8),dod:new THREE.DodecahedronGeometry(.5),oct:new THREE.OctahedronGeometry(.5),tor:new THREE.TorusGeometry(.8,.08,6,18),ring:new THREE.RingGeometry(.9,1,40).rotateX(-Math.PI/2)};
  AL3D.init(THREE,LOW);T3.rig=AL3D.makePlayer(SKW());T3.pl=T3.rig.root;T3.sc.add(T3.pl);
  const bm=()=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide});
  /* v5_359 the skill ripples (fx rings) follow the terrain: every ring is its own strip of RSEG quads whose vertices are put on the ground each frame (see the ring loop in render3D), so on a slope or a hill the ripple hugs the ground instead of cutting into it on one side and floating on the other */
  T3.rings=[];for(let i=0;i<40;i++){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array((RSEG+1)*6),3));const id=[];for(let j=0;j<RSEG;j++){const q=j*2;id.push(q,q+1,q+2,q+1,q+3,q+2)}g.setIndex(id);
    const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));m.frustumCulled=false;m.visible=false;T3.sc.add(m);T3.rings.push(m)}
  /* v5_345 telegraph pool (v5_348: draped on the terrain, see teleGeom): per slot a fill mesh + an edge band (circles only); plain transparent, no additive light */
  T3.tl=[];{const tm=()=>new THREE.MeshBasicMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
    for(let i=0;i<12;i++){const o={d:new THREE.Mesh(new THREE.BufferGeometry(),tm()),r:new THREE.Mesh(new THREE.BufferGeometry(),tm()),e:null};
      for(const k of ['d','r']){o[k].visible=false;o[k].frustumCulled=false;o[k].renderOrder=59;T3.sc.add(o[k])}T3.tl.push(o)}}
  /* v5_588 raid boss skill rings (v5_625 cool colours): per slot a deep blue floor, a soft teal disc that grows to the edge, an outer gear ring and an inner gear ring (turning the other way) */
  T3.bt=[];{const gd=bossDiscGeo(),g1=bossGearGeo(22,.88,.98,1.08),g2=bossGearGeo(14,.78,.9,.99),
      mk=(g,c)=>{const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({color:c,transparent:true,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-3,polygonOffsetUnits:-3}));m.visible=false;m.frustumCulled=false;m.renderOrder=60;T3.sc.add(m);return m};
    for(let i=0;i<10;i++)T3.bt.push({b:mk(gd,'#24466e'),p:mk(gd,'#5fc7d6'),g1:mk(g1,'#d4f3f7'),g2:mk(g2,'#8fb4ee'),l:mk(bossLineGeo(),'#e6fbff')})}
  T3.dest=new THREE.Mesh(G3.ring,bm());T3.dest.material.color.set('#8fffd0');T3.dest.visible=false;T3.sc.add(T3.dest);
  T3.sel=new THREE.Mesh(G3.ring,bm());T3.sel.material.color.set('#ffc43d');T3.sc.add(T3.sel);
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(3600),3));geo.setAttribute('color',new THREE.BufferAttribute(new Float32Array(3600),3));
  T3.pp=new THREE.Points(geo,new THREE.PointsMaterial({size:13,vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,map:T3.dotTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(24,24,2,32,32,31);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.55,'rgba(255,255,255,.95)');r.addColorStop(.85,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);const t=new THREE.CanvasTexture(c);return t})()}) /* v5_183 round, softly shaded sprite instead of the default square point */);T3.pp.frustumCulled=false;T3.sc.add(T3.pp);
  /* v5_447 fire orbs of the Spirit Summoner: one additive glow sprite per orb (ORBS is filled by spiritViz, drawn in render3D) */
  T3.orbTex=ORB_PAL.map(pl=>{const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d'),r=g.createRadialGradient(64,64,0,64,64,64),mx=(x,y)=>[(x[0]+y[0])/2,(x[1]+y[1])/2,(x[2]+y[2])/2].map(Math.round).join(',');
    r.addColorStop(0,'rgba('+pl.g3.join(',')+',1)');r.addColorStop(.14,'rgba('+mx(pl.g3,pl.g2)+',1)');r.addColorStop(.32,'rgba('+pl.g2.join(',')+',.9)');r.addColorStop(.6,'rgba('+pl.g1.join(',')+',.45)');r.addColorStop(1,'rgba('+pl.g1.join(',')+',0)');g.fillStyle=r;g.fillRect(0,0,128,128);return new THREE.CanvasTexture(c)}); /* v5_449 one glow texture per skill colour */
  T3.puffTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);r.addColorStop(0,'rgba(255,255,255,1)');r.addColorStop(.4,'rgba(255,255,255,.55)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
  T3.trl=[];for(let i=0;i<120;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:T3.puffTex,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));m.visible=false;m.renderOrder=59;T3.sc.add(m);T3.trl.push(m)}
  T3.orbs=[];for(let i=0;i<24;i++){const m=new THREE.Sprite(new THREE.SpriteMaterial({map:T3.orbTex[0],transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));m.visible=false;m.renderOrder=60;T3.sc.add(m);T3.orbs.push(m)}
}
/* v5_253 ground palette per world: [steep rock, soil patches, dry patches, winding trail band, high ground] */
const GSK=[['#a89b84','#8a5a3a','#d9c08a','#6a3a30','#c8b89a'],['#6e6c70','#4a4648','#a8a4a0','#2a2626','#d8d6d6'],['#6a3a30','#8a3a2a','#a85a3a','#3a1a16','#b87a62'],['#7d86a8','#5a62a0','#aab4e0','#8aa0ff','#e0e8ff'],
 ['#3a3230','#5a2a1c','#8a4a2a','#ff6a2a','#2a2422'],['#c8c4d4','#e0c890','#f0e8c8','#fff0b0','#ffffff'],['#7a8c94','#c8b080','#e4d8a8','#4ab0c8','#cfe8ee'],['#7a7a66','#6a4a2a','#a8b050','#e08ab0','#9aa07a'],
 ['#5a6270','#3a4250','#7a8494','#2a3040','#aeb8c8'],['#5a3038','#4a1a22','#7a3a40','#8a1a28','#3a1a20'],['#b8945a','#c8782a','#f0d890','#fff0c0','#e8c070'],['#a89ac8','#8a9ad8','#d8c8f0','#e0f4ff','#f0e8ff'],
 ['#2a2438','#1a1428','#4a3a68','#9a5aff','#120c1c'],['#c8c0a8','#8a6a44','#e8e0c8','#f4f0e0','#d8d0b8'],['#8a7a58','#6a5a38','#d8b868','#f0d070','#b8a070'],['#a89868','#c89a40','#f4e0a0','#fff2b0','#fffbe8']];
vibWalk(GSK,1+.2*VIB); /* v5_446 richer ground colours in every world */
/* v5_406 BUSH GRASS: real 3D blades around every leafy bush. The tallest blades are a quarter of the bush's height; the blades crowd the base of the bush (they start just outside its trunk,
   not inside the leaves) and thin out + get shorter (down to 30 %) towards the edge of the patch (1.5 x the bush radius). One InstancedMesh per bush kind (one draw call), blades are 3-sided open cones,
   colours come from the world palette (dp[0] / dp[1]), the shared wind shader makes them sway. Phones (LOW): 1/3 of the blades and no sway. Total blades per kind are capped. ?bushgrass=0 turns it off. */
function addBushGrass(wg,list,geo,wl,dp){
  if(/[?&]bushgrass=0/.test(location.search)||!list.length)return;
  geo.computeBoundingBox();const bb=geo.boundingBox,H=Math.max(.5,bb.max.y),R=Math.max(.3,Math.max(bb.max.x-bb.min.x,bb.max.z-bb.min.z)/2);
  const per=Math.max(6,Math.min(LOW?24:72,Math.floor((LOW?9000:40000)/list.length))),tot=per*list.length;
  const im=new THREE.InstancedMesh(new THREE.ConeGeometry(1,1,3,1,true).translate(0,.5,0),windMat(new THREE.MeshLambertMaterial({color:'#ffffff'}),1,.4,LOW?0:.03),tot);
  const du=new THREE.Object3D(),c=new THREE.Color(),c1=new THREE.Color(dp[1]),c0=new THREE.Color(dp[0]);let sd=list.length*7919+(list[0].x|0)*31+13,m=0;
  const rnd=()=>(sd=(Math.imul(sd,1664525)+1013904223)>>>0)/4294967296;
  for(const d of list){
    const q=d.s*28,bx=d.x-C,bz=d.y-C,rin=R*q*.5,rout=R*q*1.5,hmax=H*q*.25;
    for(let n=0;n<per;n++){
      const t=Math.pow(rnd(),1.7),r=rin+(rout-rin)*t,a=rnd()*6.2832,x=bx+Math.cos(a)*r,z=bz+Math.sin(a)*r,y=gh3(x+C,z+C);
      if(wl>-1e4&&y<wl+1){du.scale.set(0,0,0);du.updateMatrix();im.setMatrixAt(m,du.matrix);c.setScalar(0);im.setColorAt(m,c);m++;continue}
      const hb=hmax*(1-.7*t)*(.8+.2*rnd()),w=Math.max(.5,hb*.1);
      du.position.set(x,y-.4,z);du.scale.set(w,hb,w);du.rotation.set((rnd()-.5)*.5,rnd()*6.2832,(rnd()-.5)*.5);du.updateMatrix();im.setMatrixAt(m,du.matrix);
      c.copy(c1).lerp(c0,rnd()*.45).multiplyScalar(.9+rnd()*.3);im.setColorAt(m,c);m++}}
  im.count=m;im.frustumCulled=false;wg.add(im)}
/* v5_444 THE NEW ARENA (World 0). The old Arena went through the same pipeline as the hunting worlds (terrain grid, multi-surface ground shader,
   scatter props, trail props) and fell back to 2D on the Very low / Low / Medium resolution profiles. The new one is a flat colosseum floor built from a
   handful of plain meshes: sand disc, hub plaza, floor rings and lanes, a stone wall with battlements, red boundary beacons. The buildings (cover, towers,
   ziggurats) come from genVillages and are drawn by the normal building layer. No random scatter, nothing that depends on the resolution profile. */
function arenaScene3(wg,w){
  const R=RIM,PI=Math.PI,lam=(c,o)=>new THREE.MeshLambertMaterial(Object.assign({color:c},o||{})),flat=g=>g.rotateX(-PI/2);
  if(!T3.az){ /* sand tile 128 px, a few hundred dabs (cheap on every device) */
    const cv=document.createElement('canvas');cv.width=cv.height=128;const g=cv.getContext('2d');g.fillStyle='#d6bd88';g.fillRect(0,0,128,128);
    let sd=2468;const r=()=>(sd=(sd*16807)%2147483647)/2147483647;
    for(let k=0;k<14;k++){g.fillStyle='rgba(120,92,52,.10)';g.fillRect(0,k*9.1+r()*3,128,2+r()*2)}
    for(let k=0;k<700;k++){g.fillStyle=r()<.5?'rgba(110,84,46,.30)':'rgba(255,244,210,.34)';g.fillRect(r()*128,r()*128,1+r()*2.2,1+r()*1.4)}
    const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;T3.az=t}
  /* sand floor (uv = world / 260) and the dark pit outside the wall */
  {const g=flat(new THREE.CircleGeometry(R+60,96)),u=g.attributes.uv,p=g.attributes.position;for(let k=0;k<u.count;k++)u.setXY(k,p.getX(k)/260,p.getZ(k)/260);
   wg.add(new THREE.Mesh(g,lam('#ffffff',{map:T3.az})));
   const pit=new THREE.Mesh(flat(new THREE.CircleGeometry(R+2600,48)),new THREE.MeshBasicMaterial({color:'#05070a'}));pit.position.y=-70;wg.add(pit)}
  /* hub plaza (same cobblestone as the other worlds) */
  {if(!T3.pz){const t=new THREE.CanvasTexture(plazaTile());t.wrapS=t.wrapT=THREE.RepeatWrapping;T3.pz=t}
   const pg=flat(new THREE.CircleGeometry(TOWN-1,72)),pu=pg.attributes.uv,pp=pg.attributes.position;for(let k=0;k<pu.count;k++)pu.setXY(k,pp.getX(k)/150,pp.getZ(k)/150);
   const pl=new THREE.Mesh(pg,new THREE.MeshLambertMaterial({color:'#b7b3a3',map:T3.pz,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));pl.position.y=.7;wg.add(pl)}
  T3.hub=AL3D.buildHub(w.acc,TOWN/1.5);T3.hub.scale.set(1.5,1.5,1.5);wg.add(T3.hub);
  /* floor markings: two rings and eight lanes, drawn just above the sand (the plaza sits over them) */
  {const mk=new THREE.MeshBasicMaterial({color:'#8a6a38',transparent:true,opacity:.5,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
   for(const d of[980,1640]){const m=new THREE.Mesh(flat(new THREE.RingGeometry(d-6,d+6,128)),mk);m.position.y=.4;wg.add(m)}
   const L=R-40-(TOWN+20);for(let k=0;k<8;k++){const a=k*PI/4,m=new THREE.Mesh(flat(new THREE.PlaneGeometry(10,L)),mk),dd=TOWN+20+L/2;m.rotation.y=-a;m.position.set(Math.sin(a)*dd,.4,Math.cos(a)*dd);wg.add(m)}}
  /* red boundary: glowing floor ring where the server stops you (R-20) + 48 beacons */
  {const rm=new THREE.MeshBasicMaterial({color:0xff5a4a,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
   const ring=new THREE.Mesh(flat(new THREE.RingGeometry(R-30,R-14,128)),rm);ring.position.y=.8;wg.add(ring);
   const bg=new THREE.BoxGeometry(12,130,12),bm=new THREE.MeshBasicMaterial({color:0xff5a4a}),im=new THREE.InstancedMesh(bg,bm,48),du=new THREE.Object3D();
   for(let k=0;k<48;k++){const a=k/48*PI*2;du.position.set(Math.cos(a)*(R-22),65,Math.sin(a)*(R-22));du.rotation.set(0,0,0);du.updateMatrix();im.setMatrixAt(k,du.matrix)}
   im.instanceMatrix.needsUpdate=true;im.frustumCulled=false;wg.add(im)}
  /* stone wall (open cylinder, both faces) with 64 battlements on top */
  {const wm=lam('#a88a5c',{side:THREE.DoubleSide}),wall=new THREE.Mesh(new THREE.CylinderGeometry(R+30,R+30,170,128,1,true),wm);wall.position.y=15;wg.add(wall);
   const im=new THREE.InstancedMesh(new THREE.BoxGeometry(60,30,24),lam('#b99a68'),64),du=new THREE.Object3D();
   for(let k=0;k<64;k++){const a=k/64*PI*2;du.position.set(Math.cos(a)*(R+30),115,Math.sin(a)*(R+30));du.rotation.set(0,-a+PI/2,0);du.updateMatrix();im.setMatrixAt(k,du.matrix)}
   im.instanceMatrix.needsUpdate=true;im.frustumCulled=false;wg.add(im)}
}
/* v5_575 Rift strip (3D): a glowing wall along the edge (one instanced plane per 300 units, standing on the terrain) and pillars that mark the start, each monster group and the boss arena. Local coordinates = world - C. */
function stripScene3(wg){
  const PI=Math.PI,pts=stripPts(),s=STRIP,SEG=300;
  const wm=new THREE.MeshBasicMaterial({color:0xc58bff,transparent:true,opacity:.26,depthWrite:false,side:THREE.DoubleSide});
  const segs=[];
  for(let k=0;k<pts.length;k++){
    const a=pts[k],b=pts[(k+1)%pts.length],L=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.max(1,Math.round(L/SEG)),ang=-Math.atan2(b[1]-a[1],b[0]-a[0]);
    for(let q=0;q<n;q++){const t=(q+.5)/n;segs.push([a[0]+(b[0]-a[0])*t-C,a[1]+(b[1]-a[1])*t-C,ang,L/n])}
  }
  const wall=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,300),wm,segs.length),du=new THREE.Object3D();
  segs.forEach((e,k)=>{du.position.set(e[0],hfn(e[0],e[1])+110,e[1]);du.rotation.set(0,e[2],0);du.scale.set(e[3],1,1);du.updateMatrix();wall.setMatrixAt(k,du.matrix)});
  wall.instanceMatrix.needsUpdate=true;wall.frustumCulled=false;wg.add(wall);
  const spots=[[-s.w1,-s.y0],[s.w1,-s.y0],[-s.w2,-s.y1],[s.w2,-s.y1]];
  for(const g of s.g){spots.push([-s.w1,-g-450],[s.w1,-g-450],[-s.w1,-g+450],[s.w1,-g+450])}
  const pm=new THREE.MeshBasicMaterial({color:0xc58bff}),pil=new THREE.InstancedMesh(new THREE.BoxGeometry(14,260,14),pm,spots.length);
  spots.forEach((e,k)=>{du.position.set(e[0],hfn(e[0],e[1])+120,e[1]);du.rotation.set(0,0,0);du.scale.set(1,1,1);du.updateMatrix();pil.setMatrixAt(k,du.matrix)});
  pil.instanceMatrix.needsUpdate=true;pil.frustumCulled=false;wg.add(pil);
}
function rebuild3(){
  T3.hg=null;T3.gu=null;T3.liq=null;
  if(T3.world){T3.sc.remove(T3.world);T3.world.traverse(o=>{if(o.geometry&&o.geometry.dispose&&!(o.geometry.userData&&o.geometry.userData.keep)&&!Object.values(G3).includes(o.geometry))o.geometry.dispose()})}
  const wg=new THREE.Group(),i=curWorld,w=W[i];hfn=mkH(i);T3.world=wg;
  if(i===ARENA)arenaScene3(wg,w); /* v5_444 the new Arena has its own small scene (no terrain grid, ground shader, scatter props or trail props) */
  else{
  const GS=gStats(i),wl=GS.wl; /* v5_261 water level + height statistics of this world */
  const S=RIM+120,N=LOW?(PQ.lock?PQ.terr:150):360,geo=new THREE.PlaneGeometry(S*2,S*2,N,N).rotateX(-Math.PI/2),pos=geo.attributes.position,col=new Float32Array(pos.count*3),zc=ZONES.map(z=>new THREE.Color(z.fill)),tc=new THREE.Color();
  const wh=new THREE.Color(1,1,1); /* v5_261 vertex colour is now only a gentle zone tint + height shading; the real surfaces (grass, soil, rock ...) come from the ground shader */
  for(let k=0;k<pos.count;k++){const x=pos.getX(k),z=pos.getZ(k),d=Math.hypot(x,z),out=d>RIM+40||(STRIP&&!stripIn(x+C,z+C,60));let h=hfn(x,z);if(out)h=-70;else if(wl>-1e4&&h<wl-14)h=wl-14; /* v5_575 out = beyond the rim, or outside the Rift strip: the dark pit */ /* lake beds are at most 14 deep so nobody disappears under water */
    pos.setY(k,h);
    let c=zc[zc.length-1];for(let q=0;q<ZONES.length;q++)if(d<=ZONES[q].d){c=zc[q];break}
    tc.copy(c);tc.multiplyScalar(1/Math.max(.04,.3*tc.r+.59*tc.g+.11*tc.b));tc.lerp(wh,.62);
    tc.multiplyScalar(clamp(.92+h*.0016+Math.sin(x*.05)*Math.cos(z*.05)*.025,.72,1.14));
    if(out)tc.set('#05070a');
    col[k*3]=tc.r;col[k*3+1]=tc.g;col[k*3+2]=tc.b}
  {const hh=new Float32Array(pos.count);for(let k=0;k<pos.count;k++)hh[k]=pos.getY(k);T3.hg={S,N,c:2*S/N,h:hh}}
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.computeVertexNormals();
  {const mk=cv=>{const t=new THREE.CanvasTexture(cv);t.wrapS=t.wrapT=THREE.RepeatWrapping;try{t.anisotropy=Math.min(LOW?2:8,T3.r.capabilities.getMaxAnisotropy())}catch(e){}return t};
   if(!T3.pz)T3.pz=mk(plazaTile());
   wg.add(new THREE.Mesh(geo,groundMat(i,GS))); /* v5_261 multi-surface ground shader (05_terrain3d) */
   T3.pz.repeat.set(1,1);
   const pg=new THREE.CircleGeometry(TOWN-1,72).rotateX(-Math.PI/2),pu=pg.attributes.uv,pp=pg.attributes.position;for(let k=0;k<pu.count;k++)pu.setXY(k,pp.getX(k)/150,pp.getZ(k)/150); /* cobble = 150 world units */
   const pl=new THREE.Mesh(pg,new THREE.MeshLambertMaterial({color:'#b7b3a3',map:T3.pz,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
   pl.position.y=.7;if(!STRIP)wg.add(pl)} /* v5_167 cobblestone plaza (v5_575 none in a Rift strip) */
  if(!STRIP)addLiquid(wg,GS.K,wl); /* v5_261 lakes / sea / lava in the basins (the old flat sea plane was tied to the wrong terrain index) */
  try{if(!STRIP)addTrailProps(wg,i,wl)}catch(e){console.warn('trail props',e)} /* v5_261b stones + grass tufts on the trail */
  T3.hub=AL3D.buildHub(w.acc,TOWN/1.5);T3.hub.scale.set(1.5,1.5,1.5);wg.add(T3.hub);
  if(STRIP){T3.hub.visible=false;stripScene3(wg)} /* v5_575 no hub in a Rift strip; walls + pillars instead */
  const dp=w.dp||['#16241d','#1c2f25','#4d5258','#5d636a'],kp=AL3D.kit(kitOf(i),dp,w.acc),dm=new THREE.MeshLambertMaterial({vertexColors:true});
  const wkit=kitOf(i);
  for(let k=0;k<DECO_N;k++)try{const list=deco.filter((d,ix)=>d.k===k&&(!LOW||ix%3===0)&&(wl<-1e4||gh3(d.x,d.y)>wl+1)),du=new THREE.Object3D(),c=new THREE.Color();
    let pm=dm;if(isPlant(wkit,k)){kp[k].computeBoundingBox();const hk=Math.max(.8,kp[k].boundingBox.max.y);const bush=BUSHES[wkit].includes(k);pm=windMat(dm,hk,bush?.13:hk<1.3?.3:hk<2.2?.17:.075,LOW?0:bush?.06:hk<2.2?.02:.012)} /* v5_405 bushes (real leaves now) lean a little and their leaves flutter a lot */ /* v5_404 grass / flowers / ferns lean far, bushes less, trees least */
    const im=new THREE.InstancedMesh(kp[k],pm,list.length);
    const tm=window.TREES3D&&[],tt=tm&&[]; /* v5_321 real tree models: the matrices + tints are kept for TREES3D.attach (a no-op for props that are not trees) */
    list.forEach((d,n)=>{const q=d.s*28,tn=.8+((n*37)%10)/22;du.position.set(d.x-C,gh3(d.x,d.y)-q*.05,d.y-C);du.scale.set(q,q,q);du.rotation.y=n;du.updateMatrix();im.setMatrixAt(n,du.matrix);c.setScalar(tn);im.setColorAt(n,c);if(tm){tm.push(du.matrix.clone());tt.push(tn)}});
    im.frustumCulled=false;wg.add(im);
    if(BUSHES[wkit].includes(k)&&list.length)try{addBushGrass(wg,list,kp[k],wl,dp)}catch(e){console.warn('bush grass',e)} /* v5_406 */
    if(tm)try{TREES3D.attach({kit:kitOf(i),k,wg,old:im,mats:tm,tints:tt,alive:()=>T3.world===wg,low:LOW})}catch(e){console.warn('trees',e)}}catch(e){console.warn('props',k,e)} /* v5_442 one bad scenery kind skips only itself */
  } /* end of the hunting-world terrain + scenery (v5_444) */
  if(bld.length)try{ /* v5_172 buildings: every part is an instance of one of 9 shared shapes -> 9 draw calls for the whole building layer */
    const wcol=g=>{g.setAttribute('color',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));return g},
      prism=()=>{const v=[],p=(a,b,c)=>v.push(...a,...b,...c),A=[-.5,0,-.5],B=[-.5,0,.5],Cc=[-.5,1,0],D=[.5,0,-.5],E=[.5,0,.5],F=[.5,1,0];
        p(A,Cc,B);p(D,E,F);p(A,D,F);p(A,F,Cc);p(B,Cc,F);p(B,F,E);const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(new Float32Array(v),3));g.computeVertexNormals();return g},
      GE={b:new THREE.BoxGeometry(1,1,1).translate(0,.5,0),p:new THREE.ConeGeometry(.5,1,4).rotateY(Math.PI/4).scale(1.4142,1,1.4142).translate(0,.5,0),y:new THREE.CylinderGeometry(.5,.5,1,14).translate(0,.5,0),
        c:new THREE.ConeGeometry(.5,1,14).translate(0,.5,0),d:new THREE.SphereGeometry(.5,14,8,0,Math.PI*2,0,Math.PI/2).scale(1,2,1),g:prism(),o:new THREE.OctahedronGeometry(.5).translate(0,.5,0),
        f:new THREE.CylinderGeometry(.35,.5,1,4).rotateY(Math.PI/4).scale(1.4142,1,1.4142).translate(0,.5,0),h:new THREE.CylinderGeometry(.34,.5,1,14).translate(0,.5,0)},
      PA={},bl=[];for(const k in GE)PA[k]=[];
    const STONE='#76706a',DARKC='#1d150f',LITC='#ffd78a',SKST=skinCul(i);
    bld.forEach((b,idx)=>{
      const hw=b.hw,hh=b.hh,wh=b.wh,k=b.k,rd=b.rd,W=hw*2,D=hh*2,fx=b.fx,fy=b.fy,hr=q=>{const t=Math.sin(b.sd*12.9898+q*78.233)*43758.5453;return t-Math.floor(t)};
      let by=-1e9;const pts=[];if(rd){pts.push([0,0]);for(const f of[.35,.7,1.05])for(let q=0;q<12;q++)pts.push([Math.cos(q*.5236)*f,Math.sin(q*.5236)*f])}else for(let i=-4;i<=4;i++)for(let j=-4;j<=4;j++)pts.push([i/4*1.05,j/4*1.05]);let bmin=1e9;for(const[dx,dy]of pts){const gy2=gh3(b.x+dx*hw,b.y+dy*hh);by=Math.max(by,gy2);bmin=Math.min(bmin,gy2)}const fd=Math.max(41,Math.min(600,by-bmin+16)); /* v5_184 foundation reaches down to the lowest corner; v5_264 sampled densely (81 points / 37 rings) and cap 220 -> 600, so no building hangs over a hollow */
      const X=b.x-C,Z=b.y-C,out=[],A=(g,ox,oy,oz,sx,sy,sz,c,ry)=>out.push([g,ox,oy,oz,sx,sy,sz,c,ry||0]);
      /* a flat panel on the front face (door / window): t = offset along the face */
      const F=(t,oy,w,h,c)=>{if(fx)A('b',fx*(hw+.8),oy,t,3,h,w,c);else A('b',t,oy,fy*(hh+.8),w,h,3,c)};
      const door=(w,h)=>F(0,0,w||26,h||40,DARKC),wins=(oy,n,c)=>{for(let q=0;q<n;q++)F((q-(n-1)/2)*((fx?hh:hw)*1.1/Math.max(1,n-1+.4)),oy,11,13,c||LITC)};
      const found=()=>{if(![17,26].includes(k)){const fc=k===41?'#4f7d3e':STONE;rd?A('y',0,1-fd,0,W+6,fd,D+6,fc):A('b',0,1-fd,0,W+6,fd,D+6,fc)}else if(k===26)A('b',0,1-fd,0,W*.3,fd+6,D*.3,'#6b6f7a')}; /* v5_264: wells + Mt. Kanlaon get a foundation too; the sky temple's stepped base now stands on a column to the ground instead of hovering 6 units above it */
      const bands=(w,d,h,y0,gap,c,rnd)=>{for(let y=y0;y<y0+h-14;y+=gap)rnd?A('y',0,y,0,w+3,8,d+3,c):A('b',0,y,0,w+3,8,d+3,c)};
      found();
      if(k===0){
        const v=b.v;
        if(v===2){A('b',0,0,0,W,wh*.85,D,b.wc);A('b',0,wh*.85,0,W+8,8,D+8,b.tc);A('b',-hw*.3,wh*.85+8,hh*.2,hw*.9,24,hh*.9,b.wc);A('b',-hw*.3,wh*.85+32,hh*.2,hw*.9+6,5,hh*.9+6,b.rc)}
        else if(v===1){A('b',0,0,0,W,wh,D,b.wc);const al=hw>=hh;A('g',0,wh,0,al?W*1.12:D*1.12,wh*.72,al?D*1.25:W*1.25,b.rc,al?0:Math.PI/2)}
        else if(v===3){A('b',0,0,0,W,wh,D,b.wc);A('b',0,wh*.5,0,W+4,6,D+4,b.tc);A('p',0,wh,0,W*1.2,wh*.8,D*1.2,b.rc)}
        else{A('b',0,0,0,W,wh,D,b.wc);A('p',0,wh,0,W*1.22,wh*.75,D*1.22,b.rc)}
        door();wins(wh*.55,hw>=60?2:1);if(v===3)wins(wh*.9,2);
        if(v!==2)A('b',hw*.45,wh+wh*.35,-hh*.2,14,36,14,'#4a4440')
      }else if(k===1||k===12){
        const al=hw>=hh;
        A('b',0,0,0,W,wh,D,b.wc);
        A('g',0,wh,0,al?W*1.1:D*1.1,wh*(k===1?.62:.95),al?D*1.2:W*1.2,b.rc,al?0:Math.PI/2);
        if(k===1){A('b',0,wh*.55,0,W+6,6,D+6,b.tc);for(const q of[-1.4,-.47,.47,1.4])A('y',fx?fx*(hw+14):q*hw*.55,0,fx?q*hh*.55:fy*(hh+14),12,wh,12,b.tc);
          A('c',al?-hw*.98:0,wh+wh*.5,al?0:-hh*.98,12,22,12,b.ac);A('c',al?hw*.98:0,wh+wh*.5,al?0:hh*.98,12,22,12,b.ac)}
        else{A('c',al?-hw*1.05:0,wh*1.5,al?0:-hh*1.05,10,26,10,b.ac);A('c',al?hw*1.05:0,wh*1.5,al?0:hh*1.05,10,26,10,b.ac)}
        door(34,46);wins(wh*.6,4)
      }else if(k===2){
        A('b',0,0,0,W,wh,D,b.wc);A('b',0,wh,0,W+10,8,D+10,b.rc);
        for(const sx of[-1,1])for(const sz of[-1,1])A('b',sx*(hw+1),wh+8,sz*(hh+1),12,12,12,b.wc);
        door(22,34);F(0,wh*.62,8,16,DARKC)
      }else if(k===3){
        const n=b.n,w0=W;A('b',0,0,0,w0*1.1,12,w0*1.1,STONE);let y=12;
        for(let t=0;t<n;t++){const wi=w0*(1-.15*t);A('b',0,y,0,wi*.74,40,wi*.74,b.wc);A('b',0,y+30,0,wi*.78,6,wi*.78,b.ac);A('p',0,y+38,0,wi*1.18,26,wi*1.18,b.rc);y+=48}
        A('y',0,y+10,0,6,46,6,b.ac);A('c',0,y+50,0,16,22,16,b.ac);door(28,42);F(0,40,12,16,LITC)
      }else if(k===4){
        const v=b.v,gl=b.gc;
        if(v===0){const sec=[[1,.52],[.74,.3],[.5,.18]];let y=0;const body=wh-70;
          for(const[f,h]of sec){const hh2=h*body;A('b',0,y,0,W*f,hh2,D*f,b.wc);for(let q=y+14;q<y+hh2-12;q+=26)A('b',0,q,0,W*f+3,8,D*f+3,gl);A('b',0,y+hh2,0,W*f+8,6,D*f+8,b.tc);y+=hh2}
          A('y',0,y,0,5,70,5,STONE);A('c',0,y+66,0,9,10,9,'#ff4a3a')}
        else if(v===1){A('b',0,0,0,W,wh,D,b.wc);for(let q=26;q<wh-20;q+=26)A('b',0,q,0,W+3,8,D+3,gl);A('b',0,wh,0,W+8,8,D+8,b.tc);A('p',0,wh+8,0,W*.9,hw*1.2,D*.9,b.rc);A('y',0,wh+8+hw*1.2-4,0,4,36,4,b.ac)}
        else{A('y',0,0,0,W,wh,W,b.wc);for(let q=26;q<wh-20;q+=26)A('y',0,q,0,W+3,8,W+3,gl);A('y',0,wh,0,W+8,6,W+8,b.tc);A('d',0,wh+6,0,W*.78,hw*.8,W*.78,b.rc);A('y',0,wh+6+hw*.8-2,0,4,40,4,b.ac)}
        A('b',0,0,0,W+10,26,D+10,b.tc);door(34,26)
      }else if(k===5){
        const body=wh-hw*.9;A('b',0,0,0,W,body,D,b.wc);A('b',0,body,0,W+8,8,D+8,b.tc);A('y',0,body+8,0,hw*1.3,24,hw*1.3,b.wc);A('d',0,body+32,0,hw*1.4,hw*.85,hw*1.4,b.rc);
        A('y',0,body+32+hw*.85-3,0,5,26,5,b.ac);A('c',0,body+32+hw*.85+20,0,14,18,14,b.ac);
        for(const sx of[-1,1])for(const sz of[-1,1]){const mx=sx*(hw-6),mz=sz*(hh-6);A('y',mx,0,mz,15,body+70,15,b.wc);A('b',mx,body+30,mz,20,5,20,b.ac);A('c',mx,body+70,mz,19,34,19,b.rc)}
        door(36,44);wins(body*.6,3)
      }else if(k===6){
        A('y',0,0,0,W,wh,W,b.wc);A('y',0,wh-14,0,W+12,14,W+12,b.tc);A('c',0,wh,0,W+22,hw*1.6,W+22,b.rc);A('y',0,wh+hw*1.6-4,0,3,34,3,STONE);A('b',hw*.6,wh+hw*1.6+8,0,26,14,2,b.ac);
        for(const f of[.3,.55,.78])F(0,wh*f,9,16,LITC);door(24,40)
      }else if(k===7){
        A('y',0,0,0,W,36,W,b.wc);A('y',0,28,0,W+2,6,W+2,b.ac);A('c',0,36,0,W*1.3,46,W*1.3,b.rc);A('y',0,78,0,10,8,10,b.tc);door(18,28)
      }else if(k===8){
        const sh=wh*.86;A('b',0,0,0,W*1.9,10,W*1.9,STONE);A('b',0,10,0,W*1.55,12,W*1.55,STONE);A('f',0,22,0,W*1.2,sh,W*1.2,b.wc);
        A('p',0,22+sh,0,W*.84,W*1.4,W*.84,b.ac);for(const q of[.2,.45,.7])F(0,22+sh*q,10,24,b.tc);door(20,30)
      }else if(k===9){
        const t=b.zt;A('b',0,0,0,W,wh,D,t?b.wc:b.tc);A('b',0,wh-5,0,W+6,5,D+6,b.tc);
        if(t===0)door(36,46);
        if(t===2){A('b',0,wh,0,38,28,38,b.tc);A('p',0,wh+28,0,50,24,50,b.rc);A('c',0,wh+50,0,10,20,10,b.ac);for(const sx of[-1,1])A('b',sx*34,wh,0,6,22,6,b.ac)}
      }else if(k===10){
        A('h',0,0,0,W,wh,W,b.wc);A('y',0,wh*.55,0,W*.92,6,W*.92,b.tc);A('c',0,wh-2,0,W*.92,hw*1.2,W*.92,b.rc);
        const bx=fx*(hw*.62+16),bz=fy*(hw*.62+16),oy=wh*.8;A('b',bx,oy-5,bz,fx?10:12,12,fx?12:10,STONE);
        if(fx){A('b',bx+fx*4,oy-62,bz,3,124,12,'#a8895f');A('b',bx+fx*4,oy-6,bz,3,12,124,'#a8895f')}else{A('b',bx,oy-62,bz+fy*4,12,124,3,'#a8895f');A('b',bx,oy-6,bz+fy*4,124,12,3,'#a8895f')}
        door(22,34);F(0,wh*.4,8,14,LITC)
      }else if(k===11){
        const g=b.ac.replace(/(\d+)%\)$/,'72%)'),g2=b.rc.replace(/(\d+)%\)$/,'66%)');A('y',0,0,0,W*1.9,8,W*1.9,b.tc);A('o',0,6,0,W*.9,wh,W*.9,g);
        for(let q=0;q<4;q++){const a=q*1.5708+hr(q)*.6,r=hw*1.05;A('o',Math.cos(a)*r,4,Math.sin(a)*r,W*.4,wh*(.28+hr(q+9)*.2),W*.4,q%2?g2:g)}
      }else if(k===13){
        const sec=4,hs=wh*.72/sec;for(let q=0;q<sec;q++)A('y',0,q*hs,0,W*(1-.09*q),hs+.5,W*(1-.09*q),q%2?b.rc:'#e8e4dc');
        const top=wh*.72;A('y',0,top,0,W*.9,8,W*.9,b.tc);A('y',0,top+8,0,W*.52,26,W*.52,'#ffe9a0');A('c',0,top+34,0,W*.7,hw*.9,W*.7,b.rc);A('y',0,top+34+hw*.9-2,0,3,18,3,STONE);door(20,34)
      }else if(k===14){
        A('y',0,0,0,W,20,W,STONE);A('y',0,19,0,W*.7,2,W*.7,'#1d3a50');for(const sx of[-1,1])A('b',sx*hw*.8,20,0,4,40,4,'#5a4a3a');A('p',0,58,0,W*1.4,16,W*1.4,b.rc)
      }else if(k>=15){const al=hw>=hh,GL=b.ac.replace(/(\d+)%\)$/,'72%)'),GL2=b.rc.replace(/(\d+)%\)$/,'66%)'),BONE='#e8e4dc';
        switch(k){
        case 15:{const n=9,r=hw*.82;A('y',0,0,0,W*.98,6,W*.98,'#5c5a52');for(let q=0;q<n;q++){const a=q/n*6.2832,px=Math.cos(a)*r,pz=Math.sin(a)*r,hs=wh*(.85+hr(q)*.4);A('b',px,0,pz,hw*.22,hs,hw*.13,q%2?b.wc:b.tc,1.5708-a);if(q%3===0){const a2=a+3.1416/n;A('b',Math.cos(a2)*r,hs-6,Math.sin(a2)*r,hw*.5,10,hw*.14,b.wc,1.5708-a2)}}A('b',0,6,0,hw*.5,22,hw*.3,b.tc);A('o',0,28,0,hw*.22,hw*.34,hw*.22,b.ac)}break;
        case 16:{A('y',0,0,0,W*.34,wh*.72,W*.34,'#efe6d2');A('y',0,wh*.18,0,W*.44,9,W*.44,'#d9cdb3');A('d',0,wh*.66,0,W*1.35,wh*.5,W*1.35,b.rc);const R0=W*.675;for(let q=0;q<7;q++){const a=q*.9+hr(q)*.5,r2=R0*(.15+hr(q+3)*.6),hy=wh*.5*Math.sqrt(Math.max(0,1-(r2/R0)*(r2/R0)));A('d',Math.cos(a)*r2,wh*.66+hy-3,Math.sin(a)*r2,W*.15,wh*.07,W*.15,'#fff4e0')}A('b',fx?fx*(W*.17+.8):0,0,fx?0:fy*(W*.17+.8),fx?2:14,26,fx?14:2,DARKC)}break;
        case 17:{const ph=42;for(const sx of[-1,1])for(const sz of[-1,1])A('y',sx*(hw-8),-fd+2,sz*(hh-8),9,ph+fd,9,'#5a4630');A('b',0,ph,0,W+8,7,D+8,'#6b5236');A('b',0,ph+7,0,W*.8,wh*.55,D*.8,b.wc);A('g',0,ph+7+wh*.55,0,al?W*.98:D*.9,wh*.5,al?D*.9:W*.98,b.rc,al?0:1.5708);A('b',fx?fx*(hw+4):0,0,fx?0:fy*(hh+4),fx?5:12,ph+4,fx?12:5,'#8a6a42');for(let q=0;q<4;q++)A('b',fx?fx*(hw+4):0,q*10+6,fx?0:fy*(hh+4),fx?9:14,3,fx?14:9,'#5a4630')}break;
        case 18:{A('b',0,0,0,W*1.1,10,D*1.1,STONE);A('p',0,10,0,W,wh,D,b.wc);A('p',0,10+wh*.84,0,W*.17,wh*.16+1,D*.17,b.ac);for(const sx of[-1,1])for(const sz of[-1,1]){A('b',sx*hw*1.04,0,sz*hh*1.04,10,wh*.2,10,b.tc);A('p',sx*hw*1.04,wh*.2,sz*hh*1.04,12,16,12,b.ac)}}break;
        case 19:{const nr=6;A('b',0,0,0,W*1.02,6,D*1.1,'#b8b09c');A('b',0,wh*.92,0,W*.92,12,12,BONE);for(let q=-3;q<=3;q++)A('o',q*hw*.28,wh*.9-4,0,14,18,14,'#f4f0e6');for(let q=0;q<nr;q++){const z=(q-(nr-1)/2)*hh*.36,c2=q%2?BONE:'#d8d2c2';for(const sx of[-1,1]){A('b',sx*hw*.94,6,z,9,wh*.46,12,c2);A('b',sx*hw*.74,wh*.46,z,9,wh*.26,12,c2);A('b',sx*hw*.46,wh*.7,z,9,wh*.2,12,c2)}A('b',0,wh*.88,z,W*.2,9,10,c2)}}break;
        case 20:{A('y',0,0,0,W*1.3,12,W*1.3,STONE);A('h',0,12,0,W*.8,26,W*.8,b.tc);A('o',0,48,0,W*.66,wh*.8,W*.66,GL);for(let q=0;q<3;q++){const a=q*2.094+hr(q)*.6;A('o',Math.cos(a)*hw*.95,40+wh*(.3+q*.2),Math.sin(a)*hw*.95,W*.16,W*.34,W*.16,q%2?GL2:b.ac)}}break;
        case 21:{const cw=W*.98;A('b',0,0,0,W*1.12,14,W*1.12,STONE);A('b',0,14,0,W,wh*.7+20,W,b.wc);A('b',0,34+wh*.7,0,W*1.16,8,W*1.16,b.tc);A('b',0,42+wh*.7,0,cw,cw,cw,b.wc);const cy=42+wh*.7+cw*.5,fz=cw*.5+1;for(const s of[-1,1]){A('b',0,cy,s*fz,cw*.72,cw*.72,2,'#f3ecd2');A('b',s*fz,cy,0,2,cw*.72,cw*.72,'#f3ecd2');A('b',0,cy,s*(fz+1.5),3,cw*.26,1,'#222');A('b',cw*.08,cy,s*(fz+1.5),cw*.2,3,1,'#222');A('b',s*(fz+1.5),cy,0,1,cw*.26,3,'#222');A('b',s*(fz+1.5),cy,cw*.08,1,3,cw*.2,'#222')}A('b',0,42+wh*.7+cw,0,W*1.12,8,W*1.12,b.tc);A('p',0,50+wh*.7+cw,0,W*1.04,W*1.1,W*1.04,b.rc);A('c',0,50+wh*.7+cw+W*1.1,0,6,30,6,b.ac);F(0,14,24,32,DARKC);wins(wh*.45,2)}break;
        case 22:{A('b',0,0,0,W,8,D,'#6c675d');const n=5;for(let q=0;q<n;q++){const x=(q-(n-1)/2)*W*.8/(n-1),h=wh*(.3+hr(q)*.7);for(const sz of[-1,1]){const h2=sz>0?h:h*(.45+hr(q+7)*.5);A('y',x,8,sz*(hh-14),16,h2,16,b.wc);if(h2>wh*.6)A('b',x,8+h2,sz*(hh-14),20,7,20,b.tc)}}A('b',-hw*.5,8,0,hw*.6,wh*.38,10,b.wc);A('b',hw*.25,8,hh*.25,16,10,28,b.tc);A('b',hw*.58,8,-hh*.3,26,14,18,b.wc);A('b',-hw*.1,8,-hh*.45,22,9,14,b.tc)}break;
        case 23:{const nh=wh*.42;A('b',0,0,0,W,nh,D,b.wc);A('g',0,nh,0,D*1.08,wh*.3,W*1.14,b.rc,1.5708);for(let q=0;q<4;q++){const z=(q-1.5)*hh*.42;for(const sx of[-1,1])A('b',sx*(hw+7),0,z,8,nh*.8,8,b.tc)}for(const sx of[-1,1]){A('b',sx*hw*.7,0,hh-hw*.42,W*.3,wh*.82,W*.3,b.wc);A('p',sx*hw*.7,wh*.82,hh-hw*.42,W*.38,wh*.4,W*.38,b.rc)}A('b',0,nh,-hh*.1,W*.34,wh*.34,W*.34,b.wc);A('c',0,nh+wh*.34,-hh*.1,W*.42,wh*.48,W*.42,b.rc);A('b',0,wh*.2,hh+.8,20,20,3,GL);A('b',0,0,hh+.8,26,nh*.7,3,DARKC)}break;
        case 24:{A('h',0,0,0,W*1.1,16,W*1.1,'#2c2a36');A('o',0,10,0,W*.5,wh,W*.5,b.ac);for(let q=0;q<6;q++){const a=q*1.0472+hr(q)*.4,r=hw*.7,sw=W*(.18+hr(q+4)*.14);A('o',Math.cos(a)*r,8,Math.sin(a)*r,sw,wh*(.35+hr(q+9)*.35),sw,q%2?GL:GL2)}}break;
        case 25:{A('b',0,0,0,W,wh*.5,D,b.wc);A('g',0,wh*.5,0,al?W*1.06:D*1.06,wh*.3,al?D*1.12:W*1.12,b.rc,al?0:1.5708);for(const sx of[-1,1]){const cx=sx*hw*.55,cz=-hh*.35;A('y',cx,0,cz,hw*.36,wh*.95,hw*.36,b.tc);A('y',cx,wh*.95,cz,hw*.46,9,hw*.46,STONE);A('c',cx,wh*.95+9,cz,hw*.3,hw*.34,hw*.3,'#ff6a2a')}F(0,0,30,34,'#ff7a2a');F(0,40,12,12,'#ffb14a');wins(wh*.34,2,'#ff9a3a')}break;
        case 26:{const y0=36;A('b',0,y0-12,0,W*.7,12,D*.7,'#8b8f9a');A('b',0,y0-22,0,W*.45,10,D*.45,'#7a7e89');A('b',0,y0-30,0,W*.22,8,D*.22,'#6b6f7a');A('b',0,y0,0,W,10,D,b.tc);const n=4;for(let q=0;q<n;q++)for(const sz of[-1,1])A('y',(q-(n-1)/2)*W*.8/(n-1),y0+10,sz*(hh-12),12,wh*.7,12,b.wc);A('b',0,y0+10+wh*.7,0,W*1.05,10,D*1.05,b.tc);A('p',0,y0+20+wh*.7,0,W*1.1,wh*.3,D*1.1,b.rc)}break;
        case 27:{A('h',0,0,0,W*1.1,14,W*1.1,'#e8d9c0');A('d',0,10,0,W,wh*.8,W,b.wc);for(let q=0;q<8;q++){const a=q*.7854,r=hw*.78;A('c',Math.cos(a)*r,10,Math.sin(a)*r,W*.2,wh*(.4+hr(q)*.3),W*.2,q%2?b.rc:b.ac)}A('o',0,10+wh*.78,0,W*.2,W*.24,W*.2,'#fff6ff')}break;
        case 28:{A('h',0,0,0,W*1.6,20,W*1.6,STONE);A('h',0,20,0,W*.6,wh*.8,W*.6,b.wc);for(let q=1;q<5;q++)A('y',0,20+q*wh*.15,0,W*.9,5,W*.9,b.tc);A('y',0,20+wh*.8,0,3,wh*.2,3,'#c9d4e0');A('o',0,20+wh*.95,0,W*.7,W*.9,W*.7,b.ac)}break;
        case 29:{A('b',0,0,0,W,10,D,STONE);A('b',0,10,-hh*.25,W*.6,wh*.42,D*.46,b.wc);A('g',0,10+wh*.42,-hh*.25,W*.8,wh*.3,D*.64,b.rc);const tz=hh*.6;for(const sx of[-1,1]){A('y',sx*hw*.62,10,tz,8,wh*.72,8,'#c4302b');A('b',sx*hw*.86,10,hh*.2,8,16,8,STONE);A('b',sx*hw*.86,26,hh*.2,12,5,12,STONE)}A('b',0,10+wh*.56,tz,W*.9,9,10,'#c4302b');A('b',0,10+wh*.7,tz,W*1.08,9,12,'#1d150f')}break;
        case 30:{A('b',0,0,0,W*1.06,10,D*1.2,'#cfc8b8');for(const sx of[-1,1])A('b',sx*hw*.76,10,0,hw*.42,wh*.8,D*.9,BONE);A('b',0,10+wh*.64,0,W,wh*.18,D*.8,BONE);A('b',0,10+wh*.82,0,W*.5,wh*.26,D*.8,'#f0ece2');for(const sz of[-1,1]){for(const sx of[-1,1])A('b',sx*hw*.13,10+wh*.9,sz*(hh*.4+.8),hw*.14,hw*.14,2,'#16120f');A('b',0,10+wh*.84,sz*(hh*.4+.8),hw*.07,hw*.1,2,'#16120f')}for(const sx of[-1,1])A('p',sx*hw*.2,10+wh*1.08,0,hw*.16,wh*.2,hw*.16,'#d8d0bd')}break;
        case 31:{A('y',0,0,0,W,10,W,'#d6cbb0');A('y',0,10,0,W*.86,4,W*.86,b.tc);for(let q=0;q<12;q++){const a=q*.5236;A('b',Math.cos(a)*hw*.72,14,Math.sin(a)*hw*.72,6,8,6,b.ac)}A('p',0,14,0,hw*.18,wh*.9,hw*.7,b.ac);for(let q=0;q<4;q++){const a=q*1.5708+.785,px=Math.cos(a)*hw*.93,pz=Math.sin(a)*hw*.93;A('b',px,0,pz,12,wh*.6,12,b.wc);A('p',px,wh*.6,pz,16,14,16,b.ac)}}break;
        case 32:{A('h',0,0,0,W*1.4,wh*.55,W*1.4,b.wc);A('y',0,wh*.55,0,W*1.6,10,W*1.6,b.tc);A('h',0,wh*.55+10,0,W*1.5,22,W*1.5,STONE);A('c',0,wh*.55+30,0,W*.9,W*1.6,W*.9,'#ff7a1c');A('c',0,wh*.55+30,0,W*.55,W*2.1,W*.55,'#ffd24a')}break;
        case 33:{const ph=34,TH='#b59a5a',BAM='#c9ad6a',PT='#8a6a3a',wx=hw*.86,wz=hh*.86;
          for(const sx of[-1,1])for(const sz of[-1,1])A('y',sx*(hw-6),-fd+2,sz*(hh-6),7,ph+fd,7,PT);
          A('b',0,ph,0,W+6,5,D+6,'#a8854f');A('b',0,ph+5,0,W*.86,wh*.42,D*.86,BAM);
          for(let q=1;q<5;q++)A('b',0,ph+5+q*wh*.08,0,W*.88,2,D*.88,'#a88a50'); /* woven bamboo bands */
          A('g',0,ph+3+wh*.42,0,al?W*1.22:D*1.22,wh*.82,al?D*1.28:W*1.28,TH,al?0:1.5708); /* steep nipa-palm thatch */
          if(fx){A('b',fx*(wx+.8),ph+5,0,3,wh*.3,16,DARKC);for(const t of[-1,1])A('b',fx*(wx+.8),ph+5+wh*.18,t*hh*.5,3,12,12,DARKC)}else{A('b',0,ph+5,fy*(wz+.8),16,wh*.3,3,DARKC);for(const t of[-1,1])A('b',t*hw*.5,ph+5+wh*.18,fy*(wz+.8),12,12,3,DARKC)}
          for(let q=0;q<5;q++){const e=hw*0+(4+(5-q)*7);A('b',fx?fx*(hw+e):0,q*ph/5,fx?0:fy*(hh+e),fx?8:20,ph/5,fx?20:8,PT)} /* bamboo stair */
        }break;
        case 34:{const g1=wh*.4,g2=wh*.36,CAP='#f2ecd8',WD='#5e4128',STN='#d2cab6';
          A('b',0,0,0,W,g1,D,STN);A('b',0,g1,0,W+10,7,D+10,WD);A('b',0,g1+7,0,W*.98,g2,D*.98,WD);
          for(let q=-2;q<=2;q++)for(const sz of[-1,1])A('b',q*W*.19,g1+7+g2*.26,sz*(hh*.98+.8),W*.14,g2*.46,2.5,CAP); /* capiz-shell windows */
          for(let q=-1;q<=1;q++)for(const sx of[-1,1])A('b',sx*(hw*.98+.8),g1+7+g2*.26,q*D*.28,2.5,g2*.46,D*.2,CAP);
          A('p',0,g1+7+g2,0,W*1.2,wh*.3,D*1.2,'#a8472e');door(30,46);
          for(const sx of[-1,1])for(const sz of[-1,1])A('b',sx*(hw*.98+5),g1+7,sz*(hh*.98+5),4,g2*.3,4,'#4a3220') /* corner posts of the volada */
        }break;
        case 35:{const CR='#dccaa4',n=5;A('b',0,0,0,W,9,D,'#8d826b');
          for(const sz of[-1,1]){for(let q=0;q<=n;q++){const x=(q-n/2)*W/n,h=wh*(sz>0?.8+hr(q)*.2:.5+hr(q+5)*.5);A('b',x,9,sz*(hh-6),W/n*.3,h,12,CR);if(hr(q+9)>.55)A('b',x,9+h,sz*(hh-6),W/n*.34,6,13,'#c0ae88');if(q<n&&hr(q+sz*9+2)>.35)A('b',(q+.5-n/2)*W/n,9+wh*.62,sz*(hh-6),W/n*.72,wh*.09,12,CR)}}
          for(const sx of[-1,1]){A('b',sx*(hw-6),9,0,12,wh*.72,D*.55,CR);A('b',sx*(hw-6),9+wh*.72,-hh*.1,13,wh*.14,D*.2,'#c0ae88')}
          for(let q=0;q<4;q++)A('y',(q-1.5)*W*.22,9,hh+16,15,wh*(q%3===0?.9:.55+hr(q)*.35),15,'#e8dcc0'); /* the broken portico */
          A('b',-W*.17,9+wh*.9,hh+16,W*.34,9,17,'#e8dcc0');
          for(let q=0;q<6;q++)A('b',(hr(q+30)-.5)*W*.9,9+wh*(.1+hr(q+20)*.5),(hr(q+40)>.5?1:-1)*(hh-1),10,10+hr(q)*16,3,'#4f7a3a') /* creeping vines */
        }break;
        case 36:{const nh=wh*.5,CRM='#ece4cf',RED='#a8442e',BL='#7aa0c8';A('b',0,0,0,W,nh,D,CRM);A('g',0,nh,0,D*1.06,wh*.2,W*1.1,RED,1.5708);
          for(const sx of[-1,1]){const tx=sx*hw*.62,tz=hh-hw*.42;A('b',tx,0,tz,W*.28,wh*.76,W*.28,CRM);A('b',tx,wh*.76,tz,W*.34,6,W*.34,'#c9bfa5');A('b',tx,wh*.76+6,tz,W*.24,wh*.07,W*.24,BL);A('p',tx,wh*.83+6,tz,W*.3,wh*.2,W*.3,RED);A('b',tx,wh*1.03+6,tz,3,14,3,'#e8e4dc');A('b',tx,wh*1.03+11,tz,10,3,3,'#e8e4dc')}
          A('g',0,nh,hh-3,W*.5,wh*.12,10,CRM,0);A('b',0,0,hh+.8,W*.2,nh*.42,3,DARKC);A('b',0,nh*.62,hh+.8,W*.12,W*.12,3,BL);
          for(let q=0;q<4;q++)for(const sx of[-1,1])A('b',sx*(hw+.8),nh*.45,(q-1.5)*hh*.42,3,nh*.3,hh*.12,BL)
        }break;
        case 37:{const BR='#9a4a32',MT='#7d8791',cx=hw*.55,cz=-hh*.55;A('b',0,0,0,W,wh*.28,D,BR);A('g',0,wh*.28,0,al?W*1.04:D*1.04,wh*.1,al?D*1.1:W*1.1,MT,al?0:1.5708);
          A('h',cx,0,cz,W*.2,wh,W*.2,BR);for(let q=1;q<5;q++)A('y',cx,wh*q/5,cz,W*.24,5,W*.24,'#d9d2c0');A('y',cx,wh-4,cz,W*.28,9,W*.28,'#3a3330');
          for(let q=0;q<3;q++)A('o',cx+q*8,wh+8+q*34,cz,40+q*16,48,40+q*16,'#d6d2cc');
          for(const q of[-1,1])A('b',q*hw*.5,0,fx?0:fy*(hh+22),W*.26,16,D*.2,'#c4c36a'); /* piles of cane */
          A('b',-hw*.2,wh*.28,0,W*.5,6,10,'#6a665e');door(30,42);wins(wh*.17,3,'#3a3330')
        }break;
        case 38:{const COL=['#e63946','#2ec4b6','#ff9f1c','#7b2cbf','#06d6a0'],my=18+wh*.35;
          A('h',0,0,0,W*1.3,18,W*1.3,STONE);A('y',0,18,0,W*.6,wh*.35,W*.6,'#cfc6b2');
          for(const s of[-1,1]){const z=s*W*.1;A('b',0,my,z,W*1.05,W*1.1,W*.14,'#ffd23a');
            for(const e of[-1,1])A('b',e*W*.24,my+W*.66,z+s*W*.08,W*.17,W*.1,2,'#1a1a1a');
            A('b',0,my+W*.3,z+s*W*.08,W*.58,W*.07,2,'#b8202e');for(const e of[-1,1])A('b',e*W*.3,my+W*.37,z+s*W*.08,W*.08,W*.05,2,'#b8202e')}
          for(let q=-3;q<=3;q++)A('o',q*W*.15,my+W*1.0,0,W*.13,W*(.5+(3-Math.abs(q))*.07),W*.1,COL[(q+3)%5]) /* feathered crown */
        }break;
        case 39:{const WHT='#f1ecdf',DM='#9fb8c8';A('b',0,0,0,W*1.04,12,D*1.1,'#cfc8b8');A('b',0,12,0,W,wh*.5,D,WHT);A('b',0,12+wh*.5,0,W*1.02,8,D*1.02,'#d8d1c0');
          for(let q=0;q<6;q++)A('y',(q-2.5)*W*.12,12,hh+12,9,wh*.5,9,WHT);A('b',0,12+wh*.5,hh+12,W*.7,6,24,WHT);A('g',0,12+wh*.5+6,hh+12,W*.7,wh*.14,22,WHT,0);
          A('y',0,20+wh*.5,0,W*.34,wh*.12,W*.34,WHT);A('d',0,20+wh*.62,0,W*.34,wh*.3,W*.34,DM);A('y',0,20+wh*.9,0,W*.07,wh*.1,W*.07,WHT);A('c',0,20+wh,0,W*.06,wh*.1,W*.06,'#ffc43d');
          for(let q=-3;q<=3;q++)if(q)A('b',q*W*.13,12+wh*.18,hh+.8,W*.05,wh*.22,2.5,'#6c8db0')
        }break;
        case 40:{const SG='#b8ae96',RT='#9a4a32';A('h',0,0,0,W*1.15,wh*.7,W*1.15,SG);A('y',0,wh*.7,0,W*1.25,10,W*1.25,'#8d826b');A('y',0,wh*.7+10,0,W*.9,wh*.16,W*.9,SG);
          for(let q=0;q<6;q++){const a=q*1.0472;A('b',Math.cos(a)*hw*.5,wh*(.22+(q%3)*.14),Math.sin(a)*hw*.5,4,16,4,DARKC);A('b',Math.cos(a+.52)*hw*.46,wh*.7+22,Math.sin(a+.52)*hw*.46,7,14,7,DARKC)}
          const top=wh*.86+10;A('c',0,top,0,W*1.05,hw*1.2,W*1.05,RT);A('y',0,top+hw*1.2-2,0,2,22,2,'#8d826b');A('b',5,top+hw*1.2+10,0,10,6,1.5,'#0038a8');A('b',5,top+hw*1.2+4,0,10,6,1.5,'#ce1126')
        }break;
        case 41:{A('c',0,0,0,W*1.0,wh*.64,W*1.0,'#4f7d3e');A('c',0,wh*.2,0,W*.76,wh*.52,W*.76,'#6b7a56');A('c',0,wh*.48,0,W*.5,wh*.4,W*.5,'#7d7870');A('c',0,wh*.76,0,W*.26,wh*.2,W*.26,'#5a5550');A('y',0,wh*.95,0,W*.2,8,W*.2,'#3a3532');
          for(let q=0;q<4;q++)A('o',q*10,wh+4+q*34,0,44+q*16,52,44+q*16,'#d6d2cc')
        }break;
        }
      }
      /* v5_264 SKIRTS: any part whose bottom is at ground level (oy < 24) and that reaches past the foundation (hw+3 / hh+3) gets its own stone column down to the lowest ground under it,
         so wide plinths, colonnade pillars, buttresses and tower feet never hang over a slope */
      if(![17].includes(k)){const sk=[];for(const q of out){const g0=q[0],ox=q[1],oy=q[2],oz=q[3],sx=q[4],sz=q[6];
        if(oy>=24||oy<=-fd+2||g0==='o'||g0==='g'&&oy>1||q[5]<=0)continue;
        const ex=Math.max(sx,sz)/2,inside=rd?Math.hypot(ox,oz)+ex<=hw+3.5:(Math.abs(ox)+sx/2<=hw+3.5&&Math.abs(oz)+sz/2<=hh+3.5);if(inside)continue;
        let lo=1e9;const rr=Math.max(ex,1);for(const[dx,dz]of[[0,0],[1,0],[-1,0],[0,1],[0,-1],[.7,.7],[-.7,.7],[.7,-.7],[-.7,-.7]])lo=Math.min(lo,gh3(X+C+ox+dx*rr,Z+C+oz+dz*rr));
        const hgt=by+oy-(lo-4);if(hgt<2)continue;const round=g0==='y'||g0==='h'||g0==='c'||g0==='d';
        sk.push([round?'y':'b',ox,oy+1-hgt,oz,sx*(g0==='c'||g0==='d'||g0==='h'?.9:1),hgt,sz*(g0==='c'||g0==='d'||g0==='h'?.9:1),'#6e6a62',0])}
        for(const q of sk)out.push(q)}
      try{skinDetails(b,out,SKST,hr)}catch(e){console.warn('skin details',e)} /* v5_369 trim posts, cornice, windows with mullions, banners */
      for(const q of out){const a=q[0];bl.push([a,X+q[1],by+q[2],Z+q[3],q[4],q[5],q[6],q[7],q[8],skinRole(b,q[7],SKST),hr(77),by]);} /* + role, per-building seed, base height for the skin shader */
    });
    const cnt={};for(const q of bl)cnt[q[0]]=(cnt[q[0]]||0)+1;
    const IM={},du=new THREE.Object3D(),col=new THREE.Color(),idx={};
    const INF={}; /* v5_369 per-instance skin info (role, seed, base height) */
    for(const g in cnt){const ge=wcol(GE[g]);ge.setAttribute('aInfo',new THREE.InstancedBufferAttribute(new Float32Array(cnt[g]*3),3));INF[g]=ge.attributes.aInfo.array;IM[g]=new THREE.InstancedMesh(ge,skinMat(i,g==='g'),cnt[g]);idx[g]=0}
    for(const q of bl){const im=IM[q[0]],n=idx[q[0]]++;du.position.set(q[1],q[2],q[3]);du.scale.set(q[4],q[5],q[6]);du.rotation.set(0,q[8],0);du.updateMatrix();im.setMatrixAt(n,du.matrix);col.set(q[7]);im.setColorAt(n,col);const ia=INF[q[0]];ia[n*3]=q[9]||0;ia[n*3+1]=q[10]||0;ia[n*3+2]=q[11]||0}
    for(const g in IM){const im=IM[g];im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;im.frustumCulled=false;wg.add(im)}
  }catch(e){console.warn('buildings',e)} /* v5_442 */
  T3.sc.add(wg);T3.fog=new THREE.Color(w.f[4]).multiplyScalar(.9);
  wg.traverse(o=>{if(o.parent===T3.hub)return;o.matrixAutoUpdate=false;o.updateMatrix()}); /* static: skip per-frame matrix work (hub animated parts stay live) */
}
function mkMon(m){
  const ti=Math.max(0,TYPES.indexOf(m.t)),g=m.dummy?dummyMesh():AL3D.makeMonster(ti,m.col,m.boss,curWorld),by=g.userData.h+(m.boss?1.3:.8);
  const sp=c=>{const q=new THREE.Sprite(new THREE.SpriteMaterial({color:c,depthTest:false}));q.center.set(0,.5);g.add(q);return q},bg=sp('#000'),fg=sp('#ff4b38');
  bg.position.set(-1.2,by,0);bg.scale.set(2.4,.28,1);fg.position.set(-1.2,by,0);fg.scale.set(2.4,.2,1);
  g.rotation.order='YXZ'; /* v5_380 tilt (x / z) in the monster's own frame, yaw on the outside, for the hit lean */
  const dm=g.userData.mat;g.userData.fg=fg;g.userData.bar=[bg,fg];g.userData.mat={dispose(){dm.dispose();bg.material.dispose();fg.material.dispose()}};
  return g}
function updMon(g,m){const u=g.userData,k=m.dead?Math.max(0,Math.min(1,m.dieT*2.5)):m.pend?Math.max(0,1-(m.pendT||0)/.35):1,s=m.r*(m.boss?1.15:1)*k+.01;
  let hr=0;if(m.hitT>0&&m.hitT0>0){const q=1-m.hitT/m.hitT0;hr=Math.sin(q*Math.PI)*(1-q*.3)*(m.hitK||1)*(m.boss?.45:1)} /* v5_380 hit reaction 0..~1.5: jolt away, squash, lean back */
  g.scale.set(s*(1+.1*hr),s*(m.dead?.4:1)*(1-.16*hr),s*(1+.1*hr));
  {const ho=hr*9*(m.hitDx!==undefined?1:0);g.position.set(m.x-C+(m.hitDx||0)*ho,gh3(m.x,m.y),m.y-C+(m.hitDy||0)*ho)}
  if(hr>0||u.hl){const hx=m.hitDx||0,hz=m.hitDy||0,ry=g.rotation.y,lz=hx*Math.sin(ry)+hz*Math.cos(ry),lx=hx*Math.cos(ry)-hz*Math.sin(ry),th=.26*hr;g.rotation.x=th*lz;g.rotation.z=-th*lx;u.hl=hr>0}
  const dx=P.x-m.x,dy=P.y-m.y;
  /* facing: a monster looks where it is walking (chasing, wandering or heading home), so it never walks backwards.
     Heading is sampled every few units of travel (smooth for server-interpolated monsters too); while standing next to
     the player in a fight it turns to face them. Models face +Z, so yaw = atan2(dx,dz). */
  if(!m.dead){
    if(u.px===undefined){u.px=m.x;u.py=m.y;u.hd=u.seed;u.lt=time;g.rotation.y=u.hd}
    const mx=m.x-u.px,my=m.y-u.py;
    if(mx*mx+my*my>=9){u.hd=Math.atan2(mx,my);u.px=m.x;u.py=m.y}
    let want=u.hd;
    if(m.state==='chase'&&Math.hypot(dx,dy)<m.r+P.r+40)want=Math.atan2(dx,dy);
    const dt=Math.max(0,Math.min(.1,time-u.lt));u.lt=time;
    let da=want-g.rotation.y;da=Math.atan2(Math.sin(da),Math.cos(da));
    g.rotation.y+=da*Math.min(1,dt*10);
  }else u.px=undefined;
  /* tight test: really off-screen -> hide the whole monster (zero draw calls, no per-mesh culling work) */
  const sc=Math.max(u.h,u.rig.sw||0)*s,gy=gh3(m.x,m.y);T3.sph.center.set(m.x-C,gy+u.h*s*.5,m.y-C);T3.sph.radius=sc*1.25+30;
  const inV=T3.frus.intersectsSphere(T3.sph);if(g.visible!==inV)g.visible=inV;
  /* wide test: also keep animating just outside the screen so nothing pops in mid-pose */
  if(!inV){T3.sph.radius=sc*1.25+30+150;if(!T3.frus.intersectsSphere(T3.sph))return}
  {const md=Math.hypot(dx,dy),al=T3.al|0;let ms=1;
    if(ALOD&&!u.boss){const am=PQ.lock?PQ.am:(LOW?2:1);ms=(md>420?Math.max(am,al?2:1):1)+(al>1?1:0)}   /* v5_331 far monsters pose every 2nd (3rd) frame on a weak device / slow frame; near ones and bosses every frame (the pose is a function of time, so nothing is missed) */
    if(ms<2||((T3.fr+((u.seed*977)|0))%ms)===0)AL3D.animMonster(g,m,time,md)}
  const f=m.hp/m.maxhp,v=!m.dead&&!m.pend&&f<.999;u.bar.forEach(b=>b.visible=v);u.fg.scale.x=2.4*Math.max(.001,f)}
/* v5_170 hide the ground rings (level aura + forge ring/band) of a 3D character while it is off the ground; restores them on landing */
function jumpRings(R,jz){
  if(jz>2){if(!R.jh){R.jh=1;R.jv=[R.ogl.visible,R.ogb.visible]}R.aura.visible=false;R.ogl.visible=false;R.ogb.visible=false}
  else if(R.jh){R.jh=0;R.ogl.visible=R.jv[0];R.ogb.visible=R.jv[1]}
}
function sync3(map,list,make,upd,vis){const fr=T3.fr;
  for(const o of list){if(vis&&!vis(o))continue;let m=map.get(o);if(!m){m=make(o);map.set(o,m);T3.sc.add(m)}m.userData.f=fr;upd(m,o)}
  for(const [o,m] of map)if(m.userData.f!==fr){T3.sc.remove(m);if(m.userData.mat)m.userData.mat.dispose();map.delete(o)}}
function proj3(x,y,h){const v=T3.v.set(x-C,gh3(x,y)+h,y-C).project(T3.cam);return v.z>1?null:{x:(v.x+1)/2*VW,y:(1-v.y)/2*VH}}
function pick3(e){   /* v5_312 the first point where the click ray meets the real terrain: march along the ray, then bisect (the old fixed-point refine could jump on slopes and near the horizon) */
  const r=cv.getBoundingClientRect(),v=T3.v.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1,.5).unproject(T3.cam),o=T3.cam.position;v.sub(o).normalize();
  if(v.y>=-.01)return null;
  const hh=t=>o.y+v.y*t-gh3(o.x+v.x*t+C,o.z+v.z*t+C);   /* > 0 = the ray is above the ground at distance t */
  let a=0,b=-1,up=hh(0)>0;
  for(let t=20;t<=6000;t+=t<800?20:60){const h=hh(t);if(h>0){up=true;a=t}else if(up){b=t;break}}
  if(b<0)return null;
  for(let k=0;k<10;k++){const m=(a+b)/2;if(hh(m)>0)a=m;else b=m}
  const t=(a+b)/2,x=o.x+v.x*t+C,y=o.z+v.z*t+C;
  return dist(x,y,P.x,P.y)>2600?null:{x,y}}   /* too far away = the horizon: the caller walks 600 units toward that direction instead */
/* v5_276 the ground direction (unit vector) of a click that hit the sky / horizon, or null */
function skyHeading(e){const r=cv.getBoundingClientRect(),v=T3.v.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1,.5).unproject(T3.cam),o=T3.cam.position;v.sub(o).normalize();
  const l=Math.hypot(v.x,v.z);return l>.05?{x:v.x/l,y:v.z/l}:null}
/* v5_173 extra 3D effects (web/fx3d.js): sky gradient dome, additive glow sprites, light pillars (the 2D 'beams' were missing in 3D mode).
   Self-contained: if anything in it throws, only this layer switches off (the game keeps running). Off switch: ?fx3=0 in the URL or localStorage woa_fx3='0'. */
const FXC={};
function fx3dFrame(dl){
  if(FXC.off||!window.FX3)return;
  try{FXC.T3=T3;FXC.THREE=THREE;FXC.P=P;FXC.C=C;FXC.gh3=gh3;FXC.dl=dl;FXC.time=time;FXC.projs=projs;FXC.mons=mons;FXC.items=items;FXC.ores=ores;FXC.beams=beams;FXC.blk=BLK_TR;FXC.fx=fx;FXC.LOW=LOW;FXC.PQ=PQ;FXC.world=curWorld;FXC.LK=LK;FX3.frame(FXC)}
  catch(e){FXC.off=true;console.warn('FX3 off:',e);try{FX3.dispose(FXC)}catch(_){}}
}
/* v5_327 skill cast effects (web/skillfx3d.js): spell sprites + slash meshes. Same safety as FX3: an error only switches this layer off. Off switch: ?skfx=0 or localStorage woa_skfx='0'. */
function skfxCast(o){try{if(window.SKFX)SKFX.cast(o)}catch(e){}}
function skfxFrame(){if(!window.SKFX)return;try{SKFX.frame({THREE,T3,C,gh3,LOW})}catch(e){console.warn('SKFX off:',e);try{SKFX.dispose()}catch(_){}window.SKFX=null}}
/* the duel ring: a see-through gold wall with a solid top edge that follows the ground, so it shows from any distance */
function duel3d(){
  const d=DUEL_AREA;let g=T3.duel;
  if(g&&(g.userData.d!==d||g.parent!==T3.sc)){T3.sc.remove(g);for(const m of g.children){m.geometry.dispose();m.material.dispose()}T3.duel=g=null}
  if(!d||g)return;
  g=T3.duel=new THREE.Group();g.userData.d=d;
  const strip=(lo,hi,color,opacity)=>{const N=180,v=[],ix=[];
    for(let k=0;k<=N;k++){const a=k/N*6.28319,x=d.x+Math.cos(a)*d.r,y=d.y+Math.sin(a)*d.r,h=gh3(x,y);v.push(x-C,h+lo,y-C,x-C,h+hi,y-C);if(k<N){const i=k*2;ix.push(i,i+1,i+2,i+1,i+3,i+2)}}
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));geo.setIndex(ix);
    const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,opacity,transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false}));m.frustumCulled=false;m.renderOrder=60;g.add(m)};
  strip(0,70,'#ffb000',.4);strip(70,86,'#ffe34a',1);strip(4,14,'#ff3a1a',.95);
  T3.sc.add(g);
}
function render3D(){
  if(petR3)return; /* v5_621 the pet race draws its own view */
  try{
    if(!T3.r)init3();
    {const nt=performance.now();if(T3.t0){const d=nt-T3.t0;if(d<250)T3.ft=T3.ft?T3.ft+(d-T3.ft)*.04:d}T3.t0=nt;
      if(LOW&&started&&nt>(T3.nx||0)){ /* adaptive resolution: step down when slow, step back up after 30 s without trouble */
        if(T3.ft>23&&T3.lv>0){T3.lv--;T3.nx=nt+3000;T3.slow=nt;T3.ft=16.7}
        else if(T3.ft<19&&T3.lv<(PQ.lock?PQ.lv:PRS.length-1)&&nt-(T3.slow||0)>30000){T3.lv++;T3.nx=nt+8000}
        else T3.nx=nt+1000}
      /* v5_331 animation LOD level from the measured frame time (T3.al 0 / 1 / 2): up at once when the frame takes > 26 ms (< 38 fps) or > 38 ms, back down one step after 8 s of calm. Works on every device, LOW or not. */
      {const wl=T3.ft>38?2:T3.ft>26?1:0,al=T3.al|0;if(wl>al){T3.al=wl;T3.alB=nt}else if(wl<al&&nt-(T3.alB||0)>8000){T3.al=al-1;T3.alB=nt}}}
    const want=prWant();
    if(T3.w!==VW||T3.h!==VH||T3.cpr!==want){T3.r.setPixelRatio(want);T3.cpr=want;T3.r.setSize(VW,VH,false);T3.cam.aspect=VW/VH;T3.cam.updateProjectionMatrix();T3.w=VW;T3.h=VH;$('g3').style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;display:block'}
    $('g3').style.display='block';
    if(T3.built!==curWorld||T3.gen!==worldGen){T3.built=curWorld;T3.gen=worldGen;try{rebuild3()}catch(e){T3.built=-1;throw e}} /* v5_442 a failed terrain build is retried, never shown half built */
    T3.fr++;const dl=daylight(),gy=gh3(P.x,P.y),tx=P.x-C,tz=P.y-C,z=T3.zoom,sh=shake*8;
    liquidFrame(dl);
    const sky=T3.skyC.copy(T3.fog).lerp(T3.skyB,dl*.35).multiplyScalar(.45+.55*dl);
    T3.sc.background=sky;T3.sc.fog.color.copy(sky);T3.amb.intensity=(.45+.4*dl)*LK;T3.sun.intensity=(.35+.75*dl)*LK;
    {const D=Math.hypot(380,320)*z,et=Math.max(camView.tilt,CAM_TILT_MIN),ct=Math.cos(et),st=Math.sin(et),ox=Math.sin(camView.yaw)*ct*D,oz=Math.cos(camView.yaw)*ct*D,ty=gy+24+(T3.cz=(T3.cz||0)+((P.jz||0)*.7-(T3.cz||0))*.12);
      /* v5_106 keep hills from hiding the character: lift the camera until the line from it to the player clears the terrain (rises at once, settles back slowly) */
      let lift=0;for(let k=1;k<=10;k++){const f=k/10,h=gh3(tx+ox*f+C,tz+oz*f+C)+22,ly=ty+st*D*f;if(h>ly){const need=(h-ly)/f;if(need>lift)lift=need}}
      const cl=gh3(tx+ox+C,tz+oz+C)+30-(ty+st*D);if(cl>lift)lift=cl;
      T3.lift=lift>(T3.lift||0)?lift:(T3.lift||0)+(lift-(T3.lift||0))*.06;
      T3.cam.position.set(tx+ox+(Math.random()-.5)*sh,ty+st*D+T3.lift,tz+oz)}T3.cam.lookAt(tx,gy+24+(T3.cz||0),tz);if(camView.tilt<CAM_TILT_MIN)T3.cam.rotateX(CAM_TILT_MIN-camView.tilt);T3.cam.updateMatrixWorld();T3.pm.multiplyMatrices(T3.cam.projectionMatrix,T3.cam.matrixWorldInverse);T3.frus.setFromProjectionMatrix(T3.pm);
    const pl=T3.pl,mr=mountRide(P.mk||0,P.mbk,P.mfly);pl.position.set(tx,gy+(P.jz||0)+mr.y,tz);pl.rotation.y=smoothYaw(pl,Math.PI/2-P.face);if(mr.f){pl.position.x+=Math.sin(pl.rotation.y)*mr.f;pl.position.z+=Math.cos(pl.rotation.y)*mr.f}   /* v5_516 seated on the pet's back */pl.rotation.x=deadTilt(T3.rig,P.dead);{const ln=flyLeanStep(pl,!!P.mfly&&(P.mk||0)>.5&&P.dead<=0&&!!(T3.rig.an&&T3.rig.an.moving));pl.rotation.order=ln>0?'YXZ':'XYZ';if(ln>0)pl.rotation.x=ln}   /* v5_531 lean forward while flying */if(T3.rig.skin!==SKW())AL3D.setSkin(T3.rig,SKW());P.ft=armorFireTier(P);AL3D.animPlayer(T3.rig,P,time,realmIdx());jumpRings(T3.rig,P.jz||0);AL3D.hubUpdate(T3.hub,time);npc3(time);petRender3();
    let rpl=NONE;
    if(MP&&NET.peers.size){const prg=LOW?800:1200,PMAX=LOW?PQ.peers:14;let nw=0;rpl=[];
      for(const q of NET.peers.values()){const had=T3.rp.has(q),e=prg+(had?150:0);if(Math.abs(q.x-P.x)>e||Math.abs(q.y-P.y)>e)continue;
        if(!had){if(nw>=1)continue;nw++}rpl.push(q)}
      if(rpl.length>PMAX){rpl.sort((a,b)=>Math.hypot(a.x-P.x,a.y-P.y)-Math.hypot(b.x-P.x,b.y-P.y));rpl.length=PMAX}}
    sync3(T3.rp,rpl,q=>{const R=AL3D.makePlayer(q.sk),g=R.root;g.userData.rig=R;g.userData.mat={dispose(){try{Object.values(R.m).forEach(x=>x.dispose&&x.dispose())}catch(e){}}};return g},
      (g,q)=>{const R=g.userData.rig;if(R.skin!==q.sk)AL3D.setSkin(R,q.sk);const mr=mountRide(q.mk||0,q.mbk,q.mfly),gy=gh3(q.x,q.y)+(q.jz||0)+mr.y;g.position.set(q.x-C,gy,q.y-C);g.rotation.y=smoothYaw(g,Math.PI/2-q.face);if(mr.f){g.position.x+=Math.sin(g.rotation.y)*mr.f;g.position.z+=Math.cos(g.rotation.y)*mr.f}g.rotation.x=deadTilt(R,q.dead);{const ln=flyLeanStep(g,!!q.mfly&&(q.mk||0)>.5&&!(q.dead>0)&&!!(R.an&&R.an.moving));g.rotation.order=ln>0?'YXZ':'XYZ';if(ln>0)g.rotation.x=ln}
      /* v5_331 other players: off screen = hidden (zero draw calls; the VRM meshes are not frustum culled), well off screen = not animated at all (as monsters do); the rest are posed at a stride that grows with distance, a slow device and a slow frame */
      T3.sph.center.set(q.x-C,gy+45,q.y-C);T3.sph.radius=110;const inV=T3.frus.intersectsSphere(T3.sph);if(g.visible!==inV)g.visible=inV;
      if(!inV){T3.sph.radius=260;if(!T3.frus.intersectsSphere(T3.sph))return}
      {const pd=Math.hypot(q.x-P.x,q.y-P.y),am=PQ.lock?PQ.am:(LOW?2:1);R.lodS=ALOD?Math.min(4,(am>1?(pd<260?am-1:am):1)+(pd>520?1:0)+(T3.al|0)):1}
      q.ft=armorFireTier(q);AL3D.animPlayer(R,q,time,Math.floor((q.lvl-1)/10));jumpRings(R,q.jz||0)},
      null);
    peerPets3(rpl===NONE?NONE:rpl); /* v5_201 other players' pets */
    {const rg=((LOW?650:900)+(LOW?200:300)*T3.zoom)*(PQ.lock?PQ.mon:1);sync3(T3.mp,mons,mkMon,updMon,m=>(!m.dead||m.dieT>0)&&Math.abs(m.x-P.x)<rg+(T3.mp.has(m)?150:0)&&Math.abs(m.y-P.y)<rg-100+(T3.mp.has(m)?150:0))}
    sync3(T3.or,ores,()=>AL3D.makeOre(),(q,o)=>q.position.set(o.x-C,gh3(o.x,o.y),o.y-C),o=>o.cd<=0&&Math.abs(o.x-P.x)<(LOW?900:1400)+(T3.or.has(o)?150:0)&&Math.abs(o.y-P.y)<(LOW?850:1300)+(T3.or.has(o)?150:0));
    sync3(T3.tc,TRE.gen===worldGen?TRE.list:[],t=>AL3D.makeChest(t.rar),(q,t)=>{q.position.set(t.x-C,gh3(t.x,t.y)+t.z+2,t.y-C);AL3D.animChest(q,time,TRE.op&&TRE.op.t===t?TRE.op.el/TRE.op.dur:0)},t=>!t.found&&Math.abs(t.x-P.x)<(LOW?1000:1600)&&Math.abs(t.y-P.y)<(LOW?950:1500)); /* v5_567 treasure caches */
    sync3(T3.it,items,it=>AL3D.makeItem(it.k,it.slot,it.col),(q,it)=>{q.position.set(it.x-C,gh3(it.x,it.y)+14+Math.sin(it.t*5)*3,it.y-C);AL3D.animItem(q,it,time)});
    sync3(T3.pj,projs,p=>AL3D.makeProj(p.col),(q,p)=>{q.position.set(p.x-C,gh3(p.x,p.y)+22,p.y-C);q.rotation.y=Math.atan2(p.vx,p.vy);q.scale.setScalar(p.sc||1)});
    let n=0;for(const f of fx){if(n>=T3.rings.length||(PQ.lock&&n>=PQ.rings))break;const m=T3.rings[n++],k=Math.min(1,f.t/f.max),R=Math.max(1,f.r*(.3+.7*Math.min(1,k*1.4))),pa=m.geometry.attributes.position.array;m.visible=true;
      for(let j=0;j<=RSEG;j++){const an=j/RSEG*6.2831853,co=Math.cos(an),si=Math.sin(an),o=j*6;
        for(let e=0;e<2;e++){const rr=R*(e?1:.9),wx=f.x+co*rr,wy=f.y+si*rr;pa[o+e*3]=wx-C;pa[o+e*3+1]=gh3(wx,wy)+RING_LIFT;pa[o+e*3+2]=wy-C}}
      m.geometry.attributes.position.needsUpdate=true;m.material.color.set(f.col);m.material.opacity=1-k}
    for(;n<T3.rings.length;n++)T3.rings[n].visible=false;
    for(let i=0;i<T3.tl.length;i++){   /* v5_345 telegraph, v5_348 clamped to the ground + more transparent */
      const o=T3.tl[i],e=tele[i];o.d.visible=o.r.visible=false;if(!e)continue;
      if(o.e!==e){o.d.geometry.dispose();o.d.geometry=teleGeom(e,0);o.r.geometry.dispose();o.r.geometry=e.k==='c'?teleGeom(e,1):new THREE.BufferGeometry();o.e=e}
      const k=e.t/e.max,env=Math.min(1,(1-k)*5),fl=.5+.5*Math.sin(e.t*22),fa=env*(.15+.2*fl),ea=env*(.35+.25*fl),lt=.1+.3*fl,W=T3.tlw||(T3.tlw=new THREE.Color(1,1,1));
      o.d.visible=true;o.d.material.color.set('#ff2a1a').lerp(W,.12*fl);o.d.material.opacity=fa;
      if(e.k==='c'){o.r.visible=true;o.r.material.color.set('#ffffff');o.r.material.opacity=ea}
    }
    for(let i=0;i<T3.bt.length;i++){   /* v5_588 raid boss rings (btele): lie flat on the highest ground under the ring */
      const o=T3.bt[i],e=btele[i];o.b.visible=o.p.visible=o.g1.visible=o.g2.visible=o.l.visible=false;if(!e)continue;
      const k=Math.min(1,e.t/e.max),env=Math.min(1,e.t*6),pl=.5+.5*Math.sin(e.t*5+k*4);
      let gy=gh3(e.x,e.y);for(let j=0;j<8;j++){const a=j*.7854,h=gh3(e.x+Math.cos(a)*e.r,e.y+Math.sin(a)*e.r);if(h>gy)gy=h}
      const y=gy+7,put=(m,s,ry,op)=>{m.visible=true;m.position.set(e.x-C,y,e.y-C);m.scale.set(s,1,s);m.rotation.y=ry;m.material.opacity=op};
      put(o.b,e.r,0,env*(.17+.07*pl));put(o.p,Math.max(1,e.r*k),0,env*(.26+.14*k));put(o.g1,e.r,e.t*.9,env*.85);put(o.g2,e.r*.72,-e.t*1.3,env*.7);
      if(e.f){const dx=e.x-e.f[0],dy=e.y-e.f[1],L=Math.hypot(dx,dy);if(L>1){const m=o.l;m.visible=true;m.position.set((e.x+e.f[0])/2-C,y+3,(e.y+e.f[1])/2-C);m.scale.set(L,1,12);m.rotation.y=-Math.atan2(dy,dx);m.material.opacity=env*(.55+.3*pl)}} /* v5_593 Chain Link line */
    }
    duel3d();
    if(P.mv&&P.dead<=0){const d=T3.dest,k=(time*1.6)%1;d.visible=true;d.position.set(P.mv.x-C,gh3(P.mv.x,P.mv.y)+5,P.mv.y-C);d.scale.setScalar(16+k*22);d.material.opacity=.95-k*.7} else T3.dest.visible=false; /* v5_110 where you are walking to */
    const tg=P.target||P.sel;T3.sel.visible=!!(tg&&!tg.dead);if(T3.sel.visible){T3.sel.position.set(tg.x-C,gh3(tg.x,tg.y)+5,tg.y-C);T3.sel.scale.setScalar(tg.r+12);T3.sel.material.opacity=.8;const atk=!!(P.target&&!P.target.dead);if(T3.selAtk!==atk){T3.selAtk=atk;T3.sel.material.color.set(atk?'#ff3a2a':'#ffc43d')}} /* v5_112 red ring while attacking, gold while only selected */
    {let n=0;for(const p of TRAIL){if(n>=T3.trl.length)break;const m=T3.trl[n++],u=p.age/p.life,c=fireRgb(u,p.v);m.visible=true;m.position.set(p.x-C,gh3(p.x,p.y)+p.h,p.y-C);m.scale.setScalar(p.r*(1-.7*u)*2.6);m.material.color.setRGB(c[0]/255,c[1]/255,c[2]/255);m.material.opacity=Math.pow(1-u,1.2)*.8}for(;n<T3.trl.length;n++)T3.trl[n].visible=false} /* v5_448 fire tail */
    {let n=0;for(const b of ORBS){if(n>=T3.orbs.length)break;const m=T3.orbs[n++],R=b.r*(1+.06*Math.sin(time*31+b.sd)+.04*Math.sin(time*17+b.sd));m.visible=true;m.position.set(b.x-C,gh3(b.x,b.y)+b.h,b.y-C);m.scale.setScalar(R*5.6);m.material.map=T3.orbTex[b.v]}for(;n<T3.orbs.length;n++)T3.orbs[n].visible=false} /* v5_447 fire orbs */
    const pa=T3.pp.geometry.attributes,np=Math.min(parts.length,LOW?(PQ.lock?PQ.parts:350):1200);
    for(let i=0;i<np;i++){const q=parts[i],k=1-q.life/q.max;pa.position.setXYZ(i,q.x-C,gh3(q.x,q.y)+14+k*26,q.y-C);let c=T3.cc[q.col];if(!c)c=T3.cc[q.col]=new THREE.Color(q.col);pa.color.setXYZ(i,c.r,c.g,c.b)}
    pa.position.needsUpdate=pa.color.needsUpdate=true;T3.pp.geometry.setDrawRange(0,np);
    fx3dFrame(dl);skfxFrame();
    T3.r.render(T3.sc,T3.cam);
    ctx.clearRect(-9,-9,VW+18,VH+18);ctx.textAlign='center';ctx.font='600 11px Figtree,system-ui,sans-serif';
    for(const m of mons){if(m.dead||!(m.boss||m.dummy||m===P.target||m===P.sel)||Math.hypot(m.x-P.x,m.y-P.y)>900)continue;const s=proj3(m.x,m.y,m.r*(m.boss?4.8:3.9)),t='Lv '+m.lvl+' '+m.name+' \u00b7 DEF '+effMonDef(m);if(!s)continue;ctx.fillStyle='#000';ctx.fillText(t,s.x+1,s.y+1);ctx.fillStyle=m.boss?'#ffc43d':'#e8e0ca';ctx.fillText(t,s.x,s.y)}
    if(inTown()){const s=proj3(NPC.x,NPC.y,56);if(s){ctx.fillStyle='#000';ctx.fillText('Potion Merchant \u00b7 N',s.x+1,s.y+1);ctx.fillStyle='#ffc43d';ctx.fillText('Potion Merchant \u00b7 N',s.x,s.y)}}
    qLabels3(); /* v5_384 quest NPC names + ! / ? marks */
    if(MP)for(const q of NET.peers.values()){if(Math.hypot(q.x-P.x,q.y-P.y)>1400)continue;const s=proj3(q.x,q.y,60);if(!s)continue;
      if(q.dead<=0){ctx.fillStyle='rgba(0,0,0,.6)';ctx.fillRect(s.x-17,s.y+2,34,5);ctx.fillStyle=cwEnemy(q)?CW_RED:q.pvp?'#ff6a5a':'#34e6a4';ctx.fillRect(s.x-17,s.y+2,34*clamp(q.hp/q.mh,0,1),5)}
      ctx.font='600 11px Figtree,system-ui,sans-serif';{const en=cwEnemy(q);ctx.fillStyle=en?CW_RED:q.pvp?'#ff8a7a':PARTY.ids.has(q.id)?'#8ff0b0':'#bfe3ff';const tx=(en||q.pvp?'\u2694 ':'')+'Lv'+q.lvl+' '+q.name;if(en){ctx.lineWidth=3;ctx.strokeStyle='rgba(0,0,0,.8)';ctx.strokeText(tx,s.x,s.y-3)}ctx.fillText(tx,s.x,s.y-3)}if(q.bub)drawBubble(s.x,s.y-18,q)}
    if(P.bub){const s=proj3(P.x,P.y,60);if(s)drawBubble(s.x,s.y-6,P)}
    let lf='';for(const t of texts){const s=proj3(t.x,t.y,30);if(!s)continue;ctx.globalAlpha=Math.max(0,1-t.t);const nf='700 '+t.size+'px Figtree,system-ui,sans-serif';if(nf!==lf){ctx.font=nf;lf=nf}ctx.fillStyle='#000';ctx.fillText(t.txt,s.x+1,s.y+1);ctx.fillStyle=t.col;ctx.fillText(t.txt,s.x,s.y)}
    ctx.globalAlpha=1;
    if(P.dead>0){ctx.fillStyle='rgba(120,20,15,.35)';ctx.fillRect(0,0,VW,VH);ctx.fillStyle='#e8e0ca';ctx.font='400 34px "Marcellus SC",Georgia,serif';ctx.fillText('YOU HAVE FALLEN',VW/2,VH/2)}
    drawVitals();if(!LOW||T3.fr%(PQ.lock?PQ.mini:4)===0)drawMini();T3.bad=0;return true;
  }catch(e){
    /* v5_442 an error in one frame used to switch 3D off until the page was reloaded (so one failing world, e.g. the Arena, left the whole game in 2D).
       Now: this frame is drawn in 2D, the real error is shown once in the feed and the console, and 3D is tried again next frame; only after 5 failed frames in a row is it switched off. */
    console.error(e);T3.bad=(T3.bad|0)+1;
    if(T3.msg!==String(e&&e.message)){T3.msg=String(e&&e.message);try{say('3D view error in '+(W[curWorld]&&W[curWorld].n||'this world')+': '+T3.msg,'#ff8a7a',9000)}catch(_){}}
    if(T3.bad>=5){MODE3D=false;$('g3').style.display='none'}
    return false}
}
function toggle3D(){MODE3D=!MODE3D;try{localStorage.setItem('al3d',MODE3D?'1':'0')}catch(e){}if(!MODE3D)$('g3').style.display='none'}
$('bPvp').addEventListener('click',togglePvpPanel);$('bView').addEventListener('click',toggle3D);$('bSkin').addEventListener('click',cycleSkin);
cv.addEventListener('wheel',e=>{T3.zoom=clamp(T3.zoom*(e.deltaY>0?1.1:.9),ZOOM_MIN,2.2)},{passive:true});

/* ---------- lighting & atmosphere ---------- */
function drawMist(){
  const L=daylight();ctx.save();
  for(const m of mist){
    const wx=((m.x+time*m.sp)%(WORLD+800))-400,sx=wx-cam.x,sy=m.y-cam.y,w=m.s,h=m.s*.6;
    if(sx<-w||sy<-h||sx>VW+w||sy>VH+h)continue;
    ctx.globalAlpha=m.a*(.6+.4*L);ctx.drawImage(mistSpr,sx-w/2,sy-h/2,w,h);
  }
  ctx.restore();
}
function collectLights(){
  const out=[],ox=cam.x,oy=cam.y;
  const add=(x,y,r,col,s)=>{const sx=x-ox,sy=y-oy;if(sx<-r||sy<-r||sx>VW+r||sy>VH+r)return;out.push([sx,sy,r,col,s])};
  add(P.x,P.y,P.dead>0?40:190,'255,190,110',1);
  add(C,C,480,'255,170,90',.9);
  add(C-170,C+21,105,'255,120,50',.9);
  add(C+180,C+45,90,'255,170,200',.6);
  for(const o of ores)if(o.cd<=0)add(o.x,o.y,70,'110,230,245',.7);
  for(const m of mons){
    if(m.dead)continue;
    if(m.boss)add(m.x,m.y,130,'255,90,60',.7);
    else if(m.t===TYPES[4])add(m.x,m.y,60,'160,120,240',.6);
    else if(m.t===TYPES[3])add(m.x,m.y,50,'80,220,150',.5);
    else if(m.t===TYPES[5])add(m.x,m.y,70,'255,140,60',.6);
    else if(m.t===TYPES[6])add(m.x,m.y,60,'140,210,255',.6);
    else if(m.t===TYPES[7])add(m.x,m.y,80,'255,90,70',.6);
    else if(m.t===TYPES[8])add(m.x,m.y,80,'200,160,255',.7);
  }
  for(const p of projs)add(p.x,p.y,110*(p.sc||1),'180,220,255',.9);
  for(const f of fx)add(f.x,f.y,f.r*1.4,hexRgb(f.col),Math.max(0,1-f.t/f.max));
  for(const b of beams)add(b.x,b.y,200,'255,220,140',1-b.t/b.max);
  for(const it of items)it.k==='g'?add(it.x,it.y,70,'255,235,170',.8):add(it.x,it.y,34,it.k==='c'?'255,210,90':'120,230,245',.6);
  return out;
}
function drawLighting(){
  const L=daylight(),dark=1-L,a=.74*Math.pow(dark,1.15),ls=collectLights();
  if(a>.01){
    const w=Math.ceil(VW/2),h=Math.ceil(VH/2);
    if(lm.width!==w||lm.height!==h){lm.width=w;lm.height=h}
    lctx.globalCompositeOperation='source-over';lctx.clearRect(0,0,w,h);
    lctx.fillStyle='rgba(8,16,42,'+a+')';lctx.fillRect(0,0,w,h);
    lctx.globalCompositeOperation='destination-out';
    for(const l of ls){
      const x=l[0]/2,y=l[1]/2,r=l[2]/2,g=lctx.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,'rgba(0,0,0,'+Math.min(1,l[4])+')');g.addColorStop(.55,'rgba(0,0,0,'+(l[4]*.4)+')');g.addColorStop(1,'rgba(0,0,0,0)');
      lctx.fillStyle=g;lctx.fillRect(x-r,y-r,r*2,r*2);
    }
    ctx.drawImage(lm,0,0,w,h,0,0,VW,VH);
  }
  const warm=Math.max(0,1-Math.abs(L-.5)*3.2)*.2;
  if(warm>.01){ctx.fillStyle='rgba(255,120,50,'+warm+')';ctx.fillRect(0,0,VW,VH)}
  ctx.save();ctx.globalCompositeOperation='lighter';const k=.3+.7*dark;
  for(const l of ls){
    const g=ctx.createRadialGradient(l[0],l[1],0,l[0],l[1],l[2]);
    g.addColorStop(0,'rgba('+l[3]+','+(.28*l[4]*k)+')');g.addColorStop(1,'rgba('+l[3]+',0)');
    ctx.fillStyle=g;ctx.fillRect(l[0]-l[2],l[1]-l[2],l[2]*2,l[2]*2);
  }
  ctx.restore();
}
function drawMotes(){
  const dark=1-daylight();ctx.save();ctx.globalCompositeOperation='lighter';
  for(const m of motes){
    const sx=((m.x*VW-cam.x*.35+Math.sin(time*m.sp+m.ph)*18)%VW+VW)%VW,sy=((m.y*VH-cam.y*.35+Math.cos(time*m.sp*.8+m.ph)*14)%VH+VH)%VH;
    const al=(.12+.75*dark)*(.5+.5*Math.sin(time*2+m.ph));
    const g=ctx.createRadialGradient(sx,sy,0,sx,sy,7);
    g.addColorStop(0,'rgba(220,245,140,'+al+')');g.addColorStop(1,'rgba(220,245,140,0)');
    ctx.fillStyle=g;ctx.fillRect(sx-7,sy-7,14,14);
  }
  ctx.restore();
}
function drawVitals(){
  const f=P.hp/maxHp();
  if(f<.35&&P.dead<=0){
    const a=(.35-f)/.35*(.35+.15*Math.sin(time*6));
    const g=ctx.createRadialGradient(VW/2,VH/2,Math.min(VW,VH)*.35,VW/2,VH/2,Math.max(VW,VH)*.7);
    g.addColorStop(0,'rgba(160,20,15,0)');g.addColorStop(1,'rgba(160,20,15,'+a+')');
    ctx.fillStyle=g;ctx.fillRect(0,0,VW,VH);
  }
}
/* v5_393 HUB NPCs AS VRM AVATARS: the Gatekeeper (QNPC 'ren'), the Smith (QNPC 'hua') and the Potion Merchant are drawn with the players' VRM bodies in their own
   simple outfits (web/NPC_*.vrm, made by tools/make_npc_outfits.py; model keys npc* in web/vrm3d.js). Each one is a normal player rig (AL3D.makePlayer) that stands still
   and plays the idle clips of web/anim3d.js; it turns to face you while you are near and talks (Idle_Talking_Loop) when you stand right next to it.
   The Gatekeeper and the Smith change name per world (qBase), so their body follows the name: NPC_FEM lists the female names (He / She outfit).
   Rig class bits = 7 (no class): setSkin loads no player model, no class extras (wisps, sparks, wolf), and anim3d uses the default class moves. */
const NPC_FEM=new Set(['Hua','Kessa','Lyra','Coralie','Sylva','Aela','Isolde','Ilys','Nyx','Mei','Ibra','Vey','Ashka']);
const npcFem=n=>NPC_FEM.has(String(n||'').split(' ').pop());
const NPC3=[
  {k:'ren',get x(){return QNPC[0].x},get y(){return QNPC[0].y},yaw:Math.PI/2,get key(){return npcFem(QNPC[0].n)?'npcGateShe':'npcGateHe'},rest:'fold',skin:1},   /* faces away from the gate, arms folded */
  {k:'hua',get x(){return QNPC[1].x},get y(){return QNPC[1].y},yaw:Math.PI,get key(){return npcFem(QNPC[1].n)?'npcSmithShe':'npcSmithHe'},rest:null,skin:2},     /* faces the plaza, beside the anvil */
  {k:'shop',get x(){return NPC.x},get y(){return NPC.y+21},yaw:-Math.PI/2,key:'npcMerchHe',rest:null,skin:0}];                                             /* behind the counter, facing the customers */
function npc3(time){
  if(!window.VRM3D)return;
  if(!T3.npc){T3.npc=NPC3.map((d,i)=>{const R=AL3D.makePlayer((7<<21)|(d.skin&63));R.root.visible=false;T3.sc.add(R.root);
    return {d,R,yw:d.yaw,emId:0,emN:'',P:{mvAmt:0,anim:0,swing:0,cast:0,wlv:0,alv:0,ft:0,hurt:0,bfT:0,sh:0,dead:0,dg:0,emo:null}}})}
  const town=Math.abs(P.x-C)<TOWN+1300&&Math.abs(P.y-C)<TOWN+1300;   /* the hub stands in every world: drawn while it can be on screen (not only while you are inside it) */
  for(const o of T3.npc){
    const d=o.d,R=o.R,g=R.root;
    if(!town){if(g.visible)g.visible=false;continue}
    const key=d.key;if(R.npcKey!==key){R.npcKey=key;VRM3D.sync(R,key)}
    const gy=gh3(d.x,d.y);g.position.set(d.x-C,gy,d.y-C);
    T3.sph.center.set(d.x-C,gy+30,d.y-C);T3.sph.radius=70;const inV=T3.frus.intersectsSphere(T3.sph);if(g.visible!==inV)g.visible=inV;
    if(!inV)continue;
    /* turn: toward you while you are within 260, else back to its own direction (slow, ~0.5 s) */
    const pd=dist(P.x,P.y,d.x,d.y),near=pd<260&&!(P.dead>0),tg=near?Math.atan2(P.y-d.y,P.x-d.x):d.yaw;
    let da=tg-o.yw;da=Math.atan2(Math.sin(da),Math.cos(da));o.yw+=da*Math.min(1,(R.dtA||.016)*5);g.rotation.y=Math.PI/2-o.yw;
    /* loop: talks when you stand next to it, otherwise its resting loop (or the plain idle with the occasional fidget) */
    const want=pd<150?'talk':(d.rest||'');
    if(want!==o.emN){o.emN=want;o.P.emo={n:want||null,id:++o.emId}}
    AL3D.animPlayer(R,o.P,time,0);
  }
}
/* v5_275 SMOOTH TURNING: the character (yours and other players') turns toward its facing over ~0.15 s by the shortest way round instead of snapping. Only the 3D model is smoothed; P.face (aiming, attacks) stays instant. */
function smoothYaw(o,tg){const now=performance.now(),dt=Math.min(.1,Math.max(0,(now-(o._yt||now))/1000));o._yt=now;
  if(o._yw===undefined||!isFinite(o._yw)){o._yw=tg;return tg}
  let da=tg-o._yw;da=Math.atan2(Math.sin(da),Math.cos(da));
  o._yw+=da*(1-Math.exp(-dt*18));return o._yw}
