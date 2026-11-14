import {randomUUID} from 'node:crypto';
import {describe,it,expect,vi} from 'vitest';
import {parseTeachingBeat,questionCheckSchema,storyBeatMetadataSchema} from '@living-canvas/protocol';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';

async function fixture(){
  const classify=vi.fn(async()=>({decision:'ALLOW',category:'GENERAL_EDUCATION',confidence:.99,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null}));
  const guardian=new SafetyGuardian({classify,secret:new Uint8Array(32).fill(7)});
  const parent={narration:'A leaf contains cells.',scaleLabel:'Cell · schematic',canvas:{mode:'replace' as const,entities:[{id:'leaf',kind:'circle' as const,x:100,y:100,radius:40}]}};
  await guardian.inspect(parent,'model-output');return {guardian,parent,classify};
}
describe('reviewed story and assessment metadata',()=>{
  it.each(['diagnostic','transfer'] as const)('derives a trusted %s question instance without reviewing opaque IDs as prose',async questionKind=>{
    const {guardian,parent,classify}=await fixture();
    const check=questionCheckSchema.parse({questionInstanceId:randomUUID(),rubricId:randomUUID(),rubricVersion:1,questionKind});
    const beat=parseTeachingBeat({id:randomUUID(),narration:parent.narration,canvas:parent.canvas,check});
    expect(()=>guardian.derive(beat,[parent],'model-output')).not.toThrow();
    expect(guardian.isApproved(beat)).toBe(true);expect(classify).toHaveBeenCalledTimes(1);
  });
  it('derives compiler-owned story identities, camera actions and frame coordinates from reviewed prose',async()=>{
    const {guardian,parent}=await fixture();
    const story=storyBeatMetadataSchema.parse({storyId:randomUUID(),storyRevision:1,shotId:'new-shot',focusObjectId:'new-focus',scaleLabel:parent.scaleLabel});
    const compiled={story,cues:[{id:'focus',action:{type:'camera',x:0,y:0,zoom:2}},{id:'spatial-focus',action:{type:'camera3d',from:{position:{x:0,y:0,z:5},target:{x:0,y:0,z:0}},to:{position:{x:0,y:0,z:3},target:{x:0,y:0,z:0}},durationMs:500}}],cameraSpace:'logical-story'};
    expect(()=>guardian.derive(compiled,[parent],'model-output')).not.toThrow();
  });
  it('does not exempt free-form feedback, labels, malformed IDs or unknown enums from review',async()=>{
    const {guardian,parent}=await fixture();
    for(const changed of [{feedback:'Unreviewed feedback.'},{scaleLabel:'Unreviewed scale label.'},{questionInstanceId:'Unreviewed instructions with spaces.'},{rubricId:'x'.repeat(161)},{questionKind:'new-unreviewed-kind'},{cameraSpace:'unreviewed-space'},{type:'unreviewed-action'},{narration:'diagnostic'}]){
      expect(()=>guardian.derive(changed,[parent],'model-output')).toThrow();
      expect(guardian.isApproved(changed)).toBe(false);
    }
  });
});
