import sys;sys.path.insert(0,'.')
import numpy as np,json
from PIL import Image
import trender
from trender import loadtex,render as _r
sk=json.load(open('tig_bones.json'));names=[b[0] for b in sk];par=[b[1] for b in sk];piv=np.array([b[2] for b in sk]);ix={n:i for i,n in enumerate(names)}
d=np.load('pk.npz');P=d['P'];uv=d['uv'];T=d['T'];bi=d['bi'];bw=d['bw'];mat=np.zeros(len(T),int)
t='/home/claude/tiger/textures/'
texs=[loadtex(t+'FbxTemp_0001.jpeg',t+'Tiger_O.jpeg',1024)]
def rot(e):
    x,y,z=e;cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
def skin(pose,pos=None):
    W=[None]*len(sk);pos=pos or {}
    for i in range(len(sk)):
        e=pose.get(names[i],(0,0,0));M=np.eye(4);M[:3,:3]=rot(e)
        M[:3,3]=(piv[i]-piv[par[i]]) if par[i]>=0 else piv[i]
        M[:3,3]+=np.array(pos.get(names[i],(0,0,0)))
        W[i]=(W[par[i]] if par[i]>=0 else np.eye(4))@M
    out=np.zeros_like(P)
    for k in range(4):
        for b in np.unique(bi[:,k]):
            m=(bi[:,k]==b)&(bw[:,k]>0)
            if not m.any():continue
            rest=np.eye(4);rest[:3,3]=piv[b];A=W[b]@np.linalg.inv(rest);out[m]+=bw[m,k][:,None]*(P[m]@A[:3,:3].T+A[:3,3])
    return out
def view(pose,out,v,W=480,H=360,pos=None):
    Q=skin(pose,pos);Wd=np.stack([Q[:,2],Q[:,1],-Q[:,0]],1)
    _r(Wd,uv,T,mat,texs,v,out,W=W,H=H)
def sheet(poses,out,views=('side','front','top'),W=480,H=360):
    rows=[]
    for tag,p in poses:
        pos=None
        if isinstance(p,tuple):p,pos=p
        ims=[]
        for v in views:view(p,'_t.png',v,W,H,pos);ims.append(Image.open('_t.png').copy())
        rows.append(ims)
    Sh=Image.new('RGB',(W*len(views),H*len(rows)))
    for r,ims in enumerate(rows):
        for c,im in enumerate(ims):Sh.paste(im,(c*W,r*H))
    Sh.save(out)
if __name__=='__main__':
    sheet([('rest',{})],'tsheet0.png')
