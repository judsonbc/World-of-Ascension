import sys;sys.path.insert(0,'.')
from fbx import *
import numpy as np,pickle
root,ver=parse('source/allanimationphoenix.fbx')
obj=root.get('Objects');con=root.get('Connections')
byid={k.props[0]:k for k in obj.kids if k.props and isinstance(k.props[0],int)}
def name(i):
    k=byid.get(i);return k.props[1].split('\0')[0]
tk=root.get('Takes');print([ (t.props[0],[ (c.name,c.props) for c in t.kids][:3]) for t in tk.kids])
gs=root.get('GlobalSettings').get('Properties70')
print({p.props[0]:p.props[4] for p in gs.kids if p.props[0] in('UpAxis','FrontAxis','CoordAxis','UpAxisSign','FrontAxisSign','UnitScaleFactor','TimeMode','CustomFrameRate')})
# parent map for models
par={}
for c in con.kids:
    if c.props[0]=='OO':
        a,b=c.props[1],c.props[2]
        if a in byid and b in byid and byid[a].name=='Model' and (byid[b].name=='Model'):par[a]=b
models={i:k for i,k in byid.items() if k.name=='Model'}
# cluster -> bone link & transformlink
cl={}
for i,k in byid.items():
    if k.name=='Deformer' and k.props[2]=='Cluster':
        cl[i]=k
bone_of={}
for c in con.kids:
    if c.props[0]=='OO' and c.props[1] in models and c.props[2] in cl:bone_of[c.props[2]]=c.props[1]
print('clusters',len(cl),'with bone',len(bone_of))
# Model local transforms
def props(k):
    p70=k.get('Properties70');d={}
    for p in (p70.kids if p70 else []):d[p.props[0]]=p.props[4:]
    return d
b=[i for i,k in models.items() if k.props[1].startswith('B_Spine')][0];print(props(models[b]))
pickle.dump(None,open('/dev/null','wb'))
# animation: curve key counts for a few
nodes={i:k for i,k in byid.items() if k.name=='AnimationCurveNode'}
curves={i:k for i,k in byid.items() if k.name=='AnimationCurve'}
tgt={}
for c in con.kids:
    if c.props[0]=='OP' and c.props[1] in nodes and c.props[2] in models:tgt[c.props[1]]=(c.props[2],c.props[3])
tmin,tmax=1e30,0;nk=set()
for c in con.kids:
    if c.props[0]=='OP' and c.props[1] in curves and c.props[2] in nodes:
        t=np.array(curves[c.props[1]].get('KeyTime').props[0])/46186158000.0
        nk.add(len(t));tmin=min(tmin,t.min());tmax=max(tmax,t.max())
print('anim time range s',tmin,tmax,'key counts',sorted(nk)[:10],'...')

print('---- bones (world bind pos from TransformLink)')
info={}
for cid,k in cl.items():
    b=bone_of[cid];M=np.array(k.get('TransformLink').props[0]).reshape(4,4).T
    mm=np.array(k.get('Transform').props[0]).reshape(4,4).T
    info[b]=dict(name=models[b].props[1].split('\0')[0],pos=M[:3,3],M=M,idx=np.array(k.get('Indexes').props[0]) if k.get('Indexes') else np.array([],int),w=np.array(k.get('Weights').props[0]) if k.get('Weights') else np.array([]),T=mm)
for b,d in info.items():
    p=par.get(b);pn=models[p].props[1].split('\0')[0] if p in models else None
    if not d['name'].startswith('B_Hair'):
        print(d['name'],pn,d['pos'].round(1),'nverts',len(d['idx']))
print('hair bones parents:',sorted({(models[par[b]].props[1].split('\0')[0] if par.get(b) in models else None) for b,d in info.items() if d['name'].startswith('B_Hair')}))
pickle.dump({'info':info,'par':par,'names':{i:models[i].props[1].split('\0')[0] for i in models}},open('bones.pkl','wb'))
