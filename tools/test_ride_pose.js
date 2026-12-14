// v5_547 VRM3D riding pose: legs open ~12.5 deg to each side, hips rock with the pet.   node tools/test_ride_pose.js
// uses the real ridePose() from web/vrm3d.js with a tiny but real quaternion / vector stand-in for three.js
const fs=require('fs'),vm=require('vm'),assert=require('assert');
class V3{constructor(x,y,z){this.x=x||0;this.y=y||0;this.z=z||0}set(x,y,z){this.x=x;this.y=y;this.z=z;return this}copy(o){return this.set(o.x,o.y,o.z)}
  applyQuaternion(q){const{x,y,z}=this,qx=q.x,qy=q.y,qz=q.z,qw=q.w,ix=qw*x+qy*z-qz*y,iy=qw*y+qz*x-qx*z,iz=qw*z+qx*y-qy*x,iw=-qx*x-qy*y-qz*z;
    return this.set(ix*qw+iw*-qx+iy*-qz-iz*-qy,iy*qw+iw*-qy+iz*-qx-ix*-qz,iz*qw+iw*-qz+ix*-qy-iy*-qx)}}
class Q{constructor(x,y,z,w){this.x=x||0;this.y=y||0;this.z=z||0;this.w=w===undefined?1:w}
  set(x,y,z,w){this.x=x;this.y=y;this.z=z;this.w=w;return this}copy(q){return this.set(q.x,q.y,q.z,q.w)}identity(){return this.set(0,0,0,1)}
  invert(){return this.set(-this.x,-this.y,-this.z,this.w)}
  multiplyQuaternions(a,b){return this.set(a.x*b.w+a.w*b.x+a.y*b.z-a.z*b.y,a.y*b.w+a.w*b.y+a.z*b.x-a.x*b.z,a.z*b.w+a.w*b.z+a.x*b.y-a.y*b.x,a.w*b.w-a.x*b.x-a.y*b.y-a.z*b.z)}
  multiply(q){return this.multiplyQuaternions(this,q)}premultiply(q){return this.multiplyQuaternions(q,this)}
  setFromAxisAngle(a,r){const s=Math.sin(r/2);return this.set(a.x*s,a.y*s,a.z*s,Math.cos(r/2))}
  setFromEuler(e){const c1=Math.cos(e.x/2),c2=Math.cos(e.y/2),c3=Math.cos(e.z/2),s1=Math.sin(e.x/2),s2=Math.sin(e.y/2),s3=Math.sin(e.z/2);   /* XYZ order */
    return this.set(s1*c2*c3+c1*s2*s3,c1*s2*c3-s1*c2*s3,c1*c2*s3+s1*s2*c3,c1*c2*c3-s1*s2*s3)}}
class E{set(x,y,z){this.x=x;this.y=y;this.z=z;return this}}
const TH={Quaternion:Q,Euler:E,Vector3:V3};
const win={THREE:TH,location:{search:''},console};win.window=win;vm.createContext(win);
vm.runInContext(fs.readFileSync(__dirname+'/../web/vrm3d.js','utf8'),win);win.VRM3D.init(TH);
const node=(parent,x,y,z)=>({parent,position:new V3(x,y,z),quaternion:new Q()});
function avatar(thigh){   /* thigh = local offset of the knee in the thigh frame: forward (sitting) or down (standing) */
  const root={parent:null},hips=node(root,0,1,0),B={hips,spine:node(hips,0,.1,0)};
  for(const [s,x] of [['left',.09],['right',-.09]]){B[s+'UpperLeg']=node(hips,x,-.05,0);B[s+'LowerLeg']=node(B[s+'UpperLeg'],...thigh)}
  return {root,bones:B};
}
const world=(b,root)=>{const q=new Q();for(let n=b;n&&n!==root;n=n.parent)q.premultiply(n.quaternion);return q};
const dir=(v,s)=>{const ul=v.bones[s+'UpperLeg'],ll=v.bones[s+'LowerLeg'];return new V3().copy(ll.position).applyQuaternion(world(ul,v.root))};
const deg=r=>r*180/Math.PI,side=d=>deg(Math.asin(d.x/Math.hypot(d.x,d.y,d.z)));   /* angle out of the vertical-forward plane (+ = toward +X) */
for(const [name,thigh] of [['sitting (thigh forward)',[0,0,.4]],['hanging (thigh down)',[0,-.4,0]],['thigh forward and down',[0,-.2,.35]]]){
  const v=avatar(thigh);v.root.parent=null;
  const b0={l:dir(v,'left'),r:dir(v,'right')};
  v.R={rideP:{k:1,y:0,p:0,r:0,w:0},rideOn:true};win.VRM3D._ridePose(v.R,v);
  const l=dir(v,'left'),r=dir(v,'right'),sl=side(l)-side(b0.l),sr=side(r)-side(b0.r);
  console.log(name+': left leg '+sl.toFixed(1)+' deg, right leg '+sr.toFixed(1)+' deg (toward +X / -X)');
  assert(Math.abs(sl-18)<.6&&Math.abs(sr+18)<.6,'each leg opens about 18 deg, outward');
  assert(Math.abs(Math.hypot(l.x,l.y,l.z)-.4)<1e-6||Math.abs(Math.hypot(l.x,l.y,l.z)-Math.hypot(...thigh))<1e-6,'thigh length kept');
}
{ // k = 0 (not mounted yet) changes nothing; k = .5 half of it
  const v=avatar([0,0,.4]);v.R={rideP:{k:0,y:0,p:0,r:0,w:0},rideOn:true};const b=dir(v,'left');win.VRM3D._ridePose(v.R,v);const a=dir(v,'left');assert(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<1e-9);
  const w=avatar([0,0,.4]);w.R={rideP:{k:.5,y:0,p:0,r:0,w:0},rideOn:true};win.VRM3D._ridePose(w.R,w);console.log('half eased in: left leg '+side(dir(w,'left')).toFixed(1)+' deg');assert(Math.abs(side(dir(w,'left'))-9)<.4)}
{ // the hips rock with the pet: pitch .1 nose down tips the hips about X by about .09 rad, the spine takes ~45% of it back; the legs keep their spread
  const v=avatar([0,0,.4]);v.R={rideP:{k:1,y:0,p:.1,r:.06,w:.04},rideOn:true};win.VRM3D._ridePose(v.R,v);
  const h=v.bones.hips.quaternion,ang=2*Math.acos(Math.min(1,Math.abs(h.w)));console.log('hips turn '+deg(ang).toFixed(1)+' deg for pet pitch 5.7 / roll 3.4 / yaw 2.3 deg');
  assert(ang>.05&&ang<.15,'hips rock about as much as the pet (x .9)');
  const sp=v.bones.spine.quaternion,sa=2*Math.acos(Math.min(1,Math.abs(sp.w)));assert(sa>.02&&sa<ang,'spine counter-rocks less than the hips');
  const w=world(v.bones.spine,v.root),net=2*Math.acos(Math.min(1,Math.abs(w.w)));console.log('spine in the avatar frame turns '+deg(net).toFixed(1)+' deg (hips + spine together: calmer upper body)');assert(net<ang)}
{ // moving: the upper body leans forward (head goes toward +Z), standing: no lean
  const v=avatar([0,0,.4]);v.bones.chest=node(v.bones.spine,0,.15,0);v.bones.head=node(v.bones.chest,0,.5,0);
  const head=()=>{const p=new V3(0,0,0);for(let n=v.bones.head;n&&n!==v.root;n=n.parent){p.applyQuaternion(n.quaternion);p.x+=n.position.x;p.y+=n.position.y;p.z+=n.position.z}return p};
  v.R={rideP:{k:1,y:0,p:0,r:0,w:0,l:0},rideOn:true};win.VRM3D._ridePose(v.R,v);const h0=head();
  const w=avatar([0,0,.4]);w.bones.chest=node(w.bones.spine,0,.15,0);w.bones.head=node(w.bones.chest,0,.5,0);
  w.R={rideP:{k:1,y:0,p:0,r:0,w:0,l:1},rideOn:true};win.VRM3D._ridePose(w.R,w);
  const hp=new V3(0,0,0);for(let n=w.bones.head;n&&n!==w.root;n=n.parent){hp.applyQuaternion(n.quaternion);hp.x+=n.position.x;hp.y+=n.position.y;hp.z+=n.position.z}
  console.log('moving: head moves forward '+(hp.z-h0.z).toFixed(3)+' (standing '+h0.z.toFixed(3)+')');assert(hp.z-h0.z>.05,'leans forward while moving')}
console.log('ride pose OK');
