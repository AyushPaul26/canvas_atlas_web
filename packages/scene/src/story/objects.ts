import { parseScene, type SceneEntity } from '../../../protocol/src/core';
import { contractIdSchema } from '../../../protocol/src/documents';
import type { StoryObject } from '../../../protocol/src/visual-story';
import type { SpatialScene } from '../../../protocol/src/visuals';
import { STORY_SCAFFOLD } from './scaffold';

export type StoryObjectGeometry = { entities: SceneEntity[]; spatialNodes: SpatialScene['nodes']; anchors: Record<string, string[]> };
type Point = { x: number; y: number };
const stroke = '#315B44', green = '#B8DDB2';
// These helpers compose normal editable primitives; content and relationship labels come from the teacher.
export function branchingStructure(id: string, origin: Point, tips: Point[]): SceneEntity[] {
  return tips.map((tip, i) => ({ id: `${id}:${i}`, kind: 'line', x: origin.x, y: origin.y, points: [0, 0, tip.x - origin.x, tip.y - origin.y], stroke, strokeWidth: 4 }));
}
export function layeredSurface(id: string, origin: Point, width: number, heights: number[]): SceneEntity[] {
  let y = origin.y;
  return heights.map((height, i) => { const entity: SceneEntity = { id: `${id}:${i}`, kind: 'rect', x: origin.x, y, width, height, fill: i % 2 ? '#D9EBBD' : green, stroke }; y += height; return entity; });
}
export function compartment(id: string, center: Point, width: number, height: number): SceneEntity {
  return { id, kind: 'ellipse', x: center.x, y: center.y, width, height, fill: green, stroke, strokeWidth: 2 };
}
export function cutaway(id: string, center: Point, width: number, height: number): SceneEntity[] {
  return [compartment(`${id}:envelope`, center, width, height), { id: `${id}:section`, kind: 'line', x: center.x, y: center.y, points: [-width / 2, 0, width / 2, 0], stroke, strokeWidth: 2 }];
}
export function transferPath(id: string, from: Point, to: Point, color = '#B7782F'): SceneEntity {
  return { id, kind: 'arrow', x: from.x, y: from.y, points: [0, 0, to.x - from.x, to.y - from.y], stroke: color, strokeWidth: 3 };
}
export function comparisonLayout(left: SceneEntity[], right: SceneEntity[], separation = 360): SceneEntity[] {
  return [...left.map(entity => ({ ...entity })), ...right.map(entity => ({ ...entity, x: entity.x + separation }))];
}

/** Original schematic geometry only: no claim of physical scale or anatomical completeness. */
export function buildStoryObject(input: { objectId: string; representation: StoryObject['representation']; mode: 'diagram' | 'procedural3d' }): StoryObjectGeometry {
  contractIdSchema.parse(input.objectId);
  if (input.mode !== 'diagram' && input.mode !== 'procedural3d') throw new Error('Unsupported mode; use the diagram fallback');
  if (!['generic', 'plant', 'leaf', 'cell', 'chloroplast'].includes(input.representation)) throw new Error('Unsupported representation; use an explicit diagram fallback');
  if (input.representation === 'generic') return { entities: [], spatialNodes: [], anchors: {} };
  // Keep derived IDs within existing contract limits, including maximum-length input IDs.
  const hash = [...input.objectId].reduce((value, char) => Math.imul(value ^ char.charCodeAt(0), 16777619), 2166136261) >>> 0;
  const prefix = input.objectId.length > 110 ? `${input.objectId.slice(0, 100)}:${hash.toString(16)}` : input.objectId;
  const id = (part: string) => `${prefix}:${part}`;
  let entities: SceneEntity[], spatialNodes: SpatialScene['nodes'];
  const anchors: Record<string, string[]> = {};
  const anchor = (name: string, members: string[]) => { anchors[name] = members; };
  if (input.representation === 'plant') {
    const branches = branchingStructure(id('branch'), { x: 280, y: 360 }, [{ x: 280, y: 100 }, { x: 190, y: 230 }, { x: 370, y: 170 }]);
    const leaves = [compartment(id('leaf-left'), { x: 165, y: 220 }, 95, 45), compartment(id('leaf-right'), { x: 395, y: 160 }, 95, 45)];
    entities = [...branches, ...leaves]; anchor('leaf', [leaves[0].id]); anchor('stem', branches.map(entity => entity.id));
    spatialNodes = [{ id: id('stem3d'), kind: 'cylinder', position: [0, 0, 0], scale: [.2, 3, .2], material: 'green' }, ...[-1, 1].map((side, i) => ({ id: id(`leaf3d-${i}`), kind: 'sphere' as const, position: [side * .9, i * .8, 0] as [number, number, number], scale: [1.5, .5, .15] as [number, number, number], material: 'green' as const }))];
    if (input.mode === 'procedural3d') anchor('leaf3d', [id('leaf3d-0')]);
  } else if (input.representation === 'leaf') {
    entities = [compartment(id('blade'), { x: 280, y: 210 }, 300, 150), ...branchingStructure(id('vein'), { x: 130, y: 210 }, [{ x: 430, y: 210 }, { x: 280, y: 160 }, { x: 280, y: 260 }]), ...layeredSurface(id('section'), { x: 140, y: 330 }, 280, [14, 36, 48, 14])];
    anchor('blade', [id('blade')]); anchor('mesophyll', [id('section:1'), id('section:2')]); anchor('cell', [id('section:1')]);
    spatialNodes = [{ id: id('blade3d'), kind: 'sphere', position: [0, 0, 0], scale: [4, 2, .15], material: 'green' }, { id: id('midrib3d'), kind: 'box', position: [0, 0, .08], scale: [3.7, .07, .07], material: 'neutral' }, { id: id('cell3d'), kind: 'sphere', position: [.8, .3, .15], scale: [.45, .35, .12], material: 'wireframe', label: STORY_SCAFFOLD.cellSectionLabel }];
    if (input.mode === 'procedural3d') anchor('cell3d', [id('cell3d')]);
  } else if (input.representation === 'cell') {
    entities = [compartment(id('wall'), { x: 280, y: 230 }, 360, 260), compartment(id('vacuole'), { x: 280, y: 230 }, 220, 170), { id: id('nucleus'), kind: 'circle', x: 160, y: 220, radius: 24, fill: '#C6BBE3', stroke: '#6F5B93' }, ...[0, 1, 2].map(i => compartment(id(`chloroplast-${i}`), { x: 220 + i * 65, y: 125 }, 42, 20))];
    anchor('vacuole', [id('vacuole')]); anchor('nucleus', [id('nucleus')]); anchor('chloroplast', [id('chloroplast-0')]);
    spatialNodes = [{ id: id('wall3d'), kind: 'sphere', position: [0, 0, 0], scale: [4, 3, 1], material: 'wireframe' }, { id: id('vacuole3d'), kind: 'sphere', position: [.3, 0, 0], scale: [2.7, 2, .7], material: 'blue' }, { id: id('chloroplast3d'), kind: 'sphere', position: [-1.3, .7, .5], scale: [.7, .4, .2], material: 'green' }];
    if (input.mode === 'procedural3d') anchor('chloroplast3d', [id('chloroplast3d')]);
  } else {
    entities = [compartment(id('envelope'), { x: 280, y: 230 }, 380, 220)];
    const discs = Array.from({ length: 9 }, (_, i): SceneEntity => ({ id: id(`thylakoid-${i}`), kind: 'ellipse', x: 180 + Math.floor(i / 3) * 100, y: 215 + (i % 3) * 14, width: 60, height: 15, fill: '#5A9B65', stroke }));
    entities.push(...discs, transferPath(id('energy-transfer'), { x: 110, y: 120 }, { x: 180, y: 205 }, '#B7782F'), transferPath(id('carbon-transfer'), { x: 440, y: 290 }, { x: 360, y: 290 }, '#4C7EA8'));
    anchor('thylakoid', discs.map(entity => entity.id)); anchor('stroma', [id('envelope')]); anchor('energy-transfer', [id('energy-transfer')]); anchor('carbon-transfer', [id('carbon-transfer')]);
    spatialNodes = [{ id: id('envelope3d'), kind: 'sphere', position: [0, 0, 0], scale: [4, 2, 1.5], material: 'wireframe' }, ...Array.from({ length: 9 }, (_, i) => ({ id: id(`thylakoid3d-${i}`), kind: 'cylinder' as const, position: [-1 + Math.floor(i / 3), -.25 + (i % 3) * .25, 0] as [number, number, number], scale: [.65, .1, .65] as [number, number, number], material: 'green' as const }))];
  }
  // Diagram anchors remain usable as the mandatory fallback, with separate spatial anchors.
  anchor(input.representation, entities.map(entity => entity.id));
  if (input.mode === 'procedural3d') anchor(`${input.representation}3d`, spatialNodes.map(node => node.id));
  return { entities: parseScene(entities), spatialNodes: input.mode === 'procedural3d' ? spatialNodes : [], anchors };
}
