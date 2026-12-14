import numpy as np,time
from scipy import ndimage as ndi
from skimage import measure
d=np.load('raw.npz');Q=np.load('Qb.npy');I=d['I']
A=Q[I[:,0]];B=Q[I[:,1]];Cc=Q[I[:,2]]
pts=np.vstack([Q,(A+B+Cc)/3,(A+B)/2,(B+Cc)/2,(A+Cc)/2])
h=0.014;lo=np.array([-0.62,-0.08,-1.25]);hi=np.array([0.62,1.5,1.32]);shape=np.ceil((hi-lo)/h).astype(int)
g=np.stack(np.meshgrid(*[lo[i]+(np.arange(shape[i])+.5)*h for i in range(3)],indexing='ij'),-1).reshape(-1,3)
inside=np.ones(len(g),bool);t=time.time()
R=6.0;S=int(2*R/h*0.55)   # silhouette image size
def basis(az,el):
    f=np.array([np.sin(az)*np.cos(el),np.sin(el),np.cos(az)*np.cos(el)])  # view direction (towards camera)
    r=np.cross([0,1,0],f);r/=np.linalg.norm(r);u=np.cross(f,r);return r,u
Wd=int(2.9/h);Hd=int(2.9/h);ctr=np.array([0,0.7,0.05])
nviews=0
for el in(0,20,40,65):
    for az in np.radians(np.arange(0,360,12)):
        r,u=basis(az,np.radians(el))
        px=np.floor(((pts-ctr)@r)/h+Wd/2).astype(int);py=np.floor(((pts-ctr)@u)/h+Hd/2).astype(int)
        m=np.zeros((Wd,Hd),bool);ok=(px>=0)&(px<Wd)&(py>=0)&(py<Hd);m[px[ok],py[ok]]=True
        m=ndi.binary_closing(m,iterations=3);m=ndi.binary_fill_holes(m)
        gx=np.floor(((g-ctr)@r)/h+Wd/2).astype(int);gy=np.floor(((g-ctr)@u)/h+Hd/2).astype(int)
        inside&=m[np.clip(gx,0,Wd-1),np.clip(gy,0,Hd-1)];nviews+=1
print('views',nviews,'inside',inside.sum(),'%.1fs'%(time.time()-t))
V=inside.reshape(shape)
V=ndi.binary_opening(V,iterations=1)
Vs=ndi.gaussian_filter(V.astype(np.float32),1.2)
vv,ff,nn,_=measure.marching_cubes(Vs,0.5,spacing=(h,h,h));vv=vv+lo
print('mc',len(vv),len(ff))
np.savez('mc.npz',V=vv,F=ff)
