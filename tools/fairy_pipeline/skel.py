import pickle,numpy as np,re
d=pickle.load(open('dae.pkl','rb'));J=d['joints'];IBM=d['IBM'];par=d['par']
BSM=np.array([[0.01,0,0,2.94015e-4],[0,0.01,0,-0.002672859],[0,0,0.01,0.8055047],[0,0,0,1]])
Wj=np.array([np.linalg.inv(m)[:3,3] for m in IBM])        # joint world positions, meters, DAE axes (x left, y back, z up)
def game(p):p=np.asarray(p);return np.stack([p[...,0],p[...,2],-p[...,1]],-1)   # -> x left, y up, z forward
# reduced groups: (name, [joints], parent group)
G=[]
def add(n,js,p):G.append((n,js,p))
add('body',['Bip_Root','Bip001_Footsteps','Bip001_Pelvis','Bip001_Tail'],None)
add('spine',['Bip001_Spine'],'body');add('spine1',['Bip001_Spine1'],'spine');add('neck',['Bip001_Neck'],'spine1')
face=[j for j in J if j in('Bip001_Head','Bip001_HeadNub') or j.startswith('_Bone') or j.startswith('B_') or re.match(r'Bip001_Xtra0[3-6]',j)]
face.sort(key=lambda j:j!='Bip001_Head');add('head',face,'neck')
def chain(names,k,prefix,parent):
    names=[x for x in names if x in J];n=len(names);cut=[round(n*i/k) for i in range(k+1)];prev=parent
    for i in range(k):
        part=names[cut[i]:cut[i+1]]
        if not part:continue
        add('%s%d'%(prefix,i),part,prev);prev='%s%d'%(prefix,i)
chain(['Bip001_Ponytail1']+['Bip001_Ponytail1%d'%i for i in range(1,6)]+['Bip001_Xtra09Opp%02d'%i for i in (7,8,9,10)]+['Bip001_Xtra09OppNub'],4,'pa','head')
chain(['Bip001_Ponytail2']+['Bip001_Ponytail2%d'%i for i in range(1,6)]+['Bip001_Xtra09Nub'],3,'pb','head')
for s,S in (('l','L'),('r','R')):
    add('clav_'+s,['Bip001_%s_Clavicle'%S],'spine1');add('arm_'+s,['Bip001_%s_UpperArm'%S],'clav_'+s);add('fore_'+s,['Bip001_%s_Forearm'%S],'arm_'+s)
    hj=[j for j in J if j.startswith('Bip001_%s_Hand'%S) or j.startswith('Bip001_%s_Finger'%S)];hj.sort(key=lambda j:j!='Bip001_%s_Hand'%S);add('hand_'+s,hj,'fore_'+s)
    add('th_'+s,['Bip001_%s_Thigh'%S],'body');add('ca_'+s,['Bip001_%s_Calf'%S],'th_'+s);add('ft_'+s,['Bip001_%s_Foot'%S,'Bip001_%s_Toe0'%S,'Bip001_%s_Toe0Nub'%S],'ca_'+s)
    chain(['Bip001_%s_SideFin_%d'%(S,i) for i in (1,2,3)]+['Bip001_Xtra08%sNub'%('' if s=='r' else 'Opp')],3,'uw_'+s,'spine1')
    bf=[0,1,2,3] if s=='r' else [1,2,3,4]
    chain(['Bip001_%s_BackFin_%d'%(S,i) for i in bf]+['Bip001_Xtra07%sNub'%('' if s=='r' else 'Opp')],3,'lw_'+s,'spine1')
    x2='Bip001_Xtra02' if s=='r' else 'Bip001_Xtra02Opp'
    chain([x2]+[x2+'%02d'%i for i in range(2,8)] if s=='r' else [x2]+[x2+'%02d'%i for i in range(2,8)],3,'sk_'+s,'th_'+s)
    x1='Bip001_Xtra10' if s=='r' else 'Bip001_Xtra10Opp'
    chain([x1]+[x1+'%02d'%i for i in range(2,9)],3,'bk_'+s,'body')
names=[g[0] for g in G];idx={n:i for i,n in enumerate(names)}
j2r={}
for n,js,p in G:
    for j in js:
        if j not in J:continue
        j2r[j]=idx[n]
missing=[j for j in J if j not in j2r];print('unmapped',missing)
if __name__=='__main__':
    print(len(G),'bones');print(names)
