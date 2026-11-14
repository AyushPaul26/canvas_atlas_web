import {it,expect,vi} from 'vitest';
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository';
import {StoryRepository} from '../../apps/desktop/src/main/storage/story-repository';
import {VisualStoryPlanner} from '../../apps/desktop/src/main/ai/visual-story-planner';
import {getStoryShotParameters} from '../../packages/teacher/src/story-planner';
import {storyFixture} from '../fixtures/learning-eval/story-fixture';
import {readFileSync} from 'node:fs';
import {visualStoryPlanSchema} from '../../packages/protocol/src/visual-story';

it('keeps the generated shot wire schema within the existing provider property budget',()=>{
  const count=(value:unknown):number=>!value||typeof value!=='object'?0:('properties'in value?Object.keys((value as {properties:object}).properties).length:0)+Object.values(value).reduce<number>((sum,child)=>sum+count(child),0);
  expect(count(getStoryShotParameters())).toBeLessThanOrEqual(100);
});

it('compiles the real rejected plant response through provider-null normalization with child leaf membership intact',()=>{
  const fixture=JSON.parse(readFileSync(new URL('../fixtures/learning-eval/generated-plant-shot.json',import.meta.url),'utf8'));
  const store=new SessionRepository(':memory:');
  try{
    const planner=new VisualStoryPlanner({store,stories:new StoryRepository(store.db),provider:{complete:async()=>({text:'',output:[],calls:[]})},model:()=> 'selected'});
    const result=planner.compile(visualStoryPlanSchema.parse(fixture.plan),fixture.shot,[],[]);
    expect(result.beat.narration).toBe(fixture.shot.beat.narration);
    expect(result.bindings).toEqual([{objectId:'plant',memberIds:['stem','leaf','leaf2']},{objectId:'leaf',memberIds:['leaf']}]);
    expect(result.beat.cues?.find(cue=>cue.action.type==='camera')).toMatchObject({chunkId:'c',at:'start'});
    expect(result.beat.canvas.entities).toHaveLength(9);
  }finally{store.close();}
});

it('advances the accepted shot graph and rejects repeated or prematurely finished story calls',()=>{
  const store=new SessionRepository(':memory:');
  try{
    const planner=new VisualStoryPlanner({store,stories:new StoryRepository(store.db),provider:{complete:async()=>({text:'',output:[],calls:[]})},model:()=> 'selected'});
    const plan=storyFixture();plan.shots[0].nextShotIds=['detail'];plan.shots.push({...plan.shots[0],id:'detail',nextShotIds:[]});
    const input={shotId:'shot',beat:{narration:'A personalized explanation.',chunks:[{id:'spoken',text:'A personalized explanation.'}],canvas:{mode:'replace',entities:[]}},bindings:[]};
    expect(()=>planner.compile(plan,{...input,beat:{...input.beat,next:'finish'}},[],[])).toThrow(/finish|remaining/i);
    const first=planner.compile(plan,input,[],[]).beat;
    expect(()=>planner.compile(plan,input,[],[first])).toThrow(/next|expected/i);
    const last=planner.compile(plan,{...input,shotId:'detail',beat:{...input.beat,next:'finish'}},[],[first]).beat;
    expect(last.next).toBe('finish');
    expect(()=>planner.compile(plan,{...input,shotId:'detail'},[],[first,last])).toThrow(/complete|next|expected/i);
  }finally{store.close();}
});

it('generates a persisted, source-honest story for the active learner and rejects cancelled output',async()=>{
  const store=new SessionRepository(':memory:');
  try{
    const session=store.create('photosynthesis',{level:'beginner',pace:'step-by-step',depth:'detailed'});
    store.savePlan(session.id,{id:'plan',version:1,title:'Plant energy',sourceDocumentIds:[],concepts:[{id:'leaf',title:'Leaf',objectives:['Explain energy conversion'],prerequisiteIds:[],sourceRefs:[]}]});
    const draft={id:'draft',version:1,revision:1,planId:'plan',planVersion:1,conceptId:'leaf',objects:[{id:'plant',name:'Plant',representation:'plant',claimIds:[]}],shots:[{id:'whole',purpose:'Introduce the plant',focusObjectId:'plant',scaleLabel:'Organism · schematic',representation:'diagram',claimIds:[],nextShotIds:[]}],claims:[]};
    const provider={complete:vi.fn(async()=>({text:'',output:[],calls:[{type:'function_call' as const,namespace:'story',name:'plan_story',call_id:'story-call',arguments:JSON.stringify(draft)}]}))};
    const planner=new VisualStoryPlanner({store,stories:new StoryRepository(store.db),provider,model:()=> 'selected'});
    const plan=await planner.plan({sessionId:session.id,conceptId:'leaf'},new AbortController().signal);
    expect(plan.id).not.toBe('draft');expect(plan.shots[0].focusObjectId).toBe('plant');
    expect(provider.complete.mock.calls[0]).toBeDefined();
    const calls=provider.complete.mock.calls as unknown as Array<[ {input:unknown[]} ]>;
    expect(JSON.stringify(calls[0][0].input)).toContain('beginner');
    expect(new StoryRepository(store.db).latest(session.id,'leaf')).toEqual(plan);
    const cancel=new AbortController();cancel.abort();
    await expect(planner.plan({sessionId:session.id,conceptId:'leaf'},cancel.signal)).rejects.toThrow();
  }finally{store.close();}
});
