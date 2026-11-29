# usage: python3 tools/make_outfits.py [ninja gladiator mage robin]      (needs numpy + Pillow; run from the project folder)
# v5_372 class outfits (look outfit 7, like the Cultivator Ronin of v5_371):
#   Night Blade -> NINJA      web/NightBlade_He_Ninja.vrm      web/NightBlade_She_Ninja.vrm
#   Iron Guardian -> GLADIATOR web/IronGuardian_He_Gladiator.vrm web/IronGuardian_She_Gladiator.vrm
#   Spirit Summoner -> MAGE   web/SpiritSummoner_He_Mage.vrm   web/SpiritSummoner_She_Mage.vrm
#   Storm Archer -> ROBIN     web/StormArcher_He_Robin.vrm     web/StormArcher_She_Robin.vrm
# The original avatars are never touched. Each new file = the original with (1) the clothing texture repainted by 3D position (painter functions below),
# (2) some clothing triangles removed, (3) a few extra flat-colour meshes (hat, helmet, headband, scarf ...) skinned to a bone (outfit_lib.py).
import sys,os,io
import numpy as np
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from outfit_lib import *
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
C=lambda *v:np.array(v,dtype=np.float64)

class Ctx:
    def __init__(s,src):
        s.j,s.b=read_glb(os.path.join(ROOT,'web',src+'.vrm'));s.W=posed_worlds(s.j);s.P=prims(s.j,s.b);s.L,s.H=landmarks(s.j,s.W)
        s.vp=[skin(p,s.W) for p in s.P];s.tex={};s.data={i:bv_bytes(s.j,s.b,i) for i in range(len(s.j['bufferViews']))};s.acc=Acc();s.newidx={}
        s.body=[i for i,p in enumerate(s.P) if 'Body' in p['name']][0];s.cloth=[i for i,p in enumerate(s.P) if 'Tops' in p['name']][0]
        s.face=[i for i,p in enumerate(s.P) if 'Face_00_SKIN' in p['name']][0];s.mouth=[i for i,p in enumerate(s.P) if 'FaceMouth' in p['name']][0];s.eyes=[i for i,p in enumerate(s.P) if 'EyeHighlight' in p['name']][0]
        s.isl={i:islands(s.P[i]) for i in (s.body,s.cloth,s.face)};s.bis=body_islands(s.P[s.body],s.vp[s.body],s.isl[s.body],s.L)
        hp=[i for i,p in enumerate(s.P) if 'HairBack' in p['name'] and len(p['idx'])>1000][0];s.hair=hp
        s.hcap=[i for i,p in enumerate(s.P) if 'HairBack' in p['name'] and len(p['idx'])<1000][0]
        # eye / mouth heights from their own triangles (the face primitives share one vertex buffer)
        s.eyeY=s.vp[s.eyes][np.unique(s.P[s.eyes]['idx'])][:,1].mean();s.mouthY=s.vp[s.mouth][np.unique(s.P[s.mouth]['idx'])][:,1].mean()
    def J(s,name):return joint_index(s.j,s.H,name)
    def image(s,pi):
        bv=tex_info(s.j,s.P[pi])
        if bv not in s.tex:s.tex[bv]=np.array(Image.open(io.BytesIO(s.data[bv])).convert('RGBA'))
        return bv
    def paint(s,pi,mask,painter):
        bv=s.image(pi);s.tex[bv]=bake(s.P[pi],s.vp[pi],s.tex[bv],mask,painter)
    def paint_cloth(s,painter,also_body=('torso',)):
        s.paint(s.cloth,np.ones(len(s.P[s.cloth]['idx']),bool),painter)
        for k in also_body:
            ids=s.bis.get(k,[])
            if ids:s.paint(s.body,np.isin(s.isl[s.body],ids),painter)
    def drop_cloth(s,mask):
        keep=s.P[s.cloth]['idx'][~mask];s.set_idx(s.cloth,keep)
    def set_idx(s,pi,tri):
        pr=s.P[pi]['prim'];a=s.j['accessors'][pr['indices']];assert a['componentType']==5123
        users=sum(1 for q in s.j['accessors'] if q.get('bufferView')==a['bufferView']);assert users==1,'index buffer view shared'
        tri=np.asarray(tri,dtype=np.uint16).reshape(-1,3)
        if len(tri)==0:tri=np.zeros((1,3),np.uint16)   # empty -> one degenerate triangle
        s.data[a['bufferView']]=tri.ravel().tobytes();a['count']=int(tri.size);a.pop('byteOffset',None)
    def drop_mouth(s):   # the FaceMouth primitive holds the mouth (centred islands) AND the eyes / brows: only the mouth islands go
        p=s.P[s.mouth];mi=islands(p);v=s.vp[s.mouth];bad=[k for k in range(mi.max()+1) if np.abs(v[np.unique(p['idx'][mi==k].ravel())][:,0]).max()<0.03]
        s.set_idx(s.mouth,p['idx'][~np.isin(mi,bad)])
    def hide_prim(s,pi):s.set_idx(pi,np.zeros((0,3)))
    def skull(s,cut,pad=0.03):
        """ellipsoid (cx,cz,rx,ry,rz) centred at height cut that covers the scalp + the hair near the crown above `cut` (twin tails / ahoge far out to the sides are ignored)"""
        cap=s.vp[s.hcap][np.unique(s.P[s.hcap]['idx'])];hv=s.vp[s.hair][np.unique(s.P[s.hair]['idx'])];hv=hv[np.abs(hv[:,0])<0.115]
        pts=np.vstack([cap[cap[:,1]>cut-0.02],hv[hv[:,1]>cut-0.02]]);band=pts[np.abs(pts[:,1]-(cut+0.012))<0.014]
        x0,x1=band[:,0].min(),band[:,0].max();z0,z1=band[:,2].min(),band[:,2].max();cx,cz=(x0+x1)/2,(z0+z1)/2;rx,rz=(x1-x0)/2,(z1-z0)/2;ry=pts[:,1].max()-cut+0.01
        q=pts[pts[:,1]>cut];f=((q[:,0]-cx)/rx)**2+((q[:,1]-cut)/ry)**2+((q[:,2]-cz)/rz)**2;k=math.sqrt(max(f.max(),1.0))*1.03
        return cx,cz,rx*k,ry*k,rz*k
    def head_fit(s,y,band=0.012):
        v=s.vp[s.hair];q=v[(np.abs(v[:,1]-y)<band)];x0,x1=q[:,0].min(),q[:,0].max();z0,z1=q[:,2].min(),q[:,2].max();return (x0+x1)/2,(z0+z1)/2,(x1-x0)/2,(z1-z0)/2
    def save(s,dst):
        for bv,t in s.tex.items():
            buf=io.BytesIO();Image.fromarray(t).save(buf,'PNG',optimize=True);s.data[bv]=buf.getvalue()
        parts=s.acc.finish()
        if parts:attach(s.j,s.data,parts)
        write_glb(s.j,s.data,os.path.join(ROOT,'web',dst+'.vrm'));print('->',dst,os.path.getsize(os.path.join(ROOT,'web',dst+'.vrm')),'bytes')

# ======================================================================= NINJA (Night Blade)
BLK=C(20,22,30);CHA=C(60,64,80);WRAP=C(108,100,86);WRAPD=C(64,58,50);RED=C(166,26,40);REDD=C(100,14,26);STEEL=C(168,174,188)
def ninja_painter(c):
    L=c.L
    def f(X,Y,Z,o):
        l=lum(o);t=np.clip((l-30)/190,0,1);ax=np.abs(X);base=mixc(BLK,CHA,t*.75)
        sleeve=(ax>L['armX']-0.03)&(Y<L['shY']+0.02)&(Y>L['wristY']-0.14);glove=sleeve&(Y<=L['wristY']+0.035);fore=sleeve&(Y<L['wristY']+0.15)&(~glove)
        legs=(Y<L['hipsY']-0.03)&(~sleeve);shin=legs&(Y<L['ankleY']+0.30)&(Y>L['ankleY']+0.045);foot=legs&(Y<=L['ankleY']+0.045)
        col=base
        # chest: fine mesh armour lines under the open jacket
        n1=np.abs(np.sin((X+Y)*300));n2=np.abs(np.sin((X-Y)*300));net=((n1<.2)|(n2<.2))&(~sleeve)&(Y>L['hipsY']+0.07)&(Y<L['neckY']-0.04)
        col=sel(net,mixc(base,CHA*1.25,.7),col)
        # bandage wraps: forearms and shins, diagonal stripes
        st=np.sin(Y*220+(X+Z)*95)>-0.1
        wrap=np.where(st[...,None],WRAP*np.clip(l[...,None]/110,.75,1.15),WRAPD)
        col=sel(fore|shin,wrap,col);col=sel(glove|foot,mixc(BLK,CHA,t*.5),col)
        col=sel((np.abs(Y-(L['ankleY']+0.045))<0.006)&legs,STEEL*.5,col)
        # red sash with a knot at the back
        sy=L['hipsY']+0.02;sash=(np.abs(Y-sy)<0.048)&(~sleeve)
        col=sel(sash,RED*np.clip(l[...,None]/90,.8,1.2)+0*REDD,col);col=sel(sash&((np.abs(Y-sy)>0.04)),REDD,col)
        col=sel(sash&(Z<-0.02)&(ax<0.05),RED*1.3,col)
        # neck: red scarf, black hood-style collar above
        sc=(Y>L['neckY']-0.045)&(Y<L['neckY']+0.035)&(ax<0.078)&(~sleeve);col=sel(sc,RED*np.clip(l[...,None]/90,.8,1.15),col)
        col=sel((Y>=L['neckY']+0.035)&(~sleeve),mixc(BLK,CHA,t*.4),col)
        out=o.copy();out[...,:3]=col;return out
    return f
def ninja_face(c):
    E,M=c.eyeY,c.mouthY;base=(E+M)/2+0.002
    def f(X,Y,Z,o):
        yt=base+0.55*np.abs(X);cov=np.clip((yt-Y)/0.0035,0,1)*(Z>-0.012);ln=np.abs(np.sin(Y*500+X*60))*.03
        m=BLK+CHA*(0.25+ln[...,None]*6)*np.clip(cov,0,1)[...,None]*0
        out=o.copy();out[...,:3]=mixc(o[...,:3],BLK*1.1+CHA*0.12,cov);return out
    return f
def ninja_acc(c):
    A=c.acc;L=c.L;hj=c.J('head');cj=c.J('chest')
    y=c.eyeY+0.062;cx,cz,rx,rz=c.head_fit(y)
    V,F=lathe([(1,y-0.014),(1,y+0.014)],seg=28,cx=cx,cz=cz,sx=rx+0.006,sz=rz+0.006);V,F=both_sides(V,F);A.add(BLK*1.6,V,F,(hj,))
    V,F=box((cx,y,cz+rz+0.009),(0.058,0.03,0.006));A.add(STEEL,V,F,(hj,))
    V,F=box((cx,y,cz+rz+0.0125),(0.040,0.018,0.003));A.add(CHA*1.2,V,F,(hj,))
    # headband tails
    for sgn in (-1,1):
        pts=[(cx+sgn*0.006,y,cz-rz-0.004),(cx+sgn*0.02,y-0.07,cz-rz-0.05),(cx+sgn*0.03,y-0.15,cz-rz-0.075),(cx+sgn*0.034,y-0.22,cz-rz-0.075)]
        V,F=strip(pts,[0.022,0.026,0.026,0.02],up=(0,0,1));A.add(BLK*1.6,V,F,(hj,))
    # long red scarf tail behind the neck
    z0=-0.098;pts=[(0.0,L['neckY']-0.005,z0),(0.012,L['neckY']-0.09,z0-0.05),(-0.01,L['neckY']-0.19,z0-0.065),(0.014,L['neckY']-0.30,z0-0.07),(-0.004,L['neckY']-0.40,z0-0.07)]
    V,F=strip(pts,[0.04,0.06,0.064,0.06,0.04],up=(0,0,1));A.add(RED,V,F,(cj,))
def build_ninja(g):
    c=Ctx('NightBlade_%s'%g);c.paint_cloth(ninja_painter(c),also_body=('torso','legs'))
    if g=='She':   # the cheek blush decals sit on the eye primitive: drop them, the mask covers that part of the face
        p=c.P[c.eyes];ei=islands(p);v=c.vp[c.eyes];bad=[k for k in range(ei.max()+1) if v[np.unique(p['idx'][ei==k].ravel())][:,1].max()<c.mouthY+0.03];c.set_idx(c.eyes,p['idx'][~np.isin(ei,bad)])
    c.paint(c.face,np.ones(len(c.P[c.face]['idx']),bool),ninja_face(c));c.drop_mouth();ninja_acc(c);c.save('NightBlade_%s_Ninja'%g)


# ======================================================================= GLADIATOR (Iron Guardian)
BRONZE=C(188,138,64);BRONZED=C(124,86,38);LEATH=C(110,70,36);LEATHD=C(66,40,22);GRED=C(160,28,32);GREDD=C(104,16,22);CREAM=C(226,208,172)
def skin_color(c):
    ids=c.bis.get('arms') or c.bis.get('legs')
    if not ids:return C(232,196,178)
    p=c.P[c.body];t=c.tex[c.image(c.body)];h,w=t.shape[:2];tr=p['idx'][np.isin(c.isl[c.body],ids)];uv=p['uv'][np.unique(tr.ravel())]
    px=t[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w).astype(int),0,w-1)][:,:3].astype(float);px=px[px.mean(1)>150];return px.mean(0) if len(px) else C(232,196,178)
def glad_body(c,SK):
    L=c.L
    def f(X,Y,Z,o):
        ax=np.abs(X);l=lum(o);out=o.copy();col=o[...,:3].copy()
        arm=(ax>L['armX']-0.035)&(Y<L['shY']+0.03)&(Y>L['wristY']-0.14);torso=(~arm)&(Y>L['hipsY']-0.03);leg=(~arm)&(Y<=L['hipsY']-0.03)
        shade=1+0.05*np.sin(Y*90+X*20)
        base=np.broadcast_to(SK,col.shape)*shade[...,None]
        # chest + belly shading: centre line, pecs, abs rows
        mus=1-0.07*(np.abs(X)<0.004)-0.05*((np.abs(np.sin((Y-L['hipsY'])*70))<0.08)&(np.abs(X)<0.06)&(Y>L['hipsY']+0.06)&(Y<L['chestY']))
        tcol=base*mus[...,None]
        # leather harness: two crossing straps with a bronze disc
        a=dseg(X,Y,(-0.115,L['neckY']-0.03),(0.085,L['hipsY']+0.05))<0.014;b=dseg(X,Y,(0.115,L['neckY']-0.03),(-0.085,L['hipsY']+0.05))<0.014
        e=(dseg(X,Y,(-0.115,L['neckY']-0.03),(0.085,L['hipsY']+0.05))<0.0035)|(dseg(X,Y,(0.115,L['neckY']-0.03),(-0.085,L['hipsY']+0.05))<0.0035)
        strap=(a|b)&torso;tcol=sel(strap,LEATHD*(.9+.2*(l[...,None]>120)),tcol);tcol=sel(strap&e,LEATH*1.15,tcol)
        cy=(L['neckY']-0.03+L['hipsY']+0.05)/2;disc=(np.hypot(X,Y-cy)<0.03)&(Z>0)|(np.hypot(X,Y-cy)<0.03)&(Z<0)
        tcol=sel(disc&torso,BRONZE*(1+.15*(np.hypot(X,Y-cy)<0.012)[...,None]),tcol);tcol=sel(disc&torso&(np.abs(np.hypot(X,Y-cy)-0.03)<0.004),BRONZED,tcol)
        # bronze belt
        by=L['hipsY']+0.025;belt=(np.abs(Y-by)<0.04)&torso;tcol=sel(belt,BRONZE*(.85+.2*(np.sin(X*160)>0.7)[...,None]),tcol);tcol=sel(belt&(np.abs(np.abs(Y-by)-0.04)<0.006),BRONZED,tcol)
        col=sel(torso,tcol,col)
        # bracers on the forearms, a leather band on the upper arm
        br=arm&(Y<L['elbowY']+0.02)&(Y>L['wristY']+0.03);acol=base
        acol=sel(br,BRONZE*(.9+.15*(np.abs(np.sin(Y*140))>0.8)[...,None]),acol);acol=sel(br&((Y<L['wristY']+0.04)|(Y>L['elbowY']+0.01)),BRONZED,acol)
        acol=sel(arm&(np.abs(Y-(L['elbowY']+0.12))<0.018),LEATHD,acol);col=sel(arm,acol,col)
        # greaves on the shins and sandal laces
        gr=leg&(Y<L['kneeY']+0.035)&(Y>L['ankleY']+0.06);lcol=base
        lcol=sel(gr,BRONZE*(.85+.25*np.exp(-((ax-L['legX'])/0.02)**2*0)[...,None]),lcol);lcol=sel(gr&(Z>0.0)&(np.abs(ax-L['legX'])<0.008),BRONZE*1.18,lcol)
        lcol=sel(gr&((Y<L['ankleY']+0.07)|(Y>L['kneeY']+0.02)),BRONZED,lcol)
        lace=leg&(Y<=L['ankleY']+0.06)&(np.abs(np.sin((Y+Z*0.8)*150))<0.22);lcol=sel(lace,LEATH,lcol);lcol=sel(leg&(Y<=L['ankleY']-0.01),LEATH*np.clip(l[...,None]/80,.7,1.2),lcol);col=sel(leg,lcol,col)
        out[...,:3]=col;return out
    return f
def glad_shoes(c):
    def f(X,Y,Z,o):
        l=lum(o);out=o.copy();out[...,:3]=LEATH*np.clip(l[...,None]/70,.7,1.2)*(1-0.3*(np.abs(np.sin(X*90+Z*60))<0.25)[...,None]);return out
    return f
def glad_dress(c):   # Iron Guardian She: the dress becomes a bronze cuirass over a red tunic skirt, bronze greave boots
    L=c.L
    def f(X,Y,Z,o):
        l=lum(o);ax=np.abs(X);th=np.arctan2(Z,X);t=np.clip(l/150,.55,1.25)[...,None]
        sleeve=(ax>L['armX']-0.02)&(Y<L['shY']+0.03)&(Y>L['shY']-0.17);skirt_top=L['hipsY']+0.045
        col=GRED*t
        top=(Y>skirt_top)&(~sleeve);plate=top&(ax<0.085)
        col=sel(top,BRONZE*np.clip(l[...,None]/100,.7,1.2),col)
        col=sel(plate&(np.abs(np.sin((Y-L['chestY'])*95))<0.1),BRONZED,col)
        col=sel(top&(ax>=0.085),LEATH*np.clip(l[...,None]/90,.75,1.2),col)
        col=sel(sleeve,LEATH*np.clip(l[...,None]/90,.75,1.2),col);col=sel(sleeve&(Y<L['shY']-0.02),BRONZE,col)
        sk=(Y<=skirt_top)&(Y>L['kneeY']-0.02)&(~sleeve);stripe=np.sin(th*16)>0.0
        col=sel(sk,np.where(stripe[...,None],GRED*t,GREDD*t),col)
        col=sel(sk&(np.abs(Y-(skirt_top-0.012))<0.014),BRONZE,col)
        hem=(Y<=L['kneeY']+0.04)&(Y>L['kneeY']-0.06)&(~sleeve)&(Y>0.33);col=sel(hem&sk,BRONZE*np.clip(l[...,None]/110,.7,1.15),col)
        boot=(Y<=0.33)&(~sleeve)&(Y>L['ankleY']+0.045);col=sel(boot,BRONZE*np.clip(l[...,None]/100,.7,1.15),col)
        col=sel(boot&(np.abs(np.sin(Y*110))<0.12),BRONZED,col);col=sel((Y<=L['ankleY']+0.045)&(~sleeve),LEATH*np.clip(l[...,None]/90,.7,1.2),col)
        col=sel(sleeve&(Y<L['wristY']+0.05),BRONZED,col)
        out=o.copy();out[...,:3]=col;return out
    return f
def glad_acc(c,g):
    A=c.acc;L=c.L;hj=c.J('head');cj=c.J('chest');pj=c.J('hips');k=L['neckY']/1.49
    # ---- crested helmet: bronze dome that covers the hair above the forehead, brim ring, red fin crest
    cut=c.eyeY+0.042;cx,cz,rx,ry,rz=c.skull(cut)
    V,F=dome(cx,cut,cz,rx,ry,rz);A.add(BRONZE,V,F,(hj,))
    V,F=lathe([(1.0,cut-0.012),(1.02,cut+0.006)],seg=28,cx=cx,cz=cz,sx=rx*1.01,sz=rz*1.01);V,F=both_sides(V,F);A.add(BRONZED,V,F,(hj,))
    n=14;pts=[];wid=[]
    for i in range(n+1):
        u=i/n;zz=cz+rz*0.97*(1-2*u);hh=cut+ry*math.sqrt(max(0,1-((zz-cz)/rz)**2/0.97**2))*1.0+0.004
        pts.append((cx,hh+0.5*(0.03+0.03*math.sin(math.pi*u)),zz));wid.append(0.03+0.03*math.sin(math.pi*u))
    for dx in (-0.007,0.007):
        V,F=strip([(p[0]+dx,p[1],p[2]) for p in pts],wid,up=(1,0,0));A.add(GRED,V,F,(hj,))
    V,F=box((cx,cut+ry*0.98,cz+0.0),(0.026,0.012,rz*1.2));A.add(BRONZED,V,F,(hj,))
    # ---- bronze pauldron on one shoulder (follows the upper arm)
    ua=c.J('leftUpperArm') if abs(c.vp[c.body][:,0].max())>0 else 0
    sx=c.W[c.H['leftUpperArm']][:3,3];sx0=posed_worlds(c.j,0.0)[c.H['leftUpperArm']][:3,3]
    V,F=dome(sx0[0],sx0[1]-0.012,sx0[2],0.092*(0.8+0.2*k),0.075*(0.8+0.2*k),0.085*(0.8+0.2*k),seg=22,rings=6);A.add(BRONZE,V,F,(ua,))
    V,F=lathe([(1.0,sx0[1]-0.016),(1.03,sx0[1]-0.008)],seg=24,cx=sx0[0],cz=sx0[2],sx=0.095*(0.8+0.2*k),sz=0.088*(0.8+0.2*k));V,F=both_sides(V,F);A.add(BRONZED,V,F,(ua,))
    if g=='He':   # leather + bronze kilt (pteryges) around the hips
        y0=L['hipsY']+0.04;y1=L['hipsY']-0.20;N=18;rxk,rzk=0.178,0.135
        for i in range(N):
            a0=2*math.pi*i/N;a1=2*math.pi*(i+1)/N
            V,F=lathe([(1.0,y0),(1.12,(y0+y1)/2),(1.26,y1)],seg=1,cx=0,cz=0.004,sx=rxk,sz=rzk,a0=a0,a1=a1);A.add(LEATH if i%2==0 else LEATHD,V,F,(pj,))
        V,F=lathe([(1.2,y1+0.012),(1.27,y1-0.002)],seg=28,cx=0,cz=0.004,sx=rxk,sz=rzk);V,F=both_sides(V,F);A.add(BRONZE,V,F,(pj,))
        V,F=lathe([(1.0,y0-0.012),(1.04,y0+0.022)],seg=28,cx=0,cz=0.004,sx=rxk,sz=rzk);V,F=both_sides(V,F);A.add(BRONZED,V,F,(pj,))

# ----------------------------------------------------------------------- TUXEDO (Iron Guardian He): ivory dinner jacket, black satin lapels / trousers, burgundy cummerbund, bow tie, rose
IVO=C(238,233,220);SATIN=C(22,22,30);BURG=C(118,22,44);WHITE=C(248,248,250)
def tux_jacket(c):
    L=c.L
    def f(X,Y,Z,o):
        l=lum(o)/255.;ax=np.abs(X);hy=L['hipsY'];ny=L['neckY']
        fold=0.9+0.1*np.sin(X*70+Y*9)+0.25*l;col=IVO*np.clip(fold,.8,1.05)[...,None]
        front=Z>0
        la=dseg(ax,Y,(0.075,ny-0.02),(0.05,hy+0.12))
        lap=(la<0.014)&front&(Y>hy+0.1);col=sel(lap,SATIN*(0.9+0.5*l[...,None]),col)
        shirt=front&(ax<0.052)&(Y>hy+0.09)&(Y<ny-0.02)&(~lap);col=sel(shirt,WHITE*(0.96+0.04*np.sin(X*160))[...,None],col)
        col=sel(shirt&(np.abs(X)<0.004)&(np.abs(np.sin(Y*60))<0.2),SATIN*1.5,col)      # studs
        by=hy+0.04;cum=(np.abs(Y-by)<0.05)&(ax<L['armX']-0.03);col=sel(cum,BURG*(0.8+0.3*(np.abs(np.sin(Y*190))>0.5))[...,None],col)
        col=sel(cum&(np.abs(np.abs(Y-by)-0.05)<0.005),SATIN*1.3,col)
        arm=(ax>L['armX']-0.03)&(Y<L['shY']+0.02);col=sel(arm&(Y<L['wristY']+0.06),WHITE*(0.95+0.05*np.sin(Y*120))[...,None],col)
        col=sel(arm&(np.abs(Y-(L['wristY']+0.06))<0.006),SATIN*1.4,col)
        col=sel(Y>ny-0.015,WHITE,col)
        out=o.copy();out[...,:3]=col;return out
    return f
def tux_trousers(c):
    L=c.L
    def f(X,Y,Z,o):
        l=lum(o)/255.;ax=np.abs(X);col=SATIN*(0.7+1.6*l[...,None])
        st=(ax>L['legX']+0.03)&(ax<L['legX']+0.047)&(Y<L['hipsY']-0.03);col=sel(st,C(44,44,58),col)
        col=sel(Y<0.075,C(10,10,14)+C(40,40,52)*(np.abs(np.sin(X*90))>0.9)[...,None],col)   # patent shoes
        out=o.copy();out[...,:3]=col;return out
    return f
def tux_cravat(c):
    def f(X,Y,Z,o):
        l=lum(o)/255.;out=o.copy();out[...,:3]=WHITE*np.clip(0.8+0.6*l[...,None],.8,1.0);return out
    return f
def tux_acc(c):
    A=c.acc;L=c.L;cj=c.J('chest');cp=c.P[c.cloth];ci=c.isl[c.cloth];v=c.vp[c.cloth]
    cr=v[np.unique(cp['idx'][np.isin(ci,[0,3,5])].ravel())];bx,by,bz=0.0,cr[:,1].mean(),cr[:,2].max()+0.006
    BOW=C(20,20,28)
    for sg in (-1,1):
        V=np.array([(bx+sg*0.005,by,bz),(bx+sg*0.05,by+0.026,bz-0.012),(bx+sg*0.05,by-0.026,bz-0.012)]);V,F=both_sides(V,[(0,1,2)]);A.add(BOW,V,F,(cj,))
    V,F=box((bx,by,bz+0.002),(0.016,0.02,0.012));A.add(C(40,40,54),V,F,(cj,))
    q=v[(np.abs(v[:,1]-(L['chestY']+0.12))<0.03)&(np.abs(v[:,0])<0.1)];rz=q[:,2].max()+0.006   # red rose on the left lapel
    V,F=lathe([(0.0,-0.012),(0.012,-0.004),(0.014,0.006),(0.0,0.014)],seg=10,cx=0.075,cz=rz);V=V+np.array([0,L['chestY']+0.12,0]);A.add(C(200,28,48),V,F,(cj,))
    V,F=lathe([(0.0,-0.004),(0.007,0.0),(0.0,0.007)],seg=8,cx=0.075,cz=rz+0.008);V=V+np.array([0,L['chestY']+0.125,0]);A.add(C(240,80,96),V,F,(cj,))
def build_tuxedo():
    c=Ctx('IronGuardian_He');ci=c.isl[c.cloth]
    jk=np.isin(ci,[6,15,17,12,13,14,7,8,9,10,1,2,11]);tr=np.isin(ci,[16,18]);cv=np.isin(ci,[0,3,5]);rest=~(jk|tr|cv)
    c.paint(c.cloth,jk,tux_jacket(c));c.paint(c.cloth,tr|rest,tux_trousers(c));c.paint(c.cloth,cv,tux_cravat(c))
    for k,fn in (('torso',tux_jacket(c)),('legs',tux_trousers(c))):
        ids=c.bis.get(k,[])
        if ids:c.paint(c.body,np.isin(c.isl[c.body],ids),fn)
    tux_acc(c);c.save('IronGuardian_He_Tuxedo')
# ----------------------------------------------------------------------- EVENING GOWN (Iron Guardian She): ivory bodice, black satin skirt, burgundy sash, black bow, red rose - pairs with the He tuxedo
def gown_painter(c):
    L=c.L
    def f(X,Y,Z,o):
        l=lum(o)/255.;ax=np.abs(X);th=np.arctan2(Z,X);hy=L['hipsY'];top=hy+0.045
        sleeve=(ax>L['armX']-0.02)&(Y<L['shY']+0.03)&(Y>L['shY']-0.17)
        fold=np.clip(0.9+0.1*np.sin(X*60+Y*11)+0.3*l,.8,1.05)[...,None]
        col=SATIN*(0.7+1.5*l[...,None])*(0.85+0.3*(np.sin(th*14)>0)[...,None])        # black satin skirt with soft pleats
        up=(Y>top)&(~sleeve);col=sel(up,IVO*fold,col)
        col=sel(up&(np.abs(X)<0.004)&(np.abs(np.sin(Y*70))<0.18),SATIN*1.5,col)     # buttons
        col=sel(sleeve,IVO*fold,col);col=sel(sleeve&(Y<L['shY']-0.14),SATIN*1.3,col)
        sash=(np.abs(Y-(top+0.005))<0.03)&(~sleeve);col=sel(sash,BURG*(0.8+0.3*(np.abs(np.sin(Y*190))>0.5))[...,None],col)
        col=sel(sash&(np.abs(np.abs(Y-(top+0.005))-0.03)<0.005),SATIN*1.3,col)
        hem=(Y<L['kneeY']+0.04)&(Y>0.335)&(~sleeve)&(Y<top);col=sel(hem,IVO*np.clip(0.75+0.5*l[...,None],.8,1.05),col)
        col=sel(hem&(np.abs(Y-(L['kneeY']+0.04))<0.01),BURG,col)
        boot=(Y<=0.33)&(~sleeve);col=sel(boot,C(14,14,20)+C(46,46,60)*(np.abs(np.sin(X*80+Y*40))>0.9)[...,None],col)
        col=sel(boot&(np.abs(Y-0.33)<0.012),IVO,col)
        col=sel(Y>L['neckY']-0.012,IVO,col)
        out=o.copy();out[...,:3]=col;return out
    return f
def gown_acc(c):
    A=c.acc;L=c.L;cj=c.J('chest');pj=c.J('hips');cp=c.P[c.cloth];v=c.vp[c.cloth];idx=np.unique(cp['idx'].ravel());v=v[idx]
    q=v[(np.abs(v[:,1]-(L['neckY']-0.025))<0.02)&(np.abs(v[:,0])<0.04)];bx,by,bz=0.0,L['neckY']-0.025,q[:,2].max()+0.006;BOW=C(20,20,28);k=L['neckY']/1.49
    for sg in (-1,1):
        V=np.array([(bx+sg*0.004,by,bz),(bx+sg*0.04,by+0.02,bz-0.01),(bx+sg*0.04,by-0.02,bz-0.01)]);V,F=both_sides(V,[(0,1,2)]);A.add(BOW,V,F,(cj,))
    V,F=box((bx,by,bz+0.002),(0.013,0.016,0.01));A.add(C(40,40,54),V,F,(cj,))
    q=v[(np.abs(v[:,1]-(L['chestY']+0.02))<0.03)&(np.abs(v[:,0])<0.09)];rz=q[:,2].max()+0.005;ry=L['chestY']+0.02
    q=v[(np.abs(v[:,1]-(L['chestY']+0.075))<0.03)&(np.abs(v[:,0]-0.045)<0.03)];rz=q[:,2].max()+0.005;ry=L['chestY']+0.075
    V,F=lathe([(0.0,-0.01),(0.011,-0.003),(0.012,0.005),(0.0,0.012)],seg=10,cx=0.045,cz=rz);V=V+np.array([0,ry,0]);A.add(C(200,28,48),V,F,(cj,))
    # big burgundy bow at the back of the waist with two tails
    zb=v[(np.abs(v[:,1]-(L['hipsY']+0.05))<0.03)&(np.abs(v[:,0])<0.06)][:,2].min()-0.006;yy=L['hipsY']+0.05
    for sg in (-1,1):
        V=np.array([(sg*0.004,yy,zb),(sg*0.07,yy+0.04,zb-0.012),(sg*0.07,yy-0.04,zb-0.012)]);V,F=both_sides(V,[(0,1,2)]);A.add(BURG,V,F,(pj,))
        P=[(sg*0.015,yy-0.01,zb-0.004),(sg*0.03,yy-0.08,zb-0.02),(sg*0.045,yy-0.16,zb-0.03)];V,F=strip(P,[0.025,0.03,0.03],up=(0,0,1));A.add(BURG,V,F,(pj,))
def build_gown():
    c=Ctx('IronGuardian_She');c.paint_cloth(gown_painter(c),also_body=());gown_acc(c);c.save('IronGuardian_She_Gown')
def build_gladiator(g):
    if g=='He':return build_tuxedo()
    return build_gown()
    c=Ctx('IronGuardian_%s'%g)
    if g=='He':
        SK=skin_color(c);cp=c.P[c.cloth];ci=c.isl[c.cloth];cen=c.vp[c.cloth][cp['idx']].mean(1)[:,1]
        c.drop_cloth(np.isin(ci,[0,3,5,16,18])|(np.isin(ci,[6,15,17,12])&(cen<c.L['hipsY']+0.02)))   # cravat, trousers, coat tails
        c.paint(c.cloth,np.ones(len(cp['idx']),bool),glad_body(c,SK))
        for k in ('torso','arms','legs'):
            ids=c.bis.get(k,[])
            if ids:c.paint(c.body,np.isin(c.isl[c.body],ids),glad_body(c,SK))
    else:
        c.paint_cloth(glad_dress(c),also_body=())
    glad_acc(c,g);c.save('IronGuardian_%s_Gladiator'%g)


# ======================================================================= shared colour tools for the repaints that keep the original design (Mage, Robin)
def ramp(t,stops):
    t=np.clip(t,0,1);xs=[p for p,_ in stops];out=np.zeros(t.shape+(3,))
    for ch in range(3):out[...,ch]=np.interp(t,xs,[c[ch] for _,c in stops])
    return out
def hide_ears(c):   # rabbit / cat ear accessories would poke through a hat
    for i,p in enumerate(c.P):
        if 'Accessory_' in p['name'] and 'Ear' in p['name']:c.hide_prim(i)
def hat_dir_shear(V,y0,H,back):   # bend a cone backwards: z -= back * t^2
    V=V.copy();t=np.clip((V[:,1]-y0)/H,0,1);V[:,2]-=back*t*t;return V

# ======================================================================= MAGE (Spirit Summoner)
RAMP_ROBE=[(0,C(12,14,48)),(.22,C(28,34,104)),(.5,C(58,76,170)),(.78,C(142,170,234)),(1,C(236,240,255))]
VIOL=C(96,44,150);GOLD=C(236,194,84);GOLDD=C(150,108,36)
def mage_painter(c,g):
    L=c.L
    def f(X,Y,Z,o):
        h,S,V=hsv(o);l=lum(o)/255.;ax=np.abs(X)
        col=ramp(l,RAMP_ROBE)
        accent=(S>0.38)&((h<0.06)|(h>0.72))        # reds / magentas / pinks of the old design -> violet lining and ribbons
        col=sel(accent,mixc(C(60,24,110),C(176,100,224),np.clip(l*1.5,0,1)),col)
        gold=(S>0.3)&(h>=0.06)&(h<0.2);col=sel(gold,mixc(GOLDD,C(252,222,120),np.clip(l*1.3,0,1)),col)
        stars=((np.sin(X*520+Z*70)*np.sin(Y*470+X*60)*np.sin(Z*500+Y*80))>0.86)&(l<0.55)&(~gold)
        col=sel(stars,C(255,228,150),col)
        sy=L['hipsY']+0.035;sash=(np.abs(Y-sy)<0.03)&(ax<L['armX']-0.02)&(Y>L['hipsY'])
        col=sel(sash,VIOL*(.85+.3*l[...,None]),col);col=sel(sash&(np.abs(np.abs(Y-sy)-0.03)<0.006),GOLD,col)
        out=o.copy();out[...,:3]=col;return out
    return f
def mage_acc(c,g):
    A=c.acc;L=c.L;hj=c.J('head');pj=c.J('hips');k=L['neckY']/1.49
    cut=c.eyeY+0.05;cx,cz,rx,ry,rz=c.skull(cut);rx*=1.04;rz*=1.04;GEM=C(90,170,255)
    V,F=lathe([(1.0,cut-0.009),(1.0,cut+0.009)],seg=30,cx=cx,cz=cz,sx=rx,sz=rz);V,F=both_sides(V,F);A.add(GOLD,V,F,(hj,))
    V,F=lathe([(1.0,cut-0.011),(1.0,cut-0.008)],seg=30,cx=cx,cz=cz,sx=rx*1.004,sz=rz*1.004);V,F=both_sides(V,F);A.add(GOLDD,V,F,(hj,))
    # front peak with a big blue gem, small star-points either side
    for dx,h in ((0,0.045),(-0.05,0.028),(0.05,0.028),(-0.09,0.016),(0.09,0.016)):
        zz=cz+rz*math.sqrt(max(0.05,1-(dx/rx)**2))
        V=np.array([(cx+dx-0.013,cut+0.006,zz),(cx+dx+0.013,cut+0.006,zz),(cx+dx,cut+0.006+h,zz)]);V,F=both_sides(V,[(0,1,2)]);A.add(GOLD,V,F,(hj,))
    V,F=lathe([(0.0,cut-0.012),(0.014,cut+0.002),(0.0,cut+0.024)],seg=4,cx=cx,cz=cz+rz*1.02,sx=1,sz=0.6);A.add(GEM,V,F,(hj,))
    # spell book on the hip
    bx=0.185*(0.75+0.25*k);by=L['hipsY']-0.06;V,F=box((bx,by,0.0),(0.04,0.15*k+0.03,0.11*k+0.03));A.add(C(96,40,40),V,F,(pj,))
    V,F=box((bx+0.021,by,0.0),(0.004,0.13*k+0.025,0.095*k+0.025));A.add(GOLD,V,F,(pj,))
def build_mage(g):
    c=Ctx('SpiritSummoner_%s'%g);c.paint_cloth(mage_painter(c,g),also_body=('torso',));mage_acc(c,g);c.save('SpiritSummoner_%s_Mage'%g)

# ======================================================================= ROBIN (Storm Archer)
RAMP_GREEN=[(0,C(12,30,16)),(.25,C(30,70,36)),(.55,C(54,116,54)),(.85,C(120,172,92)),(1,C(210,228,168))]
RAMP_HOSE=[(0,C(52,36,24)),(.4,C(104,76,46)),(.8,C(170,130,84)),(1,C(210,176,122))]
RAMP_LEATH=[(0,C(60,38,20)),(.5,C(120,80,42)),(1,C(190,140,76))];CREAMR=C(232,218,182)
def robin_painter(c,g):
    L=c.L
    def f(X,Y,Z,o):
        h,S,V=hsv(o);l=lum(o)/255.;ax=np.abs(X)
        col=ramp(l,RAMP_GREEN)
        gold=(S>0.3)&(h>=0.06)&(h<0.2);col=sel(gold,ramp(l*1.2,RAMP_LEATH),col)
        light=(S<0.25)&(V>0.6);col=sel(light,CREAMR*np.clip(l[...,None]*1.1,.75,1.1),col)
        arm=(ax>L['armX']-0.03)&(Y<L['shY']+0.02)&(Y>L['wristY']-0.14)
        low=(Y<L['hipsY']-0.02)&(~arm)&(S<0.35)&(V<0.45) if g=='He' else (Y<-1)
        col=sel(low,ramp(l*1.6+0.1,RAMP_HOSE),col)
        boot=(Y<L['ankleY']+0.19)&(~arm);col=sel(boot,ramp(l*1.4+0.05,RAMP_LEATH)*0.85,col)
        col=sel(boot&(np.abs(Y-(L['ankleY']+0.19))<0.012),RAMP_LEATH[2][1]*.8,col)
        by=L['hipsY']+0.03;belt=(np.abs(Y-by)<0.026)&(~arm)&(Y>L['hipsY']-0.01);col=sel(belt,ramp(l+0.15,RAMP_LEATH)*1.0,col)
        col=sel(belt&(Z>0)&(ax<0.03)&(np.abs(Y-by)<0.02),C(224,184,84),col)
        sw=(dseg(X,Y,(-0.12,L['neckY']-0.04),(0.085,L['hipsY']+0.045))<0.011);col=sel(sw&(Y>L['hipsY']+0.04)&(~arm),RAMP_LEATH[1][1]*(.8+.3*l[...,None]),col)
        wr=arm&(Y<L['wristY']+0.075);col=sel(wr,ramp(l+0.15,RAMP_LEATH),col);col=sel(wr&(np.abs(Y-(L['wristY']+0.075))<0.007),C(200,160,80),col)
        out=o.copy();out[...,:3]=col;return out
    return f
def robin_acc(c,g):
    A=c.acc;L=c.L;hj=c.J('head');sj=c.J('spine');k=L['neckY']/1.54
    cut=c.eyeY+0.05;cx,cz,rx,ry,rz=c.skull(cut);rx*=1.03;rz*=1.03;CAP=C(40,98,52);CAPD=C(26,66,36);FEA=C(214,44,44);FEAL=C(238,230,210)
    prof=[(1.0,cut-0.004),(0.98,cut+0.03),(0.86,cut+0.07),(0.62,cut+0.105),(0.3,cut+0.125),(0.0,cut+0.13)]
    V,F=lathe(prof,seg=26,cx=cx,cz=cz,sx=rx,sz=rz);V=hat_dir_shear(V,cut,0.13,0.035);A.add(CAP,V,F,(hj,))
    # turned-up brim: front half arc, flipped up at the front, wraps round to the sides
    V,F=lathe([(1.0,cut-0.016),(1.22,cut-0.008),(1.46,cut+0.03)],seg=18,cx=cx,cz=cz,sx=rx,sz=rz,a0=-0.35*math.pi,a1=1.35*math.pi);V,F=both_sides(V,F);A.add(CAPD,V,F,(hj,))
    V,F=lathe([(1.0,cut-0.012),(1.04,cut+0.012)],seg=28,cx=cx,cz=cz,sx=rx*1.03,sz=rz*1.03);V,F=both_sides(V,F);A.add(C(120,80,40),V,F,(hj,))
    # long feather tucked in at the side
    pts=[(cx+rx*0.9,cut+0.03,cz+0.02),(cx+rx*1.08,cut+0.10,cz-0.015),(cx+rx*1.02,cut+0.17,cz-0.085),(cx+rx*0.8,cut+0.21,cz-0.16),(cx+rx*0.5,cut+0.215,cz-0.225)]
    V,F=strip(pts,[0.028,0.045,0.05,0.042,0.02],up=(0,0,1));A.add(FEA,V,F,(hj,))
    V,F=strip([(p[0],p[1]+0.004,p[2]) for p in pts],[0.006]*5,up=(0,0,1));A.add(FEAL,V,F,(hj,))
    # quiver on the back (hangs from the spine) with arrows
    R=rotm(0,0,0.42);piv=np.array([-0.075,L['chestY']-0.02,-0.15])
    V,F=lathe([(0.034*k+0.006,-0.16),(0.036*k+0.006,0.12)],seg=14,cap_bot=True);V=xf(V,R,t=piv);V,F=both_sides(V,F);A.add(C(112,72,38),V,F,(sj,))
    V,F=lathe([(0.0375*k+0.006,0.09),(0.0375*k+0.006,0.115)],seg=14);V=xf(V,R,t=piv);V,F=both_sides(V,F);A.add(C(214,176,84),V,F,(sj,))
    for i,(ox,oz) in enumerate([(-0.012,0.0),(0.011,0.006),(0.0,-0.012),(0.016,-0.01),(-0.014,0.012)]):
        V,F=lathe([(0.0035,0.10),(0.0035,0.23+0.01*i)],seg=6,cx=ox,cz=oz);V=xf(V,R,t=piv);A.add(C(222,206,170),V,F,(sj,))
        V,F=box((ox,0.225+0.01*i,oz),(0.02,0.045,0.004));V=xf(V,R,t=piv);A.add(FEA if i%2==0 else C(60,130,70),V,F,(sj,))
def build_robin(g):
    c=Ctx('StormArcher_%s'%g);c.paint_cloth(robin_painter(c,g),also_body=('torso','legs') if g=='He' else ('legs',))
    hide_ears(c);robin_acc(c,g);c.save('StormArcher_%s_Robin'%g)

BUILD={'ninja':build_ninja,'gladiator':build_gladiator,'mage':build_mage,'robin':build_robin}
if __name__=='__main__':
    for k in (sys.argv[1:] or list(BUILD)):
        for g in ('He','She'):BUILD[k](g)
