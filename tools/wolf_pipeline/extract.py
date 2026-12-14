import struct,json,numpy as np
f=open('../source/kiu_1015162433_texture.glb','rb');f.read(12)
cl,ct=struct.unpack('<II',f.read(8));j=json.loads(f.read(cl));bl,bt=struct.unpack('<II',f.read(8));o=f.tell()
bin_=np.memmap('../source/kiu_1015162433_texture.glb',dtype=np.uint8,mode='r',offset=o,shape=(bl,))
def acc(i,dt,n):
    a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']];s=bv['byteOffset']+a.get('byteOffset',0)
    return np.frombuffer(bin_[s:s+a['count']*n*np.dtype(dt).itemsize],dtype=dt).reshape(a['count'],n) if n>1 else np.frombuffer(bin_[s:s+a['count']*np.dtype(dt).itemsize],dtype=dt)
P=acc(0,'<f4',3).copy();UV=acc(1,'<f4',2).copy();N=acc(2,'<f4',3).copy();I=acc(3,'<u4',1).copy().reshape(-1,3)
print(P.shape,I.shape,P.min(0),P.max(0))
# weld by position
q=np.round(P*20000).astype(np.int64);_,inv=np.unique(q,axis=0,return_inverse=True);inv=inv.ravel()
print('unique pos',inv.max()+1)
np.savez('raw.npz',P=P,UV=UV,N=N,I=I,inv=inv)
