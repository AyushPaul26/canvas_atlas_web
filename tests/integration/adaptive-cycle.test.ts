import {it,expect} from 'vitest'
import {SessionRepository} from '../../apps/desktop/src/main/storage/session-repository'
import {rubric,assessment,cycle,evidence,check,plan} from '../fixtures/assessment-fixtures'
import {DocumentRepository} from '../../apps/desktop/src/main/storage/document-repository'

it('persists versioned inference separately, idempotently, and validates immutable question instances',async()=>{
  const m=await import('../../apps/desktop/src/main/storage/assessment-repository').catch(()=>undefined)
  expect(m?.AssessmentRepository).toBeTypeOf('function')
  const sessions=new SessionRepository(':memory:')
  try {
    // This fixture adds the agreed v3 tables only when testing before migration integration.
    sessions.db.exec('CREATE TABLE IF NOT EXISTS question_rubrics(session_id TEXT REFERENCES sessions(id) ON DELETE CASCADE,id TEXT,version INTEGER,payload TEXT,PRIMARY KEY(session_id,id,version)); CREATE TABLE IF NOT EXISTS adaptive_cycles(session_id TEXT REFERENCES sessions(id) ON DELETE CASCADE,id TEXT,payload TEXT,PRIMARY KEY(session_id,id));')
    const session=sessions.create('Photosynthesis');sessions.savePlan(session.id,plan)
    const observed={...evidence,sessionId:session.id},beat={id:'beat',conceptId:'concept',narration:'Think about the question.',canvas:{mode:'replace',entities:[]},question:rubric.prompt,next:'ask',check}
    sessions.db.prepare('INSERT INTO accepted_beats VALUES(?,?,?,?)').run(session.id,'beat',JSON.stringify(beat),'[]')
    const progress={...sessions.loadLearningProgress(session.id)!,pendingCheck:{conceptId:'concept',question:rubric.prompt,check,beatId:'beat'},status:'checking'}
    sessions.db.prepare('UPDATE concept_progress SET payload=? WHERE session_id=?').run(JSON.stringify(progress),session.id)
    sessions.db.prepare('INSERT INTO learner_evidence VALUES(?,?,?,NULL,?)').run(observed.id,session.id,JSON.stringify(observed),observed.createdAt)
    const repository=new m!.AssessmentRepository(sessions.db);repository.saveRubric(session.id,rubric)
    repository.saveAssessment(session.id,assessment);repository.saveAssessment(session.id,assessment)
    const row=sessions.db.prepare('SELECT observed,inference FROM learner_evidence WHERE id=?').get(evidence.id) as {observed:string;inference:string}
    expect(JSON.parse(row.observed)).toEqual(observed);expect(JSON.parse(row.inference)).toEqual({version:1,assessment})
    expect(repository.loadRelevant(session.id,rubric.conceptKey)).toEqual([assessment])
    expect(()=>repository.saveAssessment(session.id,{...assessment,feedback:'changed'})).toThrow(/immutable|already/i)
    expect(()=>repository.saveRubric(session.id,{...rubric,requiredIdeas:['changed']})).toThrow(/immutable/i)
    repository.saveCycle(session.id,cycle);expect(repository.loadCycle(session.id,cycle.id)).toEqual(cycle)
    repository.saveRubric(session.id,{...rubric,id:'transfer-rubric',prompt:'Trace oxygen in a fresh application.'})
    repository.saveCycle(session.id,{...cycle,rubricId:'transfer-rubric',phase:'transfer',attempt:1})
    expect(repository.loadLatestCycle(session.id,rubric.conceptKey)?.rubricId).toBe('transfer-rubric')
    expect(()=>repository.saveCycle(session.id,{...cycle,learnerId:'someone-else'})).toThrow(/learner/i)
    const secondSession=sessions.create('Other');sessions.savePlan(secondSession.id,plan)
    expect(repository.loadRelevant(secondSession.id,rubric.conceptKey)).toEqual([])
    const restarted=new m!.AssessmentRepository(sessions.db)
    expect(restarted.loadAssessmentInput(session.id,evidence.id).acceptedCheck.questionInstanceId).toBe('question-1')
    expect(()=>repository.saveAssessment(secondSession.id,assessment)).toThrow()
    sessions.db.prepare('UPDATE learner_evidence SET inference=NULL WHERE id=?').run(evidence.id)
    expect(repository.loadRelevant(session.id,rubric.conceptKey)).toEqual([])
  } finally {sessions.close()}
})

it('rejects a canonically valid but unsupplied rubric source',async()=>{
  const {AssessmentRepository}=await import('../../apps/desktop/src/main/storage/assessment-repository')
  const sessions=new SessionRepository(':memory:')
  try{
    const session=sessions.create('Photosynthesis');sessions.savePlan(session.id,plan)
    const documents=new DocumentRepository(sessions.db)
    documents.saveDocument({id:'unrelated',name:'Unrelated.txt',mimeType:'text/plain',byteSize:4,sha256:'a'.repeat(64),extractionVersion:1,status:'ready',pages:[],warnings:[],coverage:1,createdAt:evidence.createdAt},[{id:'s',documentId:'unrelated',extractionVersion:1,text:'Unrelated source.'}])
    const repository=new AssessmentRepository(sessions.db)
    expect(()=>repository.saveRubric(session.id,{...rubric,sourceRefs:[{documentId:'unrelated',extractionVersion:1,sectionId:'s',start:0,end:4}]})).toThrow(/supplied|source/i)
  }finally{sessions.close()}
})

it('returns the latest 200 relevant responses newest first',async()=>{
  const {AssessmentRepository}=await import('../../apps/desktop/src/main/storage/assessment-repository')
  const sessions=new SessionRepository(':memory:')
  try{
    const session=sessions.create('Photosynthesis');sessions.savePlan(session.id,plan)
    const repository=new AssessmentRepository(sessions.db);repository.saveRubric(session.id,rubric)
    const insert=sessions.db.prepare('INSERT INTO learner_evidence VALUES(?,?,?,?,?)')
    sessions.transaction(()=>{
      for(let index=0;index<201;index++){
        const id=`evidence-${index}`,createdAt=new Date(Date.parse(evidence.createdAt)+index*1000).toISOString()
        insert.run(id,session.id,JSON.stringify({...evidence,id,sessionId:session.id,createdAt}),JSON.stringify({version:1,assessment:{...assessment,evidenceId:id}}),createdAt)
      }
    })
    const relevant=repository.loadRelevant(session.id,rubric.conceptKey)
    expect(relevant).toHaveLength(200)
    expect(relevant[0].evidenceId).toBe('evidence-200')
    expect(relevant.at(-1)?.evidenceId).toBe('evidence-1')
    expect(relevant.some(item=>item.evidenceId==='evidence-0')).toBe(false)
  }finally{sessions.close()}
})

it('keeps a closed cycle closed under its original ID',async()=>{
  const {AssessmentRepository}=await import('../../apps/desktop/src/main/storage/assessment-repository')
  const sessions=new SessionRepository(':memory:')
  try{
    const session=sessions.create('Photosynthesis');sessions.savePlan(session.id,plan)
    const repository=new AssessmentRepository(sessions.db);repository.saveRubric(session.id,rubric)
    const closed={...cycle,phase:'closed' as const,action:'offer-choice' as const,attempt:2}
    repository.saveCycle(session.id,closed)
    expect(()=>repository.saveCycle(session.id,{...closed,phase:'remediation'})).toThrow(/closed|reopen/i)
    expect(repository.loadCycle(session.id,cycle.id)?.phase).toBe('closed')
    repository.saveCycle(session.id,closed)
    repository.saveCycle(session.id,{...cycle,id:'new-cycle'})
    expect(repository.loadCycle(session.id,'new-cycle')?.phase).toBe('diagnostic')
  }finally{sessions.close()}
})
