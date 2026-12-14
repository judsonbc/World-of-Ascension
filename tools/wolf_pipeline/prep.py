import numpy as np
from PIL import Image,ImageDraw
Q=np.load('Qa.npy').copy();C=np.load('vcol.npy')
# shift: body centre x, paws on y=0, z centred on paws
Q[:,0]+=0.09;Q[:,1]+=0.72;Q[:,2]+=0.08
# straighten the head: rotate about a vertical axis through the neck (x=0.0,z=0.55) with a smooth blend along z
px,pz=0.0,0.50
tz=(Q[:,2]-0.45)/(0.80-0.45);tz=np.clip(tz,0,1);w=tz*tz*(3-2*tz)
ty=np.clip((Q[:,1]-0.62)/(0.85-0.62),0,1);w*=ty*ty*(3-2*ty)   # only head / neck height, legs and chest untouched
ang=-np.radians(float(__import__('sys').argv[1]))*w
c,s=np.cos(ang),np.sin(ang);dx=Q[:,0]-px;dz=Q[:,2]-pz
Q[:,0]=px+dx*c+dz*s;Q[:,2]=pz-dx*s+dz*c
np.save('Qb.npy',Q);print(Q.min(0),Q.max(0))
def view(u,v,dep,W,H,rng,name):
    img=Image.new('RGB',(W,H),(40,40,46));px_=np.asarray(img).copy()
    (u0,u1),(v0,v1)=rng;s=min(W/(u1-u0),H/(v1-v0))
    X=((u-u0)*s).astype(int);Y=(H-(v-v0)*s).astype(int);o=np.argsort(dep);ok=(X>=0)&(X<W-1)&(Y>=0)&(Y<H-1);o=o[ok[o]]
    for dx,dy in((0,0),(1,0),(0,1),(1,1)):px_[Y[o]+dy,X[o]+dx]=C[o]
    im=Image.fromarray(px_);dr=ImageDraw.Draw(im);g=0.1
    t=np.ceil(u0/g)*g
    while t<u1:
        x=(t-u0)*s;dr.line([(x,0),(x,H)],fill=(255,255,0) if abs(t)<1e-6 else (80,80,100));
        if abs(round(t/0.5)*0.5-t)<1e-6:dr.text((x+2,2),'%.1f'%t,fill=(255,255,255))
        t+=g
    t=np.ceil(v0/g)*g
    while t<v1:
        y=H-(t-v0)*s;dr.line([(0,y),(W,y)],fill=(255,255,0) if abs(t)<1e-6 else (80,80,100))
        if abs(round(t/0.5)*0.5-t)<1e-6:dr.text((2,y+2),'%.1f'%t,fill=(255,255,255))
        t+=g
    im.save(name)
x,y,z=Q.T
view(z,y,-x,1300,640,((-1.3,1.2),(-0.02,1.5)),'b_side.png')
view(x,-z,y,560,1000,((-0.7,0.7),(-1.2,1.2)),'b_top.png')
