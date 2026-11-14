import {z} from 'zod';
import {contractIdSchema} from './documents';

export const VISUAL_ASSET_LIMITS=Object.freeze({bytes:5*1024*1024,vertices:50000,textures:8,textureDimension:2048,nodes:128});
export const visualAssetIdSchema=z.string().regex(/^[a-z][a-z0-9-]{0,63}$/);
const coordinate=z.number().finite().min(-1_000_000).max(1_000_000);
const point=z.tuple([coordinate,coordinate,coordinate]);
export const assetBoundsSchema=z.object({min:point,max:point}).strict().refine(v=>v.min.every((n,i)=>n<=v.max[i]),'Invalid asset bounds');
export const assetCreditsSchema=z.object({author:z.string().min(1).max(500),source:z.url().max(2000),license:z.string().min(1).max(200),licenseUrl:z.url().max(2000),modifications:z.string().min(1).max(1000),suitability:z.string().min(1).max(1000)}).strict();
export const visualAssetManifestSchema=z.object({version:z.literal(1),assets:z.array(z.object({id:visualAssetIdSchema,file:z.string().regex(/^[a-z][a-z0-9-]{0,63}\.glb$/),digest:z.string().regex(/^[a-f0-9]{64}$/),bounds:assetBoundsSchema,credits:assetCreditsSchema}).strict()).max(128)}).strict().refine(v=>new Set(v.assets.map(a=>a.id)).size===v.assets.length,'Duplicate asset ID');
export const curatedSpatialNodeSchema=z.object({id:contractIdSchema,kind:z.literal('curated'),assetId:visualAssetIdSchema,position:point,rotation:point.optional(),scale:z.tuple([z.number().positive().max(10000),z.number().positive().max(10000),z.number().positive().max(10000)]).optional(),material:z.enum(['neutral','blue','green','orange','red','purple','wireframe']).default('neutral'),label:z.string().max(240).optional()}).strict();
export type AssetCredits=z.infer<typeof assetCreditsSchema>;
export type AssetBounds=z.infer<typeof assetBoundsSchema>;
export type VisualAssetManifest=z.infer<typeof visualAssetManifestSchema>;
export type ApprovedVisualAsset={bytes:Uint8Array;digest:string;credits:AssetCredits;bounds:AssetBounds;vertexCount:number;textureCount:number};
