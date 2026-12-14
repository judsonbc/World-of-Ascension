import numpy as np,time,sys
from decim import decimate
d=np.load('mc.npz');V=d['V'];F=d['F']
# drop floating islands: keep largest component + components touching it? keep only the largest
import scipy.sparse as sp,scipy.sparse.csgraph as cg
m=sp.coo_matrix((np.ones(len(F)*3),(np.r_[F[:,0],F[:,1],F[:,2]],np.r_[F[:,1],F[:,2],F[:,0]])),shape=(len(V),len(V)))
nc,lab=cg.connected_components(m,directed=False);big=np.bincount(lab).argmax();keep=lab==big
F=F[keep[F].all(1)];u=np.unique(F);rm=-np.ones(len(V),int);rm[u]=np.arange(len(u));V=V[u];F=rm[F];print('largest',len(V),len(F))
T=int(sys.argv[1]);t=time.time()
nv,nf,used,keepf=decimate(V,F,T,boundary_w=2.0)
print('decimated',len(nv),len(nf),'%.0fs'%(time.time()-t))
np.savez('dec%d.npz'%T,V=nv,F=nf)
