import numpy as np,pickle,sys,time
from decim import decimate
from skel import *
TARGET={0:2400,1:600,2:160,3:700}
if len(sys.argv)>1:TARGET={0:int(sys.argv[1]),1:int(sys.argv[2]),2:int(sys.argv[3]),3:int(sys.argv[4])}
P=d['P'];UV=d['UV'];C=d['C'];mats=d['mats'];vl=d['vl']
Pm=P@BSM[:3,:3].T+BSM[:3,3]
Pg=game(Pm)
# per original vertex: reduced bone weights
nv0=len(P);R=len(G);RW=np.zeros((nv0,R))
for v,l in enumerate(vl):
    for j,w in l:RW[v,j2r[J[j]]]+=w
# split material 1: wing membranes (dominated by the upper / lower wing bones) -> group 3
dom=RW.argmax(1);wingb={i for i,n in enumerate(names) if n.startswith('uw_') or n.startswith('lw_')}
iswing=np.array([sum(int(dom[v]) in wingb for v,n_,u in t)>=2 for t in C])
mats=mats.copy();mats[(mats==1)&iswing]=3
print('group tris',[int((mats==k).sum()) for k in range(4)])
out=[]
for m in (0,1,2,3):
    T=C[mats==m];key={};vs=[];uvi=[];tri=[]
    for t in T:
        row=[]
        for v,n,u in t:
            k=(int(v),round(float(UV[u][0]),5),round(float(UV[u][1]),5))
            if k not in key:key[k]=len(vs);vs.append(int(v));uvi.append(int(u))
            row.append(key[k])
        tri.append(row)
    vs=np.array(vs);uvi=np.array(uvi);tri=np.array(tri)
    pos=Pg[vs]
    t0=time.time()
    npos,ntri,used,keepf=decimate(pos,tri,TARGET[m],boundary_w=6.0)
    # weld: copies of the same original vertex that survived share one position (closes seam cracks)
    ov=vs[used];grp={}
    for i,o in enumerate(ov):grp.setdefault(int(o),[]).append(i)
    for o,l in grp.items():
        if len(l)>1:npos[l]=npos[l].mean(0)
    print('mat',m,'tris',len(T),'->',len(ntri),'verts',len(vs),'->',len(npos),'%.1fs'%(time.time()-t0));sys.stdout.flush()
    out.append(dict(pos=npos,tri=ntri,ov=ov,uv=UV[uvi[used]]))
pickle.dump(dict(parts=out,RW=RW),open('geo.pkl','wb'))
