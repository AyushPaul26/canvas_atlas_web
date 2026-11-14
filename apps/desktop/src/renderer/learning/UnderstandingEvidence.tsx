import type {LessonSession} from '@living-canvas/protocol';

const verdicts={correct:'Answered correctly',partial:'Partly understood',incorrect:'Needs another explanation','insufficient-evidence':'More evidence needed'};
export default function UnderstandingEvidence({session}:{session:LessonSession}){
  const evidence=new Map(session.learnerEvidence?.map(item=>[item.id,item]));
  const records=(session.understanding??[]).filter(item=>evidence.has(item.evidenceId)).slice(0,3);
  if(!records.length)return null;
  return <section aria-label="Understanding evidence"><details className="roadmap-disclosure"><summary>Understanding · {verdicts[records[0].verdict]} · View feedback</summary><div className="understanding-check">{records.map(item=><div key={item.evidenceId}><strong>{verdicts[item.verdict]}{item.hintUsed?' · with help':''}</strong><p>{item.feedback}</p><small>{item.verdict==='correct'&&!item.hintUsed?'Evidence from this answer; a later check can test retention.':'Your teacher can use this response to choose another approach.'}</small></div>)}</div></details></section>;
}
