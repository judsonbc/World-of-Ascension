import numpy as np,json
# ---- skeleton (model units, +z forward, +y up, l = +x). [name,parent,pivot, segment end (for skin weights), sigma]
XF={'l':.25,'r':-.34};XH={'l':.36,'r':-.30}
B=[]
def add(n,p,pv,end,sg):B.append((n,p,np.array(pv,float),np.array(end,float),sg))
add('body',None,(0,.98,-.50),(0,1.02,-.30),.42)
add('spine','body',(0,1.02,-.30),(0,1.08,-.05),.42)
add('spine1','spine',(0,1.08,-.05),(0,1.10,.20),.42)
add('spine2','spine1',(0,1.10,.20),(0,1.06,.48),.42)
add('neck','spine2',(0,1.06,.48),(0,1.02,.72),.30)
add('head','neck',(0,1.02,.72),(0,.92,1.12),.20)
add('jaw','head',(0,.83,.84),(0,.84,1.10),.07)
add('ear_l','head',(.13,1.26,.80),(.14,1.42,.84),.07)
add('ear_r','head',(-.15,1.26,.80),(-.16,1.42,.84),.07)
for s in('l','r'):
    x=XF[s];xh=XH[s]
    add('cl_'+s,'spine2',(x*.6,1.00,.36),(x,.84,.30),.13)
    add('ua_'+s,'cl_'+s,(x,.84,.30),(x,.47,.20),.12)
    add('fa_'+s,'ua_'+s,(x,.47,.20),(x,.17,.38),.11)
    add('hd_'+s,'fa_'+s,(x,.17,.38),(x,.03,.52),.12)
    add('th_'+s,'body',(xh*.85,.82,-.50),(xh,.50,-.30),.15)
    add('ca_'+s,'th_'+s,(xh,.50,-.30),(xh,.30,-.62),.12)
    add('hl_'+s,'ca_'+s,(xh,.30,-.62),(xh,.10,-.60),.12)
    add('ft_'+s,'hl_'+s,(xh,.10,-.60),(xh,.03,-.42),.12)
add('tl0','body',(0,.88,-.90),(0,.68,-1.0),.11)
add('tl1','tl0',(0,.68,-1.0),(0,.50,-1.07),.14)
add('tl2','tl1',(0,.50,-1.07),(0,.33,-1.10),.13)
add('tl3','tl2',(0,.33,-1.10),(0,.15,-1.12),.12)
names=[b[0] for b in B];ix={n:i for i,n in enumerate(names)};par=[-1 if b[1] is None else ix[b[1]] for b in B];piv=np.array([b[2] for b in B])
def seg_d(P,a,b):
    ab=b-a;t=np.clip(((P-a)@ab)/(ab@ab),0,1);c=a+t[:,None]*ab;return np.linalg.norm(P-c,axis=1)
def weights(P):
    W=np.zeros((len(P),len(B)))
    for i,(n,p,pv,en,sg) in enumerate(B):
        d=seg_d(P,pv,en)
        w=np.exp(-(d/sg)**2*1.0)
        if n=='jaw':w*=(P[:,1]<.88)&(P[:,2]>.86)
        if n.startswith('ear'):w*=(P[:,1]>1.18)&((P[:,0]>0)==(n[-1]=='l'))&(P[:,2]>.62)
        if n=='head':w*=(P[:,2]>.55)
        if n=='neck':w*=(P[:,2]>.30)
        if n.startswith('tl'):w*=(P[:,2]<-.80)*(np.abs(P[:,0])<.20)
        if n.startswith(('th_','ca_','hl_','ft_')):w*=(P[:,2]<0)&((P[:,0]>-0.02)==(n[-1]=='l'))
        if n.startswith(('cl_','ua_','fa_','hd_')):w*=(P[:,2]>-0.02)&((P[:,0]>-0.04)==(n[-1]=='l'))
        W[:,i]=w
    W+=1e-9;W/=W.sum(1,keepdims=True)
    top=np.argsort(-W,1)[:,:4];tw=np.take_along_axis(W,top,1);tw=np.where(tw<.03,0,tw);tw/=np.maximum(tw.sum(1,keepdims=True),1e-9)
    return top,tw
if __name__=='__main__':
    D=np.load('dec9000.npz');P=D['V'];bi,bw=weights(P)
    np.savez('skin.npz',bi=bi,bw=bw)
    # stats: dominant bone counts
    dom=bi[:,0];print({names[k]:int((dom==k).sum()) for k in range(len(B))})
