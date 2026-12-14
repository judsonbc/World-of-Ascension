import numpy as np
from PIL import Image
def render(P,T,col,view,W=700,H=520,bg=(40,40,48),rng=None):
    if view=='side':u,v,dep=P[:,2],P[:,1],-P[:,0]
    elif view=='front':u,v,dep=P[:,0],P[:,1],P[:,2]
    elif view=='top':u,v,dep=P[:,0],-P[:,2],P[:,1]
    elif view=='q':  # 3/4
        c,s=np.cos(.6),np.sin(.6);x2=P[:,0]*c+P[:,2]*s;z2=-P[:,0]*s+P[:,2]*c;u,v,dep=z2,P[:,1],-x2
    if rng is None:
        s=min(W/(np.ptp(u)*1.08),H/(np.ptp(v)*1.08));cu=(u.max()+u.min())/2;cv=(v.max()+v.min())/2
    else:s,cu,cv=rng
    X=(u-cu)*s+W/2;Y=H/2-(v-cv)*s
    img=np.zeros((H,W,3),np.float32)+np.array(bg,np.float32);zb=np.full((H,W),-1e9)
    p3=P[T];n=np.cross(p3[:,1]-p3[:,0],p3[:,2]-p3[:,0]);n/=np.linalg.norm(n,axis=1)[:,None]+1e-12
    # light from camera-ish + top
    if view=='side':L=np.array([0,.5,-.8])
    else:L=np.array([.3,.6,.7])
    L/=np.linalg.norm(L);sh=np.clip(np.abs(n@L)*.5+.5,0,1.1)
    for t in np.argsort(dep[T].mean(1)):
        a,b,c=T[t];xs=[X[a],X[b],X[c]];ys=[Y[a],Y[b],Y[c]]
        x0,x1=int(max(min(xs),0)),int(min(max(xs)+1,W-1));y0,y1=int(max(min(ys),0)),int(min(max(ys)+1,H-1))
        if x1<=x0 or y1<=y0:continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        d_=(ys[1]-ys[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(ys[0]-ys[2])
        if abs(d_)<1e-9:continue
        l1=((ys[1]-ys[2])*(gx-xs[2])+(xs[2]-xs[1])*(gy-ys[2]))/d_;l2=((ys[2]-ys[0])*(gx-xs[2])+(xs[0]-xs[2])*(gy-ys[2]))/d_;l3=1-l1-l2
        m=(l1>=-.001)&(l2>=-.001)&(l3>=-.001)
        if not m.any():continue
        z=l1*dep[a]+l2*dep[b]+l3*dep[c];cc=l1[...,None]*col[a]+l2[...,None]*col[b]+l3[...,None]*col[c]
        zz=zb[y0:y1+1,x0:x1+1];mm=m&(z>zz);zz[mm]=z[mm];reg=img[y0:y1+1,x0:x1+1];reg[mm]=np.minimum(255,cc[mm]*sh[t])
    return img.astype(np.uint8)
def sheet(P,T,col,out,views=('side','q','front','top'),W=640,H=480):
    ims=[render(P,T,col,v,W,H) for v in views]
    Image.fromarray(np.vstack([np.hstack(ims[:2]),np.hstack(ims[2:])])).save(out)
if __name__=='__main__':
    import sys
    D=np.load(sys.argv[1]);col=np.load(sys.argv[1].replace('.npz','_col.npy'))
    sheet(D['V'],D['F'],col,sys.argv[2])
