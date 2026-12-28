"""PvP duel simulator to compare Power formulas. Basic attacks only: no skills, shields, heals, pets or class matchups."""
import numpy as np
rng=np.random.default_rng(1)
CRIT=1.8
def build():
    lv=int(rng.integers(600,1001)); U=rng.uniform
    return dict(lv=lv, atk=np.exp(U(np.log(40e3),np.log(160e3))), df=np.exp(U(np.log(15e3),np.log(50e3))), hp=np.exp(U(np.log(300e3),np.log(900e3))),
        crit=U(.2,.75), cdb=lv*.05+U(0,80), aspd=U(0,60), eva=min(50,5+lv*.02+U(0,20)), cev=min(75,lv*.03+U(0,30)), cdr=min(90,lv*.03+U(0,30)),
        pab=lv*.03+U(0,40), pdr=min(75,lv*.03+U(0,30)),
        # monster-only stats: they do nothing in a duel
        bab=lv*.05+U(0,60), mab=lv*.04+U(0,60), bsa=lv*.04+U(0,60), bdr=min(75,lv*.03+U(0,30)), mdr=min(75,lv*.03+U(0,30)), bsd=min(75,lv*.03+U(0,30)), acc=U(0,60), spd=U(0,25), qrg=U(0,3))
def defred(df,lv): return min(.75,df/(df+10+lv*3))
def ttk(a,b,n=200):
    """seconds for a to kill b (server 'phit' then the victim's hurtPlayer), n fights"""
    gap=min(a['lv']-b['lv'],100); eff=b['lv']+gap; D=np.clip(gap/400,0,1); cap=(.1+.9*D)*b['hp']
    H=400
    c=rng.random((n,H))<a['crit']
    d=a['atk']*np.where(c,CRIT+a['cdb']/100,1)*rng.uniform(.9,1.1,(n,H))*(1+a['pab']/100)
    d=np.minimum(d*.5*(1-defred(b['df'],eff)),cap)
    turned=rng.random((n,H))<b['cev']/100*(1-D)
    d=np.where(c, np.where(turned, d/CRIT, d*(1-(1-1/CRIT)*b['cdr']/100*(1-D))), d)*(1-b['pdr']/100*(1-D))
    dodge=max(0,b['eva']-max(0,a['lv']-b['lv'])*.4)/100*(1-D)
    d[rng.random((n,H))<dodge]=0
    cum=np.cumsum(d,1)
    hits=np.where(cum[:,-1]>=b['hp'],(cum>=b['hp']).argmax(1)+1,H)
    return (hits-1)*.55/(1+min(60,a['aspd'])/100)+rng.random(n)*.05
def current(p):
    off=.8*p['crit']*100+.2*p['cdb']+.8*p['aspd']+.5*p['acc']+.2*p['bab']+.3*p['pab']+.5*p['mab']+.4*p['bsa']+2*p['qrg']
    dfn=.8*(p['eva']-5)+.2*p['cev']+.2*p['cdr']+.2*p['bdr']+.3*p['pdr']+.5*p['mdr']+.4*p['bsd']+.3*p['spd']
    return p['atk']*6*(1+off/100)+(p['df']*4+p['hp']*.25)*(1+dfn/100)
def plain(p): return p['atk']*6+p['df']*4+p['hp']*.25
def proposed(p):
    c=min(.75,p['crit']); M=CRIT+p['cdb']/100
    dps=p['atk']*(1+c*(M-1))*(1+p['pab']/100)*(1+min(60,p['aspd'])/100)/.55
    # damage taken from a standard attacker (50% crit, 250% crit damage)
    rc,rM=.5,2.5; t=p['cev']/100
    crit_hit=t*rM/CRIT+(1-t)*rM*(1-(1-1/CRIT)*p['cdr']/100)
    taken=(1-defred(p['df'],p['lv']))*(1-p['eva']/100)*(1-p['pdr']/100)*((1-rc)+rc*crit_hit)/((1-rc)+rc*rM)
    return np.sqrt(dps*p['hp']/taken)
P=[build() for _ in range(600)]
pairs=[rng.choice(600,2,replace=False) for _ in range(4000)]
win=np.array([(ttk(P[i],P[j])<ttk(P[j],P[i])).mean() for i,j in pairs])
clear=np.abs(win-.5)>.4
for name,f in [('current',current),('plain ATK/DEF/HP',plain),('proposed',proposed)]:
    s=np.array([f(p) for p in P]); r=np.array([s[i]/s[j] for i,j in pairs])
    ok=(r>1)==(win>.5); upset=((r>1.2)&(win<.1))|((r<1/1.2)&(win>.9))
    print(f'{name:18s} picks the usual winner {ok.mean():.1%} | one-sided fights {ok[clear].mean():.1%} | stronger by 20%+ yet almost always loses {upset.sum()/max(1,((r>1.2)|(r<1/1.2)).sum()):.1%}')
def final(p): return 1.5*proposed(p)*np.exp(.0018*(p['lv']-1000))
s=np.array([final(p) for p in P]); r=np.array([s[i]/s[j] for i,j in pairs])
print(f"in the game (with level factor) picks the usual winner {((r>1)==(win>.5)).mean():.1%} | one-sided fights {((r>1)==(win>.5))[clear].mean():.1%}")
