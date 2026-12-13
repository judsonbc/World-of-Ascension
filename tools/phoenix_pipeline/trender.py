import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
def render(P,uv,tris,tmat,texs,view,out,W=900,H=700,bg=(40,40,48)):
    """texs: list per material of (rgb float HxWx3, alpha HxW float or None)"""
    if view=='side':u,v,dep=-P[:,2],P[:,1],P[:,0]
    elif view=='front':u,v,dep=P[:,0],P[:,1],P[:,2]
    elif view=='top':u,v,dep=-P[:,0],P[:,2],P[:,1]
    s=min(W/(np.ptp(u)*1.08),H/(np.ptp(v)*1.08));cu=(u.max()+u.min())/2;cv=(v.max()+v.min())/2
    X=(u-cu)*s+W/2;Y=H/2-(v-cv)*s
    img=np.zeros((H,W,3),np.float32)+np.array(bg,np.float32);zb=np.full((H,W),-1e9)
    p3=P[tris];n=np.cross(p3[:,1]-p3[:,0],p3[:,2]-p3[:,0]);n/=np.linalg.norm(n,axis=1)[:,None]+1e-12
    L=np.array([.4,.6,.7]);L/=np.linalg.norm(L);sh=np.clip(np.abs(n@L)*.55+.55,0,1.2)
    for t in np.argsort(dep[tris].mean(1)):
        a,b,c=tris[t];xs=[X[a],X[b],X[c]];ys=[Y[a],Y[b],Y[c]]
        x0,x1=int(max(min(xs),0)),int(min(max(xs)+1,W-1));y0,y1=int(max(min(ys),0)),int(min(max(ys)+1,H-1))
        if x1<=x0 or y1<=y0:continue
        gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1))
        d_=(ys[1]-ys[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(ys[0]-ys[2])
        if abs(d_)<1e-9:continue
        l1=((ys[1]-ys[2])*(gx-xs[2])+(xs[2]-xs[1])*(gy-ys[2]))/d_;l2=((ys[2]-ys[0])*(gx-xs[2])+(xs[0]-xs[2])*(gy-ys[2]))/d_;l3=1-l1-l2
        m=(l1>=-.001)&(l2>=-.001)&(l3>=-.001)
        if not m.any():continue
        z=l1*dep[a]+l2*dep[b]+l3*dep[c]
        tu=l1*uv[a,0]+l2*uv[b,0]+l3*uv[c,0];tv=l1*uv[a,1]+l2*uv[b,1]+l3*uv[c,1]
        rgb,al=texs[tmat[t]];h,w=rgb.shape[:2]
        px=np.clip((tu*w).astype(int),0,w-1);py=np.clip(((1-tv)*h).astype(int),0,h-1)
        col=rgb[py,px]
        if al is not None:m=m&(al[py,px]>.5)
        zz=zb[y0:y1+1,x0:x1+1];mm=m&(z>zz)
        zz[mm]=z[mm];reg=img[y0:y1+1,x0:x1+1];reg[mm]=np.minimum(255,col[mm]*sh[t]*255)
    Image.fromarray(img.astype(np.uint8)).save(out)
def loadtex(path,alpha=None,size=512,glow=None):
    im=Image.open(path).convert('RGB').resize((size,size),Image.LANCZOS);a=np.asarray(im,np.float32)/255
    if glow:
        g=np.asarray(Image.open(glow).convert('RGB').resize((size,size),Image.LANCZOS),np.float32)/255;a=np.clip(a+g*.8,0,1)
    al=None
    if alpha:al=np.asarray(Image.open(alpha).convert('L').resize((size,size),Image.LANCZOS),np.float32)/255
    return a,al
