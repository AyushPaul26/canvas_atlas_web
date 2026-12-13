// @vitest-environment jsdom
import React from 'react';
import {afterEach,describe,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen} from '@testing-library/react';
import * as THREE from 'three';
import type {UniverseObject} from '@living-canvas/protocol';
const harness=vi.hoisted(()=>({fail:false,render:vi.fn(),dispose:vi.fn(),forceContextLoss:vi.fn(),controlsDispose:vi.fn(),frames:new Map<number,FrameRequestCallback>(),nextFrame:0}));
vi.mock('three',async importOriginal=>({...await importOriginal<typeof import('three')>(),WebGLRenderer:class{
  renderLists={dispose:vi.fn()};setPixelRatio=vi.fn();setClearColor=vi.fn();setSize=vi.fn();render=harness.render;dispose=harness.dispose;forceContextLoss=harness.forceContextLoss;outputColorSpace='';
  constructor(){if(harness.fail)throw Error('WebGL2 is unavailable');}
}}));
vi.mock('three/addons/controls/OrbitControls.js',async importOriginal=>{
  const actual=await importOriginal<typeof import('three/addons/controls/OrbitControls.js')>();
  return {OrbitControls:class extends actual.OrbitControls{dispose(){harness.controlsDispose();super.dispose();}}};
});
import UniverseViewport,{type UniverseViewportHandle} from './UniverseViewport';
import {createInitialUniverseView} from './universe-visuals';
const object={id:'crab-pulsar',name:'Crab Pulsar',kind:'pulsar',snapshotId:'crab-v1',aliases:[],relatedObjectIds:[],measurements:[],claims:[],sources:[],media:[],assumptions:[],visual:{preset:'pulsar',rotationPeriodSeconds:.033,magneticAxisDegrees:35,beamHalfAngleDegrees:15,planets:[],positionParsec:[1,2,3]}} as UniverseObject;
function setup(paused=false){
  vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{harness.frames.set(++harness.nextFrame,callback);return harness.nextFrame;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>harness.frames.delete(id));
  const onViewChange=vi.fn(),view={...createInitialUniverseView(object,false),paused},ref=React.createRef<UniverseViewportHandle>();
  return {...render(<UniverseViewport ref={ref} catalog={[]} object={object} view={view} onSelect={vi.fn()} onViewChange={onViewChange}/>),onViewChange,view,ref};
}
afterEach(()=>{cleanup();vi.clearAllMocks();vi.restoreAllMocks();vi.unstubAllGlobals();harness.frames.clear();harness.fail=false;});
describe('independent universe viewport lifecycle',()=>{
  it('captures the exact moving pose between periodic React checkpoints',()=>{
    const result=setup();
    const advance=(time:number)=>act(()=>{const [id,callback]=harness.frames.entries().next().value!;harness.frames.delete(id);callback(time);});
    advance(100);advance(180);
    expect(result.onViewChange).not.toHaveBeenCalled();
    expect(result.ref.current?.capture().elapsedMs).toBe(80);
    result.unmount();expect(result.ref.current).toBeNull();
  });
  it('runs a bounded independent renderer, pauses while hidden, resumes and disposes all resources on leave',()=>{
    const geometry=vi.spyOn(THREE.BufferGeometry.prototype,'dispose'),result=setup();
    expect(harness.render).toHaveBeenCalled();expect(harness.frames.size).toBe(1);
    vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');fireEvent(document,new Event('visibilitychange'));expect(harness.frames.size).toBe(0);
    vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');fireEvent(document,new Event('visibilitychange'));expect(harness.frames.size).toBe(1);
    result.unmount();expect(harness.frames.size).toBe(0);expect(harness.controlsDispose).toHaveBeenCalledTimes(1);expect(harness.dispose).toHaveBeenCalledTimes(1);expect(harness.forceContextLoss).toHaveBeenCalledTimes(1);expect(geometry).toHaveBeenCalled();
  });
  it('keeps paused scenes still, supports keyboard camera exploration and snapshots the camera',()=>{
    const result=setup(true);expect(harness.frames.size).toBe(0);
    fireEvent.keyDown(screen.getByRole('group',{name:'Universe camera exploration'}),{key:'ArrowLeft'});
    const accepted=result.onViewChange.mock.calls.at(-1)![0];expect(accepted.camera.position).not.toEqual(result.view.camera.position);expect(accepted.paused).toBe(true);
    fireEvent.click(screen.getByRole('button',{name:'Reset universe view'}));result.onViewChange.mock.calls.at(-1)![0].camera.position.forEach((value:number,i:number)=>expect(value).toBeCloseTo([7,11,9][i],10));
  });
  it('provides an honest static fallback after WebGL failure',()=>{
    harness.fail=true;setup();expect(screen.getByText(/3D graphics are unavailable/)).toBeTruthy();
    expect(screen.getByRole('img',{name:/Static pulsar illustration/})).toBeTruthy();expect(harness.frames.size).toBe(0);
  });
  it('disposes once on context loss and retains object information',()=>{
    const result=setup();fireEvent(result.container.querySelector('canvas')!,new Event('webglcontextlost',{cancelable:true}));
    expect(screen.getByText(/3D graphics are unavailable/)).toBeTruthy();expect(screen.getByText('Crab Pulsar')).toBeTruthy();expect(harness.frames.size).toBe(0);
    result.unmount();expect(harness.dispose).toHaveBeenCalledTimes(1);
  });
  it('honors reduced motion until the visitor explicitly plays the model',()=>{
    vi.stubGlobal('matchMedia',()=>({matches:true,addEventListener:vi.fn(),removeEventListener:vi.fn()}));
    const result=setup();expect(harness.frames.size).toBe(0);
    expect(screen.getByRole('button',{name:'Play model'})).toBeTruthy();
    fireEvent.click(screen.getByRole('button',{name:'Play model'}));expect(result.onViewChange.mock.calls.at(-1)![0].paused).toBe(false);expect(harness.frames.size).toBe(1);
  });
});
