import numpy as np,pickle,json,base64,struct,os
from skel import *
S=20.0;F=np.array([.78,1,.85])   # slimmer: x and z squeezed (wings keep their span)
g=pickle.load(open('geo.pkl','rb'));parts=g['parts'];RW=g['RW']
allp=np.concatenate([p['pos'] for p in parts])*S
ymin=allp[:,1].min();print('ymin',ymin,'bbox',allp.min(0).round(2),allp.max(0).round(2))
sh=np.array([0,ymin,0])
pos=[];uv=[];bi=[];bw=[];tris=[];counts=[];off=0
for gi,p in enumerate(parts):                      # group order: body, hair+leaves, wand, wings
    P=p['pos']*S-sh;P=P if gi==3 else P*F;pos.append(P);uv.append(p['uv']);w=RW[p['ov']]
    top=np.argsort(-w,1)[:,:4];tw=np.take_along_axis(w,top,1);tw=tw/np.maximum(tw.sum(1,keepdims=True),1e-9)
    bi.append(top);bw.append(tw);tris.append(p['tri']+off);counts.append(len(p['tri']));off+=len(P)
pos=np.concatenate(pos);uv=np.concatenate(uv);bi=np.concatenate(bi);bw=np.concatenate(bw);T=np.concatenate(tris)
print('verts',len(pos),'tris',counts)
q=np.round(pos*768).astype(np.int32);assert abs(q).max()<32000;q=q.astype(np.int16)
uq=np.clip(np.round(uv*65535),0,65535).astype(np.uint16)
w8=np.round(bw*255).astype(np.int32);w8[:,0]+=255-w8.sum(1);w8=np.clip(w8,0,255).astype(np.uint8)
blob=struct.pack('<HHHHH',len(pos),*counts)+q.tobytes()+uq.tobytes()+bi.astype(np.uint8).tobytes()+w8[:,:3].tobytes()+T.astype(np.uint16).tobytes()
print('blob bytes',len(blob))
open('fairy.b64','w').write(base64.b64encode(blob).decode())
piv0=[game(Wj[J.index(js[0])] if js[0] in J else Wj[J.index(next(j for j in js if j in J))])*S-sh for n,js,pp in G]
piv=[v if n[:2] in('uw','lw') else v*F for (n,js,pp),v in zip(G,piv0)]
sk=[[n,(-1 if pp is None else idx[pp]),[round(float(x),3) for x in piv[i]]] for i,(n,js,pp) in enumerate(G)]
json.dump(sk,open('fairy_bones.json','w'),separators=(',',':'))
for f,n in (('tex_body.webp','tb'),('tex_wing.webp','tw'),('tex_wand.webp','td')):
    open(f'fairy_{n}.b64','w').write(base64.b64encode(open(f,'rb').read()).decode())
tot=sum(os.path.getsize(f) for f in ('fairy.b64','fairy_tb.b64','fairy_tw.b64','fairy_td.b64'))+len(open('fairy_bones.json').read())
print('total text bytes',tot)
pickle.dump(dict(pos=pos,uv=uv,bi=bi,bw=bw,T=T,counts=counts,sk=sk),open('pk.pkl','wb'))
