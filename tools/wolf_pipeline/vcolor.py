import numpy as np,sys
from scipy.spatial import cKDTree
d=np.load('raw.npz');inv=d['inv'];Q=np.load('Qb.npy');C=np.load('vcol.npy').astype(np.float32)
n=inv.max()+1;U=np.zeros((n,3));U[inv]=Q;Cu=np.zeros((n,3),np.float32);Cu[inv]=C
D=np.load(sys.argv[1]);V=D['V']
tr=cKDTree(U);dist,ix=tr.query(V,k=10)
w=1/(dist+0.01);w/=w.sum(1,keepdims=True)
col=(Cu[ix]*w[...,None]).sum(1)
np.save(sys.argv[1].replace('.npz','_col.npy'),col.astype(np.float32));print(col.mean(0),dist.mean())
