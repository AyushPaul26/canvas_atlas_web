import {mkdir,readFile,rename,writeFile,stat,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {universeExplorationSchema,universeObjectSchema,type UniverseExploration,type UniverseObject} from '@living-canvas/protocol';
import {z} from 'zod';
export const universeHash=(value:string|Uint8Array)=>createHash('sha256').update(value).digest('hex');

/** An independent transactional file store: it never opens or migrates the lessons database. */
export class UniverseStore {
 private queue:Promise<unknown>=Promise.resolve();
 constructor(readonly directory:string){}
 private path(kind:string,id:string){return join(this.directory,`${kind}-${universeHash(id)}.json`);}
 private async read(path:string,max=16*1024*1024):Promise<unknown|null>{
  try{if((await stat(path)).size>max)throw new Error('Universe cache exceeds size limit');return JSON.parse(await readFile(path,'utf8'));}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw new Error('Saved universe data is unreadable; the existing file has been preserved',{cause:error});}
 }
 private async atomic(path:string,data:unknown){await mkdir(this.directory,{recursive:true});const temp=path+'.'+randomUUID()+'.tmp';await writeFile(temp,JSON.stringify(data),'utf8');await rename(temp,path);}
 private transaction<T>(run:()=>Promise<T>):Promise<T>{const result=this.queue.then(run,run);this.queue=result.catch(()=>{});return result;}
 async putObject(object:UniverseObject,promote=true):Promise<void>{await this.transaction(async()=>{
  const valid=universeObjectSchema.parse(object);const path=this.path('snapshot',valid.snapshotId);const existing=await this.read(path);
  if(existing){if(universeHash(JSON.stringify(existing))!==universeHash(JSON.stringify(valid)))throw new Error('Immutable universe snapshot conflict');}
  else await this.atomic(path,valid);
  if(promote)await this.atomic(this.path('latest',valid.id),{snapshotId:valid.snapshotId});
 });}
 async getObject(snapshotId:string):Promise<UniverseObject|null>{const value=await this.read(this.path('snapshot',snapshotId));return value?universeObjectSchema.parse(value):null;}
 async getLatest(objectId:string):Promise<UniverseObject|null>{const latest=await this.read(this.path('latest',objectId));if(!latest)return null;return this.getObject(z.object({snapshotId:z.string()}).strict().parse(latest).snapshotId);}
 async listObjects():Promise<UniverseObject[]>{
  let files:string[];try{files=await readdir(this.directory)}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return [];throw error;}
  const objects:UniverseObject[]=[];for(const file of files.filter(v=>/^latest-[a-f0-9]{64}\.json$/.test(v)).slice(0,1000)){try{const latest=z.object({snapshotId:z.string()}).strict().parse(await this.read(join(this.directory,file)));const object=await this.getObject(latest.snapshotId);if(object)objects.push(object);}catch{/* A corrupt update must not hide the preserved bundled catalog. */}}
  return objects;
 }
 async putMediaOrigin(id:string,url:string):Promise<void>{await this.atomic(this.path('origin',id),{url});}
 async getMediaOrigin(id:string):Promise<string|null>{const value=await this.read(this.path('origin',id),4096);return value?z.object({url:z.string().url().max(2000)}).strict().parse(value).url:null;}
 async putCursor(id:string,data:{host:string;planet:string;query:string}):Promise<void>{await this.atomic(this.path('cursor',id),data);}
 async getCursor(id:string):Promise<{host:string;planet:string;query:string}|null>{const value=await this.read(this.path('cursor',id),4096);return value?z.object({host:z.string().max(200),planet:z.string().max(200),query:z.string().max(200)}).strict().parse(value):null;}
 async listSaved():Promise<UniverseExploration[]>{const value=await this.read(join(this.directory,'explorations.json'),8*1024*1024);return value?z.array(universeExplorationSchema).max(200).parse(value):[];}
 async save(record:UniverseExploration):Promise<UniverseExploration>{return this.transaction(async()=>{const valid=universeExplorationSchema.parse(record);const saved=await this.listSaved();const index=saved.findIndex(v=>v.id===valid.id);if(index>=0)saved[index]=valid;else {if(saved.length>=200)throw new Error('Maximum saved explorations reached');saved.push(valid);}if(Buffer.byteLength(JSON.stringify(saved),'utf8')>8*1024*1024)throw new Error('Saved explorations storage quota exceeded; existing records were preserved');await this.atomic(join(this.directory,'explorations.json'),saved);return structuredClone(valid);});}
 async delete(id:string):Promise<void>{await this.transaction(async()=>{const saved=await this.listSaved();await this.atomic(join(this.directory,'explorations.json'),saved.filter(v=>v.id!==id));});}
 async readMedia(id:string):Promise<Uint8Array|null>{const file=join(this.directory,'media-'+universeHash(id));try{if((await stat(file)).size>32*1024*1024)throw new Error('Cached media exceeds limit');const bytes=new Uint8Array(await readFile(file));const digest=await this.read(this.path('media-hash',id),1000);if(!digest||z.object({sha256:z.string()}).strict().parse(digest).sha256!==universeHash(bytes))throw new Error('Cached media checksum failed');return bytes;}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return null;throw error;}}
 async putMedia(id:string,bytes:Uint8Array):Promise<void>{await mkdir(this.directory,{recursive:true});const target=join(this.directory,'media-'+universeHash(id));const temp=target+'.'+randomUUID()+'.tmp';await writeFile(temp,bytes);await rename(temp,target);await this.atomic(this.path('media-hash',id),{sha256:universeHash(bytes)});}
}
