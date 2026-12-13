"""Reproducible bounded data import; never imports or runs upstream Python modules.
Requires numpy only for reading the upstream recorded arrays. Run explicitly.
"""
import json, hashlib, math
from pathlib import Path
import numpy as np

ROOT=Path(__file__).resolve().parents[2]
UPSTREAM=ROOT.parent/'Know your universe'
OUT=ROOT/'resources/universe'
STAMP='2026-11-14T00:00:00.000Z'
REV='0c5e79ae2145922e3d62223528edfc301feb3488'
def digest(v): return hashlib.sha256(json.dumps(v,sort_keys=True,separators=(',',':')).encode()).hexdigest()
def source(id,title,url,publisher='NASA',credit='NASA',published=None):
    return dict(id=id,publisher=publisher,title=title,canonicalUrl=url,observedAt=None,publishedAt=published,retrievedAt=STAMP,contentHash=digest({'title':title,'url':url}),credit=credit,rights='Retain stated source and asset credits; NASA media guidance applies.',snapshotId='pending')
def obj(id,name,kind,sources,claims,period=None):
    o=dict(id=id,name=name,kind=kind,aliases=[],snapshotId=id+'-seed-20261114',relatedObjectIds=[],measurements=[],claims=[dict(id=id+'-claim-'+str(i),text=t,sourceIds=[s]) for i,(t,s) in enumerate(claims)],sources=sources,media=[],assumptions=['Illustrative geometry, marker sizes, magnetic inclination and display speed are not measured close-up imagery.'],visual=dict(preset='pulsar' if kind=='pulsar' else 'system' if kind=='system' else 'star',rotationPeriodSeconds=period,magneticAxisDegrees=35,beamHalfAngleDegrees=15,planets=[],positionParsec=None))
    for s in sources:s['snapshotId']=o['snapshotId']
    return o
def measure(key,value,unit,src,basis='measured'):return dict(key=key,value=value,unit=unit,basis=basis,uncertainty=None,sourceIds=[src])
crab=obj('crab-pulsar','Crab Pulsar','pulsar',[
 source('nasa-crab','Infrared Universe: The Crab Nebula','https://science.nasa.gov/asset/webb/infrared-universe-the-crab-nebula/'),
 source('chandra-crab','Crab Nebula: A Crab Walks Through Time','https://chandra.cfa.harvard.edu/photo/2018/crab/','NASA / Chandra','NASA/CXC/SAO; optical: NASA/STScI; infrared: NASA/JPL-Caltech', '2018-03-14T00:00:00.000Z')
],[('A dense neutron star at the heart of the Crab emits rotating beams. Earth receives pulses as a beam crosses the viewing direction.','nasa-crab'),('The Crab supernova was recorded in 1054. Its remnant now contains a neutron star surrounded by energetic particles.','chandra-crab')],.033)
crab['aliases']=['PSR B0531+21','PSR J0534+2200','Crab']
crab['measurements']=[measure('rotation_period',.033,'s (approximate; historical explanatory value)','nasa-crab'),measure('distance',6500,'light-years (approximate)','nasa-crab')]
vela=obj('vela-pulsar','Vela Pulsar','pulsar',[source('chandra-vela','Vela Pulsar Jet','https://chandra.cfa.harvard.edu/photo/2013/vela/','NASA / Chandra','NASA/CXC/Univ of Toronto/M. Durant et al.','2013-01-07T00:00:00.000Z')],[('Vela is a neutron star produced by stellar collapse. It rotates more than eleven times a second and powers a fast particle jet.','chandra-vela'),('The published Chandra movie combines eight X-ray pointings from June to September 2010; publication and observation dates differ.','chandra-vela')],1/11)
vela['aliases']=['PSR B0833-45','PSR J0835-4510','Vela']
vela['measurements']=[measure('rotation_period',1/11,'s (approximate; derived from about 11 rotations/s)','chandra-vela','derived'),measure('distance',1000,'light-years (approximate)','chandra-vela')]
vela['assumptions'].append('The rounded period is explanatory, not a current pulsar timing ephemeris.')
for o,asset in [(crab,'https://chandra.cfa.harvard.edu/photo/2018/crab/crab_w22.jpg'),(vela,'https://chandra.cfa.harvard.edu/photo/2013/vela/vela.jpg')]:
    src=o['sources'][-1]
    o['media']=[dict(id=o['id']+'-observation',kind='image',label='Telescope observation — Chandra '+('composite' if o is crab else 'X-ray'),sourceIds=[src['id']],mimeType='image/jpeg',sha256=None,byteLength=None,mapping=None,credit=src['credit'],observedAt=None,publishedAt=src['publishedAt'],representation='observation')]
    o['assumptions'].append('No verified playable sonification is bundled. A synthetic pulse demonstration is separate from observed data converted to sound.')
crab['media'][0].update(sha256='edcf095093c1fbf761f8c848395783ac91956352ac2cdc94e82a8a0641a42485',byteLength=107130)

# Reviewed source-specific local assets. Their file hashes are checked at runtime.
vela['sources'].append(source('chandra-vela-sound','Vela sonification and X-ray observation','https://chandra.cfa.harvard.edu/sound/vela.html','NASA / Chandra','NASA/CXC/SAO/K. Arcand; SYSTEM Sounds (M. Russo, A. Santaguida)','2024-04-18T00:00:00.000Z'))
vela['sources'][-1]['snapshotId']=vela['snapshotId']
vela['media'][0].update(sha256='ad27ddaff38f06bc6534b2126e387c894f83b405cc2a433655b62d083c970553',byteLength=157523,sourceIds=['chandra-vela-sound'],credit='X-ray: NASA/CXC/SAO; Optical: NASA/ESA/STScI; Image processing: NASA/CXC/SAO/J. Schmidt, K. Arcand',publishedAt='2024-04-18T00:00:00.000Z')
vela['media'].append(dict(id='vela-sonification',kind='sonification',label='Vela — telescope data converted to sound',sourceIds=['chandra-vela-sound'],mimeType='audio/mpeg',sha256='dc2757d7ba28027b92a0441242004f906be51d3de7029fdc510850775c74f51c',byteLength=713061,mapping='Brightness controls volume; distance from the center controls pitch. Moving outward translates the image into sound. This is a data mapping, not sound traveling through space.',credit='NASA/CXC/SAO/K. Arcand; SYSTEM Sounds (M. Russo, A. Santaguida)',observedAt=None,publishedAt='2024-04-18T00:00:00.000Z',representation='sonification'))
vela['assumptions']=[v for v in vela['assumptions'] if not v.startswith('No verified playable')]

raw=json.loads((OUT/'archive-seed-raw.json').read_text())
objects=[crab,vela]
for host in ['TRAPPIST-1','Kepler-90']:
    rows=[v for v in raw if v['hostname']==host]
    id=host.lower()
    src=source(id+'-archive','NASA Exoplanet Archive: '+host+' default ps solutions','https://exoplanetarchive.ipac.caltech.edu/overview/'+host,'NASA Exoplanet Archive','NASA Exoplanet Archive / Caltech-IPAC; original paper references retained in archive-seed-raw.json')
    src['contentHash']=digest(rows)
    o=obj(id,host,'system',[src],[(host+' is a confirmed planetary system. These orbital periods and distances are drawn from published NASA Exoplanet Archive ps solutions.',src['id'])])
    o['assumptions']=['Planet sizes and separation are scaled for visibility.','Orbital phase starts at an illustrative zero; it is not a present-day ephemeris.','Missing eccentricity is drawn as circular; ascending nodes and argument of periastron are illustrative zero.','TRAPPIST-1 uses the shared Agol et al. 2021 solution. Kepler-90 default per-planet references differ; this is not a joint dynamical solution.']
    for i,r in enumerate(rows):
        if not r['pl_orbper'] or not r['pl_orbsmax']:continue
        o['visual']['planets'].append(dict(id=id+'-'+r['pl_name'].split()[-1].lower(),name=r['pl_name'],periodDays=r['pl_orbper'],semiMajorAxisAU=r['pl_orbsmax'],radiusEarth=r['pl_rade'],eccentricity=r['pl_orbeccen'] or 0,inclinationDegrees=r['pl_orbincl'] if r['pl_orbincl'] is not None else 90,ascendingNodeDegrees=0,argumentPeriastronDegrees=0,epoch=dict(value=0,scale='illustrative',meaning='Display phase origin; not an observed epoch'),basis='measured',sourceIds=[src['id']],assumptions=['Missing eccentricity assumed zero.' if r['pl_orbeccen'] is None else 'Eccentricity from published archive solution.','Unknown node, periastron angle and phase are illustrative.']))
    objects.append(o)

candidate=json.loads((UPSTREAM/'runs/2026-11-04/vet/batch2_v10/candidates/71503196.json').read_text())
dossier=json.loads((UPSTREAM/'demo/data/dossiers/71503196.glimmer-vetter-v10.v10.json').read_text())
arrays=np.load(UPSTREAM/'demo/data/cache/lc_batch2/lc_000.npz',allow_pickle=False)
t=arrays['71503196_time'];f=arrays['71503196_flux'];valid=np.isfinite(t)&np.isfinite(f);t=t[valid];f=f[valid]
# The recorded arrays are normalized relative flux. Preserve only the selected data;
# plotting values are parts per million relative to unity, not synthetic observations.
y=(f.astype(float)-1)*1e6
idx=np.unique(np.linspace(0,len(t)-1,1200,dtype=int))
p=candidate['signal']['period'];epoch=candidate['signal']['t0'];phase=((t-epoch+p/2)%p-p/2)*24
edges=np.linspace(-p*12,p*12,161);fx=[];fy=[]
for lo,hi in zip(edges[:-1],edges[1:]):
    sel=(phase>=lo)&(phase<hi)
    if sel.sum():fx.append(float((lo+hi)/2));fy.append(float(np.median(y[sel])))
src=source('tessa-record','Tessa recorded TIC 71503196 evidence','https://github.com/Rishi943/tessa/tree/'+REV,'Tessa / Rishi943','Rishi943 / Tessa; recorded Glimmer vetter output; TESS photometry')
src['rights']='User authorized local integration on 2026-11-14. Upstream has no repository license; preserve author/source attribution. No broader license is implied.'
src['contentHash']=hashlib.sha256((UPSTREAM/'runs/2026-11-04/vet/batch2_v10/candidates/71503196.json').read_bytes()).hexdigest()
o=obj('tic-71503196','TIC 71503196','star',[src],[('Recorded Tessa investigation of a repeating transit-like signal. This remains a candidate and has not been independently validated by Canvas Atlas.','tessa-record')])
o['aliases']=['71503196','Tessa candidate']
o['visual']['positionParsec']=[candidate['star']['distance']*math.cos(math.radians(candidate['star']['dec']))*math.cos(math.radians(candidate['star']['ra'])),candidate['star']['distance']*math.sin(math.radians(candidate['star']['dec'])),candidate['star']['distance']*math.cos(math.radians(candidate['star']['dec']))*math.sin(math.radians(candidate['star']['ra']))]
o['measurements']=[measure('signal_period',p,'days','tessa-record','derived'),measure('transit_depth',candidate['signal']['depth_ppm'],'ppm','tessa-record','derived'),measure('distance',candidate['star']['distance'],'pc','tessa-record')]
o['investigation']=dict(tic='71503196',status='candidate',recordedAt='2026-11-04T00:00:00.000Z',upstreamRevision=REV,upstreamPath='runs/2026-11-04/vet/batch2_v10/candidates/71503196.json',model=dossier['model'],verdict=dossier['dossier']['verdict']+': '+dossier['dossier']['public_summary'],reasons=[v['check']+': '+v['why'] for v in dossier['dossier']['reasons']],limitations=['Recorded analysis, not a new pipeline execution.','Light curve evenly subsampled to 1200 of '+str(len(t))+' finite recorded points; fold uses medians in 160 phase bins.','Epoch is BTJD (BJD_TDB minus 2457000), not a UTC timestamp.','Original verdict and explanatory statements are model outputs and may be wrong.']+dossier['dossier']['open_questions'],sourceIds=['tessa-record'],lightCurve=dict(x=t[idx].tolist(),y=y[idx].tolist(),xUnit='BTJD (BJD_TDB - 2457000)',yUnit='relative flux ppm'),foldedCurve=dict(x=fx,y=fy,xUnit='hours from transit (phase folded)',yUnit='median relative flux ppm'),periodDays=p,epochBTJD=epoch)
objects.append(o)
(OUT/'seed-objects.json').write_text(json.dumps(objects,indent=2)+'\n')
files=[]
for p in [OUT/'seed-objects.json',OUT/'archive-seed-raw.json',*sorted((OUT/'media').glob('*'))]:
    if not p.is_file():continue
    b=p.read_bytes();files.append(dict(path=p.relative_to(OUT).as_posix(),sha256=hashlib.sha256(b).hexdigest(),bytes=len(b),rights='NASA archive source credits and Tessa source attribution retained in seed objects.'))
(OUT/'manifest.json').write_text(json.dumps(dict(schemaVersion=1,datasetVersion='universe-20261114-v1',generatedAt=STAMP,upstreamRevision=REV,files=files),indent=2)+'\n')
print('Imported',len(objects),'objects,',len(t),'TESS samples ->',len(idx),'display samples; flux range',float(f.min()),float(f.max()))
