import {createHash} from 'node:crypto';
import {universeObjectSchema, type UniverseObject} from '../../../../../packages/protocol/src/universe';
import type {UniverseSourceProvenance} from '../documents/source-provenance';
export const UNIVERSE_ADAPTER_VERSION = 'universe-study-v1' as const;
export type PreparedUniverseStudyMaterial = {name:string;text:string;sha256:string;provenance:UniverseSourceProvenance;orientationRange:{start:0;end:number}};
export function stableUniverseJson(value:unknown):string {
  const sort=(v:any):any=>Array.isArray(v)?v.map(sort):v && typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,sort(v[k])])):v;
  return JSON.stringify(sort(value));
}
export function universeSnapshotHash(object:unknown):string{return createHash('sha256').update(stableUniverseJson(object),'utf8').digest('hex');}
export function prepareUniverseStudyMaterial(input:UniverseObject):PreparedUniverseStudyMaterial {
  const {cache: _cache,...object}=universeObjectSchema.parse(input);
  const inv=object.investigation;
  const orientation=[`Universe study orientation`, `Object: ${object.name} (${object.id}); kind: ${object.kind}; snapshot: ${object.snapshotId}.`,
    `Recorded investigation status: ${inv?.status ?? 'not provided'}.`,
    `Object assumptions: ${JSON.stringify(object.assumptions)}.`,
    `Planet assumptions: ${JSON.stringify(object.visual.planets.map(p=>({name:p.name,basis:p.basis,epoch:p.epoch,assumptions:p.assumptions})))}.`,
    `Investigation limitations: ${JSON.stringify(inv?.limitations ?? [])}.`,
    `Media representation and mapping: ${JSON.stringify(object.media.map(m=>({id:m.id,representation:m.representation,mapping:m.mapping})))}.`,
    `Numerical qualifications: ${JSON.stringify({measurements:object.measurements.map(m=>({key:m.key,basis:m.basis,uncertainty:m.uncertainty})),investigation:inv?{model:inv.model,periodDays:inv.periodDays,epochBTJD:inv.epochBTJD}:null})}.`,
    'This material records dated evidence, not live observations or a new scientific run. Model geometry and illustrative values are not measured evidence. Unknown values remain unknown; uncertainty and source qualifications must be retained.',
  ].join('\n')+'\n\n';
  if(Buffer.byteLength(orientation)>8192||orientation.length>12000)throw Error('Universe orientation exceeds the required evidence limit');
  const investigation=inv?(({lightCurve:_light,foldedCurve:_folded,...rest})=>rest)(inv):null;
  const text=orientation+[
    `Identity: ${JSON.stringify({id:object.id,name:object.name,aliases:object.aliases,kind:object.kind,snapshotId:object.snapshotId,relatedObjectIds:object.relatedObjectIds})}`,
    `Measurements (including basis, uncertainty and sources): ${JSON.stringify(object.measurements)}`,
    `Claims and sources: ${JSON.stringify(object.claims)}`,
    `Planet parameters, basis and assumptions: ${JSON.stringify(object.visual.planets)}`,
    `Recorded investigation, verdict, reasons and limitations: ${JSON.stringify(investigation)}`,
    `Media metadata (representation and mapping describe the media, not new observations): ${JSON.stringify(object.media)}`,
    `Source records (observation, publication and retrieval dates, attribution and rights): ${JSON.stringify(object.sources)}`,
  ].join('\n\n')+'\n';
  if(Buffer.byteLength(text)>1024*1024)throw Error('Universe canonical text exceeds 1 MiB');
  const sha256=createHash('sha256').update(text,'utf8').digest('hex');
  const provenance:UniverseSourceProvenance={version:1,provider:'universe',adapterVersion:UNIVERSE_ADAPTER_VERSION,object,snapshotSha256:universeSnapshotHash(object),normalizedSha256:sha256};
  if(Buffer.byteLength(JSON.stringify({version:1,documentId:'00000000-0000-4000-8000-000000000000',extractionVersion:1,provenance}))>1024*1024)throw Error('Universe provenance exceeds 1 MiB');
  return {name:`${object.name.replace(/[<>:"/\\|?*]/g,'-').slice(0,240)}.txt`,text,sha256,provenance,orientationRange:{start:0,end:orientation.length}};
}
