import {beforeEach,describe,expect,it,vi} from 'vitest';
const state=vi.hoisted(()=>({handlers:new Map<string,(event:any,value?:unknown)=>Promise<unknown>>()}));
vi.mock('electron',()=>({ipcMain:{handle:(name:string,handler:any)=>state.handlers.set(name,handler),removeHandler:(name:string)=>state.handlers.delete(name)}}));
import {registerUniverseIpc} from '../../apps/desktop/src/main/universe-ipc';
beforeEach(()=>state.handlers.clear());
function setup(){
  const frame={},window={webContents:{mainFrame:frame},isDestroyed:()=>false};
  const service={getCatalog:vi.fn(async()=>({objects:[],nextCursor:null,datasetVersion:'test',checkedAt:'2026-11-14T00:00:00Z',warning:null})),getObject:vi.fn(),loadMedia:vi.fn(),askGuide:vi.fn(),listSaved:vi.fn(async()=>[]),saveView:vi.fn(),deleteSaved:vi.fn(),getSource:vi.fn(),cancel:vi.fn(),cancelAll:vi.fn()};
  const openExternal=vi.fn(async()=>{});const router=registerUniverseIpc({window,service,openExternal} as any);
  return {event:{sender:window.webContents,senderFrame:frame},service,openExternal,router};
}
describe('universe IPC trust boundary',()=>{
  it('allows public catalog access without a teaching provider',async()=>{const {event,service}=setup();await expect(state.handlers.get('lc:getUniverseCatalog')!(event,{})).resolves.toMatchObject({objects:[]});expect(service.getCatalog).toHaveBeenCalledWith({});});
  it('rejects other windows, child frames and arbitrary URL inputs before service access',async()=>{const {event,service}=setup();await expect(state.handlers.get('lc:getUniverseCatalog')!({...event,senderFrame:{}},{})).rejects.toThrow(/Untrusted/);await expect(state.handlers.get('lc:getUniverseObject')!(event,{objectId:'crab',url:'http://localhost'})).rejects.toThrow();expect(service.getCatalog).not.toHaveBeenCalled();expect(service.getObject).not.toHaveBeenCalled();});
  it('cancels by validated request ID and removes handlers on disposal',async()=>{const {event,service,router}=setup();await state.handlers.get('lc:cancelUniverseRequest')!(event,'universe:one');expect(service.cancel).toHaveBeenCalledWith('universe:one');router.dispose();expect(state.handlers.size).toBe(0);expect(service.cancelAll).toHaveBeenCalled();});
  it('never opens an arbitrary renderer-supplied source address',async()=>{const {event,openExternal}=setup();await expect(state.handlers.get('lc:openUniverseSource')!(event,{sourceId:'source',snapshotId:'version',url:'https://evil.test'})).rejects.toThrow();expect(openExternal).not.toHaveBeenCalled();});
});
it('serializes safe typed guide failures after checking request and sender',async()=>{
 const {event,service}=setup();const {UniverseGuideError}=await import('../../apps/desktop/src/main/universe/universe-guide-errors');
 const input={explorationId:'e',objectId:'o',snapshotId:'s',question:'Why?',requestId:'r'};
 service.askGuide.mockRejectedValue(new UniverseGuideError('provenance','private remote detail'));
 const result=JSON.parse(JSON.stringify(await state.handlers.get('lc:askUniverseGuide')!(event,input)));
 expect(result).toMatchObject({ok:false,code:'provenance',recovery:'retry'});expect(JSON.stringify(result)).not.toContain('private remote detail');
 await expect(state.handlers.get('lc:askUniverseGuide')!({...event,senderFrame:{}},input)).rejects.toThrow(/Untrusted/);
});
