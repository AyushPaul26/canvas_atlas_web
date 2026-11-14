import {createRoot} from 'react-dom/client';
import {spatialSceneSchema,VISUAL_ASSET_LIMITS,type ApprovedVisualAsset} from '@living-canvas/protocol';
import Scene3D from './visuals/Scene3D';
import '@fontsource/dm-sans/400.css';
import '@fontsource/dm-sans/600.css';
import './notes-spatial.css';

type EncodedAsset=Omit<ApprovedVisualAsset,'bytes'>&{bytes:string};
const root=createRoot(document.getElementById('root')!);
let started=false;

/** One render per isolated window. Asset bytes were resolved by the main process
 * and receive Scene3D's digest, geometry, bounds, and external-resource checks. */
async function renderNotesSpatial(input:{scene:unknown;assets:Record<string,EncodedAsset>}):Promise<void>{
  if(started)throw new Error('This snapshot is already rendering.');started=true;
  const scene=spatialSceneSchema.parse(input.scene),assets=new Map<string,ApprovedVisualAsset>();
  for(const node of scene.nodes){
    if(node.kind!=='curated'||assets.has(node.assetId))continue;
    const asset=input.assets[node.assetId];
    if(!asset||typeof asset.bytes!=='string'||asset.bytes.length>Math.ceil(VISUAL_ASSET_LIMITS.bytes/3)*4)throw new Error('The model asset is unavailable.');
    const binary=atob(asset.bytes),bytes=Uint8Array.from(binary,character=>character.charCodeAt(0));
    assets.set(node.assetId,{...asset,bytes});
  }
  await document.fonts.ready;
  await new Promise<void>((resolve,reject)=>{
    const ready=()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()));
    root.render(<Scene3D scene={scene} cameraSpace="logical-story" interactionEnabled={false} loadAsset={async id=>{const asset=assets.get(id);if(!asset)throw new Error('The model asset is unavailable.');return asset;}} onReady={ready} onFailure={()=>reject(new Error('The model snapshot could not render.'))}/>);
  });
  // The first labels can initiate a font load after the initially empty page.
  await document.fonts.ready;
  await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
}
Object.defineProperty(window,'renderNotesSpatial',{value:renderNotesSpatial,writable:false,configurable:false});
