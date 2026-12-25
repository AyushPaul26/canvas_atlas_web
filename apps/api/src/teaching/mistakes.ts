// What the AI is told about a student's mistakes, and how it reports a new one. Sent only when it applies, because the
// free models allow few words a minute.
import type { z } from 'zod';
import type { aiRequest } from '../../../../packages/protocol/src/classroom.ts';
import { responseSchema } from '../../../../packages/protocol/src/live-classroom.ts';

/** The classroom puts remembered mistakes near the start of the context, so a long one never loses them. */
const remembers = (context: string) => /"mistakes":\s*\[\s*\{/.test(context.slice(0, 6000));

export function mistakeInstructions(input: Pick<z.infer<typeof aiRequest>, 'task' | 'context' | 'command'>) {
  const known = remembers(input.context);
  if (input.task === 'outline')
    return known
      ? ' context.mistakes lists wrong beliefs this student showed in earlier sessions, each with what is true. Plan around them: when one belongs to this topic or is needed for it, make the first step repair it with a new picture and a question that would expose it, and say so kindly in reason, starting from what the student will be able to do. Ignore the ones that do not matter here.'
      : '';
  if (input.task !== 'turn') return '';
  const open = ['open', 'earth'].includes(input.command?.goal.kind ?? '');
  return (
    (known
      ? ' context.mistakes lists wrong beliefs this student showed before, each with an id and what is true. When this step touches one, test it early: ask a question that a student who still believes it would get wrong, and if they do, repair it with a different picture from last time. Be kind and specific, never blaming.'
      : '') +
    (known && input.command?.event.kind === 'answer'
      ? ' Check this answer against context.mistakes: when it is about the same idea as one of them, whether it repeats the wrong belief or now gets it right, you must add "recalled":"that id" to the JSON.'
      : '') +
    (open && input.command?.event.kind === 'answer'
      ? ' When verdict is retry because the answer shows a wrong idea, also return "mistake":{"concept":"the idea in 2 to 5 words","believed":"the wrong idea as one plain statement","fix":"what is true instead, in one sentence"}. Report only what the answer really shows; leave it out for a slip, a blank or an unclear answer.'
      : '')
  );
}

const { mistake: mistakeShape, recalled: recalledShape } = responseSchema.shape;
/** Keeps a reported mistake only when it is complete and belongs to a wrong answer. It never costs the student the turn. */
export function checkMistake(reply: object): object {
  const { mistake, recalled, ...rest } = reply as Record<string, unknown>;
  const found = rest.verdict === 'retry' ? mistakeShape.safeParse(mistake).data : undefined;
  const id = ['retry', 'correct'].includes(rest.verdict as string) ? recalledShape.safeParse(recalled).data : undefined;
  return { ...rest, ...(found ? { mistake: found } : {}), ...(id ? { recalled: id } : {}) };
}

/** The quiz game of a finished lesson. */
export const gameInstructions =
  'Write a quiz game for the student who took this lesson, from the lesson record in context. The game is a small living world: right answers make it live and grow, wrong answers visibly hurt it until the student repairs the idea. Return only a JSON object without fences: {title, world, hero, prize, mission, win, rounds, flash}. ' +
  'world is the one that fits the lesson best: plant (a growing plant: plants, food, soil, farming), heart (a beating heart: body, health, blood), rocket (forces, motion, energy, engineering), circuit (a bulb: electricity, light, computers), flask (chemistry, materials, heat, states of matter), bridge (a bridge built plank by plank: numbers, fractions, algebra, geometry), castle (history, kingdoms, government, rights), ship (geography, seas, trade, routes, weather), planet (Earth, space, climate, environment, ecosystems), quest (anything else: a hero crosses stepping stones to a prize). For quest, hero and prize are one emoji each that fit this lesson; otherwise leave them out. ' +
  'mission is one lively sentence on what the student must keep alive or finish; win is one sentence for when they do. ' +
  'rounds has 5 or 6 rounds that check the ideas of the lesson, easy first. Most are {"kind":"choose","concept":"the idea in 2 to 5 words","question":"...","options":[{"text":"...","icon":"one emoji","happens":"...","belief":"..."}],"answer":0,"why":"..."} with 3 short options (under 8 words), or 2 when only two make sense; answer is the 0-based index of the only correct one. happens is required for every option, the right one too, and says in one vivid sentence what picking this option does to the world and why, true to the subject: in a photosynthesis game, giving the plant oxygen instead of carbon dioxide leaves it with nothing to build sugar from, so it wilts. belief is required for every wrong option and left out of the right one: the mistaken idea a student who picks it holds, stated as if it were true ("Plants eat soil."), never "students think". Make every wrong option a mistake real students make, never a joke. ' +
  'Include one round {"kind":"order","concept":"...","question":"Put ... in order.","items":[{"text":"...","icon":"one emoji"}],"why":"...","belief":"what a wrong order usually means"} with 3 to 5 items in the correct order, when the lesson taught a process, a method or events in time; otherwise only choose rounds. ' +
  'context.mistakes lists wrong beliefs this student showed before, each with an id. Aim the first one or two rounds at the ones that belong to this lesson: a new question that a student who still believes it would get wrong, with that belief as one of the options, and "target" set to its id. Never invent an id. ' +
  'flash has 6 to 8 standalone statements for Fact or Myth, each under 12 words, shaped like {"text":"Plants eat soil.","fact":false}. Use an even mix of clearly true facts and clearly false misconceptions, all testable from this lesson alone. ' +
  'why explains the correct answer in one sentence. Ask only about what the lesson taught, and never add a date, number or name that the lesson record does not give. Write in the learner language, in plain text without markdown. Speak to the student as you.';
