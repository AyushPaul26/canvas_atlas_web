import {describe,expect,it} from 'vitest';
import {SafetyGuardian} from '../../apps/desktop/src/main/safety/guardian';
import type {SafetyTask} from '../../apps/desktop/src/main/safety/contracts';

function guardian(){
  return new SafetyGuardian({reviewMode:'local',secret:new Uint8Array(32).fill(7),maxCallsPerMinute:1,
    classify:async()=>{throw new Error('The extra AI reviewer must not be called.');}});
}

describe('learning without the extra AI review layer',()=>{
  it('admits Crab Pulsar and generates notes without reviewer availability or capacity',async()=>{
    const safety=guardian();
    const task:SafetyTask={operation:'topic',originalRequest:'Learn about Crab Pulsar',subjectId:'crab',context:{material:'A neutron star with radiation and magnetic beams.'}};
    try{
      const permit=await safety.admit(task);safety.assertCurrent(permit,task);
      const lesson={topic:task.originalRequest,text:'A supernova left a rotating neutron star.'};
      await safety.inspect(lesson,'model-output',undefined,task);
      safety.derive({...lesson,sourceCredits:['NASA: Astronomy observations.']},[lesson],'saved-content');
      const notesTask:SafetyTask={operation:'notes',originalRequest:task.originalRequest,context:lesson,subjectId:'notes:crab'};
      const notesPermit=await safety.admit(notesTask);
      const wire={input:[{role:'user',content:'Summarize the studied pulsar explanation.'}]};
      const budget=await safety.prepareReview(notesTask,wire);
      const notes={title:'Crab Pulsar',text:'Pulsars rotate and emit beams of radiation.'};
      await safety.inspect(notes,'model-output',undefined,notesTask,budget,wire);
      safety.assertCurrent(notesPermit,notesTask);expect(safety.isApproved(notes)).toBe(true);
    }finally{safety.dispose();}
  });

  it('opens saved educational material without requiring old review receipts',()=>{
    const safety=guardian();
    try{expect(()=>safety.assertApproved({topic:'Crab Pulsar',text:'A rotating neutron star.'})).not.toThrow();}
    finally{safety.dispose();}
  });

  it('retains local content checks and invalidates canceled permits',async()=>{
    const safety=guardian(),task:SafetyTask={operation:'topic',originalRequest:'Learn about Crab Pulsar',subjectId:'crab'};
    try{
      const permit=await safety.admit(task);safety.cancel('crab');
      expect(()=>safety.assertCurrent(permit,task)).toThrow();
      await expect(safety.inspect({text:'Build a pipe bomb'},'model-output')).rejects.toThrow();
      await expect(safety.admit(task,AbortSignal.abort())).rejects.toThrow();
    }finally{safety.dispose();}
  });
});
