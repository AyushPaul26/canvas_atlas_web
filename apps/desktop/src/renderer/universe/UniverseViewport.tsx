import {useId,useImperativeHandle,useLayoutEffect,useRef,useState,type Ref} from 'react';
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Minus,Pause,Play,Plus,RotateCcw} from 'lucide-react';
import type {UniverseCatalogObject,UniverseObject,UniverseView} from '@living-canvas/protocol';
import {createUniverseVisual,visibleMapObjects,UNIVERSE_CAMERA,type UniverseMark,type UniverseVisual} from './universe-visuals';
import {pulsarDirection,pulseStrength,visualRotationHz} from './universe-orbits';
import './UniverseViewport.css';

export type UniverseViewportHandle={capture:()=>UniverseView};
export type UniverseViewportProps={catalog:UniverseCatalogObject[];object:UniverseObject|null;view:UniverseView;onSelect:(id:string)=>void;onViewChange:(view:UniverseView)=>void;ref?:Ref<UniverseViewportHandle>};
type CameraAction='left'|'right'|'up'|'down'|'in'|'out'|'reset';
type Runtime={sync:()=>void;draw:()=>void;adjust:(action:CameraAction)=>void;snapshot:()=>UniverseView;dispose:()=>void};
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value));
const defaultCamera=()=>({position:[...UNIVERSE_CAMERA.position] as [number,number,number],target:[0,0,0] as [number,number,number]});

export default function UniverseViewport({catalog,object,view,onSelect,onViewChange,ref}:UniverseViewportProps){
  const host=useRef<HTMLDivElement>(null),runtime=useRef<Runtime|null>(null),labelRefs=useRef(new Map<string,HTMLSpanElement>()),trace=useRef<SVGPathElement>(null),traceCursor=useRef<SVGLineElement>(null);
  const [failure,setFailure]=useState(''),[sceneInfo,setSceneInfo]=useState<{caption:string;notes:string[];marks:UniverseMark[]}>({caption:'Source-backed exploration',notes:[],marks:[]});
  const [reducedMotion,setReducedMotion]=useState(()=>typeof window!=='undefined'&&Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)),[motionConsent,setMotionConsent]=useState(false);
  const effectivePaused=view.paused||(reducedMotion&&!motionConsent),hintId=useId();
  const latest=useRef({catalog,object,view,onSelect,onViewChange,effectivePaused});latest.current={catalog,object,view,onSelect,onViewChange,effectivePaused};
  useImperativeHandle(ref,()=>({capture:()=>runtime.current?.snapshot()??latest.current.view}),[]);
  useLayoutEffect(()=>{const query=window.matchMedia?.('(prefers-reduced-motion: reduce)');if(!query)return;const change=()=>{setReducedMotion(query.matches);setMotionConsent(false);};query.addEventListener('change',change);return()=>query.removeEventListener('change',change);},[]);

  useLayoutEffect(()=>{
    const element=host.current;if(!element)return;
    let renderer:THREE.WebGLRenderer|undefined,controls:OrbitControls|undefined,observer:ResizeObserver|undefined,visual:UniverseVisual|undefined,disposed=false,frame=0,lastFrame:number|undefined,elapsed=latest.current.view.elapsedMs,lastSnapshot=0;
    let sceneKey='',acceptedCatalog:UniverseCatalogObject[]|undefined,lastCamera='',lastElapsed=-1,drawing=false,dragStart:{x:number;y:number}|null=null;
    const canvas=document.createElement('canvas');canvas.setAttribute('aria-hidden','true');canvas.style.touchAction='none';
    const world=new THREE.Scene(),camera=new THREE.PerspectiveCamera(43,1,.03,240),raycaster=new THREE.Raycaster();
    const listeners:Array<()=>void>=[];
    const listen=(target:EventTarget,name:string,listener:EventListener)=>{target.addEventListener(name,listener);listeners.push(()=>target.removeEventListener(name,listener));};
    const stop=()=>{if(frame)cancelAnimationFrame(frame);frame=0;lastFrame=undefined;};
    const snapshot=():UniverseView=>({...latest.current.view,elapsedMs:Math.min(1e12,elapsed),paused:latest.current.effectivePaused,camera:{position:camera.position.toArray(),target:controls?.target.toArray()??[0,0,0]}});
    const checkpoint=()=>{if(!disposed)latest.current.onViewChange(snapshot());};
    const dispose=()=>{
      if(disposed)return;disposed=true;stop();observer?.disconnect();listeners.forEach(remove=>remove());controls?.dispose();visual?.dispose();visual=undefined;world.clear();
      renderer?.renderLists.dispose();renderer?.dispose();renderer?.forceContextLoss();canvas.remove();for(const label of labelRefs.current.values())label.hidden=true;
    };
    const fail=(cause:unknown)=>{dispose();setFailure(cause instanceof Error?cause.message:String(cause));};
    const draw=()=>{
      if(disposed||drawing||!renderer||!visual||!controls||document.visibilityState==='hidden')return;
      drawing=true;
      try{
        const accepted=latest.current,width=Math.max(1,element.clientWidth||720),height=Math.max(1,element.clientHeight||470);
        if(canvas.width!==Math.round(width*Math.min(window.devicePixelRatio||1,1.75))||canvas.height!==Math.round(height*Math.min(window.devicePixelRatio||1,1.75)))renderer.setSize(width,height,false);
        camera.aspect=width/height;camera.updateProjectionMatrix();camera.updateMatrixWorld();
        // elapsedMs is simulation time; scaling is integrated by the runtime to avoid phase jumps.
        const state=visual.update(elapsed,1,camera.position.clone().sub(controls.target));world.updateMatrixWorld(true);renderer.render(world,camera);
        const occupied:Array<{x:number;y:number;w:number}>=[];
        for(const mark of visual.marks){
          const label=labelRefs.current.get(mark.id);if(!label)continue;label.hidden=true;
          const p=mark.at.clone().project(camera);if(p.z< -1||p.z>1||Math.abs(p.x)>.97||Math.abs(p.y)>.94)continue;
          const w=Math.min(195,Math.max(75,mark.label.length*6.2+18)),x=clamp((p.x+1)*width/2,w/2+8,width-w/2-8),y=(1-p.y)*height/2;
          if(occupied.some(other=>Math.abs(x-other.x)<(w+other.w)/2+6&&Math.abs(y-other.y)<25))continue;
          label.style.left=`${x}px`;label.style.top=`${y}px`;label.hidden=false;occupied.push({x,y,w});
        }
        if(accepted.view.mode==='pulsar'&&accepted.object&&trace.current){
          const sight=camera.position.clone().sub(controls.target).normalize().toArray(),tilt=accepted.object.visual.magneticAxisDegrees*Math.PI/180;
          const path=Array.from({length:181},(_,i)=>`${i?'L':'M'}${(i/180*360).toFixed(1)},${(47-pulseStrength(pulsarDirection(i/180*Math.PI*4,tilt),sight,accepted.object!.visual.beamHalfAngleDegrees*Math.PI/180)*35).toFixed(1)}`).join(' ');
          trace.current.setAttribute('d',path);const x=((state.phase/(Math.PI*4))%1)*360;traceCursor.current?.setAttribute('x1',`${x}`);traceCursor.current?.setAttribute('x2',`${x}`);
        }
      }catch(error){fail(error);}finally{drawing=false;}
    };
    const schedule=()=>{if(disposed||frame||latest.current.effectivePaused||document.visibilityState==='hidden')return;frame=requestAnimationFrame(tick);};
    const tick=(time:number)=>{
      frame=0;if(disposed||latest.current.effectivePaused||document.visibilityState==='hidden'){lastFrame=undefined;return;}
      const delta=lastFrame===undefined?0:clamp(time-lastFrame,0,80);lastFrame=time;
      const scale=latest.current.view.mode==='pulsar'?visualRotationHz(latest.current.view.timeScale)/.12:Math.min(100,latest.current.view.timeScale);
      elapsed=Math.min(1e12,elapsed+delta*scale);draw();
      // Low-frequency checkpoints keep Save view current without React owning animation frames.
      if(time-lastSnapshot>=2000){lastSnapshot=time;checkpoint();}schedule();
    };
    const sync=()=>{
      if(disposed||!controls)return;
      const accepted=latest.current,key=`${accepted.view.mode}|${accepted.object?.id}|${accepted.object?.snapshotId}|${accepted.view.layers.join(',')}`;
      if(key!==sceneKey||accepted.catalog!==acceptedCatalog){
        if(visual){world.remove(visual.group);visual.dispose();}
        visual=createUniverseVisual(accepted.view.mode,accepted.object,accepted.catalog,accepted.view.layers);world.add(visual.group);sceneKey=key;acceptedCatalog=accepted.catalog;
        setSceneInfo({caption:visual.caption,notes:visual.notes,marks:visual.marks});
      }
      if(lastElapsed!==accepted.view.elapsedMs){elapsed=accepted.view.elapsedMs;lastElapsed=accepted.view.elapsedMs;}
      const cameraKey=JSON.stringify(accepted.view.camera);
      if(cameraKey!==lastCamera){camera.position.fromArray(accepted.view.camera.position);controls.target.fromArray(accepted.view.camera.target);if(camera.position.distanceToSquared(controls.target)<.001)camera.position.z+=8;controls.update();lastCamera=cameraKey;}
      if(accepted.effectivePaused)stop();else schedule();draw();
    };
    const adjust=(action:CameraAction)=>{
      if(disposed||!controls)return;
      if(action==='reset'){camera.position.fromArray(UNIVERSE_CAMERA.position);controls.target.set(0,0,0);}
      else{
        const spherical=new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)),angle=Math.PI/12;
        if(action==='left')spherical.theta-=angle;if(action==='right')spherical.theta+=angle;if(action==='up')spherical.phi-=angle;if(action==='down')spherical.phi+=angle;
        if(action==='in')spherical.radius*=.8;if(action==='out')spherical.radius/=.8;
        spherical.phi=clamp(spherical.phi,.08,Math.PI-.08);spherical.radius=clamp(spherical.radius,controls.minDistance,controls.maxDistance);camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(spherical));
      }
      controls.update();draw();checkpoint();
    };
    try{
      renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'low-power'});renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.75));renderer.setClearColor('#080e1b',1);renderer.outputColorSpace=THREE.SRGBColorSpace;
      controls=new OrbitControls(camera,canvas);controls.enableDamping=false;controls.enablePan=false;controls.autoRotate=false;controls.minDistance=1.5;controls.maxDistance=35;controls.minPolarAngle=.08;controls.maxPolarAngle=Math.PI-.08;controls.zoomSpeed=.8;controls.rotateSpeed=.65;
      controls.addEventListener('change',draw);controls.addEventListener('end',checkpoint);listeners.push(()=>{controls?.removeEventListener('change',draw);controls?.removeEventListener('end',checkpoint);});
      listen(canvas,'webglcontextlost',event=>{event.preventDefault();fail(Error('The graphics context was lost.'));});
      listen(canvas,'pointerdown',event=>{const pointer=event as PointerEvent;dragStart={x:pointer.clientX,y:pointer.clientY};});
      listen(canvas,'pointerup',event=>{
        const pointer=event as PointerEvent,start=dragStart;dragStart=null;if(!start||Math.hypot(pointer.clientX-start.x,pointer.clientY-start.y)>5||latest.current.view.mode!=='map'||!visual)return;
        const bounds=canvas.getBoundingClientRect();if(!bounds.width||!bounds.height)return;
        raycaster.setFromCamera(new THREE.Vector2((pointer.clientX-bounds.left)/bounds.width*2-1,-(pointer.clientY-bounds.top)/bounds.height*2+1),camera);
        const selected=raycaster.intersectObjects(visual.pickables,false)[0]?.object.userData.objectId;if(typeof selected==='string')latest.current.onSelect(selected);
      });
      listen(document,'visibilitychange',()=>{if(document.visibilityState==='hidden'){stop();checkpoint();}else{lastFrame=undefined;draw();schedule();}});
      if(typeof ResizeObserver!=='undefined'){observer=new ResizeObserver(draw);observer.observe(element);}else listen(window,'resize',draw);
      runtime.current={sync,draw,adjust,snapshot,dispose};element.prepend(canvas);sync();
    }catch(error){fail(error);}
    return()=>{dispose();runtime.current=null;};
  },[]);
  useLayoutEffect(()=>{runtime.current?.sync();},[catalog,object,view,effectivePaused]);
  useLayoutEffect(()=>{runtime.current?.draw();},[sceneInfo]);

  const patch=(partial:Partial<UniverseView>)=>onViewChange({...runtime.current?.snapshot()??view,...partial});
  const modelMode=object?.visual.preset==='pulsar'?'pulsar':'system';
  const changeMode=(mode:UniverseView['mode'])=>patch({mode,camera:defaultCamera()});
  const changeLayer=(layer:UniverseView['layers'][number])=>patch({layers:view.layers.includes(layer)?view.layers.filter(item=>item!==layer):[...view.layers,layer]});
  const adjust=(action:CameraAction)=>runtime.current?.adjust(action);
  const cameraButtons:[CameraAction,string,typeof ArrowLeft][]=[['left','Rotate universe left',ArrowLeft],['right','Rotate universe right',ArrowRight],['up','Rotate universe up',ArrowUp],['down','Rotate universe down',ArrowDown],['in','Zoom universe in',Plus],['out','Zoom universe out',Minus]];
  return <section className="uy-viewport" aria-label="Universe observatory">
    <div className="uy-viewport-heading"><div><span className="uy-viewport-eyebrow">YOUR OBSERVATORY</span><h2>{view.mode==='map'?'The neighborhood beyond us':object?.name??'Choose a destination'}</h2><p>{sceneInfo.caption}</p></div><div className="uy-viewport-mode" role="group" aria-label="Universe view mode"><button type="button" aria-pressed={view.mode==='map'} onClick={()=>changeMode('map')}>Star map</button><button type="button" aria-pressed={view.mode===modelMode} disabled={!object} onClick={()=>changeMode(modelMode)}>{modelMode==='pulsar'?'Pulsar model':'Orbital system'}</button></div></div>
    <div className="uy-viewport-input" tabIndex={failure?-1:0} role="group" aria-label="Universe camera exploration" aria-describedby={hintId} onKeyDown={event=>{
      if(event.ctrlKey||event.metaKey||event.altKey||event.target!==event.currentTarget)return;
      const action=({'ArrowLeft':'left','ArrowRight':'right','ArrowUp':'up','ArrowDown':'down','+':'in','=':'in','-':'out','Home':'reset'} as Record<string,CameraAction>)[event.key];if(action){event.preventDefault();adjust(action);}
    }}>
      <div className="uy-viewport-surface" ref={host}>
        <div className="uy-viewport-labels" aria-hidden="true">{sceneInfo.marks.map(mark=><span hidden key={mark.id} style={{color:mark.color}} ref={element=>{if(element)labelRefs.current.set(mark.id,element);else labelRefs.current.delete(mark.id);}}>{mark.label}</span>)}</div>
        {!failure&&<div className="uy-viewport-scale">{view.mode==='map'?'SOURCE-BACKED CATALOG':'ILLUSTRATIVE GEOMETRY'}<span>{view.mode==='pulsar'?'Two poles. One rotating magnetic field.':view.mode==='map'?`${visibleMapObjects(catalog,object?.id).length} of ${catalog.filter(item=>item.positionParsec).length} located objects · Sun at origin`:'Relative orbital distances retained'}</span></div>}
        {failure&&<div className="uy-viewport-fallback"><StaticUniverseFallback mode={view.mode} object={object} catalog={catalog} onSelect={onSelect}/><p role="status">3D graphics are unavailable. The static view and object evidence remain available.</p><small>{failure}</small></div>}
      </div>
      <div className="uy-viewport-camera" role="group" aria-label="Universe camera controls">{cameraButtons.map(([action,label,Icon])=><button type="button" key={action} aria-label={label} title={label} disabled={!!failure} onClick={()=>adjust(action)}><Icon size={15}/></button>)}<button type="button" aria-label="Reset universe view" disabled={!!failure} onClick={()=>adjust('reset')}><RotateCcw size={14}/><span>Reset</span></button></div>
    </div>
    {view.mode==='pulsar'&&<details className="uy-viewport-trace" open><summary>Pulse trace</summary><div className="uy-viewport-pulse"><div><span>Schematic pulse trace</span><small>Two rotations · your viewing angle · arbitrary intensity</small></div><svg viewBox="0 0 360 60" role="img" aria-label="Illustrative pulse trace, not measured telescope data"><path className="uy-pulse-grid" d="M0 47H360M0 12H360M90 6V53M180 6V53M270 6V53"/><path className="uy-pulse-line" ref={trace} d="M0 47H360"/><line className="uy-pulse-cursor" ref={traceCursor} x1="0" x2="0" y1="6" y2="53"/></svg></div></details>}
    <div className="uy-viewport-controls"><button type="button" className="uy-viewport-play" disabled={!!failure} onClick={()=>{setMotionConsent(true);patch({paused:!effectivePaused});}}>{effectivePaused?<Play size={15}/>:<Pause size={15}/>}<span>{effectivePaused?'Play model':'Pause model'}</span></button><label>Display speed <select aria-label="Universe display speed" value={view.timeScale} onChange={event=>patch({timeScale:Number(event.target.value)})}>{![.25,1,2,3].includes(view.timeScale)&&<option value={view.timeScale}>{view.timeScale}×</option>}{[.25,1,2,3].map(value=><option key={value} value={value}>{value}×</option>)}</select></label><span className="uy-viewport-time-note">{view.mode==='pulsar'?`${object?.visual.rotationPeriodSeconds!=null?`Source spin: ${object.visual.rotationPeriodSeconds.toLocaleString(undefined,{maximumSignificantDigits:4})} s · `:''}Display: ${visualRotationHz(view.timeScale).toFixed(2)} rotations/s`:view.mode==='system'?'1× = one simulated day / second':'Map positions are fixed'}</span></div>
    <div className="uy-viewport-layers" role="group" aria-label="Universe visual layers">{(view.mode==='pulsar'?['axes','beams','observer','nebula','labels']:['axes','orbits','labels'] as UniverseView['layers']).map(layer=><label key={layer}><input type="checkbox" checked={view.layers.includes(layer as UniverseView['layers'][number])} onChange={()=>changeLayer(layer as UniverseView['layers'][number])}/>{({axes:'Axes',beams:'Emission beams',observer:'Line of sight',nebula:'Nebula sketch',labels:'Labels',orbits:view.mode==='map'?'Distance rings':'Orbits'} as Record<string,string>)[layer]}</label>)}</div>
    <p className="uy-viewport-hint" id={hintId}>{reducedMotion&&effectivePaused?'Reduced motion: model starts paused. ':''}Drag to rotate · Scroll to zoom · Arrow keys, + / − and Home also work.{view.mode==='map'?' Select a catalog point or use the object list.':''}</p>
    <details className="uy-viewport-assumptions"><summary>What is measured, and what is illustrated?</summary><ul>{sceneInfo.notes.map((note,index)=><li key={index}>{note}</li>)}</ul><p>Catalog and orbit geometry adapted from Tessa. Pulsar model and background are explanatory illustrations.</p></details>
  </section>;
}

function StaticUniverseFallback({mode,object,catalog,onSelect}:{mode:UniverseView['mode'];object:UniverseObject|null;catalog:UniverseCatalogObject[];onSelect:(id:string)=>void}){
  if(mode==='map'){
    const known=visibleMapObjects(catalog,object?.id),outer=Math.max(1,...known.flatMap(item=>[Math.abs(item.positionParsec![0]),Math.abs(item.positionParsec![2])])),scale=105/outer;
    return <svg viewBox="0 0 500 270" role="img" aria-label="Static source-backed catalog map, source coordinate projection"><path d="M20 135H480M250 15V255" stroke="#34445e" strokeDasharray="3 5"/><circle cx="250" cy="135" r="3" fill="#f4d3a1"/>{known.map(item=><g key={item.id} role="button" tabIndex={0} aria-label={`Select ${item.name}`} onClick={()=>onSelect(item.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();onSelect(item.id);}}}><circle cx={250+item.positionParsec![0]*scale} cy={135+item.positionParsec![2]*scale} r="5" fill={item.kind==='pulsar'?'#a5e4e6':'#d7c2ef'}/><text x={259+item.positionParsec![0]*scale} y={138+item.positionParsec![2]*scale} fill="#c8d6e7" fontSize="9">{item.name}</text></g>)}<text x="20" y="260" fill="#9eafc6" fontSize="10">Source coordinates · uniform scale · unknown positions omitted</text></svg>;
  }
  if(mode==='pulsar')return <svg viewBox="0 0 500 270" role="img" aria-label="Static pulsar illustration: tilted magnetic beams and spin axis"><g transform="translate(250 135)"><path d="M0-115V115" stroke="#bba9ee" strokeDasharray="5 5"/><g transform="rotate(-35)"><path d="M-65-110 0 0 65-110Z M-65 110 0 0 65 110Z" fill="#91d9ec" fillOpacity=".15" stroke="#91d9ec" strokeOpacity=".45"/><path d="M0-120V120" stroke="#91d9ec" strokeDasharray="3 5"/></g><ellipse rx="90" ry="25" fill="none" stroke="#8698bf"/><circle r="23" fill="#deefff"/></g><text x="270" y="24" fill="#bbabe8">Spin axis</text><text x="65" y="240" fill="#adceda">Illustration · geometry is not measured</text></svg>;
  return <svg viewBox="0 0 500 270" role="img" aria-label="Static orbital illustration, enlarged star and planets"><g transform="translate(250 135)" fill="none" stroke="#697a9c">{[48,83,120].map(radius=><ellipse key={radius} rx={radius*1.6} ry={radius*.7}/>)}<circle r="12" fill="#f4d3a1" stroke="none"/><circle cx="-72" cy="-12" r="5" fill="#9dd3d3"/><circle cx="108" cy="30" r="7" fill="#bbafe7"/></g><text x="36" y="250" fill="#adceda">{object?.name??'Select a catalog object'} · static illustration</text></svg>;
}
