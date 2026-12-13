import {describe,it,expect} from 'vitest';
import seeds from '../../resources/universe/seed-objects.json';
import {universeObjectSchema} from '../../packages/protocol/src/universe';
import {prepareUniverseStudyMaterial} from '../../apps/desktop/src/main/universe/universe-study-material';

describe('Universe study material',()=>{
  it('is deterministic across presentation cache states and preserves qualifications',()=>{
    const object=universeObjectSchema.parse(seeds[4]);
    object.measurements.push({key:'unknown mass',value:null,unit:'kg',basis:'unknown',uncertainty:null,sourceIds:[]});
    const first=prepareUniverseStudyMaterial(object);
    const second=prepareUniverseStudyMaterial({...object,cache:{status:'stale',checkedAt:'2026-01-01T00:00:00Z',warning:null}});
    expect(first).toEqual(second);
    expect(first.text).toContain('unknown mass');
    expect(first.text).toContain('null');
    expect(first.text).toContain(object.investigation!.status);
    expect(first.text).toContain(object.investigation!.limitations[0]);
    expect(first.text).not.toContain('lightCurve');
    expect(first.provenance.object).not.toHaveProperty('cache');
    expect(first.orientationRange.start).toBe(0);
    expect(Buffer.byteLength(first.text.slice(0,first.orientationRange.end))).toBeLessThanOrEqual(8192);
  });
  it('rejects an orientation that cannot retain all limitations',()=>{
    const object=universeObjectSchema.parse(seeds[4]);
    object.investigation!.limitations=Array(4).fill('x'.repeat(4000));
    expect(()=>prepareUniverseStudyMaterial(object)).toThrow(/orientation/i);
  });
});
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DocumentService} from '../../apps/desktop/src/main/documents/document-service';

it('publishes exact material and separately approved provenance, then rejects a tampered snapshot',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'universe-material-'));
  try{
    const prepared=prepareUniverseStudyMaterial(universeObjectSchema.parse(seeds[4]));
    const service=new DocumentService({rootDirectory:dir});const [manifest]=await service.importPreparedText(prepared);
    expect(service.getSections(manifest.id)[0].text).toBe(prepared.text);
    const evidence=service.getCreditEvidence(manifest.id);
    expect(evidence.parents).toEqual([prepared.provenance]);
    expect(evidence.credits).toHaveLength(prepared.provenance.object.sources.length);
    expect(evidence.credits[0]).toContain('Full attribution and rights are in the saved source material.');
    const path=join(dir,'documents',manifest.id,'source-provenance.json');const saved=JSON.parse(await readFile(path,'utf8'));saved.provenance.object.name='Tampered';await writeFile(path,JSON.stringify(saved));
    const reopened=new DocumentService({rootDirectory:dir});await reopened.initialize();expect(reopened.listDocuments()).toEqual([]);
  }finally{await rm(dir,{recursive:true,force:true});}
});
  it('retains exact source metadata and excludes curves from canonical text',()=>{
    const object=universeObjectSchema.parse(seeds[4]);const result=prepareUniverseStudyMaterial(object);
    for(const source of object.sources){expect(result.text).toContain(source.credit);expect(result.text).toContain(source.rights);expect(result.text).toContain(source.retrievedAt);}
    expect(result.provenance.object.investigation?.lightCurve).toEqual(object.investigation?.lightCurve);
    expect(result.text).not.toContain('foldedCurve');
    const changed=structuredClone(object);changed.snapshotId='another-snapshot';changed.sources.forEach(s=>s.snapshotId=changed.snapshotId);
    expect(prepareUniverseStudyMaterial(changed).provenance.snapshotSha256).not.toBe(result.provenance.snapshotSha256);
  });
  it('keeps orientation offsets on a UTF-16 boundary',()=>{
    const object=universeObjectSchema.parse(seeds[4]);object.assumptions.push('😀');const result=prepareUniverseStudyMaterial(object);
    expect(result.text.slice(0,result.orientationRange.end)).toContain('😀');
    expect(result.text.charCodeAt(result.orientationRange.end-1)).not.toBeGreaterThanOrEqual(0xD800);
  });
  it('rejects provenance exceeding one MiB without truncating it',()=>{
    const object=universeObjectSchema.parse(seeds[4]);
    object.sources=Array.from({length:50},(_,i)=>({...object.sources[0],id:`s${i}`,credit:'c'.repeat(4000),rights:'r'.repeat(4000)}));
    object.media=Array.from({length:70},(_,i)=>({id:`m${i}`,kind:'image' as const,label:'l'.repeat(4000),sourceIds:['s0'],mimeType:'image/png' as const,sha256:null,byteLength:null,mapping:null,credit:'c'.repeat(4000),observedAt:null,publishedAt:null,representation:'illustration' as const}));
    object.measurements=[];object.claims=[];object.visual.planets=[];
    object.investigation!.sourceIds=['s0'];
    const curve={x:Array(2000).fill(1.2345678901234567),y:Array(2000).fill(1.2345678901234567),xUnit:'x',yUnit:'y'};object.investigation!.lightCurve=curve;object.investigation!.foldedCurve=curve;
    expect(()=>prepareUniverseStudyMaterial(object)).toThrow(/provenance exceeds 1 MiB/);
  });

it('retains Vela media interpretation in the required orientation and canonical material',()=>{
  const object=universeObjectSchema.parse(seeds.find(seed=>seed.id==='vela-pulsar'));
  const prepared=prepareUniverseStudyMaterial(object),orientation=prepared.text.slice(0,prepared.orientationRange.end);
  const sound=object.media.find(item=>item.id==='vela-sonification')!;
  expect(orientation).toContain(sound.mapping);
  expect(orientation).toContain('sonification');
  for(const media of object.media){
    expect(prepared.text).toContain(media.label);
    expect(prepared.text).toContain(media.representation);
    expect(prepared.text).toContain(media.credit);
    for(const sourceId of media.sourceIds)expect(prepared.text).toContain(sourceId);
  }
});

it('fits all bundled snapshots within the orientation and material limits',()=>{
  for(const seed of seeds){const result=prepareUniverseStudyMaterial(universeObjectSchema.parse(seed));expect(Buffer.byteLength(result.text.slice(0,result.orientationRange.end))).toBeLessThanOrEqual(8192);}
});
