import {it,expect} from 'vitest'
import {assessment,cycle} from '../fixtures/assessment-fixtures'

it('uses uncertainty, hint state, phase, prerequisite evidence and a two-remediation ceiling',async()=>{
  const m=await import('../../apps/desktop/src/main/ai/adaptive-policy').catch(()=>undefined)
  expect(m?.chooseAdaptiveAction).toBeTypeOf('function')
  const choose=m!.chooseAdaptiveAction
  expect(choose({cycle,assessment:{...assessment,verdict:'insufficient-evidence',misconceptionIds:[]}})).toBe('clarify')
  expect(choose({cycle,assessment})).toBe('alternative-visual')
  expect(choose({cycle,assessment,prerequisiteGap:'prerequisite'})).toBe('revisit-prerequisite')
  expect(choose({cycle:{...cycle,phase:'remediation'},assessment:{...assessment,verdict:'correct',misconceptionIds:[]}})).toBe('transfer-check')
  expect(choose({cycle:{...cycle,phase:'transfer'},assessment:{...assessment,verdict:'correct',misconceptionIds:[]}})).toBe('advance')
  expect(choose({cycle:{...cycle,phase:'transfer'},assessment:{...assessment,verdict:'correct',misconceptionIds:[],hintUsed:true}})).toBe('transfer-check')
  expect(choose({cycle:{...cycle,attempt:2},assessment})).toBe('offer-choice')
  expect(()=>choose({cycle:{...cycle,rubricId:'unrelated-rubric'},assessment})).toThrow(/rubric/i)
})
