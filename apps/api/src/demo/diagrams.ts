// Diagrams for the free open models. They explain well and draw badly, so for a process, a cycle, a comparison, a set
// of causes or the forces on a body they only say what belongs in it. The picture is laid out here, as ordinary scene
// objects and actions: the same living board, drawn neatly every time.
type Json = Record<string, unknown>;
type Item = { label: string; icon?: string; note?: string };
type Tone = 'sky' | 'gold' | 'mint' | 'rose' | 'violet' | 'ink';
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const TONES: Tone[] = ['sky', 'mint', 'gold', 'rose', 'violet'];

export const DIAGRAMS = '"scene":{"diagram":{...}}, laid out and animated for you. Pick the kind that fits: ' +
  '{"kind":"flow","items":[...]} 3 to 5 steps of a process or causes and effects in order; ' +
  '{"kind":"cycle","items":[...]} 3 to 6 stages that come round again; ' +
  '{"kind":"hub","centre":{...},"items":[...]} 3 to 6 parts, causes or examples around one idea; ' +
  '{"kind":"compare","items":[{"label":"...","icon":"...","points":["...","..."]},{...}]} two things side by side, 2 to 4 points each; ' +
  '{"kind":"forces","centre":{"label":"Rocket","icon":"🚀"},"forces":[{"label":"Thrust","direction":"up","size":3},{"label":"Gravity","direction":"down","size":1}]} pushes and pulls on one body, direction up, down, left or right, size 1 to 3: the body moves the way it is pushed most. ' +
  'An item is {"label":"1 to 3 words","icon":"one emoji that shows it","note":"up to 6 words"}. Every label is spoken in your sentences, in order.';

const words = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().replace(/\s+/g, ' ').slice(0, max).trim() : undefined);
/** One picture character, or nothing: words in its place would not fit. */
const picture = (v: unknown) => {
  const first = typeof v === 'string' ? [...new Intl.Segmenter().segment(v.trim())][0]?.segment : undefined;
  return first && /\p{Extended_Pictographic}/u.test(first) ? first : undefined;
};
const item = (v: unknown): Item | undefined => {
  if (typeof v === 'string') v = { label: v };
  if (!isObject(v)) return undefined;
  const label = words(v.label ?? v.title ?? v.name, 40);
  return label ? { label, icon: picture(v.icon ?? v.emoji), note: words(v.note ?? v.text, 60) } : undefined;
};

/** Text in lines that fit a width, at most `most` of them. The hand font takes about half its size per letter. */
function lines(text: string, width: number, size: number, most: number): string[] {
  const room = Math.max(6, Math.floor(width / (size * 0.5)));
  const out: string[] = [];
  for (const word of text.split(' ')) {
    const last = out.at(-1);
    if (last !== undefined && (last + ' ' + word).length <= room) out[out.length - 1] = last + ' ' + word;
    else out.push(word.slice(0, room));
  }
  return out.slice(0, most);
}

/** The scene for a diagram, or undefined when there is too little in it. `cues` are the spoken sentences. */
export function drawDiagram(raw: unknown, cues: string[]): { objects: Json[]; actions: Json[]; controls: Json[] } | undefined {
  if (!isObject(raw)) return undefined;
  const objects: Json[] = [],
    actions: Json[] = [];
  const last = Math.max(0, Math.min(3, cues.length - 1));
  const said = cues.slice(0, 4).map((c) => c.toLowerCase());
  let reached = 0;
  /** The sentence that first names a thing. Unnamed things keep pace with their neighbours. */
  const cueOf = (label: string, i: number, n: number) => {
    const name = label.toLowerCase();
    let at = said.findIndex((s) => s.includes(name));
    if (at < 0) at = said.findIndex((s) => name.split(' ').some((w) => w.length > 4 && s.includes(w)));
    if (at < 0) at = Math.max(reached, Math.floor((i * (last + 1)) / n));
    return (reached = Math.min(last, at));
  };
  const put = (o: Json) => objects.push(o);
  const write = (id: string, label: string, text: string, x: number, y: number, width: number, size: number, tone: Tone, cue: number, most = 2) => {
    const rows = lines(text, width, size, most);
    rows.forEach((row, i) => put({ id: id + '-' + (i + 1), kind: 'text', label, text: row, x, y: y + i * size * 1.15, size, tone, cue }));
    return y + rows.length * size * 1.15;
  };
  const card = (id: string, it: Item, x: number, y: number, w: number, h: number, tone: Tone, cue: number) => {
    put({ id, kind: 'rect', label: it.label, x, y, w, h, tone, cue });
    const big = h > 130,
      size = big ? 24 : 19,
      mid = x + w / 2;
    const rows = lines(it.label, w - 14, size, 2).length,
      notes = it.note ? lines(it.note, w - 14, big ? 18 : 15, big ? 3 : 1).length : 0;
    const tall = (it.icon ? (big ? 58 : 36) : 0) + rows * size * 1.15 + notes * (big ? 18 : 15) * 1.15 + (notes ? 5 : 0);
    let top = y + (h - tall) / 2;
    if (it.icon) {
      put({ id: id + '-icon', kind: 'text', label: it.label, text: it.icon, x: mid, y: top + (big ? 25 : 15), size: big ? 46 : 28, tone: 'ink', cue });
      top += big ? 58 : 36;
    }
    top = write(id + '-name', it.label, it.label, mid, top + size / 2, w - 14, size, tone, cue);
    if (it.note) write(id + '-note', it.label, it.note, mid, top + 3, w - 14, big ? 18 : 15, 'ink', cue, big ? 3 : 1);
    actions.push({ do: 'highlight', target: id, cue });
  };
  const arrow = (id: string, label: string, from: number[], to: number[], tone: Tone, cue: number) => put({ id, kind: 'arrow', label, points: [from, to], tone, flow: true, cue });
  const items = (Array.isArray(raw.items) ? raw.items : Array.isArray(raw.steps) ? raw.steps : []).map(item).filter((i): i is Item => !!i);
  const centre = item(raw.centre ?? raw.center ?? raw.body);

  if (raw.kind === 'forces') {
    const DIRECTIONS: Record<string, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const taken = new Set<string>();
    const forces = (Array.isArray(raw.forces) ? raw.forces : []).filter(isObject).flatMap((f) => {
      const label = words(f.label, 28),
        way = String(f.direction).toLowerCase();
      if (!label || !Object.hasOwn(DIRECTIONS, way) || taken.has(way)) return [];
      taken.add(way);
      return [{ label, way: DIRECTIONS[way], size: Math.min(3, Math.max(0.5, Number(f.size) || 1)) }];
    });
    if (!centre || !forces.length) return undefined;
    const [cx, cy, r] = [450, 225, 58];
    put({ id: 'body', kind: 'circle', label: centre.label, x: cx, y: cy, r, tone: 'violet', cue: 0 });
    if (centre.icon) put({ id: 'body-icon', kind: 'text', label: centre.label, text: centre.icon, x: cx, y: cy, size: 48, tone: 'ink', cue: 0 });
    else write('body-name', centre.label, centre.label, cx, cy, 100, 20, 'violet', 0);
    const net = [0, 0];
    forces.forEach((f, i) => {
      const [dx, dy] = f.way,
        cue = cueOf(f.label, i, forces.length),
        long = (dy ? 38 : 70) + f.size * (dy ? 26 : 56);
      net[0] += dx * f.size;
      net[1] += dy * f.size;
      const tip = [cx + dx * (r + 8 + long), cy + dy * (r + 8 + long)];
      arrow('force-' + (i + 1), f.label, [cx + dx * (r + 8), cy + dy * (r + 8)], tip, TONES[i], cue);
      put({ id: 'push-' + (i + 1), kind: 'text', label: f.label, text: f.label, x: dy ? tip[0] + 24 + f.label.length * 5.5 : tip[0] + dx * (14 + f.label.length * 5.5), y: dy ? tip[1] - dy * 14 : tip[1], size: 22, tone: TONES[i], cue });
      actions.push({ do: 'highlight', target: 'force-' + (i + 1), cue });
    });
    // The body goes the way it is pushed most; balanced forces leave it still.
    const pull = Math.hypot(net[0], net[1]);
    if (pull > 0.01)
      for (const o of [...objects]) {
        const [x, y] = Array.isArray(o.points) ? (o.points[0] as number[]) : [o.x as number, o.y as number];
        actions.push({ do: 'move', target: o.id, to: [x + (net[0] / pull) * 60, y + (net[1] / pull) * 32], cue: last, ms: 1800, at: 0.35 });
      }
    return { objects, actions, controls: [] };
  }

  if (raw.kind === 'compare') {
    const both = (Array.isArray(raw.items) ? raw.items : []).filter(isObject).slice(0, 2);
    if (both.length < 2) return undefined;
    both.forEach((side, i) => {
      const it = item(side);
      if (!it) return;
      const x = i ? 480 : 40,
        tone = TONES[i ? 2 : 0],
        cue = cueOf(it.label, i, 2);
      put({ id: 'side-' + (i + 1), kind: 'rect', label: it.label, x, y: 34, w: 380, h: 382, tone, cue });
      if (it.icon) put({ id: 'side-' + (i + 1) + '-icon', kind: 'text', label: it.label, text: it.icon, x: x + 190, y: 78, size: 46, tone: 'ink', cue });
      write('side-' + (i + 1) + '-name', it.label, it.label, x + 190, it.icon ? 126 : 84, 350, 26, tone, cue, 1);
      actions.push({ do: 'highlight', target: 'side-' + (i + 1), cue });
      const points = (Array.isArray(side.points) ? side.points : []).map((p) => words(p, 72)).filter((p): p is string => !!p).slice(0, 4);
      let y = 176;
      points.forEach((p, n) => {
        y = write('side-' + (i + 1) + '-p' + (n + 1), it.label, p, x + 190, y, 350, 21, 'ink', cue) + 16;
      });
    });
    return objects.length > 4 ? { objects, actions, controls: [] } : undefined;
  }

  if (raw.kind === 'hub') {
    const around = items.slice(0, 6);
    if (!centre || around.length < 2) return undefined;
    put({ id: 'centre-idea', kind: 'circle', label: centre.label, x: 450, y: 225, r: 78, tone: 'gold', cue: 0 });
    if (centre.icon) put({ id: 'centre-icon', kind: 'text', label: centre.label, text: centre.icon, x: 450, y: 200, size: 46, tone: 'ink', cue: 0 });
    write('centre-name', centre.label, centre.label, 450, centre.icon ? 246 : 218, 132, 19, 'gold', 0);
    const left = Math.ceil(around.length / 2);
    around.forEach((it, i) => {
      const onLeft = i < left,
        n = onLeft ? left : around.length - left,
        row = onLeft ? i : i - left,
        h = n > 2 ? 118 : 150,
        y = 225 + (row - (n - 1) / 2) * (h + 18) - h / 2,
        x = onLeft ? 34 : 646,
        cue = cueOf(it.label, i, around.length);
      card('part-' + (i + 1), it, x, y, 220, h, TONES[i % 5], cue);
      const from = [onLeft ? 260 : 640, y + h / 2],
        far = Math.hypot(450 - from[0], 225 - from[1]);
      arrow('link-' + (i + 1), it.label, from, [450 + ((from[0] - 450) / far) * 86, 225 + ((from[1] - 225) / far) * 86], TONES[i % 5], cue);
    });
    actions.push({ do: 'pulse', target: 'centre-idea', cue: last, at: 0.7 });
    return { objects: objects.slice(0, 40), actions, controls: [] };
  }

  // A token travels through the steps as the last sentence is spoken.
  const travel = (points: number[][], tone: Tone) => {
    put({ id: 'traveller', kind: 'dot', label: 'Follow the path', x: points[0][0], y: points[0][1], r: 9, tone, cue: last });
    actions.push({ do: 'path', target: 'traveller', points, cue: last, at: 0.15, ms: 4200, ease: 'smooth', trail: true });
  };
  if (raw.kind === 'cycle' && items.length >= 3) {
    const round = items.slice(0, 6),
      n = round.length,
      [w, h] = n > 4 ? [178, 104] : [206, 112];
    const at = (k: number) => {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / n;
      return [450 + Math.cos(a) * 318, 225 + Math.sin(a) * 150];
    };
    const cue = round.map((it, i) => cueOf(it.label, i, n));
    round.forEach((it, i) => card('stage-' + (i + 1), it, at(i)[0] - w / 2, at(i)[1] - h / 2, w, h, TONES[i % 5], cue[i]));
    round.forEach((_, i) => {
      const [a, b] = [at(i), at((i + 1) % n)],
        [dx, dy] = [b[0] - a[0], b[1] - a[1]],
        far = Math.hypot(dx, dy);
      // From the edge of one card to the edge of the next.
      const edge = Math.min((w / 2 + 9) / Math.max(0.001, Math.abs(dx / far)), (h / 2 + 9) / Math.max(0.001, Math.abs(dy / far)));
      if (far > edge * 2 + 14)
        arrow('turn-' + (i + 1), 'To ' + round[(i + 1) % n].label, [a[0] + (dx / far) * edge, a[1] + (dy / far) * edge], [b[0] - (dx / far) * edge, b[1] - (dy / far) * edge], TONES[i % 5], cue[(i + 1) % n] || last);
    });
    return { objects: objects.slice(0, 40), actions, controls: [] };
  }
  const steps = items.slice(0, 5),
    n = steps.length;
  if (n < 2) return undefined;
  const gap = 46,
    w = Math.min(236, (836 - gap * (n - 1)) / n),
    h = 236,
    start = 450 - (n * w + (n - 1) * gap) / 2;
  const cue = steps.map((it, i) => cueOf(it.label, i, n));
  steps.forEach((it, i) => {
    const x = start + i * (w + gap);
    card('step-' + (i + 1), it, x, 92, w, h, TONES[i % 5], cue[i]);
    if (i) arrow('then-' + i, 'Leads to ' + it.label, [x - gap + 5, 210], [x - 5, 210], TONES[(i - 1) % 5], cue[i]);
  });
  travel(steps.flatMap((_, i) => [[start + i * (w + gap) + w / 2, 366]]), 'gold');
  return { objects, actions, controls: [] };
}
