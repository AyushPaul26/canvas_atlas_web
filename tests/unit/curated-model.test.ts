import {createHash} from 'node:crypto';
import {describe,expect,it,vi} from 'vitest';
import {BufferGeometry,Group,Mesh,MeshBasicMaterial,Texture} from 'three';
import {decodeApprovedVisualAsset,disposeCuratedModel} from '../../apps/desktop/src/renderer/visuals/CuratedModel';
import type {ApprovedVisualAsset} from '../../packages/protocol/src/visual-assets';
function triangle():ApprovedVisualAsset{
  let text=Buffer.from(JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],buffers:[{byteLength:36}]}));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);const bin=Buffer.alloc(36);[0,0,0,1,0,0,0,1,0].forEach((n,i)=>bin.writeFloatLE(n,i*4));const b=Buffer.alloc(28+text.length+36);b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);b.writeUInt32LE(text.length,12);b.writeUInt32LE(0x4e4f534a,16);text.copy(b,20);b.writeUInt32LE(36,20+text.length);b.writeUInt32LE(0x004e4942,24+text.length);bin.copy(b,28+text.length);
  return {bytes:new Uint8Array(b),digest:createHash('sha256').update(b).digest('hex'),bounds:{min:[0,0,0],max:[1,1,0]},vertexCount:3,textureCount:0,credits:{author:'Test',source:'https://example.org',license:'CC0',licenseUrl:'https://example.org/license',modifications:'Original',suitability:'Test only'}};
}
describe('curated model byte decoding and cleanup',()=>{
  it('decodes actual minimal GLB bytes without fetching any external resource',async()=>{
    const fetch=vi.spyOn(globalThis,'fetch');try{const model=await decodeApprovedVisualAsset(triangle(),new AbortController().signal);let vertices=0;model.traverse(object=>{if(object instanceof Mesh)vertices+=object.geometry.getAttribute('position').count;});expect(vertices).toBe(3);expect(fetch).not.toHaveBeenCalled();disposeCuratedModel(model);}finally{fetch.mockRestore();}
  });
  it('rejects digest mismatch and cancelled loads before decoding',async()=>{const value=triangle(),cancelled=new AbortController();cancelled.abort();await expect(decodeApprovedVisualAsset(value,cancelled.signal)).rejects.toThrow();await expect(decodeApprovedVisualAsset({...value,digest:'0'.repeat(64)},new AbortController().signal)).rejects.toThrow(/digest/i);});
  it('disposes shared geometries, materials and textures once and detaches the model',()=>{const parent=new Group(),model=new Group(),geometry=new BufferGeometry(),texture=new Texture(),material=new MeshBasicMaterial({map:texture});model.add(new Mesh(geometry,material),new Mesh(geometry,material));parent.add(model);const disposeGeometry=vi.spyOn(geometry,'dispose'),disposeMaterial=vi.spyOn(material,'dispose'),disposeTexture=vi.spyOn(texture,'dispose');disposeCuratedModel(model);expect(disposeGeometry).toHaveBeenCalledTimes(1);expect(disposeMaterial).toHaveBeenCalledTimes(1);expect(disposeTexture).toHaveBeenCalledTimes(1);expect(parent.children).toHaveLength(0);});
});
