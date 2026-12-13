import numpy as np,os,sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
t='../textures/';PINK=True
def hsv(rgb):
    r,g,b=rgb[...,0],rgb[...,1],rgb[...,2];mx=rgb.max(-1);mn=rgb.min(-1);d=mx-mn;h=np.zeros_like(mx)
    m=d>1e-6
    rc=np.where(m&(mx==r),((g-b)/np.maximum(d,1e-6))%6,0);gc=np.where(m&(mx==g)&(mx!=r),(b-r)/np.maximum(d,1e-6)+2,0);bc=np.where(m&(mx==b)&(mx!=r)&(mx!=g),(r-g)/np.maximum(d,1e-6)+4,0)
    h=(rc+gc+bc)*60;h=h%360;sat=np.where(mx>1e-6,d/np.maximum(mx,1e-6),0);return h,sat,mx
def rgbfrom(h,s,v):
    h=(h%360)/60;c=v*s;x=c*(1-abs(h%2-1));z=np.zeros_like(h);i=h.astype(int)%6
    r=np.choose(i,[c,x,z,z,x,c]);g=np.choose(i,[x,c,c,x,z,z]);b=np.choose(i,[z,z,x,c,c,x]);m=v-c
    return np.stack([r+m,g+m,b+m],-1)
def pinkify(rgb,skin_keep):
    # greens, golds, purples -> pink; skin tones (low saturation orange) are kept when skin_keep
    h,s,v=hsv(rgb);tgt=(h>=45)&(h<=300)&(s>.12)
    if not skin_keep:tgt=tgt|((h<45)|(h>300))&(s>.35)
    else:tgt=tgt|(((h<45)|(h>300))&(s>.62)&(v>.25))   # gold trim
    nh=np.where(tgt,332+(v*18),h);ns=np.where(tgt,np.clip(s*.75+.1,0,.85),s);nv=np.where(tgt,np.clip(v*1.5+.28*(s>.12),0,1),v)
    out=rgbfrom(nh,ns,nv);return np.where(tgt[...,None],out,rgb)
def load(n):return Image.open(t+n).convert('RGBA')
def rgb_only(n,size,q,out):
    im=load(n);rgb=im.convert('RGB').resize((size,size),Image.LANCZOS)
    if PINK:rgb=Image.fromarray((np.clip(pinkify(np.asarray(rgb,np.float32)/255,n.startswith('Fairy_DS')),0,1)*255).astype(np.uint8))
    rgb.save(out,'WEBP',quality=q,method=6);return rgb
def with_alpha(n,size,q,out):
    a=np.asarray(load(n),np.float32)/255;al=np.clip(a[...,3:4]*1.5,0,1);pre=Image.fromarray((a[...,:3]*al*255).astype(np.uint8)).resize((size,size),Image.LANCZOS)
    alr=Image.fromarray((al[...,0]*255).astype(np.uint8)).resize((size,size),Image.LANCZOS)
    p=np.asarray(pre,np.float32)/255;A=np.asarray(alr,np.float32)/255
    c=np.where(A[...,None]>0.02,p/np.maximum(A[...,None],0.02),0)
    if PINK:c=pinkify(np.clip(c,0,1),False)
    # dilate colour into empty pixels so linear filtering never pulls in black
    filled=A>0.02;c=np.clip(c,0,1)
    for _ in range(4):
        pad=np.pad(c,((1,1),(1,1),(0,0)));fp=np.pad(filled,1)
        s=sum(np.roll(np.roll(pad,dy,0),dx,1)*np.roll(np.roll(fp,dy,0),dx,1)[...,None] for dy in(-1,0,1) for dx in(-1,0,1))[1:-1,1:-1]
        n_=sum(np.roll(np.roll(fp,dy,0),dx,1) for dy in(-1,0,1) for dx in(-1,0,1))[1:-1,1:-1]
        new=(~filled)&(n_>0);c[new]=s[new]/n_[new][:,None];filled=filled|new
    im=Image.fromarray((np.dstack([c,A])*255).astype(np.uint8),'RGBA');im.save(out,'WEBP',quality=q,method=6);return im
if __name__=='__main__':
    sb,sw,sd,qb,qw,qd=[int(x) for x in sys.argv[1:7]]
    rgb_only('Fairy_DS.tga.png',sb,qb,'tex_body.webp');with_alpha('Fairy_Wings_DO.tga.png',sw,qw,'tex_wing.webp');rgb_only('Wand_DS.tga.png',sd,qd,'tex_wand.webp')
    for f in ('tex_body.webp','tex_wing.webp','tex_wand.webp'):print(f,os.path.getsize(f))
