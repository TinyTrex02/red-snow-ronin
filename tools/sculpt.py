"""blender -b --python tools/sculpt.py
Builds the characters and props, bakes ambient shading into vertex colours, slims the scanned models,
and writes assets/models.json + models.bin. Game space: x right, y up, -z forward, feet at y=0."""
import bpy,os,json,math,random
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=np.random.default_rng(7);random.seed(7);TAU=math.tau
LAY=dict(plain=0,wood=1,cedar=2,stone=3,tile=4,concrete=5,plaster=6,metal=7,bark=8,snow=9,straw=10,leather=11,cloth=12,asphalt=13,scales=14,paint=15)
ROLE=dict(none=0,robe=1,trim=2,pants=3,straw=4,scarf=5)
def lin(h): 
    c=np.array([(h>>16&255),(h>>8&255),h&255])/255.;return np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
def smooth(a,b,x): t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
def cat(P,n):
    P=np.asarray(P,float);k=len(P);t=np.linspace(0,k-1,n);i=np.minimum(t.astype(int),k-2);f=(t-i)[:,None];g=lambda j:P[np.clip(j,0,k-1)]
    a,b,c,d=g(i-1),g(i),g(i+1),g(i+2);return .5*((2*b)+(-a+c)*f+(2*a-5*b+4*c-d)*f*f+(-a+3*b-3*c+d)*f**3)
class Mesh:
    def __init__(s): s.p=[];s.u=[];s.c=[];s.m=[];s.r=[];s.w=[];s.f=[];s.n=0
    def add(s,p,f,uv,mat='plain',col=0xffffff,role='none',w=None,rough=1,metal=0,snow=0,shade=None):
        p=np.asarray(p,float).reshape(-1,3);k=len(p);c=np.tile(lin(col) if isinstance(col,int) else np.asarray(col,float),(k,1)) if not isinstance(col,np.ndarray) or col.ndim==1 else col
        if shade is not None: c=c*np.asarray(shade).reshape(-1,1)
        W=np.zeros((k,11))
        if w is None: W[:,0]=1
        elif isinstance(w,int): W[:,w]=1
        else: W=w(p)
        l=LAY[mat] if isinstance(mat,str) else mat
        s.p.append(p);s.u.append(np.asarray(uv,float).reshape(-1,2));s.c.append(c);s.m.append(np.tile([l,metal,rough,snow],(k,1)).astype(float));s.r.append(np.full(k,ROLE[role]));s.w.append(W);s.f.append(np.asarray(f,int).reshape(-1,3)+s.n);s.n+=k;return s
    def grid(s,P,uv,closed=False,**k):  # P: rows x cols x 3
        a,b=P.shape[:2];i=np.arange(a*b).reshape(a,b);q=np.stack([i[:-1,:-1],i[1:,:-1],i[:-1,1:],i[:-1,1:],i[1:,:-1],i[1:,1:]],-1).reshape(-1,3);return s.add(P.reshape(-1,3),q,uv.reshape(-1,2),**k)
    def tube(s,path,rad,n=16,S=24,fold=None,us=1.,cap=True,ref=(1,0,0),arc=(0,TAU),shade=None,**k):
        P=cat(path,n);rr=np.asarray(rad,float);rr=rr if rr.ndim==2 else np.stack([rr,rr],1);r=np.maximum(cat(rr,n),.0005);T=np.gradient(P,axis=0);T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-9
        X=np.asarray(ref,float)-T*(T@np.asarray(ref,float))[:,None];X/=np.linalg.norm(X,axis=1,keepdims=True)+1e-9;Y=np.cross(T,X);th=np.linspace(arc[0],arc[1],S+1);t=np.linspace(0,1,n)
        TH,TT=np.meshgrid(th,t);F=np.zeros_like(TH) if fold is None else fold(TH,TT);Q=P[:,None]+X[:,None]*((r[:,:1]*(1+F))*np.cos(TH))[...,None]+Y[:,None]*((r[:,1:]*(1+F))*np.sin(TH))[...,None]
        L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]);C=TAU*r.mean();uv=np.stack([np.tile(th/TAU*max(1,round(C*us)) if us*C>.6 else th/TAU*C*us,(n,1)),np.tile((L*us)[:,None],(1,S+1))],-1)
        if shade is None and fold is not None: a=F-F.min();shade=(.62+.38*a/(np.ptp(F)+1e-9)).reshape(-1)
        s.grid(Q,uv,shade=shade,**k)
        if cap and arc==(0,TAU):
            for e in (0,-1):
                c=P[e];s.add(np.vstack([c,Q[e]]),[[0,j+1,j+2] for j in range(S)],np.vstack([[0,0],np.stack([np.cos(th),np.sin(th)],1)*r.mean()*us]),**k)
        return s
    def ball(s,c,r,S=16,n=10,rot=None,us=1,f=None,**k):
        r=np.broadcast_to(np.asarray(r,float),3);v=np.linspace(0,math.pi,n+1);u=np.linspace(0,TAU,S+1);U,W=np.meshgrid(u,v);D=np.stack([np.sin(W)*np.cos(U),np.cos(W),np.sin(W)*np.sin(U)],-1);
        if f is not None: D=D*f(D)[...,None]
        Q=D*r
        if rot is not None: Q=Q@rot.T
        return s.grid(Q+np.asarray(c),np.stack([U/TAU*TAU*r.mean()*us,W*r.mean()*us],-1),**k)
    def box(s,size,c,b=.02,rot=None,us=1,**k):  # beveled box
        h=np.asarray(size)/2;b=min(b,h.min()*.9);P=[];F=[];Uv=[]
        for ax in range(3):
            i,j=(ax+1)%3,(ax+2)%3
            for sg in(-1,1):
                gi=[-h[i],-h[i]+b,h[i]-b,h[i]];gj=[-h[j],-h[j]+b,h[j]-b,h[j]];o=len(P)
                for a in gi:
                    for e in gj:
                        q=np.zeros(3);q[ax]=sg*h[ax];q[i]=a;q[j]=e;inner=np.clip(q,-(h-b),h-b);d=q-inner;l=np.linalg.norm(d);q=inner+(d/l*b if l>0 else d);P.append(q);uvq=(q[i],q[j]);Uv.append((uvq[1],uvq[0]) if ax==2 or ax==0 and False else (q[2],q[1]) if ax==0 else (q[0],q[2]) if ax==1 else (q[0],q[1]))
                for a in range(3):
                    for e in range(3): z=o+a*4+e;F+=[[z,z+4,z+1],[z+1,z+4,z+5]] if sg>0 else [[z,z+1,z+4],[z+1,z+5,z+4]]
        P=np.array(P);P=P@rot.T if rot is not None else P;return s.add(P+np.asarray(c),F,np.array(Uv)*us,**k)
    def strands(s,roots,mids,ends,wide,seg=5,curl=.0,jit=.1,us=1.,**k):  # flat tapered ribbons
        n=len(roots);t=np.linspace(0,1,seg+1);P=(1-t)[:,None,None]**2*roots+2*((1-t)*t)[:,None,None]*mids+t[:,None,None]**2*ends;T=np.gradient(P,axis=0);T/=np.linalg.norm(T,axis=2,keepdims=True)+1e-9
        out=(P-P.mean((0,1)));out[...,1]*=.2;out/=np.linalg.norm(out,axis=2,keepdims=True)+1e-9;Sd=np.cross(T,out);Sd/=np.linalg.norm(Sd,axis=2,keepdims=True)+1e-9;Sd=Sd+out*R.uniform(-.7,.7,(1,n,1));wd=(np.broadcast_to(wide,n)*R.uniform(.6,1.3,n))[None,:,None]*(1-t[:,None,None]**2.5*.85)
        Q=np.stack([P-Sd*wd/2,P+Sd*wd/2],2).transpose(1,0,2,3);sh=np.repeat(R.uniform(.55,1.25,n),(seg+1)*2)*np.tile(np.repeat(.6+.4*t,2),n);o=np.arange(n)[:,None]*(seg+1)*2;q=np.array([[2*i,2*i+2,2*i+1,2*i+1,2*i+2,2*i+3] for i in range(seg)]).reshape(-1);F=(o+q).reshape(-1,3)
        L=np.linalg.norm(ends-roots,axis=1)[:,None,None];uv=np.stack([np.broadcast_to(np.array([0,.03])[None,None]+R.random((n,1,1)),(n,seg+1,2)),np.broadcast_to(t[None,:,None]*L*us,(n,seg+1,2))],-1);return s.add(Q.reshape(-1,3),F,uv,shade=sh,**k)
    def cut(s): return tuple(np.concatenate(x) for x in (s.p,s.u,s.c,s.m,s.r,s.w,s.f))
def Rx(a): c,s=math.cos(a),math.sin(a);return np.array([[1,0,0],[0,c,-s],[0,s,c]])
def Ry(a): c,s=math.cos(a),math.sin(a);return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def Rz(a): c,s=math.cos(a),math.sin(a);return np.array([[c,-s,0],[s,c,0],[0,0,1]])
OUT=[]
def finish(name,M,ao=.8,dist=.35,bones=None,flip_check=True):
    p,u,c,m,r,w,f=M.cut() if isinstance(M,Mesh) else M
    key=np.round(p*2e4).astype(np.int64);_,inv=np.unique(key,axis=0,return_inverse=True);inv=inv.reshape(-1)
    fn=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]);N=np.zeros((inv.max()+1,3))
    for k in range(3): np.add.at(N,inv[f[:,k]],fn)
    n=N[inv];n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-12
    # hard edges: where the welded normal disagrees with a vertex's own faces, use its own
    o=np.zeros_like(p)
    for k in range(3): np.add.at(o,f[:,k],fn)
    o/=np.linalg.norm(o,axis=1,keepdims=True)+1e-12;bad=(o*n).sum(1)<.55;n[bad]=o[bad]
    if ao:
        T=BVHTree.FromPolygons(p.tolist(),f.tolist());d=R.normal(size=(20,3));d/=np.linalg.norm(d,axis=1,keepdims=True);occ=np.zeros(len(p));first=np.unique(inv,return_index=True)[1];val=np.zeros(inv.max()+1)
        for i in first:
            v=n[i];a=0.;q=Vector(p[i]+v*.006)
            for e in d:
                e=e if e@v>0 else -e;h=T.ray_cast(q,Vector(e),dist)
                if h[0] is not None: a+=1-h[3]/dist
            val[inv[i]]=a/len(d)
        c=c*(1-ao*np.clip(val[inv]*1.35,0,.95))[:,None]
    OUT.append((name,p,u,c,m,r,w if bones is not None else None,f,n,bones));print('MODEL',name,'verts',len(p),'tris',len(f),flush=True)

# ---------- cloth folds ----------
def folds(specs,am=lambda t:1.):
    def f(th,t):
        o=0
        for k,a,ph,tw in specs: o=o+a*(1-2*np.abs(np.sin((k*th+ph+tw*t)/2))**.8)
        return o*am(t)
    return f
def noise1(th,t,seed,k=3,m=4):
    g=np.random.default_rng(seed);o=0
    for i in range(6): o=o+np.sin(g.integers(1,k+1)*th+g.uniform(0,6.3)+g.uniform(-m,m)*2*t)/6
    return o
# bones: 0 body 1 Lu 2 Ll 3 Ru 4 Rl 5 aLu 6 aLl 7 aRu 8 aRl 9 coat 10 head
HUM=[[0,.88,0],[-.1,.86,0],[-.1,.46,0],[.1,.86,0],[.1,.46,0],[-.2,1.43,0],[-.215,1.17,0],[.2,1.43,0],[.215,1.17,0],[0,1.0,.05],[0,1.52,0]]
def legw(sd,hip=.9,knee=.46,soft=.09):
    a=1 if sd<0 else 3
    def w(p):
        W=np.zeros((len(p),11));k=smooth(knee+soft,knee-soft,p[:,1]);b=smooth(hip-.12,hip+.06,p[:,1]);W[:,a+1]=k*(1-b);W[:,a]=(1-k)*(1-b);W[:,0]=b;return W
    return w
def armw(sd,sh=1.43,el=1.17,x0=.13,x1=.21):
    a=5 if sd<0 else 7
    def w(p):
        W=np.zeros((len(p),11));k=smooth(el+.07,el-.07,p[:,1]);b=1-smooth(x0,x1,np.abs(p[:,0]));b=b*smooth(sh-.2,sh-.05,p[:,1]);W[:,a+1]=k*(1-b);W[:,a]=(1-k)*(1-b);W[:,0]=b;return W
    return w
def coatw(p):
    W=np.zeros((len(p),11));k=smooth(1.0,.8,p[:,1]);W[:,9]=k;W[:,0]=1-k;return W
def legs(M,puff=1.,col=0xffffff,gait=0xb9a88c,foot=0x2a2422):
    for s in(-1,1):
        x=s*.1;M.tube([(x*.8,.95,0),(x*1.05,.74,.01),(x*1.12,.5,.0),(x*1.12,.34,.015),(x*1.08,.25,.02)],[(.1,.115),(.115*puff,.13*puff),(.112*puff,.128*puff),(.1*puff,.115*puff),(.055,.062)],n=30,S=48,us=2.2,
            fold=folds([(9,.05,s,1.5),(14,.03,1,-2),(5,.04,2,5)],lambda t:.35+1.1*np.sin(np.clip(t*1.05,0,1)*3.1416)),mat='cloth',role='pants',col=col,w=legw(s),snow=.25)
        M.tube([(x*1.08,.3,.012),(x*1.06,.2,.016),(x*1.04,.08,.012)],[(.058,.066),(.05,.058),(.041,.05)],n=26,S=20,us=4,fold=lambda th,t:.05*np.abs(np.sin(t*24+th)),mat='cloth',col=gait,w=1*(2 if s<0 else 4))
        b=2 if s<0 else 4
        M.tube([(x*1.04,.1,.05),(x*1.04,.075,.02),(x*1.04,.055,-.05),(x*1.04,.04,-.13),(x*1.02,.034,-.17)],[(.03,.03),(.042,.05),(.043,.036),(.046,.026),(.026,.016)],n=14,S=16,ref=(1,0,0),us=4,mat='cloth',col=foot,w=b)
        M.box((.1,.022,.27),(x*1.04,.014,-.05),b=.01,us=5,mat='straw',col=0x7d6440,w=b)
        for z in(-.1,-.03,.03): M.tube([(x*1.04-.052,.02,z),(x*1.04-.03,.085+(z+.1)*.25,z),(x*1.04+.03,.085+(z+.1)*.25,z),(x*1.04+.052,.02,z)],[.007]*4,n=8,S=6,mat='straw',us=6,col=0xb8935c,w=b)
def torso(M,col=0xffffff,wide=1.):
    M.tube([(0,.9,0),(0,1.02,.0),(0,1.16,-.005),(0,1.32,.004),(0,1.42,.012),(0,1.475,.012),(0,1.51,.005)],[(.145*wide,.115),(.14*wide,.108),(.158*wide,.118),(.178*wide,.125),(.165*wide,.11),(.095,.085),(.062,.066)],n=34,S=56,us=2.2,
        fold=folds([(7,.028,0,4),(4,.03,1,-6),(11,.014,2,3)]),mat='cloth',role='robe',col=col,snow=.3)
    for s in(-1,1): M.tube([(s*.075,1.5,.055),(s*.085,1.47,-.03),(s*.03,1.32,-.125),(-s*.07,1.12,-.122)],[(.012,.026)]*4,n=14,S=10,us=3,mat='cloth',col=0xd8cbb8)
def sleeves(M,cuff=.105,ln=.98,col=0xffffff,role='robe',hands=True,skin=0xa97456):
    for s in(-1,1):
        M.tube([(s*.1,1.445,.01),(s*.17,1.45,.008),(s*.215,1.36,.006),(s*.222,1.18,0),(s*.222,ln+.06,-.005),(s*.222,ln,-.008)],[(.055,.075),(.07,.082),(.066,.08),(.068,.082),(cuff*.92,cuff*1.05),(cuff,cuff*1.15)],n=30,S=40,cap=False,us=2.4,ref=(0,0,1),
            fold=folds([(5,.07,s,7),(8,.035,1,-5),(3,.04,2,9)],lambda t:.4+.8*t),mat='cloth',role=role,col=col,w=armw(s),snow=.3)
        if not hands: continue
        b=6 if s<0 else 8;x=s*.218
        M.tube([(x,1.12,0),(x,1.0,0),(x,.93,0)],[.036,.03,.026],n=16,S=14,us=5,fold=lambda th,t:.05*np.abs(np.sin(t*20+th)),mat='cloth',col=0x3a3130,w=b)
        M.ball((x,.885,-.004),(.026,.045,.04),S=14,n=8,mat='leather',col=skin,w=b,us=3,rough=.8)
        for i in range(4): z=-.036+i*.022;M.tube([(x+s*.012,.868,z),(x+s*.026,.838,z),(x+s*.004,.815,z),(x-s*.018,.835,z)],[.0115,.0115,.0105,.008],n=8,S=7,mat='leather',col=skin,w=b,rough=.8)
        M.tube([(x-s*.01,.9,-.036),(x-s*.026,.868,-.05),(x-s*.012,.842,-.042)],[.012,.011,.008],n=6,S=7,mat='leather',col=skin,w=b,rough=.8)
def head(M,skin=0xa97456,hair=True):
    M.tube([(0,1.46,.0),(0,1.58,-.005)],[.052,.05],n=6,S=16,mat='leather',col=skin,w=10,rough=.8)
    f=lambda D:1-.1*np.clip(-D[...,1],0,1)*np.clip(D[...,2],0,1)+.05*np.exp(-((D[...,1]+.15)**2+(D[...,0])**2)*22)*(D[...,2]<0)*2.2-.05*np.exp(-((D[...,1]-.12)**2*30+(np.abs(D[...,0])-.38)**2*30))*(D[...,2]<0)
    M.ball((0,1.655,-.012),(.078,.112,.098),S=32,n=22,f=f,mat='leather',col=skin,w=10,rough=.75)
    for s in(-1,1): M.ball((s*.03,1.667,-.1),(.015,.0075,.009),S=8,n=6,col=0x0a0605,w=10,rough=.3);M.tube([(s*.012,1.685,-.104),(s*.05,1.692,-.09)],[.004,.003],n=4,S=5,col=0x0d0807,w=10);M.ball((s*.08,1.65,.005),(.012,.03,.018),S=8,n=6,mat='leather',col=skin,w=10)
    if hair:
        n=420;a=R.uniform(-2.4,2.4,n);y=R.uniform(.0,1.,n);r0=np.stack([np.sin(a)*.074*np.sqrt(1-(y*.75)**2),1.655+y*.095,np.cos(a)*.094*np.sqrt(1-(y*.75)**2)-.008],1);en=np.stack([np.sin(a)*R.uniform(.05,.1,n),R.uniform(1.46,1.56,n),np.cos(a)*.07+R.uniform(.03,.075,n)],1);md=(r0+en)/2+np.stack([np.sin(a)*.05,R.uniform(.0,.03,n),np.cos(a)*.045],1);M.strands(r0,md,en,.014,seg=4,mat='cloth',col=0x120c0b,w=10,rough=.6,us=4)
        M.ball((0,1.68,.004),(.082,.1,.1),S=20,n=10,mat='cloth',col=0x0e0908,w=10,us=6,f=lambda D:np.where((D[...,2]<-.45)&(D[...,1]<.55),.86,1.))
def neckcloth(M,role='scarf',col=0xffffff):
    for y,r,h in((1.5,.088,.032),(1.535,.082,.03),(1.475,.1,.028)):
        a=np.linspace(0,TAU,13)[:-1];P=[(math.sin(t)*r*1.02,y+.012*math.sin(t*2+y*40),math.cos(t)*r*1.08-.004) for t in a];P.append(P[0]);M.tube(P,[(h,.026)]*13,n=44,S=14,cap=False,ref=(0,1,0),us=3,fold=lambda th,t:.16*noise1(th,t*3,int(y*1000),4,5),mat='cloth',role=role,col=col,w=lambda p:np.eye(11)[np.zeros(len(p),int)]*.6+np.eye(11)[np.full(len(p),10)]*.4)
def obi(M,r=.158):
    M.tube([(0,.95,0),(0,1.0,0),(0,1.09,0)],[(r,.128),(r+.004,.13),(r,.127)],n=22,S=48,cap=False,us=2,fold=lambda th,t:.022*np.abs(np.sin(t*10+np.sin(th)*.6))+.01*noise1(th,t,5),mat='cloth',role='trim',col=0xffffff,snow=.1)
    for s in(-1,1): M.ball((s*.035,1.035,.142),(.045,.03,.024),S=14,n=8,rot=Rz(s*.35),us=3,mat='cloth',role='trim');M.tube([(s*.012,1.02,.145),(s*.04,.93,.165),(s*.05,.8,.17+s*.012),(s*.065,.68,.175)],[(.02,.006),(.026,.006),(.028,.005),(.03,.004)],n=14,S=10,us=3,mat='cloth',role='trim',w=coatw)
    M.ball((0,1.035,.15),(.024,.032,.022),S=12,n=8,us=3,mat='cloth',role='trim')
def saya(M,side=-1,col=0x140b0b,ang=.42,l=.74):
    d=np.array([side*.1,-math.sin(ang),math.cos(ang)]);d/=np.linalg.norm(d);o=np.array([side*.168,1.04,-.05]);up=np.cross(d,[1,0,0]);up*=np.sign(up[1])
    pt=lambda t:o+d*t+up*(.045*((t-.2)/.5)**2);P=[pt(t) for t in np.linspace(0,l,7)];M.tube(P,[(.013,.022)]*6+[(.011,.019)],n=22,S=16,mat='paint',col=col,rough=1.,us=2,ref=(1,0,0))
    P=[pt(-t) for t in np.linspace(.012,.27,5)];M.tube(P,[(.013,.019),(.012,.017),(.012,.0165),(.0125,.018),(.013,.019)],n=36,S=12,mat='leather',col=0x2c2020,us=6,fold=lambda th,t:.09*np.sign(np.sin(t*50))*np.abs(np.sin(t*50))**.5,ref=(1,0,0))
    M.tube([pt(-.004),pt(-.012)],[(.037,.04),(.037,.04)],n=3,S=18,mat='metal',metal=.9,col=0x9a7a44,rough=.6,ref=(1,0,0))
    M.tube([pt(.1),pt(.13)+[side*.03,-.05,0],pt(.2)+[side*.03,-.09,.0],pt(.26)+[side*.012,-.02,0]],[.006]*4,n=14,S=6,mat='cloth',role='trim',us=6)
def cape(M):
    H=lambda a:.13-.11*smooth(1.7,2.5,np.abs(a))
    def prof(a,t,o=0.):  # drapes over the shoulders, open at the front
        sx=.085+(.255-.085)*np.minimum(1,t*2.1)**.8+.05*t;sz=.085+(.165-.085)*np.minimum(1,t*2.1)**.8+.05*t;y=1.5-.05*np.minimum(1,t*2.1)-.40*np.maximum(0,t-.3)**1.05/.72;return np.stack([np.sin(a)*(sx+o),y+o*.4,np.cos(a)*(sz+o)],-1)
    A,Tt=np.meshgrid(np.linspace(-2.35,2.35,60),np.linspace(0,.94,14));Q=prof(A,Tt);sh=np.repeat(.4,A.size);M.grid(Q,np.stack([A*.25,Tt*.5],-1),mat='straw',role='straw',col=0x9a7c50,shade=sh)
    for lay,(n,t0,t1,o) in enumerate([(620,.3,1.12,.012),(560,.12,.8,.024),(420,0,.5,.034)]):
        a=R.uniform(-2.38,2.38,n);q1=np.clip(t1+R.normal(0,.06,n),.2,1.25);a2=a+R.normal(0,.05,n);r0=prof(a,np.full(n,t0),o);e=prof(a2,q1,o+R.uniform(0,.03,n));m=prof((a+a2)/2,(t0+q1)/2+0*a,o+.02)*2-(r0+e)/2;M.strands(r0,m,e,.0125,seg=5,mat='straw',role='straw',col=0xd2b27c,snow=.55,us=1.2)
    a=np.linspace(-2.3,2.3,15);M.tube([prof(np.array(x),np.array(.02),.03) for x in a],[.013]*15,n=70,S=8,us=8,fold=lambda th,t:.25*np.sin(th*2+t*190),mat='straw',role='straw',col=0xa8834e)
def kasa(M,y=1.79,r=.335,h=.17,col=0xd9b67c,role='straw'):
    n,S=26,110;t=np.linspace(0,1,n);a=np.linspace(0,TAU,S+1);A,Tt=np.meshgrid(a,t);rr=Tt*r*(1+.012*np.sin(A*3+1)+.008*np.sin(A*7));yy=y+h*(1-Tt**.92)-.02*Tt**6+.0028*np.sin(A*55+np.floor(Tt*14)*3.1)*(Tt>.04)+.003*np.cos(Tt*14*TAU)*Tt+.006*np.sin(A*2+2)*Tt
    Q=np.stack([np.sin(A)*rr,yy,np.cos(A)*rr],-1);sh=(.7+.3*np.cos(Tt*14*TAU)*.6+.12*np.sin(A*55+np.floor(Tt*14)*3.1)).reshape(-1);M.grid(Q,np.stack([A*2.2,Tt*r*3],-1),mat='straw',role=role,col=col,w=10,shade=sh,snow=.5)
    Q2=Q.copy();Q2[...,1]-=.012;M.grid(Q2[:,::-1],np.stack([A*2.2,Tt*r*3],-1),mat='straw',col=0x4a3620,w=10)
    P=[(math.sin(x)*r*(1+.012*math.sin(x*3+1)+.008*math.sin(x*7)),y-.024+.006*math.sin(x*2+2),math.cos(x)*r) for x in np.linspace(0,TAU,41)];M.tube(P,[.0085]*41,n=160,S=7,ref=(0,1,0),us=8,fold=lambda th,t:.2*np.sin(t*620+th),mat='straw',role=role,col=0x9b7443,w=10)
    M.ball((0,y+h+.002,0),(.026,.014,.026),S=14,n=6,mat='straw',us=5,role=role,col=0xa57e4b,w=10)
    k=150;x=R.uniform(0,TAU,k);d=np.stack([np.sin(x),0*x,np.cos(x)],1);a0=d*r*.96+[0,y-.012,0];e=d*(r+R.uniform(.012,.05,k)[:,None])+np.stack([0*x,y-.03-R.uniform(0,.03,k),0*x],1);M.strands(a0,(a0+e)/2+[0,.006,0],e,.005,seg=2,mat='straw',role=role,col=0xcaa468,w=10)
    for s in(-1,1): M.tube([(s*.09,y+.03,.0),(s*.08,1.63,-.03),(s*.02,1.545,-.085)],[.0045]*3,n=10,S=5,mat='cloth',role='trim',w=10)
def ronin():
    M=Mesh();legs(M,1.12);torso(M);sleeves(M);head(M);neckcloth(M);obi(M);saya(M,-1,0x1a0a0a);saya(M,-1.12,0x240c0a,.62,.46)
    M.tube([(0,1.0,0),(0,.88,.005),(0,.74,.012)],[(.158,.128),(.185,.158),(.205,.185)],n=16,S=60,cap=False,us=2.2,fold=folds([(10,.03,0,1),(6,.03,2,-2)],lambda t:t),mat='cloth',role='robe',w=lambda p:legmix(p),snow=.2)
    cape(M);kasa(M);finish('ronin',M,ao=.62,bones=HUM)
def legmix(p):  # hem of the coat follows both thighs a little
    W=np.zeros((len(p),11));k=smooth(.98,.74,p[:,1]);l=smooth(.06,-.06,p[:,0]);W[:,1]=k*l*.55;W[:,3]=k*(1-l)*.55;W[:,0]=1-W[:,1]-W[:,3];return W
LAC=0x2a1715
def lamel(M,path,rad,rows,arc=(0,TAU),col=LAC,w=None,n=None,S=48,ref=(1,0,0),**k):  # laced lacquer plates
    n=n or rows*6;cols=S//2
    def fo(th,t):
        q=(t*rows)%1;return .05*(1-q)*(q>.04)+.008*np.sign(np.sin(th*cols))
    t=np.linspace(0,1,n);th=np.linspace(arc[0],arc[1],S+1);TH,TT=np.meshgrid(th,t);q=(TT*rows)%1;lace=((q>.55)&(q<.9)&(np.sin(TH*cols*1.)>.2));c=np.where(lace[...,None],lin(0xb03020),lin(col))*(.55+.45*np.where(q<.04,.2,1))[...,None]
    M.tube(path,rad,n=n,S=S,cap=False,arc=arc,fold=fo,us=2,mat='paint',col=c.reshape(-1,3),w=w,rough=1.05,metal=.15,snow=.35,ref=ref,shade=np.ones(n*(S+1)),**k)
def bandit():
    M=Mesh();legs(M,.95,gait=0x2a2220,foot=0x15100f);torso(M);sleeves(M,cuff=.062,ln=1.03,skin=0x2a2322);obi(M,.17);saya(M,-1,0x120c0c)
    lamel(M,[(0,1.4,.005),(0,1.28,0),(0,1.08,0)],[(.168,.128),(.186,.142),(.168,.136)],6)
    for i in range(7):  # hanging skirt plates
        a=i/7*TAU+.45;c,s=math.cos(a),math.sin(a);x,z=s*.172,c*.145;b=1 if x<-.03 else 3 if x>.03 else 0;W=lambda p,b=b:(lambda W,k:(W.__setitem__((slice(None),0),1-k),W.__setitem__((slice(None),b),W[:,b]+k),W)[2])(np.zeros((len(p),11)),smooth(1.0,.7,p[:,1])*.7)
        lamel(M,[(x*.6,1.02,z*.6),(x*.72,.9,z*.72),(x*.8,.74,z*.86)],[(.085,.075),(.09,.085),(.1,.095)],4,arc=(-.62-0,.62),S=12,w=W,ref=(s,0,c))
    for s in(-1,1):  # shoulder guards
        lamel(M,[(s*.15,1.47,0),(s*.2,1.36,0),(s*.215,1.21,0)],[(.075,.1),(.088,.115),(.092,.12)],5,arc=(-1.15,1.15),S=20,w=5 if s<0 else 7,ref=(s,0,0))
        M.tube([(s*.218,1.13,0),(s*.218,1.0,0)],[(.05,.055),(.042,.046)],n=14,S=16,cap=False,us=3,fold=lambda th,t:.06*np.sign(np.sin(th*6)),mat='metal',metal=.5,col=0x3a3432,w=6 if s<0 else 8)
    head(M,0x8f6248,hair=False)
    M.ball((0,1.665,.0),(.094,.118,.112),S=32,n=20,us=3,mat='cloth',col=0x17110f,w=10,f=lambda D:np.where((D[...,2]<-.5)&(np.abs(D[...,1]-.08)<.2),.8,1+.02*np.sin(D[...,1]*30)))
    M.ball((0,1.607,-.034),(.077,.072,.086),S=28,n=16,us=3,mat='paint',col=0x4a0f0a,w=10,metal=.3,f=lambda D:np.where(D[...,1]>.62,.8,1.)+.1*np.exp(-(D[...,0]**2*60+(D[...,1]-.42)**2*18))*(D[...,2]<0)-.12*np.exp(-(D[...,1]+.12)**2*160)*(np.abs(D[...,0])<.55)*(D[...,2]<0))  # iron half mask
    for i in range(7): M.box((.0085,.014,.008),(-.036+i*.012,1.598,-.114+abs(i-3)*.0035),b=.002,col=0xe6dcc4,w=10)
    for s in(-1,1): M.tube([(s*.028,1.625,-.115),(s*.055,1.612,-.112),(s*.075,1.63,-.09)],[.006,.004,.002],n=8,S=5,col=0xd8cfc6,w=10)
    neckcloth(M,'trim');finish('bandit',M,bones=HUM)
    M=Mesh();M.tube([(math.sin(a)*.096,1.7+.012*math.cos(a),math.cos(a)*.114-.002) for a in np.linspace(0,TAU,17)],[(.017,.006)]*17,n=40,S=8,ref=(0,1,0),us=4,mat='cloth',role='trim',w=10)
    for s in(-1,1): M.tube([(0,1.7,.115),(s*.02,1.66,.17),(s*.035,1.58,.22),(s*.05,1.52,.29)],[(.014,.004)]*4,n=14,S=8,us=4,mat='cloth',role='trim',w=10)
    n=260;a=R.uniform(0,TAU,n);r0=np.stack([np.sin(a)*.02,np.full(n,1.775),np.cos(a)*.02+.045],1);e=np.stack([np.sin(a)*.05,R.uniform(1.72,1.84,n),np.cos(a)*.03+R.uniform(.1,.2,n)],1);M.strands(r0,(r0+e)/2+[0,.04,0],e,.009,seg=3,mat='cloth',col=0x0d0908,w=10);finish('hat_band',M,bones=HUM)
    M=Mesh();n,S=16,64;A,Tt=np.meshgrid(np.linspace(0,TAU,S+1),np.linspace(0,1,n));rr=Tt*.235;yy=1.755+.11*(1-Tt**1.35)-.0*Tt+.004*np.abs(np.sin(A*8))*Tt;Q=np.stack([np.sin(A)*rr,yy,np.cos(A)*rr],-1);c=np.where((np.hypot(np.sin(A)*rr,(np.cos(A)*rr-.13))<.036)[...,None],lin(0xd9a640),lin(0x1c0e0d));M.grid(Q,np.stack([A,Tt*.4],-1),mat='paint',col=c.reshape(-1,3),w=10,metal=.2,snow=.5);Q=Q.copy();Q[...,1]-=.008;M.grid(Q[:,::-1],np.stack([A,Tt*.4],-1),mat='paint',col=0x5a140c,w=10)
    M.tube([(math.sin(a)*.235,1.752,math.cos(a)*.235) for a in np.linspace(0,TAU,33)],[.0065]*33,n=64,S=7,ref=(0,1,0),mat='metal',metal=.9,rough=.7,col=0x8d6a35,w=10);finish('hat_jingasa',M,bones=HUM)
    M=Mesh();kasa(M,1.77,.28,.14,0x8a6a42,'none');finish('hat_kasa',M,bones=HUM)

ONI=[[0,.88,0],[-.15,.84,0],[-.17,.45,0],[.15,.84,0],[.17,.45,0],[-.31,1.42,0],[-.37,1.13,0],[.31,1.42,0],[.37,1.13,0],[0,1.0,.05],[0,1.55,-.03]]
def oni():
    mb=bpy.data.metaballs.new('o');mb.resolution=.021;mb.threshold=.55;ob=bpy.data.objects.new('o',mb);bpy.context.scene.collection.objects.link(ob)
    def b(x,y,z,r,sx=1,sy=1,sz=1,both=True):
        for s in((-1,1) if both and x else (1,)): e=mb.elements.new();e.type='ELLIPSOID';e.co=(x*s,y,z);e.radius=r*1.5;e.size_x,e.size_y,e.size_z=sx,sy,sz
    b(0,1.0,0,.17,1.05,.9,.8);b(0,1.14,.0,.17,1.15,.9,.85);b(0,1.34,.02,.2,1.35,.8,.85);b(.1,1.36,-.09,.115,1.1,.75,.7);b(.17,1.36,.06,.14,1,1.2,.8);b(.09,1.24,.1,.1,.8,1.4,.7);b(.13,1.5,.02,.1,1.4,.7,.9)
    for i in range(3): b(.045,1.18-i*.07,-.105,.045,1,.75,.7)
    b(.31,1.44,0,.125);b(.34,1.33,-.03,.085,.9,1.4,.95);b(.345,1.31,.04,.08,.9,1.4,.95);b(.37,1.18,0,.068,1,1.2,1);b(.375,1.07,-.005,.085,.9,1.5,1.05);b(.38,.95,-.005,.058,1,1.3,1);b(.38,.85,-.005,.075,.9,1.05,1.15)
    b(.14,.82,0,.14,1,1.2,1.1);b(.16,.68,-.03,.12,1,1.4,1);b(.16,.64,.04,.1,1,1.5,1);b(.17,.47,-.02,.085);b(.17,.32,.035,.095,1,1.6,1.05);b(.17,.15,.01,.056,1,1.5,1.1);b(.17,.05,-.05,.065,1.05,.7,1.7)
    b(0,1.6,-.03,.12,1,1.1,1.05);b(0,1.52,-.09,.085,1.2,.7,1);b(.04,1.67,-.115,.042,1.4,.6,.8);b(0,1.6,-.15,.035,1.1,.8,1);b(0,1.52,0,.11,1.2,1,1)
    dg=bpy.context.evaluated_depsgraph_get();me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg));me.calc_loop_triangles();p=np.array([v.co[:] for v in me.vertices]);f=np.array([t.vertices[:] for t in me.loop_triangles])
    vol=np.einsum('ij,ij->i',p[f[:,0]],np.cross(p[f[:,1]],p[f[:,2]])).sum();f=f if vol>0 else f[:,::-1]
    print('ONI bounds',p.min(0).round(2),p.max(0).round(2),flush=True)
    J=np.array(ONI);segs=[(0,(0,.9,0),(0,1.4,0)),(1,J[1],J[2]),(2,J[2],(-.17,0,0)),(3,J[3],J[4]),(4,J[4],(.17,0,0)),(5,J[5]+[.0,0,0],J[6]),(6,J[6],(-.38,.8,0)),(7,J[7],J[8]),(8,J[8],(.38,.8,0)),(10,(0,1.58,-.03),(0,1.7,-.03))]
    def wt(p):
        D=np.full((len(p),11),9.);
        for i,a,c in segs: a,c=np.array(a),np.array(c);t=np.clip(((p-a)@(c-a))/((c-a)@(c-a)),0,1);D[:,i]=np.linalg.norm(p-a-t[:,None]*(c-a),axis=1)*(.62 if i==0 else 1)
        W=1/(D+.012)**6;W[:,9]=0;return W/W.sum(1,keepdims=True)
    M=Mesh();vein=.75+.25*np.sin(p[:,0]*37+np.sin(p[:,1]*29)*2)*np.sin(p[:,1]*23+p[:,2]*31);M.add(p,f,np.stack([np.arctan2(p[:,0],p[:,2])*.3,p[:,1]],1)*1.6,mat='leather',col=0xb02a18,w=wt,rough=.75,shade=vein)
    for s in(-1,1):
        M.tube([(s*.06,1.7,-.07),(s*.1,1.79,-.09),(s*.105,1.9,-.07),(s*.075,1.98,-.02)],[.034,.028,.017,.003],n=26,S=14,us=3,fold=lambda th,t:.07*np.sin(t*70),mat='bark',col=0xd8c3a0,w=10,rough=.6)
        M.ball((s*.045,1.635,-.148),(.017,.012,.012),S=10,n=6,col=0xffd24a,w=10,rough=.2);M.tube([(s*.045,1.53,-.16),(s*.055,1.565,-.185),(s*.05,1.6,-.18)],[.012,.009,.001],n=8,S=8,mat='bark',col=0xefe2c4,w=10)
        M.tube([(s*.015,1.66,-.165),(s*.05,1.682,-.16),(s*.085,1.71,-.12)],[.014,.013,.004],n=8,S=8,mat='cloth',col=0x120807,w=10)
        for k in range(4): M.tube([(s*.17+(k-1.5)*.03,.04,-.14),(s*.17+(k-1.5)*.032,.03,-.18),(s*.17+(k-1.5)*.032,.008,-.21)],[.016,.012,.002],n=6,S=7,mat='bark',col=0x3a2a22,w=2 if s<0 else 4)
        for k in range(4): z=-.055+k*.035;M.tube([(s*.385,.83,z),(s*.41,.775,z-.005),(s*.375,.745,z-.01),(s*.35,.77,z-.01)],[.022,.021,.017,.003],n=9,S=8,mat='leather',col=0x9b2414,w=6 if s<0 else 8)
        for y in(1.0,.965): M.tube([(s*.38+math.sin(a)*.072,y,math.cos(a)*.072) for a in np.linspace(0,TAU,13)],[.014]*13,n=36,S=8,ref=(0,1,0),us=6,fold=lambda th,t:.2*np.sin(th*2+t*90),mat='straw',col=0xc9a56a,w=6 if s<0 else 8)
    M.box((.1,.018,.03),(0,1.535,-.165),b=.006,col=0x2a0606,w=10)
    for i in range(6): M.box((.012,.018,.01),(-.036+i*.0145,1.54,-.182),b=.003,col=0xece0c4,w=10)
    n=1500;a=R.uniform(-2.5,2.5,n);h=R.uniform(0,1,n);r0=np.stack([np.sin(a)*.1*np.sqrt(1-(h*.8)**2),1.6+h*.12,np.cos(a)*.1*np.sqrt(1-(h*.8)**2)-.02],1);e=np.stack([np.sin(a)*R.uniform(.16,.34,n),R.uniform(1.18,1.6,n),np.cos(a)*.1+R.uniform(.12,.26,n)],1);M.strands(r0,(r0+e)/2+np.stack([np.sin(a)*.09,R.uniform(.05,.14,n),np.cos(a)*.08+.03],1),e,.02,seg=6,mat='cloth',col=0xe2dcd4,w=lambda p:np.eye(11)[np.full(len(p),10)]*.55+np.eye(11)[np.zeros(len(p),int)]*.45,us=2)
    S=90;nn=22;th=np.linspace(0,TAU,S+1);A,Tt=np.meshgrid(th,np.linspace(0,1,nn));st=np.sin(A*9+np.sin(Tt*9+A*3)*1.6+np.sin(A*17)*.5)>.35;c=np.where(st[...,None],lin(0x140b08),lin(0xc98a35));M.tube([(0,1.0,0),(0,.86,0),(0,.68,.01)],[(.2,.165),(.25,.21),(.285,.245)],n=nn,S=S,cap=False,us=3,fold=folds([(7,.05,0,1),(11,.04,1,2)],lambda t:t),mat='cloth',col=c.reshape(-1,3),w=legmix)
    M.tube([(math.sin(a)*.2,1.01,math.cos(a)*.165) for a in np.linspace(0,TAU,25)],[.03]*25,n=120,S=12,ref=(0,1,0),us=5,fold=lambda th,t:.22*np.sin(th*2+t*170),mat='straw',col=0xd9b980)
    for i in range(6): a=i/6*TAU+.2;M.tube([(math.sin(a)*.21,1.0,math.cos(a)*.175),(math.sin(a)*.25,.92,math.cos(a)*.215),(math.sin(a)*.24,.85,math.cos(a)*.205)],[(.02,.002)]*3,n=8,S=8,mat='plaster',col=0xf0ece2)
    finish('oni',M,bones=ONI)
    M=Mesh();M.tube([(0,0,.32),(0,0,.0),(0,0,-.15),(0,0,-.5),(0,0,-.95),(0,0,-1.0)],[.028,.026,.032,.06,.088,.07],n=40,S=8,ref=(0,1,0),us=2,mat='metal',metal=.75,col=0x37302f,rough=1.1)
    M.tube([(0,0,.3),(0,0,-.04)],[.031,.031],n=50,S=12,ref=(0,1,0),us=5,fold=lambda th,t:.12*np.sin(t*60+th),mat='leather',col=0x5a1a10)
    for i in range(7):
        for j in range(8): a=(j+.5*(i%2))/8*TAU;r=.05+.04*i/6;z=-.36-i*.09;d=np.array([math.sin(a),math.cos(a),0]);M.tube([d*(r-.01)+[0,0,z],d*(r+.012)+[0,0,z],d*(r+.04)+[0,0,z]],[.017,.014,.002],n=5,S=7,ref=(0,0,1),mat='metal',metal=.9,col=0x8a8078,rough=.7)
    M.tube([(0,0,.31),(0,0,.35)],[.042,.036],n=4,S=16,ref=(0,1,0),mat='metal',metal=.9,col=0x9a7238);finish('kanabo',M)

def dragon():
    RED,GOLD=0xb0200f,0xd9983a;M=Mesh();bump=lambda th,t:.05*noise1(th,t,3,4,5)
    M.tube([(0,.05,.55),(0,.18,.25),(0,.24,-.15),(0,.16,-.6),(0,.1,-1.05),(0,.13,-1.5),(0,.06,-1.72)],[(.42,.42),(.56,.5),(.56,.46),(.42,.32),(.34,.22),(.36,.2),(.2,.09)],n=48,S=48,us=1,fold=bump,mat='scales',col=RED,rough=.9,snow=.4)
    M.tube([(0,-.22,.3),(0,-.36,-.2),(0,-.42,-.75),(0,-.4,-1.25),(0,-.33,-1.5)],[(.4,.2),(.42,.14),(.32,.11),(.27,.09),(.12,.05)],n=30,S=32,us=1,mat='scales',col=0x8c1a0e,rough=.9);M.tube([(0,-.2,-.1),(0,-.25,-.7),(0,-.28,-1.2),(0,-.18,-1.5)],[(.2,.05),(.2,.05),(.15,.04),(.05,.02)],n=18,S=16,mat='leather',col=0xd84a3a,rough=.4)
    for s in(-1,1):
        M.tube([(s*.36,.3,-.02),(s*.4,.55,-.4),(s*.34,.52,-.78),(s*.2,.34,-1.02)],[.05,.11,.09,.03],n=22,S=16,mat='scales',col=GOLD,metal=.5,us=2)
        M.ball((s*.37,.36,-.62),(.12,.13,.14),S=24,n=16,col=0xf4e6c2,rough=.15);M.ball((s*.445,.37,-.7),(.05,.075,.06),S=16,n=10,col=0x080404,rough=.1);M.tube([(s*.42,.36,-.72+math.cos(0)*0)+np.array([0,math.sin(a)*.1,math.cos(a)*.1]) for a in np.linspace(0,TAU,13)] if False else [(s*.36+.0,.24,-.5),(s*.44,.22,-.66),(s*.36,.24,-.8)],[.03,.035,.02],n=10,S=10,mat='scales',col=GOLD,metal=.5)
        M.tube([(s*.3,.55,.1),(s*.5,.95,.35),(s*.52,1.3,.75),(s*.36,1.62,.95)],[.1,.08,.055,.008],n=30,S=14,us=1.5,fold=lambda th,t:.07*np.sin(t*60),mat='bark',col=0xe0b874,metal=.1,snow=.4);M.tube([(s*.5,1.0,.4),(s*.74,1.14,.5),(s*.9,1.36,.62)],[.05,.038,.004],n=16,S=10,mat='bark',col=0xe0b874)
        M.ball((s*.17,.29,-1.52),(.12,.1,.13),S=18,n=12,mat='scales',col=GOLD,metal=.4);M.ball((s*.2,.3,-1.62),(.05,.05,.04),S=10,n=8,col=0x1a0505)
        M.tube([(s*.3,.1,-1.5),(s*.8,.3,-1.55),(s*1.2,.05,-1.1),(s*1.55,.2,-.5)],[.035,.028,.018,.004],n=30,S=8,mat='paint',col=GOLD,metal=.5)
        for i in range(7): M.tube([(s*(.33-i*.012),-.02,-.62-i*.14),(s*(.335-i*.012),-.12,-.63-i*.14),(s*(.31-i*.012),-.2-.06*(i in(5,6)),-.62-i*.14)],[.036,.028,.003],n=6,S=8,col=0xf2e6c8,rough=.35);M.tube([(s*(.29-i*.014),-.36,-.6-i*.13),(s*(.29-i*.014),-.27,-.61-i*.13),(s*(.28-i*.014),-.2,-.6-i*.13)],[.028,.022,.003],n=6,S=8,col=0xf2e6c8,rough=.35)
        M.tube([(s*.52,.25,.1),(s*.8,.42,.3),(s*.95,.4,.55)],[(.14,.05),(.12,.03),(.01,.01)],n=14,S=16,mat='scales',col=0xc9351c,ref=(0,1,0))
    n=2200;a=R.uniform(-2.7,2.7,n);z=R.uniform(-.1,.55,n);r0=np.stack([np.sin(a)*.5,.1+np.cos(a)*.42,z],1);l=R.uniform(.5,1.1,n);e=r0+np.stack([np.sin(a)*l*.55,np.cos(a)*l*.5+.05,l*.9],1);c=np.where(R.random(n)[:,None]<.35,lin(GOLD),lin(0xe8dcc8));c=np.where(R.random(n)[:,None]<.4,lin(0xc02a14),c);M.strands(r0,(r0+e)/2+np.stack([np.sin(a)*.16,np.cos(a)*.16,0*a],1),e,.034,seg=5,mat='cloth',col=np.repeat(c,12,0),us=2,snow=.3)
    n=420;a=R.uniform(-1.2,1.2,n);r0=np.stack([np.sin(a)*.26,np.full(n,-.44),-1.0-np.cos(a)*.35],1);e=r0+np.stack([np.sin(a)*.1,-R.uniform(.25,.6,n),R.uniform(0,.35,n)],1);M.strands(r0,(r0+e)/2+[0,0,-.06],e,.024,seg=4,mat='cloth',col=0xe8dcc8,us=2)
    finish('dhead',M,dist=.5)

def car():
    M=Mesh();n=46;Z=np.linspace(-2.18,2.2,n)  # -z is the nose
    pr=lambda xs,ys,z:np.interp(z,xs,ys)
    top=cat(np.stack([pr([-2.18,-2.08,-1.9,-.95,-.7,1.15,2.0,2.14,2.2],[.6,.8,.86,.93,.95,.97,.92,.86,.62],Z)],1),n)[:,0];bot=pr([-2.18,-2.0,2.0,2.2],[.36,.24,.24,.38],Z);hw=pr([-2.18,-2.05,-1.4,1.4,2.05,2.2],[.7,.8,.845,.845,.8,.72],Z)
    k=13;sec=[(-1,.0),(-1,.55),(-.985,.72),(-.95,.9),(-.86,.985),(-.5,1.0),(0,1.0),(.5,1.0),(.86,.985),(.95,.9),(.985,.72),(1,.55),(1,0.)];P=np.zeros((n,k,3))
    for i in range(n):
        for j,(x,y) in enumerate(sec): P[i,j]=(x*hw[i]*(.955 if y==0 else 1),bot[i]+(top[i]-bot[i])*y+(.012 if abs(x)<.1 else 0),Z[i])
    P2=np.zeros((n,(k-1)*3+1,3))
    for i in range(n): P2[i]=cat(P[i],(k-1)*3+1)
    kk=P2.shape[1];zz=P2[...,2];yy=P2[...,1];xx=np.abs(P2[...,0]);sh=np.ones(P2.shape[:2]);arch=np.minimum(np.hypot(zz+1.34,yy-.33),np.hypot(zz-1.32,yy-.33));side=xx>hw[:,None]*.93;sh=np.where(side&(arch<.41),.03,sh)
    rot=[1,1,1];uv=np.stack([zz*.5,yy*.5+xx*.5],-1);M.grid(P2[::-1],uv[::-1],mat='paint',role='robe',col=0xffffff,shade=sh[::-1].reshape(-1),rough=.95,metal=.25,snow=1.)
    for e in(0,-1): q=P2[e];M.add(np.vstack([q.mean(0),q]),[[0,i+1,i+2] for i in range(kk-1)],np.vstack([[0,0],q[:,:2]]),mat='paint',role='robe',col=0xb0b0b0,rough=.95,metal=.25)
    m=30;zg=np.linspace(-.98,1.32,m);yt=pr([-.98,-.36,.75,1.32],[.93,1.36,1.37,.95],zg);yt=np.minimum(yt,1.365-.03*((zg-.2)/.6)**2*(np.abs(zg-.2)<1));wt=pr([.93,1.37],[.76,.6],yt);g=np.zeros((m,17,3))
    for i in range(m): c=np.array([(-.765,.93),(-.76+(.76-wt[i])*.5,.93+(yt[i]-.93)*.5),(-wt[i]*1.0,.93+(yt[i]-.93)*.9),(-wt[i]*.86,yt[i]),(0,yt[i]+.018),(wt[i]*.86,yt[i]),(wt[i],.93+(yt[i]-.93)*.9),(.76-(.76-wt[i])*.5,.93+(yt[i]-.93)*.5),(.765,.93)]);g[i,:,:2]=cat(c,17);g[i,:,2]=zg[i]
    roof=(g[...,2]>-.34)&(g[...,2]<.74)&(np.abs(g[...,0])<.62)&(g[...,1]>1.3);pil=((np.abs(g[...,2]-.18)<.035)|(np.abs(g[...,2]+.38)<.03)|(g[...,2]>.86)&(g[...,2]<1.12)|(g[...,1]>1.315))&(np.abs(g[...,0])>.55);A=roof|pil
    for mask,mat,role,col,ro,me in((A,'paint','robe',0xffffff,.95,.25),(~A,'plain','none',0x0b0c0f,.1,.2)):
        i=np.arange(m*17).reshape(m,17);q=mask[:-1,:-1];a,b,c,d=i[:-1,:-1][q],i[1:,:-1][q],i[:-1,1:][q],i[1:,1:][q];F=np.stack([a,c,b,b,c,d],1).reshape(-1,3);M.add(g.reshape(-1,3),F,np.stack([g[...,2],g[...,0]+g[...,1]],-1)*.5,mat=mat,role=role,col=col,rough=ro,metal=me,snow=1.)
    CH=dict(mat='metal',metal=.95,col=0xb8b6b4,rough=.45)
    for z,sg in((-2.2,-1),(2.24,1)): M.tube([(-.88,.5,z-sg*.22),(-.84,.5,z-sg*.04),(0,.5,z),(.84,.5,z-sg*.04),(.88,.5,z-sg*.22)],[(.03,.055)]*5,n=30,S=12,ref=(0,0,1),us=1,**CH)
    for s in(-1,1):
        M.tube([(s*.853,.62,-1.95),(s*.86,.63,0),(s*.853,.62,1.95)],[.008]*3,n=8,S=6,ref=(0,1,0),**CH);M.tube([(s*.77,.935,-.95),(s*.775,.945,.1),(s*.76,.95,1.28)],[.009]*3,n=10,S=6,ref=(0,1,0),**CH)
        for z in(-.42,.45,1.05): M.box((.006,.5,.008),(s*.849,.62,z),b=.002,col=0x050505)
        for z in(-.1,.72): M.box((.02,.022,.13),(s*.858,.8,z),b=.006,**CH)
        M.tube([(s*.8,.9,-.72),(s*.9,1.0,-.74)],[.008,.008],n=3,S=6,**CH);M.ball((s*.93,1.02,-.73),(.075,.05,.03),S=14,n=8,**CH)
        M.ball((s*.6,.66,-2.165),(.1,.1,.03),S=18,n=8,**CH);M.ball((s*.36,.655,-2.18),(.085,.085,.03),S=18,n=8,**CH)
        M.box((.52,.17,.04),(s*.47,.72,2.2),b=.015,mat='plain',col=0x120808,rough=.4);M.tube([(s*.45,.27,2.0),(s*.45,.26,2.32)],[.03,.03],n=3,S=12,**CH)
        for z in(-1.34,1.32):
            x=s*.76;M.tube([(x-.1*s,.33,z),(x-.09*s,.33,z),(x-.03*s,.33,z),(x+.04*s,.33,z),(x+.06*s,.33,z)],[.27,.315,.328,.315,.24],n=14,S=40,ref=(0,1,0),us=3,mat='leather',col=0x0f0d0d,rough=1.1)
            M.tube([(x+.035*s,.33,z),(x+.062*s,.33,z)],[.225,.2],n=4,S=32,ref=(0,1,0),**CH);M.tube([(x+.06*s,.33,z),(x+.085*s,.33,z)],[.055,.03],n=4,S=14,ref=(0,1,0),**CH)
            for i in range(8): a=i/8*TAU;M.box((.02,.07,.045),(x+.058*s,.33+math.cos(a)*.13,z+math.sin(a)*.13),b=.008,rot=Rx(a),col=0x0a0a0a)
    M.box((1.5,.2,.05),(0,.655,-2.15),b=.02,mat='plain',col=0x0a0a0b);[M.box((1.4,.01,.02),(0,.59+i*.032,-2.18),b=.003,**CH) for i in range(5)];M.box((.36,.17,.015),(0,.52,2.29),b=.006,mat='paint',col=0xe4e0d4);M.box((1.5,.03,.5),(0,.955,1.95),b=.012,mat='paint',role='robe',rot=Rx(-.06),rough=.95)
    finish('car',M,ao=.7,dist=.3)

# ---------- scanned props ----------
def scan(src,name,layer,tris,pickobj=None,fix=lambda p:p,skipmat=('glass','bulb','flame')):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o,do_unlink=True)
    bpy.ops.import_scene.gltf(filepath=os.path.abspath(f'raw/models/{src}/{src}.gltf'));obs=[o for o in bpy.context.scene.objects if o.type=='MESH' and (pickobj is None or pickobj(o.name))]
    tot=sum(sum(len(p.vertices)-2 for p in o.data.polygons) for o in obs);Mx=Mesh()
    for o in obs:
        if tris<tot: d=o.modifiers.new('d','DECIMATE');d.ratio=tris/tot
        bpy.context.view_layer.update();me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh();me.calc_loop_triangles();uvl=me.uv_layers.active.data;co=np.array([(o.matrix_world@v.co)[:] for v in me.vertices]);mats=[s.material.name if s.material else '' for s in o.material_slots]
        L=[(l,t) for t in me.loop_triangles if not any(k in (mats[t.material_index] if mats else '') for k in skipmat) for l in t.loops]
        if not L: continue
        vi=np.array([me.loops[l].vertex_index for l,_ in L]);uv=np.array([uvl[l].uv[:] for l,_ in L]);key=np.column_stack([vi,np.round(uv*8192).astype(int)]);uq,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True);p=co[vi[ix]];p=np.stack([p[:,0],p[:,2],-p[:,1]],1)
        Mx.add(p,inv.reshape(-1,3),uv[ix],mat=layer,snow=1.);
    p,u,c,m,r,w,f=Mx.cut();lo,hi=p.min(0),p.max(0);p=p-[(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2];p=fix(p);finish(name,(p,u,c,m,r,w,f),ao=0)

import sys
ronin();bandit();oni();dragon();car()
scan('antique_katana_01','katana',16,1500);scan('covered_car','covered',17,5200);scan('concrete_road_barrier','barrier',18,1300)
scan('wooden_barrels_01','barrel',19,1100,lambda n:n.endswith('barrel01'));scan('wooden_crate_02','crate',20,1400);scan('utility_box_01','utility',21,1200);scan('wooden_lantern_01','andon',22,1800);scan('street_lamp_01','gaslamp',23,2600)
blob=bytearray();H=[]
def put(a):
    while len(blob)%4: blob.append(0)
    o=len(blob);blob.extend(a.tobytes());return o
for name,p,u,c,m,r,w,f,n,b in OUT:
    k=len(p);e=dict(name=name,nv=k,ni=int(f.size),pos=put(p.astype('<f4')),uv=put(u.astype('<f4')),nor=put(np.column_stack([np.clip(n,-1,1)*127,np.zeros(k)]).round().astype('i1')),mat=put(m.astype('<f4')),idx=put(f.astype('<u4').reshape(-1)))
    s=np.clip(c,0,1);e['col']=put(np.column_stack([np.sqrt(s)*255,np.full(k,255)]).round().astype('u1'));e['role']=put(r.astype('u1'));e['min']=p.min(0).round(3).tolist();e['max']=p.max(0).round(3).tolist()
    if w is not None:
        i=np.argsort(-w,1)[:,:4];q=np.take_along_axis(w,i,1);q/=q.sum(1,keepdims=True);q=(q*255).round();q[:,0]+=255-q.sum(1);e['ski']=put(i.astype('u1'));e['skw']=put(q.astype('u1'));e['bones']=b
    H.append(e)
while len(blob)%4: blob.append(0)
open('assets/models.bin','wb').write(blob);json.dump(H,open('assets/models.json','w'));print('TOTAL MB',round(len(blob)/1e6,2),'tris',sum(e['ni']//3 for e in H))
