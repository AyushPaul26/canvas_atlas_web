// @vitest-environment jsdom
import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {UniverseMedia,UniverseObject} from '@living-canvas/protocol';
import type {UniverseBridge} from './UniverseWorkspace';
import {Observations,Sound} from './UniverseMedia';
const audio=vi.hoisted(()=>({start:vi.fn<()=>Promise<()=>Promise<void>>>()}));
vi.mock('./universe-audio',()=>({startSyntheticPulse:audio.start}));
const media:UniverseMedia={id:'vela-audio',kind:'sonification',label:'Verified Vela sonification',sourceIds:['chandra'],mimeType:'audio/mpeg',sha256:'a'.repeat(64),byteLength:3,mapping:'Pitch maps vertical position.',credit:'NASA/CXC',observedAt:null,publishedAt:null,representation:'sonification'};
const object:UniverseObject={id:'vela-pulsar',name:'Vela Pulsar',aliases:[],kind:'pulsar',snapshotId:'vela-v1',relatedObjectIds:[],measurements:[],claims:[],sources:[{id:'chandra',publisher:'Chandra',title:'Vela source',canonicalUrl:'https://chandra.cfa.harvard.edu/sound/vela.html',observedAt:null,publishedAt:null,retrievedAt:'2026-11-14T00:00:00Z',contentHash:'b'.repeat(64),credit:'NASA/CXC',rights:'Image use guidance',snapshotId:'vela-v1'}],media:[media],assumptions:[],visual:{preset:'pulsar',rotationPeriodSeconds:.089,magneticAxisDegrees:35,beamHalfAngleDegrees:15,planets:[],positionParsec:null}};
const makeBridge=()=>({getUniverseCatalog:vi.fn(),getUniverseObject:vi.fn(),loadUniverseMedia:vi.fn<UniverseBridge['loadUniverseMedia']>(async()=>({media,bytes:new Uint8Array([1,2,3]),snapshotId:'vela-v1'})),askUniverseGuide:vi.fn(),cancelUniverseRequest:vi.fn(async()=>{}),listUniverseExplorations:vi.fn(),saveUniverseExploration:vi.fn(),deleteUniverseExploration:vi.fn(),openUniverseSource:vi.fn(async()=>{})} satisfies UniverseBridge);
beforeEach(()=>{vi.stubGlobal('URL',class extends URL{static createObjectURL=vi.fn(()=> 'blob:verified-audio');static revokeObjectURL=vi.fn();});vi.spyOn(HTMLMediaElement.prototype,'pause').mockImplementation(()=>{});vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue();});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();audio.start.mockReset();});
describe('verified and synthetic media lifecycle',()=>{
 it('loads a verified file only on request, leaves playback manual, and revokes bytes on exit',async()=>{
  const bridge=makeBridge(),view=render(<Sound {...{object,bridge}} active/>);
  expect(bridge.loadUniverseMedia).not.toHaveBeenCalled();expect(audio.start).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Load verified audio'}));
  await waitFor(()=>expect(view.container.querySelector('audio')).toBeTruthy());expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  expect(view.container.querySelector('audio')?.hasAttribute('controls')).toBe(true);expect(view.container.querySelector('audio')?.autoplay).toBe(false);
  view.unmount();expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:verified-audio');
 });
 it('cancels an in-flight file and ignores returned bytes after settings opens',async()=>{
  const bridge=makeBridge();let finish!:(value:Awaited<ReturnType<UniverseBridge['loadUniverseMedia']>>)=>void;
  bridge.loadUniverseMedia.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));const view=render(<Sound {...{object,bridge}} active/>);
  fireEvent.click(screen.getByRole('button',{name:'Load verified audio'}));await waitFor(()=>expect(bridge.loadUniverseMedia).toHaveBeenCalledOnce());
  view.rerender(<Sound {...{object,bridge}} active={false}/>);await act(async()=>finish({media,bytes:new Uint8Array([1,2,3]),snapshotId:'vela-v1'}));
  expect(bridge.cancelUniverseRequest).toHaveBeenCalledWith(bridge.loadUniverseMedia.mock.calls[0][0].requestId);expect(URL.createObjectURL).not.toHaveBeenCalled();
 });
 it('stops explicit synthetic audio on unmount and ignores late audio startup',async()=>{
  const stop=vi.fn(async()=>{});let finish!:(stop:()=>Promise<void>)=>void;audio.start.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const view=render(<Sound object={object} bridge={makeBridge()} active/>);fireEvent.click(screen.getByRole('button',{name:'Play synthetic pulse demo'}));view.unmount();
  await act(async()=>finish(stop));expect(stop).toHaveBeenCalledOnce();
 });
 it('does not request image bytes before an explicit observation action',()=>{
  const bridge=makeBridge(),image={...media,id:'vela-image',kind:'image' as const,mimeType:'image/jpeg' as const,representation:'observation' as const};
  render(<Observations object={{...object,media:[image]}} bridge={bridge} active/>);expect(screen.getByRole('button',{name:'Load observation image'})).toBeTruthy();expect(bridge.loadUniverseMedia).not.toHaveBeenCalled();
 });
});

describe('mutually exclusive sound modes',()=>{
 it('pauses verified audio for a synthetic demo and stops the demo when verified audio is played',async()=>{
  const stop=vi.fn(async()=>{});audio.start.mockResolvedValue(stop);const view=render(<Sound object={object} bridge={makeBridge()} active/>);
  fireEvent.click(screen.getByRole('button',{name:'Load verified audio'}));await waitFor(()=>expect(view.container.querySelector('audio')).toBeTruthy());
  const element=view.container.querySelector('audio')!;fireEvent.click(screen.getByRole('button',{name:'Play synthetic pulse demo'}));await screen.findByRole('button',{name:'Stop synthetic pulse demo'});
  expect(HTMLMediaElement.prototype.pause).toHaveBeenCalled();fireEvent.play(element);await waitFor(()=>expect(stop).toHaveBeenCalledOnce());
 });
});
