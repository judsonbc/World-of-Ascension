import sys;sys.path.insert(0,'.')
import numpy as np,json
from PIL import Image
import trender
from trender import loadtex,render as _r
sk=json.load(open('phx_bones.json'));names=[b[0] for b in sk];par=[b[1] for b in sk];piv=np.array([b[2] for b in sk]);ix={n:i for i,n in enumerate(names)}
d=np.load('pk.npz');P=d['P'];uv=d['uv'];T=d['T'];mat=d['mat'];bi=d['bi'];bw=d['bw']
t='textures/'
texs=[loadtex(t+'cuerpo.png',t+'alpha1.jpg',512,t+'glowrabo.png'),loadtex(t+'alas.png',t+'alpha1.jpg',512,t+'glowalas.png')]
def rot(e):
    x,y,z=e;cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
def skin(pose):
    W=[None]*len(sk)
    for i in range(len(sk)):
        e=pose.get(names[i],(0,0,0));M=np.eye(4);M[:3,:3]=rot(e);M[:3,3]=piv[i]-(piv[par[i]] if par[i]>=0 else 0) if par[i]>=0 else piv[i]
        W[i]=(W[par[i]] if par[i]>=0 else np.eye(4))@M
    out=np.zeros_like(P)
    for k in range(4):
        for b in np.unique(bi[:,k]):
            m=(bi[:,k]==b)&(bw[:,k]>0)
            if not m.any():continue
            rest=np.eye(4);rest[:3,3]=piv[b];A=W[b]@np.linalg.inv(rest);out[m]+=bw[m,k][:,None]*(P[m]@A[:3,:3].T+A[:3,3])
    return out
def view(pose,out,v,W=420,H=330):
    Q=skin(pose)
    # convert game (x left,y up,z fwd) -> trender world (x fwd,y up,z right)
    Wd=np.stack([Q[:,2],Q[:,1],-Q[:,0]],1)
    _r(Wd,uv,T,mat,texs,v,out,W=W,H=H)
def sheet(poses,out,views=('side','front','top'),W=420,H=330):
    rows=[]
    for tag,p in poses:
        ims=[]
        for v in views:
            view(p,'_t.png',v,W,H);ims.append(Image.open('_t.png').copy())
        rows.append(ims)
    S=Image.new('RGB',(W*len(views),H*len(rows)))
    for r,ims in enumerate(rows):
        for c,im in enumerate(ims):S.paste(im,(c*W,r*H))
    S.save(out)
def wingpose(a,lag=.25,sweep=0,bend=0):
    p={}
    for s,sg in (('l',1),('r',-1)):
        p[s+'w0']=(0,sg*sweep,sg*a)
        for k,n in enumerate(['w1','w2','w6','w7','w8']):p[s+n]=(0,sg*sweep*.3,sg*(a*lag*(k+1)*.35+bend))
        for n in ('w3','w4','w5'):p[s+n]=(0,0,sg*a*lag*.3)
    return p
if __name__=='__main__':
    sheet([('rest',{}),('up',wingpose(.9)),('down',wingpose(-.5))],'psheet1.png')
