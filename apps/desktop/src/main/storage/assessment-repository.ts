import {createHash} from 'node:crypto'
import type {DatabaseSync} from 'node:sqlite'
import {learningPlanSchema,learnerEvidenceSchema,type LearningPlan} from '../../../../../packages/protocol/src/learning'
import {questionRubricSchema,answerAssessmentSchema,adaptiveCycleSchema,assertAssessmentConceptKey,type QuestionRubric,type AnswerAssessment,type AdaptiveCycle} from '../../../../../packages/protocol/src/assessment'
import {documentSectionSchema,assertSourceRef,type SourceRef,type SourceExcerpt} from '../../../../../packages/protocol/src/documents'
import {assertAssessmentSources,validateAnswerAssessment} from '../../../../../packages/teacher/src/assessment'
import {assertQuestionAssociation,type AssessmentContext,type AssessmentInput,type AssessmentObservation} from '../ai/assessment-coordinator'
import {checkDatabaseVersion,databaseTransaction} from './database'

type PayloadRow={payload:string}
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex')
export class AssessmentRepository {
  constructor(readonly db:DatabaseSync){checkDatabaseVersion(db)}
  private plan(sessionId:string):LearningPlan {
    checkDatabaseVersion(this.db)
    const row=this.db.prepare('SELECT p.payload FROM learning_plans p JOIN session_plans s ON p.id=s.plan_id AND p.version=s.plan_version WHERE s.session_id=?').get(sessionId) as PayloadRow|undefined
    if(!row)throw new Error('Assessment requires this session’s actual learning plan.')
    return learningPlanSchema.parse(JSON.parse(row.payload))
  }
  private sources(refs:SourceRef[],requireCurrent=true):SourceExcerpt[] {
    return refs.map(ref=>{
      const row=this.db.prepare('SELECT payload FROM document_sections WHERE document_id=? AND extraction_version=? AND id=?').get(ref.documentId,ref.extractionVersion,ref.sectionId) as PayloadRow|undefined
      const manifest=this.db.prepare('SELECT payload FROM documents WHERE id=?').get(ref.documentId) as PayloadRow|undefined
      if(!row||!manifest||requireCurrent&&JSON.parse(manifest.payload).extractionVersion!==ref.extractionVersion)throw new Error('Assessment source extraction changed or is unavailable.')
      const section=documentSectionSchema.parse(JSON.parse(row.payload));assertSourceRef(ref,[section])
      if(ref.end-ref.start>16000)throw new Error('Assessment source excerpt exceeds its budget.')
      return {ref,text:section.text.slice(ref.start,ref.end),warnings:[]}
    })
  }
  loadContext(sessionId:string,conceptKey?:string):AssessmentContext {
    const plan=this.plan(sessionId);if(conceptKey)assertAssessmentConceptKey(conceptKey,plan)
    const concepts=conceptKey?plan.concepts.filter(c=>conceptKey===`${plan.id}:${plan.version}:${c.id}`):plan.concepts
    const refs=[...new Map(concepts.flatMap(c=>c.sourceRefs).map(ref=>[JSON.stringify(ref),ref])).values()]
    if(refs.length>100)throw new Error('Assessment source context exceeds its reference budget.')
    const evidence=this.sources(refs),snapshot=this.db.prepare('SELECT snapshot FROM sessions WHERE id=?').get(sessionId)
    const pending=this.db.prepare('SELECT payload FROM concept_progress WHERE session_id=?').get(sessionId)
    const beats=this.db.prepare('SELECT payload FROM accepted_beats WHERE session_id=? ORDER BY rowid DESC LIMIT 200').all(sessionId) as PayloadRow[]
    const priorQuestions=beats.flatMap(row=>{const b=JSON.parse(row.payload);return typeof b.question==='string'?[b.question]:[]})
    return {plan,evidence,priorQuestions,revision:digest({plan,evidence,snapshot,pending,beats})}
  }
  saveRubric(sessionId:string,input:QuestionRubric):void {
    const rubric=questionRubricSchema.parse(input),context=this.loadContext(sessionId,rubric.conceptKey)
    assertAssessmentSources(rubric.sourceRefs,context.evidence);this.sources(rubric.sourceRefs)
    databaseTransaction(this.db,()=>{
      const old=this.loadRubric(sessionId,rubric.id,rubric.version)
      if(old&&JSON.stringify(old)!==JSON.stringify(rubric))throw new Error('An accepted rubric version is immutable.')
      this.db.prepare('INSERT OR IGNORE INTO question_rubrics(session_id,id,version,payload) VALUES(?,?,?,?)').run(sessionId,rubric.id,rubric.version,JSON.stringify(rubric))
    })
  }
  loadRubric(sessionId:string,id:string,version:number):QuestionRubric|undefined {
    checkDatabaseVersion(this.db);const row=this.db.prepare('SELECT payload FROM question_rubrics WHERE session_id=? AND id=? AND version=?').get(sessionId,id,version) as PayloadRow|undefined
    return row?questionRubricSchema.parse(JSON.parse(row.payload)):undefined
  }
  loadAssessmentInput(sessionId:string,evidenceId:string):AssessmentInput {
    const row=this.db.prepare('SELECT observed FROM learner_evidence WHERE session_id=? AND id=?').get(sessionId,evidenceId) as {observed:string}|undefined
    if(!row)throw new Error('This saved learner response was not found.')
    const evidence=learnerEvidenceSchema.parse(JSON.parse(row.observed)) as AssessmentObservation
    if(evidence.kind!=='answered')throw new Error('Skipped and help-requested responses remain unassessed.')
    if(!evidence.check||!evidence.beatId)throw new Error('This legacy conversational question remains ungraded.')
    const context=this.loadContext(sessionId,`${evidence.planId}:${evidence.planVersion}:${evidence.conceptId}`)
    const beat=this.db.prepare('SELECT payload FROM accepted_beats WHERE session_id=? AND beat_id=?').get(sessionId,evidence.beatId) as PayloadRow|undefined
    const progress=this.db.prepare('SELECT payload FROM concept_progress WHERE session_id=?').get(sessionId) as PayloadRow|undefined
    const accepted=beat?JSON.parse(beat.payload):undefined,pendingCheck=progress?JSON.parse(progress.payload).pendingCheck:undefined
    const rubric=this.loadRubric(sessionId,evidence.check.rubricId,evidence.check.rubricVersion)
    if(!accepted||!pendingCheck?.check||!rubric)throw new Error('The accepted question instance, pending check or fixed rubric is unavailable.')
    const sourceEvidence=this.sources(rubric.sourceRefs)
    const input:AssessmentInput={evidence,acceptedCheck:accepted.check,acceptedBeatId:accepted.id,acceptedQuestion:accepted.question,pendingCheck,rubric,sourceEvidence,revision:digest({context:context.revision,observed:row.observed,accepted,pendingCheck,rubric,sourceEvidence})}
    assertQuestionAssociation(input,sessionId,evidenceId);return input
  }
  saveAssessment(sessionId:string,input:AnswerAssessment):void {
    const assessment=answerAssessmentSchema.parse(input)
    databaseTransaction(this.db,()=>{
      const row=this.db.prepare('SELECT inference FROM learner_evidence WHERE session_id=? AND id=?').get(sessionId,assessment.evidenceId) as {inference:string|null}|undefined
      if(!row)throw new Error('This saved learner response was not found.')
      const envelope=JSON.stringify({version:1,assessment})
      if(row.inference){if(row.inference!==envelope)throw new Error('An accepted assessment is immutable for this evidence and rubric version.');return}
      const saved=this.loadAssessmentInput(sessionId,assessment.evidenceId)
      validateAnswerAssessment(assessment,saved.rubric,saved.evidence,saved.sourceEvidence)
      this.db.prepare('UPDATE learner_evidence SET inference=? WHERE session_id=? AND id=? AND inference IS NULL').run(envelope,sessionId,assessment.evidenceId)
    })
  }
  /** Same exact plan/version, same course, local learner; includes related prerequisites. */
  loadRelevant(sessionId:string,conceptKey:string):AnswerAssessment[] {
    const plan=this.plan(sessionId);assertAssessmentConceptKey(conceptKey,plan)
    const active=plan.concepts.find(c=>conceptKey===`${plan.id}:${plan.version}:${c.id}`)!,ids=new Set<string>()
    const visit=(id:string)=>{if(ids.has(id))return;ids.add(id);plan.concepts.find(c=>c.id===id)!.prerequisiteIds.forEach(visit)};visit(active.id)
    const rows=this.db.prepare(`SELECT e.session_id,e.observed,e.inference FROM learner_evidence e WHERE e.inference IS NOT NULL AND (e.session_id=? OR EXISTS(SELECT 1 FROM course_sessions a JOIN course_sessions b ON a.course_id=b.course_id WHERE a.session_id=? AND b.session_id=e.session_id)) ORDER BY e.created_at DESC,e.rowid DESC LIMIT 200`).all(sessionId,sessionId) as {session_id:string;observed:string;inference:string}[]
    const result:AnswerAssessment[]=[]
    for(const row of rows){
      const e=learnerEvidenceSchema.safeParse(JSON.parse(row.observed)),envelope=JSON.parse(row.inference)
      if(!e.success||e.data.planId!==plan.id||e.data.planVersion!==plan.version||!ids.has(e.data.conceptId)||envelope.version!==1)continue
      const assessment=answerAssessmentSchema.parse(envelope.assessment),rubric=this.loadRubric(row.session_id,assessment.rubricId,assessment.rubricVersion)
      if(!rubric||rubric.conceptKey!==`${e.data.planId}:${e.data.planVersion}:${e.data.conceptId}`)continue
      validateAnswerAssessment(assessment,rubric,e.data,this.sources(rubric.sourceRefs,false));result.push(assessment)
    }
    return result
  }
  saveCycle(sessionId:string,input:AdaptiveCycle):void {
    const cycle=adaptiveCycleSchema.parse(input);assertAssessmentConceptKey(cycle.conceptKey,this.plan(sessionId))
    if(cycle.learnerId!=='default')throw new Error('This assessment cycle belongs to the local default learner.')
    databaseTransaction(this.db,()=>{
      const rubric=this.db.prepare('SELECT payload FROM question_rubrics WHERE session_id=? AND id=? ORDER BY version DESC LIMIT 1').get(sessionId,cycle.rubricId) as PayloadRow|undefined
      if(!rubric||questionRubricSchema.parse(JSON.parse(rubric.payload)).conceptKey!==cycle.conceptKey)throw new Error('Adaptive cycle does not match its fixed concept and rubric.')
      const old=this.loadCycle(sessionId,cycle.id)
      if(old&&(old.conceptKey!==cycle.conceptKey||old.learnerId!==cycle.learnerId||cycle.attempt<old.attempt))throw new Error('Adaptive cycle identity and attempt history are immutable.')
      if(old?.phase==='closed'&&cycle.phase!=='closed')throw new Error('A closed adaptive cycle cannot be reopened under the same ID.')
      if(cycle.assessmentEvidenceId){
        const row=this.db.prepare('SELECT observed,inference FROM learner_evidence WHERE session_id=? AND id=?').get(sessionId,cycle.assessmentEvidenceId) as {observed:string;inference:string|null}|undefined
        const evidence=row?learnerEvidenceSchema.parse(JSON.parse(row.observed)):undefined
        if(!evidence||!row!.inference||`${evidence.planId}:${evidence.planVersion}:${evidence.conceptId}`!==cycle.conceptKey)throw new Error('Adaptive cycle requires assessed evidence for this concept.')
      }
      this.db.prepare('INSERT INTO adaptive_cycles(session_id,id,payload) VALUES(?,?,?) ON CONFLICT(session_id,id) DO UPDATE SET payload=excluded.payload').run(sessionId,cycle.id,JSON.stringify(cycle))
    })
  }
  loadCycle(sessionId:string,id:string):AdaptiveCycle|undefined {
    checkDatabaseVersion(this.db);const row=this.db.prepare('SELECT payload FROM adaptive_cycles WHERE session_id=? AND id=?').get(sessionId,id) as PayloadRow|undefined
    return row?adaptiveCycleSchema.parse(JSON.parse(row.payload)):undefined
  }
  loadLatestCycle(sessionId:string,conceptKey:string):AdaptiveCycle|undefined {
    assertAssessmentConceptKey(conceptKey,this.plan(sessionId))
    const rows=this.db.prepare('SELECT payload FROM adaptive_cycles WHERE session_id=? ORDER BY rowid DESC LIMIT 200').all(sessionId) as PayloadRow[]
    return rows.map(row=>adaptiveCycleSchema.parse(JSON.parse(row.payload))).find(c=>c.conceptKey===conceptKey&&c.learnerId==='default')
  }
}
