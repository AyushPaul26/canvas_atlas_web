// The roadmap knows, before the first turn, which subject the lesson belongs to and what each step will show. The
// planner chooses; what it leaves out or gets wrong is filled in here from the words of the step and the topic.
import type { Outline } from '../../../protocol/src/live-classroom.ts';
import { areaFor, areas, suggestVisual, visualModel, visualKinds, type Area } from '../../../protocol/src/visual-library.ts';

const isArea = (v: unknown): v is Area => (areas as readonly unknown[]).includes(v);

/** The subject the student chose, read from a request's context, or undefined when they left it to Atlas. */
export function chosenArea(context: string): Area | undefined {
  // Read from the start of the text: the browser cuts long contexts, and student words come later, escaped.
  const area = /^\{(?:"richBoard":true,)?"area":"([a-z]+)"[,}]/.exec(context)?.[1];
  return isArea(area) ? area : undefined;
}

/** Steps about a time or a place, which a map with its events can always show. */
const PLACED = /\b(1[0-9]{3}|20[0-9]{2}|bce?|ce|century|war|battle|empire|kingdom|revolt|rebellion|march|movement|massacre|partition|trade|route|voyage|river|mountains?|country|countries|continent|region|city|cities|migration|independence)\b/i;

export function planVisuals(outline: Outline, topic: string, chosen?: Area): Outline {
  const area = chosen ?? outline.area ?? areaFor(topic) ?? areaFor(outline.subject + ' ' + outline.title) ?? undefined;
  const main = suggestVisual(topic, area) ?? suggestVisual(outline.title, area);
  return {
    ...outline,
    ...(area ? { area } : {}),
    goals: outline.goals.map(({ visual: asked, ...goal }) => {
      // The other kinds bring their own practice board (tiles, fraction strips, a balance).
      if (goal.kind !== 'open') return goal;
      const known = asked && (visualKinds as readonly string[]).includes(asked) ? asked : undefined;
      const visual = known ?? suggestVisual(goal.title + '. ' + goal.objective, area) ?? (main && visualModel(main) ? main : area === 'social' && PLACED.test(goal.title + ' ' + goal.objective) ? 'map' : undefined);
      return visual ? { ...goal, visual } : goal;
    }),
  };
}
