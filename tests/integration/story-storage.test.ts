import {describe,it,expect} from 'vitest';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {DATABASE_VERSION} from '../../apps/desktop/src/main/storage/database';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

describe('durable visual stories',()=>{
  it('backs up a v2 database before adding story tables and preserves its lessons',()=>{
    const directory=mkdtempSync(join(tmpdir(),'atlas-v2-story-')),path=join(directory,'lessons.sqlite');
    try{
      const original=new SessionRepository(path),saved=original.create('Keep my old lesson');original.close();
      const legacy=new DatabaseSync(path);legacy.exec('DROP TABLE visual_story_plans; DROP TABLE question_rubrics; DROP TABLE adaptive_cycles; PRAGMA user_version=2;');legacy.close();
      const migrated=new SessionRepository(path);try{expect(migrated.load(saved.id).topic).toBe('Keep my old lesson');expect(existsSync(`${path}.v2.bak`)).toBe(true);}finally{migrated.close();}
      const backup=new DatabaseSync(`${path}.v2.bak`,{readOnly:true});try{expect(backup.prepare('PRAGMA user_version').get()?.user_version).toBe(2);expect(backup.prepare('SELECT topic FROM sessions WHERE id=?').get(saved.id)?.topic).toBe('Keep my old lesson');}finally{backup.close();}
    }finally{rmSync(directory,{recursive:true,force:true});}
  });
  it('creates v3 tables and preserves immutable plan revisions',async()=>{
    const sessions=new SessionRepository(':memory:');
    try{
      expect(DATABASE_VERSION).toBe(3);
      const {StoryRepository}=await import('../../apps/desktop/src/main/storage/story-repository');
      const session=sessions.create('Photosynthesis');
      const plan={id:'story',version:1 as const,revision:1,planId:'plan',planVersion:1,conceptId:'leaf',objects:[{id:'plant',name:'Plant',representation:'plant' as const,claimIds:[]}],shots:[{id:'overview',purpose:'Explain the organism',focusObjectId:'plant',scaleLabel:'Organism · schematic',representation:'diagram' as const,claimIds:[],nextShotIds:[]}],claims:[]};
      const stories=new StoryRepository(sessions.db);
      stories.save(session.id,plan);
      expect(stories.load(session.id,'story',1)).toEqual(plan);
      expect(()=>stories.save(session.id,{...plan,shots:[{...plan.shots[0],purpose:'Changed'}]})).toThrow(/immutable/i);
      expect(stories.latest(session.id,'leaf')).toEqual(plan);
      expect(stories.load(session.id,'absent',1)).toBeUndefined();
      expect(sessions.load(session.id).topic).toBe('Photosynthesis');
    }finally{sessions.close();}
  });
});
