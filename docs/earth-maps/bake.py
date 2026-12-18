"""Turns the open data into the globe's four grayscale maps (equirectangular, 2048 x 1024)."""
import json,sys,numpy as np
from pathlib import Path
from PIL import Image,ImageDraw,ImageFilter
D=Path(sys.argv[1]); O=Path(sys.argv[2]); W,H=2048,1024; S=4
Image.MAX_IMAGE_PIXELS=None
topo=json.loads((D/'countries.json').read_text('utf-8')); sc,tr=topo['transform']['scale'],topo['transform']['translate']
arcs=[]
for a in topo['arcs']:
    x=y=0; pts=[]
    for dx,dy in a: x+=dx; y+=dy; pts.append((x*sc[0]+tr[0],y*sc[1]+tr[1]))
    arcs.append(pts)
px=lambda p:((p[0]+180)/360*W*S,(90-p[1])/180*H*S)
def ring(ix):
    o=[]
    for i in ix: a=arcs[i] if i>=0 else arcs[~i][::-1]; o+=a[1:] if o else a
    return o
land=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(land); uses={}
def shape(r,fill):
    out=[r[0]]
    for x,y in r[1:]:
        p=out[-1][0]; x+=360*round((p-x)/360); out.append((x,y))
    if abs(out[-1][0]-out[0][0])>180: out+=[(out[-1][0],-90),(out[0][0],-90)]   # Antarctica goes round the pole
    for k in (-360,0,360): d.polygon([px((x+k,y)) for x,y in out],fill=fill)
def polys(g): return [] if not g.get('arcs') else [g['arcs']] if g['type']=='Polygon' else g['arcs']
for gi,g in enumerate(topo['objects']['countries']['geometries']):
    for poly in polys(g):
        for k,r in enumerate(poly):
            shape(ring(r),255 if k==0 else 0)
            for i in r: uses.setdefault(i if i>=0 else ~i,set()).add(gi)
# holes are other countries (enclaves) or lakes: draw the outer rings of the small ones again
for g in topo['objects']['countries']['geometries']:
    for poly in polys(g):
        r=ring(poly[0]); xs=[p[0] for p in r]
        if max(xs)-min(xs)<12: shape(r,255)
names=[g['properties']['name'] for g in topo['objects']['countries']['geometries']]; print([n for n in names if 'Sah' in n or 'Moro' in n])
bord=Image.new('L',(W*S,H*S),0); d=ImageDraw.Draw(bord)
for i,u in uses.items():
    if len(u)>1 and not {names[g] for g in u}=={'Morocco','W. Sahara'}: d.line([px(p) for p in arcs[i]],fill=255,width=3)
print('borders',sum(len(u)>1 for u in uses.values()))
def dist(mask,R):
    """Distance in pixels to the nearest True pixel, up to R (brute-force min over offsets)."""
    out=np.full(mask.shape,float(R),np.float32)
    for dy in range(-R,R+1):
        for dx in range(-R,R+1):
            r=(dx*dx+dy*dy)**.5
            if r<R: np.minimum(out,np.where(np.roll(mask,(dy,dx),(0,1)),r,R),out)
    return out
small=lambda a:a.reshape(H,S,W,S).mean((1,3))
L=np.array(land)>127; R=14
sd=small(dist(~L,R)-dist(L,R))/S          # land positive, in map pixels
coast=np.clip(.5+sd/(2*R/S),0,1)
b=small(np.clip(1-dist(np.array(bord)>127,8)/8,0,1))
# relief
t=Image.open(D/'topo.png').convert('L'); print('topo',t.size); h=np.array(t.resize((W,H),Image.BICUBIC).filter(ImageFilter.GaussianBlur(.8))).astype(np.float32)/255
m=coast>.5; print('height land/sea',h[m].mean(),h[~m].mean())
lat=np.cos(np.linspace(np.pi/2,-np.pi/2,H))[:,None].clip(.25)
gx=(np.roll(h,-1,1)-np.roll(h,1,1))/lat; gy=np.roll(h,-1,0)-np.roll(h,1,0); gy[0]=gy[-1]=0
shade=(gx+gy)*-1   # light from the north-west: rising east/south slopes face it
relief=np.clip(.42+shade*5.5+h*.30,0,1)
# lights
c=np.array(Image.open(D/'lights.jpg').convert('RGB').resize((W,H),Image.LANCZOS)).astype(np.float32)/255
lum=np.clip(c[...,0]*1.0-c[...,2]*.35-.10,0,1); lights=np.clip(lum*1.9,0,1)**.8*np.clip(coast*3-.9,0,1); lights[(np.arange(H)>H*.82)]=0
lights[np.arange(H)<H*.1]=0
for n,a,q in (('coast',coast,90),('borders',b,80),('relief',relief,78),('lights',lights,78)):
    Image.fromarray((a*255).round().astype(np.uint8)).convert('RGB').save(O/f'earth-{n}.webp',quality=q,method=6); print(n,(O/f'earth-{n}.webp').stat().st_size//1024,'KB')
# hosts: bright places, spread out
rg=np.random.default_rng(5); w=(lights**1.5*lat).ravel(); w/=w.sum(); hosts=[]
for i in rg.choice(W*H,6000,p=w,replace=False):
    la,lo=90-(i//W+.5)*180/H,(i%W+.5)*360/W-180
    if all(abs(la-a)+abs(lo-o)>2.2 for a,o in hosts): hosts.append((la,lo))
    if len(hosts)==200: break
print(len(hosts)); (O/'hosts.txt').write_text(', '.join(f'{a:.1f}, {o:.1f}' for a,o in hosts))
P=Image.new('RGB',(2048,1024)); 
for k,n in enumerate(('coast','borders','relief','lights')): P.paste(Image.open(O/f'earth-{n}.webp').resize((1024,512)),(k%2*1024,k//2*512))
P.save(O/'preview.png')
