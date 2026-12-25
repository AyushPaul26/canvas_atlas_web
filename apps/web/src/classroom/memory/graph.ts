// The learner's knowledge graph: topics, the ideas inside them and the mistakes made there, laid out so nothing
// overlaps. Built from the lessons taken and the list of mistakes; no AI, so it is always there and always the same.
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Mistake } from '../../../../../packages/protocol/src/mistakes';
import { keywords } from '../../../../../packages/teacher/src/live/mistakes';

/** How sure an idea is: known, being repaired (a right answer since), weak (an open mistake), or only seen. */
export type State = 'known' | 'improving' | 'weak' | 'seen';
export type Node = {
  id: string;
  kind: 'you' | 'topic' | 'concept' | 'mistake';
  label: string;
  state: State;
  mistakes: Mistake[];
  lesson?: string;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type Edge = { from: string; to: string; kind: 'has' | 'related' };
export type Graph = { nodes: Node[]; edges: Edge[]; box: [x: number, y: number, w: number, h: number] };

const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim();
const clip = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
export const stateOf = (list: Mistake[], fallback: State): State =>
  list.some((m) => m.status === 'open' && !m.streak)
    ? 'weak'
    : list.some((m) => m.status === 'open')
      ? 'improving'
      : list.length
        ? 'known'
        : fallback;

export function knowledgeGraph(lessons: Lesson[], mistakes: Mistake[], topics = 8): Graph {
  type Topic = { label: string; at: string; lesson?: string; concepts: Map<string, { label: string; done: boolean; mistakes: Mistake[] }> };
  const all = new Map<string, Topic>();
  const topic = (label: string, at: string, lesson?: string) => {
    const k = key(label);
    const t = all.get(k) ?? { label, at, lesson, concepts: new Map() };
    if (at > t.at) t.at = at;
    t.lesson ??= lesson;
    all.set(k, t);
    return t;
  };
  for (const l of lessons) {
    const taken = l.plan.steps.filter((s) =>
      l.tutor ? l.tutor.frames[s.id]?.reply : l.attempts[s.id]?.length,
    );
    if (!taken.length) continue;
    const t = topic(l.plan.title, new Date(l.touched).toISOString().slice(0, 10), l.id);
    for (const s of taken) {
      const label = s.goal?.title ?? s.title;
      const done = l.tutor ? !!l.tutor.frames[s.id]?.success : !!l.attempts[s.id]?.some((a) => a.correct);
      const c = t.concepts.get(key(label));
      t.concepts.set(key(label), { label, done: done || !!c?.done, mistakes: c?.mistakes ?? [] });
    }
  }
  for (const m of mistakes) {
    const t = topic(m.topic, m.last);
    const c = t.concepts.get(key(m.concept)) ?? { label: m.concept, done: false, mistakes: [] };
    c.mistakes.push(m);
    t.concepts.set(key(m.concept), c);
  }
  // Topics with something still to repair come first, then the latest.
  const open = (t: Topic) => [...t.concepts.values()].some((c) => c.mistakes.some((m) => m.status === 'open'));
  const shown = [...all.values()]
    .sort((a, b) => Number(open(b)) - Number(open(a)) || b.at.localeCompare(a.at))
    .slice(0, topics);

  const nodes: Node[] = [],
    edges: Edge[] = [];
  const add = (n: Omit<Node, 'w' | 'h'>) => {
    const size = { you: 13, topic: 11.5, concept: 8.6, mistake: 0 }[n.kind];
    nodes.push({ ...n, w: n.kind === 'mistake' ? 34 : n.label.length * size + (n.kind === 'concept' ? 40 : 48), h: { you: 58, topic: 50, concept: 38, mistake: 34 }[n.kind] });
  };
  add({ id: 'you', kind: 'you', label: 'You', state: 'seen', mistakes: [], x: 0, y: 0 });
  shown.forEach((t, i) => {
    const list = [...t.concepts.values()];
    const angle = (i / shown.length) * Math.PI * 2 - (shown.length < 3 ? 0 : Math.PI / 2);
    const tid = 't' + i;
    const every = list.flatMap((c) => c.mistakes);
    add({ id: tid, kind: 'topic', label: clip(t.label, 30), lesson: t.lesson, mistakes: every, x: Math.cos(angle) * 300, y: Math.sin(angle) * 230,
      state: stateOf(every.filter((m) => m.status === 'open'), list.length && list.every((c) => c.done || c.mistakes.length) ? 'known' : 'seen') });
    edges.push({ from: 'you', to: tid, kind: 'has' });
    list.slice(0, 9).forEach((c, k) => {
      const cid = tid + 'c' + k;
      // Fanned outward from the topic, away from the middle.
      const turn = angle + ((k + 0.5) / Math.min(9, list.length) - 0.5) * 2.4;
      const x = Math.cos(angle) * 300 + Math.cos(turn) * 230,
        y = Math.sin(angle) * 230 + Math.sin(turn) * 170;
      add({ id: cid, kind: 'concept', label: clip(c.label, 34), lesson: t.lesson, mistakes: c.mistakes, x, y, state: stateOf(c.mistakes, c.done ? 'known' : 'seen') });
      edges.push({ from: tid, to: cid, kind: 'has' });
      c.mistakes.slice(0, 4).forEach((m, j) => {
        const mid = cid + 'm' + j;
        const spread = turn + (j - (Math.min(4, c.mistakes.length) - 1) / 2) * 0.6;
        add({ id: mid, kind: 'mistake', label: m.belief, mistakes: [m], x: x + Math.cos(spread) * 120, y: y + Math.sin(spread) * 70, state: stateOf([m], 'seen') });
        edges.push({ from: cid, to: mid, kind: 'has' });
      });
    });
  });
  // The same idea met in two topics is one thing to understand: it is joined across them.
  const ideas = nodes.filter((n) => n.kind === 'concept');
  for (let i = 0; i < ideas.length; i++)
    for (let j = i + 1; j < ideas.length; j++) {
      if (ideas[i].id.split('c')[0] === ideas[j].id.split('c')[0]) continue;
      const a = keywords(ideas[i].label),
        b = keywords(ideas[j].label);
      const same = [...a].filter((w) => b.has(w)).length;
      if (same && same / Math.min(a.size, b.size) >= 0.5) edges.push({ from: ideas[i].id, to: ideas[j].id, kind: 'related' });
    }
  settle(nodes, edges);
  const left = Math.min(...nodes.map((n) => n.x - n.w / 2)) - 30,
    top = Math.min(...nodes.map((n) => n.y - n.h / 2)) - 30,
    right = Math.max(...nodes.map((n) => n.x + n.w / 2)) + 30,
    bottom = Math.max(...nodes.map((n) => n.y + n.h / 2)) + 30;
  return { nodes, edges, box: [left, top, right - left, bottom - top] };
}

/** Pulls joined nodes together and pushes overlapping ones apart. The last passes only push, so none overlap. */
function settle(nodes: Node[], edges: Edge[]) {
  const by = new Map(nodes.map((n) => [n.id, n]));
  const GAP = 14;
  for (let pass = 0; pass < 420; pass++) {
    const pull = pass < 220 ? 0.05 * (1 - pass / 220) : 0;
    if (pull)
      for (const e of edges) {
        if (e.kind !== 'has') continue;
        const a = by.get(e.from)!,
          b = by.get(e.to)!;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy) || 1;
        const want = b.kind === 'mistake' ? a.w / 2 + 30 : b.kind === 'concept' ? 170 : 240;
        const k = ((d - want) / d) * pull;
        if (a.kind !== 'you') {
          a.x += dx * k * 0.3;
          a.y += dy * k * 0.3;
        }
        b.x -= dx * k;
        b.y -= dy * k;
      }
    let moved = false;
    for (let i = 0; i < nodes.length; i++)
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i],
          b = nodes[j];
        const ox = (a.w + b.w) / 2 + GAP - Math.abs(b.x - a.x),
          oy = (a.h + b.h) / 2 + GAP - Math.abs(b.y - a.y);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        const fixed = a.kind === 'you';
        if (ox < oy) {
          const s = (b.x >= a.x ? 1 : -1) * ox * (fixed ? 1 : 0.5);
          b.x += s;
          if (!fixed) a.x -= s;
        } else {
          const s = (b.y >= a.y ? 1 : -1) * oy * (fixed ? 1 : 0.5);
          b.y += s;
          if (!fixed) a.y -= s;
        }
      }
    if (!pull && !moved) break;
  }
}
