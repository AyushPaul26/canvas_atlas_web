import {describe,expect,it} from 'vitest';
import {universeObjectSchema,universeViewSchema,universeCatalogRequestSchema} from '../../packages/protocol/src/universe';
import seeds from '../../resources/universe/seed-objects.json';

describe('universe contracts',()=>{
  it('rejects arbitrary paths, non-finite cameras and unknown fields',()=>{
    expect(universeCatalogRequestSchema.safeParse({query:'Crab',url:'http://localhost'}).success).toBe(false);
    expect(universeViewSchema.safeParse({objectId:'../escape',snapshotId:'v1',mode:'pulsar',camera:{position:[NaN,0,1],target:[0,0,0]},elapsedMs:0,timeScale:1,paused:true,layers:[]}).success).toBe(false);
  });
  it('rejects dangling citations and missing scientific provenance',()=>{
    expect(universeObjectSchema.safeParse({id:'crab',name:'Crab',kind:'pulsar',aliases:[],snapshotId:'v1',relatedObjectIds:[],measurements:[{key:'period',value:33,unit:'ms',basis:'measured',uncertainty:null,sourceIds:['missing']}],claims:[],sources:[],media:[],assumptions:[],visual:{preset:'pulsar',rotationPeriodSeconds:0.033}}).success).toBe(false);
  });
  it('accepts genuine reviewed snapshots with separate dates and unknown values',()=>{
    for(const seed of seeds)expect(universeObjectSchema.safeParse(seed).success).toBe(true);
    const object=universeObjectSchema.parse(seeds[0]);object.measurements.push({key:'unknown-mass',value:null,unit:'solar masses',basis:'unknown',uncertainty:null,sourceIds:[]});
    expect(universeObjectSchema.safeParse(object).success).toBe(true);
    object.measurements[0].value=Infinity;expect(universeObjectSchema.safeParse(object).success).toBe(false);
  });
  it('rejects oversized curves, arbitrary media URLs and mislabeled unknown values',()=>{
    const object=structuredClone(seeds[0]);(object.media[0] as unknown as Record<string,unknown>).url='https://localhost/secret';expect(universeObjectSchema.safeParse(object).success).toBe(false);
    const unknown=structuredClone(seeds[0]);unknown.measurements[0].basis='unknown';expect(universeObjectSchema.safeParse(unknown).success).toBe(false);
    const candidate=structuredClone(seeds[4]);candidate.investigation!.lightCurve!.x=Array(2001).fill(0);expect(universeObjectSchema.safeParse(candidate).success).toBe(false);
  });
});
