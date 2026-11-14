import {EventEmitter} from 'node:events';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {resolve} from 'node:path';
import type {SpatialScene} from '@living-canvas/protocol';

const mocked=vi.hoisted(()=>({windows:[] as any[],partitions:[] as any[],load:undefined as undefined|(()=>Promise<void>),png:Buffer.from([137,80,78,71,13,10,26,10,1,2,3,4])}));
vi.mock('electron',async()=>{
  const {EventEmitter}=await import('node:events');
  class Window extends EventEmitter{
    destroyed=false;options:any;
    webContents=Object.assign(new EventEmitter(),{setWindowOpenHandler:vi.fn(),executeJavaScript:vi.fn(async()=>true),capturePage:vi.fn(async()=>({isEmpty:()=>false,resize:()=>({toPNG:()=>mocked.png})})),isDestroyed:()=>this.destroyed});
    constructor(options:any){super();this.options=options;mocked.windows.push(this);}
    loadFile=vi.fn(async()=>mocked.load?.());
    destroy=vi.fn(()=>{if(this.destroyed)return;this.destroyed=true;this.emit('closed');});isDestroyed=()=>this.destroyed;
  }
  return {BrowserWindow:Window,session:{fromPartition:vi.fn(()=>{const partition={setPermissionRequestHandler:vi.fn(),setPermissionCheckHandler:vi.fn(),webRequest:{onBeforeRequest:vi.fn()}};mocked.partitions.push(partition);return partition;})}};
});
import {NotesSpatialCapture} from '../../apps/desktop/src/main/notes/spatial-capture';
const scene=():SpatialScene=>({nodes:[{id:'leaf',kind:'sphere',position:[0,0,0],scale:[2,1,.2],material:'green',label:'Leaf'}],camera:{position:[0,0,5],target:[0,0,0]},fallbackDescription:'A leaf model.'});
const parent=()=>Object.assign(new EventEmitter(),{isDestroyed:()=>false});
beforeEach(()=>{mocked.windows=[];mocked.partitions=[];mocked.load=undefined;mocked.png=Buffer.from([137,80,78,71,13,10,26,10,1,2,3,4]);});
afterEach(()=>vi.useRealTimers());
describe('isolated printable 3D capture',()=>{
  it('captures a validated scene through the bundled renderer in a hidden sandbox and denies remote resources',async()=>{
    const service=new NotesSpatialCapture({parent:parent() as any,rendererPath:resolve('apps/desktop/out/renderer')});
    const image=await service.capture(scene(),new AbortController().signal);
    expect(image).toBe(`data:image/png;base64,${mocked.png.toString('base64')}`);
    const window=mocked.windows[0];expect(window.options).toMatchObject({show:false,width:1280,height:720,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false,webviewTag:false,backgroundThrottling:false}});
    expect(window.loadFile.mock.calls[0][0]).toMatch(/notes-spatial\.html$/);expect(window.webContents.executeJavaScript.mock.calls[0][0]).toContain('"label":"Leaf"');expect(window.destroyed).toBe(true);
    const block=mocked.partitions[0].webRequest.onBeforeRequest.mock.calls[0][0],callback=vi.fn();
    for(const url of ['https://evil.invalid/model.glb','file:///C:/private/secret.txt','file:///C:/other/notes-spatial.html']){block({url},callback);expect(callback).toHaveBeenLastCalledWith({cancel:true});}
    service.dispose();
  });
  it('refuses invalid scene data and missing curated assets rather than emitting incomplete anatomy',async()=>{
    const service=new NotesSpatialCapture({parent:parent() as any,rendererPath:resolve('renderer')});
    await expect(service.capture({...scene(),camera:{position:[NaN,0,0],target:[0,0,0]}},new AbortController().signal)).rejects.toThrow();expect(mocked.windows).toHaveLength(0);
    const curated:SpatialScene={...scene(),nodes:[{id:'model',kind:'curated',assetId:'leaf-model',position:[0,0,0],material:'neutral'}]};
    await expect(service.capture(curated,new AbortController().signal)).rejects.toThrow(/3D model/i);service.dispose();
  });
  it('cancels stalled loading and destroys the hidden window without touching the parent',async()=>{
    mocked.load=()=>new Promise(()=>{});const main=parent(),service=new NotesSpatialCapture({parent:main as any,rendererPath:resolve('renderer')}),controller=new AbortController();
    const pending=service.capture(scene(),controller.signal),check=expect(pending).rejects.toMatchObject({name:'AbortError'});
    await vi.waitFor(()=>expect(mocked.windows).toHaveLength(1));controller.abort();await check;expect(mocked.windows[0].destroyed).toBe(true);service.dispose();
  });
  it('bounds a stalled approved asset load before it can create a window',async()=>{
    vi.useFakeTimers();const service=new NotesSpatialCapture({parent:parent() as any,rendererPath:resolve('renderer'),timeoutMs:20,loadAsset:()=>new Promise(()=>{})});
    const curated:SpatialScene={...scene(),nodes:[{id:'model',kind:'curated',assetId:'leaf-model',position:[0,0,0],material:'neutral'}]};
    const pending=service.capture(curated,new AbortController().signal),check=expect(pending).rejects.toThrow(/timed out/i);await vi.advanceTimersByTimeAsync(21);await check;expect(mocked.windows).toHaveLength(0);service.dispose();
  });
  it('rejects invalid image output and stops future captures when the lesson window closes',async()=>{
    const main=parent(),service=new NotesSpatialCapture({parent:main as any,rendererPath:resolve('renderer')});mocked.png=Buffer.from('not PNG');
    await expect(service.capture(scene(),new AbortController().signal)).rejects.toThrow(/3D model/i);main.emit('closed');await expect(service.capture(scene(),new AbortController().signal)).rejects.toThrow(/closed/i);
  });
});
