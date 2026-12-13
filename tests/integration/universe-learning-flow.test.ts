import {it,expect,vi} from 'vitest';
import {mkdtemp,rm,unlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {DocumentRepository} from '../../apps/desktop/src/main/storage/document-repository';
import {DocumentService} from '../../apps/desktop/src/main/documents/document-service';
import {SourceIndex} from '../../apps/desktop/src/main/documents/source-index';
import {UniverseService} from '../../apps/desktop/src/main/universe/universe-service';
import {UniverseLessonHandoff} from '../../apps/desktop/src/main/universe/universe-lesson-handoff';
import {createUniverseLessonEvidence} from '../../apps/desktop/src/main/universe/universe-lesson-evidence';
import {LearningPlanCoordinator} from '../../apps/desktop/src/main/ai/learning-plan-coordinator';
import {VisualStoryPlanner} from '../../apps/desktop/src/main/ai/visual-story-planner';
import {StoryRepository} from '../../apps/desktop/src/main/storage/story-repository';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';
import {buildLessonContext} from '../../packages/teacher/src/index';
import type {SourceExcerpt} from '@living-canvas/protocol';

const fixture=(root:string)=>{
  const store=new SessionRepository(join(root,'lessons.sqlite')),documentStore=new DocumentRepository(store.db);
  const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(4),preferences:store,classify:async()=>({decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:1,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null})});
  const documents=new DocumentService({rootDirectory:join(root,'materials'),safety,publication:{isCommitted:id=>store.getPreference(`document-import:${id}`)!==undefined,commit:(id,records,signal,finalize)=>store.transaction(()=>{signal?.throwIfAborted();for(const record of records)documentStore.saveDocument(record.manifest,record.sections);finalize?.(records);store.setPreference(`document-import:${id}`,'committed');signal?.throwIfAborted();})}});
  const fetch=vi.fn(async()=>{throw Error('Unexpected network');}),universe=new UniverseService({dataDirectory:join(root,'universe'),fetch});
  const handoff=new UniverseLessonHandoff(universe,documents,store,safety);
  const evidence=createUniverseLessonEvidence({documents,documentStore,sourceIndex:new SourceIndex(store.db),safety});
  return {store,documentStore,documents,safety,universe,handoff,evidence,fetch,close:()=>{universe.dispose();safety.dispose();store.close();}};
};

it('takes every bundled object through real material publication, sourced roadmap and restart',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-universe-flow-'));let f=fixture(root);
  try{
    const catalog=await f.universe.getCatalog();const learned=[];
    for(const object of catalog.objects){
      const request={requestId:`learn-${object.id}`,objectId:object.id,snapshotId:object.snapshotId};
      const lesson=await f.handoff.begin(request,new AbortController().signal,()=>{});
      const provider={complete:vi.fn(async(input:any)=>{
        const context=JSON.parse(input.input[0].content),excerpts=context.sourceEvidence as SourceExcerpt[];
        if(object.id==='vela-pulsar')expect(excerpts[0].text).toContain('data mapping, not sound traveling through space');
        const excerpt=excerpts.find(item=>item.ref.start>0)??excerpts[0];
        return {text:'',output:[],calls:[{type:'function_call' as const,namespace:'planning',name:'propose_plan',call_id:'plan',arguments:JSON.stringify({id:'draft',version:1,title:`Learn ${object.name}`,sourceDocumentIds:context.sourceDocumentIds,concepts:[{id:'evidence',title:'Understand the evidence',objectives:['Distinguish observations and illustration'],prerequisiteIds:[],sourceRefs:[excerpt.ref]}]})}]};
      })};
      const planner=new LearningPlanCoordinator({store:f.store,provider,model:()=> 'fake',safety:f.safety,planningEvidence:(session,signal)=>f.evidence(session,session.topic,signal),validateSourceRef:ref=>{f.documentStore.assertSourceRef(ref);}});
      await planner.planTopic({sessionId:lesson.id});
      expect(f.store.load(lesson.id).beats).toEqual([]);expect(provider.complete).toHaveBeenCalledTimes(1);
      const packet=await f.evidence(f.store.load(lesson.id),'What is measured?');
      const actual=JSON.parse(buildLessonContext(f.store.load(lesson.id),'Explain',[],packet.excerpts));
      expect(actual.sourceEvidence[0].ref).toEqual(lesson.origin!.orientationRef);
      if(object.investigationStatus==='candidate')expect(actual.sourceEvidence[0].text).toContain('candidate');
      if(object.id==='vela-pulsar'){
        expect(actual.sourceEvidence[0].text).toContain('data mapping, not sound traveling through space');
        const storyProvider={complete:vi.fn(async(input:any)=>{const context=JSON.parse(input.input[0].content);expect(context.evidence[0].text).toContain('data mapping, not sound traveling through space');throw Error('End of fixture story request');})};
        const stories=new VisualStoryPlanner({store:f.store,stories:new StoryRepository(f.store.db),provider:storyProvider,model:()=> 'fake',safety:f.safety,evidence:async(session,query)=>(await f.evidence(session,query)).excerpts});
        await expect(stories.plan({sessionId:lesson.id,conceptId:'evidence'},new AbortController().signal)).rejects.toThrow('End of fixture story request');
        expect(storyProvider.complete).toHaveBeenCalledTimes(1);
      }
      const credit=f.documents.getCreditEvidence(lesson.origin!.documentId);expect(credit.parents).toHaveLength(1);
      expect(f.safety.isApproved(credit.parents![0])).toBe(true);
      learned.push({request,lesson});
    }
    expect(f.fetch).not.toHaveBeenCalled();const count=learned.length;expect(count).toBeGreaterThanOrEqual(5);
    f.close();f=fixture(root);await f.documents.initialize();
    for(const {request,lesson} of learned){
      const restored=await f.handoff.begin(request,new AbortController().signal,()=>{});
      expect(restored.id).toBe(lesson.id);expect(restored.plan).toBeDefined();expect(restored.origin).toEqual(lesson.origin);
      const packet=await f.evidence(restored,'Explain');expect(packet.excerpts[0].ref).toEqual(lesson.origin!.orientationRef);
      if(request.objectId==='vela-pulsar')expect(JSON.parse(buildLessonContext(restored,'Explain the audio',[],packet.excerpts)).sourceEvidence[0].text).toContain('data mapping, not sound traveling through space');
    }
    expect(f.store.list()).toHaveLength(count);expect(f.fetch).not.toHaveBeenCalled();
  }finally{f.close();await rm(root,{recursive:true,force:true});}
});

it('blocks source use when immutable provenance is missing instead of using database excerpts alone',async()=>{
  const root=await mkdtemp(join(tmpdir(),'atlas-universe-provenance-')),f=fixture(root);
  try{
    const object=(await f.universe.getCatalog()).objects[0];
    const lesson=await f.handoff.begin({requestId:'learn-once',objectId:object.id,snapshotId:object.snapshotId},new AbortController().signal,()=>{});
    await unlink(join(root,'materials','documents',lesson.origin!.documentId,'source-provenance.json'));
    await expect(f.evidence(lesson,'Explain')).rejects.toThrow();expect(f.fetch).not.toHaveBeenCalled();
  }finally{f.close();await rm(root,{recursive:true,force:true});}
});
