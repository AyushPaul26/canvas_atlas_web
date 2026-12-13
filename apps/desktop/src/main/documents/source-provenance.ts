import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {open,rename,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {universeObjectSchema} from '../../../../../packages/protocol/src/universe';
import {universeSnapshotHash,UNIVERSE_ADAPTER_VERSION} from '../universe/universe-study-material';

export const sourceLicenseSchema=z.object({name:z.string().min(1).max(200),url:z.literal('https://creativecommons.org/licenses/by-sa/4.0/')}).strict();
export const wikipediaSourceProvenanceSchema=z.object({version:z.literal(1),provider:z.literal('wikipedia'),language:z.literal('en'),pageId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),revisionId:z.number().int().positive().max(Number.MAX_SAFE_INTEGER),title:z.string().min(1).max(250),url:z.string().url().max(500),license:sourceLicenseSchema,retrievedAt:z.iso.datetime(),normalization:z.literal('mediawiki-plain-v1'),normalizedSha256:z.string().regex(/^[a-f0-9]{64}$/),attribution:z.string().min(1).max(1000),modifications:z.literal('HTML removed; whitespace normalized. Figures, tables, equations and references may be omitted.')}).strict().superRefine((p,ctx)=>{if(p.url!==`https://en.wikipedia.org/w/index.php?oldid=${p.revisionId}`)ctx.addIssue({code:'custom',message:'Invalid pinned source URL'});});
export type WikipediaSourceProvenance=z.infer<typeof wikipediaSourceProvenanceSchema>;
export const universeSourceProvenanceSchema=z.object({version:z.literal(1),provider:z.literal('universe'),adapterVersion:z.literal(UNIVERSE_ADAPTER_VERSION),object:universeObjectSchema,snapshotSha256:z.string().regex(/^[a-f0-9]{64}$/),normalizedSha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict().superRefine((p,ctx)=>{if(p.object.cache!==undefined||universeSnapshotHash(p.object)!==p.snapshotSha256)ctx.addIssue({code:'custom',message:'Invalid universe snapshot hash'});});
export type UniverseSourceProvenance=z.infer<typeof universeSourceProvenanceSchema>;
export const sourceProvenanceSchema=z.discriminatedUnion('provider',[wikipediaSourceProvenanceSchema,universeSourceProvenanceSchema]);
export type SourceProvenance=z.infer<typeof sourceProvenanceSchema>;
const envelopeSchema=z.object({version:z.literal(1),documentId:z.uuid(),extractionVersion:z.number().int().positive(),provenance:sourceProvenanceSchema}).strict();

/** Call inside DocumentService's private staging directory BEFORE its publication rename.
 * This store never publishes a separate document or retrofits provenance after publication. */
export class SourceProvenanceStore{
  async stage(stagingDirectory:string,documentId:string,extractionVersion:number,provenance:SourceProvenance):Promise<void>{
    const value=envelopeSchema.parse({version:1,documentId,extractionVersion,provenance}),temporary=join(stagingDirectory,`.source-provenance-${randomUUID()}.tmp`);
    if(Buffer.byteLength(JSON.stringify(value))>(provenance.provider==='wikipedia'?8192:1024*1024))throw Error('Invalid source provenance size');
    try{const file=await open(temporary,'wx',0o600);try{await file.writeFile(JSON.stringify(value));await file.sync();}finally{await file.close();}await rename(temporary,join(stagingDirectory,'source-provenance.json'));}finally{await rm(temporary,{force:true});}
  }
  async read(documentDirectory:string,documentId:string,extractionVersion:number){
    const file=await open(join(documentDirectory,'source-provenance.json'),'r');try{const stat=await file.stat();if(!stat.isFile()||stat.size>1024*1024)throw Error('Invalid source provenance');const value=envelopeSchema.parse(JSON.parse(await file.readFile('utf8')));if(value.provenance.provider==='wikipedia'&&stat.size>8192)throw Error('Invalid source provenance');if(value.documentId!==documentId||value.extractionVersion!==extractionVersion)throw Error('Source provenance document/version mismatch');return value;}finally{await file.close();}
  }
}
