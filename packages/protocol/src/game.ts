import { z } from 'zod';
import { mistakeId } from './mistakes.ts';

// The quiz game of one lesson: a small living world that the student's answers keep alive. Every option says what it
// does to that world, and every wrong option names the belief behind it, so a wrong pick is never only a lost point.
const line = z.string().trim().min(1).max(240);
const label = z.string().trim().min(1).max(90);
const icon = z.string().trim().min(1).max(16);

export const WORLDS = [
  'plant',
  'heart',
  'rocket',
  'circuit',
  'flask',
  'bridge',
  'castle',
  'ship',
  'planet',
  'quest',
] as const;
export type WorldName = (typeof WORLDS)[number];

const common = {
  /** The idea this round checks, in a few words. */
  concept: z.string().trim().min(1).max(120),
  question: line,
  why: line,
  /** A remembered mistake this round is aimed at. */
  target: mistakeId.optional(),
};
export const chooseSchema = z
  .object({
    kind: z.literal('choose'),
    ...common,
    options: z
      .array(
        z
          .object({
            text: z.string().trim().min(1).max(200),
            icon: icon.optional(),
            /** What the world does when this is picked. The world has words of its own when this is missing. */
            happens: line.optional(),
            /** Wrong options only: what a student who picks this seems to believe. */
            belief: line.optional(),
          })
          .strict(),
      )
      .min(2)
      .max(4),
    answer: z.number().int().min(0).max(3),
  })
  .strict()
  .refine(
    (r) => r.answer < r.options.length && new Set(r.options.map((o) => o.text)).size === r.options.length,
    'The answer must be one of the options.',
  );
export const orderSchema = z
  .object({
    kind: z.literal('order'),
    ...common,
    /** In the right order. The game mixes them. */
    items: z.array(z.object({ text: label, icon: icon.optional() }).strict()).min(3).max(5),
    /** What a wrong order usually means. */
    belief: line.optional(),
  })
  .strict()
  .refine((r) => new Set(r.items.map((o) => o.text)).size === r.items.length, 'Each step appears once.');
export const roundSchema = z.discriminatedUnion('kind', [chooseSchema, orderSchema]);
export type Round = z.infer<typeof roundSchema>;
export const gameSchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    world: z.enum(WORLDS),
    /** For the quest world: who travels, and what they are trying to reach. */
    hero: icon.optional(),
    prize: icon.optional(),
    /** What the student is keeping alive, and how it ends when they do. */
    mission: line,
    win: line,
    rounds: z.array(roundSchema).min(1).max(8),
    flash: z.array(z.object({ text: z.string().trim().min(1).max(140), fact: z.boolean() }).strict()).max(10).optional(),
  })
  .strict();
export type Game = z.infer<typeof gameSchema>;

/** A game kept with its lesson. `key` says which progress it was written for. */
export const keptGameSchema = z.object({
  key: z.string().max(80),
  by: z.enum(['ai', 'lesson']),
  model: z.string().max(160).optional(),
  game: gameSchema,
  best: z.number().int().nonnegative().optional(),
  plays: z.number().int().nonnegative().optional(),
});
export type KeptGame = z.infer<typeof keptGameSchema>;
