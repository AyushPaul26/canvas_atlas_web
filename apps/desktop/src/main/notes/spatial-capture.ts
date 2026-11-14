import type {BrowserWindow} from 'electron';
import {randomUUID} from 'node:crypto';
import {join,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spatialSceneSchema,VISUAL_ASSET_LIMITS,type ApprovedVisualAsset,type SpatialScene} from '@living-canvas/protocol';
type Options={parent:BrowserWindow;rendererPath:string;loadAsset?:(assetId:string)=>Promise<ApprovedVisualAsset>;timeoutMs?:number};
type EncodedAsset=Omit<ApprovedVisualAsset,'bytes'>&{bytes:string};
const WIDTH=1280,HEIGHT=720,MAX_PNG_BYTES=3*1024*1024,MAX_ASSET_BYTES=4*VISUAL_ASSET_LIMITS.bytes;
const stopped=()=>new Error('The notes 3D capture service has closed. Reopen Canvas Atlas to try again.');
const unavailable=()=>new Error('The lesson’s 3D model image could not be created. Try generating notes again.');
const pngSignature=Buffer.from([137,80,78,71,13,10,26,10]);

/** Snapshots use the same bundled renderer and verified assets as the lesson.
 * Only the final immutable bitmap enters the script-free PDF renderer. */
export class NotesSpatialCapture{
  private disposed=false;
  private windows=new Set<BrowserWindow>();
  private jobs=new Set<AbortController>();
  private readonly onParentClosed=()=>this.dispose();
  constructor(private options:Options){options.parent.once('closed',this.onParentClosed);}
  private available(){if(this.disposed||this.options.parent.isDestroyed())throw stopped();}
  async capture(input:SpatialScene,externalSignal:AbortSignal):Promise<string>{
    this.available();externalSignal.throwIfAborted();
    const scene=spatialSceneSchema.parse(input);if(!scene.nodes.length)throw unavailable();
    const controller=new AbortController(),signal=AbortSignal.any([externalSignal,controller.signal]);this.jobs.add(controller);
    let window:BrowserWindow|undefined;
    const ended=()=>controller.abort(stopped()),crashed=()=>controller.abort(unavailable());
    const timer=setTimeout(()=>controller.abort(new Error('Creating the notes 3D model image timed out. Try generating notes again.')),this.options.timeoutMs??30000);
    let rejectAbort!:(error:unknown)=>void;
    const abort=()=>rejectAbort(signal.reason);
    const aborted=new Promise<never>((_resolve,reject)=>{rejectAbort=reject;signal.addEventListener('abort',abort,{once:true});});
    const work=async()=>{
      signal.throwIfAborted();
      const assets:Record<string,EncodedAsset>=Object.create(null);let bytes=0;
      for(const node of scene.nodes){
        if(node.kind!=='curated'||assets[node.assetId])continue;
        if(!this.options.loadAsset)throw unavailable();
        const asset=await this.options.loadAsset(node.assetId);signal.throwIfAborted();
        if(!(asset.bytes instanceof Uint8Array)||!asset.bytes.byteLength||asset.bytes.byteLength>VISUAL_ASSET_LIMITS.bytes||(bytes+=asset.bytes.byteLength)>MAX_ASSET_BYTES)throw unavailable();
        assets[node.assetId]={...asset,bytes:Buffer.from(asset.bytes).toString('base64')};
      }
      const {BrowserWindow,session}=await import('electron');signal.throwIfAborted();this.available();
      const root=resolve(this.options.rendererPath),entry=join(root,'notes-spatial.html'),assetRoot=join(root,'assets')+sep;
      const allowed=(url:string)=>{try{const parsed=new URL(url);if(parsed.protocol==='blob:')return true;if(parsed.protocol!=='file:')return false;const path=resolve(fileURLToPath(parsed));return path===entry||path.startsWith(assetRoot);}catch{return false;}};
      const partition=session.fromPartition(`notes-spatial-${randomUUID()}`,{cache:false});
      partition.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));partition.setPermissionCheckHandler(()=>false);
      partition.webRequest.onBeforeRequest((details,callback)=>callback({cancel:!allowed(details.url)}));
      window=new BrowserWindow({parent:this.options.parent,show:false,width:WIDTH,height:HEIGHT,useContentSize:true,backgroundColor:'#F5F7FA',autoHideMenuBar:true,webPreferences:{session:partition,sandbox:true,contextIsolation:true,nodeIntegration:false,nodeIntegrationInWorker:false,webviewTag:false,webSecurity:true,allowRunningInsecureContent:false,backgroundThrottling:false}});
      this.windows.add(window);window.once('closed',ended);window.webContents.once('render-process-gone',crashed);
      window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      window.webContents.on('will-navigate',event=>event.preventDefault());window.webContents.on('will-redirect',event=>event.preventDefault());window.webContents.on('will-attach-webview',event=>event.preventDefault());
      await window.loadFile(entry);signal.throwIfAborted();
      // JSON is data in a fixed local function call, never model-authored code.
      await window.webContents.executeJavaScript(`window.renderNotesSpatial(${JSON.stringify({scene,assets})})`);signal.throwIfAborted();
      const image=await window.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true});signal.throwIfAborted();
      if(image.isEmpty())throw unavailable();
      const png=image.resize({width:WIDTH,height:HEIGHT,quality:'best'}).toPNG();
      if(png.length<=pngSignature.length||png.length>MAX_PNG_BYTES||!png.subarray(0,8).equals(pngSignature))throw unavailable();
      return `data:image/png;base64,${png.toString('base64')}`;
    };
    try{return await Promise.race([work(),aborted]);}
    catch{if(signal.aborted)throw signal.reason;/* No raw renderer/path details cross the boundary. */throw unavailable();}
    finally{
      clearTimeout(timer);signal.removeEventListener('abort',abort);this.jobs.delete(controller);
      if(window){window.removeListener('closed',ended);window.webContents.removeListener('render-process-gone',crashed);this.windows.delete(window);if(!window.isDestroyed())window.destroy();}
    }
  }
  dispose(){if(this.disposed)return;this.disposed=true;this.options.parent.removeListener('closed',this.onParentClosed);for(const job of this.jobs)job.abort(stopped());for(const window of this.windows)if(!window.isDestroyed())window.destroy();this.windows.clear();}
}
