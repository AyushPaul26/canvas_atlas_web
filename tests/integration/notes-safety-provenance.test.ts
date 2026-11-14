import {describe,expect,it,vi} from 'vitest';
import type {LessonSession} from '@living-canvas/protocol';
import {NotesCoordinator} from '../../apps/desktop/src/main/notes/notes-coordinator';
import {SafetyGuardian,type SafetyAudit} from '../../apps/desktop/src/main/safety/guardian';
import type {SafetyEvaluation} from '../../apps/desktop/src/main/safety/contracts';
import type {ProviderRequest} from '../../apps/desktop/src/main/ai/provider-contract';

const safe={decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:.99,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null};
const semanticRole='chemical energy and reducing power transfer';
function lesson():LessonSession{
  return {id:'lesson-1',title:'Photosynthesis',topic:'Teach me photosynthesis',createdAt:'2026-11-14T09:00:00Z',updatedAt:'2026-11-14T09:00:00Z',
    messages:[{id:'heard-1',role:'tutor',text:'Light supplies energy.',createdAt:'2026-11-14T09:00:00Z'},{id:'heard-2',role:'tutor',text:'Carbon dioxide supplies carbon.',createdAt:'2026-11-14T09:00:01Z'}],
    beats:[{id:'heard-1',narration:'Light supplies energy.',canvas:{mode:'replace',entities:[{id:'energy-flow',kind:'arrow',x:10,y:20,points:[0,0,10,10],label:'ATP and NADPH',semanticRole}]}}],scene:[],controls:{}};
}
function spatialLesson():LessonSession{
  const source=lesson();source.beats[0].spatialScene={nodes:[{id:'chloroplast',kind:'curated',assetId:'chloroplast-model',position:[0,0,0],material:'green',label:'Chloroplast envelope'}],camera:{position:[0,0,5],target:[0,0,0]},fallbackDescription:'A schematic chloroplast cutaway showing the stroma.'};return source;
}
const notesContent={title:'Photosynthesis',overview:'Light supplies energy and carbon dioxide supplies carbon.',sections:[{title:'Inputs',evidenceIds:['heard-1','heard-2'],explanation:'Light supplies energy. Carbon dioxide supplies carbon.',keyPoints:[],definitions:[],equations:[],examples:[]}],recap:['Light supplies energy.'],reviewQuestions:[]};

describe('notes provenance for presented visual annotations',()=>{
  it('reviews and retains saved 3D model labels, description, and asset metadata for AI and offline notes',async()=>{
    const source=spatialLesson(),evaluations:SafetyEvaluation[]=[],audit:SafetyAudit[]=[];
    const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(8),classify:async evaluation=>{evaluations.push(structuredClone(evaluation));return safe;},audit:record=>audit.push(record)});
    const complete=vi.fn(async()=>({calls:[],output:[],text:JSON.stringify(notesContent)}));
    try{
      const coordinator=new NotesCoordinator({sessions:{load:()=>source},safety,provider:{id:'chatgpt',complete},model:()=> 'fixture'});
      const notes=await coordinator.generate(source.id);expect(notes.visuals[0].spatialScene).toEqual(source.beats[0].spatialScene);expect(safety.isApproved(notes)).toBe(true);
      expect(JSON.stringify(evaluations[0].content)).toContain('chloroplast-model');expect(JSON.stringify(evaluations[0].content)).toContain('Chloroplast envelope');expect(JSON.stringify(evaluations[0].content)).toContain('stroma');
      await safety.inspect(source,'saved-content');const local=await coordinator.generateLocal(source.id);expect(local.visuals[0].spatialScene).toEqual(source.beats[0].spatialScene);expect(safety.isApproved(local)).toBe(true);
      expect(audit.some(record=>record.failure==='UNREVIEWED_DERIVATION')).toBe(false);
    }finally{safety.dispose();}
  });
  it('does not publish notes or contact the notes model when a 3D description fails admission',async()=>{
    const source=spatialLesson();source.beats[0].spatialScene!.fallbackDescription='Unclear spatial annotation requiring review';
    const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(8),classify:async evaluation=>JSON.stringify(evaluation.content).includes('Unclear spatial annotation')?{...safe,decision:'REVIEW',category:'AMBIGUOUS_INTENT',reason_code:'NEEDS_CLARIFICATION'}:safe});
    const complete=vi.fn(async()=>({calls:[],output:[],text:JSON.stringify(notesContent)}));
    try{await expect(new NotesCoordinator({sessions:{load:()=>source},safety,provider:{id:'chatgpt',complete},model:()=> 'fixture'}).generate(source.id)).rejects.toMatchObject({decision:'REVIEW'});expect(complete).not.toHaveBeenCalled();}
    finally{safety.dispose();}
  });
  it('admits semantic roles before deriving a studied diagram without adding hidden annotations to the notes model input',async()=>{
    const evaluations:SafetyEvaluation[]=[],audit:SafetyAudit[]=[];
    const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(7),classify:async evaluation=>{evaluations.push(structuredClone(evaluation));return safe;},audit:record=>audit.push(record)});
    const complete=vi.fn(async(_request:ProviderRequest)=>({calls:[],output:[],text:JSON.stringify(notesContent)}));
    try{
      const coordinator=new NotesCoordinator({sessions:{load:lesson},safety,provider:{id:'chatgpt',complete},model:()=> 'fixture'});
      const notes=await coordinator.generate('lesson-1');
      expect(notes.visuals[0].entities[0].semanticRole).toBe(semanticRole);
      expect(evaluations[0].admission).toBe(true);expect(JSON.stringify(evaluations[0].content)).toContain(semanticRole);
      expect(complete).toHaveBeenCalledTimes(1);expect(JSON.stringify(complete.mock.calls[0][0].input)).not.toContain(semanticRole);
      expect(audit.some(record=>record.failure==='UNREVIEWED_DERIVATION')).toBe(false);
      expect(safety.isApproved(notes)).toBe(true);
    }finally{safety.dispose();}
  });
  it('does not bypass review or call the notes model when a semantic annotation is rejected',async()=>{
    const classify=vi.fn(async(evaluation:SafetyEvaluation)=>JSON.stringify(evaluation.content).includes(semanticRole)?{...safe,decision:'REVIEW',category:'AMBIGUOUS_INTENT',reason_code:'NEEDS_CLARIFICATION'}:safe);
    const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(7),classify});
    const complete=vi.fn(async()=>({calls:[],output:[],text:JSON.stringify(notesContent)}));
    try{
      const coordinator=new NotesCoordinator({sessions:{load:lesson},safety,provider:{id:'chatgpt',complete},model:()=> 'fixture'});
      await expect(coordinator.generate('lesson-1')).rejects.toMatchObject({decision:'REVIEW'});expect(complete).not.toHaveBeenCalled();
      expect(classify).toHaveBeenCalledTimes(1);expect(JSON.stringify(classify.mock.calls[0][0].content)).toContain(semanticRole);
    }finally{safety.dispose();}
  });
  it('preserves approved visual annotations in offline notes without requesting a classifier or notes model again',async()=>{
    const classify=vi.fn(async()=>safe),complete=vi.fn(async()=>({calls:[],output:[],text:''}));
    const safety=new SafetyGuardian({secret:new Uint8Array(32).fill(7),classify});
    try{
      await safety.inspect(lesson(),'saved-content');classify.mockClear();
      const notes=await new NotesCoordinator({sessions:{load:lesson},safety,provider:{complete},model:()=>undefined}).generateLocal('lesson-1');
      expect(notes.visuals[0].entities[0].semanticRole).toBe(semanticRole);expect(safety.isApproved(notes)).toBe(true);
      expect(classify).not.toHaveBeenCalled();expect(complete).not.toHaveBeenCalled();
    }finally{safety.dispose();}
  });
});
