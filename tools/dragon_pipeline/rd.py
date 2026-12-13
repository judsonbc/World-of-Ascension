import struct,re
from sdna import *
tl={t:tlen[i] for i,t in enumerate(types)}
ptrmap={}
for b in blocks:
    if b[0] not in (b'ENDB',b'DNA1'):ptrmap.setdefault(b[2],b)
def fldinfo(sname):
    out=[];off=0
    for t,n in S[sname][1]:
        ptr=n.startswith('*') or n.startswith('(*')
        m=re.match(r'^\**(\(\*)?([A-Za-z_0-9]+)\)?((\[\d+\])*)',n)
        nm=m.group(2);dims=[int(x) for x in re.findall(r'\[(\d+)\]',n)];cnt=1
        for x in dims:cnt*=x
        sz=(8 if ptr else tl[t])*cnt
        out.append((t,nm,off,cnt,ptr,sz,n.count('*') if not n.startswith('(') else 1));off+=sz
    return out
FI={}
def fi(s):
    if s not in FI:FI[s]=fldinfo(s)
    return FI[s]
def sz(s):return tl[s]
def get(base,sname,name):
    """read a field value at absolute offset base of struct sname"""
    for t,nm,off,cnt,ptr,size,depth in fi(sname):
        if nm==name:
            o=base+off
            if ptr:return struct.unpack_from('<Q',d,o)[0]
            if t=='char' and cnt>1:return d[o:o+cnt].split(b'\0')[0].decode('latin1')
            f={'int':'i','float':'f','short':'h','ushort':'H','uchar':'B','char':'b','int8_t':'b','int64_t':'q','uint':'I','uint8_t':'B','uint16_t':'H','int16_t':'h'}.get(t)
            if f:
                if cnt==1:return struct.unpack_from('<'+f,d,o)[0]
                return list(struct.unpack_from('<%d%s'%(cnt,f),d,o))
            return o  # nested struct: return offset
    raise KeyError(name)
def blk(ptr):return ptrmap.get(ptr)
def dataoff(ptr):
    b=blk(ptr);return b[5] if b else None
def listbase(base,sname,name):
    lb=get(base,sname,name)  # offset of ListBase
    first=struct.unpack_from('<Q',d,lb)[0];return first
def walk(first,stype):
    p=first;out=[]
    while p:
        o=dataoff(p);out.append(o);p=struct.unpack_from('<Q',d,o)[0]
    return out

def idname(o):
    off=[x for x in fi('ID') if x[1]=='name'][0][2];return d[o+off+2:o+off+258].split(b'\0')[0].decode()
def objects():
    out={}
    for b in blocks:
        if b[0]==b'OB\0\0':out[idname(b[5])]=b[5]
    return out
DT={0:'bool',1:'int8',2:'int32',3:'float',4:'float2',5:'float3',6:'int2',7:'color_ubyte',8:'color_float',9:'quat',10:'float4x4',11:'int16_2d',12:'int8x?',}
def mesh_attrs(mo):
    st=get(mo,'Mesh','attribute_storage')
    arr=struct.unpack_from('<Q',d,st)[0];n=struct.unpack_from('<i',d,st+8)[0]
    res={}
    for i in range(n):
        a=dataoff(arr)+i*sz('Attribute')
        nm_ptr=struct.unpack_from('<Q',d,a)[0];nm=d[dataoff(nm_ptr):].split(b'\0')[0].decode() if nm_ptr else None
        dt,dom,stg=struct.unpack_from('<hbb',d,a+8);dp=struct.unpack_from('<Q',d,a+16)[0]
        res[nm]=(dt,dom,stg,dp)
    return res

import numpy as np
def attr_array(a,dtype,shape):
    dt,dom,stg,dp=a
    ab=dataoff(dp)
    p,si,size,single=struct.unpack_from('<QQqb',d,ab)
    o=dataoff(p)
    cnt=size
    arr=np.frombuffer(d,dtype=dtype,count=cnt*int(np.prod(shape)) if shape else cnt,offset=o)
    return arr.reshape((cnt,)+tuple(shape)) if shape else arr, single
def load_mesh(name):
    ob=objects();o=ob[name];me=dataoff(get(o,'Object','data'))
    A=mesh_attrs(me)
    pos,_=attr_array(A['position'],'<f4',(3,))
    cv,_=attr_array(A['.corner_vert'],'<i4',())
    mi,s1=attr_array(A['material_index'],'<i4',()) if 'material_index' in A else (None,0)
    uv,_=attr_array(A['UVMap'],'<f4',(2,)) if 'UVMap' in A else (None,0)
    fo=dataoff(get(me,'Mesh','poly_offset_indices'));nf=get(me,'Mesh','totpoly')
    offs=np.frombuffer(d,'<i4',count=nf+1,offset=fo)
    return o,me,pos,cv,offs,mi,uv
