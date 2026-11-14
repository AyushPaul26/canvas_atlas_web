import {beforeEach,describe,expect,it,vi} from 'vitest';
const mocked=vi.hoisted(()=>({handlers:new Map<string,(event:any,value?:any)=>Promise<any>>()}));
vi.mock('electron',()=>({ipcMain:{handle:(name:string,handler:any)=>mocked.handlers.set(name,handler),removeHandler:(name:string)=>mocked.handlers.delete(name)},dialog:{}}));
import {registerIpc} from '../../apps/desktop/src/main/ipc-router';
beforeEach(()=>mocked.handlers.clear());
function setup(extra:Record<string,unknown>={}){const frame={},window={webContents:{mainFrame:frame,send:vi.fn()},isDestroyed:()=>false},scope={providerId:'gemini',modelId:'fixture',credentialRevision:'fixture'};const teaching={ensureReady:async()=>scope,scope:()=>scope,identity:()=> 'fixture',select:vi.fn(async()=>{})};const router=registerIpc({window,store:{getPreference:()=>undefined},coordinator:{cancelAll:vi.fn()},auth:{status:()=>({})},provider:{},voice:{},models:{list:[]},runSimulation:vi.fn(),teaching,...extra} as any);return {event:{sender:window.webContents,senderFrame:frame},router};}
describe('source/asset IPC boundary',()=>{
  it('requires the trusted main frame and rejects URL fields and asset paths',async()=>{const searchStudySources=vi.fn(async()=>[]),loadApprovedVisualAsset=vi.fn(async()=>({bytes:new Uint8Array()})),{event}=setup({onlineSources:{searchStudySources},visualAssets:{loadApprovedVisualAsset}});
    await expect(mocked.handlers.get('lc:searchStudySources')!({...event,senderFrame:{}},{query:'leaf',language:'en',requestId:'one'})).rejects.toThrow(/Untrusted/);
    await expect(mocked.handlers.get('lc:importStudySource')!(event,{provider:'wikipedia',pageId:7,revisionId:11,requestId:'two',url:'https://evil.test'})).rejects.toThrow();await expect(mocked.handlers.get('lc:loadApprovedVisualAsset')!(event,'../leaf')).rejects.toThrow();expect(searchStudySources).not.toHaveBeenCalled();expect(loadApprovedVisualAsset).not.toHaveBeenCalled();
  });
  it('aborts active source requests on explicit cancellation and provider changes',async()=>{let active:AbortSignal|undefined;const searchStudySources=vi.fn(async(_input:unknown,signal:AbortSignal)=>{active=signal;return new Promise<never>((_resolve,reject)=>signal.addEventListener('abort',()=>reject(Error('cancelled')),{once:true}));});const {event}=setup({onlineSources:{searchStudySources}});
    const pending=mocked.handlers.get('lc:searchStudySources')!(event,{query:'leaf',language:'en',requestId:'one'}),rejected=expect(pending).rejects.toThrow(/cancel/i);await vi.waitFor(()=>expect(active).toBeDefined());await mocked.handlers.get('lc:cancelOnlineSourceRequest')!(event,'one');await rejected;expect(active?.aborted).toBe(true);
    active=undefined;const next=mocked.handlers.get('lc:searchStudySources')!(event,{query:'cell',language:'en',requestId:'two'}),nextRejected=expect(next).rejects.toThrow(/cancel/i);await vi.waitFor(()=>expect(active).toBeDefined());await mocked.handlers.get('lc:selectTeachingProvider')!(event,{providerId:'gemini'});await nextRejected;expect((active as AbortSignal|undefined)?.aborted).toBe(true);
  });
});
