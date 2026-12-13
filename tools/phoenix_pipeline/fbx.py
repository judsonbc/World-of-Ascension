import struct,zlib
class N:
    __slots__=('name','props','kids')
    def __init__(s,n):s.name=n;s.props=[];s.kids=[]
    def get(s,n):
        for k in s.kids:
            if k.name==n:return k
    def all(s,n):return [k for k in s.kids if k.name==n]
def parse(path):
    d=open(path,'rb').read();ver=struct.unpack_from('<I',d,23)[0];big=ver>=7500
    pos=27
    def rd(pos):
        if big:end,np_,pl,nl=struct.unpack_from('<QQQB',d,pos);hs=25
        else:end,np_,pl,nl=struct.unpack_from('<IIIB',d,pos);hs=13
        if end==0:return None,pos+hs
        name=d[pos+hs:pos+hs+nl].decode('latin1');p=pos+hs+nl;n=N(name)
        for _ in range(np_):
            t=chr(d[p]);p+=1
            if t=='Y':n.props.append(struct.unpack_from('<h',d,p)[0]);p+=2
            elif t=='C':n.props.append(d[p]);p+=1
            elif t=='I':n.props.append(struct.unpack_from('<i',d,p)[0]);p+=4
            elif t=='F':n.props.append(struct.unpack_from('<f',d,p)[0]);p+=4
            elif t=='D':n.props.append(struct.unpack_from('<d',d,p)[0]);p+=8
            elif t=='L':n.props.append(struct.unpack_from('<q',d,p)[0]);p+=8
            elif t in 'fdlib':
                ln,enc,cl=struct.unpack_from('<III',d,p);p+=12
                raw=d[p:p+cl];p+=cl
                if enc:raw=zlib.decompress(raw)
                code={'f':'f','d':'d','l':'q','i':'i','b':'b'}[t]
                import array;a=array.array(code);a.frombytes(raw[:ln*a.itemsize]);n.props.append(a)
            elif t=='S':
                ln=struct.unpack_from('<I',d,p)[0];p+=4;n.props.append(d[p:p+ln].decode('latin1'));p+=ln
            elif t=='R':
                ln=struct.unpack_from('<I',d,p)[0];p+=4;n.props.append(d[p:p+ln]);p+=ln
        while p<end:
            k,p=rd(p)
            if k is None:continue
            n.kids.append(k)
        return n,end
    root=N('root')
    while pos<len(d)-200:
        n,pos=rd(pos)
        if n is None:break
        root.kids.append(n)
    return root,ver
if __name__=='__main__':
    root,ver=parse('source/allanimationphoenix.fbx');print('version',ver,[k.name for k in root.kids])
    obj=root.get('Objects')
    from collections import Counter
    print(Counter(k.name for k in obj.kids))
    for k in obj.kids:
        if k.name in('Geometry','Model','Material','Texture','Deformer','AnimationStack','Video'):
            if k.name=='Deformer' and k.props[2]=='Cluster':continue
            print(k.name,k.props[0],k.props[1],k.props[2] if len(k.props)>2 else '')
