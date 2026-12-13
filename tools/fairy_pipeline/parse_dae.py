import xml.etree.ElementTree as ET, numpy as np, pickle
ns={'c':'http://www.collada.org/2005/11/COLLADASchema'}
r=ET.parse('../source/Fairy_Anim02.dae').getroot()
def fa(s): return np.array(s.find('c:float_array',ns).text.split(),dtype=np.float64)
m=r.find('c:library_geometries/c:geometry/c:mesh',ns)
src={s.get('id'):s for s in m.findall('c:source',ns)}
P=fa(src['Fairy-mesh-positions']).reshape(-1,3); UV=fa(src['Fairy-mesh-map-0']).reshape(-1,2)
tris=[];mats=[]
names={'Fairy-material':0,'Fairy_Wings-material':1,'Wand-material':2}
for p in m.findall('c:triangles',ns):
    idx=np.array(p.find('c:p',ns).text.split(),dtype=np.int64).reshape(-1,3,3)  # tri, corner, (v,n,uv)
    tris.append(idx); mats+= [names[p.get('material')]]*len(idx)
C=np.concatenate(tris); mats=np.array(mats)
print('P',P.shape,'UV',UV.shape,'tris',C.shape)
sk=r.find('c:library_controllers/c:controller/c:skin',ns)
print('BSM',sk.find('c:bind_shape_matrix',ns).text)
joints=sk.find('c:source/c:Name_array',ns).text.split()
ss={s.get('id'):s for s in sk.findall('c:source',ns)}
IBM=fa(ss['Armature_Fairy-skin-bind_poses']).reshape(-1,4,4)
Wt=fa(ss['Armature_Fairy-skin-weights'])
vw=sk.find('c:vertex_weights',ns)
vc=np.array(vw.find('c:vcount',ns).text.split(),dtype=np.int64); v=np.array(vw.find('c:v',ns).text.split(),dtype=np.int64).reshape(-1,2)
print([ (i.get('semantic'),i.get('offset')) for i in vw.findall('c:input',ns)])
# per vertex list of (joint,weight)
vl=[];o=0
for n in vc:
    vl.append([(int(j),float(Wt[w])) for j,w in v[o:o+n]]);o+=n
# node hierarchy + local matrices
nodes={};par={}
def walk(n,p):
    nm=n.get('name') or n.get('id');M=n.find('c:matrix',ns)
    nodes[nm]=np.array(M.text.split(),dtype=np.float64).reshape(4,4) if M is not None else np.eye(4);par[nm]=p
    for ch in n.findall('c:node',ns):walk(ch,nm)
for sc in r.find('c:library_visual_scenes',ns):
    for n in sc.findall('c:node',ns):walk(n,None)
print(len(nodes),list(nodes)[:4])
print('Armature local\n',nodes['Armature'].round(3)); print('Fairy local\n',nodes['Fairy'].round(3))
pickle.dump(dict(P=P,UV=UV,C=C,mats=mats,joints=joints,IBM=IBM,vl=vl,nodes=nodes,par=par),open('dae.pkl','wb'))
