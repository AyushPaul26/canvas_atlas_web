// A moving board for any part of a lesson, for the reel. Most turns kept their own scene (a 3D model, a map, a graph, a
// drawing). Older drawings, diagrams and the interactive exercises are turned into one here, so everything the student
// did can be performed again by the same scene board.
import type { Reply } from '../../../../../packages/protocol/src/live-classroom';
import type { Step } from '../../../../../packages/protocol/src/classroom';
import { drawable, type BoardScene, type SceneAction, type SceneObject } from '../../../../../packages/protocol/src/board-scene';
import { modelControls } from '../../../../../packages/protocol/src/visual-library';

type Tone = SceneObject['tone'];
const TONES: Tone[] = ['sky', 'mint', 'gold', 'rose', 'violet'];
const object = (o: Partial<SceneObject> & Pick<SceneObject, 'id' | 'kind' | 'label'>): SceneObject => ({
  x: 0,
  y: 0,
  tone: 'sky',
  fill: false,
  cue: 0,
  ...o,
});
const act = (a: Partial<SceneAction> & Pick<SceneAction, 'do' | 'cue'>): SceneAction => ({ ms: 900, ...a });
const board = (objects: SceneObject[], more: Partial<BoardScene> = {}): BoardScene => ({ objects, actions: [], controls: [], ...more });
const text = (id: string, words: string, x: number, y: number, size: number, tone: Tone, cue: number) =>
  object({ id, kind: 'text', label: words.slice(0, 64), text: words, x, y, size, tone, cue });

/** What the teacher showed in one reply, ready to perform. */
export function replyScene(r: Reply | undefined): BoardScene | undefined {
  if (!r) return undefined;
  if (r.scene && drawable(r.scene)) return r.scene;
  if (r.drawing?.length)
    return board(
      r.drawing.map((s): SceneObject => {
        const [a, b] = s.points,
          base = { id: s.id, label: s.label, tone: s.tone, cue: s.cue };
        const box = b && { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.max(4, Math.abs(a[0] - b[0])), h: Math.max(4, Math.abs(a[1] - b[1])) };
        if (s.kind === 'label') return object({ ...base, kind: 'text', text: s.label, x: a[0], y: a[1], size: 26 });
        if (s.kind === 'box' && box) return object({ ...base, ...box, kind: 'rect', fill: true });
        if (s.kind === 'ellipse' && box)
          return object({ ...base, kind: 'ellipse', x: box.x + box.w / 2, y: box.y + box.h / 2, w: box.w, h: box.h, fill: true });
        if (s.kind === 'path') {
          const end = s.points.at(-1)!;
          const closed = s.points.length > 3 && Math.hypot(end[0] - a[0], end[1] - a[1]) < 6;
          return object({ ...base, kind: closed ? 'polygon' : 'path', points: s.points, fill: closed });
        }
        return object({ ...base, kind: s.kind === 'arrow' ? 'arrow' : 'line', points: s.points.slice(0, 2), flow: s.kind === 'arrow' });
      }),
    );
  if (r.marks.length) {
    const at = (m: Reply['marks'][number]) => [150 + m.column * 300, 80 + m.row * 145] as const;
    return board(
      r.marks.flatMap((m, i) => {
        const [x, y] = at(m),
          tone = TONES[i % TONES.length],
          from = r.marks.find((k) => k.id === m.from);
        const list: SceneObject[] = [];
        if (from) {
          const [fx, fy] = at(from),
            far = Math.hypot(x - fx, y - fy),
            ux = (x - fx) / far,
            uy = (y - fy) / far;
          // From edge to edge of the two boxes.
          const edge = Math.min(118 / Math.max(0.01, Math.abs(ux)), 52 / Math.max(0.01, Math.abs(uy)));
          if (far > edge * 2)
            list.push(object({ id: m.id + '-link', kind: 'arrow', label: from.label + ' to ' + m.label, points: [[fx + ux * edge, fy + uy * edge], [x - ux * edge, y - uy * edge]], tone, cue: m.cue, flow: true }));
        }
        if (m.shape === 'box') list.push(object({ id: m.id, kind: 'rect', label: m.label, x: x - 112, y: y - 46, w: 224, h: 92, tone, cue: m.cue, fill: true }));
        if (m.shape === 'circle') list.push(object({ id: m.id, kind: 'ellipse', label: m.label, x, y, w: 224, h: 96, tone, cue: m.cue, fill: true }));
        list.push(...lines(m.id + '-name', m.label, x, y, 18, 22, 'ink', m.cue));
        return list;
      }),
    );
  }
  return undefined;
}

/** Words in one or two rows around a centre. */
function lines(id: string, words: string, x: number, y: number, max: number, size: number, tone: Tone, cue: number) {
  const rows: string[] = [''];
  for (const w of words.split(/\s+/)) {
    if ((rows.at(-1) + ' ' + w).trim().length > max && rows.at(-1)) rows.push('');
    rows[rows.length - 1] = (rows.at(-1) + ' ' + w).trim();
  }
  const shown = rows.slice(0, 4);
  return shown.map((row, i) => text(id + (i ? '-' + i : ''), row, x, y + (i - (shown.length - 1) / 2) * size * 1.2, size, tone, cue));
}

/** An n by n square that fills with rows, with its two sides and its area. */
function square(n: number): BoardScene {
  const side = 300,
    left = 300,
    top = 45,
    cell = side / n;
  const objects = [object({ id: 'square', kind: 'rect', label: 'Square', x: left, y: top, w: side, h: side, fill: true })];
  // Few tiles are drawn one row at a time; many are shown as a grid.
  for (let i = 1; i < n; i++) {
    objects.push(object({ id: 'row-' + i, kind: 'line', label: 'Row ' + i, points: [[left, top + i * cell], [left + side, top + i * cell]], cue: 1, tone: 'sky' }));
    objects.push(object({ id: 'column-' + i, kind: 'line', label: 'Column ' + i, points: [[left + i * cell, top], [left + i * cell, top + side]], cue: 1, tone: 'sky' }));
  }
  objects.push(
    object({ id: 'top-row', kind: 'rect', label: 'One row', x: left, y: top, w: side, h: cell, tone: 'gold', fill: true, cue: 0 }),
    text('across', String(n), left + side / 2, top - 22, 34, 'gold', 0),
    text('down', String(n), left - 30, top + side / 2, 34, 'gold', 1),
    text('area', n + ' × ' + n + ' = ' + n * n, left + side / 2, top + side + 44, 40, 'mint', 2),
  );
  return board(objects, { actions: [act({ do: 'move', target: 'top-row', to: [left, top + side - cell], cue: 1, at: 0.25, ms: 2200 }), act({ do: 'pulse', target: 'square', cue: 2 })] });
}
function model(name: string, set: [string, number, number?][] = []): BoardScene {
  return board([], {
    model: { name: name as NonNullable<BoardScene['model']>['name'] },
    controls: modelControls(name),
    actions: set.map(([target, value, cue = 1]) => act({ do: 'set', target, value, cue, ms: 2000 })),
  });
}
/** Ideas stacked as cards, each leading to the next: made for the reel's tall picture. */
export function cards(labels: string[]): BoardScene | undefined {
  const list = [...new Set(labels.map((l) => l.trim()).filter(Boolean))].slice(0, 4);
  if (!list.length) return undefined;
  const gap = 34,
    h = Math.min(96, (430 - gap * (list.length - 1)) / list.length),
    top = 225 - (h * list.length + gap * (list.length - 1)) / 2;
  const objects = list.flatMap((label, i) => {
    const y = top + i * (h + gap),
      cue = Math.min(2, i),
      tone = TONES[i % TONES.length];
    return [
      ...(i ? [object({ id: 'to-' + i, kind: 'arrow', label: 'then', points: [[450, y - gap + 3], [450, y - 4]], tone, cue, flow: true })] : []),
      object({ id: 'card-' + i, kind: 'rect', label, x: 270, y, w: 360, h, tone, cue, fill: true }),
      ...lines('words-' + i, label, 450, y + h / 2, 26, 24, 'ink', cue),
    ];
  });
  return board(objects);
}

/** The board of a step that keeps no scene of its own: a sample lesson, or one of the interactive exercises. */
export function stepScene(step: Step, said: Reply[] = []): BoardScene | undefined {
  const g = step.goal,
    kind = g?.kind ?? step.visual,
    n = g ? g.value : step.n;
  const written = said.flatMap((r) => r.cues.flatMap((c) => (c.write?.trim() ? [c.write.trim()] : [])));
  switch (kind) {
    case 'square':
    case 'garden':
    case 'tiles':
    case 'divide': {
      const side = g || (kind === 'garden' && n > 12) ? Math.sqrt(n) : n;
      if (Number.isInteger(side) && side >= 2 && side <= 12) return square(side);
      break;
    }
    case 'fraction':
      return model('fractions', [['bottom1', 6, 0], ['top1', 3, 0], ['bottom2', 6], ['top2', 2]]);
    case 'cycle':
      return model('water-cycle', [['heat', 95]]);
    case 'earth':
      return board([], {
        orbits: {
          centre: { label: 'Sun', tone: 'gold', size: 1.1 },
          bodies: [{ id: 'earth', label: 'Earth', distance: 3, period: 14, size: 0.55, tone: 'sky', spin: 2.5, start: 200 }],
          view: '3d',
        },
      });
    case 'plot':
    case 'parabola': {
      const line = kind === 'plot',
        k = line ? (n === 1 ? -2 : 2) : n;
      const control = line
        ? { id: 'k', label: 'Slope', min: -4, max: 4, step: 0.1, value: 0.5 }
        : { id: 'k', label: 'Number taken away', min: 0, max: Math.max(9, n), step: 0.1, value: 0 };
      const high = line ? 6 : 8,
        low = line ? -6 : -Math.max(4, n) - 1;
      return board([], {
        graph: { left: -5, right: 5, bottom: low, top: high, plots: [{ id: 'curve', y: line ? 'k*x' : 'x^2 - k' }], points: [{ id: 'zero', x: '0', y: line ? '0' : '-k' }], vectors: [] },
        controls: [control],
        actions: [act({ do: 'set', target: 'k', value: k, cue: 1, at: 0.1, ms: 2200 })],
      });
    }
    case 'balance': {
      const [add, sum] = n === 4 ? [4, 11] : [3, 8];
      return equation(['x + ' + add + ' = ' + sum, '− ' + add + ' on both sides', 'x = ' + (sum - add)]);
    }
    default:
  }
  if (written.length) return equation([...new Set(written)].slice(0, 3));
  return cards(step.labels);
}
/** Lines of working, one under the other. */
function equation(rows: string[]): BoardScene {
  const objects = rows.map((row, i) =>
    text('line-' + i, row.slice(0, 120), 450, 225 + (i - (rows.length - 1) / 2) * 92, Math.max(20, Math.min(46, Math.round(720 / Math.max(12, row.length)))), i === rows.length - 1 ? 'mint' : i ? 'gold' : 'ink', Math.min(2, i)),
  );
  const last = objects.at(-1)!;
  return board(objects, { actions: [act({ do: 'pulse', target: last.id, cue: last.cue, at: 0.85 })] });
}

export type Box = [left: number, top: number, right: number, bottom: number];
const rooms = new WeakMap<BoardScene, Box>();
/** The room a drawing takes once everything is on it and has moved, for the reel's camera. */
export function roomOf(scene: BoardScene): Box | undefined {
  const known = rooms.get(scene);
  if (known) return known;
  const xs: number[] = [],
    ys: number[] = [];
  const put = (x: number, y: number, w: number, h: number) => {
    xs.push(x - w / 2, x + w / 2);
    ys.push(y - h / 2, y + h / 2);
  };
  for (const o of scene.objects) {
    const words = o.kind === 'text' || o.kind === 'equation',
      size = o.size ?? 24;
    const w = words ? (o.text ?? o.label).length * size * 0.6 : (o.w ?? (o.r ?? 7) * 2),
      h = words ? size * 1.4 : (o.h ?? (o.r ?? 7) * 2);
    // Lines and shapes made of points stand where their points are, not at their own zero.
    if (o.points?.length) for (const [x, y] of o.points) put(x + o.x, y + o.y, 0, 0);
    else if (o.kind === 'rect') put(o.x + w / 2, o.y + h / 2, w, h);
    else put(o.x, o.y, w, h);
    for (const a of scene.actions) {
      if (a.target !== o.id || !a.to) continue;
      // A line or a shape made of points is moved by its first point, a rectangle by its corner.
      if (o.points?.length) for (const [x, y] of o.points) put(a.to[0] + x - o.points[0][0], a.to[1] + y - o.points[0][1], 0, 0);
      else put(a.to[0] + (o.kind === 'rect' ? w / 2 : 0), a.to[1] + (o.kind === 'rect' ? h / 2 : 0), w, h);
    }
  }
  if (!xs.length) return undefined;
  const box: Box = [Math.min(...xs) - 24, Math.min(...ys) - 24, Math.max(...xs) + 24, Math.max(...ys) + 24];
  rooms.set(scene, box);
  return box;
}
