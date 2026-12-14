import re
path='/home/claude/game/web/pets3d.js'
src=open(path,encoding='utf8').read()
data=open('wolf_data.js').read()
GEO='''/* v5_550 WOLF = a real 3D wolf model (midium-poly-wolf-animal, a 93 MB GLB with a 335,000 triangle fur-shell mesh and 8K / 4K textures), done the same way as the tiger, dragon, phoenix and fairy: ONE skinned mesh with 9,000 triangles, 4,502 vertices, 29 bones,
   the colours baked into vertex colours (no texture file at all, like the dragon). The source is rigid and has no skeleton, so the rig was built by hand: the mesh is rebuilt as a clean solid from silhouettes (the fur shells are hollow), decimated, the 29 tiger-style bones are placed on it
   and the skin weights come from the distance to each bone. Animation is code, like the tiger (the same bone names): legs walk in diagonal pairs, the spine ripples, the head bobs, the tail sways along its 4 bones, ears twitch, the jaw snaps at each bite, the head dips and lunges, the front legs brace while fighting.
   Model space = game space: +Z forward, +Y up, left = +X, paws on y = 0, 29 units tall (ears), 46 long. Bone table: [name, parent index, [rest pivot x, y, z]]. Blob (little endian): u16 vertices, u16 triangles | int16 xyz /768 | u8 rgb | 4 bone ids u8 | 3 weights u8 (4th = 255 - sum) | u16 indices.
   Rebuild the data with tools/wolf_pipeline/ (README.txt there). Tune the gait in anim of mkWolf (om = steps speed, k = leg swing). */
'''
GEOFN='''function wlfGeo(){
  if(GC.wlf)return GC.wlf;
  const bin=atob(WLF_B64),u8=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i);
  const dv=new DataView(u8.buffer),nv=dv.getUint16(0,true),nt=dv.getUint16(2,true);let o=4;
  const pos=new Float32Array(nv*3),col=new Float32Array(nv*3),si=new Uint16Array(nv*4),sw=new Float32Array(nv*4),idx=new Uint16Array(nt*3);
  for(let i=0;i<nv*3;i++)pos[i]=dv.getInt16(o+i*2,true)/768;o+=nv*6;
  for(let i=0;i<nv*3;i++)col[i]=u8[o+i]/255;o+=nv*3;
  for(let i=0;i<nv*4;i++)si[i]=u8[o+i];o+=nv*4;
  for(let i=0;i<nv;i++){const a=u8[o+i*3],b=u8[o+i*3+1],c=u8[o+i*3+2];sw[i*4]=a/255;sw[i*4+1]=b/255;sw[i*4+2]=c/255;sw[i*4+3]=Math.max(0,255-a-b-c)/255}o+=nv*3;
  for(let i=0;i<idx.length;i++)idx[i]=dv.getUint16(o+i*2,true);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('color',new T.BufferAttribute(col,3));
  g.setAttribute('skinIndex',new T.BufferAttribute(si,4));g.setAttribute('skinWeight',new T.BufferAttribute(sw,4));
  g.setIndex(new T.BufferAttribute(idx,1));g.computeVertexNormals();
  return GC.wlf=g;
}
'''
MK='''function mkWolf(B){
  const old=(parseInt(T.REVISION,10)||0)<129,body=G(B,[0,0,0]);
  /* colours live in the vertex colours; a little self-light keeps the fur rich in the shade / at night */
  const mat=phg(0xffffff,{vertexColors:true,shininess:8,specular:0x161412,emissive:0x2a2420});
  if(old)mat.skinning=true;
  const mesh=new T.SkinnedMesh(wlfGeo(),mat);mesh.frustumCulled=false;body.add(mesh);
  const bo=WLF_SK.map(b=>{const o=new T.Bone();o.name=b[0];return o}),I={};
  WLF_SK.forEach((b,i)=>{I[b[0]]=bo[i];const q=b[1]<0?[0,0,0]:WLF_SK[b[1]][2];bo[i].position.set(b[2][0]-q[0],b[2][1]-q[1],b[2][2]-q[2]);(b[1]<0?mesh:bo[b[1]]).add(bo[i])});
  body.updateMatrixWorld(true);mesh.bind(new T.Skeleton(bo));
  const bx0=bo[0].position.x,by0=bo[0].position.y,bz0=bo[0].position.z,PI=Math.PI;
  /* legs: 0 front left, 1 front right, 2 hind left, 3 hind right; diagonal pairs walk together (0 + 3, 1 + 2) */
  const LG=[['l',1],['r',1],['l',0],['r',0]].map(([s,f],i)=>({sg:i===0||i===3?1:-1,f:f,cl:I['cl_'+s],ua:I['ua_'+s],fo:I['fa_'+s],hd:I['hd_'+s],th:I['th_'+s],ca:I['ca_'+s],hl:I['hl_'+s],ft:I['ft_'+s]}));
  const TL=[I.tl0,I.tl1,I.tl2,I.tl3],RM={y:0,p:0,r:0,w:0};   /* v5_547 RM = the body rhythm the RIDER copies (read through rig.rm): y = bounce (model units), p = nose down (rad), r = roll, w = yaw */
  const KL=.72;   /* v5_550 leg swing (the wolf's legs are long and its fur body is bulky: less swing than the tiger) */
  return{fr:17,hh:29,bk:25,rm:RM,anim(t,mv,fight,fa){
    const m=Math.min(1,mv),ph=t*9,sp=Math.sin(ph),F=fa.f,A=fa.a;
    for(let i=0;i<4;i++){const L=LG[i],phi=ph+(L.sg>0?0:PI),sw=Math.sin(phi),lift=Math.max(0,-Math.cos(phi))*m;
      if(L.f){let ua=sw*.5*m*KL,fo=lift*KL;if(i===(fa.n&1)){ua-=A*.9;fo+=A*.15}ua-=F*.08;      /* FIGHT: the front leg braces, the head does the biting */
        L.cl.rotation.x=sw*.32*m*KL;L.ua.rotation.x=ua;L.fo.rotation.x=fo;L.hd.rotation.x=-(ua+fo)*.55}
      else{const th=sw*.5*m*KL,ca=lift*.62*KL,hl=-lift*.28*KL;L.th.rotation.x=th;L.ca.rotation.x=ca;L.hl.rotation.x=hl;L.ft.rotation.x=-(th+ca+hl)*.5}}
    /* body: bounce on every footfall (BOB 2.2), sway (.5), forward lean (.08), nose up / down rock (.06), roll (.06), hip / shoulder yaw (.04); the spine ripples from shoulders to hips, the head and neck bob against it. Eased in and out with m. */
    const wb=Math.sin(t*1.8),ws=Math.sin(ph+.8);
    bo[0].position.set(bx0+Math.sin(ph)*.5*m,by0+Math.abs(sp)*2.2*m+wb*.15+Math.sin(t*1.1)*.25*m,bz0);
    bo[0].rotation.set(m*.08+sp*.06*m+wb*.01,Math.sin(ph)*.04*m,Math.sin(ph+.6)*.06*m);
    RM.y=Math.abs(sp)*2.2*m;RM.p=m*.08+sp*.06*m;RM.r=Math.sin(ph+.6)*.06*m;RM.w=Math.sin(ph)*.04*m;
    I.spine.rotation.set(Math.sin(ph+.4)*.03*m,sp*.1*m,Math.sin(ph+1.0)*.03*m);
    I.spine1.rotation.set(wb*.012+Math.sin(ph+1.0)*.04*m,-sp*.09*m,Math.sin(ph+1.6)*.035*m);
    I.spine2.rotation.set(-A*.1+Math.sin(ph+1.6)*.05*m,sp*.07*m,Math.sin(ph+2.2)*.03*m);
    I.neck.rotation.set(F*.1+ws*.09*m,-sp*.1*m,Math.sin(ph+2.4)*.03*m);
    I.head.rotation.set(Math.sin(t*1.4)*.05+A*.42-F*.05-ws*.07*m,Math.sin(t*.9)*.18*(1-F*.7),0);   /* head snaps down in a bite */
    I.jaw.rotation.x=A*.5+F*.08;                                                          /* mouth opens at each bite */
    I.ear_l.rotation.set(F*.3,0,Math.sin(t*3.1)*.06);I.ear_r.rotation.set(F*.3,0,-Math.sin(t*3.1+1)*.06);   /* ears back while fighting */
    for(let k=0;k<4;k++)TL[k].rotation.set(-.05*m+(k===0?.12:0)-F*.08,Math.sin(t*2.1-k*.9)*(.16+.09*k)*(1+F*.6+m*.5),0);   /* tail sways along its bones */
  }};
}
'''
a=src.index('function mkWolf(B){');b=src.index('const BUILD=')
src=src[:a]+GEO+data+GEOFN+MK+src[b:]
# remove the old wolf fur texture (only the old wolf used it)
t0=src.index('function texWolf(){');t1=src.index('function texChicken(){')
assert 'texWolf()' not in src[t1:]
src=src[:t0]+src[t1:]
open(path,'w',encoding='utf8').write(src);print(len(src))
