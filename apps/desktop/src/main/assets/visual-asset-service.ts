import {createHash} from 'node:crypto';
import {open,realpath} from 'node:fs/promises';
import {join,relative,isAbsolute} from 'node:path';
import {Box3,Matrix4,Quaternion,Vector3} from 'three';
import {VISUAL_ASSET_LIMITS as LIMITS,visualAssetIdSchema,visualAssetManifestSchema,assetBoundsSchema,type AssetBounds,type ApprovedVisualAsset} from '../../../../../packages/protocol/src/visual-assets';

function fail(message:string):never{throw Error(`Visual asset rejected: ${message}`);}
function record(value:unknown):Record<string,any>{if(!value||typeof value!=='object'||Array.isArray(value))fail('invalid GLB object');return value as Record<string,any>;}
function list(value:unknown,maximum=50000):any[]{if(value===undefined)return [];if(!Array.isArray(value)||value.length>maximum)fail('invalid GLB list');return value;}
function integer(value:unknown,min=0,max=LIMITS.bytes):number{if(!Number.isSafeInteger(value)||Number(value)<min||Number(value)>max)fail('invalid GLB number');return Number(value);}
function numbers(value:unknown,size:number):number[]{if(!Array.isArray(value)||value.length!==size||value.some(v=>typeof v!=='number'||!Number.isFinite(v)||Math.abs(v)>1_000_000))fail('invalid GLB transform');return value;}
function noDependencies(value:unknown,depth=0):void{
  if(depth>32)fail('GLB nesting is too deep');if(!value||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){if(key==='uri'||key==='extensions'||key==='extensionsUsed'||key==='extensionsRequired')fail('external dependency or unsupported extension');noDependencies(item,depth+1);}
}

/** Validate every byte boundary and the actual instantiated geometry before GLTFLoader sees it.
 * Deliberately narrow baseline: static triangle meshes, embedded PNG, no extensions/skins/morphs. */
export function validateVisualGlb(bytes:Uint8Array,expectedBounds?:AssetBounds):{bounds:AssetBounds;vertexCount:number;textureCount:number}{
  if(bytes.byteLength<28||bytes.byteLength>LIMITS.bytes)fail('GLB size budget');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(view.getUint32(0,true)!==0x46546c67||view.getUint32(4,true)!==2||view.getUint32(8,true)!==bytes.length)fail('invalid GLB header');
  let offset=12,json:Record<string,any>|undefined,bin:Uint8Array|undefined;
  while(offset<bytes.length){if(offset+8>bytes.length)fail('truncated chunk');const length=view.getUint32(offset,true),kind=view.getUint32(offset+4,true);offset+=8;if(length%4||offset+length>bytes.length)fail('invalid chunk boundary');
    if(kind===0x4e4f534a&&!json&&offset===20){if(length>512*1024)fail('JSON budget');try{json=record(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(offset,offset+length))));}catch{fail('invalid JSON');}}
    else if(kind===0x004e4942&&json&&!bin)bin=bytes.subarray(offset,offset+length);else fail('unsupported GLB chunk');offset+=length;
  }
  if(!json||!bin)fail('missing JSON or binary chunk');noDependencies(json);if(record(json.asset).version!=='2.0')fail('unsupported glTF version');
  for(const key of ['animations','skins'])if(list(json[key]).length)fail('animated or skinned asset');
  const buffers=list(json.buffers,1);if(buffers.length!==1||integer(record(buffers[0]).byteLength)>bin.length||bin.length-integer(buffers[0].byteLength)>3)fail('invalid embedded buffer');
  const bufferLength=integer(buffers[0].byteLength),bufferViews=list(json.bufferViews),accessors=list(json.accessors),meshes=list(json.meshes,128),nodes=list(json.nodes,LIMITS.nodes),scenes=list(json.scenes,1);
  const getView=(index:unknown)=>{const item=record(bufferViews[integer(index,0,bufferViews.length-1)]);if(item.buffer!==0)fail('unknown buffer');const start=integer(item.byteOffset??0),length=integer(item.byteLength);if(start+length>bufferLength)fail('buffer view boundary');return {item,start,length};};
  for(let i=0;i<bufferViews.length;i++)getView(i);
  const widths:Record<string,number>={SCALAR:1,VEC2:2,VEC3:3,VEC4:4};const components:Record<number,number>={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4};
  const accessor=(index:unknown)=>{const a=record(accessors[integer(index,0,accessors.length-1)]);if(a.sparse)fail('sparse accessor');const size=widths[a.type]*components[a.componentType];if(!size)fail('unsupported accessor');const count=integer(a.count,1,LIMITS.vertices),v=getView(a.bufferView),start=integer(a.byteOffset??0),stride=integer(v.item.byteStride??size,size,252);if(stride<size||start+(count-1)*stride+size>v.length)fail('accessor boundary');return {a,count,start:v.start+start,stride};};
  accessors.forEach((_a,i)=>accessor(i));
  const meshBounds:Box3[]=[],meshVertices:number[]=[];let declaredVertices=0;
  for(const mesh of meshes){const primitives=list(record(mesh).primitives,128);if(!primitives.length||mesh.weights)fail('missing primitives or morph target');const bounds=new Box3();let vertexCount=0;
    for(const primitive of primitives){const p=record(primitive);if(p.targets||(p.mode??4)!==4)fail('unsupported primitive');const attrs=record(p.attributes);if(Object.keys(attrs).some(key=>!['POSITION','NORMAL','TEXCOORD_0','COLOR_0'].includes(key)))fail('unsupported mesh attribute');
      const position=accessor(attrs.POSITION);declaredVertices+=position.count;if(declaredVertices>LIMITS.vertices)fail('asset vertex budget');if(position.a.componentType!==5126||position.a.type!=='VEC3'||position.a.normalized)fail('invalid position accessor');const local=new Box3();
      for(let i=0;i<position.count;i++){const at=position.start+i*position.stride,point=[0,1,2].map(axis=>new DataView(bin.buffer,bin.byteOffset+at+axis*4,4).getFloat32(0,true));numbers(point,3);local.expandByPoint(new Vector3(...point));}
      const declared=assetBoundsSchema.parse({min:position.a.min,max:position.a.max});if(!sameBounds(local,declared))fail('accessor bounds mismatch');bounds.union(local);vertexCount+=position.count;
      for(const value of Object.values(attrs))if(accessor(value).count!==position.count)fail('attribute count mismatch');
      if(p.indices!==undefined){const indices=accessor(p.indices);if(indices.a.type!=='SCALAR'||![5121,5123,5125].includes(indices.a.componentType)||indices.count%3)fail('invalid triangle indices');
        for(let i=0;i<indices.count;i++){const at=bin.byteOffset+indices.start+i*indices.stride,d=new DataView(bin.buffer),n=indices.a.componentType===5121?d.getUint8(at):indices.a.componentType===5123?d.getUint16(at,true):d.getUint32(at,true);if(n>=position.count)fail('out-of-range triangle index');}}
      else if(position.count%3)fail('invalid triangle count');
    }meshBounds.push(bounds);meshVertices.push(vertexCount);
  }
  if(scenes.length!==1)fail('one explicit scene is required');const selected=integer(json.scene??0,0,0),roots=list(record(scenes[selected]).nodes,128),seen=new Set<number>(),bounds=new Box3();let vertexCount=0;
  function visit(index:unknown,parent:Matrix4){const id=integer(index,0,nodes.length-1);if(seen.has(id))fail('cyclic or multiply-owned nodes');seen.add(id);const node=record(nodes[id]);if(node.skin!==undefined||node.weights)fail('skinned or morphed node');
    const matrix=new Matrix4();if(node.matrix)matrix.fromArray(numbers(node.matrix,16));else matrix.compose(new Vector3(...numbers(node.translation??[0,0,0],3)),new Quaternion(...numbers(node.rotation??[0,0,0,1],4)),new Vector3(...numbers(node.scale??[1,1,1],3)));matrix.premultiply(parent);
    if(node.mesh!==undefined){const m=integer(node.mesh,0,meshes.length-1);vertexCount+=meshVertices[m];if(vertexCount>LIMITS.vertices)fail('scene vertex budget');bounds.union(meshBounds[m].clone().applyMatrix4(matrix));}
    for(const child of list(node.children,128))visit(child,matrix);
  }
  roots.forEach(id=>visit(id,new Matrix4()));if(!vertexCount||bounds.isEmpty())fail('empty mesh');
  if(seen.size!==nodes.length)fail('unreachable GLB node');
  const images=list(json.images,LIMITS.textures),textures=list(json.textures,LIMITS.textures);for(const texture of textures)integer(record(texture).source,0,images.length-1);
  for(const image of images){const item=record(image);if(item.mimeType!=='image/png')fail('only embedded PNG textures are supported');const v=getView(item.bufferView),data=bin.subarray(v.start,v.start+v.length);if(data.length<33||!data.subarray(0,8).every((n,i)=>n===[137,80,78,71,13,10,26,10][i])||new TextDecoder().decode(data.subarray(12,16))!=='IHDR')fail('invalid PNG texture');const d=new DataView(data.buffer,data.byteOffset,data.byteLength);integer(d.getUint32(16),1,LIMITS.textureDimension);integer(d.getUint32(20),1,LIMITS.textureDimension);}
  const result=assetBoundsSchema.parse({min:bounds.min.toArray(),max:bounds.max.toArray()});if(expectedBounds&&!sameBounds(bounds,assetBoundsSchema.parse(expectedBounds)))fail('manifest bounds mismatch');return {bounds:result,vertexCount,textureCount:textures.length};
}
function sameBounds(actual:Box3,expected:AssetBounds){return actual.min.toArray().every((n,i)=>Math.abs(n-expected.min[i])<=.0001)&&actual.max.toArray().every((n,i)=>Math.abs(n-expected.max[i])<=.0001);}
export function assertVisualSceneAssetBudget(assets:Array<{vertexCount:number;textureCount:number}>,primitiveVertices=0):void{
  if(!Number.isSafeInteger(primitiveVertices)||primitiveVertices<0||assets.some(a=>!Number.isSafeInteger(a.vertexCount)||a.vertexCount<0||!Number.isSafeInteger(a.textureCount)||a.textureCount<0)||assets.reduce((n,a)=>n+a.vertexCount,primitiveVertices)>LIMITS.vertices||assets.reduce((n,a)=>n+a.textureCount,0)>LIMITS.textures)fail('scene asset budget');
}
async function boundedFile(path:string,limit:number){const file=await open(path,'r');try{const stat=await file.stat();if(!stat.isFile()||stat.size>limit)fail('file size budget');const bytes=Buffer.alloc(stat.size+1);let count=0;while(count<bytes.length){const r=await file.read(bytes,count,bytes.length-count,null);if(!r.bytesRead)break;count+=r.bytesRead;}if(count!==stat.size)fail('file changed while reading');return bytes.subarray(0,count);}finally{await file.close();}}
export class VisualAssetService{
  constructor(private readonly options:{rootDirectory:string;manifest?:unknown}){}
  async loadApprovedVisualAsset(assetId:string):Promise<ApprovedVisualAsset>{
    visualAssetIdSchema.parse(assetId);const root=await realpath(this.options.rootDirectory),manifest=visualAssetManifestSchema.parse(this.options.manifest??JSON.parse((await boundedFile(join(root,'manifest.json'),512*1024)).toString('utf8'))),entry=manifest.assets.find(a=>a.id===assetId);if(!entry)fail('unknown approved asset ID');
    const path=await realpath(join(root,entry.file)),within=relative(root,path);if(within.startsWith('..')||isAbsolute(within))fail('asset escaped manifest directory');const bytes=await boundedFile(path,LIMITS.bytes),digest=createHash('sha256').update(bytes).digest('hex');if(digest!==entry.digest)fail('digest mismatch');
    const stats=validateVisualGlb(bytes,entry.bounds);return {bytes:new Uint8Array(bytes),digest,credits:entry.credits,...stats};
  }
}
