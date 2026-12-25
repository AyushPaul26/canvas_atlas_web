import json,sys,os
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
g,out=sys.argv[1:3]
def enc(line):
    q=[(round(x*100),round(y*100)) for x,y in line]; r=[q[0][0],q[0][1]]
    for a,b in zip(q,q[1:]):
        if a!=b: r+= [b[0]-a[0],b[1]-a[1]]
    return r
cs=[]
for f in json.load(open(g+'/c_simpl.geojson',encoding='utf8'))['features']:
    if not f['geometry']: continue
    G=f['geometry']; polys=G['coordinates'] if G['type']=='MultiPolygon' else [G['coordinates']]
    p=f['properties']; cs.append(dict(id=p['id'],name=p['n'],continent=p['c'],polys=[[enc(r) for r in poly] for poly in polys]))
cs.sort(key=lambda c:c['name'])
rv=[]
for f in json.load(open(g+'/r_simpl.geojson',encoding='utf8'))['features']:
    G=f['geometry']; p=f['properties']
    if not G or not p['n']: continue
    ls=G['coordinates'] if G['type']=='MultiLineString' else [G['coordinates']]
    rv.append(dict(name=p['n'],rank=p['s'],lines=[enc(l) for l in ls]))
json.dump(dict(countries=cs,rivers=rv),open(out+'/atlas.json','w',encoding='utf8'),separators=(',',':'),ensure_ascii=False)
print(len(cs),'countries',len(rv),'rivers',os.path.getsize(out+'/atlas.json'),[c['id'] for c in cs if len(c['id'])!=3])
ind=[c for c in cs if c['id']=='IND'][0]; xs=[];ys=[]
for poly in ind['polys']:
    r=poly[0]; x=y=0
    for i in range(0,len(r),2): x+=r[i]; y+=r[i+1]; xs.append(x);ys.append(y)
print('India',min(xs)/100,max(xs)/100,min(ys)/100,max(ys)/100)
# elevation: mercator tiles to a plate carree grid
n=32; W=n*256; M=np.zeros((W,W),np.float32)
for x in range(n):
    for y in range(n):
        a=np.asarray(Image.open(f'{g}/tiles/5_{x}_{y}.png').convert('RGB')).astype(np.float32)
        M[y*256:y*256+256,x*256:x*256+256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
def crop(l,b,r,t,w,h):
    lon=l+(np.arange(w)+.5)/w*(r-l); lat=t-(np.arange(h)+.5)/h*(t-b); lat=np.clip(lat,-85,85)
    px=(lon+180)/360*W-.5; s=np.radians(lat); py=(1-np.log(np.tan(s)+1/np.cos(s))/np.pi)/2*W-.5
    x0=np.clip(np.floor(px).astype(int),0,W-2); y0=np.clip(np.floor(py).astype(int),0,W-2); fx=np.clip(px-x0,0,1)[None]; fy=np.clip(py-y0,0,1)[:,None]
    return (M[y0][:,x0]*(1-fx)+M[y0][:,x0+1]*fx)*(1-fy)+(M[y0+1][:,x0]*(1-fx)+M[y0+1][:,x0+1]*fx)*fy
SR=Image.open(g+'/raster/SR_HR.tif').convert('L'); SW,SH=SR.size; print('SR',SR.size)
regions=dict(world=(-180,-60,180,84,4096),asia=(55,-2,105,42,2400),europe=(-14,8,66,62,2600))
for k,(l,b,r,t,w) in regions.items():
    h=round(w*(t-b)/(r-l))
    s=SR.crop((round((l+180)/360*SW),round((90-t)/180*SH),round((r+180)/360*SW),round((90-b)/180*SH))).resize((w,h),Image.LANCZOS)
    s.save(f'{out}/relief-{k}.webp',quality=62,method=6)
    ew=w//2 if k!='world' else 2048; eh=round(ew*(t-b)/(r-l)); e=crop(l,b,r,t,ew,eh)
    # land: 128 + 127*sqrt(e/8800); sea: 127 - 127*sqrt(depth/11000)
    v=np.where(e>0,129+126*np.sqrt(np.clip(e,0,8800)/8800),127-127*np.sqrt(np.clip(-e,0,11000)/11000))
    Image.fromarray(v.astype(np.uint8)).save(f'{out}/height-{k}.webp',quality=80,method=6)
    print(k,(w,h),os.path.getsize(f'{out}/relief-{k}.webp'),os.path.getsize(f'{out}/height-{k}.webp'),e.max(),e.min())
