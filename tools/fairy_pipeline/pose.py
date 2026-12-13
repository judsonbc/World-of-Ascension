import numpy as np,pickle,sys,json
from PIL import Image
from render import render,loadtex
pk=pickle.load(open('pk.pkl','rb'));sk=pk['sk'];names=[b[0] for b in sk];ix={n:i for i,n in enumerate(names)}
pos=pk['pos'];bi=pk['bi'];bw=pk['bw'];T=pk['T'];counts=pk['counts']
def rotm(x,y,z):
    cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    Rx=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Rz=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return Rx@Ry@Rz
def world(rot,root=(0,0,0)):
    W=[None]*len(sk)
    for i,(n,p,pv) in enumerate(sk):
        loc=np.array(pv)-(np.array(sk[p][2]) if p>=0 else 0)
        M=np.eye(4);M[:3,:3]=rotm(*rot.get(n,(0,0,0)));M[:3,3]=loc
        W[i]=(W[p] if p>=0 else np.eye(4))@M
    return W
def pose(rot):
    Wp=world(rot);W0=world({})
    Mb=[Wp[i]@np.linalg.inv(W0[i]) for i in range(len(sk))]
    out=np.zeros_like(pos)
    for k in range(4):
        m=np.array([Mb[b] for b in bi[:,k]]);v=np.einsum('nij,nj->ni',m[:,:3,:3],pos)+m[:,:3,3]
        out+=bw[:,k:k+1]*v
    return out
def draw(rot,size=520,views=('front','side','back')):
    P=pose(rot);parts=[];o=0;vo=0
    # recover per-group vertex ranges from tri counts
    off=0;gi=0;tstart=0;res=[]
    tri_groups=[];s=0
    for c in counts:tri_groups.append(T[s:s+c]);s+=c
    uv=pk['uv']
    for t in tri_groups:parts.append((P,t,uv))
    texs=[loadtex('tex_body.webp'),loadtex('tex_wing.webp'),loadtex('tex_wand.webp'),loadtex('tex_wing.webp')]
    texs[0][...,3]=1;texs[2][...,3]=1
    ims=[render(parts,texs,v,size) for v in views]
    M=Image.new('RGB',(size*len(ims),size))
    for i,v in enumerate(ims):M.paste(v,(i*size,0))
    return M
if __name__=='__main__':
    rot=json.loads(sys.argv[2])
    draw(rot).save(sys.argv[1])
