import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
d=np.load('raw.npz');P=d['P'];UV=d['UV']
im=Image.open('../textures/gltf_embedded_0.jpeg');im.draft('RGB',(1024,1024));im=im.convert('RGB').resize((2048,2048),Image.LANCZOS);im.save('base2k.png');print(im.size)
a=np.asarray(im)
px=np.clip((UV[:,0]*2047).astype(int),0,2047);py=np.clip(((1-UV[:,1])*2047).astype(int),0,2047)
C=a[py,px]
np.save('vcol.npy',C)
def splat(u,v,dep,C,W,H,out):
    s=min(W/(np.ptp(u)*1.06),H/(np.ptp(v)*1.06));X=((u-(u.max()+u.min())/2)*s+W/2).astype(int);Y=(H/2-(v-(v.max()+v.min())/2)*s).astype(int)
    img=np.full((H,W,3),40,np.uint8);zb=np.full((H,W),-1e9);o=np.argsort(dep)
    for k in range(2):
        for dx,dy in ((0,0),(1,0),(0,1),(1,1)):
            xx=np.clip(X[o]+dx,0,W-1);yy=np.clip(Y[o]+dy,0,H-1);img[yy,xx]=C[o]
    return img
W,H=640,480
views={'side(-x)':(P[:,2],P[:,1],-P[:,0]),'side(+x)':(-P[:,2],P[:,1],P[:,0]),'front(+z)':(P[:,0],P[:,1],P[:,2]),'top':(P[:,0],-P[:,2],P[:,1])}
ims=[splat(u,v,d_,C,W,H,None) for (u,v,d_) in views.values()]
sh=np.vstack([np.hstack(ims[:2]),np.hstack(ims[2:])]);Image.fromarray(sh).save('views.png')
