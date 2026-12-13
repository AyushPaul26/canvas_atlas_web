// @vitest-environment jsdom
import React from 'react';
import {act,cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import type {UniverseCatalogPage,UniverseObject,UniverseExploration,UniverseView} from '@living-canvas/protocol';
import UniverseWorkspace,{type UniverseBridge} from './UniverseWorkspace';
const viewportHarness=vi.hoisted(()=>({capture:vi.fn<(view:UniverseView)=>UniverseView>()}));
vi.mock('./UniverseViewport',()=>({default:({object,view,ref}:{object:UniverseObject|null;view:UniverseView;ref:React.Ref<{capture:()=>UniverseView}>})=>{React.useImperativeHandle(ref,()=>({capture:()=>viewportHarness.capture(view)}));return <div aria-label="Universe visualization" data-paused={view.paused}>{object?.name} model</div>;}}));
beforeEach(()=>{viewportHarness.capture.mockImplementation(view=>view);});
const source={id:'nasa',publisher:'NASA',title:'Crab evidence',canonicalUrl:'https://science.nasa.gov/example',observedAt:null,publishedAt:'2024-01-01T00:00:00Z',retrievedAt:'2026-11-14T00:00:00Z',contentHash:'a'.repeat(64),credit:'NASA',rights:'NASA media guidance',snapshotId:'crab-v1'};
const object:UniverseObject={id:'crab-pulsar',name:'Crab Pulsar',kind:'pulsar',aliases:['PSR B0531+21'],snapshotId:'crab-v1',relatedObjectIds:[],measurements:[{key:'Rotation period',value:.033,unit:'s',basis:'measured',uncertainty:null,sourceIds:['nasa']}],claims:[{id:'story',text:'A rotating neutron star in the Crab Nebula.',sourceIds:['nasa']}],sources:[source],media:[],assumptions:['Beam geometry is illustrative.'],visual:{preset:'pulsar',rotationPeriodSeconds:.033,magneticAxisDegrees:35,beamHalfAngleDegrees:15,planets:[],positionParsec:null},cache:{status:'bundled',checkedAt:source.retrievedAt,warning:null}};
const catalog:UniverseCatalogPage={objects:[{id:object.id,name:object.name,kind:object.kind,aliases:object.aliases,snapshotId:object.snapshotId,summary:'A neutron star.',positionParsec:null,investigationStatus:null},{id:'vela-pulsar',name:'Vela Pulsar',kind:'pulsar',aliases:[],snapshotId:'vela-v1',summary:'Another neutron star.',positionParsec:null,investigationStatus:null}],nextCursor:null,datasetVersion:'test-v1',checkedAt:source.retrievedAt,warning:null};
function fixture(){return {getUniverseCatalog:vi.fn<UniverseBridge['getUniverseCatalog']>(async()=>catalog),getUniverseObject:vi.fn<UniverseBridge['getUniverseObject']>(async()=>object),loadUniverseMedia:vi.fn<UniverseBridge['loadUniverseMedia']>(),askUniverseGuide:vi.fn<UniverseBridge['askUniverseGuide']>(),cancelUniverseRequest:vi.fn<UniverseBridge['cancelUniverseRequest']>(async()=>{}),listUniverseExplorations:vi.fn<UniverseBridge['listUniverseExplorations']>(async()=>[]),saveUniverseExploration:vi.fn<UniverseBridge['saveUniverseExploration']>(async(record:UniverseExploration)=>record),deleteUniverseExploration:vi.fn<UniverseBridge['deleteUniverseExploration']>(async()=>{}),openUniverseSource:vi.fn<UniverseBridge['openUniverseSource']>(async()=>{})} satisfies UniverseBridge;}
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('native universe workspace',()=>{
 it('opens source-backed exploration without any AI or audio request',async()=>{
  const bridge=fixture();render(<UniverseWorkspace bridge={bridge}/>);
  await screen.findByRole('heading',{name:'Crab Pulsar'});
  expect(screen.getByText('0.033 s')).toBeTruthy();expect(screen.getByText('Measured')).toBeTruthy();
  expect(bridge.askUniverseGuide).not.toHaveBeenCalled();expect(bridge.loadUniverseMedia).not.toHaveBeenCalled();
 });
 it('searches aliases and gives an honest empty result',async()=>{
  render(<UniverseWorkspace bridge={fixture()}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'PSR B0531'}});
  expect(screen.getByRole('button',{name:/Crab Pulsar.*pulsar/i})).toBeTruthy();expect(screen.queryByRole('button',{name:/Vela Pulsar.*pulsar/i})).toBeNull();
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'unlisted galaxy'}});expect(screen.getByText(/No matching objects/)).toBeTruthy();
 });
 it('retains the current object after refresh fails and supports retry',async()=>{
  const bridge=fixture();bridge.getUniverseObject.mockRejectedValueOnce(new Error('Archive unavailable')).mockResolvedValueOnce(object);
  render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('alert');fireEvent.click(screen.getByRole('button',{name:'Retry object'}));await screen.findByRole('heading',{name:'Crab Pulsar'});
  bridge.getUniverseObject.mockRejectedValueOnce(new Error('Archive unavailable'));fireEvent.click(screen.getByRole('button',{name:'Refresh sources'}));await screen.findByRole('alert');
  expect(screen.getByRole('heading',{name:'Crab Pulsar'})).toBeTruthy();expect(screen.getByText('0.033 s')).toBeTruthy();
 });
 it('saves the exact source snapshot and note without creating a lesson',async()=>{
  const bridge=fixture();render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.change(screen.getByRole('textbox',{name:'Personal note'}),{target:{value:'Compare the beam angle.'}});fireEvent.click(screen.getByRole('button',{name:'Save view'}));
  await waitFor(()=>expect(bridge.saveUniverseExploration).toHaveBeenCalledOnce());expect(bridge.saveUniverseExploration.mock.calls[0][0]).toMatchObject({notes:'Compare the beam angle.',pinnedSnapshotIds:['crab-v1'],view:{objectId:'crab-pulsar',snapshotId:'crab-v1'}});
 });
 it('sends one explicit question and renders only the returned grounded answer',async()=>{
  const bridge=fixture();bridge.askUniverseGuide.mockImplementation(async input=>({ok:true,reply:{requestId:input.requestId,explorationId:input.explorationId,answer:'The beam sweeps past the observer.',sourceIds:['nasa'],directives:[]}}));
  render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.change(screen.getByRole('textbox',{name:'Ask the guide'}),{target:{value:'Why does it pulse?'}});fireEvent.click(screen.getByRole('button',{name:'Ask guide'}));
  await screen.findByText('The beam sweeps past the observer.');expect(bridge.askUniverseGuide).toHaveBeenCalledTimes(1);
 });
 it('cancels an in-flight guide and ignores its late answer when settings opens',async()=>{
  const bridge=fixture();let finish!:(value:Awaited<ReturnType<UniverseBridge['askUniverseGuide']>>)=>void;
  bridge.askUniverseGuide.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const {rerender}=render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.change(screen.getByRole('textbox',{name:'Ask the guide'}),{target:{value:'Why?'}});fireEvent.click(screen.getByRole('button',{name:'Ask guide'}));
  await waitFor(()=>expect(bridge.askUniverseGuide).toHaveBeenCalledOnce());const input=bridge.askUniverseGuide.mock.calls[0][0];
  rerender(<UniverseWorkspace bridge={bridge} active={false}/>);await act(async()=>finish({ok:true,reply:{...input,answer:'Late answer',sourceIds:['nasa'],directives:[]}}));
  expect(screen.queryByText('Late answer')).toBeNull();expect(bridge.cancelUniverseRequest).toHaveBeenCalledWith(input.requestId);
 });
 it('opens sources through the validated bridge and labels missing real audio',async()=>{
  const bridge=fixture();render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.click(screen.getByRole('button',{name:'Sources'}));fireEvent.click(screen.getByRole('button',{name:'Crab evidence'}));expect(bridge.openUniverseSource).toHaveBeenCalledWith({sourceId:'nasa',snapshotId:'crab-v1'});
  fireEvent.click(screen.getByRole('button',{name:'Sound'}));expect(screen.getByText(/No verified audio file/)).toBeTruthy();expect(screen.getByRole('button',{name:'Play synthetic pulse demo'})).toBeTruthy();
 });
});


describe('immutable saved views and request lifetimes',()=>{
 it('reopens the pinned snapshot and camera before offering any refresh',async()=>{
  const bridge=fixture();
  const restored:UniverseExploration={id:'saved-one',title:'My Crab view',createdAt:source.retrievedAt,updatedAt:source.retrievedAt,view:{objectId:'crab-pulsar',snapshotId:'crab-old',mode:'pulsar',camera:{position:[5,4,3],target:[0,1,0]},elapsedMs:1234,timeScale:.5,paused:true,layers:['axes']},notes:'An earlier snapshot.',pinnedSnapshotIds:['crab-old'],guideMessages:[]};
  bridge.listUniverseExplorations.mockResolvedValue([restored]);
  render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  bridge.getUniverseObject.mockResolvedValueOnce({...object,snapshotId:'crab-old',sources:[{...source,snapshotId:'crab-old'}]});
  fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Reopen My Crab view'}));
  await waitFor(()=>expect(bridge.getUniverseObject).toHaveBeenLastCalledWith(expect.objectContaining({objectId:'crab-pulsar',snapshotId:'crab-old'})));
  expect(bridge.getUniverseObject.mock.calls.at(-1)?.[0]).not.toHaveProperty('refresh');
  await waitFor(()=>expect((screen.getByRole('textbox',{name:'Personal note'}) as HTMLTextAreaElement).value).toBe('An earlier snapshot.'));
 });
 it('ignores an older selected-object response that arrives after a newer selection',async()=>{
  const bridge=fixture();let resolveOld!:(value:UniverseObject)=>void;
  bridge.getUniverseObject.mockImplementationOnce(()=>new Promise(resolve=>{resolveOld=resolve;}));
  const vela={...object,id:'vela-pulsar',name:'Vela Pulsar',snapshotId:'vela-v1',sources:[{...source,snapshotId:'vela-v1'}]};
  bridge.getUniverseObject.mockResolvedValueOnce(vela);
  render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('button',{name:/Vela Pulsar.*pulsar/i});fireEvent.click(screen.getByRole('button',{name:/Vela Pulsar.*pulsar/i}));
  await screen.findByRole('heading',{name:'Vela Pulsar'});await act(async()=>resolveOld(object));
  expect(screen.queryByRole('heading',{name:'Crab Pulsar'})).toBeNull();expect(bridge.cancelUniverseRequest).toHaveBeenCalled();
 });
 it('keeps failed guide text editable and never fabricates an offline answer',async()=>{
  const bridge=fixture();bridge.askUniverseGuide.mockResolvedValueOnce({ok:false,code:'configuration',message:'Connect a teaching provider in Settings.',recovery:'settings'});
  const onOpenSettings=vi.fn();render(<UniverseWorkspace bridge={bridge} onOpenSettings={onOpenSettings}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.change(screen.getByRole('textbox',{name:'Ask the guide'}),{target:{value:'What is its age?'}});fireEvent.click(screen.getByRole('button',{name:'Ask guide'}));
  await screen.findByRole('alert');expect((screen.getByRole('textbox',{name:'Ask the guide'}) as HTMLTextAreaElement).value).toBe('What is its age?');
  fireEvent.click(screen.getByRole('button',{name:'Open AI settings'}));expect(onOpenSettings).toHaveBeenCalledOnce();expect(bridge.askUniverseGuide).toHaveBeenCalledOnce();
 });
});






describe('explicit live archive lookup',()=>{
 it('searches NASA on request and restores the bundled catalog when search is cleared',async()=>{
  const bridge=fixture();render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Kepler'}});fireEvent.click(screen.getByRole('button',{name:'Search NASA catalog'}));
  await waitFor(()=>expect(bridge.getUniverseCatalog).toHaveBeenLastCalledWith(expect.objectContaining({refresh:true,query:'Kepler'})));
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:''}});expect(screen.getByRole('button',{name:/Crab Pulsar.*pulsar/i})).toBeTruthy();
 });
});


const savedView=():UniverseExploration=>({id:'saved-edit',title:'Beam study',createdAt:source.retrievedAt,updatedAt:source.retrievedAt,view:{objectId:object.id,snapshotId:object.snapshotId,mode:'pulsar',camera:{position:[5,4,3],target:[0,1,0]},elapsedMs:1234,timeScale:.5,paused:true,layers:['axes']},notes:'Keep this personal note.',pinnedSnapshotIds:[object.snapshotId],guideMessages:[]});
describe('saved view names and deletion',()=>{
 it('renames a saved view explicitly and preserves its note and exact camera snapshot',async()=>{
  const bridge=fixture(),saved=savedView();bridge.listUniverseExplorations.mockResolvedValue([saved]);render(<UniverseWorkspace bridge={bridge}/>);
  fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Rename saved view Beam study'}));
  const name=screen.getByRole('textbox',{name:'View name'});expect(name.getAttribute('maxlength')).toBe('200');fireEvent.change(name,{target:{value:'The magnetic beam'}});
  expect(bridge.saveUniverseExploration).not.toHaveBeenCalled();fireEvent.click(screen.getByRole('button',{name:'Save name'}));
  await screen.findByRole('button',{name:'Reopen The magnetic beam'});expect(bridge.saveUniverseExploration).toHaveBeenCalledExactlyOnceWith({...saved,title:'The magnetic beam',updatedAt:expect.any(String)});
 });
 it('keeps a failed rename editable and does not overwrite the saved record',async()=>{
  const bridge=fixture();bridge.listUniverseExplorations.mockResolvedValue([savedView()]);bridge.saveUniverseExploration.mockRejectedValueOnce(new Error('Disk unavailable'));
  render(<UniverseWorkspace bridge={bridge}/>);fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Rename saved view Beam study'}));
  fireEvent.change(screen.getByRole('textbox',{name:'View name'}),{target:{value:'New title'}});fireEvent.click(screen.getByRole('button',{name:'Save name'}));
  await screen.findByRole('alert');expect((screen.getByRole('textbox',{name:'View name'}) as HTMLInputElement).value).toBe('New title');expect(screen.getByRole('button',{name:'Reopen Beam study'})).toBeTruthy();
 });
 it('deletes only after an explicit confirmation and provides Cancel before data is removed',async()=>{
  const bridge=fixture();bridge.listUniverseExplorations.mockResolvedValue([savedView()]);render(<UniverseWorkspace bridge={bridge}/>);
  fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Delete saved view Beam study'}));expect(bridge.deleteUniverseExploration).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Cancel delete'}));expect(screen.queryByRole('button',{name:'Confirm delete'})).toBeNull();expect(bridge.deleteUniverseExploration).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Delete saved view Beam study'}));fireEvent.click(screen.getByRole('button',{name:'Confirm delete'}));
  await waitFor(()=>expect(screen.queryByRole('button',{name:'Reopen Beam study'})).toBeNull());expect(bridge.deleteUniverseExploration).toHaveBeenCalledExactlyOnceWith('saved-edit');expect(screen.getByText('Keep a place in the universe')).toBeTruthy();
 });
 it('retains the saved view and its confirmation controls when deletion fails',async()=>{
  const bridge=fixture();bridge.listUniverseExplorations.mockResolvedValue([savedView()]);bridge.deleteUniverseExploration.mockRejectedValueOnce(new Error('Delete failed'));
  render(<UniverseWorkspace bridge={bridge}/>);fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Delete saved view Beam study'}));fireEvent.click(screen.getByRole('button',{name:'Confirm delete'}));
  await screen.findByRole('alert');expect(screen.getByRole('button',{name:'Reopen Beam study'})).toBeTruthy();expect(screen.getByRole('button',{name:'Confirm delete'})).toBeTruthy();expect(screen.getByRole('button',{name:'Cancel delete'})).toBeTruthy();
 });
});

describe('exact viewport capture and pinned map catalogs',()=>{
 it('captures time between React updates and saves a paused exact view',async()=>{
  const bridge=fixture();viewportHarness.capture.mockImplementation(view=>({...view,elapsedMs:98765,paused:false}));render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.click(screen.getByRole('button',{name:'Save view'}));await waitFor(()=>expect(bridge.saveUniverseExploration).toHaveBeenCalledOnce());
  expect(bridge.saveUniverseExploration.mock.calls[0][0].view).toMatchObject({elapsedMs:98765,paused:true});
 });
 it('pins the catalog summaries and their snapshots when saving a map',async()=>{
  const bridge=fixture();viewportHarness.capture.mockImplementation(view=>({...view,mode:'map'}));render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.click(screen.getByRole('button',{name:'Save view'}));await waitFor(()=>expect(bridge.saveUniverseExploration).toHaveBeenCalledOnce());
  expect(bridge.saveUniverseExploration.mock.calls[0][0]).toMatchObject({catalog:catalog.objects,pinnedSnapshotIds:['crab-v1','vela-v1']});
 });
 it('restores the saved catalog and uses its object snapshots when selecting a map entry',async()=>{
  const bridge=fixture(),restored={...savedView(),title:'Old star map',view:{...savedView().view,mode:'map' as const,paused:false},catalog:catalog.objects.map(item=>item.id==='vela-pulsar'?{...item,name:'Vela saved catalog',snapshotId:'vela-old'}:item),pinnedSnapshotIds:['crab-v1','vela-old']};
  bridge.listUniverseExplorations.mockResolvedValue([restored]);render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Reopen Old star map'}));
  await screen.findByRole('button',{name:/Vela saved catalog/});expect(screen.getByLabelText('Universe visualization').getAttribute('data-paused')).toBe('true');
  fireEvent.change(screen.getByRole('searchbox'),{target:{value:'Vela'}});fireEvent.change(screen.getByRole('searchbox'),{target:{value:''}});
  fireEvent.click(screen.getByRole('button',{name:/Vela saved catalog/}));
  await waitFor(()=>expect(bridge.getUniverseObject).toHaveBeenLastCalledWith(expect.objectContaining({objectId:'vela-pulsar',snapshotId:'vela-old'})));
 });
});

describe('saved evidence bounds',()=>{
 it('rejects a save exceeding the snapshot limit without truncating saved evidence',async()=>{
  const bridge=fixture(),restored={...savedView(),pinnedSnapshotIds:['crab-v1',...Array.from({length:999},(_,index)=>`past-${index}`)]};bridge.listUniverseExplorations.mockResolvedValue([restored]);viewportHarness.capture.mockImplementation(view=>({...view,mode:'map'}));
  render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});fireEvent.click(screen.getByRole('button',{name:'Saved'}));fireEvent.click(await screen.findByRole('button',{name:'Reopen Beam study'}));await screen.findByRole('heading',{name:'Crab Pulsar'});
  fireEvent.click(screen.getByRole('button',{name:'Save view'}));await screen.findByText(/exceeds 1,000 source snapshots/);expect(bridge.saveUniverseExploration).not.toHaveBeenCalled();
 });
});
it('passes the loaded snapshot to the bottom learning action',async()=>{
 const onLearn=vi.fn(async()=>{});render(<UniverseWorkspace bridge={fixture()} onLearnInCanvasAtlas={onLearn}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
 expect(screen.getByText('Continue learning about Crab Pulsar')).toBeTruthy();fireEvent.click(screen.getByRole('button',{name:'Learn in Canvas Atlas'}));expect(onLearn).toHaveBeenCalledWith({objectId:'crab-pulsar',snapshotId:'crab-v1'});
});
it('retains the guide draft and offers retry without Settings for provenance failures',async()=>{
 const bridge=fixture();bridge.askUniverseGuide.mockResolvedValueOnce({ok:false,code:'provenance',message:'Could not verify.',recovery:'retry'});
 render(<UniverseWorkspace bridge={bridge} onOpenSettings={vi.fn()}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
 fireEvent.change(screen.getByRole('textbox',{name:'Ask the guide'}),{target:{value:'Why?'}});fireEvent.click(screen.getByRole('button',{name:'Ask guide'}));
 await screen.findByText('Could not verify.');expect((screen.getByRole('textbox',{name:'Ask the guide'}) as HTMLTextAreaElement).value).toBe('Why?');expect(screen.getByRole('button',{name:'Retry'})).toBeTruthy();expect(screen.queryByRole('button',{name:'Open AI settings'})).toBeNull();
});
it('disables the learning action while a different object is loading',async()=>{
 const bridge=fixture(),onLearn=vi.fn(async()=>{});let resolve!:(value:UniverseObject)=>void;
 render(<UniverseWorkspace bridge={bridge} onLearnInCanvasAtlas={onLearn}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
 bridge.getUniverseObject.mockImplementationOnce(()=>new Promise(done=>{resolve=done;}));fireEvent.click(screen.getByRole('button',{name:/Vela Pulsar.*pulsar/i}));
 expect((screen.getByRole('button',{name:'Learn in Canvas Atlas'}) as HTMLButtonElement).disabled).toBe(true);fireEvent.click(screen.getByRole('button',{name:'Learn in Canvas Atlas'}));expect(onLearn).not.toHaveBeenCalled();
 await act(async()=>resolve({...object,id:'vela-pulsar',name:'Vela Pulsar',snapshotId:'vela-v1',sources:[{...source,snapshotId:'vela-v1'}]}));
 fireEvent.click(screen.getByRole('button',{name:'Learn in Canvas Atlas'}));expect(onLearn).toHaveBeenCalledWith({objectId:'vela-pulsar',snapshotId:'vela-v1'});
});

it('keeps the guide draft when reloading the same pinned snapshot',async()=>{
 const bridge=fixture();bridge.askUniverseGuide.mockResolvedValueOnce({ok:false,code:'snapshot',message:'Snapshot unavailable.',recovery:'reload'});
 render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});
 fireEvent.change(screen.getByRole('textbox',{name:'Ask the guide'}),{target:{value:'Why does it pulse?'}});fireEvent.click(screen.getByRole('button',{name:'Ask guide'}));
 fireEvent.click(await screen.findByRole('button',{name:'Reload snapshot'}));await waitFor(()=>expect(bridge.getUniverseObject).toHaveBeenLastCalledWith(expect.objectContaining({objectId:object.id,snapshotId:object.snapshotId})));
 await waitFor(()=>expect((screen.getByRole('textbox',{name:'Ask the guide'}) as HTMLTextAreaElement).value).toBe('Why does it pulse?'));
});
it('retries a failed pinned snapshot reload without switching to latest',async()=>{
 const bridge=fixture();bridge.askUniverseGuide.mockResolvedValueOnce({ok:false,code:'snapshot',message:'Snapshot unavailable.',recovery:'reload'});
 render(<UniverseWorkspace bridge={bridge}/>);await screen.findByRole('heading',{name:'Crab Pulsar'});fireEvent.change(screen.getByRole('textbox',{name:'Ask the guide'}),{target:{value:'Why?'}});fireEvent.click(screen.getByRole('button',{name:'Ask guide'}));
 bridge.getUniverseObject.mockRejectedValueOnce(new Error('Unavailable'));fireEvent.click(await screen.findByRole('button',{name:'Reload snapshot'}));fireEvent.click(await screen.findByRole('button',{name:'Retry object'}));
 await waitFor(()=>expect(bridge.getUniverseObject).toHaveBeenLastCalledWith(expect.objectContaining({objectId:object.id,snapshotId:object.snapshotId})));
});
