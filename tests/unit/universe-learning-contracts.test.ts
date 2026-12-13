import {describe, expect, it} from 'vitest';
import {beginUniverseLessonRequestSchema, universeLessonOriginSchema} from '../../packages/protocol/src/universe-learning';

export const originFixture = () => ({version:1 as const,kind:'universe' as const,requestId:'learn-crab-1',objectId:'crab-pulsar',objectName:'Crab Pulsar',objectKind:'pulsar' as const,snapshotId:'crab-seed-1',snapshotSha256:'a'.repeat(64),adapterVersion:'universe-study-v1' as const,documentId:'11111111-1111-4111-8111-111111111111',extractionVersion:1,normalizedSha256:'b'.repeat(64),orientationRef:{documentId:'11111111-1111-4111-8111-111111111111',extractionVersion:1,sectionId:'section-1',start:0,end:20},capturedAt:'2026-11-14T00:00:00.000Z'});

describe('Universe lesson boundary',()=>{
  it('accepts only bounded selected identities',()=>{
    const request={requestId:'learn-1',objectId:'crab-pulsar',snapshotId:'snapshot-1'};
    expect(beginUniverseLessonRequestSchema.parse(request)).toEqual(request);
    for(const extra of [{topic:'override'},{evidence:'fake'},{url:'https://example.com'},{path:'C:/private'}])expect(beginUniverseLessonRequestSchema.safeParse({...request,...extra}).success).toBe(false);
    expect(beginUniverseLessonRequestSchema.safeParse({...request,objectId:'../private'}).success).toBe(false);
  });
  it('binds orientation to the immutable document version',()=>{
    const origin=originFixture();expect(universeLessonOriginSchema.parse(origin)).toEqual(origin);
    for(const changed of [{documentId:'other'},{extractionVersion:2}])expect(universeLessonOriginSchema.safeParse({...origin,orientationRef:{...origin.orientationRef,...changed}}).success).toBe(false);
    expect(universeLessonOriginSchema.safeParse({...origin,snapshotSha256:'bad'}).success).toBe(false);
    expect(universeLessonOriginSchema.safeParse({...origin,capturedAt:'today'}).success).toBe(false);
    expect(universeLessonOriginSchema.safeParse({...origin,untrusted:'extra'}).success).toBe(false);
  });
});
