import { describe, expect, it } from 'vitest';
import { visualStoryPlanSchema } from '../../packages/protocol/src/visual-story';
import { parseTeachingBeat } from '../../packages/protocol/src/core';
import { storyFixture } from '../fixtures/learning-eval/story-fixture';
describe('bounded semantic stories', () => {
  it('accepts maxima and rejects oversized counts', () => {
    const plan = storyFixture(); plan.objects = Array.from({length:64},(_,i)=>({...plan.objects[0],id:`o${i}`})); plan.shots = Array.from({length:12},(_,i)=>({...plan.shots[0],id:`s${i}`,focusObjectId:'o0',nextShotIds:i<11?[`s${i+1}`]:[]}));
    expect(visualStoryPlanSchema.safeParse(plan).success).toBe(true);
    expect(visualStoryPlanSchema.safeParse({...plan, objects:[...plan.objects, {...plan.objects[0],id:'extra'}]}).success).toBe(false);
    expect(visualStoryPlanSchema.safeParse({...plan, shots:[...plan.shots,{...plan.shots[0],id:'extra'}]}).success).toBe(false);
  });
  it('rejects broken references, cycles and disconnected shots', () => {
    const p=storyFixture();
    for (const shot of [{...p.shots[0],focusObjectId:'missing'}, {...p.shots[0],claimIds:['missing']},{...p.shots[0],nextShotIds:['missing']},{...p.shots[0],nextShotIds:['shot']}]) expect(visualStoryPlanSchema.safeParse({...p,shots:[shot]}).success).toBe(false);
    expect(visualStoryPlanSchema.safeParse({...p,objects:[{...p.objects[0],parentId:'leaf',relation:'part-of'}]}).success).toBe(false);
    expect(visualStoryPlanSchema.safeParse({...p,shots:[...p.shots,{...p.shots[0],id:'disconnected'}]}).success).toBe(false);
  });
  it('accepts hierarchy depth eight and rejects nine',()=>{
    const p=storyFixture(), objects=Array.from({length:9},(_,i)=>({...p.objects[0],id:`o${i}`,...(i?{parentId:`o${i-1}`,relation:'part-of'}:{})}));
    expect(visualStoryPlanSchema.safeParse({...p,objects:objects.slice(0,8),shots:[{...p.shots[0],focusObjectId:'o0'}]}).success).toBe(true);
    expect(visualStoryPlanSchema.safeParse({...p,objects,shots:[{...p.shots[0],focusObjectId:'o0'}]}).success).toBe(false);
  });
  it('bounds UTF-8 bytes and preserves legacy beats',()=>{
    const p=storyFixture(); expect(visualStoryPlanSchema.safeParse({...p,claims:Array.from({length:64},(_,i)=>({...p.claims[0],id:`c${i}`,text:'字'.repeat(1000)}))}).success).toBe(false);
    expect(parseTeachingBeat({id:'legacy',narration:'Explain.',canvas:{mode:'replace',entities:[]}}).id).toBe('legacy');
  });
  it('permits a spatial camera only when the beat has a spatial scene',()=>{
    const beat={id:'b',narration:'Explain.',chunks:[{id:'c',text:'Explain.'}],canvas:{mode:'replace',entities:[{id:'fallback',kind:'circle',x:0,y:0,radius:10}]},cues:[{id:'camera',chunkId:'c',at:'start',action:{type:'camera3d',from:{position:[0,0,8],target:[0,0,0]},to:{position:[1,2,8],target:[0,0,0]},durationMs:1000}}]};
    expect(()=>parseTeachingBeat(beat)).toThrow();
    expect(parseTeachingBeat({...beat,spatialScene:{nodes:[{id:'ball',kind:'sphere',position:[0,0,0],material:'green'}],camera:{position:[0,0,8],target:[0,0,0]},fallbackDescription:'A sphere.'}}).cues?.[0].action.type).toBe('camera3d');
  });
});
