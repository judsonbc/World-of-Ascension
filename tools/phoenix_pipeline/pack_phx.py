import sys;sys.path.insert(0,'.')
import numpy as np,pickle,json,base64,struct,io
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
S=0.12;SHIFT_X=100.0      # cm -> game units; shift so the body is near the origin
d=np.load('mesh.npz',allow_pickle=True);verts=d['verts'];uvs=d['uvs'];tris=d['tris'];mat=d['mat']
Wd=np.load('Wd.npy')
bp=pickle.load(open('bones.pkl','rb'));info=bp['info'];par=bp['par'];vw=pickle.load(open('vw.pkl','rb'))
nm={b:i['name'] for b,i in info.items()};byname={v:k for k,v in nm.items()}
ymin=Wd[:,1].min()
def g(p):  # world (x fwd, y up, z right) in cm -> game (x left, y up, z fwd), scaled, grounded
    return np.array([-p[2],p[1]-ymin,p[0]+SHIFT_X])*S
def chain(root):
    out=[root]
    while True:
        ch=[c for c in info if par.get(c)==out[-1] and nm[c].startswith('B_Hair')]
        if not ch:break
        out.append(ch[0])
    return [nm[x] for x in out]
groups=[]   # (reduced name, [orig bone names], parent reduced name)
def G(n,o,p):groups.append((n,o,p))
G('body',['b_Root','B_Pelvis'],None);G('spine',['B_Spine'],'body')
G('n0',['b_Neck_0'],'spine');G('n1',['b_Neck_1'],'n0');G('n2',['b_Neck_2'],'n1')
G('head',['b_Head','B_Hair_0','B_Hair_1','B_Hair_2'],'n2');G('jaw',['B_Jaw'],'head')
def split(chn,k):
    n=len(chn);cut=[round(n*i/k) for i in range(k+1)];return [chn[cut[i]:cut[i+1]] for i in range(k) if cut[i+1]>cut[i]]
def addchain(prefix,root,k,parent):
    c=chain(byname[root]);prev=parent
    for i,part in enumerate(split(c,k)):
        n='%s%d'%(prefix,i);G(n,part,prev);prev=n
addchain('crest_r','B_Hair_3',2,'head');addchain('crest_l','B_Hair_44',2,'head')
addchain('chest_c','B_Hair_7',2,'spine');addchain('chest_r','B_Hair_10',2,'spine');addchain('chest_l','B_Hair_13',2,'spine')
tprev='body'
for i in range(6):G('t%d'%i,['B_Tail_%d'%i],tprev);tprev='t%d'%i
addchain('str_l','B_Hair_22',3,'body');addchain('str_r','B_Hair_28',3,'body')
addchain('plm_l','B_Hair_34',2,'body');addchain('plm_r','B_Hair_39',2,'body')
G('hip_r',chain(byname['B_Hair_16']),'body');G('hip_l',chain(byname['B_Hair_19']),'body')
for s,S2 in (('l','Left'),('r','Right')):
    G('th_'+s,['B_%s_Thigh'%S2],'body');G('ca_'+s,['B_%s_Calf'%S2],'th_'+s);G('ft_'+s,['b_%s_Foot'%S2],'ca_'+s)
    pw={0:'body',1:'w0',2:'w1',6:'w2',7:'w6',8:'w7',3:'w1',4:'w3',5:'w4',9:'body'}
    for i in (0,1,2,6,7,8,3,4,5,9):
        p=pw[i];G('%sw%d'%(s,i),['B_%s_Wing_%d'%(S2,i)],'body' if p=='body' else s+p)
names=[x[0] for x in groups];idx={n:i for i,n in enumerate(names)}
o2r={}
for n,o,p in groups:
    for ob in o:o2r[ob]=idx[n]
miss=[nm[b] for b in info if nm[b] not in o2r];assert not miss,miss
piv=[g(info[byname[o[0]]]['pos']) for n,o,p in groups]
parent=[(-1 if p is None else idx[p]) for n,o,p in groups]
# skin: per original vertex -> reduced bones (top 4)
nv0=len(Wd);R=len(groups);RW=np.zeros((nv0,R),np.float32)
for v,l in vw.items():
    for bn,w in l:RW[v,o2r[bn]]+=w
top=np.argsort(-RW,1)[:,:4];tw=np.take_along_axis(RW,top,1);tw/=np.maximum(tw.sum(1,keepdims=True),1e-9)
# expanded vertices
P=np.array([g(Wd[v]) for v in verts]);bi=top[verts];bw=tw[verts]
order=np.argsort(mat,kind='stable');T=tris[order];matS=mat[order];n0=int((matS==0).sum());n1=len(T)-n0
print('bones',R,'verts',len(P),'tris',n0,'+',n1,'bbox',P.min(0).round(1),P.max(0).round(1))
q=np.round(P*128).astype(np.int16);assert abs(P*128).max()<32000
uq=np.clip(np.round(uvs*65535),0,65535).astype(np.uint16)
w8=np.round(bw*255).astype(np.int32);w8[:,0]+=255-w8.sum(1);w8=np.clip(w8,0,255).astype(np.uint8)
blob=struct.pack('<HHH',len(P),n0,n1)+q.tobytes()+uq.tobytes()+bi.astype(np.uint8).tobytes()+w8[:,:3].tobytes()+T.astype(np.uint16).tobytes()
print('blob',len(blob))
open('phx.b64','w').write(base64.b64encode(blob).decode())
sk=[[names[i],parent[i],[round(float(x),3) for x in piv[i]]] for i in range(R)]
json.dump(sk,open('phx_bones.json','w'),separators=(',',':'))
np.savez('pk.npz',P=P,uv=uvs,T=T,mat=matS,bi=bi,bw=bw)
# textures
t='textures/'
def atlas(diff,glow,size,q,out):
    a=np.asarray(Image.open(t+diff).convert('RGB').resize((size,size),Image.LANCZOS),np.float32)/255
    gl=np.asarray(Image.open(t+glow).convert('RGB').resize((size,size),Image.LANCZOS),np.float32)/255
    c=np.clip(a+gl*.8,0,1);al=np.asarray(Image.open(t+'alpha1.jpg').convert('L').resize((size,size),Image.LANCZOS),np.float32)/255
    im=Image.fromarray((np.dstack([c,al])*255).astype(np.uint8),'RGBA');im.save(out,'WEBP',quality=q,method=6)
atlas('cuerpo.png','glowrabo.png',256,70,'tex_body.webp');atlas('alas.png','glowalas.png',384,60,'tex_wing.webp')
import os;print('tex',os.path.getsize('tex_body.webp'),os.path.getsize('tex_wing.webp'))
