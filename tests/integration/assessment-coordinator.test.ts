import {it,expect} from 'vitest'
import {rubric,assessment,evidence,check,plan} from '../fixtures/assessment-fixtures'
import type {AssessmentInput} from '../../apps/desktop/src/main/ai/assessment-coordinator'
import type {SafetyGate} from '../../apps/desktop/src/main/safety/contracts'

function setup(){
  let revision='1';const saved:unknown[]=[]
  const context={plan,evidence:[],revision,priorQuestions:[] as string[]}
  const input:AssessmentInput={evidence,acceptedCheck:check,acceptedBeatId:'beat',acceptedQuestion:rubric.prompt,pendingCheck:{check,beatId:'beat',question:rubric.prompt},rubric,sourceEvidence:[],revision}
  const store={loadContext:()=>({...context,revision}),loadAssessmentInput:()=>({...input,revision}),saveRubric:(_s:string,r:unknown)=>saved.push(r),saveAssessment:(_s:string,a:unknown)=>saved.push(a)}
  return {store,input,context,saved,change:()=>{revision='2'}}
}

it('grades only bound saved actual evidence, repairing unsupported outputs',async()=>{
  const m=await import('../../apps/desktop/src/main/ai/assessment-coordinator').catch(()=>undefined)
  expect(m?.AssessmentCoordinator).toBeTypeOf('function')
  const s=setup();let calls=0
  const provider={complete:async()=>({calls:[{type:'function_call' as const,call_id:String(++calls),namespace:'assessment',name:'assess_answer',arguments:JSON.stringify(calls===1?{...assessment,evidenceQuotes:['not the answer']}:assessment)}],output:[],text:''})}
  const c=new m!.AssessmentCoordinator({store:s.store,provider,model:()=> 'test'})
  expect(await c.assess({sessionId:'session',evidenceId:'evidence'},new AbortController().signal)).toEqual(assessment)
  expect(calls).toBe(2);expect(s.saved).toEqual([assessment])
  s.input.acceptedCheck={...check,questionInstanceId:'other'}
  await expect(c.assess({sessionId:'session',evidenceId:'evidence'},new AbortController().signal)).rejects.toThrow(/question|instance/i)
})

it('does not grade help/skip or publish a cancelled or changed-provider result',async()=>{
  const {AssessmentCoordinator}=await import('../../apps/desktop/src/main/ai/assessment-coordinator')
  const s=setup();let calls=0,model='a'
  const provider={complete:async()=>{calls++;model='b';return {calls:[{type:'function_call' as const,call_id:'1',namespace:'assessment',name:'assess_answer',arguments:JSON.stringify(assessment)}],output:[],text:''}}}
  const c=new AssessmentCoordinator({store:s.store,provider,model:()=>model})
  await expect(c.assess({sessionId:'session',evidenceId:'evidence'},new AbortController().signal)).rejects.toThrow(/changed|cancel/i)
  expect(s.saved).toEqual([])
  s.input.evidence={...evidence,kind:'skipped'}
  await expect(c.assess({sessionId:'session',evidenceId:'evidence'},new AbortController().signal)).rejects.toThrow(/unassessed|skip/i)
  expect(calls).toBe(1)
  s.input.evidence=evidence
  const ctrl=new AbortController();ctrl.abort()
  await expect(c.assess({sessionId:'session',evidenceId:'evidence'},ctrl.signal)).rejects.toThrow()
  expect(s.saved).toEqual([])
})

it('prepares and saves the exact versioned rubric before question publication',async()=>{
  const {AssessmentCoordinator}=await import('../../apps/desktop/src/main/ai/assessment-coordinator')
  const s=setup()
  const provider={complete:async(request:{input:unknown[]})=>{
    const payload=JSON.parse((request.input[0] as {content:string}).content)
    return {calls:[{type:'function_call' as const,call_id:'1',namespace:'assessment',name:'prepare_rubric',arguments:JSON.stringify({...rubric,id:payload.rubricId})}],output:[],text:''}
  }}
  const c=new AssessmentCoordinator({store:s.store,provider,model:()=> 'test'})
  const result=await c.prepareQuestion({sessionId:'session',conceptKey:rubric.conceptKey,question:rubric.prompt,kind:'diagnostic'},new AbortController().signal)
  expect(s.saved).toEqual([result]);expect(result.prompt).toBe(rubric.prompt)
  s.context.priorQuestions.push(rubric.prompt)
  await expect(c.prepareQuestion({sessionId:'session',conceptKey:rubric.conceptKey,question:rubric.prompt,kind:'transfer'},new AbortController().signal)).rejects.toThrow(/fresh|repeat/i)
})

it('rejects a numeric result when the teaching connection changes during safety admission',async()=>{
  const {AssessmentCoordinator}=await import('../../apps/desktop/src/main/ai/assessment-coordinator')
  const s=setup();let model='a'
  s.input.rubric={...rubric,numeric:{value:2,tolerance:0,unit:'m'}};s.input.evidence={...evidence,answer:'2 m'}
  const safety={authorize:async()=>{model='b';return {token:'t',binding:'b',policyVersion:'v'}},inspect:async()=>{},assertCurrent:()=>{}} as unknown as SafetyGate
  const provider={complete:async()=>{throw new Error('Numeric answer should not require generation')}}
  const c=new AssessmentCoordinator({store:s.store,provider,model:()=>model,safety})
  await expect(c.assess({sessionId:'session',evidenceId:'evidence'},new AbortController().signal)).rejects.toThrow(/changed|cancel/i)
  expect(s.saved).toEqual([])
})

it('bounds invalid output to an initial attempt plus two repairs without publishing',async()=>{
  const {AssessmentCoordinator}=await import('../../apps/desktop/src/main/ai/assessment-coordinator')
  const s=setup();let attempts=0
  const provider={complete:async()=>{attempts++;return {calls:[],output:[],text:'unstructured'}}}
  const c=new AssessmentCoordinator({store:s.store,provider,model:()=> 'test'})
  await expect(c.assess({sessionId:'session',evidenceId:'evidence'},new AbortController().signal)).rejects.toThrow(/two repairs/i)
  expect(attempts).toBe(3);expect(s.saved).toEqual([])
})
