import {describe,expect,it} from 'vitest';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';
import {compileStoryShot} from '../../packages/scene/src/story/compiler';
import {STORY_SCAFFOLD} from '../../packages/scene/src/story/scaffold';
import type {StoryShotDraft,VisualStoryPlan} from '../../packages/protocol/src/visual-story';
import {storyFixture} from '../fixtures/learning-eval/story-fixture';

const plan=():VisualStoryPlan=>({...storyFixture(),objects:[
  {id:'plant',name:'Plant',representation:'plant',claimIds:[]},
  {id:'leaf',name:'Leaf',parentId:'plant',relation:'part-of',representation:'leaf',claimIds:[]},
  {id:'cell',name:'Cell',parentId:'leaf',relation:'part-of',representation:'cell',claimIds:[]},
  {id:'chloroplast',name:'Chloroplast',parentId:'cell',relation:'part-of',representation:'chloroplast',claimIds:[]},
],shots:['plant','leaf','cell','chloroplast'].map((id,index,ids)=>({id,purpose:`Explain ${id}`,focusObjectId:id,scaleLabel:'Schematic enlargement, not to scale',representation:'procedural3d',claimIds:[],nextShotIds:index+1<ids.length?[ids[index+1]]:[]}))});
const draft=(shotId:string):StoryShotDraft=>({storyId:'story',storyRevision:1,shotId,beat:{id:`beat:${shotId}`,narration:'Light supplies energy for photosynthesis.',chunks:[{id:'spoken',text:'Light supplies energy for photosynthesis.'}],canvas:{mode:'replace',entities:[]}},bindings:[]});
async function reviewedShot(shotId:string,parentName?:string){
  const guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(7),classify:async()=>({decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:.99,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null})});
  for(const phrase of Object.values(STORY_SCAFFOLD))guardian.registerTrusted(phrase);
  const story=plan(),source=draft(shotId),response={calls:[{arguments:JSON.stringify(source)}]},lesson={id:'lesson',topic:'Teach photosynthesis',title:'Photosynthesis',messages:[],beats:[],scene:[],controls:{}};
  if(parentName)story.objects[0].name=parentName;
  for(const value of [story,response,lesson])await guardian.inspect(value,'model-output');
  const compiled=compileStoryShot(story,source,{viewport:{width:960,height:540},baseline:[]});
  return {guardian,compiled,parents:[response,lesson,story],story,source};
}
describe('procedural builder safety provenance',()=>{
  it.each(['plant','leaf','cell','chloroplast'])('accepts reviewed %s geometry plus only fixed application scaffold',async shotId=>{
    const {guardian,compiled,parents}=await reviewedShot(shotId);
    expect(()=>guardian.derive(compiled.beat,parents,'model-output')).not.toThrow();
    expect(guardian.isApproved(compiled.beat)).toBe(true);
  });
  it('preserves complete approved parent names at the accepted length bound',async()=>{
    const name='P'.repeat(240),{guardian,compiled,parents}=await reviewedShot('leaf',name);
    expect(compiled.beat.spatialScene!.nodes.some(node=>node.label===name)).toBe(true);
    expect(()=>guardian.derive(compiled.beat,parents,'model-output')).not.toThrow();
  });
  it('does not let builder registration approve new labels, fallback explanations or generated object names',async()=>{
    const {guardian,compiled,parents,story,source}=await reviewedShot('leaf');
    for(const field of ['label','fallback'] as const){
      const changed=structuredClone(compiled.beat);
      if(field==='label')changed.spatialScene!.nodes[0].label='Unreviewed private label';else changed.spatialScene!.fallbackDescription+=' Unreviewed private explanation.';
      expect(()=>guardian.derive(changed,parents,'model-output')).toThrow();expect(guardian.isApproved(changed)).toBe(false);
    }
    const changed=structuredClone(story);changed.objects.find(object=>object.id==='leaf')!.name='Unreviewed private object name';
    const unreviewed=compileStoryShot(changed,source,{viewport:{width:960,height:540},baseline:[]});
    expect(()=>guardian.derive(unreviewed.beat,parents,'model-output')).toThrow();expect(guardian.isApproved(unreviewed.beat)).toBe(false);
  });
});
