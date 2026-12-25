// The living board for the free open models. ChatGPT reads the whole visual library and every kind of scene with each
// turn (scene-instructions.ts). The free models have 8,000 tokens a minute, so each turn carries only what its step
// needs, written out in full with an example: the same boards, animations and sliders, in a smaller brief.
import { catalogueText, visualLibrary, visualModel, type Area } from '../../../../packages/protocol/src/visual-library.ts';
import { stageKeys } from '../../../../packages/protocol/src/board-scene.ts';
import { DIAGRAMS, drawDiagram } from './diagrams.ts';
import type { Command } from '../../../../packages/protocol/src/live-classroom.ts';

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

/** One turn, for a step taught on the living board. It takes the place of the longer general turn instructions. */
const TURN =
  'Conduct ONE short live tutoring turn in the learner language. The roadmap is context: never script future turns. Read the visible board, recent discussion, experiment state and the student’s latest event. On start, illustrate one idea and invite a prediction. On continue, use the new evidence to choose the next explanation, and never repeat the previous one. On ask or help, answer the student’s question on the board and keep the original task. If heardBeforeInterruption is present the student spoke over you and heard only that part: respond to what they said first. On answer, assess the method, show a mistake in a new way, and clarify when it is ambiguous. Only actual hints or solutions count as assisted. ' +
  'Return plain JSON without markdown: {"action":"demonstrate","cues":[{"say":"one spoken sentence","write":"short caption","focus":"none"}],"question":"one check","why":"why you teach it this way","verdict":"unassessed","assisted":false,"marks":[],"scene":{...}}. action is explain, clarify, demonstrate, experiment, check, advance or choice. verdict is unassessed except on answer (unclear, retry, correct). Write 3 or 4 cues. Each say is one full sentence under 200 characters for the ear, that tells something true and interesting: a cause, a number, a comparison from daily life. Good: "The left ventricle has the thickest wall, because it must push blood all the way to your toes." Bad: "Now I will show the next part." write is under 60 characters, digits allowed. ' +
  'The classroom shows "scene", a living board that performs with your voice: each thing draws itself, moves or lights up at the moment you say its label. So name things in your sentences with exactly the words of their labels. "scene" is required, or the student sees an empty board. marks stays [] and there is no drawing field. ';

const ACTIONS =
  ' "actions":[{"do":"highlight","target":"an id on the board","cue":0}] makes a thing glow. cue is the index of the sentence, counted from 0.';

const DRAWN: Record<string, string> = {
  map: '"scene":{"map":{"region":"world | india | south-asia | asia | middle-east | europe | mediterranean | africa | north-america | south-america | oceania","places":[{"id":"delhi","label":"Delhi","at":[longitude,latitude],"kind":"city | capital | port | battle | monument | event | nature","note":"one fact"}],"routes":[{"id":"march","label":"Salt March","points":[[longitude,latitude],[longitude,latitude]],"tone":"gold"}],"areas":[{"id":"nepal","label":"Nepal","countries":["NPL"],"tone":"mint"}]},"timeline":{"events":[{"id":"e1930","label":"Salt March","when":"March 1930","year":1930,"place":"id of a place, or leave it out","note":"one fact"}]}}. Real terrain with places that drop in, routes that draw themselves and countries that colour in. Use 3 to 6 places with true coordinates, a route when something travels, areas (three-letter country codes) only when countries matter, else []. Give 3 to 6 events in order, or leave timeline out when time does not matter. Tell it as a story with people, causes and consequences.',
  chart: '"scene":{"chart":{"kind":"bar | line | share","title":"...","unit":"...","labels":["..."],"series":[{"id":"a","label":"...","values":[1,2]}],"source":"..."}}. Only figures you are sure of, rounded, with their source.',
  graph: '"scene":{"graph":{"left":-5,"right":5,"bottom":-5,"top":10,"xLabel":"x","yLabel":"y","plots":[{"id":"curve","label":"Parabola","y":"a*x^2 + c"}],"points":[{"id":"vertex","label":"Vertex","x":"0","y":"c"}],"vectors":[]},"controls":[{"id":"a","label":"Steepness","min":-3,"max":3,"step":0.1,"value":1},{"id":"c","label":"Height","min":-4,"max":4,"step":0.5,"value":0}],"actions":[{"do":"set","target":"a","value":2.5,"cue":1},{"do":"highlight","target":"curve","cue":0}]}. Expressions are plain maths in x, t (seconds) and the ids of your controls: "2*sin(x + t)", "sqrt(x)". A point uses controls or t, never x. Give 1 to 3 controls and move them with set actions while you speak, so the student sees the curve change.',
  physics: '"scene":{"physics":{"gravity":{"x":0,"y":9.81},"bodies":[{"id":"ground","shape":"rect","x":5,"y":5,"width":10,"height":0.4,"isStatic":true,"label":"Ground"},{"id":"ball","shape":"circle","x":2,"y":1,"radius":0.3,"mass":1,"vx":2,"vy":0,"restitution":0.7,"color":"#ff7a59","label":"Ball"}],"joints":[],"bindings":[{"controlId":"g","target":"gravityY"}]},"controls":[{"id":"g","label":"Gravity","min":1,"max":20,"step":0.5,"value":9.81,"unit":"m/s²"}],"actions":[{"do":"set","target":"g","value":1.6,"cue":2}]}. A real simulation in metres and seconds, y grows downward, about 10 wide and 5 high. Always a static ground. Every control needs a binding: target is gravityY, mass, friction, restitution, velocityX, velocityY, forceX or forceY, and all but gravityY also need "bodyId".',
  sketch:
    DIAGRAMS +
    ' Only when none of these can show it, draw it yourself: "scene":{"objects":[...],"actions":[...]} on a 900 x 450 board, y down. An object is {id, kind, label, x, y, w, h, r, points, text, size, tone, fill, cue, flow}: circle (centre x,y and r), rect (top left x,y and w,h), line or arrow (points: two [x,y]), path or polygon (3 to 30 points), text (centre x,y, text, size 16 to 48, an emoji makes a good picture). tone: sky, gold, mint, rose, violet or ink. Actions: {"do":"move","target":"id","to":[x,y],"cue":1,"ms":1500}, {"do":"highlight","target":"id","cue":2}.',
};

/** What the board of this step shows, and how to direct it. */
export function plannedVisualInstructions(visual: string | null | undefined, area?: Area) {
  // History happens somewhere: a timeline comes with its map.
  if (visual === 'timeline') visual = 'map';
  if (visual && Object.hasOwn(DRAWN, visual)) return 'For this step: ' + DRAWN[visual] + (visual === 'map' ? ACTIONS : '') + ' ids are lowercase letters, digits and hyphens.';
  const model = visualModel(visual);
  if (!model) return '';
  const others = visualLibrary.filter((m) => m.area === (area ?? model.area) && m.name !== model.name).map((m) => m.name);
  return (
    'For this step the board has a ready-made moving model:\n' +
    catalogueText(undefined, model.name) +
    '\nWrite "scene":{"model":{"name":"' + model.name + '"' + (model.variants ? ',"variant":"..."' : '') + '},"actions":[{"do":"set","target":"slider id","value":number,"cue":1}]}. ' +
    'A part lights up and the camera leans in when you say its name, so every sentence says what one or two parts do, by name. Say names as people do: right atrium, never right-atrium, and never say the word slider.' + ACTIONS +
    ' Move at least one slider with a set action while you talk about what it changes, within its range: open the model up, build it stage by stage, make it faster. Then ask the student to move a slider and predict what happens. ' +
    'Keep this model from turn to turn, with a new part each time. Only when the student asks about something else may you open another: ' + others.join(', ') + '.'
  );
}

/** The turn instructions for a step on the living board, or undefined for steps with a practice board of their own. */
export function sceneTurn(command: Command | undefined, area?: Area) {
  if (!command || command.goal.kind !== 'open') return undefined;
  return TURN + (plannedVisualInstructions(command.goal.visual, area) || plannedVisualInstructions('sketch'));
}

/** The command as the model reads it. The scene before this one is named, not repeated: it can be thousands of tokens. */
export function shorter(command: Command): Command {
  const cut = (reply: unknown) => {
    if (!isObject(reply) || !isObject(reply.scene)) return reply;
    const scene = reply.scene;
    const board = stageKeys.filter((k) => scene[k]).map((k) => (k === 'model' ? scene.model : k));
    return { ...reply, scene: { board, objects: (scene.objects as Json[] | undefined)?.map((o) => o.id) } };
  };
  const { reply, aside } = command.frame;
  return { ...command, frame: { ...command.frame, reply: cut(reply), aside: cut(aside) } } as Command;
}

const slug = (v: unknown) =>
  String(v ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^[^a-z]+|-+$/g, '')
    .slice(0, 36);
const TONES: Record<string, string> = { blue: 'sky', cyan: 'sky', yellow: 'gold', orange: 'gold', green: 'mint', teal: 'mint', red: 'rose', pink: 'rose', purple: 'violet', black: 'ink', gray: 'ink', grey: 'ink', white: 'ink' };
const tones = ['sky', 'gold', 'mint', 'ink', 'rose', 'violet'];
const KINDS: Record<string, string> = { rectangle: 'rect', box: 'rect', square: 'rect', label: 'text', curve: 'path', polyline: 'path', triangle: 'polygon', point: 'dot', oval: 'ellipse' };
const pair = (v: unknown) => (Array.isArray(v) && v.length >= 2 && v.every((n) => typeof n === 'number') ? v.slice(0, 2) : isObject(v) && typeof v.x === 'number' && typeof v.y === 'number' ? [v.x, v.y] : undefined);
const OBJECT = ['id', 'kind', 'label', 'x', 'y', 'w', 'h', 'r', 'points', 'text', 'size', 'tone', 'fill', 'rotation', 'opacity', 'cue', 'flow', 'bind'];

/**
 * The form of a scene as open models write it: another word for a kind or a colour, a missing label, a point as
 * {x, y}, ids with spaces. Nothing is invented; scene-repair.ts still decides what is valid.
 */
export function tidyScene(raw: unknown, planned?: string | null, cues: string[] = []): unknown {
  if (!isObject(raw)) return raw;
  const diagram = drawDiagram(raw.diagram, cues);
  if (diagram) return diagram;
  const model = visualModel(isObject(raw.model) ? String(raw.model.name ?? '') : planned);
  // "rate-slider" is the slider rate, "tricuspid-valve" one of the valves.
  const nearest = (target: string, ids: string[]) =>
    ids.find((i) => i === target) ??
    ids.find((i) => target.startsWith(i + '-') || target.endsWith('-' + i)) ??
    ids.find((i) => i.endsWith('s') && target.split('-').includes(i.slice(0, -1))) ??
    ids.find((i) => i.split('-').includes(target)) ??
    target;
  const list = (v: unknown) => (Array.isArray(v) ? v.filter(isObject) : []);
  const objects = list(raw.objects).map((o) => {
    const kind = KINDS[String(o.kind)] ?? o.kind;
    const words = typeof o.text === 'string' && o.text.trim() ? o.text.trim() : undefined;
    const label = typeof o.label === 'string' && o.label.trim() ? o.label.trim() : (words ?? String(o.id ?? '').replace(/-/g, ' '));
    const out: Json = {
      ...o,
      id: slug(o.id),
      kind,
      label: label.slice(0, 64),
      w: o.w ?? o.width,
      h: o.h ?? o.height,
      r: o.r ?? o.radius,
      tone: tones.includes(o.tone as string) ? o.tone : (TONES[String(o.tone ?? o.color)] ?? 'sky'),
      fill: o.fill === true || (typeof o.fill === 'string' && o.fill !== 'none'),
    };
    if (kind === 'text' || kind === 'equation') out.text = (words ?? label).slice(0, 120);
    if (typeof o.size === 'number') out.size = Math.min(48, Math.max(12, o.size));
    if (Array.isArray(o.points)) out.points = o.points.map(pair).filter(Boolean);
    if ((kind === 'line' || kind === 'arrow') && Array.isArray(out.points)) {
      const points = out.points as unknown[];
      if (points.length > 2) out.kind = 'path';
    }
    return Object.fromEntries(OBJECT.filter((k) => out[k] !== undefined && out[k] !== null).map((k) => [k, out[k]]));
  });
  const actions = list(raw.actions).map((a) => ({
    ...a,
    ...(a.target !== undefined
      ? { target: model ? nearest(slug(a.target), (a.do === 'set' ? model.controls : model.parts).map((x) => x.id)) : slug(a.target) }
      : {}),
    ...(a.to !== undefined ? { to: pair(a.to) } : {}),
    ...(Array.isArray(a.points) ? { points: a.points.map(pair).filter(Boolean) } : {}),
    ...(typeof a.ms === 'number' ? { ms: Math.round(Math.min(20000, Math.max(0, a.ms))) } : {}),
  }));
  const { diagram: _none, ...rest } = raw;
  void _none;
  return { ...rest, objects, actions, controls: list(raw.controls) };
}

/** The words of a reply as people say them: "right atrium", not the id "right-atrium". */
export function spoken(words: string, model: string | null | undefined): string {
  return (visualModel(model)?.parts ?? []).filter((p) => p.id.includes('-')).reduce((s, p) => s.replace(new RegExp('\\b' + p.id + '\\b', 'gi'), (m) => m.replace(/-/g, ' ')), words);
}

/** Whether a scene does what its step promised: its stage, or a drawing with enough in it to be a picture. */
export function delivers(scene: unknown, visual: string | null | undefined): boolean {
  if (!isObject(scene)) return false;
  if (stageKeys.some((k) => scene[k])) return true;
  return (!visual || visual === 'sketch') && Array.isArray(scene.objects) && scene.objects.length >= 5;
}
