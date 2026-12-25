// The director plans a scene before it is performed: when each object enters, when each action fires, how long and
// with what motion. The tutor says what should happen; the director gives it pacing a student can follow:
//
// - An object enters just before the word that names it is spoken; unnamed ones are spread through the sentence.
// - Entrances keep a breath between them, and bigger shapes take longer to draw.
// - Nothing acts on an object before it is on the board.
// - Motions get the easing that suits them: orbits run at a steady speed, sizes spring, moves ease in and out.
// - With no camera work from the tutor, the board leans gently toward what is being drawn, then settles back.
// - What stands on a stage (a model's part, a place, an event) lights up as the voice names it, whether or not the
//   tutor asked for it; places, routes and events arrive with their first mention.
// - Objects that were on the board in the previous turn stay, and glide to their new place instead of being redrawn.
//
// Pure: the same scene and sentences always give the same plan, so a performance can be paused, replayed and restored.
import type { BoardScene, SceneAction, SceneObject } from '../../protocol/src/board-scene.ts';
import { BOARD, hasStage, stageTargets } from '../../protocol/src/board-scene.ts';
import { PLACEHOLDER, readExpression, usesTime } from '../../protocol/src/expression.ts';

export type Ease = 'smooth' | 'spring' | 'steady';
export type EnterStyle = 'draw' | 'pop' | 'write' | 'fade';
/** Where an object was when the previous turn ended. */
export type Pose = { kind: SceneObject['kind']; x: number; y: number; w?: number; h?: number; r?: number; rotation: number };
export type Beat = {
  /** Position in the plan (and in the conductor's record of what has fired). */
  key: number;
  cue: number;
  /** 0 to 1 through the sentence. */
  at: number;
  ms: number;
  ease: Ease;
} & (
  | { kind: 'enter'; id: string; style: EnterStyle; from?: Pose }
  | { kind: 'action'; index: number; action: SceneAction }
  /** The board's own attention: a gentle lean toward what is being drawn. Skipped when motion is reduced. */
  | { kind: 'lean'; to: [number, number]; zoom: number }
);
type Draft = Beat extends infer B ? (B extends unknown ? Omit<B, 'key'> : never) : never;
export type Direction = {
  scene: BoardScene;
  /** In performance order: by sentence, then position, then as written. */
  beats: Beat[];
  /** The sentences' lengths, estimated, in milliseconds (about 2.6 words a second). */
  estimates: number[];
  /** Something on the board follows time (a bound property using t), so the board keeps moving while not paused. */
  ambient: boolean;
};

const STOP = new Set(['the', 'and', 'for', 'with', 'from', 'that', 'this', 'into', 'its', 'one', 'two', 'are', 'was']);
export const estimateMs = (sentence = '') => Math.max(1200, (sentence.trim().split(/\s+/).length / 2.6) * 1000);
const pointShapes = new Set<SceneObject['kind']>(['line', 'arrow', 'path', 'polygon']);
export const anchorOf = (o: SceneObject): [number, number] =>
  pointShapes.has(o.kind) && o.points?.length ? [o.points[0][0] + o.x, o.points[0][1] + o.y] : [o.x, o.y];

/** Where in a sentence a name is spoken (0 to 1), or undefined when it is not. The whole name first, then a main word. */
export function spokenAt(sentence: string, name: string): number | undefined {
  const text = sentence.toLowerCase(),
    wanted = name.toLowerCase().trim();
  if (!text.trim() || !wanted) return undefined;
  const find = (needle: string) => {
    const at = text.search(new RegExp('(?<![\\p{L}\\p{N}])' + needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u'));
    return at < 0 ? undefined : at / text.length;
  };
  const whole = find(wanted);
  if (whole !== undefined) return whole;
  const hits = wanted
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w.length >= 3 && !STOP.has(w))
    .map(find)
    .filter((v): v is number => v !== undefined);
  return hits.length ? Math.min(...hits) : undefined;
}

/**
 * Where a sentence names something in full: its label or one of its other names, singular or plural. Unlike `spokenAt`
 * it never settles for one word of the name, so "left" does not light up both the left atrium and the left ventricle.
 */
export function namedAt(sentence: string, names: readonly string[]): number | undefined {
  const text = sentence.toLowerCase().replace(/[’]/g, "'");
  const hits = names.flatMap((name) => {
    const wanted = name
      .toLowerCase()
      .replace(/[’]/g, "'")
      .replace(/\s*\([^)]*\)/g, '')
      .trim();
    if (wanted.length < 2) return [];
    const at = text.search(
      new RegExp('(?<![\\p{L}\\p{N}])' + wanted.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?:s|es)?(?![\\p{L}\\p{N}])', 'u'),
    );
    return at < 0 ? [] : [at / Math.max(1, text.length)];
  });
  return hits.length ? Math.min(...hits) : undefined;
}

/** A rough size of the strokes to draw, in board units. */
function inkLength(o: SceneObject) {
  const pts = o.points ?? [];
  const run = pts.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
  if (o.kind === 'rect') return 2 * ((o.w ?? 40) + (o.h ?? 40));
  if (o.kind === 'ellipse') return Math.PI * (((o.w ?? 40) + (o.h ?? 40)) / 2);
  if (o.kind === 'circle') return 2 * Math.PI * (o.r ?? 20);
  return run;
}
/** How an object arrives, and how long that takes: bigger drawings take longer. */
export function entrance(o: SceneObject): { style: EnterStyle; ms: number } {
  if (o.kind === 'dot') return { style: 'pop', ms: 340 };
  if (o.kind === 'text') return { style: 'write', ms: Math.min(950, 260 + (o.text ?? o.label).length * 24) };
  if (o.kind === 'equation') return { style: 'fade', ms: 520 };
  return { style: 'draw', ms: Math.round(Math.min(1500, 380 + inkLength(o) * 0.75 + (o.fill ? 260 : 0))) };
}
const closed = (points?: readonly (readonly [number, number])[] | null) =>
  !!points && points.length > 2 && Math.hypot(points[0][0] - points.at(-1)![0], points[0][1] - points.at(-1)![1]) < 12;
function easeFor(a: SceneAction): Ease {
  if (a.ease) return a.ease;
  if (a.do === 'path') return closed(a.points) ? 'steady' : 'smooth';
  if (a.do === 'change' && a.property && ['w', 'h', 'r', 'size'].includes(a.property)) return 'spring';
  return 'smooth';
}
const MOTION = new Set<SceneAction['do']>(['move', 'path', 'change', 'camera', 'set', 'view']);

/** Keeps a minimum gap between values in order, pushing later ones forward, and squeezing all back under `cap`. */
function spaced(values: number[], gap: number, cap: number) {
  const out: number[] = [];
  for (const v of values) out.push(out.length ? Math.max(v, out.at(-1)! + gap) : v);
  const over = out.length ? out.at(-1)! - cap : 0;
  if (over > 0) {
    const first = out[0],
      span = out.at(-1)! - first;
    return out.map((v) => (span > 0 ? first + ((v - first) * Math.max(0, cap - first)) / span : Math.min(v, cap)));
  }
  return out;
}

/**
 * The plan for a scene. `sentences` are the reply's spoken sentences; `carry` is where objects stood when the previous
 * board ended, by ID.
 */
export function directScene(
  scene: BoardScene,
  sentences: readonly string[],
  carry?: ReadonlyMap<string, Pose>,
): Direction {
  const estimates = sentences.map(estimateMs);
  const last = Math.max(0, sentences.length - 1);
  const cueOf = (cue: number) => Math.max(0, Math.min(last, cue));
  const drafts: Draft[] = [];

  // An object whose first show-or-hide action is a show enters with that action; the others enter with their sentence.
  const firstVisibility = new Map<string, SceneAction['do']>();
  for (const a of [...scene.actions].sort((p, q) => p.cue - q.cue || (p.at ?? 0) - (q.at ?? 0)))
    if (a.target && (a.do === 'show' || a.do === 'hide') && !firstVisibility.has(a.target))
      firstVisibility.set(a.target, a.do);

  // Entrances, sentence by sentence.
  const enterAt = new Map<string, { cue: number; at: number; ms: number }>();
  for (let cue = 0; cue <= last; cue++) {
    const sentence = sentences[cue] ?? '';
    const entering = scene.objects.filter((o) => cueOf(o.cue) === cue && firstVisibility.get(o.id) !== 'show');
    const carried = entering.filter((o) => carry?.get(o.id)?.kind === o.kind);
    const fresh = entering.filter((o) => !carried.includes(o));
    for (const o of carried) {
      // Already on the board: it stays, and glides to its new place.
      drafts.push({ kind: 'enter', id: o.id, style: 'fade', from: carry!.get(o.id), cue: 0, at: 0, ms: 700, ease: 'smooth' });
      enterAt.set(o.id, { cue: 0, at: 0, ms: 0 });
    }
    // Named objects enter a moment before their word; the rest fill the first part of the sentence in order.
    const named = fresh.map((o) => spokenAt(sentence, o.label) ?? (o.text ? spokenAt(sentence, o.text) : undefined));
    const unnamed = named.filter((v) => v === undefined).length;
    let slot = 0;
    const wanted = fresh.map((_, i) =>
      // Never at the very start: a fresh drawing waits for the voice to begin.
      named[i] !== undefined ? Math.max(0.02, named[i]! - 0.05) : unnamed > 1 ? 0.02 + (0.55 * slot++) / (unnamed - 1) : 0.04,
    );
    const order = fresh.map((_, i) => i).sort((a, b) => wanted[a] - wanted[b] || a - b);
    const gap = Math.min(0.2, Math.max(0.04, 240 / (estimates[cue] ?? 2000)));
    const times = spaced(order.map((i) => wanted[i]), gap, 0.9);
    order.forEach((i, k) => {
      const o = fresh[i],
        { style, ms } = entrance(o);
      drafts.push({ kind: 'enter', id: o.id, style, cue, at: times[k], ms, ease: style === 'pop' ? 'spring' : 'smooth' });
      enterAt.set(o.id, { cue, at: times[k], ms });
    });
  }

  // Actions: timed as written, or to the word that names their target, and never before the target is drawn.
  const labels = new Map<string, string>([
    ...scene.objects.map((o) => [o.id, o.label] as const),
    ...stageTargets(scene).map((t) => [t.id, t.label] as const),
    ...scene.controls.map((c) => [c.id, c.label] as const),
  ]);
  const flowing = new Map<number, number>();
  scene.actions.forEach((action, index) => {
    const cue = cueOf(action.cue);
    const sentence = sentences[cue] ?? '';
    let at = action.at ?? undefined;
    if (at === undefined) {
      const name = action.target ? labels.get(action.target) : undefined;
      const spoken = name ? spokenAt(sentence, name) : undefined;
      // Unnamed and untimed: after the previous untimed action of this sentence, a beat apart.
      at = spoken !== undefined ? Math.max(0, spoken - 0.03) : Math.min(0.9, (flowing.get(cue) ?? 0.02) + 0.14);
      if (spoken === undefined) flowing.set(cue, at);
    }
    const entered = action.target ? enterAt.get(action.target) : undefined;
    if (entered && entered.cue === cue && action.do !== 'show' && action.do !== 'hide') {
      // Wait until most of the drawing is done.
      const drawn = entered.at + (entered.ms * 0.7) / (estimates[cue] ?? 2000);
      at = Math.max(at, Math.min(0.97, drawn));
    }
    const shows = action.do === 'show';
    const o = shows ? scene.objects.find((x) => x.id === action.target) : undefined;
    const ms = o ? entrance(o).ms : MOTION.has(action.do) ? Math.max(action.ms ? 200 : 0, Math.min(12000, action.ms)) : 0;
    drafts.push({ kind: 'action', index, action, cue, at: Math.max(0, Math.min(1, at)), ms, ease: easeFor(action) });
  });

  // The stage follows the voice: what a sentence names arrives (places, routes, events) and lights up; the light then
  // passes to the next thing named. What the tutor directed itself is left alone.
  const stage = scene.space || scene.orbits ? [] : stageTargets(scene);
  const directed = (id: string, ...kinds: SceneAction['do'][]) => scene.actions.some((a) => a.target === id && kinds.includes(a.do));
  let extra = scene.actions.length;
  const add = (what: 'show' | 'highlight' | 'unhighlight', target: string, cue: number, at: number) =>
    drafts.push({
      kind: 'action',
      index: extra++,
      action: { do: what, cue, at, target, ms: 0 },
      cue,
      at: Math.max(0, Math.min(1, at)),
      ms: 0,
      ease: 'smooth',
    });
  const spokenHere = stage.flatMap((t) =>
    sentences.flatMap((sentence, cue) => {
      const at = namedAt(sentence, [t.label, ...(t.say ?? [])]);
      return at === undefined ? [] : [{ id: t.id, cue, at: Math.max(0, at - 0.02) }];
    }),
  );
  for (const t of stage.filter((x) => x.arrives && !directed(x.id, 'show', 'hide'))) {
    const first = spokenHere.find((s) => s.id === t.id);
    if (first) add('show', t.id, first.cue, Math.max(0.01, first.at - 0.02));
  }
  const lights = spokenHere.filter((s) => !directed(s.id, 'highlight', 'unhighlight')).sort((p, q) => p.cue - q.cue || p.at - q.at);
  lights.forEach((light, i) => {
    add('highlight', light.id, light.cue, light.at);
    // Things named together (a list) stay lit together; the light moves on with the next sentence.
    const next = lights.find((l, k) => k > i && l.cue > light.cue);
    if (next && !lights.some((l) => l.id === light.id && l.cue === next.cue)) add('unhighlight', light.id, next.cue, Math.max(0, next.at - 0.01));
    // Everything is said: the whole picture again, for the closing question.
    if (!next) add('unhighlight', light.id, last, 0.999);
  });

  // The board's own attention, when the tutor directs no camera and nothing else shares the board.
  const staged = hasStage(scene);
  if (!staged && scene.objects.length > 1 && !scene.actions.some((a) => a.do === 'camera')) {
    let leaned = false;
    for (let cue = 0; cue <= last; cue++) {
      const entering = scene.objects.filter((o) => enterAt.get(o.id)?.cue === cue);
      if (!entering.length || (cue === 0 && last === 0)) continue;
      const xs = entering.map((o) => anchorOf(o)[0]),
        ys = entering.map((o) => anchorOf(o)[1]);
      const cx = (Math.min(...xs) + Math.max(...xs)) / 2,
        cy = (Math.min(...ys) + Math.max(...ys)) / 2;
      const to: [number, number] = [BOARD.width / 2 + (cx - BOARD.width / 2) * 0.3, BOARD.height / 2 + (cy - BOARD.height / 2) * 0.3];
      drafts.push({ kind: 'lean', to, zoom: 1.045, cue, at: 0, ms: 1800, ease: 'smooth' });
      leaned = true;
    }
    // The whole board again for the closing question.
    if (leaned)
      drafts.push({ kind: 'lean', to: [BOARD.width / 2, BOARD.height / 2], zoom: 1, cue: last, at: 0.92, ms: 1400, ease: 'smooth' });
  }

  const rank = { lean: 0, enter: 1, action: 2 };
  const beats = drafts
    .map((b, i) => ({ b, i }))
    .sort((p, q) => p.b.cue - q.b.cue || p.b.at - q.b.at || rank[p.b.kind] - rank[q.b.kind] || p.i - q.i)
    .map(({ b }, key) => ({ ...b, key }) as Beat);
  const names = new Set(scene.controls.map((c) => c.id));
  const timed = (source: string | null | undefined) => {
    try {
      return !!source && usesTime(readExpression(source, names, true));
    } catch {
      return false;
    }
  };
  const ambient = scene.objects.some(
    (o) => Object.values(o.bind ?? {}).some(timed) || [...(o.text ?? '').matchAll(PLACEHOLDER)].some((m) => timed(m[1])),
  );
  return { scene, beats, estimates, ambient };
}
