import json
sk=open('fairy_bones.json').read().strip()
b64=open('fairy.b64').read().strip();tb=open('fairy_tb.b64').read().strip();tw=open('fairy_tw.b64').read().strip();td=open('fairy_td.b64').read().strip()
code=r'''/* v5_539 FAIRY = the "low polygon fairy" model recoloured pink (pink gradient, slimmer body; was a green leaf dress, dragonfly wings, wand) shrunk for the game: the source (low-polygon-fairy-model.zip) is 56 MB (13 MB Collada with 16.7k triangles, 121 bones and
   159 animation channels + three 4096 px PNG textures, 43 MB). Here: ONE skinned mesh in 4 groups (2,400 body + 899 hair / leaf skirt + 160 wand + 312 wing membranes = 3,771 triangles, 2,676 vertices) with 50 bones
   (fingers, face and the skirt / hair chains merged) and three small WebP textures (body 384 px, hair / leaves / wings 384 px with alpha, wand 64 px). About 125 KB of data (170 KB as text) inside this file.
   The animation clips of the source are NOT used: the bones are moved by code below (like the phoenix): wings beat with lag along their ribs, arms hang with the wand held forward, hair / skirt leaves sway, legs trail.
   Rebuild the data with tools/fairy_pipeline/ (parse the DAE -> reduce bones -> decimate -> pack). Model space = game space: +Z forward, +Y up, left = +X, feet on y = 0, 35 units tall.
   Bone table: [name, parent index, [rest pivot x, y, z]]. Blob (little endian): u16 vertices, u16 x4 triangles per group (body, hair + leaves, wand, wings) | int16 xyz /768 | uint16 u v /65535 | 4 bone ids u8 | 3 weights u8 (4th = 255 - sum) | u16 indices. */
const FRY_SK=%(sk)s;
const FRY_B64='%(b64)s';
const FRY_TB='%(tb)s';
const FRY_TW='%(tw)s';
const FRY_TD='%(td)s';
function fryGeo(){
  if(GC.fry)return GC.fry;
  const bin=atob(FRY_B64),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const dv=new DataView(u8.buffer),nv=dv.getUint16(0,true),cn=[2,4,6,8].map(k=>dv.getUint16(k,true)),nt=cn[0]+cn[1]+cn[2]+cn[3];let o=10;
  const pos=new Float32Array(nv*3),uv=new Float32Array(nv*2),si=new Uint16Array(nv*4),sw=new Float32Array(nv*4),idx=new Uint16Array(nt*3);
  for(let i=0;i<nv*3;i++)pos[i]=dv.getInt16(o+i*2,true)/768;o+=nv*6;
  for(let i=0;i<nv*2;i++)uv[i]=dv.getUint16(o+i*2,true)/65535;o+=nv*4;
  for(let i=0;i<nv*4;i++)si[i]=u8[o+i];o+=nv*4;
  for(let i=0;i<nv;i++){const a=u8[o+i*3],b=u8[o+i*3+1],c=u8[o+i*3+2];sw[i*4]=a/255;sw[i*4+1]=b/255;sw[i*4+2]=c/255;sw[i*4+3]=Math.max(0,255-a-b-c)/255}o+=nv*3;
  for(let i=0;i<idx.length;i++)idx[i]=dv.getUint16(o+i*2,true);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));
  g.setAttribute('skinIndex',new T.BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4));
  g.setIndex(new T.BufferAttribute(idx,1));let s=0;cn.forEach((c,i)=>{g.addGroup(s*3,c*3,i);s+=c});
  /* PINK GRADIENT: vertex colours by height, deep rose at the feet -> pale pink at the head (multiplies the pink textures) */
  {const cl=new Float32Array(nv*3);for(let i=0;i<nv;i++){const u=Math.min(1,Math.max(0,pos[i*3+1]/34));cl[i*3]=1;cl[i*3+1]=.5+.4*u;cl[i*3+2]=.72+.24*u}g.setAttribute('color',new T.BufferAttribute(cl,3))}
  g.computeVertexNormals();
  /* texture seams split vertices: average the normals of vertices that share a position so the shading has no seam lines */
  {const nr=g.attributes.normal.array,mp=new Map();
   for(let i=0;i<nv;i++){const k=Math.round(pos[i*3]*768)+','+Math.round(pos[i*3+1]*768)+','+Math.round(pos[i*3+2]*768),a=mp.get(k);if(a)a.push(i);else mp.set(k,[i])}
   for(const l of mp.values())if(l.length>1){let x=0,y=0,z=0;for(const i of l){x+=nr[i*3];y+=nr[i*3+1];z+=nr[i*3+2]}const n=Math.hypot(x,y,z)||1;for(const i of l){nr[i*3]=x/n;nr[i*3+1]=y/n;nr[i*3+2]=z/n}}}
  return GC.fry=g;
}
function mkFairy(B){
  const HOVER=5,old=(parseInt(T.REVISION,10)||0)<129,tb=phxTex('fryB',FRY_TB),tw=phxTex('fryW',FRY_TW),td=phxTex('fryD',FRY_TD);
  const body=G(B,[0,HOVER,0]);
  /* body: opaque; hair + leaf skirt: cut-out (alphaTest); wand: opaque; wing membranes: see-through. All lit on both sides plus a little self-light from the texture so the greens stay rich in the shade. */
  const mk=(m,o)=>lam(0xffffff,Object.assign({map:m,vertexColors:true,side:T.DoubleSide,emissive:0x555555,emissiveMap:m},o||{})),
    mats=[mk(tb),mk(tw,{alphaTest:.5}),mk(td),mk(tw,{transparent:true,alphaTest:.03,depthWrite:false,emissive:0x707070})];
  if(old)mats.forEach(m=>{m.skinning=true});
  const mesh=new T.SkinnedMesh(fryGeo(),mats);mesh.frustumCulled=false;body.add(mesh);
  const bo=FRY_SK.map(b=>{const o=new T.Bone();o.name=b[0];return o}),I={};
  FRY_SK.forEach((b,i)=>{I[b[0]]=bo[i];const q=b[1]<0?[0,0,0]:FRY_SK[b[1]][2];bo[i].position.set(b[2][0]-q[0],b[2][1]-q[1],b[2][2]-q[2]);(b[1]<0?mesh:bo[b[1]]).add(bo[i])});
  body.updateMatrixWorld(true);const skel=new T.Skeleton(bo);mesh.bind(skel);
  /* the wand star: a glowing octahedron + halo on the wand tip (child of the right hand, so it follows the arm) */
  const star=A(I.hand_r,'oct',glow(0xffee70,.95),[-3.92,.32,7.62],1.7);A(I.hand_r,'sph',glow(0xffee70,.28),[-3.92,.32,7.62],5);
  const dust=glow(0xffe9fb,.85),dust2=glow(0xbfefff,.8),sp=[];for(let i=0;i<9;i++)sp.push(A(B,'sphL',i%%2?dust:dust2,[0,0,0],1.2));
  const SD=[['l',1],['r',-1]];
  return{fr:15,hh:42,bk:22,k:.8,anim(t,mv,fight,fa){
    const om=21,f=Math.sin(t*om),m=Math.min(1,mv*1.4),ff=fa.f,a=fa.a;
    body.position.y=HOVER+Math.sin(t*2.3)*1.4+mv*.7;body.rotation.x=.12*m+Math.sin(t*1.6)*.03+a*.1;body.rotation.z=Math.sin(t*1.4)*.04;
    for(const [s,sg] of SD){
      /* WINGS: upper (uw) and lower (lw) pair; the root bone carries the beat, every rib further out lags behind and bends a little. Left wing is at +X and lifts with +rotation.z. FIGHT: the wings beat wider */
      const amp=.34+ff*.12+a*.1;
      I['uw_'+s+'0'].rotation.set(0,sg*f*.06,sg*(.1+f*amp));
      I['uw_'+s+'1'].rotation.set(0,0,sg*(Math.sin(t*om-.5)*.12*(1+ff*.5)-.04));I['uw_'+s+'2'].rotation.set(0,0,sg*Math.sin(t*om-1)*.16*(1+ff*.5));
      I['lw_'+s+'0'].rotation.set(0,sg*Math.sin(t*om+.4)*.06,sg*(-.05+Math.sin(t*om+.4)*amp*.9));
      I['lw_'+s+'1'].rotation.set(0,0,sg*Math.sin(t*om-.1)*.13);I['lw_'+s+'2'].rotation.set(0,0,sg*Math.sin(t*om-.7)*.16);
      /* legs trail behind the hovering body, one knee bent a little more */
      const lp=sg*1.1,lg=s==='l'?.12:.3;
      I['th_'+s].rotation.set(lg+m*.25+Math.sin(t*2.1+lp)*.05,0,sg*-.03);I['ca_'+s].rotation.set(.45+m*.2+Math.sin(t*2.3+lp)*.06,0,0);I['ft_'+s].rotation.set(.55,0,0);
      /* leaf skirt (sk, on the thighs) and back leaves (bk): flutter, and stream back when it moves */
      for(let k=0;k<3;k++){
        I['sk_'+s+k].rotation.set(Math.sin(t*2.4+k*.7+lp)*.05+m*.12,0,sg*(Math.sin(t*1.9+k*.8+lp)*.04));
        I['bk_'+s+k].rotation.set(Math.sin(t*2.2-k*.6+lp)*.07+m*.22+ff*.05,0,sg*Math.sin(t*1.7-k*.7+lp)*.05)}
      I['clav_'+s].rotation.set(0,0,sg*-.02+0)}
    /* arms: the left hangs relaxed; the right holds the wand out in front, the star pulses; FIGHT: the wand swings forward and the star flares at each attack */
    I.arm_l.rotation.set(-.15+Math.sin(t*1.8)*.04,0,-1.2);I.fore_l.rotation.set(0,-.5+Math.sin(t*2)*.05,0);I.hand_l.rotation.set(0,0,0);
    I.arm_r.rotation.set(-.5+Math.sin(t*2.6)*.07-a*1.1,0,1.15);I.fore_r.rotation.set(0,.85+Math.sin(t*2.6+.6)*.08-a*.25,0);I.hand_r.rotation.set(0,0,0);
    star.scale.setScalar(1.7+Math.sin(t*6)*.28+a*2.2+ff*.3);star.rotation.y=t*2;
    /* head looks around, the neck breathes; ponytail and hair strands sway */
    I.neck.rotation.set(Math.sin(t*1.9)*.02+a*.05,Math.sin(t*1.1)*.05,0);I.head.rotation.set(Math.sin(t*1.7)*.04+a*.12,Math.sin(t*1.1)*.1,Math.sin(t*1.5)*.04);
    for(let k=0;k<4;k++)I['pa'+k].rotation.set(Math.sin(t*2.6-k*.5)*.1+m*.18,Math.sin(t*1.9-k*.6)*.12,Math.sin(t*1.5-k*.5)*.06);
    for(let k=0;k<3;k++)I['pb'+k].rotation.set(Math.sin(t*2.3-k*.6+1)*.09+m*.15,Math.sin(t*1.7-k*.5+1)*.1,0);
    sp.forEach((q,i)=>{const k=((t*.35+i*.11)%%1),aa=i*2.1+t*.9;q.position.set(Math.cos(aa)*(9+k*8),HOVER+k*30+Math.sin(t+i)*2,Math.sin(aa)*(9+k*8)-2);q.scale.setScalar(1.7*(1-k)+.2)});
  }};
}
'''%dict(sk=sk,b64=b64,tb=tb,tw=tw,td=td)
open('fairy_block.js','w').write(code)
print(len(code))
