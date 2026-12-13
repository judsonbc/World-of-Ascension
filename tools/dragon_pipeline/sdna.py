import struct,pickle
d=open('d.blend','rb').read()
blocks=pickle.load(open('blocks.pkl','rb'))
def parse_dna():
    b=[x for x in blocks if x[0]==b'DNA1'][0];o=b[5];b0=o
    assert d[o:o+4]==b'SDNA';o+=4
    assert d[o:o+4]==b'NAME';n=struct.unpack_from('<i',d,o+4)[0];o+=8
    names=[]
    for _ in range(n):
        e=d.index(b'\0',o);names.append(d[o:e].decode());o=e+1
    o=b0+(((o-b0)+3)&~3)
    assert d[o:o+4]==b'TYPE';n=struct.unpack_from('<i',d,o+4)[0];o+=8
    types=[]
    for _ in range(n):
        e=d.index(b'\0',o);types.append(d[o:e].decode());o=e+1
    o=b0+(((o-b0)+3)&~3)
    assert d[o:o+4]==b'TLEN';o+=4
    tlen=list(struct.unpack_from('<%dH'%len(types),d,o));o+=2*len(types);o=b0+(((o-b0)+3)&~3)
    assert d[o:o+4]==b'STRC';n=struct.unpack_from('<i',d,o+4)[0];o+=8
    structs=[]
    for _ in range(n):
        t,nf=struct.unpack_from('<HH',d,o);o+=4
        fl=[]
        for _ in range(nf):
            ft,fn=struct.unpack_from('<HH',d,o);o+=4;fl.append((types[ft],names[fn]))
        structs.append((types[t],fl))
    return names,types,tlen,structs
names,types,tlen,structs=parse_dna()
S={s[0]:(i,s[1]) for i,s in enumerate(structs)}
if __name__=='__main__':
    for nm in ['Mesh','CustomData','CustomDataLayer','Object','bArmature','Bone','bAction']:
        print(nm,S[nm][0]);
        for f in S[nm][1]:print('   ',f)
