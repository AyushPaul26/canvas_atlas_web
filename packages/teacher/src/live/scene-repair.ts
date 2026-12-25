// Form-only repair of a tutor's scene before validation: what is wrong is dropped, never invented. A sentence number past
// the last sentence becomes the last; an object, action, control or experiment that fails its own check is left out;
// actions that point at something left out go too; a bound property naming no slider is unbound. If nothing drawable remains, the scene goes and the reply falls back
// to its drawing, diagram or the goal's own board, as before scenes existed.
import {
  boardSceneSchema,
  checkReferences,
  controlsOfModel,
  drawable,
  reads,
  type SceneObject,
  sceneActionSchema,
  sceneChartSchema,
  sceneControlSchema,
  sceneGraphSchema,
  sceneMapSchema,
  type SceneModel,
  sceneModelSchema,
  sceneObjectSchema,
  sceneOrbitsSchema,
  scenePhysicsSchema,
  sceneSpaceSchema,
  sceneTimelineSchema,
  SCENE_LIMITS,
  stageKeys,
  stageTargets,
} from '../../../protocol/src/board-scene.ts';
import { readExpression } from '../../../protocol/src/expression.ts';
import { suggestVisual, visualModel } from '../../../protocol/src/visual-library.ts';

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
  ['model', sceneModelSchema],
  ['map', sceneMapSchema],
  ['timeline', sceneTimelineSchema],
  ['chart', sceneChartSchema],
  ['graph', sceneGraphSchema],
  ['physics', scenePhysicsSchema],
  ['space', sceneSpaceSchema],
  ['orbits', sceneOrbitsSchema],
] as const;
type Check = { safeParse: (v: unknown) => { success: boolean } };
const slug = (v: unknown) =>
  String(v ?? '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+|-+$/g, '');

/** Keeps the good items of each list, so one bad place or event does not cost the whole map or timeline. */
function sift(raw: unknown, lists: string[], check: Check): unknown {
  if (!isObject(raw)) return raw;
  const out: Loose = { ...raw };
  for (const key of lists) {
    if (!Array.isArray(out[key])) continue;
    const others = Object.fromEntries(lists.filter((k) => k !== key).map((k) => [k, []]));
    const ids = new Set<unknown>();
    out[key] = (out[key] as unknown[]).filter((item) => {
      // Alone in its list (or beside itself, for a timeline, which needs two) the item must be valid.
      const twin = isObject(item) ? { ...item, id: 'twin-of-item' } : item;
      if (!isObject(item) || ids.has(item.id)) return false;
      if (!check.safeParse({ ...raw, ...others, [key]: key === 'events' ? [item, twin] : [item] }).success) return false;
      ids.add(item.id);
      return true;
    });
  }
  return out;
}

/** The stage of a scene, as far as it is sound: one experiment, model or chart, or a map with its timeline. */
function stageOf(raw: Loose): Loose {
  const given: Loose = Object.fromEntries(stageKeys.filter((k) => raw[k] !== undefined).map((k) => [k, raw[k]]));
  if (isObject(given.model)) {
    const name = slug(given.model.name),
      known = visualModel(name) ?? visualModel(suggestVisual(String(given.model.name ?? '')));
    const variant = known?.variants?.find((v) => v.id === slug((given.model as Loose).variant))?.id;
    const formula = given.model.formula;
    let sound = typeof formula === 'string';
    try {
      if (sound) readExpression(formula as string, new Set());
    } catch {
      sound = false;
    }
    given.model = known ? { name: known.name, ...(variant ? { variant } : {}), ...(sound ? { formula } : {}) } : undefined;
  }
  if (given.map) given.map = sift(given.map, ['places', 'routes', 'areas'], sceneMapSchema);
  if (isObject(given.timeline)) {
    const sifted = sift(given.timeline, ['events'], sceneTimelineSchema) as { events: { year: number }[] };
    given.timeline = { ...sifted, events: [...(sifted.events ?? [])].sort((p, q) => p.year - q.year) };
  }
  const good = PARTS.filter(([key, check]) => given[key] !== undefined && check.safeParse(given[key]).success).map(([key]) => key);
  if (!good.length) return {};
  if ((good[0] === 'map' || good[0] === 'timeline') && isObject(given.timeline) && good.includes('timeline')) {
    const places = new Set(good.includes('map') ? ((given.map as { places?: Loose[] }).places ?? []).map((p) => p.id) : []);
    const events = (given.timeline.events as Loose[]).map(({ place, ...e }) => (places.has(place) ? { ...e, place } : e));
    return { ...(good.includes('map') ? { map: given.map } : {}), timeline: { ...given.timeline, events } };
  }
  return { [good[0]]: given[good[0]] };
}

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
  const drawn = valid<Loose>(raw.objects, sceneObjectSchema, SCENE_LIMITS.objects);
  const controls = valid<Loose>(raw.controls, sceneControlSchema, SCENE_LIMITS.controls);
  const stage = stageOf(raw),
    staged = Object.keys(stage).length > 0;
  const targets = stageTargets(stage as Parameters<typeof stageTargets>[0]);
  // An object that follows the sliders must name real ones. A bound property that does not is dropped (the object
  // stays, still); a text whose `{expression}` cannot be read goes, since its words would be wrong.
  const fitted = (names: ReadonlySet<string>) =>
    drawn.flatMap((o) => {
      const reads = o as Pick<SceneObject, 'id' | 'bind' | 'text'>;
      try {
        checkReferences({ id: reads.id, text: reads.text }, names);
      } catch {
        return [];
      }
      const bind = Object.fromEntries(
        Object.entries(reads.bind ?? {}).filter(([property, source]) => {
          try {
            checkReferences({ id: reads.id, bind: { [property]: source } }, names);
            return source != null;
          } catch {
            return false;
          }
        }),
      );
      const { bind: _old, ...rest } = o;
      void _old;
      return [Object.keys(bind).length ? { ...rest, bind } : rest];
    });
  const build = (withStage: boolean) => {
    const extra = withStage ? stage : {};
    const taken = new Set(withStage ? targets.map((t) => t.id) : []);
    // A library model brings its own sliders; the tutor only chooses where they start.
    const sliders = extra.model
      ? controlsOfModel(extra.model as SceneModel, (Array.isArray(raw.controls) ? raw.controls : []).filter(isObject) as never)
      : extra.map || extra.timeline || extra.chart
        ? []
        : controls;
    const knobs = new Set(sliders.map((c) => String(c.id)));
    let objects = fitted(knobs).filter((o) => !taken.has(String(o.id)));
    // Sliders stay while something uses them: an experiment, or an object that follows them.
    const used = (withStage && staged) || objects.some((o) => reads(o as Pick<SceneObject, 'bind' | 'text'>));
    const kept = used ? sliders : [];
    if (!used) {
      knobs.clear();
      objects = fitted(knobs);
    }
    const names = new Set<unknown>([...objects.map((o) => o.id), ...taken]);
    const actions = valid<Loose>(raw.actions, sceneActionSchema, SCENE_LIMITS.actions, false).filter((a) =>
      a.do === 'set'
        ? knobs.has(String(a.target))
        : a.do === 'view'
          ? !!(extra.space || extra.orbits)
          : a.do === 'camera' || (names.has(a.target) && !(taken.has(String(a.target)) && ['move', 'path', 'change'].includes(String(a.do)) && !a.xyz)),
    );
    return { objects, actions, controls: kept, ...extra };
  };
  // Keep as much as validates: everything, then without the stage.
  for (const withStage of [true, false]) {
    const scene = build(withStage);
    if (!boardSceneSchema.safeParse(scene).success) continue;
    return drawable(scene as Parameters<typeof drawable>[0]) ? scene : undefined;
  }
  return undefined;
}

/**
 * A reply as the model wrote it, with its scene repaired (or removed) before the reply is validated. `planned` is the
 * library model the roadmap chose for this step: it takes the stage when the tutor opened the step without one.
 */
export function repairReply(raw: unknown, planned?: string | null): unknown {
  if (!isObject(raw)) return raw;
  const staged = isObject(raw.scene) && stageKeys.some((k) => (raw.scene as Loose)[k]);
  const { scene: written, ...rest } = raw;
  const actions = isObject(raw.scene) && Array.isArray((raw.scene as Loose).actions) ? (raw.scene as Loose).actions : [];
  const model = planned ? visualModel(planned) : undefined;
  // "In a plant cell…": the kind the tutor is speaking about.
  const spoken = JSON.stringify(raw.cues ?? '').toLowerCase();
  const variant = model?.variants?.find((v) => spoken.includes(v.id.replace(/-/g, ' ')))?.id;
  const wanted = model && !staged ? { model: { name: model.name, ...(variant ? { variant } : {}) }, actions } : written;
  if (wanted === undefined) return raw;
  const scene = repairScene(wanted, Array.isArray(raw.cues) ? raw.cues.length : 1);
  return scene ? { ...rest, scene } : rest;
}
