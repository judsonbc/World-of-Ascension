import numpy as np
from PIL import Image,ImageDraw
d=np.load('raw.npz');P=d['P'];C=np.load('vcol.npy')
ang=np.arctan2(-0.587,0.81)   # current forward angle from +z toward +x
c,s=np.cos(-ang),np.sin(-ang)
R=np.array([[c,0,s],[0,1,0],[-s,0,c]])  # rotate about y by -ang
Q=P@R.T
print('rot deg',np.degrees(-ang),Q.min(0),Q.max(0))
np.save('R_yaw.npy',R);np.save('Qa.npy',Q)
def view(u,v,dep,W,H,rng,name):
    img=Image.new('RGB',(W,H),(40,40,46));px=np.asarray(img).copy()
    (u0,u1),(v0,v1)=rng;sx=W/(u1-u0);sy=H/(v1-v0);s=min(sx,sy)
    X=((u-u0)*s).astype(int);Y=(H-(v-v0)*s).astype(int);o=np.argsort(dep)
    ok=(X>=0)&(X<W-1)&(Y>=0)&(Y<H-1);o=o[ok[o]]
    for dx,dy in((0,0),(1,0),(0,1),(1,1)):px[Y[o]+dy,X[o]+dx]=C[o]
    im=Image.fromarray(px);dr=ImageDraw.Draw(im)
    g=0.1
    t=np.ceil(u0/g)*g
    while t<u1:
        x=(t-u0)*s;dr.line([(x,0),(x,H)],fill=(255,255,0) if abs(t)<1e-6 else (90,90,110),width=1);
        if abs(round(t/0.5)*0.5-t)<1e-6:dr.text((x+2,2),'%.1f'%t,fill=(255,255,255))
        t+=g
    t=np.ceil(v0/g)*g
    while t<v1:
        y=H-(t-v0)*s;dr.line([(0,y),(W,y)],fill=(255,255,0) if abs(t)<1e-6 else (90,90,110),width=1)
        if abs(round(t/0.5)*0.5-t)<1e-6:dr.text((2,y+2),'%.1f'%t,fill=(255,255,255))
        t+=g
    im.save(name)
x,y,z=Q[:,0],Q[:,1],Q[:,2]
view(z,y,-x,1100,600,((-1.1,1.1),(-0.75,0.75)),'a_side.png')
view(x,y,z,700,600,((-0.8,0.8),(-0.75,0.75)),'a_front.png')
view(x,-z,y,600,1000,((-0.8,0.8),(-1.1,1.1)),'a_top.png')
