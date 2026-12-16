/* smoke test for the tiger in web/pets3d.js: decodes the embedded model, builds the rig with a tiny THREE stand-in, runs the animation and checks for NaN / bad indices.
   usage: node tools/test_tiger3d.js */
const fs=require('fs'),vm=require('vm');
const code=fs.readFileSync(__dirname+'/../web/pets3d.js','utf8');
class V3{constructor(){this.x=0;this.y=0;this.z=0}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}setScalar(s){this.x=this.y=this.z=s;return this}copy(o){return this.set(o.x,o.y,o.z)}}
class E extends V3{set(x,y,z){this.x=x;this.y=y;this.z=z;return this}}
class O3{constructor(){this.position=new V3();this.rotation=new E();this.scale=new V3().setScalar(1);this.children=[];this.visible=true;this.center=new V3();this.name=''}add(c){this.children.push(c);c.parent=this;return this}remove(){}updateMatrixWorld(){}traverse(f){f(this);this.children.forEach(c=>c.traverse(f))}}
class BA{constructor(a,n){this.array=a;this.itemSize=n;this.count=a.length/n}}
const mats=[];
class Mat{constructor(o){Object.assign(this,o||{});this.color={set(){return this},setHSL(){return this},lerp(){return this},copy(){return this}};this.disposed=false;mats.push(this)}dispose(){this.disposed=true}}
class Geo{constructor(){this.attributes={};this.groups=[];this.index=null}setAttribute(k,a){this.attributes[k]=a}setIndex(a){this.index=a}addGroup(s,c,m){this.groups.push({start:s,count:c,materialIndex:m})}computeVertexNormals(){const p=this.attributes.position.array,n=new Float32Array(p.length);for(let i=0;i<n.length;i+=3)n[i+1]=1;this.attributes.normal=new BA(n,3)}dispose(){}translate(){return this}rotateX(){return this}rotateY(){return this}rotateZ(){return this}scale(){return this}}
const gens=['SphereGeometry','ConeGeometry','CylinderGeometry','TorusGeometry','RingGeometry','CircleGeometry','OctahedronGeometry','BoxGeometry','ShapeGeometry','PlaneGeometry','TetrahedronGeometry','IcosahedronGeometry','LatheGeometry'];
const THREE={REVISION:'128',DoubleSide:2,AdditiveBlending:2,LinearFilter:1,Group:O3,Bone:class extends O3{},Object3D:O3,Mesh:class extends O3{constructor(g,m){super();this.geometry=g;this.material=m}},
  SkinnedMesh:class extends O3{constructor(g,m){super();this.geometry=g;this.material=m}bind(s){this.skeleton=s}},Skeleton:class{constructor(b){this.bones=b}},Sprite:class extends O3{constructor(m){super();this.material=m}},
  BufferGeometry:Geo,BufferAttribute:BA,Float32BufferAttribute:BA,Texture:class{constructor(i){this.image=i}dispose(){}},CanvasTexture:class{constructor(i){this.image=i}dispose(){}},Shape:class{moveTo(){}bezierCurveTo(){}lineTo(){}},
  Vector3:V3,Color:class{set(){return this}lerp(){return this}clone(){return this}getHex(){return 0}offsetHSL(){return this}setHSL(){return this}multiplyScalar(){return this}copy(){return this}},Path:class{}};
['MeshLambertMaterial','MeshPhongMaterial','MeshBasicMaterial','SpriteMaterial','LineBasicMaterial','MeshStandardMaterial'].forEach(k=>THREE[k]=Mat);
gens.forEach(k=>THREE[k]=class extends Geo{constructor(){super();this.attributes.position=new BA(new Float32Array(9),3);this.attributes.normal=new BA(new Float32Array(9),3)}});
const ctx=new Proxy({},{get:(t,k)=>k==='canvas'?{}:()=>({addColorStop(){}}),set:()=>true});
const win={console,atob:s=>Buffer.from(s,'base64').toString('binary'),Image:class{set src(v){this._s=v;if(this.onload)setTimeout(this.onload,0)}},document:{createElement:()=>({getContext:()=>ctx,width:0,height:0})},Math,Uint8Array,Uint16Array,Float32Array,DataView,Map,parseInt};
win.window=win;vm.createContext(win);vm.runInContext(code,win);
const P=win.PET3D;P.init(THREE,false);
const rig=P.make(4,3);
const bones=[];rig.root.traverse(o=>{if(o.constructor===THREE.Bone)bones.push(o)});
const sm=[];rig.root.traverse(o=>{if(o.constructor===THREE.SkinnedMesh)sm.push(o)});
if(sm.length!==1)throw new Error('expected 1 skinned mesh, got '+sm.length);
const g=sm[0].geometry,nv=g.attributes.position.count,si=g.attributes.skinIndex.array,idx=g.index.array;
console.log('bones',bones.length,'verts',nv,'tris',idx.length/3,'groups',g.groups.map(x=>x.count/3).join('+'),'materials',sm[0].material.length);
if(bones.length!==29)throw new Error('bones');
for(const i of idx)if(i>=nv)throw new Error('index out of range');
for(const b of si)if(b>=bones.length)throw new Error('bone id out of range');
const sw=g.attributes.skinWeight.array;for(let i=0;i<nv;i++){const s=sw[i*4]+sw[i*4+1]+sw[i*4+2]+sw[i*4+3];if(Math.abs(s-1)>.02)throw new Error('weights '+i+' '+s)}
const nr=g.attributes.normal.array;for(const v of nr)if(!Number.isFinite(v))throw new Error('normal NaN');
let n=0;for(let f=0;f<600;f++){const t=f/60,mv=f<200?0:f<400?1:.5,fight=f>450?1:0;rig.anim(t,mv,fight,f%90<5?t:undefined,f%2);
  for(const b of bones)for(const k of['x','y','z'])if(!Number.isFinite(b.rotation[k]))throw new Error('NaN rotation '+b.name);n++}
console.log('animated',n,'frames OK; h',rig.h.toFixed(1),'fr',rig.fr.toFixed(1),'back',rig.back.toFixed(1));
rig.dispose&&rig.dispose();console.log('materials disposed',mats.filter(m=>m.disposed).length+'/'+mats.length);
for(const c of [0,1,2,3,4,5,6]){const r=P.make(4,c);r.anim(1,0,0);r.dispose&&r.dispose()}console.log('all classes OK');
/* v5_547 the rider copies the tiger's body rhythm: rig.rm moves with the stride while walking and is still when standing */
{const r=P.make(4,3);if(!r.rm||!r.rmK)throw new Error('tiger has no rm');let mx=0,mn=9;for(let i=0;i<240;i++){r.anim(i/60,1,0,undefined,0);mx=Math.max(mx,r.rm.y);mn=Math.min(mn,r.rm.y)}
  if(!(mx>1.2&&mn<.3))throw new Error('walking bounce missing '+mn+' '+mx);r.anim(10,0,0,undefined,0);if(r.rm.y!==0||r.rm.p!==0)throw new Error('standing tiger should give the rider no rhythm');
  const w=P.make(5,3);if(!w.rm)throw new Error('wolf has no rm');console.log('rider rhythm OK: tiger bounce',mn.toFixed(2),'..',mx.toFixed(2),'model units, rmK',r.rmK)}
