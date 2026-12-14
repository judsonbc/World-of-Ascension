import numpy as np,heapq,sys,time
def decimate(pos,tris,target_tris,boundary_w=4.0,protect=None):
    """Quadric edge collapse. pos (N,3) float64, tris (F,3) int. Returns new pos (M,3), tris (T,3), src (M,) = index of the ORIGINAL vertex whose attributes each survivor inherits, tidx (T,) = original face index."""
    N=len(pos);F=len(tris);pos=pos.astype(np.float64).copy()
    alive=np.ones(F,bool);T=tris.copy()
    vf=[set() for _ in range(N)]
    for f,(a,b,c) in enumerate(T):vf[a].add(f);vf[b].add(f);vf[c].add(f)
    # face quadrics
    p0,p1,p2=pos[T[:,0]],pos[T[:,1]],pos[T[:,2]]
    n=np.cross(p1-p0,p2-p0);ar=np.linalg.norm(n,axis=1);n=n/np.maximum(ar,1e-20)[:,None];dd=-(n*p0).sum(1)
    pl=np.concatenate([n,dd[:,None]],1)
    Qf=np.einsum('fi,fj->fij',pl,pl)*(ar/2)[:,None,None]
    Q=np.zeros((N,4,4))
    for k in range(3):np.add.at(Q,T[:,k],Qf)
    # boundary edges: edges used by exactly one face -> add penalty plane containing the edge, perpendicular to the face
    from collections import defaultdict
    ec=defaultdict(list)
    for f,(a,b,c) in enumerate(T):
        for u,v in ((a,b),(b,c),(c,a)):ec[(min(u,v),max(u,v))].append(f)
    isb=np.zeros(N,bool)
    for (u,v),fl in ec.items():
        if len(fl)==1:
            f=fl[0];e=pos[v]-pos[u];pn=np.cross(e,n[f]);l=np.linalg.norm(pn)
            if l<1e-12:continue
            pn/=l;pd=-pn@pos[u];p=np.append(pn,pd);K=np.outer(p,p)*boundary_w*np.dot(e,e)
            Q[u]+=K;Q[v]+=K;isb[u]=isb[v]=True
    ver=np.zeros(N,np.int64);vok=np.ones(N,bool)
    src=np.arange(N)
    def best(u,v):
        Qs=Q[u]+Q[v];A=Qs.copy();A[3]=[0,0,0,1]
        try:
            if abs(np.linalg.det(A[:3,:3]))>1e-14:
                x=np.linalg.solve(A,[0,0,0,1])[:3]
                # keep the solved point near the edge
                m=(pos[u]+pos[v])/2;L=np.linalg.norm(pos[u]-pos[v])
                if np.linalg.norm(x-m)>L*1.2:raise ValueError
            else:raise ValueError
        except Exception:
            c=[pos[u],pos[v],(pos[u]+pos[v])/2];cs=[np.append(p,1)@Qs@np.append(p,1) for p in c];x=c[int(np.argmin(cs))]
        xv=np.append(x,1);return x,float(xv@Qs@xv)
    heap=[];
    def push(u,v):
        x,c=best(u,v);heapq.heappush(heap,(c,u,v,ver[u],ver[v],x))
    for (u,v) in ec:push(u,v)
    nalive=F;t0=time.time()
    while nalive>target_tris and heap:
        c,u,v,vu,vv,x=heapq.heappop(heap)
        if not(vok[u] and vok[v]) or ver[u]!=vu or ver[v]!=vv:continue
        # neighbour faces
        fu=vf[u];fv=vf[v];shared=fu&fv
        if len(shared)>2:continue          # would pinch
        # flip test for faces that survive
        bad=False
        for w,fs in ((u,fu-shared),(v,fv-shared)):
            for f in fs:
                a,b,cc=T[f];idx=[a,b,cc]
                q=[pos[i] if i!=w else x for i in idx];o=[pos[i] for i in idx]
                n1=np.cross(o[1]-o[0],o[2]-o[0]);n2=np.cross(q[1]-q[0],q[2]-q[0])
                l1=np.linalg.norm(n1);l2=np.linalg.norm(n2)
                if l2<1e-14 or (l1>1e-14 and n1@n2/(l1*l2)<0.25):bad=True;break
            if bad:break
        if bad:continue
        # which endpoint donates attributes: the nearer one
        keep,gone=(u,v) if np.linalg.norm(x-pos[u])<=np.linalg.norm(x-pos[v]) else (v,u)
        pos[keep]=x;Q[keep]=Q[u]+Q[v];vok[gone]=False;ver[keep]+=1;ver[gone]+=1
        isb[keep]=isb[u]|isb[v]
        for f in shared:alive[f]=False;nalive-=1
        for f in list(vf[gone]):
            if not alive[f]:continue
            T[f][T[f]==gone]=keep;vf[keep].add(f)
        for f in shared:vf[keep].discard(f)
        vf[gone]=set()
        # new edges around keep
        nb=set()
        for f in vf[keep]:
            if alive[f]:nb.update(int(i) for i in T[f])
        nb.discard(keep)
        for w in nb:push(min(keep,w),max(keep,w))
    keepf=np.where(alive)[0];Tn=T[keepf]
    used=np.unique(Tn);remap=-np.ones(N,np.int64);remap[used]=np.arange(len(used))
    return pos[used],remap[Tn],used,keepf
