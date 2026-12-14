import numpy as np,json,base64,struct,sys
from rig import names,par,piv,B
S=20.0;Q=768.0
D=np.load('dec9000.npz');P=D['V'];T=D['F'];col=np.load('dec9000_col.npy');K=np.load('skin.npz');bi=K['bi'];bw=K['bw']
P=P*S;pv=piv*S;off=-P[:,1].min();P[:,1]+=off;pv[:,1]+=off
# drop unused vertices, make faces consistently oriented outward (marching cubes output can be flipped): check by signed volume
a,b,c=P[T[:,0]],P[T[:,1]],P[T[:,2]];vol=np.einsum('ij,ij->i',a,np.cross(b,c)).sum()/6
if vol<0:T=T[:,[0,2,1]];print('flipped winding')
col=np.clip(col*1.14+4,0,255).astype(np.uint8)
assert abs(P).max()*Q<32000,abs(P).max()
qp=np.round(P*Q).astype(np.int16)
w8=np.round(bw*255).astype(np.int32);w8[:,0]+=255-w8.sum(1);w8=np.clip(w8,0,255).astype(np.uint8)
blob=struct.pack('<HH',len(P),len(T))+qp.tobytes()+col.tobytes()+bi.astype(np.uint8).tobytes()+w8[:,:3].tobytes()+T.astype(np.uint16).tobytes()
b64=base64.b64encode(blob).decode()
sk=[[names[i],par[i],[round(float(x),3) for x in pv[i]]] for i in range(len(names))]
print('verts',len(P),'tris',len(T),'blob',len(blob),'b64',len(b64),'bbox',P.min(0).round(1),P.max(0).round(1))
open('wolf_data.js','w').write('const WLF_SK='+json.dumps(sk,separators=(',',':'))+';\nconst WLF_B64=\''+b64+'\';\n')
