import numpy as np,json,sys
sys.path.insert(0,'.')
from prev3 import render
sk=json.load(open('dragon_bones.json'));names=[b[0] for b in sk];par=[b[1] for b in sk];piv=np.array([b[2] for b in sk])
P=np.load('pk_P.npy');T=np.load('pk_T.npy');col=np.load('pk_col.npy')
import base64,struct
raw=base64.b64decode(open('dragon.b64').read());nv,n0,n1=struct.unpack_from('<HHH',raw,0);o=6
o+=nv*6+nv*3;bi=np.frombuffer(raw,np.uint8,nv*4,o).reshape(nv,4);o+=nv*4;bw=np.frombuffer(raw,np.uint8,nv*4,o).reshape(nv,4)/255.
def rot(e):
    x,y,z=e;cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    Rx=np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]]);Ry=np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]]);Rz=np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
    return Rx@Ry@Rz
def skin(pose,root=(0,0,0)):
    W=[None]*len(sk)
    for i in range(len(sk)):
        e=pose.get(names[i],(0,0,0));loc=piv[i]-(piv[par[i]] if par[i]>=0 else 0)
        M=np.eye(4);M[:3,:3]=rot(e);M[:3,3]=loc if par[i]>=0 else piv[i]
        W[i]=(W[par[i]] if par[i]>=0 else np.eye(4))@M
    out=np.zeros_like(P)
    for k in range(4):
        for b in np.unique(bi[:,k]):
            m=(bi[:,k]==b)&(bw[:,k]>0)
            if not m.any():continue
            rest=np.eye(4);rest[:3,3]=piv[b];A=W[b]@np.linalg.inv(rest)
            v=P[m];out[m]+=bw[m,k][:,None]*(v@A[:3,:3].T+A[:3,3])
    return out
def show(pose,tag,views=('gside','gfront')):
    Q=skin(pose)
    for v in views:render(Q,T,col,v,'ps_%s_%s.png'%(tag,v))
if __name__=='__main__':
    show({}, 'rest',('gside','gfront','gtop'))
