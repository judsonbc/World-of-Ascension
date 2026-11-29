# usage: python3 tools/island_map.py web/X.vrm out.png [prim_index]   debug picture: every island of the clothing primitive in its own colour with its number
import sys,os,colorsys
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image,ImageDraw
from make_ronin import read_glb,posed_worlds,prims,skin,islands
def draw(path,pi,H=900):
    j,b=read_glb(path);W=posed_worlds(j);P=prims(j,b);verts=[skin(p,W) for p in P]
    allv=np.concatenate(verts);ymin,ymax=allv[:,1].min(),allv[:,1].max();sc=(H-40)/(ymax-ymin);wpx=int(H*0.62);views=[]
    for vw in ('front','back'):
        img=np.full((H,wpx,3),(40,44,54),np.uint8);zb=np.full((H,wpx),1e9);lab=[]
        order=[q for q in range(len(P)) if q!=pi]+[pi]
        for qi in order:
            p=P[qi];v=verts[qi];isl=islands(p)
            if vw=='front':x=v[:,0];d=-v[:,2]
            else:x=-v[:,0];d=v[:,2]
            sx=wpx/2+x*sc;sy=H-20-(v[:,1]-ymin)*sc
            cols=[np.array(colorsys.hsv_to_rgb((k*0.381)%1,0.55+0.4*((k*7)%3)/2,0.95))*255 for k in range(isl.max()+1)]
            for ti,tr in enumerate(p['idx']):
                if qi==pi:c=cols[isl[ti]]
                else:
                    if 'Body' not in p['name'] and 'Face' not in p['name']:continue
                    c=np.array([110,110,116])
                xs=sx[tr];ys=sy[tr]
                x0,x1=int(max(0,np.floor(xs.min()))),int(min(wpx-1,np.ceil(xs.max())));y0,y1=int(max(0,np.floor(ys.min()))),int(min(H-1,np.ceil(ys.max())))
                if x1<x0 or y1<y0:continue
                px,py=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
                dd=(ys[1]-ys[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(ys[0]-ys[2])
                if abs(dd)<1e-9:continue
                l0=((ys[1]-ys[2])*(px-xs[2])+(xs[2]-xs[1])*(py-ys[2]))/dd;l1=((ys[2]-ys[0])*(px-xs[2])+(xs[0]-xs[2])*(py-ys[2]))/dd;l2=1-l0-l1
                m=(l0>=0)&(l1>=0)&(l2>=0)
                if not m.any():continue
                dz=l0*d[tr[0]]+l1*d[tr[1]]+l2*d[tr[2]];zs=zb[y0:y1+1,x0:x1+1];ok=m&(dz<zs)
                zs[ok]=dz[ok];img[y0:y1+1,x0:x1+1][ok]=c
            if qi==pi:
                for k in range(isl.max()+1):
                    tr=p['idx'][isl==k]
                    if len(tr)<12:continue
                    vi=np.unique(tr.ravel());front=(v[vi,2].mean()>-0.005) if vw=='front' else (v[vi,2].mean()<0.005)
                    # label only islands whose centroid faces the camera (approx. by mean z side)
                    lab.append((k,sx[vi].mean(),sy[vi].mean(),len(tr)))
        im=Image.fromarray(img);dr=ImageDraw.Draw(im)
        for k,cx,cy,n in lab:dr.text((cx-6,cy-5),str(k),fill=(0,0,0))
        views.append(np.array(im))
    return np.concatenate(views,1)
if __name__=='__main__':
    path=sys.argv[1];out=sys.argv[2]
    j,b=read_glb(path);P=prims(j,b)
    pi=int(sys.argv[3]) if len(sys.argv)>3 else [i for i,p in enumerate(P) if 'Tops' in p['name']][0]
    Image.fromarray(draw(path,pi)).save(out);print('wrote',out,'prim',pi)
