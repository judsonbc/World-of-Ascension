import numpy as np,pickle,sys
from PIL import Image
def sample(tex,uv):
    h,w=tex.shape[:2];x=np.clip(uv[:,0]*(w-1),0,w-1);y=np.clip((1-uv[:,1])*(h-1),0,h-1)
    return tex[y.astype(int),x.astype(int)]
def render(parts,texs,view='front',size=600,S=None,P_override=None,tint=None):
    # parts: list of (pos(N,3) game, tri, uv); camera orthographic
    allp=np.concatenate([p[0] for p in parts]);
    if view=='front':ax=lambda p:np.stack([-p[:,0],p[:,1]],1);dep=lambda p:p[:,2];L=np.array([.3,.4,1.]);vdir=np.array([0,0,1.])
    elif view=='side':ax=lambda p:np.stack([-p[:,2],p[:,1]],1);dep=lambda p:p[:,0];L=np.array([1.,.4,.3]);vdir=np.array([1.,0,0])
    elif view=='back':ax=lambda p:np.stack([p[:,0],p[:,1]],1);dep=lambda p:-p[:,2];L=np.array([-.3,.4,-1.]);vdir=np.array([0,0,-1.])
    L=L/np.linalg.norm(L)
    xy=ax(allp);mn=xy.min(0);mx=xy.max(0);sc=(size-20)/max(mx-mn)
    img=np.zeros((size,size,3),np.float32)+0.25;zb=np.full((size,size),-1e9)
    for (pos,tri,uv),tx in zip(parts,texs):
        sxy=(ax(pos)-mn)*sc+10;sxy[:,1]=size-sxy[:,1];z=dep(pos)
        for t in tri:
            a,b,c=sxy[t];x0=int(max(0,np.floor(min(a[0],b[0],c[0]))));x1=int(min(size-1,np.ceil(max(a[0],b[0],c[0]))))
            y0=int(max(0,np.floor(min(a[1],b[1],c[1]))));y1=int(min(size-1,np.ceil(max(a[1],b[1],c[1]))))
            if x1<x0 or y1<y0:continue
            den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])
            if abs(den)<1e-9:continue
            gx,gy=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
            l1=((b[1]-c[1])*(gx-c[0])+(c[0]-b[0])*(gy-c[1]))/den;l2=((c[1]-a[1])*(gx-c[0])+(a[0]-c[0])*(gy-c[1]))/den;l3=1-l1-l2
            m=(l1>=-.001)&(l2>=-.001)&(l3>=-.001)
            if not m.any():continue
            zz=l1*z[t[0]]+l2*z[t[1]]+l3*z[t[2]]
            u=l1[...,None]*uv[t[0]]+l2[...,None]*uv[t[1]]+l3[...,None]*uv[t[2]]
            col=sample(tx,u[m]);ok=col[:,3]>.5
            n=np.cross(pos[t[1]]-pos[t[0]],pos[t[2]]-pos[t[0]]);n=n/max(np.linalg.norm(n),1e-12)
            sh=.55+.45*abs(n@L)
            ys,xs=np.nonzero(m);ys=ys[ok];xs=xs[ok];zv=zz[m][ok];cc=col[ok][:,:3]*sh
            cur=zb[y0+ys,x0+xs];w=zv>cur
            img[y0+ys[w],x0+xs[w]]=np.clip(cc[w]*1.6,0,1);zb[y0+ys[w],x0+xs[w]]=zv[w]
    return Image.fromarray((img*255).astype(np.uint8))
def loadtex(n):
    im=Image.open(n).convert('RGBA');return np.asarray(im,np.float32)/255
if __name__=='__main__':
    g=pickle.load(open('geo.pkl','rb'))
    texs=[loadtex('tex_body.webp'),loadtex('tex_wing.webp'),loadtex('tex_wand.webp'),loadtex('tex_wing.webp')]
    texs[0][...,3]=1;texs[2][...,3]=1
    parts=[(p['pos'],p['tri'],p['uv']) for p in g['parts']]
    views=[render(parts,texs,v,520) for v in ('front','side','back')]
    M=Image.new('RGB',(1560,520))
    for i,v in enumerate(views):M.paste(v,(i*520,0))
    M.save(sys.argv[1] if len(sys.argv)>1 else '/home/claude/rest.png')
