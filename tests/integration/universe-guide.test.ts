import {describe,expect,it} from 'vitest';
import {UniverseService} from '../../apps/desktop/src/main/universe/universe-service';
import {mkdtemp} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
async function service(completeGuide?:ConstructorParameters<typeof UniverseService>[0]['completeGuide']){return new UniverseService({dataDirectory:await mkdtemp(join(tmpdir(),'universe-guide-')),completeGuide});}
describe('universe guide',()=>{
 it('requires configured AI and resolves trusted evidence itself',async()=>{
  const s=await service();const o=await s.getObject({objectId:'crab-pulsar'});await expect(s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Why does it pulse?',requestId:'r1'})).rejects.toThrow(/provider/i);
 });
 it('rejects forged citations and numerical claims absent from evidence',async()=>{
  const s=await service(async()=>({answer:'It weighs 9999 solar masses.',sourceIds:['forged'],directives:[]}));const o=await s.getObject({objectId:'crab-pulsar'});await expect(s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Why?',requestId:'r1'})).rejects.toThrow(/citation|evidence/i);
 });
 it('rejects unsupported numbers even with a real citation and rejects executable replies',async()=>{
  const s=await service(async(input)=>({answer:'The star weighs 9999 solar masses.',sourceIds:[input.object.sources[0].id],directives:[]}));const o=await s.getObject({objectId:'crab-pulsar'});await expect(s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Mass?',requestId:'r1'})).rejects.toThrow(/numerical/);
  const code=await service(async(input)=>({answer:'```javascript\neval("oops")\n```',sourceIds:[input.object.sources[0].id],directives:[]}));await expect(code.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Why?',requestId:'r2'})).rejects.toThrow(/executable/);
 });
 it('accepts grounded answers and cancels even a provider that ignores its signal',async()=>{
  let received='';const s=await service(async(input)=>{received=input.context;return {answer:'A rotating magnetic neutron star sweeps beams past our line of sight.',sourceIds:[input.object.sources[0].id],directives:[{type:'layer',layer:'beams',visible:true}]};});const o=await s.getObject({objectId:'crab-pulsar'});const reply=await s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Why?',requestId:'r1'});expect(reply.directives).toHaveLength(1);expect(received).toContain('0.033');expect(received.toLowerCase()).toContain('illustrative');
  const blocked=await service(async()=>new Promise(()=>{}));const request=blocked.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Why?',requestId:'cancel-1'});await new Promise(resolve=>setTimeout(resolve,10));blocked.cancel('cancel-1');await expect(request).rejects.toThrow(/cancel|abort/i);
 });
 it('associates numeric facts with their measured property and unit',async()=>{
  for(const answer of ['The Crab has a mass of 6500 solar masses.','Distance: 6500 solar masses.','Rotation period: 6500 light-years (approximate).']){
   const s=await service(async()=>({answer,sourceIds:['nasa-crab'],directives:[]}));const o=await s.getObject({objectId:'crab-pulsar'});await expect(s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'How far?',requestId:'r1'})).rejects.toThrow(/numerical/);
  }
  let context='';const valid=await service(async(input)=>{context=input.context;return {answer:'Distance: 6500 light-years (approximate).',sourceIds:['nasa-crab'],directives:[]}});const o=await valid.getObject({objectId:'crab-pulsar'});expect((await valid.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'How far?',requestId:'r2'})).answer).toContain('Distance: 6500');expect(context).toContain('canonicalNumericFacts');
 });
 it('allows recognized object identifiers without treating their digits as measurements',async()=>{
  const s=await service(async(input)=>({answer:'TRAPPIST-1 is a confirmed planetary system.',sourceIds:[input.object.sources[0].id],directives:[]}));const o=await s.getObject({objectId:'trappist-1'});expect((await s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'What is this?',requestId:'r1'})).answer).toContain('TRAPPIST-1');
 });
});
 it('accepts only complete vetted citation-free conversational replies',async()=>{
  for(const answer of ['Hi! What would you like to explore?','Would you like to explore the model, the observations, or the sources?','Which part would you like me to explain?']){
   const s=await service(async()=>({answer,sourceIds:[],directives:[]}));const o=await s.getObject({objectId:'crab-pulsar'});expect((await s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Hello',requestId:'r1'})).answer).toBe(answer);
  }
  for(const answer of ['Hi! What would you like to explore? It is massive.','It is massive.']){
   const s=await service(async()=>({answer,sourceIds:[],directives:[]}));const o=await s.getObject({objectId:'crab-pulsar'});await expect(s.askGuide({explorationId:'e1',objectId:o.id,snapshotId:o.snapshotId,question:'Hello',requestId:'r1'})).rejects.toThrow(/citation/i);
  }
 });
