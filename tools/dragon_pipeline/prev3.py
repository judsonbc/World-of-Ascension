import numpy as np,sys
from PIL import Image
def render(P,tris,vcol,view,out,W=900,H=700):
    if view=='side':u,v,dep=P[:,1],P[:,2],P[:,0]
    elif view=='front':u,v,dep=P[:,0],P[:,2],P[:,1]
    elif view=='top':u,v,dep=P[:,0],P[:,1],P[:,2]
    elif view=='gside':u,v,dep=-P[:,2],P[:,1],P[:,0]
    elif view=='gfront':u,v,dep=P[:,0],P[:,1],P[:,2]
    elif view=='gtop':u,v,dep=-P[:,0],P[:,2],P[:,1]
    s=min(W/(np.ptp(u)*1.1),H/(np.ptp(v)*1.1));cu=(u.max()+u.min())/2;cvv=(v.max()+v.min())/2
    X=(u-cu)*s+W/2;Y=H/2-(v-cvv)*s
    img=np.zeros((H,W,3),np.uint8)+30;zb=np.full((H,W),-1e9)
    p3=P[tris];n=np.cross(p3[:,1]-p3[:,0],p3[:,2]-p3[:,0]);n/=np.linalg.norm(n,axis=1)[:,None]+1e-12
    L=np.array([.4,-.5,.8]);L/=np.linalg.norm(L);sh=np.clip(np.abs(n@L)*.8+.25,0,1)
    for t in np.argsort(dep[tris].mean(1)):
        a,b,c=tris[t];xs=[X[a],X[b],X[c]];ys=[Y[a],Y[b],Y[c]]
        x0,x1=int(max(min(xs),0)),int(min(max(xs)+1,W-1));y0,y1=int(max(min(ys),0)),int(min(max(ys)+1,H-1))
        if x1<=x0 or y1<=y0:continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        d_=(ys[1]-ys[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(ys[0]-ys[2])
        if abs(d_)<1e-9:continue
        l1=((ys[1]-ys[2])*(gx-xs[2])+(xs[2]-xs[1])*(gy-ys[2]))/d_;l2=((ys[2]-ys[0])*(gx-xs[2])+(xs[0]-xs[2])*(gy-ys[2]))/d_;l3=1-l1-l2
        m=(l1>=0)&(l2>=0)&(l3>=0)
        if not m.any():continue
        z=l1*dep[a]+l2*dep[b]+l3*dep[c];zz=zb[y0:y1+1,x0:x1+1];mm=m&(z>zz);zz[mm]=z[mm]
        img[y0:y1+1,x0:x1+1][mm]=np.minimum(255,vcol[tris[t]].mean(0)*sh[t]*1.15*255).astype(np.uint8)
    Image.fromarray(img).save(out)
if __name__=='__main__':
    p=np.load('d_pos.npy');T=np.load('d_tris.npy');used=np.load('d_used.npy');vc=np.load('vcol.npy')[used]
    for v in sys.argv[1:]:render(p,T,vc,v,'d_%s.png'%v)
