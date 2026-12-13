import {describe,it,expect} from 'vitest';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';

const origin=()=>({version:1 as const,kind:'universe' as const,requestId:'learn-crab-1',objectId:'crab-pulsar',objectName:'Crab Pulsar',objectKind:'pulsar' as const,snapshotId:'crab-seed-1',snapshotSha256:'a'.repeat(64),adapterVersion:'universe-study-v1' as const,documentId:'11111111-1111-4111-8111-111111111111',extractionVersion:1,normalizedSha256:'b'.repeat(64),orientationRef:{documentId:'11111111-1111-4111-8111-111111111111',extractionVersion:1,sectionId:'section-1',start:0,end:20},capturedAt:'2026-11-14T00:00:00.000Z'});
const request=()=>({requestId:'learn-crab-1',objectId:'crab-pulsar',snapshotId:'crab-seed-1'});

describe('durable Universe lesson origin',()=>{
  it('round trips origin and request binding after restart without changing legacy sessions',()=>{
    const dir=mkdtempSync(join(tmpdir(),'atlas-universe-origin-'));let store:SessionRepository|undefined;
    try{
      store=new SessionRepository(join(dir,'lessons.sqlite'));
      const legacy=store.create('ordinary topic');expect(legacy.origin).toBeUndefined();
      const created=store.transaction(()=>{const lesson=store!.create('Learn about Crab Pulsar',undefined,origin());store!.bindUniverseHandoff(request(),lesson.id);return lesson;});
      store.close();store=new SessionRepository(join(dir,'lessons.sqlite'));
      expect(store.load(created.id).origin).toEqual(origin());
      expect(JSON.parse(store.export(created.id)).lesson.origin).toEqual(origin());
      expect(store.findUniverseHandoff(request())?.id).toBe(created.id);
      expect(store.load(legacy.id).origin).toBeUndefined();
      expect(store.db.prepare('PRAGMA user_version').get()).toMatchObject({user_version:3});
    }finally{store?.close();rmSync(dir,{recursive:true,force:true});}
  });
  it('rejects mismatched request reuse and preserves deletion as a tombstone',()=>{
    const store=new SessionRepository(':memory:');try{
      expect(store.findUniverseHandoff(request())).toBeUndefined();
      const lesson=store.create('Crab',undefined,origin());store.bindUniverseHandoff(request(),lesson.id);
      expect(()=>store.findUniverseHandoff({...request(),snapshotId:'other'})).toThrow(/different|match/i);
      const second=store.create('Crab',undefined,origin());expect(()=>store.bindUniverseHandoff(request(),second.id)).toThrow(/already|different|bound/i);
      store.delete(lesson.id);expect(()=>store.findUniverseHandoff(request())).toThrow(/deleted/i);
      expect(store.findUniverseHandoff({...request(),requestId:'new-action'})).toBeUndefined();
      expect(store.list()).toHaveLength(1);
    }finally{store.close();}
  });
  it('rolls back creation and binding together and rejects corrupt origins',()=>{
    const store=new SessionRepository(':memory:');try{
      expect(()=>store.transaction(()=>{const lesson=store.create('Crab',undefined,origin());store.bindUniverseHandoff(request(),lesson.id);throw Error('abort');})).toThrow('abort');
      expect(store.list()).toEqual([]);expect(store.findUniverseHandoff(request())).toBeUndefined();
      const lesson=store.create('Crab',undefined,origin());store.bindUniverseHandoff(request(),lesson.id);
      store.db.prepare('UPDATE sessions SET snapshot=? WHERE id=?').run(JSON.stringify({...lesson,origin:{...origin(),snapshotSha256:'bad'}}),lesson.id);
      expect(()=>store.load(lesson.id)).toThrow();
    }finally{store.close();}
  });
});
