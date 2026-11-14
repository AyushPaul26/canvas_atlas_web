import {expect,it} from 'vitest';
import {compileStoryShot,StoryCompileError} from '../../packages/scene/src/story/compiler';
import {storyFixture} from '../fixtures/learning-eval/story-fixture';
import {approvedTriangle} from '../fixtures/visual-assets';
import type {StoryShotDraft} from '../../packages/protocol/src/visual-story';
function fixture(){const plan=storyFixture();plan.shots[0].representation='curated3d';const draft:StoryShotDraft={storyId:plan.id,storyRevision:plan.revision,shotId:'shot',beat:{id:'beat',narration:'A leaf.',chunks:[{id:'chunk',text:'A leaf.'}],canvas:{mode:'replace',entities:[{id:'fallback',kind:'rect',x:0,y:0,width:20,height:20}]},spatialScene:{nodes:[{id:'selected',kind:'curated',assetId:'triangle',position:[5,0,0],material:'neutral'}],camera:{position:[0,0,5],target:[0,0,0]},fallbackDescription:'Leaf diagram'}},bindings:[{objectId:'leaf',memberIds:['selected']}],focus:{objectId:'leaf',chunkId:'chunk',at:'start',durationMs:1000}};return {plan,draft};}
it('requires backend-resolved asset metadata and fits the actual manifest bounds',()=>{
  const {plan,draft}=fixture(),options={viewport:{width:960,height:540},baseline:[]};expect(()=>compileStoryShot(plan,draft,options)).toThrow(StoryCompileError);
  const result=compileStoryShot(plan,draft,{...options,approvedAssets:{triangle:approvedTriangle()}}),focus=result.beat.cues?.find(cue=>cue.action.type==='camera3d');expect(focus?.action).toMatchObject({type:'camera3d',to:{target:[5.5,.5,0]}});
});
it('rejects aggregate approved models beyond the whole-scene vertex budget',()=>{const {plan,draft}=fixture();expect(()=>compileStoryShot(plan,draft,{viewport:{width:960,height:540},baseline:[],approvedAssets:{triangle:{...approvedTriangle(),vertexCount:50001}}})).toThrow(StoryCompileError);});
