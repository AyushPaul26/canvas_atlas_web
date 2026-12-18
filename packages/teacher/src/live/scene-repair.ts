// Form-only repair of a tutor's scene before validation: what is wrong is dropped, never invented. A sentence number past
// the last sentence becomes the last; an object, action, control or experiment that fails its own check is left out;
// actions that point at something left out go too. If nothing drawable remains, the scene goes and the reply falls back
// to its drawing, diagram or the goal's own board, as before scenes existed.
import {
  boardSceneSchema,
  sceneActionSchema,
  sceneControlSchema,
  sceneGraphSchema,
  sceneObjectSchema,
  sceneOrbitsSchema,
  scenePhysicsSchema,
  sceneSpaceSchema,
  SCENE_LIMITS,
} from '../../../protocol/src/board-scene.ts';

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => !!v && typeof v === 'object' && !Array.isArray(v);

/** Strict structured output writes null for "not given"; the classroom's checks expect the key to be absent. */
export function dropNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropNulls);
  if (!isObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, v]) => v !== null)
      .map(([k, v]) => [k, dropNulls(v)]),
  );
}

const PARTS = [
  ['graph', sceneGraphSchema],
  ['physics', scenePhysicsSchema],
  ['space', sceneSpaceSchema],
  ['orbits', sceneOrbitsSchema],
] as const;

export function repairScene(raw: unknown, sentences: number): Loose | undefined {
  if (!isObject(raw)) return undefined;
  const last = Math.max(0, sentences - 1);
  const timed = (item: unknown) =>
    isObject(item) && typeof item.cue === 'number' && Number.isFinite(item.cue)
      ? { ...item, cue: Math.max(0, Math.min(last, Math.round(item.cue))) }
      : item;
  const valid = <T>(list: unknown, check: { safeParse: (v: unknown) => { success: boolean } }, max: number, unique = true) => {
    const seen = new Set<unknown>();
    return (Array.isArray(list) ? list : [])
      .map(timed)
      .filter((item) => {
        if (!check.safeParse(item).success) return false;
        const id = (item as Loose).id;
        if (unique && (seen.has(id) || id === 'centre')) return false;
        seen.add(id);
        return true;
      })
      .slice(0, max) as T[];
  };
  const objects = valid<Loose>(raw.objects, sceneObjectSchema, SCENE_LIMITS.objects);
  const controls = valid<Loose>(raw.controls, sceneControlSchema, SCENE_LIMITS.controls);
  // At most one experiment: the first that passes its own check.
  const part = PARTS.find(([key, check]) => raw[key] !== undefined && check.safeParse(raw[key]).success);
  const build = (withPart: boolean, withControls: boolean) => {
    const extra = withPart && part ? { [part[0]]: raw[part[0]] } : {};
    const kept = withControls ? controls : [];
    const names = new Set<unknown>(objects.map((o) => o.id));
    if (withPart && part?.[0] === 'space') for (const n of (raw.space as { nodes: Loose[] }).nodes) names.add(n.id);
    if (withPart && part?.[0] === 'orbits') {
      for (const b of (raw.orbits as { bodies: Loose[] }).bodies) names.add(b.id);
      names.add('centre');
    }
    const knobs = new Set<unknown>(kept.map((c) => c.id));
    const actions = valid<Loose>(raw.actions, sceneActionSchema, SCENE_LIMITS.actions, false).filter((a) =>
      a.do === 'set'
        ? knobs.has(a.target)
        : a.do === 'view'
          ? withPart && (part?.[0] === 'space' || part?.[0] === 'orbits')
          : a.do === 'camera' || names.has(a.target),
    );
    return { objects, actions, controls: kept, ...extra };
  };
  // Keep as much as validates: everything, then without the experiment. Sliders only work an experiment, so they go
  // with it.
  for (const withPart of [true, false]) {
    const scene = build(withPart, withPart && !!part);
    if (!boardSceneSchema.safeParse(scene).success) continue;
    const drawable = objects.length > 0 || (withPart && !!part);
    return drawable ? scene : undefined;
  }
  return undefined;
}

/** A reply as the model wrote it, with its scene repaired (or removed) before the reply is validated. */
export function repairReply(raw: unknown): unknown {
  if (!isObject(raw) || raw.scene === undefined) return raw;
  const sentences = Array.isArray(raw.cues) ? raw.cues.length : 1;
  const scene = repairScene(raw.scene, sentences);
  const { scene: _dropped, ...rest } = raw;
  void _dropped;
  return scene ? { ...rest, scene } : rest;
}
