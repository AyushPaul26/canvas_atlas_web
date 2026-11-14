import {it,expect} from 'vitest'
const evaluatorPath='../../scripts/eval-learning.mjs'

it('scores known predictions with counts and explicit unavailable measurements',async()=>{
  const m=await import(evaluatorPath).catch(()=>undefined)
  expect(m?.scoreLearningEvaluation).toBeTypeOf('function')
  const report=m.scoreLearningEvaluation({answers:[{id:'a',split:'development',label:{verdict:'correct',misconceptionIds:[]},prediction:{verdict:'incorrect',misconceptionIds:['unsupported']}}],retrieval:[{id:'q',split:'development',relevantIds:['hit'],retrievedIds:['miss','hit']}],citations:[],measurements:[]},{mode:'fixtures',runId:'fixed'})
  expect(report.metrics.agreement).toEqual({numerator:0,denominator:1,value:0})
  expect(report.metrics.unsupportedDiagnosis).toEqual({numerator:1,denominator:1,value:1})
  expect(report.metrics.recallAt3).toEqual({numerator:1,denominator:1,value:1})
  expect(report.metrics.citationSupport).toEqual({numerator:0,denominator:0,value:null})
  expect(report.metrics.transferPerformance.value).toBeNull()
  expect(report.measurements.requestToFirstUsableNarratedVisualMs).toEqual({count:0,median:null,p95:null})
  expect(report.measurements.calls).toBeNull();expect(report.measurements.tokens).toBeNull()
})

it('uses nearest-rank p95, unique run IDs, split isolation, and provisional synthetic corpus labels',async()=>{
  const m=await import(evaluatorPath)
  expect(m.summarizeTimings([1,2,3,4])).toEqual({count:4,median:2.5,p95:4})
  expect(m.summarizeTimings([])).toEqual({count:0,median:null,p95:null})
  const first=await m.evaluateFixtures(),second=await m.evaluateFixtures()
  expect(first.runId).not.toBe(second.runId)
  expect(first.configuration.labelStatus).toBe('synthetic-provisional-not-human-reviewed')
  expect(first.configuration.mode).toBe('fixtures')
  expect(first.counts.answers).toBe(30);expect(first.counts.retrieval).toBe(20)
  expect(first.splits.development.counts.answers).toBe(15);expect(first.splits['held-out'].counts.answers).toBe(15)
  expect(first.measurements.calls).toBeNull()
})

it('rejects duplicate case IDs, nonfinite timing values and malformed prediction labels',async()=>{
  const m=await import(evaluatorPath)
  const answer={id:'a',split:'development',label:{verdict:'correct',misconceptionIds:[]},prediction:{verdict:'correct',misconceptionIds:[]}}
  expect(()=>m.scoreLearningEvaluation({answers:[answer,answer],retrieval:[]})).toThrow(/duplicate/i)
  expect(()=>m.summarizeTimings([NaN])).toThrow(/finite/i)
  expect(()=>m.scoreLearningEvaluation({answers:[{...answer,prediction:{verdict:'mastered'}}],retrieval:[]})).toThrow(/verdict|prediction/i)
})
