import {useEffect,useRef,useState} from 'react';
import type {UniverseMedia,UniverseObject} from '@living-canvas/protocol';
import {Play,Square,ExternalLink} from 'lucide-react';
import type {UniverseBridge} from './UniverseWorkspace';
import {startSyntheticPulse} from './universe-audio';

export const dateLabel=(value:string|null|undefined)=>value?new Date(value).toLocaleDateString('en',{year:'numeric',month:'short',day:'numeric'}):'Not supplied';
export const errorMessage=(error:unknown)=>(error instanceof Error?error.message:String(error)).replace(/^Error invoking remote method '[^']+': (?:Error: )?/,'');
export function SourceButton({object,sourceId,bridge}:{object:UniverseObject;sourceId:string;bridge:UniverseBridge}){
 const [error,setError]=useState('');const source=object.sources.find(item=>item.id===sourceId);
 return source?<><button className="text-button" onClick={()=>{setError('');void bridge.openUniverseSource({sourceId,snapshotId:object.snapshotId}).catch(error=>setError(errorMessage(error)));}}>{source.title}<ExternalLink size={12}/></button>{error&&<p role="alert" className="uy-error">{error}</p>}</>:null;
}
function MediaAsset({object,media,bridge,active,pausePlayback=false,onPlay}:{object:UniverseObject;media:UniverseMedia;bridge:UniverseBridge;active:boolean;pausePlayback?:boolean;onPlay?:()=>void}){
 const [url,setUrl]=useState<string|null>(null),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const pending=useRef<string|null>(null),audio=useRef<HTMLAudioElement|null>(null),urlRef=useRef<string|null>(null),mounted=useRef(true);
 const release=()=>{audio.current?.pause();if(urlRef.current){URL.revokeObjectURL(urlRef.current);urlRef.current=null;}setUrl(null);};
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;audio.current?.pause();if(urlRef.current)URL.revokeObjectURL(urlRef.current);if(pending.current)void bridge.cancelUniverseRequest(pending.current).catch(()=>{});pending.current=null;};},[bridge]);
 useEffect(()=>{if(!active){audio.current?.pause();if(pending.current)void bridge.cancelUniverseRequest(pending.current).catch(()=>{});pending.current=null;setLoading(false);}},[active,bridge]);
 useEffect(()=>{if(pausePlayback)audio.current?.pause();},[pausePlayback]);
 const load=async()=>{if(pending.current||!active)return;const requestId=crypto.randomUUID();pending.current=requestId;setLoading(true);setError('');
  try{const result=await bridge.loadUniverseMedia({mediaId:media.id,snapshotId:object.snapshotId,requestId});if(!mounted.current||pending.current!==requestId)return;release();const next=URL.createObjectURL(new Blob([new Uint8Array(result.bytes).buffer],{type:result.media.mimeType}));urlRef.current=next;setUrl(next);}
  catch(error){if(mounted.current&&pending.current===requestId)setError(errorMessage(error));}
  finally{if(mounted.current&&pending.current===requestId){pending.current=null;setLoading(false);}}
 };
 return <article className="uy-media"><strong>{media.label}</strong><span className="uy-tag">{media.representation==='sonification'?'Data converted to sound':media.representation==='observation'?'Telescope observation':'Illustration'}</span>
  {url?(media.kind==='image'?<img src={url} alt={media.label}/>:<audio ref={element=>{if(element)audio.current=element;}} src={url} controls preload="none" onPlay={()=>{if(!active)audio.current?.pause();else onPlay?.();}}/>):<button className="button secondary compact" disabled={loading||!active} onClick={()=>void load()}>{loading?'Loading verified file…':media.kind==='image'?'Load observation image':'Load verified audio'}</button>}
  {error&&<p className="uy-error" role="alert">{error}</p>}{media.mapping&&<p>{media.mapping}</p>}<p className="small-copy subtle">Observed: {dateLabel(media.observedAt)} · Published: {dateLabel(media.publishedAt)}</p><p className="small-copy subtle">{media.credit}</p>{media.sourceIds.map(id=><SourceButton key={id} object={object} sourceId={id} bridge={bridge}/>)}
 </article>;
}
export function Observations({object,bridge,active}:{object:UniverseObject;bridge:UniverseBridge;active:boolean}){
 const images=object.media.filter(media=>media.kind==='image');return <div className="uy-detail-content"><p className="uy-eyebrow">Telescope observation</p><p>Published observations show this object at the time their light was recorded.</p>{images.length?images.map(media=><MediaAsset key={`${object.snapshotId}:${media.id}`} {...{object,media,bridge,active}}/>):<p>No verified image file is bundled for this snapshot. Explore the observation sources below.</p>}{!images.length&&object.sources.map(source=><SourceButton key={source.id} object={object} sourceId={source.id} bridge={bridge}/>)}</div>;
}
export function Sound({object,bridge,active}:{object:UniverseObject;bridge:UniverseBridge;active:boolean}){
 const [playing,setPlaying]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),stop=useRef<(()=>Promise<void>)|null>(null),epoch=useRef(0);
 const stopSound=()=>{epoch.current++;const release=stop.current;stop.current=null;if(release)void release().catch(()=>{});setPlaying(false);setBusy(false);};
 useEffect(()=>()=>{epoch.current++;const release=stop.current;stop.current=null;if(release)void release().catch(()=>{});},[object.id]);
 useEffect(()=>{if(!active)stopSound();},[active]);
 const play=async()=>{if(playing||busy||!active)return;const version=++epoch.current;setBusy(true);setError('');try{const release=await startSyntheticPulse();if(version!==epoch.current){await release();return;}stop.current=release;setPlaying(true);}catch(error){if(version===epoch.current)setError(errorMessage(error));}finally{if(version===epoch.current)setBusy(false);}};
 const files=object.media.filter(media=>media.kind==='sonification');return <div className="uy-detail-content"><p className="uy-eyebrow">Listen to the evidence</p>{files.length?files.map(media=><MediaAsset key={`${object.snapshotId}:${media.id}`} {...{object,media,bridge,active}} pausePlayback={playing||busy} onPlay={stopSound}/>):<><p>No verified audio file is available in this snapshot. The original source may offer a published sonification.</p>{object.sources.map(source=><SourceButton key={source.id} object={object} sourceId={source.id} bridge={bridge}/>)}</>}
 {object.kind==='pulsar'&&<section className="uy-synthetic"><span className="uy-tag">Synthetic demonstration</span><h3>A pulse you can hear</h3><p>A quiet synthesized tone repeats every 0.8 seconds. This illustrates repetition; it is not telescope data or this pulsar’s physical rotation rate.</p><button className="button secondary compact" disabled={busy||!active} onClick={()=>playing?stopSound():void play()}>{playing?<Square size={14}/>:<Play size={14}/>} {playing?'Stop synthetic pulse demo':busy?'Starting audio…':'Play synthetic pulse demo'}</button>{error&&<p className="uy-error" role="alert">{error}</p>}</section>}
 </div>;
}
