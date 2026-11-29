# Shared helpers for tools/make_outfits.py (v5_372 class outfits): landmarks, island picking, accessory meshes added to a VRM.
# Needs numpy + Pillow. Builds on tools/make_ronin.py (GLB reader / writer, posing, texture baking).
import sys,os,io,json,math
import numpy as np
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from make_ronin import read_glb,acc,bv_bytes,write_glb,posed_worlds,prims,skin,islands,bake,hsv,dseg

def lum(o):return o[...,:3].mean(2)
def mixc(a,b,t):
    t=np.asarray(t,dtype=np.float64)[...,None];return np.asarray(a)*(1-t)+np.asarray(b)*t
def sel(m,a,b):  # m = 2D bool mask, a,b = (h,w,3) or (3,) colours
    return np.where(m[...,None],a,b)
def landmarks(j,W):
    H={k:v['node'] for k,v in j['extensions']['VRMC_vrm']['humanoid']['humanBones'].items()}
    p=lambda k:W[H[k]][:3,3]
    L=dict(hipsY=p('hips')[1],chestY=p('chest')[1],neckY=p('neck')[1],headY=p('head')[1],shY=p('leftUpperArm')[1],elbowY=p('leftLowerArm')[1],wristY=p('leftHand')[1],
           kneeY=p('leftLowerLeg')[1],ankleY=p('leftFoot')[1],armX=abs(p('leftUpperArm')[0]),legX=abs(p('leftUpperLeg')[0]),upLegY=p('leftUpperLeg')[1],
           handX=abs(p('leftHand')[0]),headZ=p('head')[2])
    L['top']=0
    return L,H
def body_islands(body,vpos,bi,L):
    """returns dict(torso=[ids], arms=[ids], legs=[ids]) of skin islands of the Body primitive found by position"""
    out=dict(torso=[],arms=[],legs=[],head=[])
    for k in range(bi.max()+1):
        tr=body['idx'][bi==k]
        if len(tr)<40:continue
        q=vpos[np.unique(tr.ravel())];cx=q[:,0].mean();y0,y1=q[:,1].min(),q[:,1].max()
        if abs(cx)<0.03 and y0<L['hipsY']+0.08 and y1>L['chestY'] and len(tr)>150:out['torso'].append(k)
        elif abs(cx)>L['armX']*0.55 and y1<L['shY']+0.06 and y0>L['wristY']-0.12 and y0<L['elbowY']:out['arms'].append(k)
        elif 0.02<abs(cx)<L['legX']*1.8 and y1<L['upLegY']+0.08 and y0<0.25 and len(tr)>150:out['legs'].append(k)
        elif y0>L['neckY']-0.02:out['head'].append(k)
    return out
def tex_info(j,p):
    m=j['materials'][p['prim']['material']];ti=m['pbrMetallicRoughness']['baseColorTexture']['index'];src=j['textures'][ti]['source'];return j['images'][src]['bufferView']

# ------------------------------------------------------------------ accessory meshes (flat colour, skinned rigidly to one bone)
class Acc:
    """collects triangles per material colour; every vertex is bound to one joint (or two with weights)"""
    def __init__(s):s.parts={}
    def add(s,color,V,F,joint,w2=None):
        V=np.asarray(V,dtype=np.float64);F=np.asarray(F,dtype=np.int64);d=s.parts.setdefault(tuple(color),dict(V=[],F=[],J=[],n=0))
        d['V'].append(V);d['F'].append(F+d['n']);d['n']+=len(V)
        d['J'].append(np.tile(np.array([joint[0],joint[1] if len(joint)>1 else 0,0,0]),(len(V),1)) if w2 is None else w2(V))
    def finish(s):
        out=[]
        for col,d in s.parts.items():
            V=np.concatenate(d['V']);F=np.concatenate(d['F']);J=np.concatenate(d['J'])
            N=np.zeros_like(V);fn=np.cross(V[F[:,1]]-V[F[:,0]],V[F[:,2]]-V[F[:,0]])
            for k in range(3):np.add.at(N,F[:,k],fn)
            ln=np.linalg.norm(N,axis=1,keepdims=True);N=N/np.maximum(ln,1e-12);out.append((col,V,N,F,J))
        return out
def lathe(prof,seg=24,cx=0,cz=0,sx=1,sz=1,a0=0,a1=2*math.pi,cap_top=False,cap_bot=False):
    """surface of revolution around the Y axis. prof = [(radius,y),...] bottom to top. returns V,F (outward faces counter-clockwise seen from outside)"""
    full=abs((a1-a0)-2*math.pi)<1e-9;nS=seg if full else seg+1;V=[];F=[]
    for (r,y) in prof:
        for i in range(nS):
            a=a0+(a1-a0)*i/seg;V.append((cx+r*math.cos(a)*sx,y,cz+r*math.sin(a)*sz))
    n=len(prof)
    for k in range(n-1):
        for i in range(seg):
            i2=(i+1)%nS if full else i+1;a=k*nS+i;b=k*nS+i2;c=(k+1)*nS+i;d=(k+1)*nS+i2
            F+= [(a,c,b),(b,c,d)]
    V=np.array(V)
    if cap_top:
        yc=prof[-1][1];V=np.vstack([V,[cx,yc,cz]]);ci=len(V)-1
        for i in range(seg):
            i2=(i+1)%nS if full else i+1;a=(n-1)*nS+i;b=(n-1)*nS+i2;F.append((a,ci,b))
    if cap_bot:
        yc=prof[0][1];V=np.vstack([V,[cx,yc,cz]]);ci=len(V)-1
        for i in range(seg):
            i2=(i+1)%nS if full else i+1;F.append((i,i2,ci))
    return V,np.array(F)
def both_sides(V,F):  # duplicate faces flipped so a thin shell is visible from both sides
    F=np.asarray(F);return V,np.vstack([F,F[:,::-1]])
def strip(pts,widths,up=(0,0,1)):
    """ribbon along a polyline pts (n,3); width per point; the ribbon's width runs along `up`-perpendicular direction"""
    pts=np.asarray(pts,dtype=np.float64);up=np.asarray(up,dtype=np.float64);V=[];F=[]
    for i,p in enumerate(pts):
        t=pts[min(i+1,len(pts)-1)]-pts[max(i-1,0)];t=t/np.linalg.norm(t);s=np.cross(t,up);s=s/np.linalg.norm(s)
        V+= [p-s*widths[i]/2,p+s*widths[i]/2]
    for i in range(len(pts)-1):
        a=2*i;F+= [(a,a+1,a+2),(a+1,a+3,a+2)]
    return both_sides(np.array(V),F)
def box(c,sz):
    cx,cy,cz=c;sx,sy,sz_=[v/2 for v in sz];V=[(cx+a*sx,cy+b*sy,cz+d*sz_) for a in(-1,1) for b in(-1,1) for d in(-1,1)]
    F=[(0,1,3),(0,3,2),(4,6,7),(4,7,5),(0,4,5),(0,5,1),(2,3,7),(2,7,6),(0,2,6),(0,6,4),(1,5,7),(1,7,3)];return np.array(V),np.array(F)
def rotm(ax,ay,az):
    cx,sx=math.cos(ax),math.sin(ax);cy,sy=math.cos(ay),math.sin(ay);cz,sz=math.cos(az),math.sin(az)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
def xf(V,R=None,t=(0,0,0),pivot=(0,0,0)):
    V=np.asarray(V,dtype=np.float64)-np.asarray(pivot)
    if R is not None:V=V@np.asarray(R).T
    return V+np.asarray(pivot)+np.asarray(t)

def joint_index(j,H,name,skin_i=0):
    node=H[name];js=j['skins'][skin_i]['joints']
    return js.index(node)
def attach(j,data,acc_parts,skin_i=0,name='OutfitAcc'):
    """append accessory meshes (list from Acc.finish()) to the glTF: one mesh with one primitive per colour, own accessors / buffer views"""
    prs=[]
    def add_bv(raw,target=None):
        bv={'buffer':0,'byteLength':len(raw)}
        if target:bv['target']=target
        j['bufferViews'].append(bv);data[len(j['bufferViews'])-1]=bytes(raw);return len(j['bufferViews'])-1
    def add_ac(raw,ct,typ,count,target,mm=None):
        a={'bufferView':add_bv(raw,target),'componentType':ct,'count':int(count),'type':typ}
        if mm:a['min'],a['max']=mm
        j['accessors'].append(a);return len(j['accessors'])-1
    for n,(col,V,N,F,J) in enumerate(acc_parts):
        mi=len(j['materials']);j['materials'].append({'name':'%s_%d'%(name,n),'pbrMetallicRoughness':{'baseColorFactor':[c/255. for c in col]+[1.0],'metallicFactor':0.0,'roughnessFactor':1.0},'doubleSided':True})
        Vf=V.astype(np.float32);Nf=N.astype(np.float32);Jw=np.zeros((len(V),4),np.float32);Jw[:,0]=1.0
        pa=add_ac(Vf.tobytes(),5126,'VEC3',len(V),34962,([float(v) for v in Vf.min(0)],[float(v) for v in Vf.max(0)]))
        na=add_ac(Nf.tobytes(),5126,'VEC3',len(V),34962)
        ja=add_ac(J[:,:4].astype(np.uint8).tobytes(),5121,'VEC4',len(V),34962)
        wa=add_ac(Jw.tobytes(),5126,'VEC4',len(V),34962)
        ia=add_ac(F.astype(np.uint16).ravel().tobytes(),5123,'SCALAR',F.size,34963)
        prs.append({'attributes':{'POSITION':pa,'NORMAL':na,'JOINTS_0':ja,'WEIGHTS_0':wa},'indices':ia,'material':mi,'mode':4})
    j['meshes'].append({'name':name,'primitives':prs});mesh=len(j['meshes'])-1
    j['nodes'].append({'name':name,'mesh':mesh,'skin':skin_i});ni=len(j['nodes'])-1
    j['scenes'][j.get('scene',0)]['nodes'].append(ni)

def sheet(Pg):
    """quad grid (ny,nx,3) -> V,F, double sided (cloth / cape)"""
    Pg=np.asarray(Pg,dtype=np.float64);ny,nx=Pg.shape[:2];V=Pg.reshape(-1,3);F=[]
    for y in range(ny-1):
        for x in range(nx-1):
            a=y*nx+x;F+= [(a,a+1,a+nx),(a+1,a+nx+1,a+nx)]
    return both_sides(V,np.array(F))
def dome(cx,cy,cz,rx,ry,rz,seg=26,rings=8,a_max=math.pi/2):
    prof=[(math.cos(a_max*(1-i/rings)*0+ (math.pi/2)*i/rings)*0+math.cos(i/rings*a_max),math.sin(i/rings*a_max)) for i in range(rings+1)]
    return lathe([(r,cy+z*ry) for r,z in prof],seg=seg,cx=cx,cz=cz,sx=rx,sz=rz,cap_top=True)
