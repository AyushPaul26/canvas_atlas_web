import {describe,it,expect} from 'vitest'
import {rubric,assessment,evidence} from '../fixtures/assessment-fixtures'

describe('assessment contracts and evidence',()=>{
  it('rejects invalid numeric science and excess private output fields',async()=>{
    const m=await import('../../packages/protocol/src/assessment').catch(()=>undefined)
    expect(m?.questionRubricSchema).toBeDefined()
    expect(m!.questionRubricSchema.safeParse({...rubric,numeric:{value:Infinity,tolerance:-1,unit:'m'}}).success).toBe(false)
    expect(m!.answerAssessmentSchema.safeParse({...assessment,reasoning:'private'}).success).toBe(false)
    expect(m!.questionRubricSchema.safeParse({...rubric,conceptKey:`${'a'.repeat(160)}:1:${'b'.repeat(160)}`}).success).toBe(true)
  })
  it('requires allowed diagnoses and literal answer quotes',async()=>{
    const m=await import('../../packages/teacher/src/assessment').catch(()=>undefined)
    expect(m?.validateAnswerAssessment).toBeTypeOf('function')
    expect(()=>m!.validateAnswerAssessment({...assessment,misconceptionIds:['invented']},rubric,evidence,[])).toThrow(/misconception/i)
    expect(()=>m!.validateAnswerAssessment({...assessment,evidenceQuotes:['oxygen comes from CO2']},rubric,evidence,[])).toThrow(/quote/i)
    expect(m!.validateAnswerAssessment(assessment,rubric,evidence,[])).toEqual(assessment)
    expect(()=>m!.validateAnswerAssessment({...assessment,hintUsed:true},rubric,evidence,[])).toThrow(/saved answer/i)
    expect(()=>m!.validateAnswerAssessment({...assessment,sourceRefs:[{documentId:'d',extractionVersion:1,sectionId:'s',start:0,end:2}]},rubric,evidence,[])).toThrow(/source/i)
    expect(()=>m!.validateAnswerAssessment({...assessment,verdict:'correct',misconceptionIds:[],evidenceQuotes:['yes']},rubric,{...evidence,answer:'yes'},[])).toThrow(/ambiguous/i)
  })
  it('uses supported numeric units and tolerance, deferring ambiguous formats',async()=>{
    const m=await import('../../packages/teacher/src/assessment').catch(()=>undefined)
    expect(m?.assessNumericAnswer).toBeTypeOf('function')
    const numeric={...rubric,numeric:{value:1000,tolerance:1,unit:'m'}}
    expect(m!.assessNumericAnswer({answer:'1 km',evidenceId:'e',hintUsed:false,rubric:numeric})?.verdict).toBe('correct')
    expect(m!.assessNumericAnswer({answer:'1002 m',evidenceId:'e',hintUsed:false,rubric:numeric})?.verdict).toBe('incorrect')
    expect(m!.assessNumericAnswer({answer:'1000 s',evidenceId:'e',hintUsed:false,rubric:numeric})).toBeUndefined()
    expect(m!.assessNumericAnswer({answer:'1000',evidenceId:'e',hintUsed:false,rubric:numeric})).toBeUndefined()
    expect(m!.assessNumericAnswer({answer:'1000 m or 2 m',evidenceId:'e',hintUsed:false,rubric:numeric})).toBeUndefined()
  })
})
