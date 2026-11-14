import type {LessonSession} from '@living-canvas/protocol';
export default function StoryBreadcrumbs({session,busy,onSelect}:{session:LessonSession;busy:boolean;onSelect?:(beatId:string)=>void}){
  const steps=session.beats.filter(beat=>beat.story).slice(-12);
  if(!steps.length)return null;
  return <nav className="source-links" aria-label="Visual journey">{steps.map((beat,index)=><span key={beat.id}>{index>0&&<span aria-hidden="true"> → </span>}<button type="button" className="text-button" disabled={busy||!onSelect} onClick={()=>onSelect?.(beat.id)}>{beat.story!.scaleLabel}</button></span>)}</nav>;
}
