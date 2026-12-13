import {createHash} from 'node:crypto';
import {mkdtemp,readFile,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {afterEach,describe,expect,it} from 'vitest';
import {DocumentService} from '../../apps/desktop/src/main/documents/document-service';
import {wikipediaSourceProvenanceSchema} from '../../apps/desktop/src/main/documents/source-provenance';
import type {PreparedStudySource} from '../../apps/desktop/src/main/documents/online-source-service';
const directories:string[]=[];afterEach(async()=>{await Promise.all(directories.splice(0).map(path=>rm(path,{recursive:true,force:true})));});
function source(revisionId=11):PreparedStudySource{const text='Water & light.\n\nCells use light.',sha256=createHash('sha256').update(text).digest('hex');return {name:'Leaf.txt',text,sha256,provenance:wikipediaSourceProvenanceSchema.parse({version:1,provider:'wikipedia',language:'en',pageId:7,revisionId,title:'Leaf',url:`https://en.wikipedia.org/w/index.php?oldid=${revisionId}`,license:{name:'Creative Commons Attribution-ShareAlike 4.0',url:'https://creativecommons.org/licenses/by-sa/4.0/'},retrievedAt:'2026-11-14T00:00:00.000Z',normalization:'mediawiki-plain-v1',normalizedSha256:sha256,attribution:'Leaf, Wikipedia contributors. See revision history for authors.',modifications:'HTML removed; whitespace normalized. Figures, tables, equations and references may be omitted.'})};}
async function root(){const path=await mkdtemp(join(tmpdir(),'online-document-'));directories.push(path);return path;}
describe('online source atomic document publication',()=>{
  it('publishes provenance beside exact canonical sections and preserves credits after restart',async()=>{
    const path=await root(),service=new DocumentService({rootDirectory:path}),prepared=source();const [manifest]=await service.importOnlineText(prepared,new AbortController().signal);
    expect(manifest.name).toBe('Leaf.txt');expect(manifest.status).toBe('ready');expect(service.getSections(manifest.id).map(s=>s.text).join('')).toBe(prepared.text);expect(await service.getProvenance(manifest.id)).toEqual(prepared.provenance);
    expect(manifest.warnings.join(' ')).toContain('Source credit:');expect(manifest.warnings.join(' ')).toContain(prepared.provenance.license.url);expect(manifest.warnings.join(' ')).toContain(prepared.provenance.modifications);
    expect(JSON.parse(await readFile(join(path,'documents',manifest.id,'source-provenance.json'),'utf8'))).toMatchObject({documentId:manifest.id,extractionVersion:1});expect(await readdir(join(path,'.online-input'))).toEqual([]);
    const reopened=new DocumentService({rootDirectory:path});await reopened.initialize();expect(await reopened.getProvenance(manifest.id)).toEqual(prepared.provenance);
    const [same]=await reopened.importOnlineText(prepared);expect(same.id).toBe(manifest.id);const [newRevision]=await reopened.importOnlineText(source(12));expect(newRevision.id).not.toBe(manifest.id);
  });
  it('checks canonical digest before writing input and cancels without exposing source or credits',async()=>{
    const path=await root(),service=new DocumentService({rootDirectory:path}),prepared=source();await expect(service.importOnlineText({...prepared,text:'Changed text'})).rejects.toThrow(/hash|digest/i);expect(service.listDocuments()).toEqual([]);
    const cancelled=new AbortController();cancelled.abort();await expect(service.importOnlineText(prepared,cancelled.signal)).rejects.toThrow();expect(service.listDocuments()).toEqual([]);
  });
  it('rolls back source text and attribution together when existing publication fails',async()=>{
    const path=await root(),service=new DocumentService({rootDirectory:path,publication:{isCommitted:()=>false,commit:()=>{throw Error('Injected atomic index failure');}}});await expect(service.importOnlineText(source())).rejects.toThrow(/atomic index failure/);expect(service.listDocuments()).toEqual([]);expect(await readdir(join(path,'documents'))).toEqual([]);expect(await readdir(join(path,'.staging'))).toEqual([]);expect(await readdir(join(path,'.online-input'))).toEqual([]);
  });
});
  it('finalizes actual reused records and preserves them when finalization fails',async()=>{
    const path=await root();let fail=false;let seen:string[]=[];
    const service=new DocumentService({rootDirectory:path,publication:{isCommitted:()=>false,commit:(_id,records,_signal,finalize)=>{finalize?.(records);}}});
    const prepared=source();const [first]=await service.importPreparedText(prepared,{finalize:records=>{seen=records.map(r=>r.manifest.id);}});
    expect(seen).toEqual([first.id]);
    await expect(service.importPreparedText(prepared,{finalize:records=>{expect(records[0].manifest.id).toBe(first.id);fail=true;throw Error('finalizer failed');}})).rejects.toThrow('finalizer failed');
    expect(fail).toBe(true);expect(service.listDocuments().map(m=>m.id)).toEqual([first.id]);expect(await readdir(join(path,'documents'))).toEqual([first.id]);
  });
  it('requires atomic publication when a finalizer is supplied',async()=>{
    const path=await root(),service=new DocumentService({rootDirectory:path});
    await expect(service.importPreparedText(source(),{finalize:()=>{}})).rejects.toThrow(/atomic publication/i);
  });
  it('retains the 8192-byte Wikipedia provenance read limit',async()=>{
    const path=await root(),service=new DocumentService({rootDirectory:path});const [manifest]=await service.importOnlineText(source());
    const sidecar=join(path,'documents',manifest.id,'source-provenance.json');const original=await readFile(sidecar,'utf8');
    const {writeFile}=await import('node:fs/promises');await writeFile(sidecar,original+' '.repeat(8193));
    const reopened=new DocumentService({rootDirectory:path});await reopened.initialize();expect(reopened.listDocuments()).toEqual([]);
  });
