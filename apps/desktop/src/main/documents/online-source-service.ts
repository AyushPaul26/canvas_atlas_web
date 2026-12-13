import {createHash,randomUUID} from 'node:crypto';
import {mkdir,open,readdir,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {z} from 'zod';
import type {DocumentManifest} from '@living-canvas/protocol';
import {wikipediaSourceProvenanceSchema,sourceLicenseSchema,type WikipediaSourceProvenance} from './source-provenance';

const ORIGIN='https://en.wikipedia.org',ENDPOINT=`${ORIGIN}/w/api.php`,MAX_RESPONSE=2*1024*1024,MAX_TEXT=1024*1024;
const selectionSchema=z.object({provider:z.literal('wikipedia'),pageId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),revisionId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER)}).strict();
const hasControl=(text:string)=>Array.from(text).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127);
const searchSchema=z.object({query:z.string().trim().min(1).max(200).refine(s=>!s.includes('://')&&!hasControl(s),'Use a study topic, not a URL'),language:z.literal('en')}).strict();
export type OnlineSourceSelection=z.infer<typeof selectionSchema>;
export type OnlineSourceCandidate=OnlineSourceSelection&{title:string;url:string;license:z.infer<typeof sourceLicenseSchema>};
export type PreparedStudySource={name:string;text:string;sha256:string;provenance:WikipediaSourceProvenance};
type SourceFetch=(url:URL,init:RequestInit)=>Promise<Response>;
type Options={fetch?:SourceFetch;userAgent?:string;timeoutMs?:number;retryDelayMs?:number;cacheDirectory?:string;publish?:(source:PreparedStudySource,signal:AbortSignal)=>Promise<DocumentManifest>};
const hash=(text:string)=>createHash('sha256').update(text,'utf8').digest('hex');
const urlForRevision=(revisionId:number)=>`${ORIGIN}/w/index.php?oldid=${revisionId}`;
function object(value:unknown):Record<string,any>{if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Unexpected source response');return value as Record<string,any>;}
function plainLabel(value:unknown,maximum=250):string{if(typeof value!=='string'||!value.trim()||value.length>maximum||/[<>]/.test(value)||hasControl(value))throw Error('Invalid source metadata');return value.trim();}

/** Convert provider HTML to inert canonical text. No markup/URLs/images are retained or rendered.
 * Unsupported entities and malformed tags fail closed instead of guessing offsets. */
export function normalizeSourceHtml(html:string):string{
  if(typeof html!=='string'||Buffer.byteLength(html)>MAX_RESPONSE)throw Error('Source response is too large');
  const hidden=new Set(['script','style','head','title','template','noscript','svg','math','table','sup']),blocks=new Set(['p','div','section','h1','h2','h3','h4','h5','h6','ul','ol','li','dl','dt','dd','blockquote','pre']);
  const entities:Record<string,string>={amp:'&',lt:'<',gt:'>',quot:'"',apos:"'",nbsp:' ',thinsp:' ',ensp:' ',emsp:' ',ndash:'–',mdash:'—',minus:'−',times:'×',divide:'÷',hellip:'…',rsquo:'’',lsquo:'‘',rdquo:'”',ldquo:'“',middot:'·',bull:'•',deg:'°',copy:'©',reg:'®',trade:'™'};
  let result='',at=0;const suppressed:string[]=[];
  while(at<html.length){if(html.startsWith('<!--',at)){const end=html.indexOf('-->',at+4);if(end<0)throw Error('Malformed source HTML');at=end+3;continue;}
    if(html[at]==='<'){let end=at+1,quote='';for(;end<html.length;end++){const c=html[end];if(quote){if(c===quote)quote='';}else if(c==='"'||c==="'")quote=c;else if(c==='>')break;else if(c==='<')throw Error('Malformed source HTML');}if(end>=html.length)throw Error('Malformed source HTML');
      const token=html.slice(at,end+1),tag=token.match(/^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9:-]*)(?=[\s/>])/);if(!tag)throw Error('Malformed source HTML');const name=tag[2].toLowerCase(),closing=Boolean(tag[1]);
      if(hidden.has(name)){if(closing){if(suppressed.at(-1)===name)suppressed.pop();}else if(!token.endsWith('/>'))suppressed.push(name);}
      if(!suppressed.length){if(name==='br')result+='\n';else if(blocks.has(name))result+='\n\n';}at=end+1;continue;
    }
    const end=html.indexOf('<',at),text=html.slice(at,end<0?html.length:end);if(!suppressed.length)result+=text;at=end<0?html.length:end;
  }
  if(suppressed.length)throw Error('Malformed hidden source content');
  result=result.replace(/&(#x[a-f0-9]+|#[0-9]+|[a-zA-Z][a-zA-Z0-9]+);/g,(_all,entity:string)=>{if(entity.startsWith('#')){const n=entity[1].toLowerCase()==='x'?parseInt(entity.slice(2),16):Number(entity.slice(1));if(!Number.isSafeInteger(n)||n<=0||n>0x10ffff||(n>=0xd800&&n<=0xdfff))throw Error('Invalid source character');return String.fromCodePoint(n);}if(!(entity in entities))throw Error('Unsupported source character entity');return entities[entity];});
  result=Array.from(result.replace(/\r\n?/g,'\n')).filter(c=>c==='\n'||c==='\t'||!hasControl(c)).join('').replace(/[\t \u00a0]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  if(Buffer.byteLength(result)>MAX_TEXT)throw Error('Source text is too large');return result;
}
function pause(ms:number,signal:AbortSignal){return new Promise<void>((resolve,reject)=>{signal.throwIfAborted();const abort=()=>{clearTimeout(timer);reject(signal.reason??Error('Source request cancelled'));};const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);signal.addEventListener('abort',abort,{once:true});});}

/** All network access starts only after an explicit UI search/import invocation.
 * Inputs contain topic/page IDs, never URLs; redirects are forbidden. */
export class OnlineSourceService{
  private queue:Promise<unknown>=Promise.resolve();private readonly cache=new Map<string,PreparedStudySource>();
  private license?:z.infer<typeof sourceLicenseSchema>;
  constructor(private readonly options:Options={}){}
  private serial<T>(signal:AbortSignal,work:()=>Promise<T>):Promise<T>{
    signal.throwIfAborted();const task=this.queue.catch(()=>{}).then(()=>{signal.throwIfAborted();return work();});this.queue=task.catch(()=>{});
    return new Promise<T>((resolve,reject)=>{const abort=()=>reject(signal.reason??Error('Source request cancelled'));signal.addEventListener('abort',abort,{once:true});void task.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));});
  }
  private async request(params:Record<string,string>,signal:AbortSignal):Promise<Record<string,any>>{
    const url=new URL(ENDPOINT);url.search=new URLSearchParams({format:'json',formatversion:'2',maxlag:'5',...params}).toString();
    for(let attempt=0;attempt<3;attempt++){
      signal.throwIfAborted();const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined,abort:(()=>void)|undefined;
      const timeout=new Promise<never>((_resolve,reject)=>{abort=()=>{controller.abort();reject(signal.reason??Error('Source request cancelled'));};signal.addEventListener('abort',abort,{once:true});timer=setTimeout(()=>{controller.abort();reject(Error('Source request timed out'));},Math.min(30000,Math.max(1,this.options.timeoutMs??10000)));});
      try{
        const perform=async()=>{const response=await (this.options.fetch??fetch)(url,{signal:controller.signal,redirect:'error',credentials:'omit',headers:{'User-Agent':this.options.userAgent??'CanvasAtlas/0.8.5 (optional local study-source import; https://www.mediawiki.org/wiki/API:Etiquette)','Accept':'application/json'}});
          if(response.status===429||response.status===503){await response.body?.cancel();return {retry:true};}if(!response.ok||response.redirected||(response.url&&new URL(response.url).origin!==ORIGIN))throw Error(`Source provider unavailable (${response.status})`);
          if(Number(response.headers.get('Content-Length')??0)>MAX_RESPONSE){await response.body?.cancel();throw Error('Source response is too large');}
          const reader=response.body?.getReader();if(!reader)throw Error('Empty source response');const chunks:Uint8Array[]=[];let length=0;
          try{while(true){controller.signal.throwIfAborted();const next=await reader.read();if(next.done)break;length+=next.value.byteLength;if(length>MAX_RESPONSE)throw Error('Source response is too large');chunks.push(next.value);}}catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
          const all=Buffer.concat(chunks);const value=object(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(all)));if(value.error){if(['maxlag','ratelimited'].includes(value.error.code))return {retry:true};throw Error('Source provider rejected the request');}return {value};};
        const result=await Promise.race([perform(),timeout]);signal.throwIfAborted();if(result.value)return result.value;if(attempt===2)throw Error('Source provider is rate limited; try again later');
      }finally{if(timer)clearTimeout(timer);if(abort)signal.removeEventListener('abort',abort);}
      await pause(Math.min(5000,(this.options.retryDelayMs??500)*2**attempt),signal);
    }throw Error('Source request failed');
  }
  private readLicense(value:unknown){const rights=object(value);this.license=sourceLicenseSchema.parse({name:plainLabel(rights.text,200),url:rights.url});return this.license;}
  async searchStudySources(input:{query:string;language:string},signal:AbortSignal):Promise<OnlineSourceCandidate[]>{
    const search=searchSchema.parse(input);return this.serial(signal,async()=>{const result=await this.request({action:'query',generator:'search',gsrsearch:search.query,gsrnamespace:'0',gsrlimit:'5',prop:'info|revisions',rvprop:'ids',meta:'siteinfo',siprop:'rightsinfo'},signal),query=object(result.query);let license;try{license=this.readLicense(query.rightsinfo);}catch{throw Error('Source license is unavailable or unsupported');}
      const pages=query.pages??[];if(!Array.isArray(pages)||pages.length>5)throw Error('Invalid source search results');return pages.map(raw=>{const page=object(raw),revision=object(page.revisions?.[0]),selection=selectionSchema.parse({provider:'wikipedia',pageId:page.pageid,revisionId:revision.revid});return {...selection,title:plainLabel(page.title),url:urlForRevision(selection.revisionId),license};});});
  }
  async prepareStudySource(input:OnlineSourceSelection,signal:AbortSignal):Promise<PreparedStudySource>{
    const selection=selectionSchema.parse(input);return this.serial(signal,async()=>{const key=`wikipedia-${selection.pageId}-${selection.revisionId}`;const cached=await this.readCache(key,selection);signal.throwIfAborted();if(cached)return structuredClone(cached);
      if(!this.license){const result=await this.request({action:'query',meta:'siteinfo',siprop:'rightsinfo'},signal);try{this.readLicense(object(result.query).rightsinfo);}catch{throw Error('Source license is unavailable or unsupported');}}
      const result=await this.request({action:'parse',oldid:String(selection.revisionId),prop:'text',disablelimitreport:'1',disableeditsection:'1',disablestylededuplication:'1'},signal),parsed=object(result.parse);
      if(parsed.pageid!==selection.pageId||parsed.revid!==selection.revisionId)throw Error('Source revision changed or does not match the selected page');
      const title=plainLabel(parsed.title),text=normalizeSourceHtml(typeof parsed.text==='string'?parsed.text:object(parsed.text)['*']);if(!text)throw Error('No readable source text is available');const sha256=hash(text);
      const provenance=wikipediaSourceProvenanceSchema.parse({version:1,...selection,language:'en',title,url:urlForRevision(selection.revisionId),license:this.license,retrievedAt:new Date().toISOString(),normalization:'mediawiki-plain-v1',normalizedSha256:sha256,attribution:`${title}, Wikipedia contributors, revision ${selection.revisionId}. See the revision history for authors.`,modifications:'HTML removed; whitespace normalized. Figures, tables, equations and references may be omitted.'});
      const value={name:`${title.replace(/[<>:"/\\|?*]/g,'-').slice(0,240)}.txt`,text,sha256,provenance};signal.throwIfAborted();await this.writeCache(key,value);signal.throwIfAborted();return value;});
  }
  async importStudySource(input:OnlineSourceSelection,signal:AbortSignal):Promise<DocumentManifest>{if(!this.options.publish)throw Error('Online source publication is unavailable');const source=await this.prepareStudySource(input,signal);signal.throwIfAborted();return this.options.publish(source,signal);}
  private validateCached(value:unknown,selection:OnlineSourceSelection):PreparedStudySource{
    const entry=z.object({name:z.string().min(1).max(250),text:z.string().min(1).max(MAX_TEXT),sha256:z.string().regex(/^[a-f0-9]{64}$/),provenance:wikipediaSourceProvenanceSchema}).strict().parse(value);if(Buffer.byteLength(entry.text)>MAX_TEXT||entry.sha256!==hash(entry.text)||entry.sha256!==entry.provenance.normalizedSha256||entry.provenance.pageId!==selection.pageId||entry.provenance.revisionId!==selection.revisionId)throw Error('Invalid cached source integrity');return entry;
  }
  private async readCache(key:string,selection:OnlineSourceSelection){const memory=this.cache.get(key);if(memory)return this.validateCached(memory,selection);if(!this.options.cacheDirectory)return;
    let file;try{file=await open(join(this.options.cacheDirectory,`${key}.json`),'r');const info=await file.stat();if(!info.isFile()||info.size>MAX_RESPONSE)throw Error('Invalid cached source size');const entry=this.validateCached(JSON.parse(await file.readFile('utf8')),selection);this.remember(key,entry);return entry;}catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}finally{await file?.close();}
  }
  private remember(key:string,value:PreparedStudySource){this.cache.delete(key);this.cache.set(key,structuredClone(value));if(this.cache.size>64)this.cache.delete(this.cache.keys().next().value!);}
  private async writeCache(key:string,value:PreparedStudySource){if(this.options.cacheDirectory){const root=this.options.cacheDirectory;await mkdir(root,{recursive:true,mode:0o700});const temporary=join(root,`.${key}-${randomUUID()}.tmp`);try{const file=await open(temporary,'wx',0o600);try{await file.writeFile(JSON.stringify(value));await file.sync();}finally{await file.close();}await rename(temporary,join(root,`${key}.json`));}finally{await rm(temporary,{force:true});}
      const files=(await readdir(root)).filter(name=>/^wikipedia-\d+-\d+\.json$/.test(name));if(files.length>64){const dated=await Promise.all(files.map(async name=>({name,time:(await stat(join(root,name))).mtimeMs})));dated.sort((a,b)=>b.time-a.time);for(const entry of dated.slice(64))await rm(join(root,entry.name),{force:true});}}
    this.remember(key,value);
  }
}
