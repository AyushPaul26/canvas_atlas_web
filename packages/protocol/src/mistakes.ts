import { z } from 'zod';

// A mistake Atlas remembers: not the score but the belief behind it, what is true instead, and how the student is
// doing with it since. One list per learner: in the class memory for a chosen student, otherwise in the library.
const line = z.string().trim().min(1).max(240);
const name = z.string().trim().min(1).max(120);
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const mistakeId = z.string().regex(/^[a-z0-9][a-z0-9:.-]{0,63}$/);

/** A question that tells whether the student still holds the belief: used to warm up, with no AI needed. */
export const checkSchema = z
  .object({
    question: line,
    options: z.array(z.string().trim().min(1).max(200)).min(2).max(4),
    answer: z.number().int().min(0).max(3),
    why: line,
  })
  .refine((c) => c.answer < c.options.length && new Set(c.options).size === c.options.length, 'Check the options.');
export type Check = z.infer<typeof checkSchema>;

export const mistakeSchema = z.object({
  id: mistakeId,
  /** What was being learned (the lesson), and the idea within it. */
  topic: name,
  concept: name,
  /** What the student seems to believe, as a plain statement, and what is true instead. */
  belief: line,
  fix: line,
  status: z.enum(['open', 'mastered']),
  first: day,
  last: day,
  mastered: day.optional(),
  /** Times it was made, and right answers in a row since. */
  wrong: z.number().int().nonnegative(),
  streak: z.number().int().nonnegative(),
  asked: line.optional(),
  /** The student's own words. */
  said: z.string().trim().max(300).optional(),
  check: checkSchema.optional(),
});
export type Mistake = z.infer<typeof mistakeSchema>;
/** The most a learner's list holds; the ones mastered longest ago make room first. */
export const MOST_MISTAKES = 120;

/** One answered question, from a lesson, the quiz game or a warm-up. */
export const practiceSchema = z
  .object({
    topic: name,
    concept: name,
    question: line,
    said: z.string().trim().min(1).max(500),
    correct: z.boolean(),
    /** The answer had just been shown: it is saved, but it is no proof that the mistake is gone. */
    assisted: z.boolean().default(false),
    belief: line.optional(),
    fix: line.optional(),
    /** The remembered mistake this question was aimed at. */
    target: mistakeId.optional(),
    check: checkSchema.optional(),
  })
  .strict();
export type Practice = z.input<typeof practiceSchema>;
