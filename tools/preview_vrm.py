# usage: python3 tools/preview_vrm.py web/X.vrm out.png [more.vrm ...]   (needs numpy + Pillow)
# Simple software preview of a VRM avatar (arms-down pose, front + back + side, flat texture colour + a little shading). Used to check the outfit paint jobs; not the game renderer.
import sys,io,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from PIL import Image
from make_ronin import read_glb,posed_worlds,prims,skin,bv_bytes
def tex_of(j,b,name):
    m=[m for m in j['materials'] if m['name']==name][0];ti=m['pbrMetallicRoughness']['baseColorTexture']['index']
    ibv=j['images'][j['textures'][ti]['source']]['bufferView'];return np.array(Image.open(io.BytesIO(bv_bytes(j,b,ibv))).convert('RGBA'))
def render(path,views=('front','back','side'),H=760,skip_hair=False):
    j,b=read_glb(path);W=posed_worlds(j);P=prims(j,b);verts=[skin(p,W) for p in P]
    allv=np.concatenate(verts);ymin,ymax=allv[:,1].min(),allv[:,1].max();sc=(H-40)/(ymax-ymin);wpx=int(H*0.62)
    outs=[]
    for vw in views:
        img=np.full((H,wpx,3),(44,48,58),np.uint8);zb=np.full((H,wpx),1e9)
        for P_,v in zip(P,verts):
            if 'Face' in P_['name'] and 'SKIN' not in P_['name'] and 'EYE' not in P_['name']:pass
            mt=[m for m in j['materials'] if m['name']==P_['name']][0] if False else j['materials'][P_['prim']['material']]
            flat=None
            if 'baseColorTexture' not in mt['pbrMetallicRoughness']:flat=np.array(mt['pbrMetallicRoughness']['baseColorFactor'][:3])*255
            else:tex=tex_of(j,b,mt['name']);th,tw=tex.shape[:2]
            if vw=='front':x=v[:,0];z=-v[:,2]*1.0;flip=1
            elif vw=='back':x=-v[:,0];z=v[:,2];flip=1
            else:x=v[:,2];z=v[:,0];flip=1
            sx=wpx/2+x*sc;sy=H-20-(v[:,1]-ymin)*sc
            # depth: larger = closer to camera. front camera looks along -z so viewer at +z: closer = larger z
            if vw=='front':d=v[:,2]
            elif vw=='back':d=-v[:,2]
            else:d=-v[:,0]
            uv=P_['uv'] if 'uv' in P_ else None
            for tr in P_['idx']:
                xs=sx[tr];ys=sy[tr]
                x0,x1=int(max(0,np.floor(xs.min()))),int(min(wpx-1,np.ceil(xs.max())));y0,y1=int(max(0,np.floor(ys.min()))),int(min(H-1,np.ceil(ys.max())))
                if x1<x0 or y1<y0:continue
                px,py=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
                dd=(ys[1]-ys[2])*(xs[0]-xs[2])+(xs[2]-xs[1])*(ys[0]-ys[2])
                if abs(dd)<1e-9:continue
                l0=((ys[1]-ys[2])*(px-xs[2])+(xs[2]-xs[1])*(py-ys[2]))/dd;l1=((ys[2]-ys[0])*(px-xs[2])+(xs[0]-xs[2])*(py-ys[2]))/dd;l2=1-l0-l1
                m=(l0>=0)&(l1>=0)&(l2>=0)
                if not m.any():continue
                dz=l0*d[tr[0]]+l1*d[tr[1]]+l2*d[tr[2]]
                if flat is not None:
                    e1=v[tr[1]]-v[tr[0]];e2=v[tr[2]]-v[tr[0]];nn=np.cross(e1,e2);nn=nn/max(np.linalg.norm(nn),1e-12)
                    vz=np.array([0,0,1.]) if vw=='front' else (np.array([0,0,-1.]) if vw=='back' else np.array([-1.,0,0]))
                    sh=0.62+0.38*abs(nn@(vz*0.7+np.array([0.3,0.5,0.2])));col=np.zeros(px.shape+(4,));col[...,:3]=np.clip(flat*sh,0,255);col[...,3]=255
                else:
                    u=l0*uv[tr[0],0]+l1*uv[tr[1],0]+l2*uv[tr[2],0];w_=l0*uv[tr[0],1]+l1*uv[tr[1],1]+l2*uv[tr[2],1]
                    col=tex[np.clip((w_*th).astype(int),0,th-1),np.clip((u*tw).astype(int),0,tw-1)]
                ok=m&(col[...,3]>128)&(dz>zb[y0:y1+1,x0:x1+1]*0-1e8)
                zsub=zb[y0:y1+1,x0:x1+1];isub=img[y0:y1+1,x0:x1+1]
                # zb stores NEGATED depth min -> use closer = larger d: keep array of -d
                nd=-dz;ok=ok&(nd<zsub)
                zsub[ok]=nd[ok];isub[ok]=col[...,:3][ok]
        outs.append(img)
    return np.concatenate(outs,1)
if __name__=='__main__':
    out=sys.argv[2];ims=[render(sys.argv[1])]+[render(p) for p in sys.argv[3:]]
    Image.fromarray(np.concatenate(ims,0) if len(ims)>1 and False else np.concatenate(ims,1)).save(out);print('wrote',out)
