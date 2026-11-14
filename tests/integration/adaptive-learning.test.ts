import {it,expect} from 'vitest';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {AssessmentRepository} from '../../apps/desktop/src/main/storage/assessment-repository';
import {AssessmentCoordinator} from '../../apps/desktop/src/main/ai/assessment-coordinator';
import {LessonCoordinator} from '../../apps/desktop/src/main/ai/lesson-coordinator';
import * as teacher from '../../packages/teacher/src/index';
import type {TutorEvent,TeachingBeat} from '@living-canvas/protocol';

it('routes a saved numeric response through assessment and chooses a fresh transfer check without claiming mastery',async()=>{
  const store=new SessionRepository(':memory:');
  try{
    const session=store.create('Inverse-square reasoning');
    store.savePlan(session.id,{id:'plan',version:1,title:'Force',sourceDocumentIds:[],concepts:[{id:'distance',title:'Distance',objectives:['Calculate a ratio'],prerequisiteIds:[],sourceRefs:[]}]});
    const assessments=new AssessmentRepository(store.db);
    assessments.saveRubric(session.id,{id:'rubric',version:1,conceptKey:'plan:1:distance',prompt:'What fraction remains when distance doubles?',requiredIdeas:['Inverse square'],misconceptionIds:['inverse'],sourceRefs:[],numeric:{value:0.25,tolerance:0.001,unit:''}});
    const check={questionInstanceId:'question-1',rubricId:'rubric',rubricVersion:1,questionKind:'diagnostic' as const};
    const beat:TeachingBeat={id:'initial',narration:'What fraction remains when distance doubles?',question:'What fraction remains when distance doubles?',next:'ask',conceptId:'distance',check,canvas:{mode:'replace',entities:[]}};
    store.commitBeat(session.id,beat);
    const progress=store.loadLearningProgress(session.id)!;progress.pendingCheck={conceptId:'distance',question:beat.question!,beatId:beat.id,check};progress.status='checking';store.saveLearningProgress(session.id,progress);
    const events:TutorEvent[]=[];
    let finish=false;
    const provider={complete:async()=>({text:'',output:[],calls:[{type:'function_call' as const,namespace:'teaching',name:'present_beat',call_id:'next',arguments:JSON.stringify({narration:'Now predict the change for a new distance.',chunks:[{id:'chunk',text:'Now predict the change for a new distance.'}],next:finish?'finish':'continue',canvas:{mode:'replace',entities:[]}})}]})};
    const assessment=new AssessmentCoordinator({store:assessments,provider,model:()=> 'selected'});
    const coordinator=new LessonCoordinator({store,assessment,assessments,provider,teacher,model:()=> 'selected',emit:event=>events.push(event)});
    await coordinator.send({sessionId:session.id,text:'0.25'});
    const feedback=events.find(event=>event.type==='learning-feedback'&&event.assessment);
    expect(feedback).toMatchObject({action:'transfer-check',assessment:{verdict:'correct'}});
    expect(store.load(session.id).understanding).toHaveLength(1);
    expect(store.loadLearningProgress(session.id)?.pendingCheck).toBeUndefined();
    expect(store.loadLearningProgress(session.id)?.conceptStates.distance).not.toBe('completed');
    expect(store.readLearnerEvidence(session.id)[0].check).toEqual(check);
    expect(events.some(event=>event.type==='beat')).toBe(true);
    const waiting=store.loadLearningProgress(session.id)!;
    waiting.pendingCheck={conceptId:'distance',question:beat.question!,beatId:beat.id,check};
    store.saveLearningProgress(session.id,waiting);finish=true;events.length=0;
    await coordinator.send({sessionId:session.id,text:'Skip this understanding check and continue.'});
    expect(events.some(event=>event.type==='beat'&&event.beat.next==='finish')).toBe(true);
    expect(store.readLearnerEvidence(session.id).at(-1)?.kind).toBe('skipped');
    expect(store.load(session.id).understanding).toHaveLength(1);
  }finally{store.close();}
});
