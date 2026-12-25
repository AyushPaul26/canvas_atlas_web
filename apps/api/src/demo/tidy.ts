// The free open models write teaching turns and roadmaps that are nearly right: an empty caption, a focus of "right",
// a diagram mark with no label, a step "value" of null. ChatGPT models follow the format exactly. These repairs only
// fix the form, never the teaching: what cannot be repaired is dropped, and the classroom's own checks still decide.
import { spoken, tidyScene } from './scenes.ts';

type Json = Record<string, unknown>;

const FOCUS = ['top', 'left', 'both', 'total', 'none'];
const ACTIONS = ['explain', 'clarify', 'demonstrate', 'experiment', 'check', 'advance', 'choice'];
const VERDICTS = ['unassessed', 'unclear', 'retry', 'correct'];
const SHAPES = ['box', 'circle', 'text'];
const KINDS = ['line', 'arrow', 'box', 'ellipse', 'path', 'label'];
const TONES = ['sky', 'gold', 'mint', 'ink'];

/** What the free models forget when they plan: every step needs a picture this classroom can show. */
export const OUTLINE_RULES =
  ' Every goal of kind open has a "visual", never null; prefer a ready-made model, map, graph, chart or physics over sketch. A graph with sliders also suits supply and demand, growth and savings. The student has only this board and their own words: never plan a video, a worksheet, homework or group work. Write titles a child wants to open, such as "Why the rocket goes up" instead of "Identify forces".';

/** Extra format rules for open models, added to the turn instructions. */
export const TURN_FORMAT_RULES =
  ' Strict format: focus is exactly one of top, left, both, total or none. Never write an empty string: leave out write when there is nothing to write. Every mark and drawing shape has a short non-empty label. marks and drawing are top-level fields, never inside a cue. ids are lowercase letters, digits and hyphens, starting with a letter. Each mark has its own column and row. When the event is an answer, grade it: verdict correct when it meets the goal’s evidence, retry when it is wrong, unclear only when you cannot tell.';

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);
const whole = (v: unknown, low: number, high: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(high, Math.max(low, Math.round(v))) : undefined;
const slug = (v: unknown) => {
  if (typeof v !== 'string') return undefined;
  const s = v
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^[^a-z]+/, '')
    .slice(0, 36);
  return s && s !== 'constructor' ? s : undefined;
};

const GOAL_KINDS = ['square', 'garden', 'estimate', 'equation', 'parabola', 'earth', 'open', 'fraction'];

/** A roadmap's form: the small model writes "value": null in every step, others a page of 0 or too many steps. */
export function tidyOutline(raw: unknown): unknown {
  if (isObject(raw) && !Array.isArray(raw.goals) && isObject(raw.outline)) raw = raw.outline;
  if (!isObject(raw)) return raw;
  const goals: Json[] = [];
  for (const g of Array.isArray(raw.goals) ? raw.goals.filter(isObject) : []) {
    const title = text(g.title, 120),
      objective = text(g.objective, 180),
      evidence = text(g.evidence, 180);
    if (!title || !objective || !evidence || goals.length === 5) continue;
    const value = whole(g.value, 1, 144),
      minutes = whole(g.minutes, 1, 15);
    let kind = GOAL_KINDS.includes(g.kind as string) ? (g.kind as string) : 'open';
    // A square or garden step draws a square number of tiles: without one it is taught as an open step.
    if (['square', 'garden'].includes(kind) && !(value && value >= 4 && Number.isInteger(Math.sqrt(value))))
      kind = 'open';
    goals.push({
      title,
      objective,
      evidence,
      kind,
      ...(value ? { value } : {}),
      ...(minutes ? { minutes } : {}),
      // A page that does not exist is left out rather than moved to another page.
      page: Number.isInteger(g.page) && (g.page as number) >= 1 && (g.page as number) <= 40 ? g.page : null,
      ...(slug(g.visual) ? { visual: slug(g.visual) } : {}),
    });
  }
  const title = text(raw.title, 120);
  return {
    title: title ?? raw.title,
    subject: text(raw.subject, 120) ?? title,
    reason: text(raw.reason, 300) ?? raw.reason,
    ...(['science', 'maths', 'social'].includes(raw.area as string) ? { area: raw.area } : {}),
    goals,
  };
}

/** A study pack's form: points given as one string, an answer given as its text or letter, a lone option. */
export function tidyStudy(raw: unknown): unknown {
  // A pack wrapped in one more object, as {"study": {...}}.
  if (isObject(raw) && !Array.isArray(raw.ideas)) raw = [raw.study, raw.pack].find(isObject) ?? raw;
  if (!isObject(raw)) return raw;
  const list = (v: unknown) => (Array.isArray(v) ? v : typeof v === 'string' ? [v] : []);
  const ideas: Json[] = [];
  for (const i of list(raw.ideas).filter(isObject)) {
    const title = text(i.title, 90),
      points = list(i.points)
        .map((p) => text(p, 240))
        .filter((p): p is string => !!p)
        .slice(0, 3);
    if (!title || !points.length || ideas.length === 7) continue;
    const say = text(i.say, 260),
      term = text(i.term, 48),
      meaning = text(i.meaning, 160);
    ideas.push({
      title,
      points,
      ...(say ? { say } : {}),
      ...(term ? { term } : {}),
      ...(term && meaning ? { meaning } : {}),
      ...(typeof i.step === 'string' && /^[a-z0-9-]{1,48}$/.test(i.step) ? { step: i.step } : {}),
    });
  }
  const watch = list(raw.watch)
    .filter(isObject)
    .map((w) => ({ mistake: text(w.mistake, 240), fix: text(w.fix, 240) }))
    .filter((w) => w.mistake && w.fix)
    .slice(0, 3);
  const quiz: Json[] = [];
  for (const q of list(raw.quiz).filter(isObject)) {
    const question = text(q.question, 240);
    const options = [
      ...new Set(
        list(q.options)
          .map((o) => text(o, 90))
          .filter((o): o is string => !!o),
      ),
    ].slice(0, 4);
    const named = typeof q.answer === 'string' ? q.answer.trim().toLowerCase() : '';
    const answer =
      typeof q.answer === 'number'
        ? q.answer
        : /^[a-d]$/.test(named)
          ? named.charCodeAt(0) - 97
          : options.findIndex((o) => o.toLowerCase() === named);
    const choices = options.length >= 2 ? options : [];
    if (
      !question ||
      quiz.length === 4 ||
      (choices.length && !(Number.isInteger(answer) && answer >= 0 && answer < choices.length))
    )
      continue;
    const why = text(q.why, 240) ?? (choices.length ? 'The answer is ' + choices[answer] + '.' : undefined);
    if (!why) continue;
    quiz.push({ question, options: choices, answer: choices.length ? answer : 0, why });
  }
  const next = text(raw.next, 240),
    hook = text(raw.hook, 160),
    recap = text(raw.recap, 240);
  return {
    title: text(raw.title, 120) ?? raw.title,
    summary: text(raw.summary, 300) ?? (ideas[0]?.points as string[] | undefined)?.[0] ?? raw.summary,
    ...(hook ? { hook } : {}),
    ...(recap ? { recap } : {}),
    ideas,
    watch,
    quiz,
    ...(next ? { next } : {}),
  };
}

/** `planned` is the visual the roadmap chose for this step, when it is taught on the living board. */
export function tidyTurn(raw: unknown, planned?: string | null): unknown {
  if (!isObject(raw)) return raw;
  const stage = isObject(raw.scene) && isObject(raw.scene.model) ? String(raw.scene.model.name ?? '') : planned;
  const say_ = (v: unknown) => (typeof v === 'string' ? spoken(v, stage) : v);
  const marks: Json[] = Array.isArray(raw.marks) ? raw.marks.filter(isObject) : [];
  const drawing: Json[] = Array.isArray(raw.drawing) ? raw.drawing.filter(isObject) : [];
  const cues: Json[] = [];
  for (const c of Array.isArray(raw.cues) ? raw.cues.filter(isObject) : []) {
    if (cues.length === 4) break;
    // Marks or shapes given inside a cue belong to the board, shown with that cue.
    for (const [list, into] of [
      [c.marks, marks],
      [c.drawing, drawing],
    ] as const)
      if (Array.isArray(list)) for (const m of list.filter(isObject)) into.push({ ...m, cue: cues.length });
    const write = text(say_(c.write), 120);
    const say = text(say_(c.say), 300) ?? write;
    if (!say) continue;
    cues.push({
      say,
      ...(write ? { write } : {}),
      focus: FOCUS.includes(c.focus as string) ? c.focus : 'none',
    });
  }
  const last = Math.max(0, cues.length - 1);
  const ids = new Set<string>(),
    cells = new Set<number>();
  const board: Json[] = [];
  for (const m of marks) {
    const id = slug(m.id),
      label = text(m.label, 66);
    const column = whole(m.column, 0, 2) ?? 0,
      row = whole(m.row, 0, 2) ?? 0;
    if (!id || !label || ids.has(id) || cells.has(row * 3 + column) || board.length === 9) continue;
    const from = slug(m.from);
    board.push({
      id,
      label,
      column,
      row,
      shape: SHAPES.includes(m.shape as string) ? m.shape : 'box',
      from: from && ids.has(from) ? from : null,
      cue: whole(m.cue, 0, last) ?? 0,
    });
    ids.add(id);
    cells.add(row * 3 + column);
  }
  const shapes: Json[] = [];
  for (const s of drawing) {
    const id = slug(s.id),
      kind = s.kind as string;
    if (!id || ids.has(id) || !KINDS.includes(kind) || shapes.length === 24) continue;
    const points = (Array.isArray(s.points) ? s.points : [])
      .filter((p): p is number[] => Array.isArray(p) && typeof p[0] === 'number' && typeof p[1] === 'number')
      .map(([x, y]) => [Math.min(900, Math.max(0, x)), Math.min(450, Math.max(0, y))])
      .slice(0, 48);
    const need = kind === 'label' ? 1 : 2;
    if (points.length < need) continue;
    const label = text(s.label, 64) ?? (kind === 'label' ? undefined : id.replace(/-/g, ' '));
    if (!label) continue;
    shapes.push({
      id,
      kind,
      points: kind === 'path' ? points : points.slice(0, need),
      label,
      tone: TONES.includes(s.tone as string) ? s.tone : 'sky',
      cue: whole(s.cue, 0, last) ?? 0,
    });
    ids.add(id);
  }
  const board_ = isObject(raw.board)
    ? Object.fromEntries(
        (['rows', 'variable'] as const)
          .filter((k) => typeof (raw.board as Json)[k] === 'number')
          .map((k) => [k, Math.round((raw.board as Json)[k] as number)]),
      )
    : undefined;
  return {
    action: ACTIONS.includes(raw.action as string) ? raw.action : 'explain',
    cues,
    marks: board,
    ...(shapes.length ? { drawing: shapes } : {}),
    // The scene has a repair of its own, which keeps what is valid (scene-repair.ts).
    ...(isObject(raw.scene) ? { scene: tidyScene(raw.scene, planned, cues.map((c) => String(c.say))) } : {}),
    ...(board_ && Object.keys(board_).length ? { board: board_ } : {}),
    question: text(say_(raw.question), 240) ?? raw.question,
    verdict: VERDICTS.includes(raw.verdict as string) ? raw.verdict : 'unassessed',
    why: text(raw.why, 300) ?? raw.why,
    assisted: raw.assisted === true,
    // Checked whole or dropped by checkMistake (teaching/mistakes.ts).
    ...(raw.mistake ? { mistake: raw.mistake } : {}),
    ...(raw.recalled ? { recalled: raw.recalled } : {}),
  };
}
