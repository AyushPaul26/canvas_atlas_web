import {useEffect,useId,useRef,useState} from 'react';
import type {OnlineSourceCandidate,OnlineSourceSelection} from '../../main/documents/online-source-service';

type Props={onSearch:(input:{query:string;language:string},signal:AbortSignal)=>Promise<OnlineSourceCandidate[]>;onImport:(selection:OnlineSourceSelection,signal:AbortSignal)=>Promise<unknown>;disabled?:boolean};
/** Opening the opt-in controls, searching, and choosing a specific revision are separate actions. */
export default function OnlineSources({onSearch,onImport,disabled=false}:Props){
  const [enabled,setEnabled]=useState(false),[query,setQuery]=useState(''),[candidates,setCandidates]=useState<OnlineSourceCandidate[]>([]),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const active=useRef<AbortController|undefined>(undefined),id=useId();
  useEffect(()=>()=>active.current?.abort(),[]);
  const cancel=()=>{active.current?.abort();active.current=undefined;setBusy(false);setMessage('Online source request cancelled.');};
  async function search(){active.current?.abort();const controller=new AbortController();active.current=controller;setBusy(true);setMessage('Searching Wikipedia…');setCandidates([]);try{const results=await onSearch({query:query.trim(),language:'en'},controller.signal);if(active.current!==controller||controller.signal.aborted)return;setCandidates(results);setMessage(results.length?'Choose a revision to add to your local study materials.':'No sources found. Try another study topic.');}catch(error){if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:'Source search unavailable.');}finally{if(active.current===controller){active.current=undefined;setBusy(false);}}}
  async function choose(candidate:OnlineSourceCandidate){active.current?.abort();const controller=new AbortController();active.current=controller;setBusy(true);setMessage('Importing the selected revision for local review…');try{await onImport({provider:'wikipedia',pageId:candidate.pageId,revisionId:candidate.revisionId},controller.signal);if(active.current===controller&&!controller.signal.aborted)setMessage('Source imported into local study materials.');}catch(error){if(!controller.signal.aborted)setMessage(error instanceof Error?error.message:'Source import unavailable.');}finally{if(active.current===controller){active.current=undefined;setBusy(false);}}}
  return <section className="material-import online-sources" aria-label="Optional online study sources">
    <h3>Supplement your materials</h3><p>Search English Wikipedia only when you choose. Imported text keeps its selected revision and credits. It is reviewed through the same local material workflow.</p>
    {!enabled?<button type="button" className="button secondary" disabled={disabled} onClick={()=>setEnabled(true)}>Find online sources</button>:<>
      <form onSubmit={event=>{event.preventDefault();void search();}}><label htmlFor={id}>Study topic</label><input id={id} value={query} maxLength={200} onChange={event=>setQuery(event.target.value)} disabled={disabled||busy}/><button type="submit" className="button secondary" disabled={disabled||busy||!query.trim()}>Search Wikipedia</button></form>
      {busy&&<button type="button" className="text-button" onClick={cancel}>Cancel online request</button>}
      <p role="status" aria-live="polite">{message}</p>
      <ul>{candidates.map(candidate=><li key={`${candidate.pageId}:${candidate.revisionId}`}><strong>{candidate.title}</strong><p>Wikipedia · revision {candidate.revisionId} · {candidate.license.name}</p><button type="button" className="button secondary compact" disabled={disabled||busy} onClick={()=>void choose(candidate)}>Add {candidate.title}</button></li>)}</ul>
      <p className="subtle small-copy">Figures, tables and equations may be omitted. Source text is reference material and may contain errors.</p>
    </>}
  </section>;
}
