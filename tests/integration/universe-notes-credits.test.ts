import {it,expect,vi} from 'vitest';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import type {LessonSession,StudyNotesDocument} from '@living-canvas/protocol';
import seeds from '../../resources/universe/seed-objects.json';
import {universeObjectSchema} from '../../packages/protocol/src/universe';
import {DocumentService} from '../../apps/desktop/src/main/documents/document-service';
import {prepareUniverseStudyMaterial} from '../../apps/desktop/src/main/universe/universe-study-material';
import {SafetyGuardian,type SafetyAudit} from '../../apps/desktop/src/main/safety/guardian';
import {LessonNotesService} from '../../apps/desktop/src/main/notes/notes-service';
import {NotesCoordinator} from '../../apps/desktop/src/main/notes/notes-coordinator';

it.each(seeds.flatMap(seed=>(['model','local'] as const).map(mode=>[seed.name,seed,mode] as const)))('publishes AI and offline notes with source attribution for %s (%s, %s)',async(_name,seed,reviewMode)=>{
  const root=await mkdtemp(join(tmpdir(),'universe-notes-credits-')),audit:SafetyAudit[]=[];
  const safety=new SafetyGuardian({reviewMode,secret:new Uint8Array(32).fill(9),classify:async()=>{if(reviewMode==='local')throw Error('AI reviewer unavailable');return {decision:'ALLOW',category:'SCIENCE_EDUCATION',confidence:1,reason_code:'SAFE_ACADEMIC_REQUEST',risks:[],safe_alternative:null};},audit:record=>audit.push(record)});
  try{
    const object=universeObjectSchema.parse(seed),documents=new DocumentService({rootDirectory:root,safety});
    const [manifest]=await documents.importPreparedText(prepareUniverseStudyMaterial(object));
    const lesson:LessonSession={id:'lesson-1',title:object.name,topic:`Learn about ${object.name}`,createdAt:'2026-11-14T00:00:00Z',updatedAt:'2026-11-14T00:00:00Z',messages:[{id:'heard-1',role:'tutor',text:'These observations describe an astronomical object.',createdAt:'2026-11-14T00:00:00Z'}],beats:[],scene:[],controls:{}};
    await safety.inspect(lesson,'saved-content');
    const content={title:object.name,overview:'These observations describe an astronomical object.',sections:[{title:'Observations',evidenceIds:['heard-1'],explanation:'These observations describe an astronomical object.',keyPoints:[],definitions:[],equations:[],examples:[]}],recap:['These observations describe an astronomical object.'],reviewQuestions:[]};
    const coordinator=new NotesCoordinator({sessions:{load:()=>lesson},safety,provider:{id:'chatgpt',complete:vi.fn(async()=>({calls:[],output:[],text:JSON.stringify(content)}))},model:()=> 'fixture'});
    const published:StudyNotesDocument[]=[];
    const service=new LessonNotesService({sessions:{load:()=>lesson},safety,coordinator,
      sourceCreditEvidence:async()=>{const evidence=documents.getCreditEvidence(manifest.id);return {credits:evidence.credits,parents:[evidence.parent,...(evidence.parents??[])]};},
      pdf:{render:async document=>{safety.assertApproved(document,'model-output');return Buffer.from('%PDF-synthetic');},open:async()=>{},dispose:()=>{}},
      repository:{save:async document=>{published.push(document);return {id:document.id,sessionId:document.sessionId,title:document.content.title} as any;},latest:async()=>null,pdfPath:async()=>'',remove:async()=>{}},
    });
    for(const mode of ['ai','local'] as const)await service.generate(lesson.id,undefined,mode);
    expect(published).toHaveLength(2);
    for(const document of published){
      expect(document.sourceCredits).toHaveLength(object.sources.length);
      expect(document.sourceCredits!.every(credit=>credit.includes('Full attribution and rights are in the saved source material.'))).toBe(true);
      for(const source of object.sources)expect(document.sourceCredits!.some(credit=>credit.includes(source.publisher))).toBe(true);
      expect(safety.isApproved(document)).toBe(true);
    }
    expect(audit.some(record=>record.failure==='UNREVIEWED_DERIVATION')).toBe(false);
  }finally{safety.dispose();await rm(root,{recursive:true,force:true});}
});
