"""Pack the scanned materials into game textures: NN_c.webp = colour (normalised so vertex colour tints it), NN_n.webp = normal XY + roughness."""
import numpy as np,os,sys,concurrent.futures as cf
from PIL import Image,ImageFilter
OUT='assets/tex';rng=np.random.default_rng(4)
for s in ('hi','lo'): os.makedirs(f'{OUT}/{s}',exist_ok=True)
lin=lambda a:np.where(a<=.04045,a/12.92,((a+.055)/1.055)**2.4)
srgb=lambda a:np.where(a<=.0031308,a*12.92,1.055*np.clip(a,0,None)**(1/2.4)-.055)
L=['plain','japanese_wooden_wall','japanese_cedar_planks','japanese_stone_wall','grey_roof_tiles_02','concrete_wall_008','painted_plaster_wall','corrugated_iron_02','japanese_zelkova_bark','snow_02','thatch_roof_angled','brown_leather','denim_fabric_03','asphalt_02','scales','lacquer']
N=1024
def fbm(n,o=6,b=4,pw=.55):
    a=np.zeros((n,n));k=1
    for i in range(o):
        f=b*2**i
        if f>n: break
        g=rng.random((f,f));g=np.pad(g,2,mode='wrap')
        im=Image.fromarray(g.astype('f4')).resize((n*(f+4)//f,)*2,Image.BICUBIC);q=np.asarray(im);s=n*2//f;a+=k*q[s:s+n,s:s+n];k*=pw
    return (a-a.min())/(np.ptp(a)+1e-9)
def nrm(h,st):
    dx=(np.roll(h,-1,1)-np.roll(h,1,1))*st;dy=(np.roll(h,-1,0)-np.roll(h,1,0))*st
    v=np.stack([-dx,dy,np.ones_like(h)],2);return v/np.linalg.norm(v,axis=2,keepdims=True)*.5+.5
def load(n):
    c=np.asarray(Image.open(f'raw/tex/{n}_c.jpg').convert('RGB').resize((N,N),Image.LANCZOS))/255.
    q=np.asarray(Image.open(f'raw/tex/{n}_n.jpg').convert('RGB').resize((N,N),Image.LANCZOS))/255.
    m=np.asarray(Image.open(f'raw/tex/{n}_m.jpg').convert('RGB').resize((N,N),Image.LANCZOS))/255.
    return lin(c)*(.45+.55*m[...,:1]),q,m[...,1]
def job(a):
    i,n=a
    if n=='plain': f=fbm(N);c=np.repeat((.8+.4*f)[...,None],3,2);q=nrm(fbm(N,8,32,.8),4);r=.72+.2*f
    elif n=='lacquer':
        f=fbm(N);w=fbm(N,8,16,.75);chip=np.clip((w-.72)*9,0,1);c=(.9+.2*f)[...,None]*np.ones(3)*(1-.75*chip[...,None]);q=nrm(-chip*.6+fbm(N,4,3)*.8,3);r=.26+.16*f+.45*chip
    elif n=='scales':
        y,x=np.mgrid[0:N,0:N]/N;R=16;C=12;h=np.zeros((N,N));o=np.zeros((N,N))
        for d in (1,0):
            yy=y*R+d;row=np.floor(yy);fy=yy-row+d;xx=x*C+.5*((np.floor(y*R)+d)%2);fx=xx-np.floor(xx)-.5
            rr=np.hypot(fx*2,fy*.95);ins=rr<1.02;hh=(1.1-rr*.5)*.5+(1-d)*.25;h=np.where(ins&(h<hh),hh,h)
        h/=h.max();e=np.clip(h*1.5-.25,0,1);c=(.35+.95*e)[...,None]*np.array([1,.97,.92]);q=nrm(np.asarray(Image.fromarray((h*255).astype('u1')).filter(ImageFilter.GaussianBlur(2)))/255.,10);r=.34+.35*(1-e)
    else:
        c,q,r=load(n)
        if n=='brown_leather' or n=='denim_fabric_03': c=c.mean(2,keepdims=True)*np.ones(3)
        elif n=='japanese_cedar_planks' : c=.55*c.mean(2,keepdims=True)+.45*c
    m=c.reshape(-1,3).mean(0);c=c/(m if n not in('plain',) else m.mean())*.32   # shader multiplies by 1/.32
    c=np.clip(c,0,1)
    im=Image.fromarray((srgb(c)*255+.5).astype('u1'));nm=Image.fromarray((np.clip(np.stack([q[...,0],q[...,1],r],2),0,1)*255+.5).astype('u1'))
    for s,z in (('hi',1024),('lo',512)):
        im.resize((z,z),Image.LANCZOS).save(f'{OUT}/{s}/{i:02d}_c.webp',quality=78,method=4);nm.resize((z,z),Image.LANCZOS).save(f'{OUT}/{s}/{i:02d}_n.webp',quality=84,method=4)
PROPS=[('antique_katana_01',)*2,('covered_car',)*2,('concrete_road_barrier',)*2,('wooden_barrels_01','wooden_barrels_01_barrel01'),('wooden_crate_02',)*2,('utility_box_01',)*2,('wooden_lantern_01',)*2,('street_lamp_01',)*2]
def prop(a):
    """Scanned models keep their own colour: these layers follow the materials (16 and up)."""
    i,(d,n)=a;g=lambda k:np.asarray(Image.open(f'raw/models/{d}/textures/{n}_{k}_1k.jpg').convert('RGB'))/255.
    c,q,m=g('diff'),g('nor_gl'),g('arm');im=Image.fromarray((srgb(np.clip(lin(c)*(.35+.65*m[...,:1]),0,1))*255+.5).astype('u1'));nm=Image.fromarray((np.stack([q[...,0],q[...,1],m[...,1]],2)*255+.5).astype('u1'))
    for s,z in (('hi',1024),('lo',512)):
        im.resize((z,z),Image.LANCZOS).save(f'{OUT}/{s}/{i:02d}_c.webp',quality=78,method=4);nm.resize((z,z),Image.LANCZOS).save(f'{OUT}/{s}/{i:02d}_n.webp',quality=84,method=4)
if __name__=='__main__':
    import json
    with cf.ProcessPoolExecutor(3) as p: list(p.map(job,enumerate(L)));list(p.map(prop,enumerate(PROPS,16)))
    json.dump(L+[n for _,n in PROPS],open(OUT+'/layers.json','w'))
