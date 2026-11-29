# usage: python3 tools/make_ronin.py            (needs numpy + Pillow; run from the project folder)
# v5_371 RONIN outfit for the Cultivator avatars. Reads web/Cultivator_He.vrm / Cultivator_She.vrm (left untouched) and writes
#   web/Cultivator_He_Ronin.vrm  web/Cultivator_She_Ronin.vrm
# What changes in the copies: (1) the jacket triangles are removed from the clothing primitive, (2) the shared body texture is repainted
# by 3D position (indigo kosode-style top with a white collar V, crimson + gold obi, pleated indigo hakama / hakama skirt with a gold hem).
# Hair, face, eyes, shoes, gloves and skeleton are the original data. The painting works on the posed (arms down) vertex positions, in metres.
import json,struct,io,sys,os
import numpy as np
from PIL import Image
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CT={5126:np.float32,5123:np.uint16,5125:np.uint32,5121:np.uint8,5120:np.int8,5122:np.int16}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4,'MAT4':16}
def read_glb(p):
    d=open(p,'rb').read();o=12;j=bn=None
    while o+8<=len(d):
        l,t=struct.unpack('<II',d[o:o+8]);o+=8
        if t==0x4E4F534A:j=json.loads(d[o:o+l])
        elif t==0x004E4942 and bn is None:bn=d[o:o+l]
        o+=l
    return j,bn
def acc(j,b,i):
    a=j['accessors'][i];bv=j['bufferViews'][a['bufferView']]
    dt=np.dtype(CT[a['componentType']]);n=NC[a['type']];cnt=a['count']
    off=bv.get('byteOffset',0)+a.get('byteOffset',0);st=bv.get('byteStride',dt.itemsize*n)
    raw=np.frombuffer(b,dtype=np.uint8,count=(cnt-1)*st+dt.itemsize*n,offset=off)
    arr=np.lib.stride_tricks.as_strided(raw,shape=(cnt,dt.itemsize*n),strides=(st,1)).copy().view(dt).reshape(cnt,n).astype(np.float64)
    if a.get('normalized'):
        arr=arr/np.iinfo(dt).max if dt.kind=='u' else np.maximum(arr/np.iinfo(dt).max,-1)
        if 'min' in a and 'max' in a and a['type']=='VEC3':
            mn=np.array(a['min']);mx=np.array(a['max']);arr=mn+arr*(mx-mn)
    return arr
def bv_bytes(j,b,i):
    v=j['bufferViews'][i];o=v.get('byteOffset',0);return b[o:o+v['byteLength']]
def write_glb(j,bn,path):
    # rebuild the BIN chunk from the buffer views (so a view may change size), 4-byte aligned
    out=bytearray()
    for i,v in enumerate(j['bufferViews']):
        data=bn[i] if isinstance(bn,dict) else None
        while len(out)%4:out.append(0)
        v['byteOffset']=len(out);out+=data;v['byteLength']=len(data)
    while len(out)%4:out.append(0)
    j['buffers'][0]['byteLength']=len(out)
    js=json.dumps(j,separators=(',',':')).encode();js+=b' '*((4-len(js)%4)%4)
    tot=12+8+len(js)+8+len(out)
    open(path,'wb').write(struct.pack('<III',0x46546C67,2,tot)+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(out),0x004E4942)+bytes(out))
def quat_mat(q):
    x,y,z,w=q
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def local(n):
    if 'matrix' in n:return np.array(n['matrix']).reshape(4,4).T
    S=np.diag(list(n.get('scale',[1,1,1]))+[1]);R=np.eye(4);R[:3,:3]=quat_mat(n.get('rotation',[0,0,0,1]));T=np.eye(4);T[:3,3]=n.get('translation',[0,0,0]);return T@R@S
def rotz(a):
    c,s=np.cos(a),np.sin(a);M=np.eye(4);M[0,0]=c;M[0,1]=-s;M[1,0]=s;M[1,1]=c;return M
def posed_worlds(j,ang=1.45):
    H={k:v['node'] for k,v in j['extensions']['VRMC_vrm']['humanoid']['humanBones'].items()}
    ex={H['leftUpperArm']:rotz(-ang),H['rightUpperArm']:rotz(ang)}
    nodes=j['nodes'];par={}
    for i,n in enumerate(nodes):
        for c in n.get('children',[]):par[c]=i
    W={}
    def w(i):
        if i in W:return W[i]
        L=local(nodes[i])
        if i in ex:L=L@ex[i]
        W[i]=(w(par[i]) if i in par else np.eye(4))@L;return W[i]
    for i in range(len(nodes)):w(i)
    return W
def prims(j,b):
    out=[]
    for node in j['nodes']:
        if 'mesh' not in node:continue
        sk=j['skins'][node['skin']];ibm=acc(j,b,sk['inverseBindMatrices']).reshape(-1,4,4).transpose(0,2,1)
        for p in j['meshes'][node['mesh']]['primitives']:
            A=p['attributes']
            out.append(dict(prim=p,name=j['materials'][p['material']]['name'],joints=sk['joints'],ibm=ibm,pos=acc(j,b,A['POSITION']),uv=acc(j,b,A['TEXCOORD_0']) if 'TEXCOORD_0' in A else np.zeros((len(acc(j,b,A['POSITION'])),2)),
              jt=acc(j,b,A['JOINTS_0']).astype(int),wt=acc(j,b,A['WEIGHTS_0']),idx=acc(j,b,p['indices']).reshape(-1,3).astype(int)))
    return out
def skin(P,W):
    M=np.stack([W[P['joints'][k]]@P['ibm'][k] for k in range(len(P['joints']))])
    v=np.concatenate([P['pos'],np.ones((len(P['pos']),1))],1);res=np.zeros((len(v),3))
    for k in range(4):res+=P['wt'][:,k:k+1]*np.einsum('nij,nj->ni',M[P['jt'][:,k]],v)[:,:3]
    return res
def islands(P):
    n=len(P['pos']);par=list(range(n))
    def f(x):
        while par[x]!=x:par[x]=par[par[x]];x=par[x]
        return x
    for a,b,c in P['idx']:par[f(a)]=f(b);par[f(b)]=f(c)
    roots=[f(t[0]) for t in P['idx']];u=sorted(set(roots));m={r:i for i,r in enumerate(u)};return np.array([m[r] for r in roots])
def bake(P,vpos,tex,tri_sel,painter):
    t=tex.copy();h,w=t.shape[:2];uv=P['uv']
    for ti,tr in enumerate(P['idx']):
        if not tri_sel[ti]:continue
        us=uv[tr,0]*w;vs=uv[tr,1]*h
        bx0,bx1=int(max(0,np.floor(us.min()))),int(min(w-1,np.ceil(us.max())));by0,by1=int(max(0,np.floor(vs.min()))),int(min(h-1,np.ceil(vs.max())))
        px,py=np.meshgrid(np.arange(bx0,bx1+1)+.5,np.arange(by0,by1+1)+.5)
        d=(vs[1]-vs[2])*(us[0]-us[2])+(us[2]-us[1])*(vs[0]-vs[2])
        if abs(d)<1e-12:continue
        l0=((vs[1]-vs[2])*(px-us[2])+(us[2]-us[1])*(py-vs[2]))/d;l1=((vs[2]-vs[0])*(px-us[2])+(us[0]-us[2])*(py-vs[2]))/d;l2=1-l0-l1
        m=(l0>=-0.02)&(l1>=-0.02)&(l2>=-0.02)
        if not m.any():continue
        X,Y,Z=[l0*vpos[tr[0],c]+l1*vpos[tr[1],c]+l2*vpos[tr[2],c] for c in range(3)]
        ix=np.clip(px.astype(int),0,w-1);iy=np.clip(py.astype(int),0,h-1);new=painter(X,Y,Z,t[iy,ix].astype(np.float64))
        sub=t[by0:by1+1,bx0:bx1+1];sub[m]=np.clip(new[m],0,255).astype(np.uint8);t[by0:by1+1,bx0:bx1+1]=sub
    return t
def dseg(X,Y,a,b):
    dx,dy=b[0]-a[0],b[1]-a[1];tt=np.clip(((X-a[0])*dx+(Y-a[1])*dy)/(dx*dx+dy*dy),0,1);return np.hypot(X-(a[0]+tt*dx),Y-(a[1]+tt*dy))
def hsv(o):
    f=o[...,:3]/255.;mx=f.max(2);mn=f.min(2);d=mx-mn;S=np.where(mx>0,d/np.maximum(mx,1e-6),0);r,g,b=f[...,0],f[...,1],f[...,2];h=np.zeros_like(mx);m=d>1e-6
    h=np.where(m&(mx==r),((g-b)/np.maximum(d,1e-6))%6,h);h=np.where(m&(mx==g),(b-r)/np.maximum(d,1e-6)+2,h);h=np.where(m&(mx==b),(r-g)/np.maximum(d,1e-6)+4,h);return h/6.,S,mx
def isgray(o):
    _,S,V=hsv(o);return (S<0.2)&(V>0.2)&(V<0.9)
INDIGO=np.array([30,40,82.]);WHITE=np.array([236,232,222.]);CRIM=np.array([150,20,38.]);GOLD=np.array([214,170,72.])
# ---------------- He (jacket + cargo pants -> kosode top, obi, hakama)
def he_top(X,Y,Z,o):
    lum=np.clip(o[...,:3].mean(2)/77.,0.55,1.3)[...,None];out=o.copy();col=INDIGO[None,None,:]*lum
    col=col*(1+0.05*np.sin(X*420)*np.sin(Y*380))[...,None];front=Z>0
    band=front&((dseg(X,Y,(-0.055,1.46),(0.015,1.20))<0.0065)|(dseg(X,Y,(0.055,1.46),(-0.015,1.20))<0.0065))
    col=np.where(band[...,None],WHITE[None,None,:]*lum,col)
    col=np.where(((Y>1.12)&(Y<1.235))[...,None],CRIM[None,None,:]*lum,col)
    col=np.where(((np.abs(Y-1.235)<0.006)|(np.abs(Y-1.125)<0.006))[...,None],GOLD[None,None,:]*lum,col)
    col=np.where(((Z<0)&(np.abs(X)<0.06)&(Y>1.13)&(Y<1.26))[...,None],(CRIM*1.2)[None,None,:]*lum,col)
    cr=(np.hypot(X-0.07,Y-1.33)<0.016)&front;cb=(np.hypot(X,Y-1.34)<0.03)&(Z<0)
    col=np.where((cr|cb)[...,None],WHITE[None,None,:],col)
    out[...,:3]=np.where(((Y>1.11)&isgray(o))[...,None],col,o[...,:3]);return out
def he_arm(X,Y,Z,o):
    lum=np.clip(o[...,:3].mean(2)/77.,0.7,1.2)[...,None];out=o.copy();out[...,:3]=np.where(isgray(o)[...,None],INDIGO[None,None,:]*lum,o[...,:3]);return out
def he_pants(X,Y,Z,o):
    lum=np.clip(o[...,:3].mean(2)/22.,0.85,1.12)[...,None];base=np.array([40,46,70.])[None,None,:]*lum*0.9
    cx=np.where(X>=0,0.085,-0.085);th=np.arctan2(Z,X-cx);col=np.where((np.abs(np.sin(th*7))<0.10)[...,None],base*0.55,base)
    col=np.where((Y>1.06)[...,None],CRIM[None,None,:]*0.9,col);col=np.where(((Y<0.30)&(Y>0.285))[...,None],GOLD[None,None,:]*0.8,col)
    out=o.copy();out[...,:3]=col;return out
# ---------------- She (jacket + pink skirt + graphic top -> kosode crop top, obi, hakama skirt)
def she_top(X,Y,Z,o):
    h,S,V=hsv(o);out=o.copy();skinpx=(h>0.02)&(h<0.13)&(S>0.15)&(S<0.55)&(V>0.5)
    reg=((Y>1.05)&(Y<1.20))|((Y>=1.20)&(Y<1.24)&(~skinpx))
    lum=np.clip(o[...,:3].mean(2)/60.,0.8,1.15)[...,None];col=INDIGO[None,None,:]*lum;front=Z>0
    band=front&((dseg(X,Y,(-0.05,1.24),(0.012,1.09))<0.0038)|(dseg(X,Y,(0.05,1.24),(-0.012,1.09))<0.0038))
    col=np.where(band[...,None],WHITE[None,None,:],col);col=np.where(((np.hypot(X,Y-1.17)<0.022)&(Z<0))[...,None],WHITE[None,None,:],col)
    out[...,:3]=np.where(reg[...,None],col,o[...,:3]);return out
def she_arm(X,Y,Z,o):
    _,S,V=hsv(o);out=o.copy();dark=(V<0.3)&(Y>1.1);out[...,:3]=np.where(dark[...,None],INDIGO[None,None,:]*1.0,o[...,:3]);return out
def she_skirt(X,Y,Z,o):
    lum=np.clip(o[...,:3].mean(2)/190.,0.85,1.1)[...,None];base=np.array([40,48,92.])[None,None,:]*lum
    th=np.arctan2(Z,X);col=np.where((np.abs(np.sin(th*12))<0.12)[...,None],base*0.6,base)
    col=np.where((Y>0.935)[...,None],CRIM[None,None,:]*lum,col)
    col=np.where(((np.abs(Y-0.935)<0.005)|(np.abs(Y-0.995)<0.004))[...,None],GOLD[None,None,:],col)
    col=np.where((Y<0.725)[...,None],GOLD[None,None,:]*0.9,col)
    col=np.where(((Z<0)&(np.abs(X)<0.05)&(Y>0.93))[...,None],(CRIM*1.25)[None,None,:],col)
    out=o.copy();out[...,:3]=col;return out
CFG={'He':dict(torso=834,torso_i=4,arms=[0,2],arm_p=he_arm,top=he_top,cloth=[6,7,8,9],cloth_p=he_pants,jacket=list(range(10,19))),
     'She':dict(torso=764,torso_i=4,arms=[0,2],arm_p=she_arm,top=she_top,cloth=list(range(20,62)),cloth_p=she_skirt,jacket=[14,15,16,17,18,19])}
def build(g):
    c=CFG[g];src=os.path.join(ROOT,'web','Cultivator_%s.vrm'%g);dst=os.path.join(ROOT,'web','Cultivator_%s_Ronin.vrm'%g)
    j,b=read_glb(src);W=posed_worlds(j);P=prims(j,b)
    body=[p for p in P if 'Body' in p['name']][0];cloth=[p for p in P if 'Shoes' in p['name']][0]
    bi=islands(body);ci=islands(cloth)
    assert (bi==c['torso_i']).sum()==c['torso'],'unexpected model: torso island size changed'
    tex_idx=j['textures'][j['materials'][[m['name'] for m in j['materials']].index(body['name'])]['pbrMetallicRoughness']['baseColorTexture']['index']]['source']
    ibv=j['images'][tex_idx]['bufferView'];t1=np.array(Image.open(io.BytesIO(bv_bytes(j,b,ibv))).convert('RGBA'))
    tb=bake(body,skin(body,W),t1,bi==c['torso_i'],c['top']);tb=bake(body,skin(body,W),tb,np.isin(bi,c['arms']),c['arm_p'])
    tc=bake(cloth,skin(cloth,W),t1,np.isin(ci,c['cloth']),c['cloth_p'])
    tex=tb.copy();m=(tc!=t1).any(2);tex[m]=tc[m]
    buf=io.BytesIO();Image.fromarray(tex).save(buf,'PNG',optimize=True)
    # new index list for the clothing primitive without the jacket triangles
    keep=cloth['idx'][~np.isin(ci,c['jacket'])].astype(np.uint16).ravel()
    pa=j['accessors'][cloth['prim']['indices']];assert pa['componentType']==5123
    data={i:bv_bytes(j,b,i) for i in range(len(j['bufferViews']))}
    data[ibv]=buf.getvalue();data[pa['bufferView']]=keep.tobytes();pa['count']=int(len(keep));pa.pop('byteOffset',None)
    write_glb(j,data,dst);print(g,'->',dst,os.path.getsize(dst),'bytes; jacket triangles removed:',int((np.isin(ci,c['jacket'])).sum()))
if __name__=='__main__':
    for g in (sys.argv[1:] or ['He','She']):build(g)
