import numpy as np,json,base64,struct,sys,time
sys.path.insert(0,'.')
from decim import decimate
bones=json.load(open('bones.json'));names=json.load(open('vg.json'))
pos=np.load('pos.npy');tris=np.load('tris.npy');tm=np.load('tm.npy');vcol=np.load('vcol.npy')
B=np.load('skinB.npy');W=np.load('skinW.npy')
S=6.5;CY=-2.8   # scale, forward-centre (blender y)
TARGET=int(sys.argv[1]) if len(sys.argv)>1 else 6500
# ---- reduced skeleton: name -> (source bones, pivot bone, parent reduced name)
R=[('body',['pelvis','spine_01','spine_02','spine_03'],'pelvis',None),
 ('n1',['neck_01'],'neck_01','body'),('n2',['neck_02'],'neck_02','n1'),('n3',['neck_03'],'neck_03','n2'),
 ('head',['head','eye_l','eye_r'],'head','n3'),('jaw',['jaw','tongue_01','tongue_02','tongue_03'],'jaw','head')]
for s in 'lr':
    R+= [('fu_'+s,['clavicle_'+s,'upperarm_'+s],'upperarm_'+s,'body'),('fl_'+s,['lowerarm_'+s],'lowerarm_'+s,'fu_'+s),('fh_'+s,['hand_'+s,'fingers_'+s],'hand_'+s,'fl_'+s),
      ('hu_'+s,['thigh_'+s],'thigh_'+s,'body'),('hl_'+s,['calf_'+s],'calf_'+s,'hu_'+s),('hf_'+s,['foot_'+s,'toes_'+s],'foot_'+s,'hl_'+s),
      ('wu_'+s,['wing_upper_'+s],'wing_upper_'+s,'body'),('wl_'+s,['wing_lower_'+s],'wing_lower_'+s,'wu_'+s),
      ('wt_'+s,['wing_thumb_'+s]+['wing_f%d_0%d_%s'%(i,j,s) for i in range(1,5) for j in range(1,4)],'wing_thumb_'+s,'wl_'+s)]
R+=[('t1',['tail_01','tail_02'],'tail_01','body'),('t2',['tail_03','tail_04'],'tail_03','t1'),('t3',['tail_05','tail_06'],'tail_05','t2'),('t4',['tail_07','tail_08'],'tail_07','t3'),('t5',['tail_09'],'tail_09','t4')]
rid={r[0]:i for i,r in enumerate(R)};o2r={}
for i,r in enumerate(R):
    for sname in r[1]:o2r[names.index(sname)]=i
assert all(b in o2r for b in range(len(names))),[names[b] for b in range(len(names)) if b not in o2r]
def g(p):return np.array([p[0],p[2],-(p[1]-CY)])*S      # blender -> game (forward +Z, up +Y)
piv=[g(bones[r[2]]['head']) for r in R]
# ---- per-vertex reduced weights (top 4)
nv=len(pos);RW=np.zeros((nv,len(R)),np.float32)
for k in range(4):
    for v in range(nv):
        if B[v,k]>=0:RW[v,o2r[B[v,k]]]+=W[v,k]
top=np.argsort(-RW,1)[:,:4];tw=np.take_along_axis(RW,top,1);tw/=np.maximum(tw.sum(1,keepdims=True),1e-9)
# ---- decimate
t=time.time();p2,T2,used,kf=decimate(pos,tris,TARGET);print('decimated',len(p2),len(T2),round(time.time()-t,1))
mat=tm[kf]
# group: wings (mat 2) last
order=np.argsort(mat==2,kind='stable');T2=T2[order];mat=mat[order];n_main=int((mat!=2).sum());n_wing=len(T2)-n_main
P=np.array([g(p) for p in p2]);col=vcol[used];bi=top[used];bw=tw[used]
# ---- quantise
q=np.round(P*256).astype(np.int16);assert abs(P*256).max()<32000
c8=np.clip(np.round(col*255),0,255).astype(np.uint8)
w8=np.round(bw*255).astype(np.int32);w8[:,0]+=255-w8.sum(1);w8=np.clip(w8,0,255).astype(np.uint8)
blob=struct.pack('<HHH',len(P),n_main,n_wing)+q.tobytes()+c8.tobytes()+bi.astype(np.uint8).tobytes()+w8.tobytes()+T2.astype(np.uint16).tobytes()
print('verts',len(P),'tris',n_main,'+',n_wing,'bytes',len(blob),'b64',len(base64.b64encode(blob)))
open('dragon.b64','w').write(base64.b64encode(blob).decode())
sk=[[r[0],(-1 if r[3] is None else rid[r[3]]),[round(float(x),3) for x in piv[i]]] for i,r in enumerate(R)]
json.dump(sk,open('dragon_bones.json','w'))
np.save('pk_P.npy',P);np.save('pk_T.npy',T2);np.save('pk_col.npy',col)
print(len(R),'bones;',json.dumps(sk)[:300])
print('bbox game',P.min(0).round(1),P.max(0).round(1))
