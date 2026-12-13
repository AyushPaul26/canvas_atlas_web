import {adaptiveCycleSchema,answerAssessmentSchema,type AdaptiveCycle,type AnswerAssessment,type AdaptiveAction} from '../../../../../packages/protocol/src/assessment'
import {nextAction} from '../../../../../packages/teacher/src/live/policy'

export function chooseAdaptiveAction(input:{cycle:AdaptiveCycle;assessment:AnswerAssessment;prerequisiteGap?:string}):AdaptiveAction {
  const c=adaptiveCycleSchema.parse(input.cycle),a=answerAssessmentSchema.parse(input.assessment)
  if(c.rubricId!==a.rubricId)throw new Error('Adaptive action requires an assessment for the current rubric.')
  return nextAction(c,a,input.prerequisiteGap)
}

/** Reserve one attempt for a chosen remedial intervention, never for coverage. */
export function nextAdaptiveCycle(input:{cycle:AdaptiveCycle;assessment:AnswerAssessment;prerequisiteGap?:string}):AdaptiveCycle {
  const action=chooseAdaptiveAction(input),repair=['revisit-prerequisite','alternative-visual','guided-experiment'].includes(action)
  return adaptiveCycleSchema.parse({...input.cycle,action,attempt:input.cycle.attempt+(repair?1:0),phase:action==='advance'||action==='offer-choice'?'closed':action==='transfer-check'?'transfer':repair?'remediation':input.cycle.phase,assessmentEvidenceId:input.assessment.evidenceId})
}
export function adaptiveActionSummary(action:AdaptiveAction):{reasonCode:AdaptiveAction;summary:string} {
  const summaries:Record<AdaptiveAction,string>={clarify:'A little more explanation will help assess this answer.','revisit-prerequisite':'Revisit a related prerequisite before trying again.','alternative-visual':'Try a different visual explanation.','guided-experiment':'Explore an example and explain what changes.','transfer-check':'Try a fresh application of the same idea.',advance:'This fresh answer provides evidence of independent understanding.','offer-choice':'Choose whether to review, try again, or continue.'}
  return {reasonCode:action,summary:summaries[action]}
}
