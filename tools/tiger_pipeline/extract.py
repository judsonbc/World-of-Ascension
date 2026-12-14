import sys;sys.path.insert(0,'.')
from fbx import *
import numpy as np,pickle
root,ver=parse('source/Tiger.fbx');obj=root.get('Objects')
geo=[k for k in obj.kids if k.name=='Geometry'][0]
V=np.array(geo.get('Vertices').props[0]).reshape(-1,3);PI=np.array(geo.get('PolygonVertexIndex').props[0])
uvn=geo.get('LayerElementUV');UV=np.array(uvn.get('UV').props[0]).reshape(-1,2);UVI=np.array(uvn.get('UVIndex').props[0])
tris=[];start=0
for i,v in enumerate(PI):
    if v<0:
        poly=list(PI[start:i])+[~v];ids=list(range(start,i+1));start=i+1
        if len(poly)==3:tris.append((poly,ids))
        else:  # fan
            for k in range(1,len(poly)-1):tris.append(([poly[0],poly[k],poly[k+1]],[ids[0],ids[k],ids[k+1]]))
key={};verts=[];uvs=[];T3=[]
for poly,ids in tris:
    row=[]
    for k in range(3):
        kk=(poly[k],UVI[ids[k]])
        if kk not in key:key[kk]=len(verts);verts.append(poly[k]);uvs.append(UV[UVI[ids[k]]])
        row.append(key[kk])
    T3.append(row)
verts=np.array(verts);uvs=np.array(uvs);T3=np.array(T3)
d=pickle.load(open('bones.pkl','rb'));info=d['info'];par=d['par'];names=d['names']
vw={}
for b,i in info.items():
    for vi,w in zip(i['idx'],i['w']):vw.setdefault(int(vi),[]).append((i['name'],float(w)))
bones={}
for b,i in info.items():
    p=par.get(b);bones[i['name']]=dict(pos=i['pos'],parent=names.get(p) if p in names else None)
print('tris',len(T3),'expanded',len(verts),'orig',len(V))
print('parents not in skin:',{b['parent'] for b in bones.values() if b['parent'] not in bones})
pickle.dump(dict(V=V,verts=verts,uvs=uvs,tris=T3,vw=vw,bones=bones),open('tiger.pkl','wb'))
