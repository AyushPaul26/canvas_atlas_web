import type { SceneEntity } from '../../../protocol/src/core';
import type { SpatialScene } from '../../../protocol/src/visuals';
import type { VisualCamera } from '../timeline';

export type StoryViewport = { width: number; height: number };
export const STORY_VIEWPORT = Object.freeze({ width: 960, height: 540 });
export const STORY_PADDING = .12;
function validateViewport(viewport: StoryViewport, padding: number) {
  if (![viewport.width, viewport.height].every(value => Number.isFinite(value) && value > 0) || !Number.isFinite(padding) || padding < 0 || padding >= .5) throw new Error('Invalid story viewport or padding');
}
/** Bounds follow Konva's centered ellipse/circle and local path conventions. */
export function storyEntityBounds(entity: SceneEntity): [number, number, number, number] {
  if (entity.semanticRole === 'learner-note') throw new Error('Learner notes cannot be a semantic focus member');
  let left = 0, top = 0, right = entity.width ?? 100, bottom = entity.height ?? 60;
  if (entity.kind === 'text' || entity.kind === 'equation') {
    const font = entity.fontSize ?? 22, lines = (entity.text ?? entity.label ?? '').split('\n');
    right = entity.width ?? Math.max(1, ...lines.map(line => line.length)) * font * .65;
    if (entity.kind === 'text') {
      // Konva text ignores the optional authored height and expands to its wrapped lines.
      const wrappedHeight = lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length * font * .65 / Math.max(1, right - 6))), 0) * font * 1.35 + 6;
      bottom = Math.max(entity.height ?? 0, wrappedHeight);
    } else {
      // Preserve the existing equation bounds; the KaTeX overlay is not a Konva text box.
      bottom = entity.height ?? lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length * font * .65 / Math.max(1, right))), 0) * font * 1.35;
    }
  } else if (entity.kind === 'circle') { right = bottom = entity.radius ?? (entity.width ?? 100) / 2; left = top = -right; }
  else if (entity.kind === 'ellipse') { right = (entity.width ?? 100) / 2; bottom = (entity.height ?? 60) / 2; left = -right; top = -bottom; }
  else if (entity.points?.length) {
    if (entity.points.length % 2) throw new Error('Focus path requires complete point pairs');
    const xs = entity.points.filter((_, i) => i % 2 === 0), ys = entity.points.filter((_, i) => i % 2 === 1);
    left = Math.min(...xs); right = Math.max(...xs); top = Math.min(...ys); bottom = Math.max(...ys);
  }
  const angle = (entity.rotation ?? 0) * Math.PI / 180, cos = Math.cos(angle), sin = Math.sin(angle);
  const corners = [[left, top], [left, bottom], [right, top], [right, bottom]].map(([x, y]) => [entity.x + x * cos - y * sin, entity.y + x * sin + y * cos]);
  const bounds: [number, number, number, number] = [Math.min(...corners.map(p => p[0])), Math.min(...corners.map(p => p[1])), Math.max(...corners.map(p => p[0])), Math.max(...corners.map(p => p[1]))];
  if (!bounds.every(Number.isFinite)) throw new Error('Invalid semantic focus bounds');
  return bounds;
}
export function fitStoryFocus(members: SceneEntity[], viewport: StoryViewport, padding: number): VisualCamera {
  validateViewport(viewport, padding);
  if (!members.length) throw new Error('Semantic focus has no visible geometry');
  const bounds = members.map(storyEntityBounds), left = Math.min(...bounds.map(b => b[0])), top = Math.min(...bounds.map(b => b[1])), right = Math.max(...bounds.map(b => b[2])), bottom = Math.max(...bounds.map(b => b[3]));
  const zoom = Math.max(.05, Math.min(100, viewport.width * (1 - 2 * padding) / Math.max(40, right - left), viewport.height * (1 - 2 * padding) / Math.max(40, bottom - top)));
  const camera = { x: viewport.width / 2 - (left + right) / 2 * zoom, y: viewport.height / 2 - (top + bottom) / 2 * zoom, zoom };
  if ([camera.x, camera.y].some(value => Math.abs(value) > 1_000_000)) throw new Error('Focus exceeds camera coordinate bounds');
  return camera;
}
/** The renderer uses this same camera for geometry, equations, notes and hit testing. */
export function logicalStoryCamera(camera: VisualCamera, viewport: StoryViewport): VisualCamera {
  validateViewport(viewport, 0);
  const scale = Math.min(viewport.width / 960, viewport.height / 540);
  return { x: (viewport.width - 960 * scale) / 2 + camera.x * scale, y: (viewport.height - 540 * scale) / 2 + camera.y * scale, zoom: camera.zoom * scale };
}
/** Conservative rotated primitive bounds; spheres use radius .5, other meshes unit boxes. */
export function fitStoryFocus3D(nodes: SpatialScene['nodes'], viewport: StoryViewport, padding: number,approvedBounds?:Record<string,{min:[number,number,number];max:[number,number,number]}>): SpatialScene['camera'] {
  validateViewport(viewport, padding);
  if (!nodes.length) throw new Error('Semantic focus has no spatial geometry');
  const corners = nodes.flatMap(node => {
    const half = (node.scale ?? [1, 1, 1]).map(value => value / 2), rotation = node.rotation ?? [0, 0, 0];
    const bounds=node.kind==='curated'?approvedBounds?.[node.assetId]:undefined;if(node.kind==='curated'&&!bounds)throw Error('Curated focus requires approved manifest bounds');
    return [-1, 1].flatMap(x => [-1, 1].flatMap(y => [-1, 1].map(z => {
      // Line and arrow primitives start at their origin and extend along +X.
      let px = (x + (node.kind === 'line' || node.kind === 'arrow' ? 1 : 0)) * half[0], py = y * half[1], pz = z * half[2];
      if(bounds){const scale=node.scale??[1,1,1];px=(x<0?bounds.min[0]:bounds.max[0])*scale[0];py=(y<0?bounds.min[1]:bounds.max[1])*scale[1];pz=(z<0?bounds.min[2]:bounds.max[2])*scale[2];}
      // Three.js Euler XYZ applies local Z, then Y, then X to each vertex.
      [px, py] = [px * Math.cos(rotation[2]) - py * Math.sin(rotation[2]), px * Math.sin(rotation[2]) + py * Math.cos(rotation[2])];
      [px, pz] = [px * Math.cos(rotation[1]) + pz * Math.sin(rotation[1]), -px * Math.sin(rotation[1]) + pz * Math.cos(rotation[1])];
      [py, pz] = [py * Math.cos(rotation[0]) - pz * Math.sin(rotation[0]), py * Math.sin(rotation[0]) + pz * Math.cos(rotation[0])];
      return [px + node.position[0], py + node.position[1], pz + node.position[2]];
    })));
  });
  const min = [0, 1, 2].map(i => Math.min(...corners.map(p => p[i]))), max = [0, 1, 2].map(i => Math.max(...corners.map(p => p[i])));
  const target = min.map((value, i) => (value + max[i]) / 2) as [number, number, number];
  // Scene3D uses a 45 degree vertical field of view.
  const tan = Math.tan(45 * Math.PI / 360), aspect = viewport.width / viewport.height;
  const distance = Math.max(.1, (max[1] - min[1]) / 2 / tan, (max[0] - min[0]) / 2 / (tan * aspect)) / (1 - 2 * padding) + (max[2] - min[2]) / 2;
  const position: [number, number, number] = [target[0], target[1], target[2] + distance];
  if (![...position, ...target].every(value => Number.isFinite(value) && Math.abs(value) <= 1_000_000)) throw new Error('Spatial focus exceeds camera bounds');
  return { position, target };
}
