import {expect,it} from 'vitest';
import {LessonCoordinator} from '../../apps/desktop/src/main/ai/lesson-coordinator';
import {VisualStoryPlanner} from '../../apps/desktop/src/main/ai/visual-story-planner';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {StoryRepository} from '../../apps/desktop/src/main/storage/story-repository';
import * as teacher from '../../packages/teacher/src/index';
import {storyFixture} from '../fixtures/learning-eval/story-fixture';
import type {TutorEvent} from '@living-canvas/protocol';

it.each(['ordinary-finish','repeated-shot'])('repairs %s rather than skipping the connected story',async failure=>{
  const store=new SessionRepository(':memory:');
  try{
    const lesson=store.create('Explain a plant leaf');
    store.savePlan(lesson.id,{id:'plan',version:1,title:'Leaf',sourceDocumentIds:[],concepts:[{id:'concept',title:'Leaf',objectives:['Explain a leaf'],prerequisiteIds:[],sourceRefs:[]}]});
    const story=storyFixture();story.shots[0].nextShotIds=['detail'];story.shots.push({...story.shots[0],id:'detail',nextShotIds:[]});
    const beat=(next:string)=>({narration:'A leaf captures sunlight.',chunks:[{id:'spoken',text:'A leaf captures sunlight.'}],cues:[],next,canvas:{mode:'replace',entities:[]}});
    const shot=(id:string,next:string)=>({shotId:id,bindings:[],beat:beat(next)});
    let rounds=0;const events:TutorEvent[]=[];
    const provider={complete:async()=>{
      rounds++;
      const drafts=failure==='ordinary-finish'?(rounds===1?[{name:'present_beat',value:beat('finish')}]:[{name:'present_story_shot',value:shot('shot','continue')}]):rounds===1?[{name:'present_story_shot',value:shot('shot','continue')},{name:'present_story_shot',value:shot('shot','continue')}]:[{name:'present_story_shot',value:shot('detail','finish')}];
      const calls=drafts.map((draft,index)=>({type:'function_call' as const,namespace:'teaching',name:draft.name,call_id:`call-${rounds}-${index}`,arguments:JSON.stringify(draft.value)}));
      return {calls,output:calls,text:''};
    }};
    const planner=new VisualStoryPlanner({store,stories:new StoryRepository(store.db),provider,model:()=> 'model'});planner.plan=async()=>story;
    const coordinator=new LessonCoordinator({store,teacher,provider,model:()=> 'model',emit:event=>events.push(event),storyPlanner:planner});
    await coordinator.startConcept({sessionId:lesson.id,conceptId:'concept'});
    const prepared=events.flatMap(event=>event.type==='beat'?[event.beat]:[]);
    expect(rounds).toBe(2);
    expect(prepared.map(value=>value.story?.shotId)).toEqual(failure==='ordinary-finish'?['shot']:['shot','detail']);
    expect(events.some(event=>event.type==='error')).toBe(false);
  }finally{store.close();}
});
