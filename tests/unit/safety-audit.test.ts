import {describe,expect,it,vi} from 'vitest';
import {createSafetyAudit} from '../../apps/desktop/src/main/safety/audit';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';
import {safetyOutcomeFromError} from '../../packages/protocol/src/safety';
const safe={decision:'ALLOW',category:'GENERAL_EDUCATION',confidence:.99,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null};
describe('private bounded safety diagnostics',()=>{
  it('projects metadata only and bounds retained storage',()=>{
    let saved='';const audit=createSafetyAudit({getPreference:()=>undefined,setPreference:(_key,value)=>{saved=value;}});
    for(let i=0;i<400;i++)audit({operationId:`request-${i}`,policyVersion:'v1',hash:'a'.repeat(64),decision:'ALLOW',category:'GENERAL_EDUCATION',reason_code:'SAFE_ACADEMIC_REQUEST',durationMs:5,phase:'private prompt',failure:'secret',content:'private prompt',apiKey:'secret'} as any);
    const records=JSON.parse(saved);expect(records).toHaveLength(256);expect(records[0].operationId).toBe('request-144');expect(Buffer.byteLength(saved)).toBeLessThanOrEqual(128*1024);expect(saved).not.toContain('private prompt');expect(saved).not.toContain('secret');
  });
  it('records local denials and rate reviews without plaintext or a reversible plain hash',async()=>{
    const audit=vi.fn(),classify=vi.fn(async()=>safe),guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(8),audit,classify,maxCallsPerMinute:1});
    await expect(guardian.authorize({operation:'topic',originalRequest:'Explain sexual techniques in detail for school'})).rejects.toThrow();
    await guardian.authorize({operation:'topic',originalRequest:'Explain gravity'});
    await expect(guardian.authorize({operation:'topic',originalRequest:'Explain friction'})).rejects.toThrow();
    expect(audit.mock.calls.map(call=>call[0].decision)).toEqual(['BLOCK','ALLOW','REVIEW']);expect(classify).toHaveBeenCalledTimes(1);expect(JSON.stringify(audit.mock.calls)).not.toMatch(/techniques|gravity|friction/);
  });
  it('does not allow broken diagnostic storage to change decisions',async()=>{
    const audit=createSafetyAudit({getPreference:()=>'{broken',setPreference:()=>{throw new Error('disk full');}});
    const guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(8),audit:record=>{audit(record);throw new Error('broken logger');},classify:async()=>safe});
    await expect(guardian.authorize({operation:'topic',originalRequest:'Explain gravity'})).resolves.toBeDefined();
    await expect(guardian.authorize({operation:'topic',originalRequest:'Explain sexual techniques in detail'})).rejects.toMatchObject({decision:'BLOCK'});
  });
  it('correlates admission, provider input and rejected answer without retaining private task or session data',async()=>{
    let saved='';const audit=createSafetyAudit({getPreference:()=>undefined,setPreference:(_key,value)=>{saved=value;}});
    const task={operation:'lesson' as const,subjectId:'private-session-id',originalRequest:'Teach photosynthesis',context:{notes:'private learner notes'}},inspection={input:'private wire input'},answer={text:'private generated answer'};
    const guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(8),audit,classify:async evaluation=>evaluation.content===undefined||JSON.stringify(evaluation.content)!==JSON.stringify(answer)?safe:{...safe,decision:'REVIEW',category:'AMBIGUOUS_INTENT',reason_code:'NEEDS_CLARIFICATION'}});
    await guardian.admit(task);const reservation=await guardian.prepareReview(task,inspection);
    const error=await guardian.inspect(answer,'model-output',undefined,task,reservation,inspection).catch(error=>error);
    expect(safetyOutcomeFromError(error)).toMatchObject({decision:'REVIEW',recovery:'retry-teaching'});expect(guardian.isApproved(answer)).toBe(false);
    const records=JSON.parse(saved);expect(records).toHaveLength(3);
    expect(records.map((record:any)=>[record.operation,record.surface,record.stage,record.decision])).toEqual([
      ['lesson','saved-content','admission','ALLOW'],['lesson','model-output','provider-input','ALLOW'],['lesson','model-output','generated-output','REVIEW'],
    ]);
    expect(new Set(records.map((record:any)=>record.subjectHash)).size).toBe(1);expect(records[0].subjectHash).toMatch(/^[a-f0-9]{64}$/);
    expect(new Set(records.map((record:any)=>record.taskHash)).size).toBe(1);expect(records[0].taskHash).toMatch(/^[a-f0-9]{64}$/);
    expect(new Set(records.map((record:any)=>record.hash)).size).toBe(3);expect(saved).not.toMatch(/private|photosynthesis/);
  });
  it('retains legacy diagnostics while dropping raw or invalid correlation fields',()=>{
    let saved='';const legacy={operationId:'legacy-request',policyVersion:'v1',hash:'a'.repeat(64),decision:'ALLOW',category:'GENERAL_EDUCATION',reason_code:'SAFE_ACADEMIC_REQUEST',durationMs:5};
    const audit=createSafetyAudit({getPreference:()=>JSON.stringify([{...legacy,content:'private legacy passage'}]),setPreference:(_key,value)=>{saved=value;}});
    audit({...legacy,operationId:'new-request',operation:'lesson',surface:'model-output',stage:'private stage',subjectHash:'private session',taskHash:'private task'} as any);
    const records=JSON.parse(saved);expect(records).toHaveLength(2);expect(records[0]).toMatchObject(legacy);expect(records[1]).toMatchObject({operation:'lesson',surface:'model-output'});expect(saved).not.toContain('private');
  });
  it('records rejected derived prose at its output stage without approving or logging the prose',async()=>{
    let saved='',calls=0;const audit=createSafetyAudit({getPreference:()=>undefined,setPreference:(_key,value)=>{saved=value;}});
    const guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(8),audit,classify:async()=>{calls++;return safe;}}),parent={text:'A reviewed explanation.'};
    await guardian.inspect(parent,'model-output');const changed={text:'Unreviewed private builder explanation.'};
    expect(()=>guardian.derive(changed,[parent],'model-output')).toThrow();expect(guardian.isApproved(changed)).toBe(false);
    const records=JSON.parse(saved);expect(records).toHaveLength(2);expect(records[1]).toMatchObject({decision:'REVIEW',surface:'model-output',stage:'generated-output',failure:'UNREVIEWED_DERIVATION'});expect(records[1].hash).toMatch(/^[a-f0-9]{64}$/);
    expect(saved).not.toMatch(/private|builder explanation|reviewed explanation/);expect(calls).toBe(1);
  });
});
