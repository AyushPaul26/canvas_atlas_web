import {useEffect,useRef} from 'react';
import {Box3,BufferGeometry,LoadingManager,Material,Mesh,Object3D,Texture,type Group} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {VISUAL_ASSET_LIMITS as LIMITS,visualAssetIdSchema,type ApprovedVisualAsset} from '../../../../../packages/protocol/src/visual-assets';

/** Dispose once per owned model, including resources shared among its mesh instances. */
export function disposeCuratedModel(model:Object3D):void{
  const geometries=new Set<BufferGeometry>(),materials=new Set<Material>(),textures=new Set<Texture>();
  model.traverse(node=>{if(node instanceof Mesh){geometries.add(node.geometry);for(const material of Array.isArray(node.material)?node.material:[node.material]){materials.add(material);for(const value of Object.values(material))if(value instanceof Texture)textures.add(value);}}});
  for(const texture of textures){const data=texture.source.data;if(typeof ImageBitmap!=='undefined'&&data instanceof ImageBitmap)data.close();texture.dispose();}
  for(const material of materials)material.dispose();for(const geometry of geometries)geometry.dispose();model.removeFromParent();
}

/** Parse bytes returned by the main-process manifest service. GLTFLoader receives no path.
 * Embedded images may create blob: URLs; every external or data: URL is blocked. */
export async function decodeApprovedVisualAsset(asset:ApprovedVisualAsset,signal:AbortSignal):Promise<Group>{
  signal.throwIfAborted();if(!(asset.bytes instanceof Uint8Array)||asset.bytes.byteLength>LIMITS.bytes||!asset.bytes.byteLength)throw Error('Invalid approved visual asset bytes');
  const bytes=new Uint8Array(asset.bytes),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(n=>n.toString(16).padStart(2,'0')).join('');signal.throwIfAborted();if(digest!==asset.digest)throw Error('Visual asset digest mismatch');
  const manager=new LoadingManager();manager.setURLModifier(url=>{if(!url.startsWith('blob:'))throw Error('External visual asset resources are forbidden');return url;});
  const loader=new GLTFLoader(manager),loaded=await loader.parseAsync(bytes.buffer,'');const model=loaded.scene;
  try{signal.throwIfAborted();let vertices=0;const textures=new Set<Texture>();model.traverse(node=>{if(node instanceof Mesh){vertices+=node.geometry.getAttribute('position')?.count??0;for(const m of Array.isArray(node.material)?node.material:[node.material])for(const item of Object.values(m))if(item instanceof Texture)textures.add(item);}});
    if(vertices!==asset.vertexCount||vertices>LIMITS.vertices||textures.size>LIMITS.textures)throw Error('Decoded visual asset exceeds its approved budget');const bounds=new Box3().setFromObject(model);
    if(bounds.min.toArray().some((n,i)=>!Number.isFinite(n)||Math.abs(n-asset.bounds.min[i])>.0001)||bounds.max.toArray().some((n,i)=>!Number.isFinite(n)||Math.abs(n-asset.bounds.max[i])>.0001))throw Error('Decoded visual asset bounds mismatch');return model;
  }catch(error){disposeCuratedModel(model);throw error;}
}

type Props={assetId:string;parent:Group;loadAsset:(assetId:string)=>Promise<ApprovedVisualAsset>;requestDraw:()=>void;onReady?:(asset:ApprovedVisualAsset)=>void;onFailure:(message:string)=>void};
/** Scene3D owns the canvas/context. Camera frames do not restart this asset-ID keyed effect.
 * A context-loss/unmount disposes the owner scene; failure activates its existing 2D fallback. */
export default function CuratedModel({assetId,parent,loadAsset,requestDraw,onReady,onFailure}:Props){
  const callbacks=useRef({loadAsset,requestDraw,onReady,onFailure});callbacks.current={loadAsset,requestDraw,onReady,onFailure};
  useEffect(()=>{const controller=new AbortController();let model:Group|undefined;
    void(async()=>{try{visualAssetIdSchema.parse(assetId);const asset=await callbacks.current.loadAsset(assetId);controller.signal.throwIfAborted();const decoded=await decodeApprovedVisualAsset(asset,controller.signal);if(controller.signal.aborted){disposeCuratedModel(decoded);return;}model=decoded;parent.add(model);callbacks.current.requestDraw();callbacks.current.onReady?.(asset);}catch(error){if(!controller.signal.aborted)callbacks.current.onFailure(`Curated model unavailable. Using the diagram: ${error instanceof Error?error.message:'Could not load approved local model.'}`);}})();
    return()=>{controller.abort();if(model){disposeCuratedModel(model);callbacks.current.requestDraw();}};
  },[assetId,parent]);return null;
}
