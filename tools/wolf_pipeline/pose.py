import numpy as np
from PIL import Image
from rig import names,par,piv,ix
from rview import render
D=np.load('dec9000.npz');P=D['V'];T=D['F'];col=np.load('dec9000_col.npy');S=np.load('skin.npz');bi=S['bi'];bw=S['bw']
def rot(e):
    x,y,z=e;cx,sx,cy,sy,cz,sz=np.cos(x),np.sin(x),np.cos(y),np.sin(y),np.cos(z),np.sin(z)
    return np.array([[1,0,0],[0,cx,-sx],[0,sx,cx]])@np.array([[cy,0,sy],[0,1,0],[-sy,0,cy]])@np.array([[cz,-sz,0],[sz,cz,0],[0,0,1]])
def skin(pose,pos=None):
    W=[None]*len(names);pos=pos or {}
    for i in range(len(names)):
        e=pose.get(names[i],(0,0,0));M=np.eye(4);M[:3,:3]=rot(e);M[:3,3]=(piv[i]-piv[par[i]]) if par[i]>=0 else piv[i]
        M[:3,3]+=np.array(pos.get(names[i],(0,0,0)));W[i]=(W[par[i]] if par[i]>=0 else np.eye(4))@M
    out=np.zeros_like(P)
    for k in range(4):
        for b in np.unique(bi[:,k]):
            m=(bi[:,k]==b)&(bw[:,k]>0)
            if not m.any():continue
            rest=np.eye(4);rest[:3,3]=piv[b];A=W[b]@np.linalg.inv(rest);out[m]+=bw[m,k][:,None]*(P[m]@A[:3,:3].T+A[:3,3])
    return out
PI=np.pi
def walk(t,mv=1.,f=0.,a=0.,n=0,om=8.5,k=0.72):
    # same structure as mkTiger anim, leg swing scaled by k
    p={};m=min(1,mv);ph=t*om;sp=np.sin(ph)
    for i,(s_,front) in enumerate([('l',1),('r',1),('l',0),('r',0)]):
        sg=1 if i in(0,3) else -1;phi=ph+(0 if sg>0 else PI);sw=np.sin(phi);lift=max(0,-np.cos(phi))*m
        if front:
            ua=sw*.5*m*k;fo=lift*k
            if i==(n&1):ua-=a*1.3;fo+=a*.2
            ua-=f*.08
            p['cl_'+s_]=(sw*.32*m*k,0,0);p['ua_'+s_]=(ua,0,0);p['fa_'+s_]=(fo,0,0);p['hd_'+s_]=(-(ua+fo)*.55,0,0)
        else:
            th=sw*.5*m*k;ca=lift*.62*k;hl=-lift*.28*k
            p['th_'+s_]=(th,0,0);p['ca_'+s_]=(ca,0,0);p['hl_'+s_]=(hl,0,0);p['ft_'+s_]=(-(th+ca+hl)*.5,0,0)
    p['body']=(m*.085+sp*.07*m,np.sin(ph)*.04*m,np.sin(ph+.6)*.065*m)
    p['head']=(a*.3-f*.05,0,0);p['jaw']=(a*.55+f*.1,0,0)
    for kk in range(4):p['tl%d'%kk]=(-.05*m+(.12 if kk==0 else 0)-f*.08,np.sin(t*2.1-kk*.9)*(.18+.1*kk)*(1+f*.7+m*.5),0)
    return p
if __name__=='__main__':
    ims=[]
    for tag,pose in [('rest',{}),('w0',walk(0)),('w1',walk(PI/2/8.5)),('w2',walk(PI/8.5)),('fight',walk(0,0,1,1,0))]:
        Q=skin(pose);ims.append(render(Q,T,col,'side',640,430,rng=(300,0.05,0.7)))
        ims.append(render(Q,T,col,'q',640,430,rng=(300,0.05,0.7)))
    Image.fromarray(np.vstack([np.hstack(ims[i:i+2]) for i in range(0,10,2)])).save('pose.png')
