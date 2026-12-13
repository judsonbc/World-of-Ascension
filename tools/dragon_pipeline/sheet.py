import sys;sys.path.insert(0,'.')
from posetest import *
from PIL import Image
def W(wu,wl,wt):
    p={}
    for s,sg in (('l',1),('r',-1)):
        p['wu_'+s]=(0,sg*wu[1],sg*wu[0]);p['wl_'+s]=(0,sg*wl[1],sg*wl[0]);p['wt_'+s]=(0,sg*wt[1],sg*wt[0])
    return p
def sheet(poses,out,views=('gside','gtop','gfront')):
    ims=[]
    for tag,pose in poses:
        Q=skin(pose);row=[]
        for v in views:
            render(Q,T,col,v,'_t.png',W=420,H=330);row.append(Image.open('_t.png').copy())
        ims.append(row)
    w=sum(i.size[0] for i in ims[0]);h=sum(r[0].size[1] for r in ims)
    S=Image.new('RGB',(w,h))
    y=0
    for r in ims:
        x=0
        for i in r:S.paste(i,(x,y));x+=i.size[0]
        y+=r[0].size[1]
    S.save(out)
if __name__=='__main__':
    # (z, y) per segment
    sheet([('A',W((-.5,.5),(-1.5,.4),(-1.0,.3))),('B',W((-.7,.8),(-1.9,.6),(-1.5,.5)))],'sheetA.png')
