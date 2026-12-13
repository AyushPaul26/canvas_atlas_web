import {describe,expect,it} from 'vitest';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';
import {SAFETY_GENERATION_MESSAGE,SAFETY_UNAVAILABLE_MESSAGE,safetyOutcomeFromError} from '@living-canvas/protocol';

const allowed={decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:.99,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null};

describe('review failure recovery',()=>{
  it('reports an unavailable output reviewer as a connection failure across IPC',async()=>{
    const guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(8),classify:async()=>{throw new Error('temporary provider connection failure');}});
    const content={text:'Vela is a rotating neutron star.'};
    try{
      const error=await guardian.inspect(content,'model-output').catch(error=>error);
      expect(error).toMatchObject({reasonCode:'CLASSIFIER_UNAVAILABLE',message:SAFETY_UNAVAILABLE_MESSAGE});
      const remote=new Error(`Error invoking remote method 'lc:generateLessonNotes': IntentSafetyError: ${error.message}`);
      expect(safetyOutcomeFromError(remote)?.message).toBe(SAFETY_UNAVAILABLE_MESSAGE);
      expect(guardian.isApproved(content)).toBe(false);
    }finally{guardian.dispose();}
  });

  it('keeps an actual uncertain output decision distinct from connection failure',async()=>{
    const guardian=new SafetyGuardian({secret:new Uint8Array(32).fill(8),classify:async()=>({...allowed,decision:'REVIEW',category:'AMBIGUOUS_INTENT',reason_code:'NEEDS_CLARIFICATION'})});
    try{await expect(guardian.inspect({text:'A proposed lesson.'},'model-output')).rejects.toMatchObject({message:SAFETY_GENERATION_MESSAGE,reasonCode:'NEEDS_CLARIFICATION'});}
    finally{guardian.dispose();}
  });
});
