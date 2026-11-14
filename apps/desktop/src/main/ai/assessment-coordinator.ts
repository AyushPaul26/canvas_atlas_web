import {randomUUID} from 'node:crypto'
import {questionRubricSchema,questionCheckSchema,assertAssessmentConceptKey,type QuestionRubric,type QuestionCheck,type AnswerAssessment} from '../../../../../packages/protocol/src/assessment'
import type {LearningPlan,LearnerEvidence} from '../../../../../packages/protocol/src/learning'
import type {SourceExcerpt} from '../../../../../packages/protocol/src/documents'
import {ASSESSOR_VERSION,assessNumericAnswer,assertAssessmentSources,assessmentInstructions,assessmentTools,validateAnswerAssessment} from '../../../../../packages/teacher/src/assessment'
import {parseToolInput} from '../../../../../packages/teacher/src/tool-schema'
import {answerAssessmentSchema} from '../../../../../packages/protocol/src/assessment'
import {assertLearnerSafe,LearnerSafetyError} from '../../../../../packages/teacher/src/learner-safety'
import {admitSafetyTask,type SafetyGate,type SafetyTask,type SafetyPermit} from '../safety/contracts'
import {abortableProviderCall,completeTeaching,type TeachingProvider} from './provider-contract'

export type AssessmentObservation=LearnerEvidence & {check?:QuestionCheck;beatId?:string;hintUsed?:boolean}
export type AssessmentContext={plan:LearningPlan;evidence:SourceExcerpt[];revision:string;priorQuestions?:string[]}
export type AssessmentInput={evidence:AssessmentObservation;acceptedCheck:QuestionCheck;acceptedBeatId:string;acceptedQuestion:string;pendingCheck:{check:QuestionCheck;beatId:string;question:string};rubric:QuestionRubric;sourceEvidence:SourceExcerpt[];revision:string}
export interface AssessmentStore {
  loadContext(sessionId:string,conceptKey?:string):AssessmentContext
  loadAssessmentInput(sessionId:string,evidenceId:string):AssessmentInput
  saveRubric(sessionId:string,rubric:QuestionRubric):void
  saveAssessment(sessionId:string,assessment:AnswerAssessment):void
}
export type AssessmentCoordinatorOptions={store:AssessmentStore;provider:TeachingProvider;model():string|undefined;safety?:SafetyGate}

export function assertQuestionAssociation(input:AssessmentInput,sessionId:string,evidenceId:string):void {
  const e=input.evidence,r=input.rubric,check=questionCheckSchema.parse(e.check)
  if(e.kind!=='answered')throw new Error('Skipped and help-requested responses remain unassessed.')
  if(e.id!==evidenceId||e.sessionId!==sessionId||!e.beatId||e.beatId!==input.acceptedBeatId||e.beatId!==input.pendingCheck.beatId||e.question!==r.prompt||e.question!==input.acceptedQuestion||e.question!==input.pendingCheck.question||r.conceptKey!==`${e.planId}:${e.planVersion}:${e.conceptId}`||check.rubricId!==r.id||check.rubricVersion!==r.version||JSON.stringify(check)!==JSON.stringify(questionCheckSchema.parse(input.acceptedCheck))||JSON.stringify(check)!==JSON.stringify(questionCheckSchema.parse(input.pendingCheck.check)))throw new Error('Saved answer does not match this accepted question instance and rubric version.')
}

export class AssessmentCoordinator {
  constructor(private options:AssessmentCoordinatorOptions){}
  private connectionRevision():string{return JSON.stringify({model:this.options.model(),provider:this.options.provider.id,identity:this.options.provider.identity?.(),scope:this.options.provider.scope?.()})}
  private async run<T>(kind:'rubric'|'assessment',sessionId:string,originalRequest:string,payload:unknown,signal:AbortSignal,revision:()=>string,validate:(value:unknown)=>T):Promise<T> {
    signal.throwIfAborted();const model=this.options.model();if(!model)throw new Error('Choose a teaching model before assessment.')
    const identity=this.options.provider.identity?.(),scope=this.options.provider.scope?.(),providerId=this.options.provider.id,scopeSnapshot=JSON.stringify(scope),snapshot=revision()
    const task:SafetyTask={operation:'follow-up',subjectId:sessionId,originalRequest,context:payload};let permit:SafetyPermit|undefined
    const current=()=>{signal.throwIfAborted();if(model!==this.options.model()||identity!==this.options.provider.identity?.()||providerId!==this.options.provider.id||scopeSnapshot!==JSON.stringify(this.options.provider.scope?.())||snapshot!==revision())throw new Error('Assessment was cancelled because the provider or saved evidence changed.');if(permit)this.options.safety!.assertCurrent(permit,task)}
    assertLearnerSafe(task,'learner-input')
    if(this.options.safety){permit=await admitSafetyTask(this.options.safety,task,signal);current()}
    const input:unknown[]=[{role:'user',content:JSON.stringify(payload)}]
    if(new TextEncoder().encode(JSON.stringify(input)).length>65536)throw new Error('Assessment context exceeds its size budget.')
    for(let round=0;round<=2;round++){
      current()
      const response=await abortableProviderCall(()=>completeTeaching(this.options.provider,{model,instructions:assessmentInstructions(kind),input,tools:assessmentTools(kind),scope,safetyPermit:permit,safetyTask:task},signal),signal)
      current();if(this.options.safety){await this.options.safety.inspect(response,'model-output',signal,task);current()}
      let result:T
      try {
        if(response.calls.length!==1)throw new Error('Return exactly one assessment tool call.')
        const call=response.calls[0];if(call.namespace!=='assessment'||call.name!==(kind==='rubric'?'prepare_rubric':'assess_answer'))throw new Error('Unsupported assessment action.')
        result=validate(JSON.parse(call.arguments))
      }catch(error){
        if(error instanceof LearnerSafetyError)throw error
        if(round===2)throw new Error('Assessment could not be validated after two repairs. The saved answer remains unchanged.',{cause:error})
        // Retain no free-form model reasoning/history. Only validated tool feedback is needed.
        input.push({role:'developer',content:`The proposed output failed validation: ${error instanceof Error?error.message:'Invalid output'}. Repair the structured tool output. ${2-round} repairs remain.`})
        continue
      }
      current();if(this.options.safety){await this.options.safety.inspect(result,'model-output',signal,task);current()}
      return result
    }
    throw new Error('Assessment unavailable.')
  }
  async prepareQuestion(input:{sessionId:string;conceptKey:string;question:string;kind:'diagnostic'|'transfer'},signal:AbortSignal):Promise<QuestionRubric> {
    signal.throwIfAborted();const connection=this.connectionRevision(),context=this.options.store.loadContext(input.sessionId,input.conceptKey)
    assertAssessmentConceptKey(input.conceptKey,context.plan)
    if(input.kind==='transfer'&&context.priorQuestions?.some(q=>q.trim().toLowerCase()===input.question.trim().toLowerCase()))throw new Error('A transfer check requires a fresh application, not a repeated question.')
    const rubricId=randomUUID(),payload={...input,rubricId,rubricVersion:1,plan:context.plan,sourceEvidence:context.evidence,priorRevealedItems:context.priorQuestions??[]}
    const rubric=await this.run('rubric',input.sessionId,input.question,payload,signal,()=>this.options.store.loadContext(input.sessionId,input.conceptKey).revision,value=>{
      const r=parseToolInput(questionRubricSchema,value)
      if(r.id!==rubricId||r.version!==1||r.prompt!==input.question||r.conceptKey!==input.conceptKey)throw new Error('Rubric must preserve the assigned identity, version, concept and question.')
      assertAssessmentSources(r.sourceRefs,context.evidence)
      if(context.plan.sourceDocumentIds.length&&!r.sourceRefs.length)throw new Error('A source-grounded question needs actual supplied references.')
      return r
    })
    signal.throwIfAborted();if(connection!==this.connectionRevision())throw new Error('Teaching connection changed during rubric preparation.');this.options.store.saveRubric(input.sessionId,rubric);return rubric
  }
  async assess(input:{sessionId:string;evidenceId:string},signal:AbortSignal):Promise<AnswerAssessment> {
    signal.throwIfAborted();const connection=this.connectionRevision(),saved=this.options.store.loadAssessmentInput(input.sessionId,input.evidenceId)
    assertQuestionAssociation(saved,input.sessionId,input.evidenceId)
    const numeric=assessNumericAnswer({answer:saved.evidence.answer,evidenceId:input.evidenceId,hintUsed:!!saved.evidence.hintUsed,rubric:saved.rubric})
    let result:AnswerAssessment
    if(numeric){
      // Deterministic feedback also passes admission and content review before publication.
      const task:SafetyTask={operation:'follow-up',subjectId:input.sessionId,originalRequest:saved.evidence.answer,context:saved},revision=saved.revision
      assertLearnerSafe(task,'learner-input');assertLearnerSafe(numeric,'model-output')
      const permit=this.options.safety?await admitSafetyTask(this.options.safety,task,signal):undefined
      if(this.options.safety)await this.options.safety.inspect(numeric,'model-output',signal,task)
      signal.throwIfAborted();if(revision!==this.options.store.loadAssessmentInput(input.sessionId,input.evidenceId).revision)throw new Error('Saved evidence changed during assessment.')
      if(permit)this.options.safety!.assertCurrent(permit,task)
      result=validateAnswerAssessment(numeric,saved.rubric,saved.evidence,saved.sourceEvidence)
    }else result=await this.run('assessment',input.sessionId,saved.evidence.answer,{evidence:saved.evidence,rubric:saved.rubric,sourceEvidence:saved.sourceEvidence,assessorVersion:ASSESSOR_VERSION},signal,()=>this.options.store.loadAssessmentInput(input.sessionId,input.evidenceId).revision,value=>validateAnswerAssessment(parseToolInput(answerAssessmentSchema,value),saved.rubric,saved.evidence,saved.sourceEvidence))
    signal.throwIfAborted();if(connection!==this.connectionRevision())throw new Error('Teaching connection changed during assessment.');this.options.store.saveAssessment(input.sessionId,result);return result
  }
}
