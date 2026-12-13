import {assertSourceRef,universeLessonOriginSchema,type BeginUniverseLessonRequest,type LessonSession} from '@living-canvas/protocol';
import type {UniverseService} from './universe-service';
import {prepareUniverseStudyMaterial} from './universe-study-material';
import type {DocumentService} from '../documents/document-service';
import type {SessionRepository} from '../storage/session-repository';
import {readLearningPreferences} from '../storage/learning-preferences';
import {admitSafetyTask,type SafetyGate} from '../safety/contracts';
import {assertLearnerSafe} from '../../../../../packages/teacher/src/learner-safety';

/** Resolves only an already selected immutable snapshot. Publication is delegated
 * to the document transaction, so its lesson and request binding commit together. */
export class UniverseLessonHandoff {
  constructor(private readonly universe:UniverseService,private readonly documents:DocumentService,private readonly store:SessionRepository,private readonly safety?:SafetyGate){}
  async begin(input:BeginUniverseLessonRequest,signal:AbortSignal,assertCurrent:()=>void):Promise<LessonSession>{
    signal.throwIfAborted();assertCurrent();
    const existing=this.store.findUniverseHandoff(input);if(existing)return existing;
    const object=await this.universe.getObject({objectId:input.objectId,snapshotId:input.snapshotId},signal);
    signal.throwIfAborted();assertCurrent();
    const prepared=prepareUniverseStudyMaterial(object),topic=`Learn about ${object.name}`,capturedAt=new Date().toISOString();
    assertLearnerSafe(topic,'learner-input');
    const task={operation:'topic' as const,originalRequest:topic,subjectId:`admission:${input.requestId}`,context:{provenance:prepared.provenance,material:prepared.text,kind:'universe',capturedAt}};
    const permit=this.safety?await admitSafetyTask(this.safety,task,signal):undefined;
    signal.throwIfAborted();assertCurrent();if(permit)this.safety!.assertCurrent(permit,task);
    let created:LessonSession|undefined;
    await this.documents.importPreparedText(prepared,{signal,finalize:records=>{
      signal.throwIfAborted();assertCurrent();if(permit)this.safety!.assertCurrent(permit,task);
      const record=records.find(item=>item.manifest.sha256===prepared.sha256);
      if(!record)throw Error('Universe material publication did not include the selected source.');
      const range=prepared.orientationRange,section=record.sections.find(item=>item.text.startsWith(prepared.text.slice(range.start,range.end)));
      if(!section)throw Error('Universe orientation is unavailable in the published extraction.');
      const orientationRef=assertSourceRef({documentId:record.manifest.id,extractionVersion:record.manifest.extractionVersion,sectionId:section.id,...(section.page?{page:section.page}:{}),start:0,end:range.end-range.start},record.sections);
      const origin=universeLessonOriginSchema.parse({version:1,kind:'universe',requestId:input.requestId,objectId:object.id,objectName:object.name,objectKind:object.kind,snapshotId:object.snapshotId,snapshotSha256:prepared.provenance.snapshotSha256,adapterVersion:'universe-study-v1',documentId:record.manifest.id,extractionVersion:record.manifest.extractionVersion,normalizedSha256:prepared.sha256,orientationRef,capturedAt});
      const duplicate=this.store.findUniverseHandoff(input);if(duplicate){created=duplicate;return;}
      created=this.store.create(topic,readLearningPreferences(this.store),origin);
      this.store.bindUniverseHandoff(input,created.id);
      created=this.store.load(created.id);
      this.safety?.derive(created,[task],'saved-content');
    }});
    if(!created)throw Error('Universe lesson publication did not complete.');
    return created;
  }
}
