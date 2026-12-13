import type {SafetyAudit} from './guardian';

type Store={getPreference(key:string):string|undefined;setPreference(key:string,value:string):void};
const KEY='safety:audit:v1',MAX_RECORDS=256,MAX_BYTES=128*1024;
const allowed={operation:['topic','follow-up','roadmap','lesson','continuation','course','notes','material','saved-content','narration','simulation','universe-guide'],surface:['learner-input','study-material','model-output','saved-content','simulation-frame','narration'],stage:['intent','admission','provider-input','generated-output','content-review'],phase:['ordinary','passage','aggregate'],failure:['INVALID_EVIDENCE','INVALID_CLASSIFICATION','CLASSIFIER_TIMEOUT','CLASSIFIER_ABORTED','CLASSIFIER_TRANSPORT','CAPACITY','UNREVIEWED_DERIVATION']};
/** Reproject existing v1 records too; unknown future fields never retain payloads. */
function project(value:unknown):Record<string,unknown>|undefined{
  if(!value||typeof value!=='object'||Array.isArray(value))return undefined;
  const record=value as SafetyAudit&{at?:string};
  const entry:Record<string,unknown>={at:record.at,operationId:record.operationId,policyVersion:record.policyVersion,hash:record.hash,decision:record.decision,category:record.category,reason_code:record.reason_code,durationMs:record.durationMs};
  for(const key of Object.keys(allowed) as Array<keyof typeof allowed>){const field=record[key];if(typeof field==='string'&&allowed[key].includes(field))entry[key]=field;}
  for(const key of ['subjectHash','taskHash'] as const){const field=record[key];if(typeof field==='string'&&/^[a-f\d]{64}$/i.test(field))entry[key]=field;}
  return entry;
}
/** Local bounded metadata only. Diagnostics must never change a safety decision. */
export function createSafetyAudit(store:Store):(record:SafetyAudit)=>void{
  let records:unknown[]=[];
  try{const raw=store.getPreference(KEY);if(raw&&Buffer.byteLength(raw)<=MAX_BYTES){const parsed:unknown=JSON.parse(raw);if(Array.isArray(parsed))records=parsed.slice(-MAX_RECORDS).map(project).filter(Boolean);}}catch{/* optional diagnostics */}
  return record=>{
    try{
      // Explicit projection prevents future caller fields from logging passages.
      const entry=project({...record,at:new Date().toISOString()});
      records.push(entry);records=records.slice(-MAX_RECORDS);
      while(records.length&&Buffer.byteLength(JSON.stringify(records))>MAX_BYTES)records.shift();
      store.setPreference(KEY,JSON.stringify(records));
    }catch{/* storage failure cannot override policy enforcement */}
  };
}
