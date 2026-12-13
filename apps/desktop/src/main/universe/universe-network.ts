import {UNIVERSE_LIMITS} from '@living-canvas/protocol';

const metadataHosts=new Set(['images-api.nasa.gov','exoplanetarchive.ipac.caltech.edu']);
const mediaHosts=new Set(['images-assets.nasa.gov','chandra.cfa.harvard.edu']);
export function trustedUniverseUrl(value:string,kind:'metadata'|'media'|'source'):URL{
 const u=new URL(value);const sourceHosts=new Set([...metadataHosts,...mediaHosts,'images.nasa.gov','science.nasa.gov','www.nasa.gov','github.com','chandra.harvard.edu','www.jpl.nasa.gov','heasarc.gsfc.nasa.gov']);
 if(u.protocol!=='https:'||u.username||u.password||u.port||!(kind==='metadata'?metadataHosts:kind==='media'?mediaHosts:sourceHosts).has(u.hostname))throw new Error('Untrusted astronomy URL origin');
 if(kind==='metadata'&&u.hostname==='exoplanetarchive.ipac.caltech.edu'&&u.pathname!=='/TAP/sync')throw new Error('Untrusted astronomy API path');
 if(kind==='metadata'&&u.hostname==='images-api.nasa.gov'&&u.pathname!=='/search')throw new Error('Untrusted media API path');
 return u;
}
export function abortError():Error{return new Error('Universe request cancelled');}
export function throwIfAborted(signal:AbortSignal):void{if(signal.aborted)throw abortError();}
export async function withSignal<T>(promise:Promise<T>,signal:AbortSignal):Promise<T>{
 throwIfAborted(signal);let listener:()=>void=()=>{};
 try{return await Promise.race([promise,new Promise<T>((_,reject)=>{listener=()=>reject(abortError());signal.addEventListener('abort',listener,{once:true});})]);}
 finally{signal.removeEventListener('abort',listener);}
}
async function delay(ms:number,signal:AbortSignal){let timer:ReturnType<typeof setTimeout>|undefined;try{await withSignal(new Promise<void>(r=>{timer=setTimeout(r,ms)}),signal)}finally{clearTimeout(timer)}}
export async function fetchUniverseBytes(fetcher:typeof fetch,url:string,kind:'metadata'|'media',maxBytes:number,signal:AbortSignal):Promise<{bytes:Uint8Array;mimeType:string}>{
 let target=trustedUniverseUrl(url,kind);let redirects=0;let attempt=0;
 for(;;){
  throwIfAborted(signal);
  const response=await withSignal(fetcher(target.toString(),{signal,redirect:'manual',headers:{accept:kind==='metadata'?'application/json':'image/jpeg,image/png,image/webp,audio/mpeg,audio/wav,audio/ogg'}}),signal);
  if(response.status>=300&&response.status<400){const location=response.headers.get('location');if(!location||++redirects>2)throw new Error('Invalid media redirect');const redirected=trustedUniverseUrl(new URL(location,target).href,kind);if(redirected.origin!==target.origin)throw new Error('Astronomy redirect changes origin');target=redirected;continue;}
  if((response.status===429||response.status===503||response.status===502)&&attempt++<2){const retry=response.headers.get('retry-after');const seconds=retry?Number(retry):NaN;const requested=Number.isFinite(seconds)?seconds*1000:retry?Date.parse(retry)-Date.now():150*attempt;await response.body?.cancel();await delay(Math.max(0,Math.min(UNIVERSE_LIMITS.deadlineMs,requested||150*attempt)),signal);continue;}
  if(!response.ok)throw new Error(`Astronomy source unavailable (${response.status})`);
  const mimeType=(response.headers.get('content-type')??'').split(';')[0].toLowerCase();
  if(kind==='metadata'&&mimeType!=='application/json')throw new Error('Astronomy metadata must be JSON');
  const length=response.headers.get('content-length');if(length&&Number(length)>maxBytes){await response.body?.cancel();throw new Error('Astronomy response exceeds size limit');}
  if(!response.body)throw new Error('Empty astronomy response');
  const reader=response.body.getReader();let total=0;const chunks:Uint8Array[]=[];
  try{for(;;){const {done,value}=await withSignal(reader.read(),signal);if(done)break;total+=value.byteLength;if(total>maxBytes)throw new Error('Astronomy response exceeds size limit');chunks.push(value);}}
  finally{await reader.cancel().catch(()=>{});}
  const bytes=new Uint8Array(total);let offset=0;for(const part of chunks){bytes.set(part,offset);offset+=part.byteLength;}
  return {bytes,mimeType};
 }
}
