import {useEffect,useRef,useState} from 'react';



import {Bookmark,Compass,RefreshCw,Search,Send,Settings2,Square,Stars} from 'lucide-react';



import type {UniverseCatalogObject,UniverseCatalogPage,UniverseCatalogRequest,UniverseExploration,UniverseGuideReply,UniverseGuideResult,UniverseGuideRequest,UniverseMediaBytes,UniverseMediaRequest,UniverseObject,UniverseObjectRequest,UniverseSourceRequest,UniverseView} from '@living-canvas/protocol';



import UniverseViewport,{type UniverseViewportHandle} from './UniverseViewport';



import {createInitialUniverseView} from './universe-visuals';



import UniverseDetails,{type UniverseDetailTab} from './UniverseDetails';



import {dateLabel,errorMessage,SourceButton} from './UniverseMedia';



import SavedUniverseView from './SavedUniverseView';

import './universe.css';







export interface UniverseBridge{



 getUniverseCatalog(input?:UniverseCatalogRequest):Promise<UniverseCatalogPage>;



 getUniverseObject(input:UniverseObjectRequest):Promise<UniverseObject>;



 loadUniverseMedia(input:UniverseMediaRequest):Promise<UniverseMediaBytes>;



 askUniverseGuide(input:UniverseGuideRequest):Promise<UniverseGuideResult>;



 cancelUniverseRequest(requestId:string):Promise<void>;



 listUniverseExplorations():Promise<UniverseExploration[]>;



 saveUniverseExploration(record:UniverseExploration):Promise<UniverseExploration>;



 deleteUniverseExploration(id:string):Promise<void>;



 openUniverseSource(input:UniverseSourceRequest):Promise<void>;



}



export type UniverseWorkspaceProps={bridge:Partial<UniverseBridge>;active?:boolean;onOpenSettings?:()=>void;onNotice?:(message:string,kind?:'info'|'error')=>void;onLearnInCanvasAtlas?:(input:{objectId:string;snapshotId:string})=>Promise<void>;onCancelLearningHandoff?:(selection:{objectId:string;snapshotId?:string})=>void;learningHandoffBusy?:boolean};



function available(bridge:Partial<UniverseBridge>):bridge is UniverseBridge{return ['getUniverseCatalog','getUniverseObject','loadUniverseMedia','askUniverseGuide','cancelUniverseRequest','listUniverseExplorations','saveUniverseExploration','deleteUniverseExploration','openUniverseSource'].every(key=>typeof bridge[key as keyof UniverseBridge]==='function');}



export default function UniverseWorkspace(props:UniverseWorkspaceProps){return available(props.bridge)?<Workspace {...props} bridge={props.bridge}/>:<section className="uy-workspace"><h1>Know Your Universe</h1><p role="status">The observatory is unavailable in this app version. Restart the updated desktop app to explore source-backed objects.</p></section>;}



type Mode='Explore'|'Planet Hunt'|'Saved';



const detailTabs:UniverseDetailTab[]=['Overview','Observations','Sound','Story','Sources'];



function Workspace({bridge,active=true,onOpenSettings,onNotice,onLearnInCanvasAtlas,onCancelLearningHandoff,learningHandoffBusy=false}:Omit<UniverseWorkspaceProps,'bridge'>&{bridge:UniverseBridge}){



 const [mode,setMode]=useState<Mode>('Explore'),[tab,setTab]=useState<UniverseDetailTab>('Overview'),[query,setQuery]=useState(''),[filter,setFilter]=useState('all');



 const [catalog,setCatalog]=useState<UniverseCatalogPage|null>(null),[catalogBusy,setCatalogBusy]=useState(false),[catalogError,setCatalogError]=useState('');



 const [object,setObject]=useState<UniverseObject|null>(null),[view,setView]=useState<UniverseView|null>(null),[objectBusy,setObjectBusy]=useState(false),[objectError,setObjectError]=useState('');



 const [saved,setSaved]=useState<UniverseExploration[]>([]),[savedError,setSavedError]=useState(''),[savedBusy,setSavedBusy]=useState(false),[record,setRecord]=useState<UniverseExploration|null>(null),[notes,setNotes]=useState(''),[saveBusy,setSaveBusy]=useState(false),[feedback,setFeedback]=useState('');



 const [question,setQuestion]=useState(''),[guideBusy,setGuideBusy]=useState(false),[guideError,setGuideError]=useState(''),[guideRecovery,setGuideRecovery]=useState<'settings'|'retry'|'reload'|'none'>('none'),[replies,setReplies]=useState<UniverseGuideReply[]>([]);



 const bundledCatalog=useRef<UniverseCatalogPage|null>(null),archiveQuery=useRef(''),frozenCatalog=useRef<UniverseCatalogObject[]|null>(null),viewport=useRef<UniverseViewportHandle|null>(null),savedHeading=useRef<HTMLHeadingElement|null>(null),savedRevision=useRef(0);



 const mounted=useRef(false),scope=useRef(0),objectRequest=useRef<string|null>(null),catalogRequest=useRef<string|null>(null),guideRequest=useRef<string|null>(null),saveLock=useRef(false),lastLoad=useRef<{objectId:string;restored?:UniverseExploration;refresh:boolean;snapshotId?:string}>({objectId:'crab-pulsar',refresh:false}),drafts=useRef(new Map<string,string>());



 const activeRef=useRef(active);activeRef.current=active;



 const cancel=(id:string|null)=>{if(id)void bridge.cancelUniverseRequest(id).catch(()=>{});};



 const stopGuide=()=>{cancel(guideRequest.current);guideRequest.current=null;setGuideBusy(false);};



 const listSaved=async()=>{const revision=savedRevision.current;setSavedBusy(true);setSavedError('');try{const records=await bridge.listUniverseExplorations();if(mounted.current&&revision===savedRevision.current)setSaved(records);}catch(error){if(mounted.current)setSavedError(errorMessage(error));}finally{if(mounted.current)setSavedBusy(false);}};



 const loadObject=async(objectId:string,restored?:UniverseExploration,refresh=false,snapshotId?:string)=>{



  onCancelLearningHandoff?.({objectId,snapshotId:restored?.view.snapshotId??snapshotId});const previousView=viewport.current?.capture()??view;const version=++scope.current;cancel(objectRequest.current);stopGuide();const requestId=crypto.randomUUID();objectRequest.current=requestId;lastLoad.current={objectId,restored,refresh,snapshotId};



  setObjectBusy(true);setObjectError('');setGuideError('');setFeedback('');



  try{const next=await bridge.getUniverseObject({objectId,...(restored?{snapshotId:restored.view.snapshotId}:snapshotId?{snapshotId}:{}),...(refresh?{refresh:true}:{}),requestId});if(!mounted.current||version!==scope.current)return;



   if((restored||snapshotId)&&next.snapshotId!==(restored?.view.snapshotId??snapshotId))throw new Error('The saved source snapshot is unavailable. Your saved view has not been replaced.');



   if(restored?.view.mode==='map'&&restored.catalog){frozenCatalog.current=restored.catalog;setCatalog({objects:restored.catalog,nextCursor:null,datasetVersion:`saved-${restored.id}`,checkedAt:restored.updatedAt,warning:'Saved catalog snapshot. Search NASA or refresh sources for current data.'});}else if(restored||refresh){if(frozenCatalog.current&&bundledCatalog.current)setCatalog(bundledCatalog.current);frozenCatalog.current=null;}

   onCancelLearningHandoff?.({objectId:next.id,snapshotId:next.snapshotId});const oldSnapshot=object?.snapshotId;setObject(next);setView(restored?{...restored.view,paused:true}:previousView?.mode==='map'?{...previousView,objectId:next.id,snapshotId:next.snapshotId}:refresh&&previousView?.objectId===next.id?{...previousView,snapshotId:next.snapshotId}:createInitialUniverseView(next));setRecord(restored??(refresh&&record?{...record,view:{...record.view,snapshotId:next.snapshotId},pinnedSnapshotIds:[...new Set([...record.pinnedSnapshotIds,next.snapshotId])]}:null));



   setNotes(restored?.notes??drafts.current.get(next.snapshotId)??(refresh?notes:''));setReplies(restored?.guideMessages??(refresh&&oldSnapshot===next.snapshotId?replies:[]));if(object?.id!==next.id||oldSnapshot!==next.snapshotId)setQuestion('');



  }catch(error){if(mounted.current&&version===scope.current)setObjectError(errorMessage(error));}



  finally{if(mounted.current&&version===scope.current){objectRequest.current=null;setObjectBusy(false);}}



 };



 const loadCatalog=async(cursor?:string,refresh=false)=>{



  if(catalogRequest.current)return;const requestId=crypto.randomUUID(),lookup=refresh?query.trim():cursor?archiveQuery.current:'';



  if(refresh)archiveQuery.current=lookup;catalogRequest.current=requestId;setCatalogBusy(true);setCatalogError('');



  try{const page=await bridge.getUniverseCatalog({requestId,...(cursor?{cursor}:{}),...(refresh?{refresh:true}:{}),...(lookup?{query:lookup}:{})});if(!mounted.current||catalogRequest.current!==requestId)return;



   if(!cursor&&!refresh)bundledCatalog.current=page;

   if(refresh)frozenCatalog.current=null;



   setCatalog(previous=>{const base=cursor?previous:refresh?bundledCatalog.current:null;return base?{...page,objects:[...new Map([...base.objects,...page.objects].map(item=>[item.id,item])).values()]}:page;});



   if(!cursor&&!objectRequest.current&&!object)void loadObject(page.objects.some(item=>item.id==='crab-pulsar')?'crab-pulsar':page.objects[0]?.id??'crab-pulsar');



  }catch(error){if(mounted.current&&catalogRequest.current===requestId)setCatalogError(errorMessage(error));}



  finally{if(mounted.current&&catalogRequest.current===requestId){catalogRequest.current=null;setCatalogBusy(false);}}



 };



 const changeQuery=(value:string)=>{setQuery(value);if(!value.trim()&&bundledCatalog.current){cancel(catalogRequest.current);catalogRequest.current=null;archiveQuery.current='';if(!frozenCatalog.current)setCatalog(bundledCatalog.current);setCatalogBusy(false);setCatalogError('');}};



 useEffect(()=>{mounted.current=true;void loadCatalog();void listSaved();return()=>{mounted.current=false;scope.current++;cancel(objectRequest.current);cancel(catalogRequest.current);cancel(guideRequest.current);objectRequest.current=null;catalogRequest.current=null;guideRequest.current=null;};},[bridge]);



 useEffect(()=>{if(!active){stopGuide();setView(previous=>previous?{...previous,paused:true}:previous);}},[active]);



 const select=(id:string)=>{if(id===object?.id&&!objectError)return;void loadObject(id,undefined,false,frozenCatalog.current?.find(item=>item.id===id)?.snapshotId);};



 const persist=async()=>{

  if(!object||!view)throw new Error('Open an object before saving a view.');const version=scope.current,captured={...(viewport.current?.capture()??view),paused:true};setView(captured);

  const mapCatalog=captured.mode==='map'?(catalog?.objects??[]):undefined;

  if(mapCatalog&&mapCatalog.length>1000)throw new Error('This map includes more than 1,000 catalog objects. Narrow the catalog before saving.');

  const pins=[...new Set([object.snapshotId,...(mapCatalog?.map(item=>item.snapshotId)??[]),...(record?.pinnedSnapshotIds??[])])];

  if(pins.length>1000)throw new Error('This saved view exceeds 1,000 source snapshots. Open a new exploration or narrow the catalog before saving.');

  const now=new Date().toISOString();const next:UniverseExploration={id:record?.id??crypto.randomUUID(),title:record?.title??`${object.name} exploration`,createdAt:record?.createdAt??now,updatedAt:now,view:captured,notes,pinnedSnapshotIds:pins,...(mapCatalog?{catalog:mapCatalog}:{}),guideMessages:replies};

  const result=await bridge.saveUniverseExploration(next);if(mounted.current){savedRevision.current++;setSaved(previous=>[result,...previous.filter(item=>item.id!==result.id)]);if(scope.current===version)setRecord(result);}return result;

 };



 const save=async()=>{if(saveLock.current||!active)return;saveLock.current=true;setSaveBusy(true);setFeedback('');try{await persist();if(mounted.current){setFeedback('View and personal note saved on this device.');onNotice?.('Universe view saved.');}}catch(error){if(mounted.current)setFeedback(`Could not save: ${errorMessage(error)}`);}finally{saveLock.current=false;if(mounted.current)setSaveBusy(false);}};



 const ask=async()=>{



  if(!question.trim()||!object||!view||guideRequest.current||saveLock.current||!active)return;



  const selected=object,version=scope.current,requestId=crypto.randomUUID(),draft=question.trim();guideRequest.current=requestId;setGuideBusy(true);setGuideError('');saveLock.current=true;setSaveBusy(true);



  let savedForGuide=false;

  try{const exploration=await persist();savedForGuide=true;saveLock.current=false;if(mounted.current)setSaveBusy(false);if(!mounted.current||guideRequest.current!==requestId||version!==scope.current||!activeRef.current)return;



   const result=await bridge.askUniverseGuide({explorationId:exploration.id,objectId:selected.id,snapshotId:selected.snapshotId,question:draft,requestId});if(!mounted.current||guideRequest.current!==requestId||version!==scope.current||!activeRef.current)return;

   if(!result.ok){if(result.code!=='cancelled'&&result.code!=='provider_changed'){setGuideError(result.message);setGuideRecovery(result.recovery);}return;}const reply=result.reply;



   setReplies(previous=>[...previous,reply]);setQuestion('');



   for(const directive of reply.directives){if(directive.type==='layer')setView(previous=>previous?{...previous,layers:directive.visible?[...new Set([...previous.layers,directive.layer])]:previous.layers.filter(layer=>layer!==directive.layer)}:previous);if(directive.type==='view')setView(previous=>previous?{...previous,mode:directive.mode}:previous);if(directive.type==='focus'&&catalog?.objects.some(item=>item.id===directive.objectId)&&directive.objectId!==selected.id)void loadObject(directive.objectId);}



  }catch(error){if(mounted.current&&guideRequest.current===requestId&&version===scope.current){setGuideError(savedForGuide?'The guide could not answer. Please try again.':`Could not save this view: ${errorMessage(error)}`);setGuideRecovery('retry');}}



  finally{saveLock.current=false;if(mounted.current)setSaveBusy(false);if(mounted.current&&guideRequest.current===requestId){guideRequest.current=null;setGuideBusy(false);}}



 };



 const matches=(item:UniverseCatalogObject)=>{const term=query.trim().toLocaleLowerCase();return (!term||[item.name,...item.aliases].some(text=>text.toLocaleLowerCase().includes(term)))&&(mode!=='Planet Hunt'||item.kind==='system'||item.kind==='exoplanet'||item.investigationStatus!==null)&&(filter==='all'||item.investigationStatus===filter);};



 const objects=catalog?.objects.filter(matches)??[];



 return <section className="uy-workspace" aria-label="Know Your Universe">



  <header className="uy-heading"><div><p className="section-kicker"><span/> YOUR OBSERVATORY</p><h1>Know Your Universe<span className="accent-period">.</span></h1><p>Follow your curiosity. Keep the evidence in view.</p></div><div className="uy-mode-switch" aria-label="Observatory mode">{(['Explore','Planet Hunt','Saved'] as Mode[]).map(value=><button key={value} aria-pressed={mode===value} onClick={()=>{stopGuide();setMode(value);setFilter('all');}}>{value==='Explore'?<Compass size={15}/>:value==='Saved'?<Bookmark size={15}/>:<Stars size={15}/>} {value}</button>)}</div></header>



  {mode==='Saved'?<section className="uy-saved"><div className="uy-section-heading"><h2 ref={savedHeading} tabIndex={-1}>Your saved views</h2><button className="text-button" disabled={savedBusy} onClick={()=>void listSaved()}>{savedBusy?'Reading saved views…':'Refresh saved views'}</button></div><p>Camera, controls, personal notes, and the original source snapshot stay together.</p>{savedError&&<p role="alert" className="uy-error">{savedError}</p>}{!saved.length&&!savedBusy&&<div className="uy-empty"><Bookmark size={28}/><h3>Keep a place in the universe</h3><p>Open an object in Explore, add a note, then choose Save view.</p><button className="button secondary" onClick={()=>setMode('Explore')}>Explore objects</button></div>}<div className="uy-saved-grid">{saved.map(item=><SavedUniverseView key={item.id} item={item} bridge={bridge} disabled={saveBusy||savedBusy||!active} onOpen={()=>{setMode(item.view.mode==='map'?'Explore':item.view.mode==='system'?'Planet Hunt':'Explore');void loadObject(item.view.objectId,item);}} onUpdated={updated=>{savedRevision.current++;setSaved(previous=>previous.map(value=>value.id===updated.id?updated:value));setRecord(previous=>previous?.id===updated.id?{...previous,title:updated.title,updatedAt:updated.updatedAt}:previous);onNotice?.('Saved view renamed.');}} onDeleted={()=>{savedRevision.current++;savedHeading.current?.focus();setSaved(previous=>previous.filter(value=>value.id!==item.id));setRecord(previous=>previous?.id===item.id?null:previous);onNotice?.('Saved view deleted.');}}/>)}</div></section>:<>



  <div className="uy-search-row"><label className="uy-search"><Search size={17}/><span className="sr-only">Search objects by name or alias</span><input type="search" placeholder="Find a pulsar, star, or planetary system…" value={query} maxLength={200} onChange={event=>changeQuery(event.target.value)}/></label>{mode==='Planet Hunt'&&<label className="uy-status-filter"><span className="sr-only">Evidence status</span><select value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">All evidence statuses</option><option value="confirmed">Confirmed</option><option value="candidate">Candidate</option><option value="flagged">Flagged</option><option value="rejected">Rejected</option></select></label>}<button className="button secondary compact" disabled={catalogBusy||!active} onClick={()=>void loadCatalog(undefined,true)}><Search size={14}/>{catalogBusy&&archiveQuery.current?'Searching NASA…':'Search NASA catalog'}</button><button className="button secondary compact" disabled={objectBusy||!object||!active} onClick={()=>object&&void loadObject(object.id,undefined,true)}><RefreshCw size={14}/> {objectBusy&&object?'Refreshing…':'Refresh sources'}</button></div>



  {mode==='Planet Hunt'&&<p className="uy-mode-note">Inspect planetary systems and recorded Tessa cases. Candidate, flagged, and rejected records retain their original status; no research pipeline runs in the background.</p>}



  <div className="uy-object-strip" aria-label="Available objects">{objects.map(item=><button key={item.id} className={object?.id===item.id?'selected':''} aria-pressed={object?.id===item.id} onClick={()=>select(item.id)}><span className={`uy-object-dot uy-kind-${item.kind}`}/><strong>{item.name}</strong><span>{item.investigationStatus??item.kind}</span></button>)}{!objects.length&&!catalogBusy&&<p>No matching objects in this catalog. Try another name or alias.</p>}{catalogBusy&&<p role="status">Loading catalog…</p>}{catalog?.nextCursor&&<button onClick={()=>void loadCatalog(catalog.nextCursor??undefined)} disabled={catalogBusy}>Load more objects</button>}</div>



  {catalogError&&<div className="uy-inline-error" role="alert">{catalogError}<button className="text-button" onClick={()=>void loadCatalog(undefined,Boolean(archiveQuery.current))}>Retry catalog</button></div>}{catalog?.warning&&<p className="uy-mode-note">{catalog.warning}</p>}



  {objectError&&<div className="uy-inline-error" role="alert">{objectError} <button className="text-button" disabled={objectBusy} onClick={()=>{const attempt=lastLoad.current;void loadObject(attempt.objectId,attempt.restored,attempt.refresh,attempt.snapshotId);}}>Retry object</button></div>}



  <div className="uy-observatory" aria-busy={objectBusy}><div className="uy-visual-column">{object&&view?<UniverseViewport ref={viewport} catalog={catalog?.objects??[]} object={object} view={view} onSelect={select} onViewChange={setView}/>:<div className="uy-visual-empty"><Stars size={34}/><h2>{objectBusy?'Opening the observatory…':'Choose an object to explore'}</h2><p>{objectError?'Retry the object or select another destination.':'The model will appear here with its source-backed details.'}</p></div>}<div className="uy-view-caption"><span>Scientific simulation</span><p>Geometry and visible time are explanatory. Published measurements remain separate.</p></div></div>



  <aside className="uy-details" aria-label="Selected object details">{object?<><header><span className="uy-eyebrow">{object.kind}{object.investigation?` · ${object.investigation.status}`:''}</span><h2>{object.name}</h2><p>{object.aliases.slice(0,2).join(' · ')}</p><span className="uy-cache-status">{object.cache?.status==='stale'?'Cached snapshot · update unavailable':object.cache?.status==='fresh'?'Latest available update':'Bundled source snapshot'} · Checked {dateLabel(object.cache?.checkedAt??object.sources[0]?.retrievedAt)}</span>{object.cache?.warning&&<p className="uy-error">{object.cache.warning}</p>}</header><div className="uy-detail-tabs" aria-label="Object details">{detailTabs.map(value=><button aria-pressed={tab===value} key={value} onClick={()=>setTab(value)}>{value}</button>)}</div><UniverseDetails key={`${object.snapshotId}:${tab}`} {...{object,tab,bridge,active:active&&!guideBusy}}/></>:<p className="uy-detail-content">Object properties and original sources appear here.</p>}</aside></div>



  <div className="uy-dock"><section className="uy-guide"><div className="uy-section-heading"><h3>Ask the guide</h3><span>Uses your selected AI service</span></div>{replies.length>0&&<div className="uy-guide-replies" aria-live="polite">{replies.map(reply=><article key={reply.requestId}><p>{reply.answer}</p><div className="uy-citations">{object&&reply.sourceIds.map(id=><SourceButton key={id} object={object} sourceId={id} bridge={bridge}/>)}</div></article>)}</div>}<form noValidate onSubmit={event=>{event.preventDefault();void ask();}}><label className="sr-only" htmlFor="uy-question">Ask the guide</label><textarea id="uy-question" rows={2} placeholder={object?.kind==='pulsar'?'Why does it pulse? What are we actually seeing?':'How do we know a planet is here?'} maxLength={4000} value={question} onChange={event=>setQuestion(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();void ask();}}}/>{guideBusy?<button type="button" className="button secondary compact" onClick={stopGuide}><Square size={14}/> Cancel guide</button>:<button className="button primary compact" disabled={!question.trim()||!object||!active||saveBusy||objectBusy}><Send size={14}/> Ask guide</button>}</form>{guideBusy&&<p role="status" className="small-copy subtle">Consulting the selected provider with this source snapshot…</p>}{guideError&&<div role="alert" className="uy-inline-error"><p>{guideError}</p>{guideRecovery==='settings'&&onOpenSettings&&<button className="text-button" onClick={onOpenSettings}><Settings2 size={13}/> Open AI settings</button>}{guideRecovery==='retry'&&<button className="text-button" onClick={()=>void ask()}>Retry</button>}{guideRecovery==='reload'&&object&&<button className="text-button" onClick={()=>void loadObject(object.id,undefined,false,object.snapshotId)}>Reload snapshot</button>}</div>}</section>



  <section className="uy-personal-note"><label htmlFor="uy-note">Personal note</label><textarea id="uy-note" rows={2} placeholder="Something to come back to…" value={notes} maxLength={20000} onChange={event=>{setNotes(event.target.value);if(object)drafts.current.set(object.snapshotId,event.target.value);}}/><button className="button secondary compact" disabled={saveBusy||guideBusy||!object||!active||objectBusy} onClick={()=>void save()}><Bookmark size={14}/>{saveBusy?'Saving…':'Save view'}</button>{feedback&&<p role="status" className="small-copy">{feedback}</p>}</section></div>



  {object&&<section className="uy-learning"><p>Continue learning about {object.name}</p><button className="button primary" disabled={!active||objectBusy||!!objectError||saveBusy||learningHandoffBusy||!onLearnInCanvasAtlas} onClick={()=>{stopGuide();void onLearnInCanvasAtlas?.({objectId:object.id,snapshotId:object.snapshotId});}}>{learningHandoffBusy?'Preparing lesson…':'Learn in Canvas Atlas'}</button></section>}

  </>}



 </section>;



}







