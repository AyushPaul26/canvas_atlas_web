import { z } from 'zod';
import { contractIdSchema as id, sourceRefSchema } from './documents';
import { teachingBeatDraftSchema, type TeachingBeat } from './core';

export const STORY_LIMITS = Object.freeze({ shots: 12, objects: 64, claims: 64, depth: 8, bytes: 65536 });
const ids = z.array(id).max(64).refine(values => new Set(values).size === values.length, 'IDs must be unique');
export { storyBeatMetadataSchema, type StoryBeatMetadata } from './visual-story-metadata';
export const storyObjectSchema = z.object({
  id, name: z.string().min(1).max(240), parentId: id.optional(), relation: z.enum(['part-of', 'detail-view-of']).optional(),
  representation: z.enum(['generic', 'plant', 'leaf', 'cell', 'chloroplast']), claimIds: ids
}).strict().refine(object => Boolean(object.parentId) === Boolean(object.relation), 'A parent and relation must be supplied together');
export type StoryObject = z.infer<typeof storyObjectSchema>;
export const storyShotSchema = z.object({ id, purpose: z.string().min(1).max(2000), focusObjectId: id, scaleLabel: z.string().min(1).max(240), representation: z.enum(['diagram', 'procedural3d', 'curated3d']), claimIds: ids, nextShotIds: z.array(id).max(12).refine(values => new Set(values).size === values.length, 'Next shots must be unique') }).strict();
export type StoryShot = z.infer<typeof storyShotSchema>;
export const visualStoryPlanSchema = z.object({
  id, version: z.literal(1), revision: z.number().int().positive(), planId: id, planVersion: z.number().int().positive(), conceptId: id,
  objects: z.array(storyObjectSchema).min(1).max(STORY_LIMITS.objects), shots: z.array(storyShotSchema).min(1).max(STORY_LIMITS.shots),
  claims: z.array(z.object({ id, text: z.string().min(1).max(8000), sourceRefs: z.array(sourceRefSchema).max(100) }).strict()).max(STORY_LIMITS.claims)
}).strict().superRefine((plan, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message });
  if (new TextEncoder().encode(JSON.stringify(plan)).byteLength > STORY_LIMITS.bytes) issue('Story plan exceeds 65,536 UTF-8 bytes');
  for (const [name, entries] of [['Object', plan.objects], ['Shot', plan.shots], ['Claim', plan.claims]] as const) if (new Set(entries.map(item => item.id)).size !== entries.length) issue(`${name} IDs must be unique`);
  const objects = new Map(plan.objects.map(object => [object.id, object])), shots = new Map(plan.shots.map(shot => [shot.id, shot])), claims = new Set(plan.claims.map(claim => claim.id));
  for (const object of plan.objects) {
    if (object.claimIds.some(claim => !claims.has(claim))) issue('Object references an unknown claim');
    let current: StoryObject | undefined = object, depth = 0;
    const ancestors = new Set<string>();
    while (current) {
      if (ancestors.has(current.id)) { issue('Object hierarchy contains a cycle'); break; }
      ancestors.add(current.id);
      if (++depth > STORY_LIMITS.depth) { issue('Object hierarchy exceeds depth eight'); break; }
      if (current.parentId && !objects.has(current.parentId)) issue('Object references an unknown parent');
      current = current.parentId ? objects.get(current.parentId) : undefined;
    }
  }
  for (const shot of plan.shots) {
    if (!objects.has(shot.focusObjectId)) issue('Shot references an unknown focus object');
    if (shot.claimIds.some(claim => !claims.has(claim))) issue('Shot references an unknown claim');
    if (shot.nextShotIds.some(next => !shots.has(next))) issue('Shot references an unknown next shot');
  }
  const visited = new Set<string>(), active = new Set<string>();
  const visit = (shotId: string) => {
    if (active.has(shotId)) { issue('Shot graph contains a cycle'); return; }
    if (visited.has(shotId)) return;
    visited.add(shotId); active.add(shotId);
    for (const next of shots.get(shotId)?.nextShotIds ?? []) if (shots.has(next)) visit(next);
    active.delete(shotId);
  };
  visit(plan.shots[0].id);
  if (plan.shots.some(shot => !visited.has(shot.id))) issue('Shots must be reachable from the first shot');
});
export type VisualStoryPlan = z.infer<typeof visualStoryPlanSchema>;
export const storyBindingSchema = z.object({ objectId: id, memberIds: z.array(id).min(1).max(2128).refine(values => new Set(values).size === values.length, 'Binding members must be unique') }).strict();
export type StoryBinding = z.infer<typeof storyBindingSchema>;
export const storyFocusSchema = z.object({ objectId: id, chunkId: id, at: z.union([z.enum(['start', 'end']), z.number().finite().min(0).max(1)]), durationMs: z.number().finite().min(0).max(60000) }).strict();
export type StoryFocus = z.infer<typeof storyFocusSchema>;
// Keep lazy: core creates its provider JSON schema during module initialization.
export const storyShotDraftSchema = z.object({ storyId: id, storyRevision: z.number().int().positive(), shotId: id, beat: z.lazy(() => teachingBeatDraftSchema), bindings: z.array(storyBindingSchema).max(64), focus: storyFocusSchema.optional() }).strict();
export type StoryShotDraft = z.infer<typeof storyShotDraftSchema>;
export type CompiledStoryShot = { beat: TeachingBeat; bindings: StoryBinding[] };
