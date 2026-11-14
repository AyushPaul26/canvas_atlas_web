import {it,expect} from 'vitest';
import type {TutorEvent} from '@living-canvas/protocol';
import * as teacher from '../../packages/teacher/src/index';
import {LessonCoordinator} from '../../apps/desktop/src/main/ai/lesson-coordinator';
import {VisualStoryPlanner} from '../../apps/desktop/src/main/ai/visual-story-planner';
import {AssessmentCoordinator} from '../../apps/desktop/src/main/ai/assessment-coordinator';
import type {ProviderRequest} from '../../apps/desktop/src/main/ai/provider-contract';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {StoryRepository} from '../../apps/desktop/src/main/storage/story-repository';
import {AssessmentRepository} from '../../apps/desktop/src/main/storage/assessment-repository';

it.each([false,true])('publishes and assesses narrated story questions through real Guardian provenance (help requested: %s)',async helpRequested=>{
  const store=new SessionRepository(':memory:');
  const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(9),maxCallsPerMinute:1000,classify:async()=>({decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:.99,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null})});
  try{
    const session=store.create('Photosynthesis');
    store.savePlan(session.id,{id:'plan',version:1,title:'Plant oxygen',sourceDocumentIds:[],concepts:[{id:'oxygen',title:'Released oxygen',objectives:['Trace the oxygen released by a plant'],sourceRefs:[],prerequisiteIds:[]}]});
    const stories=new StoryRepository(store.db),assessments=new AssessmentRepository(store.db),events:TutorEvent[]=[];
    let teachingCalls=0,callId=0;
    const questions=['Where does released oxygen come from?',...(helpRequested?['Where does released oxygen come from?']:[]),'A plant receives labeled water. Which released gas contains the label?'];
    const response=(namespace:string,name:string,value:unknown)=>{const call={type:'function_call' as const,namespace,name,call_id:`call-${++callId}`,arguments:JSON.stringify(value)};return {calls:[call],output:[call],text:''};};
    const provider={complete:async(request:ProviderRequest)=>{
      const group=request.tools[0] as {name:string;tools:Array<{name:string}>};
      if(group.name==='story')return response('story','plan_story',{id:'draft',version:1,revision:1,planId:'plan',planVersion:1,conceptId:'oxygen',objects:[{id:'leaf',name:'Leaf',representation:'leaf',claimIds:[]}],shots:[{id:'leaf-shot',purpose:'Trace oxygen in a leaf',focusObjectId:'leaf',scaleLabel:'Leaf tissue · schematic',representation:'diagram',claimIds:[],nextShotIds:[]}],claims:[]});
      if(group.name==='assessment'){
        const payload=JSON.parse((request.input[0] as {content:string}).content);
        if(group.tools[0].name==='prepare_rubric')return response('assessment','prepare_rubric',{id:payload.rubricId,version:payload.rubricVersion,conceptKey:payload.conceptKey,prompt:payload.question,requiredIdeas:['Released oxygen originates in water.'],misconceptionIds:[],sourceRefs:[]});
        return response('assessment','assess_answer',{evidenceId:payload.evidence.id,rubricId:payload.rubric.id,rubricVersion:payload.rubric.version,verdict:'correct',misconceptionIds:[],evidenceQuotes:[payload.evidence.answer],hintUsed:!!payload.evidence.hintUsed,feedback:'You traced the oxygen atoms to water correctly.',assessorVersion:payload.assessorVersion,sourceRefs:[]});
      }
      const question=questions[teachingCalls++],narration=question??'The oxygen atoms released by the plant came from water.';
      const beat={narration,chunks:[{id:'spoken',text:narration}],canvas:{mode:'replace',entities:[{id:'leaf-shape',kind:'circle',x:480,y:270,radius:80,label:'Leaf',fontSize:24}]},next:question?'ask':'finish',...(question?{question}:{})};
      // Once the terminal view has been taught, follow-up checks are fresh beats.
      if(teachingCalls>1)return response('teaching','present_beat',beat);
      return response('teaching','present_story_shot',{shotId:'leaf-shot',beat,bindings:[{objectId:'leaf',memberIds:['leaf-shape']}],focus:{objectId:'leaf',chunkId:'spoken',at:'start',durationMs:0}});
    }};
    const coordinator=new LessonCoordinator({store,provider,teacher,model:()=> 'fixture',emit:event=>events.push(event),safety,storyPlanner:new VisualStoryPlanner({store,stories,provider,model:()=> 'fixture',safety}),assessment:new AssessmentCoordinator({store:assessments,provider,model:()=> 'fixture',safety}),assessments});
    const latestBeat=()=>{expect(events.filter(e=>e.type==='error')).toEqual([]);const event=events.filter((e):e is Extract<TutorEvent,{type:'beat'}>=>e.type==='beat').at(-1);expect(event).toBeDefined();return event!;};
    const present=(event:Extract<TutorEvent,{type:'beat'}>)=>{
      const beat=event.beat,completedChunkIds=beat.chunks!.map(c=>c.id),appliedCueIds=(beat.cues??[]).map(c=>c.id);
      coordinator.savePlayback({sessionId:session.id,epoch:event.epoch,checkpoint:{cursor:{beatId:beat.id,chunkId:'spoken',offsetSeconds:1,passId:'pass'},completedChunkIds,appliedCueIds,baselineScene:beat.canvas.entities,visibleScene:beat.canvas.entities,receipt:{beatId:beat.id,planId:'plan',planVersion:1,passId:'pass',completedChunkIds,appliedCueIds,audioResult:'completed',visualComplete:true}}});
      coordinator.presentProgress({sessionId:session.id,epoch:event.epoch,beatId:beat.id,scene:beat.canvas.entities,narration:beat.narration,complete:true});
    };
    await coordinator.startConcept({sessionId:session.id,conceptId:'oxygen'});
    const first=latestBeat();expect(first.beat.story?.scaleLabel).toBe('Leaf tissue · schematic');expect(first.beat.check?.questionKind).toBe('diagnostic');expect(first.beat.cues?.[0].action.type).toBe('camera');
    expect(()=>safety.assertApproved(first.beat)).not.toThrow();expect(()=>safety.assertApproved(first.beat.narration,'narration')).not.toThrow();
    present(first);expect(store.loadLearningProgress(session.id)?.pendingCheck?.check).toEqual(first.beat.check);
    if(helpRequested){
      await coordinator.send({sessionId:session.id,text:'Help me understand the question.'});
      expect(store.load(session.id).understanding).toBeUndefined();
      const repeated=latestBeat();expect(repeated.beat.id).not.toBe(first.beat.id);expect(repeated.beat.question).toBe(first.beat.question);present(repeated);
    }
    await coordinator.send({sessionId:session.id,text:'Released oxygen comes from water.'});
    const transfer=latestBeat();expect(transfer.beat.id).not.toBe(first.beat.id);expect(transfer.beat.check?.questionKind).toBe('transfer');
    expect(store.load(session.id).understanding?.[0]).toMatchObject({verdict:'correct',feedback:'You traced the oxygen atoms to water correctly.',hintUsed:helpRequested});
    expect(assessments.loadLatestCycle(session.id,'plan:1:oxygen')?.action).toBe('transfer-check');
    expect(()=>safety.assertApproved(store.load(session.id))).not.toThrow();
    present(transfer);await coordinator.send({sessionId:session.id,text:'The released oxygen gas contains oxygen atoms from the labeled water.'});
    const final=latestBeat();expect(final.beat.next).toBe('finish');expect(assessments.loadLatestCycle(session.id,'plan:1:oxygen')?.action).toBe('advance');
    expect(store.load(session.id).understanding).toHaveLength(2);expect(()=>safety.assertApproved(store.load(session.id))).not.toThrow();
    expect(events.filter(e=>e.type==='learning-feedback'&&e.message.includes('unavailable'))).toEqual([]);
  }finally{safety.dispose();store.close();}
});
