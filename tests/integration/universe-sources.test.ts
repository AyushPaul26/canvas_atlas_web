import {afterEach,describe,expect,it} from 'vitest';
import {mkdtemp,rm,writeFile,readdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {UniverseService} from '../../apps/desktop/src/main/universe/universe-service';
const dirs:string[]=[];
async function service(options:Record<string,unknown>={}){const dataDirectory=await mkdtemp(join(tmpdir(),'universe-'));dirs.push(dataDirectory);return new UniverseService({dataDirectory,...options});}
afterEach(async()=>{await Promise.all(dirs.splice(0).map(p=>rm(p,{recursive:true,force:true})));});
describe('universe services',()=>{
 it('opens genuine bundled pulsars/system/candidate offline and persists pinned views',async()=>{
  const s=await service({fetch:async()=>{throw new Error('offline')}});
  const catalog=await s.getCatalog({});expect(catalog.objects.length).toBeGreaterThanOrEqual(5);
  expect(catalog.objects.find(v=>v.id==='trappist-1')?.investigationStatus).toBe('confirmed');
  const crab=await s.getObject({objectId:'crab-pulsar'});expect(crab.visual.rotationPeriodSeconds).toBeCloseTo(.033);expect(crab.sources[0].observedAt).toBeNull();
  const system=await s.getObject({objectId:'trappist-1'});expect(system.visual.planets).toHaveLength(7);
  const candidate=await s.getObject({objectId:'tic-71503196'});expect(candidate.investigation?.status).toBe('candidate');expect(candidate.investigation?.lightCurve?.x.length).toBeGreaterThan(100);expect(candidate.investigation?.foldedCurve?.x.length).toBeGreaterThan(20);
  const now=new Date().toISOString();const saved={id:'saved-1',title:'My Crab',createdAt:now,updatedAt:now,view:{objectId:crab.id,snapshotId:crab.snapshotId,mode:'pulsar' as const,camera:{position:[0,0,5] as [number,number,number],target:[0,0,0] as [number,number,number]},elapsedMs:0,timeScale:1,paused:true,layers:[]},notes:'A note',pinnedSnapshotIds:[crab.snapshotId],guideMessages:[]};
  await s.saveView(saved);const reopened=new UniverseService({dataDirectory:s.dataDirectory});expect((await reopened.listSaved())[0].notes).toBe('A note');expect((await reopened.getObject({objectId:crab.id,snapshotId:crab.snapshotId})).snapshotId).toBe(crab.snapshotId);await reopened.deleteSaved('saved-1');expect(await reopened.listSaved()).toEqual([]);
 });
 it('keeps bundled facts on failed refresh and forbids arbitrary IDs',async()=>{
  const s=await service({fetch:async()=>new Response('bad',{status:503})});const object=await s.getObject({objectId:'crab-pulsar',refresh:true});expect(object.cache?.status).toBe('stale');expect(object.cache?.warning).toContain('unavailable');await expect(s.getObject({objectId:'../secret'})).rejects.toThrow();
 });
 it('rejects redirected media and oversized metadata before accepting a snapshot',async()=>{
  const s=await service({fetch:async()=>new Response(null,{status:302,headers:{location:'http://127.0.0.1/secrets'}})});
  const crab=await s.getObject({objectId:'crab-pulsar'});await expect(s.loadMedia({mediaId:crab.media[0].id,snapshotId:crab.snapshotId,requestId:'media-1'})).rejects.toThrow(/origin|URL|redirect/i);
 });
 it('fetches a bounded real NASA catalog page without exposing raw URLs',async()=>{
  const seen:string[]=[];const s=await service({fetch:async(url:URL|string)=>{seen.push(String(url));return Response.json([{pl_name:'Test b',hostname:'Test',ra:0,dec:0,sy_dist:10,pl_orbper:2,pl_orbsmax:.05,pl_rade:1,pl_orbeccen:null,pl_orbincl:null,pl_tranmid:null}]);}});
  const page=await s.getCatalog({refresh:true,query:'Test b'});expect(seen[0]).toContain('exoplanetarchive.ipac.caltech.edu/TAP/sync');expect(page.objects.some(v=>v.name==='Test')).toBe(true);expect(page.objects.every(v=>!('url' in v))).toBe(true);expect(page.objects[0].investigationStatus).toBe('confirmed');
 });
 it('loads verified bundled sonification and observation offline and rejects tampering',async()=>{
  const s=await service({resourceDirectory:join(process.cwd(),'resources/universe'),fetch:async()=>{throw new Error('offline')}});const vela=await s.getObject({objectId:'vela-pulsar'});
  const audio=await s.loadMedia({mediaId:'vela-sonification',snapshotId:vela.snapshotId,requestId:'audio1'});expect(audio.bytes.byteLength).toBe(713061);expect(audio.media.sha256).toBe('dc2757d7ba28027b92a0441242004f906be51d3de7029fdc510850775c74f51c');
  const image=await s.loadMedia({mediaId:'vela-pulsar-observation',snapshotId:vela.snapshotId,requestId:'image1'});expect(image.bytes.byteLength).toBe(157523);
  const file=(await readdir(s.dataDirectory)).find(v=>/^media-[a-f0-9]{64}$/.test(v))!;await writeFile(join(s.dataDirectory,file),new Uint8Array([1,2,3]));
  const again=await s.loadMedia({mediaId:'vela-sonification',snapshotId:vela.snapshotId,requestId:'audio2'});expect(again.media.sha256).toBe(audio.media.sha256);
 });
 it('deduplicates refreshed NASA sources and resolves cached media after restart',async()=>{
  const jpeg=new Uint8Array([255,216,255,224,0,0]);let calls=0;
  const fetcher=async(url:URL|string)=>{calls++;return String(url).includes('images-api')?Response.json({collection:{items:[{data:[{nasa_id:'real-image',title:'Crab observation',date_created:'2020-01-01'}],links:[{href:'https://images-assets.nasa.gov/image/test/test.jpg',render:'image'}]}]}}):new Response(jpeg,{headers:{'content-type':'image/jpeg'}});};
  const s=await service({fetch:fetcher});const first=await s.getObject({objectId:'crab-pulsar',refresh:true});const second=await s.getObject({objectId:'crab-pulsar',refresh:true});expect(second.sources.length).toBe(first.sources.length);expect(second.media.length).toBe(first.media.length);expect(second.media.at(-1)?.observedAt).toBeNull();
  const restarted=new UniverseService({dataDirectory:s.dataDirectory,fetch:fetcher as typeof fetch});const bytes=await restarted.loadMedia({mediaId:second.media.at(-1)!.id,snapshotId:second.snapshotId,requestId:'image3'});expect(bytes.bytes).toEqual(jpeg);
  const offline=new UniverseService({dataDirectory:s.dataDirectory,fetch:async()=>{throw new Error('offline')}});expect((await offline.loadMedia({mediaId:second.media.at(-1)!.id,snapshotId:second.snapshotId,requestId:'image4'})).bytes).toEqual(jpeg);expect(calls).toBe(3);
 });
 it('caps metadata, rejects bad MIME and cancels stale refreshes',async()=>{
  const oversized=await service({fetch:async()=>new Response('{}',{headers:{'content-type':'application/json','content-length':String(3*1024*1024)}})});expect((await oversized.getCatalog({refresh:true})).warning).toContain('unavailable');
  const hanging=await service({fetch:async()=>new Promise(()=>{})});const request=hanging.getObject({objectId:'crab-pulsar',refresh:true,requestId:'switch'});await new Promise(r=>setTimeout(r,10));hanging.cancel('switch');await expect(request).rejects.toThrow(/cancel/i);
  const bad=await service({fetch:async()=>new Response('<html>oops</html>',{headers:{'content-type':'text/html'}})});expect((await bad.getObject({objectId:'crab-pulsar',refresh:true})).cache?.status).toBe('stale');
 });
 it('keeps immutable source versions when updates arrive and preserves corrupt saved files',async()=>{
  let version=0;const s=await service({fetch:async()=>Response.json([{pl_name:'Test b',hostname:'Test',pl_orbper:++version,pl_orbsmax:.05}])});const first=await s.getCatalog({refresh:true,query:'Test'});const old=await s.getObject({objectId:first.objects[0].id,snapshotId:first.objects[0].snapshotId});await s.getObject({objectId:old.id,refresh:true});expect((await s.getObject({objectId:old.id,snapshotId:old.snapshotId})).visual.planets[0].periodDays).toBe(1);
  await writeFile(join(s.dataDirectory,'explorations.json'),'{broken');await expect(s.listSaved()).rejects.toThrow(/preserved/);
 });
 it('paginates with a validated persisted cursor, without unsupported SQL OFFSET',async()=>{
  const urls:string[]=[];const rows=Array.from({length:100},(_,i)=>({pl_name:'Host '+String(i).padStart(3,'0'),hostname:'Host '+String(i).padStart(3,'0'),pl_orbper:1,pl_orbsmax:.01}));const s=await service({fetch:async(url:URL|string)=>{urls.push(String(url));return Response.json(urls.length===1?rows:[]);}});const first=await s.getCatalog({refresh:true});expect(first.objects).toHaveLength(100);expect(first.objects.some(v=>v.name==='Host 099')).toBe(true);expect(first.nextCursor).toMatch(/^cursor:/);await s.getCatalog({cursor:first.nextCursor!});const query=new URL(urls[1]).searchParams.get('query')!;expect(query).toContain("pl_name > 'Host 099'");expect(query.toLowerCase()).not.toContain('offset');
 });
 it('saving an old source view preserves the latest source pointer and enforces a readable saved limit',async()=>{
  let version=0;const s=await service({fetch:async()=>Response.json([{pl_name:'Test b',hostname:'Test',pl_orbper:++version,pl_orbsmax:.05}])});const catalog=await s.getCatalog({query:'Test',refresh:true});const old=await s.getObject({objectId:catalog.objects[0].id});const fresh=await s.getObject({objectId:old.id,refresh:true});const now=new Date().toISOString();
  const record={id:'note1',title:'Pinned old view',createdAt:now,updatedAt:now,view:{objectId:old.id,snapshotId:old.snapshotId,mode:'system' as const,camera:{position:[0,0,5] as [number,number,number],target:[0,0,0] as [number,number,number]},elapsedMs:0,timeScale:1,paused:true,layers:[]},notes:'old evidence',pinnedSnapshotIds:[old.snapshotId],guideMessages:[]};await s.saveView(record);expect((await s.getObject({objectId:old.id})).snapshotId).toBe(fresh.snapshotId);
  await writeFile(join(s.dataDirectory,'explorations.json'),JSON.stringify(Array.from({length:200},(_,i)=>({...record,id:'record-'+i}))));await expect(s.saveView({...record,id:'overflow'})).rejects.toThrow(/Maximum/);expect(await s.listSaved()).toHaveLength(200);
  const messages=Array.from({length:100},(_,i)=>({requestId:'r'+i,explorationId:'note1',answer:'x'.repeat(12000),sourceIds:[],directives:[]}));
  const nearQuota=Array.from({length:200},(_,i)=>({...record,id:'record-'+i,notes:'n'.repeat(20000),guideMessages:i<3?messages:[]}));await writeFile(join(s.dataDirectory,'explorations.json'),JSON.stringify(nearQuota));await expect(s.saveView({...record,id:'record-4',notes:'n'.repeat(20000),guideMessages:messages})).rejects.toThrow(/quota/);expect((await s.listSaved()).find(v=>v.id==='record-4')?.guideMessages).toEqual([]);
 });
 it('pins the entire map catalog, reproduces it after restart and rejects forged coordinates',async()=>{
  const s=await service();const page=await s.getCatalog({});const first=page.objects[0];const now=new Date().toISOString();const record={id:'map1',title:'Map',createdAt:now,updatedAt:now,view:{objectId:first.id,snapshotId:first.snapshotId,mode:'map' as const,camera:{position:[0,0,5] as [number,number,number],target:[0,0,0] as [number,number,number]},elapsedMs:0,timeScale:1,paused:true,layers:[]},catalog:page.objects,notes:'',pinnedSnapshotIds:page.objects.map(v=>v.snapshotId),guideMessages:[]};await s.saveView(record);
  const restarted=new UniverseService({dataDirectory:s.dataDirectory});expect((await restarted.listSaved())[0].catalog).toEqual(page.objects);for(const item of page.objects)expect((await restarted.getObject({objectId:item.id,snapshotId:item.snapshotId})).snapshotId).toBe(item.snapshotId);
  const forged=structuredClone(record);forged.catalog[0].positionParsec=[999,999,999];await expect(s.saveView(forged)).rejects.toThrow(/catalog/);
 });
});
