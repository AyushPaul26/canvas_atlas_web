import {createHash} from 'node:crypto';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach,describe,expect,it} from 'vitest';
import {VisualAssetService,validateVisualGlb,assertVisualSceneAssetBudget} from '../../apps/desktop/src/main/assets/visual-asset-service';
import {curatedSpatialNodeSchema} from '../../packages/protocol/src/visual-assets';
import {spatialSceneSchema} from '../../packages/protocol/src/visuals';

// Original synthetic triangle. No downloaded art or licensing assumptions.
function fixture(change:(json:any)=>void=()=>{},extension=Buffer.alloc(0)) {
  const json:any={asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],buffers:[{byteLength:36}]};
  json.buffers[0].byteLength=36+extension.length;change(json);let text=Buffer.from(JSON.stringify(json));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);
  const bin=Buffer.alloc(36+extension.length+(4-extension.length%4)%4);[0,0,0,1,0,0,0,1,0].forEach((n,i)=>bin.writeFloatLE(n,i*4));extension.copy(bin,36);
  const bytes=Buffer.alloc(12+8+text.length+8+bin.length);bytes.writeUInt32LE(0x46546c67,0);bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8);bytes.writeUInt32LE(text.length,12);bytes.writeUInt32LE(0x4e4f534a,16);text.copy(bytes,20);bytes.writeUInt32LE(bin.length,20+text.length);bytes.writeUInt32LE(0x004e4942,24+text.length);bin.copy(bytes,28+text.length);return bytes;
}
const bounds={min:[0,0,0],max:[1,1,0]};
const credits={author:'Canvas Atlas test',source:'https://example.org/original-triangle',license:'CC0-1.0',licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/',modifications:'Original synthetic test geometry',suitability:'Test only; no anatomy claim'};
const directories:string[]=[];afterEach(async()=>{await Promise.all(directories.splice(0).map(path=>rm(path,{recursive:true,force:true})));});
describe('approved local visual assets',()=>{
  it('accepts curated IDs in the spatial contract and forbids renderer paths or URLs',()=>{
    expect(spatialSceneSchema.parse({nodes:[{id:'leaf',kind:'curated',assetId:'leaf',position:[0,0,0]}],camera:{position:[0,0,5],target:[0,0,0]},fallbackDescription:'Leaf diagram'}).nodes[0]).toMatchObject({kind:'curated',assetId:'leaf',material:'neutral'});
  });
  it('validates real GLB bytes and loads only a digest-pinned manifest ID',async()=>{
    const root=await mkdtemp(join(tmpdir(),'visual-assets-'));directories.push(root);const bytes=fixture(),digest=createHash('sha256').update(bytes).digest('hex');
    await writeFile(join(root,'triangle.glb'),bytes);await writeFile(join(root,'manifest.json'),JSON.stringify({version:1,assets:[{id:'triangle',file:'triangle.glb',digest,bounds,credits}]}));
    const service=new VisualAssetService({rootDirectory:root});const result=await service.loadApprovedVisualAsset('triangle');
    expect(result.digest).toBe(digest);expect(result.bytes).toEqual(new Uint8Array(bytes));expect(result.vertexCount).toBe(3);expect(result.bounds).toEqual(bounds);
    await expect(service.loadApprovedVisualAsset('../triangle')).rejects.toThrow();await expect(service.loadApprovedVisualAsset('unknown')).rejects.toThrow(/approved/i);
    await writeFile(join(root,'triangle.glb'),fixture(json=>{json.asset.generator='changed';}));await expect(service.loadApprovedVisualAsset('triangle')).rejects.toThrow(/digest/i);
  });
  it.each([
    ['remote buffer',(j:any)=>{j.buffers[0].uri='https://evil.test/data.bin';}],
    ['remote image',(j:any)=>{j.images=[{uri:'https://evil.test/pixel.png'}];}],
    ['extension',(j:any)=>{j.extensionsUsed=['KHR_draco_mesh_compression'];}],
    ['over budget',(j:any)=>{j.accessors[0].count=50001;}],
    ['many textures',(j:any)=>{j.textures=Array.from({length:9},()=>({source:0}));}],
    ['lying bounds',(j:any)=>{j.accessors[0].max=[2,2,0];}],
    ['cyclic nodes',(j:any)=>{j.nodes[0].children=[0];}],
    ['animated',(j:any)=>{j.animations=[{}];}],
  ])('rejects %s before decoding',(_name,change)=>{expect(()=>validateVisualGlb(fixture(change as (j:any)=>void))).toThrow();});
  it('rejects malformed, oversized bytes, manifest-bound mismatch, and entire aggregate over-budget scenes',()=>{
    expect(()=>validateVisualGlb(new Uint8Array(10))).toThrow();expect(()=>validateVisualGlb(new Uint8Array(5*1024*1024+1))).toThrow();
    expect(()=>validateVisualGlb(fixture(),{min:[0,0,0],max:[9,9,9]})).toThrow(/bounds/i);
    expect(()=>assertVisualSceneAssetBudget([{vertexCount:30000,textureCount:0},{vertexCount:30000,textureCount:0}])).toThrow(/budget/i);
    expect(()=>curatedSpatialNodeSchema.parse({id:'leaf',kind:'curated',assetId:'../leaf',position:[0,0,0]})).toThrow();
    expect(()=>curatedSpatialNodeSchema.parse({id:'leaf',kind:'curated',assetId:'leaf',position:[0,0,0],url:'https://evil.test/x.glb'})).toThrow();
  });
  it('rejects missing local files without pretending a realistic model exists',async()=>{
    const root=await mkdtemp(join(tmpdir(),'visual-assets-'));directories.push(root);
    const service=new VisualAssetService({rootDirectory:root,manifest:{version:1,assets:[{id:'triangle',file:'triangle.glb',digest:'a'.repeat(64),bounds,credits}]}});
    await expect(service.loadApprovedVisualAsset('triangle')).rejects.toThrow();
  });
  it('rejects actual embedded texture dimensions above 2048 before image decoding',()=>{
    const png=Buffer.alloc(33);Buffer.from([137,80,78,71,13,10,26,10]).copy(png);png.write('IHDR',12);png.writeUInt32BE(2049,16);png.writeUInt32BE(1,20);
    const bytes=fixture(j=>{j.bufferViews.push({buffer:0,byteOffset:36,byteLength:33});j.images=[{bufferView:1,mimeType:'image/png'}];j.textures=[{source:0}];},png);
    expect(()=>validateVisualGlb(bytes)).toThrow();
  });
});
