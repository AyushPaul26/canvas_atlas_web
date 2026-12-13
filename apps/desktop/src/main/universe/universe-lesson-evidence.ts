import {universeLessonOriginSchema,type LessonSession,type SourceRef} from '@living-canvas/protocol';
import type {DocumentService} from '../documents/document-service';
import type {DocumentRepository} from '../storage/document-repository';
import type {SourceIndex} from '../documents/source-index';
import type {SafetyGate} from '../safety/contracts';
import {prepareUniverseStudyMaterial} from './universe-study-material';

/** Lessons read their saved material, never the mutable catalog or a fresh fetch. */
export function createUniverseLessonEvidence(options:{documents:DocumentService;documentStore:DocumentRepository;sourceIndex:SourceIndex;safety?:SafetyGate}){
  return async(lesson:LessonSession,query:string,signal?:AbortSignal)=>{
    const origin=universeLessonOriginSchema.parse(lesson.origin);
    signal?.throwIfAborted();
    const manifest=await options.documents.reviewDocument(origin.documentId,signal);
    const provenance=await options.documents.getProvenance(origin.documentId);
    signal?.throwIfAborted();
    if(!provenance||provenance.provider!=='universe'||provenance.adapterVersion!==origin.adapterVersion||provenance.object.id!==origin.objectId||provenance.object.snapshotId!==origin.snapshotId||provenance.snapshotSha256!==origin.snapshotSha256||provenance.normalizedSha256!==origin.normalizedSha256||manifest.sha256!==origin.normalizedSha256||manifest.extractionVersion!==origin.extractionVersion)throw new Error('The saved Universe source does not match this lesson.');
    const prepared=prepareUniverseStudyMaterial(provenance.object),sections=options.documents.getSections(origin.documentId);
    if(prepared.sha256!==origin.normalizedSha256||!sections.length||origin.orientationRef.sectionId!==sections[0].id||origin.orientationRef.start!==0||origin.orientationRef.end!==prepared.orientationRange.end||sections.map(section=>section.text).join('')!==prepared.text)throw new Error('The saved Universe study material or its required qualifiers changed.');
    if(lesson.plan&&(lesson.plan.sourceDocumentIds.length!==1||lesson.plan.sourceDocumentIds[0]!==origin.documentId))throw new Error('The lesson roadmap does not match its selected Universe source.');
    options.documentStore.saveDocument(manifest,sections);
    options.documentStore.assertSourceRef(origin.orientationRef);
    options.sourceIndex.replace(sections);
    const concept=lesson.plan?.concepts.find(item=>item.id===lesson.learningProgress?.activeConceptId)??lesson.plan?.concepts[0];
    const bodyRefs:SourceRef[]=sections.flatMap((section,index)=>{
      const start=index===0?origin.orientationRef.end:0;
      return start<section.text.length?[{documentId:section.documentId,extractionVersion:section.extractionVersion,sectionId:section.id,...(section.page===undefined?{}:{page:section.page}),start,end:section.text.length}]:[];
    });
    const excerpts=options.sourceIndex.retrieveEvidence({documentIds:[origin.documentId],query:`${concept?.title??''} ${query}`,requiredSourceRefs:[origin.orientationRef],sourceRefs:concept?.sourceRefs??bodyRefs});
    options.safety?.derive(excerpts,[{manifest,sections},provenance],'study-material');
    signal?.throwIfAborted();
    return {documentIds:[origin.documentId],excerpts};
  };
}
