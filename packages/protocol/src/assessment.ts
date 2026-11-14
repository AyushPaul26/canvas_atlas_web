import {z} from 'zod'
import {contractIdSchema as id,sourceRefSchema} from './documents'
import type {LearningPlan} from './learning'

export const assessmentVerdictSchema=z.enum(['correct','partial','incorrect','insufficient-evidence'])
export const questionCheckSchema=z.object({questionInstanceId:id,rubricId:id,rubricVersion:z.number().int().positive(),questionKind:z.enum(['diagnostic','transfer'])}).strict()
export const questionRubricSchema=z.object({id,version:z.number().int().positive(),conceptKey:z.string().min(1).max(340).regex(/^[A-Za-z0-9_:.-]+$/),prompt:z.string().trim().min(1).max(1500),requiredIdeas:z.array(z.string().trim().min(1).max(1000)).min(1).max(32),misconceptionIds:z.array(id).max(16),sourceRefs:z.array(sourceRefSchema).max(100),numeric:z.object({value:z.number().finite(),tolerance:z.number().finite().nonnegative(),unit:z.string().max(80)}).strict().optional()}).strict().superRefine((v,c)=>{if(new Set(v.misconceptionIds).size!==v.misconceptionIds.length)c.addIssue({code:'custom',message:'Misconception IDs must be unique'})})
export const answerAssessmentSchema=z.object({evidenceId:id,rubricId:id,rubricVersion:z.number().int().positive(),verdict:assessmentVerdictSchema,misconceptionIds:z.array(id).max(16),evidenceQuotes:z.array(z.string().min(1).max(500)).max(16),hintUsed:z.boolean(),feedback:z.string().trim().min(1).max(2000),assessorVersion:id,sourceRefs:z.array(sourceRefSchema).max(100)}).strict().superRefine((v,c)=>{
  if(new Set(v.misconceptionIds).size!==v.misconceptionIds.length)c.addIssue({code:'custom',message:'Misconception IDs must be unique'})
  if((v.verdict==='correct'||v.verdict==='insufficient-evidence')&&v.misconceptionIds.length)c.addIssue({code:'custom',message:'This verdict cannot diagnose a misconception'})
  if(v.verdict!=='insufficient-evidence'&&!v.evidenceQuotes.length)c.addIssue({code:'custom',message:'A graded answer needs literal evidence quotes'})
})
export const adaptiveActionSchema=z.enum(['clarify','revisit-prerequisite','alternative-visual','guided-experiment','transfer-check','advance','offer-choice'])
export const adaptiveCycleSchema=z.object({id,learnerId:id,conceptKey:z.string().min(1).max(340).regex(/^[A-Za-z0-9_:.-]+$/),rubricId:id,attempt:z.number().int().min(0).max(2),phase:z.enum(['diagnostic','remediation','transfer','closed']),action:adaptiveActionSchema,assessmentEvidenceId:id.optional()}).strict()
export type AssessmentVerdict=z.infer<typeof assessmentVerdictSchema>
export type QuestionCheck=z.infer<typeof questionCheckSchema>
export type QuestionRubric=z.infer<typeof questionRubricSchema>
export type AnswerAssessment=z.infer<typeof answerAssessmentSchema>
export type AdaptiveAction=z.infer<typeof adaptiveActionSchema>
export type AdaptiveCycle=z.infer<typeof adaptiveCycleSchema>
/** Course identity is exact: a topic title is never a concept identifier. */
export function assertAssessmentConceptKey(key:string,plan:LearningPlan):string {
  if(!plan.concepts.some(c=>key===`${plan.id}:${plan.version}:${c.id}`))throw new Error('Assessment concept does not match this plan version.')
  return key
}


