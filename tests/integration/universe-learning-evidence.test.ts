import {describe,it,expect,vi} from 'vitest';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {DocumentRepository} from '../../apps/desktop/src/main/storage/document-repository';
import {SourceIndex} from '../../apps/desktop/src/main/documents/source-index';
import {LearningPlanCoordinator} from '../../apps/desktop/src/main/ai/learning-plan-coordinator';
import {VisualStoryPlanner} from '../../apps/desktop/src/main/ai/visual-story-planner';
import {StoryRepository} from '../../apps/desktop/src/main/storage/story-repository';
import {buildLessonContext,MAX_CONTEXT_BYTES} from '../../packages/teacher/src/index';
import type {SourceRef,UniverseLessonOrigin} from '@living-canvas/protocol';

const setup=()=>{
  const store=new SessionRepository(':memory:'),documents=new DocumentRepository(store.db),index=new SourceIndex();
  const text='Recorded candidate; the model verdict is uncertain. Orbits are illustrative.\n'+'Measured period in the archived record. '.repeat(500);
  const section={documentId:'doc',extractionVersion:1,id:'section',text};
  const ref=(start:number,end:number):SourceRef=>({documentId:'doc',extractionVersion:1,sectionId:'section',start,end});
  documents.saveDocument({id:'doc',name:'Candidate.txt',mimeType:'text/plain',byteSize:Buffer.byteLength(text),sha256:'a'.repeat(64),extractionVersion:1,status:'ready',pages:[],warnings:[],coverage:1,createdAt:'2026-11-14T00:00:00.000Z'},[section]);
  index.replace([section]);
  const origin:UniverseLessonOrigin={version:1,kind:'universe',requestId:'r',objectId:'candidate',objectName:'Candidate',objectKind:'star',snapshotId:'v1',snapshotSha256:'b'.repeat(64),adapterVersion:'universe-study-v1',documentId:'doc',extractionVersion:1,normalizedSha256:'a'.repeat(64),orientationRef:ref(0,75),capturedAt:'2026-11-14T00:00:00.000Z'};
  const session=store.create('Learn about Candidate',{level:'beginner',pace:'step-by-step',depth:'detailed'},origin);
  const evidence=[{ref:ref(0,75),text:text.slice(0,75),warnings:[]},{ref:ref(75,150),text:text.slice(75,150),warnings:[]}];
  const draft={id:'draft',version:1,title:'Candidate observations',sourceDocumentIds:['doc'],concepts:[{id:'observations',title:'What is known',objectives:['Distinguish measurements from assumptions'],prerequisiteIds:[],sourceRefs:[ref(75,130)]}]};
  const response=(value= draft)=>({text:'',output:[],calls:[{type:'function_call' as const,namespace:'planning',name:'propose_plan',call_id:'plan',arguments:JSON.stringify(value)}]});
  return {store,documents,index,ref,session,evidence,draft,response};
};

describe('required Universe learning evidence',()=>{
  it('reserves exact qualifiers before lexical hits and rejects an insufficient budget',()=>{
    const f=setup();try{
      const result=f.index.retrieveEvidence({documentIds:['doc'],query:'measured',requiredSourceRefs:[f.ref(0,75)]});
      expect(result[0]).toEqual(f.evidence[0]);
      expect(()=>f.index.retrieveEvidence({documentIds:['doc'],query:'measured',requiredSourceRefs:[f.ref(0,75)]},20)).toThrow(/required|orientation|fit/i);
      expect(()=>f.index.retrieveEvidence({documentIds:['doc'],query:'measured',requiredSourceRefs:[{...f.ref(0,75),extractionVersion:2}]})).toThrow();
    }finally{f.store.close();}
  });
  it('keeps qualifiers in the final bounded teaching context and rejects missing qualifiers',()=>{
    const f=setup();try{
      const evidence=Array.from({length:8},(_,i)=>({ref:f.ref(1000+i*15000,16000+i*15000),text:'x'.repeat(15000),warnings:[]}));
      const context=JSON.parse(buildLessonContext(f.session,'Explain the period',[],[...evidence,...f.evidence]));
      expect(context.sourceEvidence[0]).toEqual(f.evidence[0]);expect(context.contextTruncated).toBe(true);
      expect(Buffer.byteLength(JSON.stringify(context))).toBeLessThanOrEqual(MAX_CONTEXT_BYTES);
      expect(()=>buildLessonContext(f.session,'Explain',[],[f.evidence[1]])).toThrow(/orientation|qualifier/i);
    }finally{f.store.close();}
  });
  it('plans from exact supplied source spans and retains saved preferences',async()=>{
    const f=setup();try{
      const provider={complete:vi.fn(async(_request:any)=>f.response())};
      const planner=new LearningPlanCoordinator({store:f.store,provider,model:()=> 'fake',planningEvidence:async()=>({documentIds:['doc'],excerpts:f.evidence}),validateSourceRef:ref=>{f.documents.assertSourceRef(ref);}});
      const plan=await planner.planTopic({sessionId:f.session.id});
      expect(plan.sourceDocumentIds).toEqual(['doc']);expect(f.store.load(f.session.id).beats).toEqual([]);
      const context=JSON.parse(provider.complete.mock.calls[0][0].input[0].content);
      expect(context.sourceEvidence).toEqual(f.evidence);expect(context.learningPreferences.level).toBe('beginner');
      expect(provider.complete.mock.calls[0][0].instructions).toContain('supplied');
    }finally{f.store.close();}
  });
  it('rejects fabricated source refs, empty grounded concepts and missing resolver before saving',async()=>{
    const f=setup();try{
      let refs=[f.ref(160,200)];const provider={complete:vi.fn(async()=>f.response({...f.draft,concepts:[{...f.draft.concepts[0],sourceRefs:refs}]}))};
      const planner=new LearningPlanCoordinator({store:f.store,provider,model:()=> 'fake',planningEvidence:async()=>({documentIds:['doc'],excerpts:f.evidence}),validateSourceRef:ref=>{f.documents.assertSourceRef(ref);}});
      await expect(planner.planTopic({sessionId:f.session.id})).rejects.toThrow(/supplied/);expect(f.store.loadPlan(f.session.id)).toBeUndefined();
      refs=[];await expect(planner.planTopic({sessionId:f.session.id})).rejects.toThrow(/source|cite/i);
      const absent={complete:vi.fn(async()=>f.response())};await expect(new LearningPlanCoordinator({store:f.store,provider:absent,model:()=> 'fake'}).planTopic({sessionId:f.session.id})).rejects.toThrow(/source|evidence|material/i);expect(absent.complete).not.toHaveBeenCalled();
    }finally{f.store.close();}
  });
  it('blocks story generation when required qualifiers are absent',async()=>{
    const f=setup();try{
      f.store.savePlan(f.session.id,{...f.draft,id:'plan'});
      const provider={complete:vi.fn(async()=>({text:'',output:[],calls:[]}))};
      const stories=new VisualStoryPlanner({store:f.store,stories:new StoryRepository(f.store.db),provider,model:()=> 'fake',evidence:async()=>[f.evidence[1]]});
      await expect(stories.plan({sessionId:f.session.id,conceptId:'observations'},new AbortController().signal)).rejects.toThrow(/orientation|qualifier/i);expect(provider.complete).not.toHaveBeenCalled();
    }finally{f.store.close();}
  });
});
