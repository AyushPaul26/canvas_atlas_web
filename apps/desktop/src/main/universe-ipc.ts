import {ipcMain,type BrowserWindow,type IpcMainInvokeEvent} from 'electron';
import {z} from 'zod';
import {universeCatalogRequestSchema,universeObjectRequestSchema,universeMediaRequestSchema,universeGuideRequestSchema,universeSourceRequestSchema,universeExplorationSchema,universeIdSchema,universeCatalogPageSchema,universeObjectSchema,universeMediaBytesSchema,universeGuideReplySchema,universeSourceSchema} from '@living-canvas/protocol';
import {toUniverseGuideFailure} from './universe/universe-guide-errors';
import type {UniverseService} from './universe/universe-service';

type Options={window:BrowserWindow;service:UniverseService;openExternal(url:string):Promise<unknown>};
/** Feature-local registration retains the same main-frame trust boundary as lesson IPC. */
export function registerUniverseIpc({window,service,openExternal}:Options){
  let disposed=false;
  const handlers:Record<string,(value:unknown)=>unknown>={
    getUniverseCatalog:async value=>universeCatalogPageSchema.parse(await service.getCatalog(universeCatalogRequestSchema.parse(value??{}))),
    getUniverseObject:async value=>universeObjectSchema.parse(await service.getObject(universeObjectRequestSchema.parse(value))),
    loadUniverseMedia:async value=>universeMediaBytesSchema.parse(await service.loadMedia(universeMediaRequestSchema.parse(value))),
    askUniverseGuide:async value=>{const input=universeGuideRequestSchema.parse(value);try{return {ok:true,reply:universeGuideReplySchema.parse(await service.askGuide(input))};}catch(error){return toUniverseGuideFailure(error);}},
    cancelUniverseRequest:value=>service.cancel(universeIdSchema.parse(value)),
    listUniverseExplorations:async()=>z.array(universeExplorationSchema).max(200).parse(await service.listSaved()),
    saveUniverseExploration:async value=>universeExplorationSchema.parse(await service.saveView(universeExplorationSchema.parse(value))),
    deleteUniverseExploration:value=>service.deleteSaved(universeIdSchema.parse(value)),
    openUniverseSource:async value=>{
      const source=universeSourceSchema.parse(await service.getSource(universeSourceRequestSchema.parse(value)));
      const url=new URL(source.canonicalUrl);
      if(url.protocol!=='https:'||url.username||url.password)throw Error('This source link is unavailable.');
      await openExternal(url.toString());
    },
  };
  for(const [name,handler] of Object.entries(handlers))ipcMain.handle(`lc:${name}`,async(event:IpcMainInvokeEvent,value:unknown)=>{
    if(disposed||window.isDestroyed())throw Error('Canvas Atlas is closing.');
    if(event.sender!==window.webContents||event.senderFrame!==window.webContents.mainFrame)throw Error('Untrusted desktop request.');
    return handler(value);
  });
  return {dispose(){if(disposed)return;disposed=true;service.cancelAll();for(const name of Object.keys(handlers))ipcMain.removeHandler(`lc:${name}`);}};
}
