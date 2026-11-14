import {createHash} from 'node:crypto';
import type {ApprovedVisualAsset} from '../../packages/protocol/src/visual-assets';
/** Original synthetic geometry; never a realistic anatomical fixture. */
export function approvedTriangle():ApprovedVisualAsset{
  let text=Buffer.from(JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0}}]}],accessors:[{bufferView:0,componentType:5126,count:3,type:'VEC3',min:[0,0,0],max:[1,1,0]}],bufferViews:[{buffer:0,byteOffset:0,byteLength:36}],buffers:[{byteLength:36}]}));text=Buffer.concat([text,Buffer.alloc((4-text.length%4)%4,32)]);const bin=Buffer.alloc(36);[0,0,0,1,0,0,0,1,0].forEach((n,i)=>bin.writeFloatLE(n,i*4));const b=Buffer.alloc(28+text.length+36);b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);b.writeUInt32LE(text.length,12);b.writeUInt32LE(0x4e4f534a,16);text.copy(b,20);b.writeUInt32LE(36,20+text.length);b.writeUInt32LE(0x004e4942,24+text.length);bin.copy(b,28+text.length);
  return {bytes:new Uint8Array(b),digest:createHash('sha256').update(b).digest('hex'),bounds:{min:[0,0,0],max:[1,1,0]},vertexCount:3,textureCount:0,credits:{author:'Test',source:'https://example.org',license:'CC0',licenseUrl:'https://example.org/license',modifications:'Original',suitability:'Test only'}};
}
