import sys;sys.path.insert(0,'.')
import numpy as np,pickle,json,base64,struct,time
from PIL import Image
from decim import decimate
S=0.2;Q=768.0;TARGET=int(sys.argv[1]) if len(sys.argv)>1 else 3400
D=pickle.load(open('tiger.pkl','rb'));R=pickle.load(open('R.pkl','rb'));B=D['bones'];vw=D['vw']
V=D['V']@R.T                       # (left, up, forward), model cm
bp=lambda n:R@np.array(B[n]['pos'])
cx=np.mean([bp(n)[0] for n in('Bip01 Pelvis','Bip01 Spine','Bip01 Spine1','Bip01 Spine2','Bip01 Neck','Bip01 Head')])
ymin=V[:,1].min();zc=(np.mean([bp('Bip01 L Hand')[2],bp('Bip01 R Hand')[2]])+np.mean([bp('Bip01 L Foot')[2],bp('Bip01 R Foot')[2]]))/2
off=np.array([-cx,-ymin,-zc]);print('offset',off.round(1))
g=lambda p:(np.asarray(p)+off)*S
groups=[]
def G(n,o,p):groups.append((n,o,p))
G('body',['Bip01 Pelvis'],None);G('spine',['Bip01 Spine'],'body');G('spine1',['Bip01 Spine1'],'spine');G('spine2',['Bip01 Spine2'],'spine1')
G('neck',['Bip01 Neck'],'spine2');G('head',['Bip01 Head','Bone02','Bone02(mirrored)'],'neck')
G('jaw',['Bone01','Bone03','Bone04','Bone05'],'head');G('ear_l',['Bip01 Ponytail1'],'head');G('ear_r',['Bip01 Ponytail2'],'head')
for s,S2 in(('l','L'),('r','R')):
    G('cl_'+s,['Bip01 %s Clavicle'%S2],'spine2');G('ua_'+s,['Bip01 %s UpperArm'%S2],'cl_'+s);G('fa_'+s,['Bip01 %s Forearm'%S2],'ua_'+s);G('hd_'+s,['Bip01 %s Hand'%S2,'Bip01 %s Finger0'%S2],'fa_'+s)
    G('th_'+s,['Bip01 %s Thigh'%S2],'body');G('ca_'+s,['Bip01 %s Calf'%S2],'th_'+s);G('hl_'+s,['Bip01 %s HorseLink'%S2],'ca_'+s);G('ft_'+s,['Bip01 %s Foot'%S2,'Bip01 %s Toe0'%S2],'hl_'+s)
G('tl0',['Bip01 Tail'],'body');G('tl1',['Bip01 Tail1'],'tl0');G('tl2',['Bip01 Tail2'],'tl1');G('tl3',['Bip01 Tail3'],'tl2')
names=[x[0] for x in groups];idx={n:i for i,n in enumerate(names)};o2r={}
for n,o,p in groups:
    for ob in o:o2r[ob]=idx[n]
miss=[b for b in B if b not in o2r];assert not miss,miss
piv=[g(bp(o[0])) for n,o,p in groups];parent=[-1 if p is None else idx[p] for n,o,p in groups]
nv0=len(V);RW=np.zeros((nv0,len(groups)))
for v,l in vw.items():
    for bn,w in l:RW[v,o2r[bn]]+=w
top=np.argsort(-RW,1)[:,:4];tw=np.take_along_axis(RW,top,1);tw/=np.maximum(tw.sum(1,keepdims=True),1e-9)
# decimate the UV-expanded mesh
verts=D['verts'];uvs=D['uvs'];tris=D['tris'];pos=g(V[verts])
t0=time.time();npos,ntri,used,keepf=decimate(pos,tris,TARGET,boundary_w=6.0)
ov=verts[used];grp={}
for i,o in enumerate(ov):grp.setdefault(int(o),[]).append(i)
for o,l in grp.items():
    if len(l)>1:npos[l]=npos[l].mean(0)
nuv=uvs[used];print('tris',len(tris),'->',len(ntri),'verts',len(verts),'->',len(npos),'%.1fs'%(time.time()-t0))
bi=top[ov];bw=tw[ov]
print('bbox',npos.min(0).round(1),npos.max(0).round(1),'bones',len(groups))
qp=np.round(npos*Q).astype(np.int16);assert abs(npos*Q).max()<32000
uq=np.clip(np.round(nuv*65535),0,65535).astype(np.uint16)
w8=np.round(bw*255).astype(np.int32);w8[:,0]+=255-w8.sum(1);w8=np.clip(w8,0,255).astype(np.uint8)
blob=struct.pack('<HH',len(npos),len(ntri))+qp.tobytes()+uq.tobytes()+bi.astype(np.uint8).tobytes()+w8[:,:3].tobytes()+ntri.astype(np.uint16).tobytes()
open('tig.b64','w').write(base64.b64encode(blob).decode());print('blob',len(blob),'b64',len(base64.b64encode(blob)))
json.dump([[names[i],parent[i],[round(float(x),3) for x in piv[i]]] for i in range(len(groups))],open('tig_bones.json','w'),separators=(',',':'))
np.savez('pk.npz',P=npos,uv=nuv,T=ntri,bi=bi,bw=bw)
# texture: diffuse + opacity map (Tiger_O) as alpha; colour carried into transparent pixels so filtering never pulls in black
t='/home/claude/tiger/textures/'
def tex(size,q,out):
    a=np.asarray(Image.open(t+'FbxTemp_0001.jpeg').convert('RGB').resize((size,size),Image.LANCZOS),np.float32)/255
    al=np.asarray(Image.open(t+'Tiger_O.jpeg').convert('L').resize((size,size),Image.LANCZOS),np.float32)/255
    al=(al>.5).astype(np.float32)*0+np.clip((al-.25)*2,0,1)
    filled=al>.3;c=a.copy()
    for _ in range(8):
        pad=np.pad(c,((1,1),(1,1),(0,0)));fp=np.pad(filled,1)
        s=sum(np.roll(np.roll(pad,dy,0),dx,1)*np.roll(np.roll(fp,dy,0),dx,1)[...,None] for dy in(-1,0,1) for dx in(-1,0,1))[1:-1,1:-1]
        n=sum(np.roll(np.roll(fp,dy,0),dx,1) for dy in(-1,0,1) for dx in(-1,0,1))[1:-1,1:-1]
        new=(~filled)&(n>0);c[new]=s[new]/n[new][:,None];filled=filled|new
    im=Image.fromarray((np.dstack([c,al])*255).astype(np.uint8),'RGBA');im.save(out,'WEBP',quality=q,method=6,exact=True)
    import os;print('tex',size,q,os.path.getsize(out))
tex(512,72,'tex_tiger.webp')
