import type { StoryObject, StoryShotDraft, VisualStoryPlan } from '../../../protocol/src/visual-story';
import { buildStoryObject } from './objects';
import { fitStoryFocus3D, storyEntityBounds, STORY_PADDING, STORY_VIEWPORT } from './focus';
import type { SceneEntity } from '../../../protocol/src/core';
import { STORY_SCAFFOLD } from './scaffold';

/** A single clear horizontal band keeps generated anatomy away from authored explanations. */
function placeDiagram(geometry: SceneEntity[], authored: SceneEntity[]): SceneEntity[] {
  const intervals = authored.filter(entity => entity.semanticRole !== 'learner-note').map(storyEntityBounds)
    .filter(([left, top, right, bottom]) => right > 160 && left < 800 && bottom > 24 && top < 516)
    .map(([, top, , bottom]) => [Math.max(24, top - 12), Math.min(516, bottom + 12)])
    .sort((a, b) => a[0] - b[0]);
  let start = 24, best: [number, number] = [24, 24];
  for (const [top, bottom] of [...intervals, [516, 516]]) {
    if (top - start > best[1] - best[0]) best = [start, top];
    start = Math.max(start, bottom);
  }
  if (best[1] - best[0] < 120) throw new Error('Leave a clear horizontal band at least 120px high for automatic geometry, or supply an authored layout and exact bindings.');
  const bounds = geometry.map(storyEntityBounds), left = Math.min(...bounds.map(b => b[0])), top = Math.min(...bounds.map(b => b[1]));
  const right = Math.max(...bounds.map(b => b[2])), bottom = Math.max(...bounds.map(b => b[3]));
  const scale = Math.min(1, 640 / Math.max(1, right - left), (best[1] - best[0]) / Math.max(1, bottom - top));
  const offsetX = 480 - (left + right) / 2 * scale, offsetY = (best[0] + best[1]) / 2 - (top + bottom) / 2 * scale;
  return geometry.map(entity => ({ ...entity, x: offsetX + entity.x * scale, y: offsetY + entity.y * scale,
    ...(entity.width === undefined ? {} : { width: entity.width * scale }), ...(entity.height === undefined ? {} : { height: entity.height * scale }),
    ...(entity.radius === undefined ? {} : { radius: entity.radius * scale }), ...(entity.points ? { points: entity.points.map(value => value * scale) } : {}) }));
}

/** Fill supported semantic requests with editable primitives; authored views stay authoritative. */
export function materializeStoryGeometry(plan: VisualStoryPlan, draft: StoryShotDraft): StoryShotDraft {
  const result = structuredClone(draft), shot = plan.shots.find(item => item.id === draft.shotId)!;
  const object = plan.objects.find(item => item.id === shot.focusObjectId)!;
  if (shot.representation === 'curated3d' || object.representation === 'generic') return result;
  const existing = result.bindings.find(binding => binding.objectId === object.id);
  const needsSpatial = shot.representation === 'procedural3d' && !result.beat.spatialScene?.nodes.length;
  if (existing && !needsSpatial) return result;
  // Do not replace an authored 3D scene merely because its author omitted a binding.
  if (result.beat.spatialScene?.nodes.length) return result;
  const mode = needsSpatial ? 'procedural3d' : 'diagram';
  const built = buildStoryObject({ objectId: object.id, representation: object.representation, mode });
  const occupied = new Set([...result.beat.canvas.entities.map(entity => entity.id), ...result.beat.spatialScene?.nodes.map(node => node.id) ?? []]);
  const added: string[] = [];
  const appendEntities = !existing || result.beat.canvas.entities.length === 0;
  if (appendEntities) {
    for (const entity of built.entities) {
      if (occupied.has(entity.id)) throw new Error('Generated geometry collides with authored geometry; supply an exact object binding.');
      occupied.add(entity.id); added.push(entity.id);
    }
    result.beat.canvas.entities = [...placeDiagram(built.entities, result.beat.canvas.entities), ...result.beat.canvas.entities];
  }
  if (needsSpatial) {
    const nodes = built.spatialNodes;
    const labelNode = nodes[0]; if (labelNode) labelNode.label = object.name;
    for (const node of nodes) {
      if (occupied.has(node.id)) throw new Error('Generated spatial geometry collides with authored geometry.');
      occupied.add(node.id); added.push(node.id);
    }
    // The parent is an overview inset, not purported physical-scale anatomy.
    // A fitted camera then moves into the child's explanatory enlarged view.
    let parent: StoryObject | undefined = object.parentId ? plan.objects.find(item => item.id === object.parentId) : undefined;
    while (parent?.representation === 'generic') parent = parent.parentId ? plan.objects.find(item => item.id === parent!.parentId) : undefined;
    if (parent) {
      const context = buildStoryObject({ objectId: parent.id, representation: parent.representation, mode: 'procedural3d' });
      const members: string[] = [];
      for (const node of context.spatialNodes) {
        if (occupied.has(node.id)) throw new Error('Generated context collides with authored geometry.');
        occupied.add(node.id); members.push(node.id);
        node.position = [node.position[0] * .55 - 4, node.position[1] * .55, node.position[2] * .55];
        node.scale = (node.scale ?? [1, 1, 1]).map(value => value * .55) as [number, number, number];
        nodes.push(node);
      }
      if (context.spatialNodes[0]) context.spatialNodes[0].label = parent.name;
      const parentBinding = result.bindings.find(binding => binding.objectId === parent!.id);
      if (parentBinding) parentBinding.memberIds.push(...members); else result.bindings.push({ objectId: parent.id, memberIds: members });
    }
    const camera = fitStoryFocus3D(nodes, STORY_VIEWPORT, STORY_PADDING);
    camera.position[2] = camera.target[2] + (camera.position[2] - camera.target[2]) * 1.25;
    result.beat.spatialScene = { nodes, camera, fallbackDescription: `${object.name}. ${shot.scaleLabel}. ${parent ? `${parent.name} ${STORY_SCAFFOLD.contextDescription}` : STORY_SCAFFOLD.schematicDescription}` };
  }
  if (existing) existing.memberIds.push(...added); else result.bindings.push({ objectId: object.id, memberIds: added });
  // Named part anchors expose real drawn children without inventing missing anatomy.
  const assignedParts = new Set<string>();
  for (const child of plan.objects.filter(item => item.parentId === object.id && item.relation === 'part-of' && item.representation !== 'generic')) {
    if (result.bindings.some(binding => binding.objectId === child.id) || assignedParts.has(child.representation)) continue;
    const members = [...(appendEntities ? built.anchors[child.representation] ?? [] : []), ...(needsSpatial ? built.anchors[`${child.representation}3d`] ?? [] : [])].filter(id => added.includes(id));
    if (members.length) { result.bindings.push({ objectId: child.id, memberIds: [...new Set(members)] }); assignedParts.add(child.representation); }
  }
  return result;
}
