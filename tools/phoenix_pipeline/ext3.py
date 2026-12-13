import sys;sys.path.insert(0,'.')
from fbx import *
import numpy as np,pickle
root,ver=parse('source/allanimationphoenix.fbx')
obj=root.get('Objects')
geo=[k for k in obj.kids if k.name=='Geometry'][0]
V=np.array(geo.get('Vertices').props[0]).reshape(-1,3);PI=np.array(geo.get('PolygonVertexIndex').props[0])
uvn=geo.get('LayerElementUV');UV=np.array(uvn.get('UV').props[0]).reshape(-1,2);UVI=np.array(uvn.get('UVIndex').props[0])
print('uv map',uvn.get('MappingInformationType').props[0],uvn.get('ReferenceInformationType').props[0],len(UV),len(UVI))
mn=geo.get('LayerElementMaterial');M=np.array(mn.get('Materials').props[0]);print('mat map',mn.get('MappingInformationType').props[0],np.bincount(M))
d=pickle.load(open('bones.pkl','rb'));info=d['info']
T=next(iter(info.values()))['T'];print('mesh bind matrix (all clusters same?)',all(np.allclose(i['T'],T) for i in info.values()));print(T.round(3))
W=(V@T[:3,:3].T)+T[:3,3]
print('world bbox',W.min(0).round(1),W.max(0).round(1))
# polygons -> triangles
tris=[];start=0
for i,v in enumerate(PI):
    if v<0:
        poly=list(PI[start:i])+[~v];ids=list(range(start,i+1));start=i+1
        assert len(poly)==3
        tris.append((poly,ids))
tv=np.array([t[0] for t in tris]);tc=np.array([t[1] for t in tris])
print('tris',len(tv),'uvidx range',UVI.min(),UVI.max())
# expand corners by (vert,uvindex)
key={};verts=[];uvs=[];T3=[]
for t in range(len(tv)):
    row=[]
    for k in range(3):
        v=tv[t][k];u=UVI[tc[t][k]];kk=(v,u)
        if kk not in key:key[kk]=len(verts);verts.append(v);uvs.append(UV[u])
        row.append(key[kk])
    T3.append(row)
verts=np.array(verts);uvs=np.array(uvs);T3=np.array(T3)
print('expanded verts',len(verts))
np.savez('mesh.npz',W=W,verts=verts,uvs=uvs,tris=T3,mat=M)
# per original vertex weights per bone name
nm={b:i['name'] for b,i in info.items()}
vw={}
for b,i in info.items():
    for vi,w in zip(i['idx'],i['w']):vw.setdefault(int(vi),[]).append((nm[b],float(w)))
pickle.dump(vw,open('vw.pkl','wb'))
print('verts with weights',len(vw),'of',len(V),'max influences',max(len(x) for x in vw.values()))
