// The storyboard of the reel: one lesson told again in exactly sixty seconds. It opens with the question, performs every
// step the student reached on the same living visuals the lesson used, returns to what they asked and got wrong, checks
// one idea, and ends with the whole story in one picture.
//
// Pure: the same lesson and study pack always give the same film, so it can be paused, replayed, recorded and tested.
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Study } from '../../../../../packages/protocol/src/study';
import { hasStage, stageKeys, type BoardScene, type SceneAction } from '../../../../../packages/protocol/src/board-scene';
import { lessonStudy, reached } from './pack';
import { cards, replyScene, stepScene } from './step-scene';

export const FILM = 60;
export type FilmLine = { text: string; from: number; to: number };
export type Shot = {
  id: string;
  kind: 'hook' | 'teach' | 'asked' | 'watch' | 'quiz' | 'story';
  /** Seconds into the film. */
  from: number;
  to: number;
  kicker: string;
  title: string;
  /** What is said and captioned, in order. The scene's sentences are these lines. */
  lines: FilmLine[];
  scene?: BoardScene;
  /** Shots with the same stage share one picture: the camera stays with it instead of starting again. */
  stage?: string;
  term?: { word: string; meaning?: string };
  /** For a quick check: which question, and when its answer appears by itself. */
  quiz?: number;
  reveal?: number;
  /** The one thing to keep from this step, for the closing picture. */
  takeaway?: string;
  mistake?: string;
  fix?: string;
};
export type Film = { title: string; subject: string; steps: string[]; shots: Shot[]; seconds: number };

/** Words a second at a natural, lively pace. */
export const PACE = 2.55;
export const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;
const sentences = (s: string) => (s.match(/[^.!?]+(?:[.!?]+(?=\s|$)|[.!?]+|$)/g) ?? [s]).map((x) => x.trim()).filter(Boolean);

/** A sentence within `max` words: whole when it fits, otherwise cut where a clause ends, never in the middle of one. */
export function brief(sentence: string, max: number) {
  const words = sentence.trim().split(/\s+/);
  if (words.length <= max) return sentence.trim();
  let cut = 0;
  // "When you push the box, it slides": the first comma does not end a thought.
  const waits = /^(?:when|if|as|while|because|since|after|before|once)$/i.test(words[0]) ? words.findIndex((w) => /,$/.test(w)) + 1 : 0;
  for (let i = Math.max(3, waits + 1, Math.ceil(max * 0.4)); i <= max; i++)
    if (/[,;:—–]$/.test(words[i - 1]) || /^(?:—|–|because|so|which|while|where|but|until|when)$/i.test(words[i])) cut = i;
  if (cut) return words.slice(0, cut).join(' ').replace(/[\s,;:—–]+$/, '') + '.';
  // Nothing to cut at: a slightly long sentence is better than half of one.
  return words.length <= max * 1.5 ? sentence.trim() : words.slice(0, max).join(' ').replace(/[\s,;:—–.]+$/, '') + '…';
}
/** As many of the sentences as fit in `budget` words, at least one, in at most three captions. */
function fit(texts: string[], budget: number) {
  const out: string[] = [];
  let left = budget;
  for (const s of texts.flatMap(sentences)) {
    if (out.length === 3) break;
    const n = wordCount(s);
    if (out.length && n > left) {
      // A later sentence comes in shortened only when a real part of it fits.
      if (left < 6) break;
      const short = brief(s, left);
      if (wordCount(short) > left || short.endsWith('…')) break;
      out.push(short);
      break;
    }
    // A first sentence a little over is said whole, slightly faster: cutting it could change what it says.
    const line = brief(s, Math.max(5, out.length ? left : Math.round(left * 1.35)));
    out.push(line);
    left -= wordCount(line);
    if (left < 4) break;
  }
  return out;
}

/** The scene with its sentences retold in `m` lines: what came with sentence k comes with the line in its place. */
export function retime(scene: BoardScene, n: number, m: number): BoardScene {
  const shift = (cue: number, at?: number | null) => {
    const place = (Math.min(cue, n - 1) * m) / n,
      line = Math.min(m - 1, Math.floor(place + 1e-9));
    return { cue: line, at: at == null || m >= n ? (at ?? undefined) : Math.min(0.95, place - line + (at * m) / n) };
  };
  return {
    ...scene,
    objects: scene.objects.map((o) => ({ ...o, cue: shift(o.cue).cue })),
    actions: scene.actions.map((a) => ({ ...a, ...shift(a.cue, a.at) })),
  };
}
// Models that can open, unfold or build themselves do it once when the teacher moved nothing: [slider, start, end].
const SHOWS: [string, number | undefined, number][] = [
  ['grow', 5, 100],
  ['built', 5, 100],
  ['proof', undefined, 1],
  ['unfold', undefined, 0.75],
  ['journey', undefined, 100],
  ['unzip', undefined, 0.8],
  ['explode', undefined, 0.6],
  ['inside', undefined, 0.6],
];
/** `turn` picks another slider each time the same model comes back, so it never does the same thing twice. */
function enliven(scene: BoardScene, lines: number, turn: number): BoardScene {
  if (!scene.model || scene.actions.some((a) => a.do === 'set')) return scene;
  const able = SHOWS.filter(([id, , end]) => scene.controls.some((c) => c.id === id && (c.value < end - 0.2 || id === 'grow' || id === 'built')));
  if (!able.length) return scene;
  const [target, start, value] = able[turn % able.length];
  const move: SceneAction = { do: 'set', target, value, cue: lines - 1, at: lines > 1 ? 0.05 : 0.35, ms: 1900 };
  return {
    ...scene,
    controls: start === undefined ? scene.controls : scene.controls.map((c) => (c.id === target ? { ...c, value: start } : c)),
    actions: [...scene.actions, move],
  };
}
const stageOf = (s: BoardScene, id: string) =>
  s.model ? 'model-' + s.model.name + '-' + (s.model.variant ?? '') + '-' + (s.model.formula ?? '') : hasStage(s) ? stageKeys.find((k) => s[k]) + '-' + id : 'board-' + id;

type Part = { step: string; kind: 'teach' | 'asked'; title: string; texts: string[]; full: string[]; scene?: BoardScene; term?: Shot['term']; takeaway?: string };

/** What the film shows for each step, and for the student's own questions where there is time. */
function parts(l: Lesson, pack: Study): Part[] {
  const steps = reached(l);
  const own = lessonStudy(l);
  const loose = pack.ideas.filter((d) => !steps.some((s) => s.id === d.step));
  const main: Part[] = [],
    more: Part[] = [];
  for (const step of steps) {
    const idea = pack.ideas.find((d) => d.step === step.id) ?? loose.shift() ?? own.ideas.find((d) => d.step === step.id);
    const turns = l.tutor?.log.filter((e) => e.step === step.id) ?? [];
    const kept = l.tutor?.frames[step.id]?.reply;
    const shown = (turns.length ? turns.map((e) => ({ e, reply: e.reply })) : kept ? [{ e: undefined, reply: kept }] : []).map((x) => ({ ...x, scene: replyScene(x.reply) }));
    // A stage says more than a drawing, and the first telling more than a repair.
    const first = shown.find((x) => x.scene && hasStage(x.scene)) ?? shown.find((x) => x.scene);
    const replies = shown.map((x) => x.reply);
    const scene = first?.scene ?? stepScene(step, replies) ?? cards(idea ? [idea.term, ...idea.points].flatMap((p) => (p ? [brief(p, 7)] : [])) : []);
    const full = (first?.reply ?? replies[0])?.cues.map((c) => c.say) ?? step.cues;
    main.push({
      step: step.id,
      kind: 'teach',
      title: idea?.title ?? step.goal?.title ?? step.title,
      texts: idea?.say ? [idea.say] : (idea?.points ?? full),
      full,
      scene,
      takeaway: brief(idea?.points[0] ?? full[0], 12),
      ...(idea?.term ? { term: { word: idea.term, ...(idea.meaning ? { meaning: idea.meaning } : {}) } } : {}),
    });
    for (const x of shown) {
      if (!x.e || x === first || !x.scene || !['ask', 'example', 'deeper', 'simplify', 'experiment'].includes(x.e.event.kind)) continue;
      const asked = x.e.event.kind === 'ask' && x.e.event.text.trim();
      more.push({ step: step.id, kind: 'asked', title: asked ? brief(asked, 14) : x.reply.cues.find((c) => c.write)?.write || (idea?.title ?? step.title), texts: x.reply.cues.map((c) => c.say), full: x.reply.cues.map((c) => c.say), scene: x.scene, takeaway: brief(sentences(x.reply.cues[0].say)[0], 12) });
    }
  }
  // Questions the student asked come before other extra turns; all return to their own step's place.
  const room = Math.max(0, Math.min(3, 6 - main.length));
  const extra = more.sort((a, b) => +b.title.endsWith('?') - +a.title.endsWith('?')).slice(0, room);
  return main.flatMap((m) => [m, ...extra.filter((x) => x.step === m.step)]);
}

/** The film for a lesson: shots that follow one another without a gap and last sixty seconds together. */
export function makeFilm(l: Lesson, pack: Study): Film {
  const teach = parts(l, pack),
    n = teach.length;
  const watch = pack.watch.slice(0, n <= 2 ? 2 : 1);
  // One check in a full film; a short lesson leaves time for more. Questions with choices come first.
  const quiz = pack.quiz
    .map((q, i) => ({ q, i }))
    .sort((a, b) => +!!b.q.options.length - +!!a.q.options.length || a.i - b.i)
    .slice(0, n <= 2 ? 3 : n === 3 ? 2 : 1);
  const seconds = { hook: 4.4, watch: n >= 6 ? 4.6 : 5.6, quiz: 8, story: 6.4 };
  const pool = FILM - seconds.hook - seconds.story - watch.length * seconds.watch - quiz.length * seconds.quiz;
  const budget = Math.floor((pool / n - 0.7) * PACE);
  const told = teach.map((p) => {
    const words = p.full.reduce((sum, s) => sum + wordCount(s), 0);
    // With time to spare, the teacher's own sentences are performed as they were in the lesson.
    const whole = p.full.length <= 4 && words <= budget && words >= 8;
    const lines = whole ? p.full : fit(p.texts, budget);
    return { p, lines, words: lines.reduce((sum, s) => sum + wordCount(s), 0) };
  });
  const weight = told.reduce((sum, t) => sum + t.words + 5, 0);

  const shots: Shot[] = [];
  let at = 0;
  const add = (shot: Omit<Shot, 'from' | 'to' | 'lines' | 'id'>, length: number, texts: string[], within: [number, number] = [0.25, length - 0.35]) => {
    const total = texts.reduce((sum, s) => sum + wordCount(s) + 1.5, 0);
    let from = at + within[0];
    const lines = texts.map((text) => {
      const line = { text, from, to: from + ((within[1] - within[0]) * (wordCount(text) + 1.5)) / total };
      from = line.to;
      return line;
    });
    shots.push({ ...shot, id: 'shot-' + shots.length, from: at, to: at + length, lines });
    at += length;
  };

  const asked = l.prompt.trim();
  add({ kind: 'hook', kicker: l.plan.subject, title: pack.title }, seconds.hook, [
    pack.hook ? brief(pack.hook, 13) : asked.endsWith('?') && wordCount(asked) <= 13 ? asked : pack.title.replace(/[.!?]+$/, '') + ', in sixty seconds.',
  ]);
  const seen = new Map<string, number>();
  told.forEach(({ p, lines, words }, i) => {
    const length = (pool * (words + 5)) / weight;
    let scene = p.scene;
    const stage = scene && stageOf(scene, String(i));
    if (scene && stage) {
      const turn = seen.get(stage) ?? 0;
      seen.set(stage, turn + 1);
      // The reel has its own camera for drawings (Reel.tsx), made for a tall screen.
      if (!hasStage(scene)) scene = { ...scene, actions: scene.actions.filter((a) => a.do !== 'camera') };
      scene = enliven(retime(scene, p.full.length, lines.length), lines.length, turn);
    }
    add(
      { kind: p.kind, kicker: p.kind === 'asked' ? (p.title.endsWith('?') ? 'You asked' : 'Another look') : 'Step ' + (1 + told.slice(0, i).filter((t) => t.p.kind === 'teach').length) + ' of ' + told.filter((t) => t.p.kind === 'teach').length, title: p.title, scene, stage, term: p.term, takeaway: p.takeaway },
      length,
      lines,
    );
  });
  for (const w of watch)
    add({ kind: 'watch', kicker: 'Watch out', title: 'A mistake to remember', mistake: brief(w.mistake, 16), fix: brief(w.fix, 16) }, seconds.watch, [brief(w.mistake, 9), brief(w.fix, 11)]);
  for (const { q, i } of quiz) {
    const reveal = 5.2;
    const start = at;
    add({ kind: 'quiz', kicker: 'Quick check', title: q.question, quiz: i, reveal: start + reveal }, seconds.quiz, [q.question], [0.2, reveal - 0.6]);
    const why = brief(q.why, 9);
    shots.at(-1)!.lines.push({ text: why, from: start + reveal + 0.15, to: start + seconds.quiz - 0.1 });
  }
  const last = FILM - at;
  add({ kind: 'story', kicker: 'The whole story', title: pack.title }, last, [pack.recap ? brief(pack.recap, 18) : 'And that is the whole story. Now you can tell it yourself!']);
  shots.at(-1)!.to = FILM;
  return { title: pack.title, subject: l.plan.subject, steps: teach.filter((p) => p.kind === 'teach').map((p) => p.title), shots, seconds: FILM };
}

/** The shot and the line at a moment of the film. */
export function momentAt(film: Film, t: number) {
  const i = Math.max(0, film.shots.findLastIndex((s) => s.from <= t + 1e-6));
  const shot = film.shots[i];
  const line = Math.max(0, shot.lines.findLastIndex((x) => x.from <= t + 1e-6));
  return { index: i, shot, line };
}
