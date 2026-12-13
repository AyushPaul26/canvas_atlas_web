import {z} from 'zod';
import {sourceRefSchema} from './documents';
import {universeIdSchema,universeObjectSchema} from './universe';

export const beginUniverseLessonRequestSchema=z.object({
  requestId:universeIdSchema,objectId:universeIdSchema,snapshotId:universeIdSchema,
}).strict();
export type BeginUniverseLessonRequest=z.infer<typeof beginUniverseLessonRequestSchema>;

export const universeLessonOriginSchema=z.object({
  version:z.literal(1),kind:z.literal('universe'),requestId:universeIdSchema,
  objectId:universeIdSchema,objectName:z.string().min(1).max(200),objectKind:universeObjectSchema.shape.kind,
  snapshotId:universeIdSchema,snapshotSha256:z.string().regex(/^[a-f0-9]{64}$/),
  adapterVersion:z.literal('universe-study-v1'),documentId:sourceRefSchema.shape.documentId,
  extractionVersion:sourceRefSchema.shape.extractionVersion,normalizedSha256:z.string().regex(/^[a-f0-9]{64}$/),
  orientationRef:sourceRefSchema,capturedAt:z.iso.datetime({offset:true}),
}).strict().superRefine((origin,context)=>{
  if(origin.orientationRef.documentId!==origin.documentId||origin.orientationRef.extractionVersion!==origin.extractionVersion){
    context.addIssue({code:'custom',path:['orientationRef'],message:'Universe orientation must belong to the saved material version.'});
  }
});
export type UniverseLessonOrigin=z.infer<typeof universeLessonOriginSchema>;
