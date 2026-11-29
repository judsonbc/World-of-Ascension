# usage: python3 tools/make_npc_outfits.py [gate smith merchant]      (needs numpy + Pillow; run from the project folder)
# v5_393 HUB NPCs AS VRM AVATARS: the quest NPCs and the Potion Merchant now use the same VRM bodies as the players, each in its own simple outfit.
#   Gatekeeper (World Gate quest giver)  StormArcher body    -> web/NPC_Gate_He.vrm  web/NPC_Gate_She.vrm      slate-teal guard coat, gold trim, ivory
#   Smith (quest smith by the anvil)     IronGuardian body   -> web/NPC_Smith_He.vrm web/NPC_Smith_She.vrm     rust work shirt, dark trousers, leather apron with neck strap, gloves
#   Potion Merchant                      SpiritSummoner He   -> web/NPC_Merchant_He.vrm                        burgundy + amber robe, gold trim, green sash, coin pouch
# The player avatars are never touched. Same method as tools/make_outfits.py (repaint the clothing texture by 3D position + a few small flat-colour meshes).
import sys,os,math
import numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from outfit_lib import *
from make_outfits import Ctx,ramp,hide_ears,C

# ----------------------------------------------------------------------- GATEKEEPER: slate-teal guard coat with gold trim
RAMP_TEAL=[(0,C(10,24,30)),(.25,C(22,56,64)),(.55,C(44,104,110)),(.85,C(120,176,170)),(1,C(214,234,226))]
GOLD=C(226,182,74);GOLDD=C(140,100,34);IVORY=C(232,224,204)
def gate_painter(c,g):
    L=c.L
    def f(X,Y,Z,o):
        h,S,V=hsv(o);l=lum(o)/255.;ax=np.abs(X)
        col=ramp(l*1.05,RAMP_TEAL)
        warm=(S>0.3)&((h<0.2)|(h>0.85))                 # the reds / golds of the archer's coat -> gold trim
        col=sel(warm&(l>0.35),mixc(GOLDD,C(250,214,120),np.clip(l*1.2,0,1)),col)
        col=sel(warm&(l<=0.35),ramp(l*0.8,RAMP_TEAL),col)  # dark reds (cape lining) -> deep teal
        light=(S<0.22)&(V>0.62);col=sel(light,IVORY*np.clip(l[...,None]*1.08,.78,1.08),col)
        arm=(ax>L['armX']-0.03)&(Y<L['shY']+0.02)&(Y>L['wristY']-0.14)
        legs=(Y<L['hipsY']-0.04)&(~arm)
        col=sel(legs&(l<0.5)&(~warm),ramp(l*0.7,[(0,C(14,16,20)),(1,C(70,76,86))]),col)     # dark trousers / boots
        by=L['hipsY']+0.03;belt=(np.abs(Y-by)<0.024)&(~arm)&(Y>L['hipsY']-0.01)
        col=sel(belt,C(52,34,22)*(.8+.4*l[...,None]),col);col=sel(belt&(Z>0)&(ax<0.022)&(np.abs(Y-by)<0.017),GOLD,col)
        out=o.copy();out[...,:3]=col;return out
    return f
def gate_acc(c,g):   # thin gold circlet: the only accessory
    A=c.acc;hj=c.J('head');cut=c.eyeY+0.05;cx,cz,rx,ry,rz=c.skull(cut);rx*=1.035;rz*=1.035
    V,F=lathe([(1.0,cut-0.007),(1.0,cut+0.007)],seg=30,cx=cx,cz=cz,sx=rx,sz=rz);V,F=both_sides(V,F);A.add(GOLD,V,F,(hj,))
    zz=cz+rz;V,F=lathe([(0.0,cut-0.009),(0.011,cut),(0.0,cut+0.012)],seg=4,cx=cx,cz=zz+0.002,sx=1,sz=0.6);A.add(C(70,200,170),V,F,(hj,))
def build_gate(g):
    c=Ctx('StormArcher_%s'%g);c.paint_cloth(gate_painter(c,g),also_body=('torso','legs') if g=='He' else ('legs',))
    hide_ears(c);gate_acc(c,g);c.save('NPC_Gate_%s'%g)

# ----------------------------------------------------------------------- SMITH: rust work shirt, dark trousers, long leather apron
RAMP_RUST=[(0,C(36,16,10)),(.3,C(92,40,24)),(.6,C(150,74,42)),(.9,C(206,140,96)),(1,C(232,196,160))]
RAMP_APRON=[(0,C(40,24,14)),(.4,C(88,56,30)),(.75,C(130,88,50)),(1,C(170,124,78))]
RAMP_DARK=[(0,C(16,15,16)),(.5,C(46,42,40)),(1,C(96,90,84))]
def smith_painter(c,g):
    L=c.L;fem=g=='She'
    def f(X,Y,Z,o):
        l=lum(o)/255.;ax=np.abs(X)
        arm=(ax>L['armX']-0.03)&(Y<L['shY']+0.03)&(Y>L['wristY']-0.14)
        col=ramp(0.25+l*0.75,RAMP_RUST)                                  # work shirt (dress for She)
        legs=(Y<L['hipsY']-0.04)&(~arm)
        if not fem:col=sel(legs,ramp(l,RAMP_DARK),col)                  # trousers
        else:col=sel(legs&(Y<L['kneeY']-0.1)&(l<0.4),ramp(0.15+l*0.7,RAMP_DARK),col)   # dark boots
        col=sel(arm&(Y<L['wristY']+0.06),ramp(l*0.9,RAMP_APRON)*0.75,col)           # leather work gloves / cuffs
        # apron: front only, chest to below the knee, a little narrower at the top
        y_top=L['chestY']+0.05;y_bot=L['kneeY']-(0.08 if not fem else 0.02)
        wid=np.where(Y>L['hipsY']+0.06,0.085,0.135)
        ap=(Z>0.0)&(ax<wid)&(Y<y_top)&(Y>y_bot)&(~arm)
        acol=ramp(0.3+l*0.6,RAMP_APRON)*(1-0.06*(np.abs(np.sin(Y*45+X*8))<0.05))[...,None]
        col=sel(ap,acol,col)
        edge=ap&((np.abs(ax-wid)<0.006)|(np.abs(Y-y_bot)<0.007)|(np.abs(Y-y_top)<0.006))
        col=sel(edge,C(54,32,18),col)
        pocket=ap&(ax<0.05)&(np.abs(Y-(L['hipsY']-0.02))<0.035);col=sel(pocket&(np.abs(np.abs(Y-(L['hipsY']-0.02))-0.035)<0.004),C(54,32,18),col)
        # neck strap (front) and the waist tie (all round)
        strap=(Z>0.0)&(Y>=y_top)&(Y<L['neckY']+0.01)&(np.abs(ax-0.055)<0.011)&(~arm);col=sel(strap,C(70,44,24),col)
        tie=(np.abs(Y-(L['hipsY']+0.04))<0.01)&(~arm)&(~ap);col=sel(tie,C(70,44,24),col)
        out=o.copy();out[...,:3]=col;return out
    return f
def smith_acc(c,g):   # small dark cloth cap
    A=c.acc;hj=c.J('head');cut=c.eyeY+0.06;cx,cz,rx,ry,rz=c.skull(cut);rx*=1.03;rz*=1.03
    H=ry+0.008;prof=[(1.0,cut-0.006),(0.98,cut+0.35*H),(0.86,cut+0.65*H),(0.55,cut+0.9*H),(0.0,cut+H)]
    V,F=lathe(prof,seg=26,cx=cx,cz=cz,sx=rx,sz=rz);A.add(C(52,50,54),V,F,(hj,))
    V,F=lathe([(1.0,cut-0.01),(1.03,cut+0.01)],seg=28,cx=cx,cz=cz,sx=rx*1.01,sz=rz*1.01);V,F=both_sides(V,F);A.add(C(34,32,36),V,F,(hj,))
def build_smith(g):
    c=Ctx('IronGuardian_%s'%g);c.paint_cloth(smith_painter(c,g),also_body=('torso','legs') if g=='He' else ())
    smith_acc(c,g);c.save('NPC_Smith_%s'%g)

# ----------------------------------------------------------------------- POTION MERCHANT: burgundy + amber robe, gold trim, green sash, coin pouch
RAMP_WINE=[(0,C(30,8,16)),(.25,C(80,20,36)),(.55,C(140,46,52)),(.85,C(214,150,96)),(1,C(244,224,180))]
def merchant_painter(c,g):
    L=c.L
    def f(X,Y,Z,o):
        h,S,V=hsv(o);l=lum(o)/255.;ax=np.abs(X)
        col=ramp(0.12+l*0.62,RAMP_WINE)
        warm=(S>0.3)&((h<0.2)|(h>0.85))
        col=sel(warm&(l>0.3),mixc(GOLDD,C(250,214,120),np.clip(l*1.2,0,1)),col)        # trim
        col=sel(warm&(l<=0.3),ramp(0.1+l*0.8,RAMP_WINE),col)                              # dark reds stay deep wine
        light=(S<0.15)&(V>0.8);col=sel(light,C(236,214,170)*np.clip(l[...,None]*1.05,.8,1.05),col)
        boot=(Y<L['ankleY']+0.2)&(np.abs(X)<L['armX']-0.03);col=sel(boot,ramp(l*0.8,[(0,C(24,14,10)),(1,C(110,70,40))]),col)
        sy=L['hipsY']+0.035;arm=(ax>L['armX']-0.03)&(Y<L['shY']+0.02);sash=(np.abs(Y-sy)<0.03)&(~arm)&(Y>L['hipsY'])
        col=sel(sash,C(40,104,64)*(.8+.4*l[...,None]),col);col=sel(sash&(np.abs(np.abs(Y-sy)-0.03)<0.006),GOLD,col)
        out=o.copy();out[...,:3]=col;return out
    return f
def merchant_acc(c,g):
    A=c.acc;L=c.L;pj=c.J('hips');k=L['neckY']/1.49
    bx=0.175*(0.75+0.25*k);by=L['hipsY']-0.05
    V,F=lathe([(0.0,-0.05),(0.035,-0.035),(0.04,0.0),(0.026,0.03),(0.012,0.04),(0.02,0.055)],seg=12,cx=bx,cz=0.02);V=V+np.array([0,by,0]);A.add(C(120,82,40),V,F,(pj,))
    V,F=lathe([(1.0,by+0.036),(1.0,by+0.044)],seg=12,cx=bx,cz=0.02,sx=0.016,sz=0.016);V,F=both_sides(V,F);A.add(GOLD,V,F,(pj,))
    # two small potion vials on the other hip (red + blue, like the stall)
    for dz,colr in ((0.03,C(230,70,60)),(-0.02,C(80,150,240))):
        V,F=lathe([(0.0,-0.03),(0.018,-0.022),(0.02,0.0),(0.008,0.012),(0.008,0.026),(0.0,0.03)],seg=10,cx=-bx,cz=dz);V=V+np.array([0,by,0]);A.add(colr,V,F,(pj,))
def build_merchant(g):
    c=Ctx('SpiritSummoner_%s'%g);c.paint_cloth(merchant_painter(c,g),also_body=('torso',));merchant_acc(c,g);c.save('NPC_Merchant_%s'%g)

BUILD={'gate':(build_gate,('He','She')),'smith':(build_smith,('He','She')),'merchant':(build_merchant,('He',))}
if __name__=='__main__':
    for k in (sys.argv[1:] or list(BUILD)):
        fn,gs=BUILD[k]
        for g in gs:fn(g)
