import { parseTeachingBeat, type SceneEntity } from '../../../protocol/src/core';
import { storyShotDraftSchema, visualStoryPlanSchema, type CompiledStoryShot, type StoryShotDraft, type VisualStoryPlan } from '../../../protocol/src/visual-story';
import { fitStoryFocus, fitStoryFocus3D, STORY_PADDING, type StoryViewport } from './focus';
import {assetBoundsSchema,VISUAL_ASSET_LIMITS,type ApprovedVisualAsset} from '../../../protocol/src/visual-assets';
import { materializeStoryGeometry } from './materialize';

export type StoryFallbackDiagnostic = { code: 'invalid-story' | 'invalid-binding' | 'unresolved-focus' | 'unsupported-representation'; message: string; fallback: 'diagram'; objectId?: string };
export class StoryCompileError extends Error {
  constructor(public readonly diagnostic: StoryFallbackDiagnostic) { super(diagnostic.message); this.name = 'StoryCompileError'; }
}
const fail = (code: StoryFallbackDiagnostic['code'], message: string, objectId?: string): never => { throw new StoryCompileError({ code, message, fallback: 'diagram', ...(objectId ? { objectId } : {}) }); };
/** Compile trusted semantic identity into normal accepted, replayable teaching primitives. */
export function compileStoryShot(planInput: VisualStoryPlan, draftInput: StoryShotDraft, options: { viewport: StoryViewport; baseline: SceneEntity[];approvedAssets?:Record<string,Pick<ApprovedVisualAsset,'bounds'|'vertexCount'|'textureCount'|'digest'>> }): CompiledStoryShot {
  if (options.viewport.width !== 960 || options.viewport.height !== 540) return fail('invalid-story', 'Story compilation requires the 960 × 540 logical viewport');
  const checkedPlan = visualStoryPlanSchema.safeParse(planInput), checkedDraft = storyShotDraftSchema.safeParse(draftInput);
  if (!checkedPlan.success || !checkedDraft.success) return fail('invalid-story', 'Story plan or shot draft failed validation');
  const plan = checkedPlan.data;
  let draft = checkedDraft.data;
  const shot = plan.shots.find(item => item.id === draft.shotId);
  if (draft.storyId !== plan.id || draft.storyRevision !== plan.revision || !shot) return fail('invalid-story', 'Story identity or revision changed');
  if (draft.beat.conceptId && draft.beat.conceptId !== plan.conceptId) return fail('invalid-story', 'Shot belongs to another concept');
  const authoredEntityIds = new Set(draft.beat.canvas.entities.map(entity => entity.id));
  try { draft = materializeStoryGeometry(plan, draft); }
  catch (error) { return fail('invalid-binding', error instanceof Error ? error.message : 'Unable to build semantic geometry', shot.focusObjectId); }
  if (shot.representation === 'procedural3d' && !draft.beat.spatialScene?.nodes.length) return fail('unsupported-representation', 'Procedural 3D requires spatial geometry; supply nodes and a binding or choose a supported semantic representation', shot.focusObjectId);
  const curated=draft.beat.spatialScene?.nodes.filter(node=>node.kind==='curated')??[],approvedBounds:Record<string,{min:[number,number,number];max:[number,number,number]}>={};
  if(shot.representation==='curated3d'&&!curated.length)return fail('unsupported-representation','Curated shot requires an approved local model');
  let vertices=0,textures=0;for(const node of draft.beat.spatialScene?.nodes??[]){if(node.kind==='curated'){const asset=options.approvedAssets?.[node.assetId];if(!asset||!/^[a-f0-9]{64}$/.test(asset.digest)||!assetBoundsSchema.safeParse(asset.bounds).success||!Number.isSafeInteger(asset.vertexCount)||asset.vertexCount<1||!Number.isSafeInteger(asset.textureCount)||asset.textureCount<0)return fail('unsupported-representation','Curated model unavailable; generate an explicit diagram fallback');approvedBounds[node.assetId]=asset.bounds;vertices+=asset.vertexCount;textures+=asset.textureCount;}else vertices+=node.kind==='sphere'?(node.segments??16)**2*2:node.kind==='cylinder'||node.kind==='cone'?(node.segments??16)*12:36;}
  if(vertices>VISUAL_ASSET_LIMITS.vertices||textures>VISUAL_ASSET_LIMITS.textures)return fail('unsupported-representation','Complete spatial scene exceeds approved asset budgets');
  const entities = new Map(draft.beat.canvas.entities.map(entity => [entity.id, entity])), spatial = new Map(draft.beat.spatialScene?.nodes.map(node => [node.id, node]));
  const owners = new Map<string, string[]>(), objectIds = new Set<string>();
  const objects = new Map(plan.objects.map(object => [object.id, object]));
  const isPartAncestor = (ancestorId: string, descendantId: string): boolean => {
    let current = objects.get(descendantId);
    while (current?.parentId && current.relation === 'part-of') {
      if (current.parentId === ancestorId) return true;
      current = objects.get(current.parentId);
    }
    return false;
  };
  for (const binding of draft.bindings) {
    if (!plan.objects.some(object => object.id === binding.objectId) || objectIds.has(binding.objectId)) return fail('invalid-binding', 'Unknown or duplicate semantic object binding', binding.objectId);
    objectIds.add(binding.objectId);
    for (const memberId of binding.memberIds) {
      // Exact draft membership prevents accidentally focusing a prior shot or learner note.
      if ((!entities.has(memberId) && !spatial.has(memberId)) || entities.has(memberId) && spatial.has(memberId) || entities.get(memberId)?.semanticRole === 'learner-note' || options.baseline.find(entity => entity.id === memberId)?.semanticRole === 'learner-note') return fail('invalid-binding', 'Focus members require exact shot geometry and cannot include learner notes', binding.objectId);
      const priorOwners = owners.get(memberId) ?? [];
      if (priorOwners.some(owner => !isPartAncestor(owner, binding.objectId) && !isPartAncestor(binding.objectId, owner))) return fail('invalid-binding', 'Shared geometry ownership requires a declared part-of ancestor chain', binding.objectId);
      owners.set(memberId, [...priorOwners, binding.objectId]);
    }
  }
  const beat = structuredClone(draft.beat);
  const automaticDiagram = beat.canvas.entities.some(entity => !authoredEntityIds.has(entity.id));
  const metadata = { storyId: plan.id, storyRevision: plan.revision, shotId: shot.id, focusObjectId: shot.focusObjectId, scaleLabel: shot.scaleLabel };
  if (beat.story && JSON.stringify(beat.story) !== JSON.stringify(metadata)) return fail('invalid-story', 'Generated shot metadata cannot override the accepted story');
  beat.story = metadata; beat.conceptId = plan.conceptId;
  {
    const firstChunk = beat.chunks?.[0];
    if (!firstChunk) return fail('unresolved-focus', 'A story shot requires narration chunks for its focus', shot.focusObjectId);
    const focus = draft.focus ?? { objectId: shot.focusObjectId, chunkId: firstChunk.id, at: 'start' as const, durationMs: 1000 };
    if (focus.objectId !== shot.focusObjectId || !beat.chunks?.some(chunk => chunk.id === focus.chunkId)) return fail('unresolved-focus', 'Focus does not match the planned object or narration chunk', focus.objectId);
    const binding = draft.bindings.find(item => item.objectId === focus.objectId);
    if (!binding) return fail('unresolved-focus', 'Focus object has no bound geometry', focus.objectId);
    const cueId = `${shot.id.slice(0, 140)}:story-focus`;
    if (beat.cues?.some(cue => cue.id === cueId)) return fail('invalid-binding', 'Generated cue collides with the semantic focus cue');
    try {
      const entityMembers = binding.memberIds.flatMap(id => entities.has(id) ? [entities.get(id)!] : []), spatialMembers = binding.memberIds.flatMap(id => spatial.has(id) ? [spatial.get(id)!] : []);
      if (!entityMembers.length && !spatialMembers.length) return fail('unresolved-focus', 'Focus object has no geometry', focus.objectId);
      if (shot.representation === 'diagram' && !entityMembers.length || shot.representation !== 'diagram' && !spatialMembers.length) return fail('unresolved-focus', 'Focus object needs bound geometry in the planned diagram or spatial representation', focus.objectId);
      beat.cues ??= [];
      if (entityMembers.length) {
        const cameraMembers = automaticDiagram ? beat.canvas.entities.filter(entity => entity.semanticRole !== 'learner-note') : entityMembers;
        const camera = fitStoryFocus(cameraMembers, options.viewport, STORY_PADDING);
        if (automaticDiagram) {
          const overviewId = `${shot.id.slice(0, 130)}:story-overview`;
          if (beat.cues.some(cue => cue.id === overviewId)) return fail('invalid-binding', 'Generated cue collides with the semantic overview cue');
          const centerX=options.viewport.width/2,centerY=options.viewport.height/2;
          beat.cues.push({ id: overviewId, chunkId: firstChunk.id, at: 'start', action: { type: 'camera', x: centerX + (camera.x - centerX) * .85, y: centerY + (camera.y - centerY) * .85, zoom: camera.zoom * .85, durationMs: 0 } });
        }
        beat.cues.push({ id: cueId, chunkId: focus.chunkId, at: focus.at, action: { type: 'camera', ...camera, durationMs: focus.durationMs } });
      }
      if (spatialMembers.length && beat.spatialScene) beat.cues.push({ id: entityMembers.length ? `${cueId}:3d` : cueId, chunkId: focus.chunkId, at: focus.at, action: { type: 'camera3d', from: structuredClone(beat.spatialScene.camera), to: fitStoryFocus3D(spatialMembers, options.viewport, STORY_PADDING,approvedBounds), durationMs: focus.durationMs } });
    } catch (error) {
      if (error instanceof StoryCompileError) throw error;
      return fail('unresolved-focus', error instanceof Error ? error.message : 'Unable to fit semantic focus', focus.objectId);
    }
  }
  try { return { beat: parseTeachingBeat(beat), bindings: structuredClone(draft.bindings) }; }
  catch { return fail('invalid-story', 'Compiled shot exceeds accepted teaching limits'); }
}
