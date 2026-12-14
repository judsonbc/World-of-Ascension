import numpy as np
from ptiger import *
def pose(t,mv=0.,f=0.,a=0.,n=0,om=8.5):
    p={};pos={}
    m=min(1,mv);ph=t*om
    # legs: FL,FR,HL,HR ; diagonal pairs (FL+HR) / (FR+HL)
    for i,(s_,front) in enumerate([('l',1),('r',1),('l',0),('r',0)]):
        sg=1 if i in(0,3) else -1;phi=ph+(0 if sg>0 else np.pi);sw=np.sin(phi);cs=np.cos(phi);lift=max(0,-cs)*m
        if front:
            ua=sw*.5*m;fa=lift*1.0;cl=sw*.2*m
            if i==(n&1) and a>0:   # attack swipe with this paw
                ua-=a*1.3;fa+=a*.2
            ua-=f*.08
            p['cl_'+s_]=(cl,0,0);p['ua_'+s_]=(ua,0,0);p['fa_'+s_]=(fa,0,0);p['hd_'+s_]=(-(ua+fa)*.55,0,0)
        else:
            th=sw*.5*m;ca=lift*.95;hl=-lift*.45
            p['th_'+s_]=(th,0,0);p['ca_'+s_]=(ca,0,0);p['hl_'+s_]=(hl,0,0);p['ft_'+s_]=(-(th+ca+hl)*.5,0,0)
    pos['body']=(0,0,0)
    p['spine']=(0,np.sin(ph)*.05*m,0);p['spine1']=(np.sin(t*1.8)*.012,-np.sin(ph)*.04*m,0);p['spine2']=(-a*.1,0,0)
    p['neck']=(f*.12,-np.sin(ph)*.05*m,0)
    p['head']=(np.sin(t*1.4)*.05+a*.3-f*.05,np.sin(t*.9)*.15*(1-f*.7),0)
    p['jaw']=(a*.55+f*.1,0,0)
    p['ear_l']=(f*.3,0,np.sin(t*3.1)*.06);p['ear_r']=(f*.3,0,-np.sin(t*3.1+1)*.06)
    for k in range(4):
        amp=(.18+.1*k)*(1+f*.7);p['tl%d'%k]=(-.05*m+(.12 if k==0 else 0)-f*.08,np.sin(t*2.1-k*.9)*amp,0)
    return p
if __name__=='__main__':
    import sys
    ph=[0,np.pi/2,np.pi,3*np.pi/2]
    sheet([('w%d'%i,pose(x/8.5,1)) for i,x in enumerate(ph)],'tsheet1.png',views=('front',),W=720,H=300)
