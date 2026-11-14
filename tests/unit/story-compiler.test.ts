import { expect, it } from 'vitest';
import { compileStoryShot, StoryCompileError } from '../../packages/scene/src/story/compiler';
import { evaluateVisualFrame } from '../../packages/scene/src/timeline';
import { storyFixture } from '../fixtures/learning-eval/story-fixture';
import type { StoryShotDraft, VisualStoryPlan } from '../../packages/protocol/src/visual-story';
import { readFileSync } from 'node:fs';
import { storyEntityBounds } from '../../packages/scene/src/story/focus';
const draft=()=>({storyId:'story',storyRevision:1,shotId:'shot',beat:{id:'beat',narration:'Explain.',chunks:[{id:'chunk',text:'Explain.'}],canvas:{mode:'replace' as const,entities:[{id:'selected',kind:'rect' as const,x:0,y:0,width:100,height:100},{id:'unrelated',kind:'rect' as const,x:9000,y:9000,width:100,height:100}]}},bindings:[{objectId:'leaf',memberIds:['selected']}],focus:{objectId:'leaf',chunkId:'chunk',at:'start' as const,durationMs:1000}});
it('compiles selected members into a deterministic narrated camera and immutable metadata',()=>{
  const source=draft(), before=JSON.stringify(source), compiled=compileStoryShot(storyFixture(),source,{viewport:{width:960,height:540},baseline:[]});
  expect(compiled.beat.story).toMatchObject({storyId:'story',shotId:'shot',focusObjectId:'leaf'});
  const at=(time:number)=>evaluateVisualFrame(compiled.beat,{beatId:'beat',chunkId:'chunk',offsetSeconds:time,passId:'pass'},{entities:[],chunkDurations:{chunk:2}});
  expect(at(.5).camera?.zoom).toBeCloseTo(2.552); expect(at(1).camera?.zoom).toBeCloseTo(4.104); expect(at(.5).cameraSpace).toBe('logical-story');
  at(2); expect(at(.5)).toEqual(at(.5)); expect(JSON.stringify(source)).toBe(before);
  expect(evaluateVisualFrame(compiled.beat,{beatId:'beat',chunkId:'chunk',offsetSeconds:0,passId:'pass'},{entities:[],reducedMotion:true}).camera?.zoom).toBeCloseTo(4.104);
});
it('accepts exact shared geometry only along a declared part-of chain',()=>{
  const plan=storyFixture();
  plan.objects.unshift({id:'plant',name:'Plant',representation:'plant',claimIds:[]});
  Object.assign(plan.objects[1],{parentId:'plant',relation:'part-of'});
  const source=draft();source.bindings.unshift({objectId:'plant',memberIds:['selected','unrelated']});
  const result=compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]});
  expect(result.bindings).toEqual(source.bindings);
  expect(result.beat.cues?.find(cue=>cue.action.type==='camera')?.action).toMatchObject({zoom:4.104});
  plan.objects.push({id:'sibling',name:'Other leaf',parentId:'plant',relation:'part-of',representation:'leaf',claimIds:[]});
  source.bindings.push({objectId:'sibling',memberIds:['selected']});
  expect(()=>compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]})).toThrow(/ownership|related|ancestor/i);
  source.bindings.pop();plan.objects[1].relation='detail-view-of';
  expect(()=>compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]})).toThrow(/ownership|related|ancestor/i);
});

const semanticPlan=():VisualStoryPlan=>({
  ...storyFixture(),
  objects:[{id:'plant',name:'Plant',representation:'plant',claimIds:[]},{id:'leaf',name:'Leaf',parentId:'plant',relation:'part-of',representation:'leaf',claimIds:[]},{id:'chloroplast',name:'Chloroplast',parentId:'leaf',relation:'part-of',representation:'chloroplast',claimIds:[]}],
  shots:['plant','leaf','chloroplast'].map((id,index)=>({id,purpose:`Explain ${id}`,focusObjectId:id,scaleLabel:'Schematic enlargement, not to scale',representation:'procedural3d',claimIds:[],nextShotIds:index===2?[]:[['leaf','chloroplast'][index]]}))
});
const semanticDraft=(shotId:string):StoryShotDraft=>({storyId:'story',storyRevision:1,shotId,beat:{id:`beat:${shotId}`,narration:'This is the generated personalized explanation.',chunks:[{id:'spoken',text:'This is the generated personalized explanation.'}],canvas:{mode:'replace',entities:[]}},bindings:[]});

it('builds playable semantic plant, leaf and chloroplast shots in the production compiler without replacing narration',()=>{
  const plan=semanticPlan();
  for(const shot of plan.shots){
    const input=semanticDraft(shot.id),before=JSON.stringify(input),result=compileStoryShot(plan,input,{viewport:{width:960,height:540},baseline:[]});
    expect(result.beat.narration).toBe(input.beat.narration);
    expect(result.beat.canvas.entities.length).toBeGreaterThan(2);
    expect(result.beat.spatialScene?.nodes.length).toBeGreaterThan(1);
    expect(result.bindings.find(binding=>binding.objectId===shot.focusObjectId)?.memberIds.length).toBeGreaterThan(1);
    const camera=result.beat.cues?.find(cue=>cue.action.type==='camera3d');
    expect(camera).toMatchObject({chunkId:'spoken',at:'start'});
    if(camera?.action.type!=='camera3d')throw Error('Missing playable spatial focus');
    expect(camera.action.from).not.toEqual(camera.action.to);
    const at=(offsetSeconds:number)=>evaluateVisualFrame(result.beat,{beatId:result.beat.id,chunkId:'spoken',offsetSeconds,passId:'pass'},{entities:[],chunkDurations:{spoken:4}});
    const paused=at(.4);at(.8);expect(at(.4)).toEqual(paused);
    expect(at(2).spatialScene?.camera).toEqual(camera.action.to);
    expect(JSON.stringify(input)).toBe(before);
  }
});

it('enforces focused geometry in the actual representation and never accepts empty generic 3D shots',()=>{
  const plan=semanticPlan();plan.objects[0].representation='generic';
  expect(()=>compileStoryShot(plan,semanticDraft('plant'),{viewport:{width:960,height:540},baseline:[]})).toThrow(StoryCompileError);
  const source=semanticDraft('plant');source.beat.canvas.entities=[{id:'board',kind:'rect',x:0,y:0,width:20,height:20}];source.bindings=[{objectId:'plant',memberIds:['board']}];
  expect(()=>compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]})).toThrow(/spatial|3D|geometry/i);
});

it('preserves authored spatial geometry and adds a narration-anchored camera when focus was omitted',()=>{
  const plan=semanticPlan(),source=semanticDraft('leaf');
  source.beat.canvas.entities=[{id:'fallback',kind:'rect',x:0,y:0,width:20,height:20}];
  source.beat.spatialScene={nodes:[{id:'custom',kind:'sphere',position:[3,2,0],scale:[2,1,.5],material:'green'}],camera:{position:[0,0,12],target:[0,0,0]},fallbackDescription:'Custom leaf section'};
  source.bindings=[{objectId:'leaf',memberIds:['custom']}];
  const result=compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]});
  expect(result.beat.spatialScene).toEqual(source.beat.spatialScene);
  expect(result.beat.canvas).toEqual(source.beat.canvas);
  expect(result.beat.cues?.find(cue=>cue.action.type==='camera3d')?.action).toMatchObject({to:{target:[3,2,0]}});
});
it('exposes generated spatial part anchors and prevents authored identifiers from being silently overwritten',()=>{
  const plan=semanticPlan(),source=semanticDraft('plant');
  const result=compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]});
  const child=result.bindings.find(binding=>binding.objectId==='leaf');
  expect(child?.memberIds.some(id=>result.beat.spatialScene?.nodes.some(node=>node.id===id))).toBe(true);
  source.beat.canvas.entities=[{id:'plant:stem3d',kind:'text',x:700,y:200,text:'An authored explanation'}];
  expect(()=>compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]})).toThrow(/collid/i);
});
it('keeps generated views valid for long accepted names and multiple semantic children',()=>{
  const plan=semanticPlan();plan.objects[0].name='P'.repeat(240);
  plan.objects.push({id:'second-leaf',name:'Another leaf',parentId:'plant',relation:'part-of',representation:'leaf',claimIds:[]});
  const plant=compileStoryShot(plan,semanticDraft('plant'),{viewport:{width:960,height:540},baseline:[]});
  expect(plant.bindings.filter(binding=>['leaf','second-leaf'].includes(binding.objectId))).toHaveLength(1);
  const leaf=compileStoryShot(plan,semanticDraft('leaf'),{viewport:{width:960,height:540},baseline:[]});
  expect(leaf.beat.spatialScene?.nodes.every(node=>(node.label?.length??0)<=240)).toBe(true);
});
it('keeps the real authored chloroplast explanation unobscured and fully framed around automatic geometry',()=>{
  const plan=semanticPlan();plan.shots[2].representation='diagram';
  const source=semanticDraft('chloroplast');source.beat=JSON.parse(readFileSync(new URL('../fixtures/learning-eval/generated-chloroplast-labels.json',import.meta.url),'utf8'));
  const result=compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]});
  expect(result.beat.narration).toBe(source.beat.narration);
  const authoredIds=new Set(source.beat.canvas.entities.map(entity=>entity.id)),generated=result.beat.canvas.entities.filter(entity=>!authoredIds.has(entity.id));
  expect(result.beat.canvas.entities.slice(-source.beat.canvas.entities.length)).toEqual(source.beat.canvas.entities);
  for(const entity of generated){
    const [left,top,right,bottom]=storyEntityBounds(entity);
    for(const label of source.beat.canvas.entities.filter(entity=>entity.kind==='text')){
      const [labelLeft,labelTop,labelRight,labelBottom]=storyEntityBounds(label);
      expect(left<labelRight&&right>labelLeft&&top<labelBottom&&bottom>labelTop).toBe(false);
    }
  }
  const focus=result.beat.cues?.find(cue=>cue.id.endsWith(':story-focus')&&cue.action.type==='camera');
  if(focus?.action.type!=='camera')throw Error('Missing camera');
  for(const entity of result.beat.canvas.entities){
    const [left,top,right,bottom]=storyEntityBounds(entity),camera=focus.action;
    expect(camera.x+left*camera.zoom).toBeGreaterThanOrEqual(0);
    expect(camera.y+top*camera.zoom).toBeGreaterThanOrEqual(0);
    expect(camera.x+right*camera.zoom).toBeLessThanOrEqual(960);
    expect(camera.y+bottom*camera.zoom).toBeLessThanOrEqual(540);
  }
  expect(result.bindings.find(binding=>binding.objectId==='chloroplast')?.memberIds).not.toContain('light-stage');
  const at=(offsetSeconds:number)=>evaluateVisualFrame(result.beat,{beatId:result.beat.id,chunkId:'c1',offsetSeconds,passId:'layout'},{entities:[],chunkDurations:{c1:4,c2:4,c3:4,c4:4,c5:4}});
  expect(at(0).camera!.zoom).toBeLessThan(at(1).camera!.zoom);
});

it('requests a layout repair instead of covering an authored board with automatic geometry',()=>{
  const plan=semanticPlan(),source=semanticDraft('plant');plan.shots[0].representation='diagram';
  source.beat.canvas.entities=[{id:'full',kind:'rect',x:0,y:0,width:960,height:540}];
  expect(()=>compileStoryShot(plan,source,{viewport:{width:960,height:540},baseline:[]})).toThrow(/space|band|layout/i);
});
it('rejects missing members, duplicate ownership, annotations and unknown chunks with a typed fallback',()=>{
  for(const mutate of [(d:ReturnType<typeof draft>)=>{d.bindings[0].memberIds=['missing'];},(d:ReturnType<typeof draft>)=>{d.bindings.push(d.bindings[0]);},(d:ReturnType<typeof draft>)=>{Object.assign(d.beat.canvas.entities[0],{semanticRole:'learner-note'});},(d:ReturnType<typeof draft>)=>{d.focus.chunkId='missing';}]) {
    const d=draft(); mutate(d); expect(()=>compileStoryShot(storyFixture(),d,{viewport:{width:960,height:540},baseline:[]})).toThrow(StoryCompileError);
  }
});
