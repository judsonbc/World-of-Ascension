import numpy as np,math
from pose import *
from PIL import Image
sin=math.sin
def anim(t,mv,ff,a):
    I={};om=21;f=sin(t*om);m=min(1,mv*1.4)
    for s,sg in (('l',1),('r',-1)):
        amp=.34+ff*.12+a*.1
        I['uw_'+s+'0']=(0,sg*f*.06,sg*(.1+f*amp));I['uw_'+s+'1']=(0,0,sg*(sin(t*om-.5)*.12*(1+ff*.5)-.04));I['uw_'+s+'2']=(0,0,sg*sin(t*om-1)*.16*(1+ff*.5))
        I['lw_'+s+'0']=(0,sg*sin(t*om+.4)*.06,sg*(-.05+sin(t*om+.4)*amp*.9));I['lw_'+s+'1']=(0,0,sg*sin(t*om-.1)*.13);I['lw_'+s+'2']=(0,0,sg*sin(t*om-.7)*.16)
        lp=sg*1.1;lg=.12 if s=='l' else .3
        I['th_'+s]=(lg+m*.25+sin(t*2.1+lp)*.05,0,sg*-.03);I['ca_'+s]=(.45+m*.2+sin(t*2.3+lp)*.06,0,0);I['ft_'+s]=(.55,0,0)
        for k in range(3):
            I['sk_%s%d'%(s,k)]=(sin(t*2.4+k*.7+lp)*.05+m*.12,0,sg*sin(t*1.9+k*.8+lp)*.04)
            I['bk_%s%d'%(s,k)]=(sin(t*2.2-k*.6+lp)*.07+m*.22+ff*.05,0,sg*sin(t*1.7-k*.7+lp)*.05)
    I['arm_l']=(-.15+sin(t*1.8)*.04,0,-1.2);I['fore_l']=(0,-.5+sin(t*2)*.05,0)
    I['arm_r']=(-.5+sin(t*2.6)*.07-a*1.1,0,1.15);I['fore_r']=(0,.85+sin(t*2.6+.6)*.08-a*.25,0)
    I['neck']=(sin(t*1.9)*.02+a*.05,sin(t*1.1)*.05,0);I['head']=(sin(t*1.7)*.04+a*.12,sin(t*1.1)*.1,sin(t*1.5)*.04)
    for k in range(4):I['pa%d'%k]=(sin(t*2.6-k*.5)*.1+m*.18,sin(t*1.9-k*.6)*.12,sin(t*1.5-k*.5)*.06)
    for k in range(3):I['pb%d'%k]=(sin(t*2.3-k*.6+1)*.09+m*.15,sin(t*1.7-k*.5+1)*.1,0)
    return I
def tfor(phase):  # time where sin(t*21)=phase sign
    return (math.pi/2)/21 if phase>0 else (3*math.pi/2)/21
frames=[('wings up',tfor(1),0,0,0),('wings down',tfor(-1),0,0,0),('flying',tfor(1),1,0,0),('attack',tfor(1),0,1,1)]
ims=[]
for n,t,mv,ff,a in frames:
    im=draw(anim(t,mv,ff,a),size=400,views=('front','side'));ims.append(im)
M=Image.new('RGB',(800*2,400*2))
for i,im in enumerate(ims):M.paste(im,((i%2)*800,(i//2)*400))
M.save('/home/claude/anims.png')
