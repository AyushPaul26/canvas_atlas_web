import type { QuestionRubric, AnswerAssessment, AdaptiveCycle } from '../../packages/protocol/src/assessment'

export const rubric:QuestionRubric={id:'rubric',version:1,conceptKey:'plan:1:concept',prompt:'Where does released oxygen come from?',requiredIdeas:['Released oxygen comes from water.'],misconceptionIds:['oxygen-from-carbon-dioxide'],sourceRefs:[]}
export const assessment:AnswerAssessment={evidenceId:'evidence',rubricId:'rubric',rubricVersion:1,verdict:'incorrect',misconceptionIds:['oxygen-from-carbon-dioxide'],evidenceQuotes:['carbon dioxide'],hintUsed:false,feedback:'Trace the oxygen atoms in water.',assessorVersion:'assessment-v1',sourceRefs:[]}
export const cycle:AdaptiveCycle={id:'cycle',learnerId:'default',conceptKey:rubric.conceptKey,rubricId:rubric.id,attempt:0,phase:'diagnostic',action:'clarify'}
export const check={questionInstanceId:'question-1',rubricId:'rubric',rubricVersion:1,questionKind:'diagnostic' as const}
export const evidence={id:'evidence',sessionId:'session',planId:'plan',planVersion:1,conceptId:'concept',question:rubric.prompt,kind:'answered' as const,answer:'carbon dioxide',createdAt:'2026-11-14T00:00:00.000Z',check,beatId:'beat',hintUsed:false}
export const plan={id:'plan',version:1,title:'Photosynthesis',sourceDocumentIds:[],concepts:[{id:'concept',title:'Oxygen',objectives:['Trace released oxygen'],prerequisiteIds:[],sourceRefs:[]}]}
