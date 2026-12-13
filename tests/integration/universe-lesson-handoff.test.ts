import {describe,it,expect,vi} from 'vitest';
import {UniverseService} from '../../apps/desktop/src/main/universe/universe-service';
import {UniverseLessonHandoff} from '../../apps/desktop/src/main/universe/universe-lesson-handoff';

describe('Universe lesson handoff',()=>{
  it('resolves the pinned object and publishes one source-backed lesson without fetching',async()=>{
    const fetcher=vi.fn(async()=>{throw Error('unexpected fetch');});
    const universe=new UniverseService({dataDirectory:'unused',fetch:fetcher as any});
    const selected=(await universe.getCatalog()).objects[0];
    const input={requestId:'request-one',objectId:selected.id,snapshotId:selected.snapshotId};
    const sessions:any[]=[];const store={findUniverseHandoff:vi.fn(),create:vi.fn((topic,preferences,origin)=>{const lesson={id:'lesson-1',topic,origin};sessions.push(lesson);return lesson;}),bindUniverseHandoff:vi.fn(),load:vi.fn(()=>sessions[0]),getPreference:vi.fn()};
    const documents={importPreparedText:vi.fn(async(prepared,options)=>{const manifest={id:'document-1',extractionVersion:1,sha256:prepared.sha256};options.finalize([{manifest,sections:[{id:'section-1',documentId:manifest.id,extractionVersion:1,text:prepared.text}]}]);return [manifest];})};
    const service=new UniverseLessonHandoff(universe,documents as any,store as any,undefined);
    const result=await service.begin(input,new AbortController().signal,()=>{});
    expect(result).toMatchObject({topic:`Learn about ${selected.name}`,origin:{objectId:selected.id,snapshotId:selected.snapshotId,documentId:'document-1'}});
    expect(result.origin!.orientationRef.end).toBeGreaterThan(0);expect(fetcher).not.toHaveBeenCalled();expect(sessions).toHaveLength(1);
  });
});
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DocumentService} from '../../apps/desktop/src/main/documents/document-service';
import {DocumentRepository} from '../../apps/desktop/src/main/storage/document-repository';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';

it('atomically publishes reviewed material and reuses the durable binding',async()=>{
  const root=await mkdtemp(join(tmpdir(),'universe-handoff-')),store=new SessionRepository(':memory:'),documentStore=new DocumentRepository(store.db);
  const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(4),preferences:store,classify:async()=>({decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:1,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null})});
  const documents=new DocumentService({rootDirectory:root,safety,publication:{isCommitted:()=>false,commit:(_id,records,signal,finalize)=>store.transaction(()=>{signal?.throwIfAborted();for(const record of records)documentStore.saveDocument(record.manifest,record.sections);finalize?.(records);})}});
  try{
    const universe=new UniverseService({dataDirectory:root,fetch:vi.fn(async()=>{throw Error('unexpected fetch');}) as any});
    const selected=(await universe.getCatalog()).objects[0],input={requestId:'durable-request',objectId:selected.id,snapshotId:selected.snapshotId};
    const handoff=new UniverseLessonHandoff(universe,documents,store,safety);
    const lesson=await handoff.begin(input,new AbortController().signal,()=>{});
    expect(safety.isApproved(lesson)).toBe(true);expect(documentStore.loadDocument(lesson.origin!.documentId)).toBeDefined();
    const reopened=new UniverseLessonHandoff(universe,documents,store,safety);
    expect((await reopened.begin(input,new AbortController().signal,()=>{})).id).toBe(lesson.id);expect(store.list()).toHaveLength(1);
    await expect(reopened.begin({...input,snapshotId:'different'},new AbortController().signal,()=>{})).rejects.toThrow();
  }finally{safety.dispose();store.close();await rm(root,{recursive:true,force:true});}
});

it('rolls back document, lesson and binding when the guard rejects during publication',async()=>{
  const root=await mkdtemp(join(tmpdir(),'universe-rollback-')),store=new SessionRepository(':memory:'),documentStore=new DocumentRepository(store.db);
  const documents=new DocumentService({rootDirectory:root,publication:{isCommitted:()=>false,commit:(_id,records,_signal,finalize)=>store.transaction(()=>{for(const record of records)documentStore.saveDocument(record.manifest,record.sections);finalize?.(records);})}});
  try{
    const universe=new UniverseService({dataDirectory:root}),selected=(await universe.getCatalog()).objects[0];let calls=0;
    const handoff=new UniverseLessonHandoff(universe,documents,store);
    await expect(handoff.begin({requestId:'rollback-request',objectId:selected.id,snapshotId:selected.snapshotId},new AbortController().signal,()=>{if(++calls===4)throw Error('connection changed');})).rejects.toThrow('connection changed');
    expect(store.list()).toEqual([]);expect(documentStore.listDocuments()).toEqual([]);expect(documents.listDocuments()).toEqual([]);
  }finally{store.close();await rm(root,{recursive:true,force:true});}
});

it('retains and reuses a lesson when cancellation arrives just after commit',async()=>{
  const root=await mkdtemp(join(tmpdir(),'universe-committed-')),store=new SessionRepository(':memory:'),documentStore=new DocumentRepository(store.db),controller=new AbortController();
  const documents=new DocumentService({rootDirectory:root,publication:{isCommitted:()=>false,commit:(_id,records,_signal,finalize)=>{store.transaction(()=>{for(const record of records)documentStore.saveDocument(record.manifest,record.sections);finalize?.(records);});controller.abort();}}});
  try{
    const universe=new UniverseService({dataDirectory:root}),selected=(await universe.getCatalog()).objects[0],input={requestId:'committed-request',objectId:selected.id,snapshotId:selected.snapshotId};
    const handoff=new UniverseLessonHandoff(universe,documents,store),lesson=await handoff.begin(input,controller.signal,()=>{});
    expect(controller.signal.aborted).toBe(true);expect(store.findUniverseHandoff(input)?.id).toBe(lesson.id);expect(store.list()).toHaveLength(1);
  }finally{store.close();await rm(root,{recursive:true,force:true});}
});

it('rejects denied intent and mismatched pinned objects before publication',async()=>{
  const universe=new UniverseService({dataDirectory:'unused'}),selected=(await universe.getCatalog()).objects[0];
  const store={findUniverseHandoff:vi.fn()},documents={importPreparedText:vi.fn()};
  const safety={admit:vi.fn(async()=>{throw Error('denied');})};
  const handoff=new UniverseLessonHandoff(universe,documents as any,store as any,safety as any);
  await expect(handoff.begin({requestId:'deny',objectId:selected.id,snapshotId:selected.snapshotId},new AbortController().signal,()=>{})).rejects.toThrow('denied');
  await expect(handoff.begin({requestId:'mismatch',objectId:'wrong-object',snapshotId:selected.snapshotId},new AbortController().signal,()=>{})).rejects.toThrow(/match/);
  expect(documents.importPreparedText).not.toHaveBeenCalled();
});
