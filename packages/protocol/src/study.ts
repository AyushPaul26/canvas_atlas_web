import { z } from 'zod';

// A study pack sums up one lesson for the student who took it: the reel and the colourful notes are both drawn from
// it. The AI writes it from the lesson record, or the classroom builds it from that record when no AI is available.
const line = z.string().trim().min(1).max(240);
const label = z.string().trim().min(1).max(90);

export const studySchema = z
  .object({
    title: z.string().trim().min(1).max(120),
    summary: z.string().trim().min(1).max(300),
    /** The reel's opening line: a question or a surprise that makes the student want to watch. */
    hook: z.string().trim().min(1).max(160).optional(),
    /** The reel's closing line: the whole lesson in one breath. */
    recap: z.string().trim().min(1).max(240).optional(),
    ideas: z
      .array(
        z
          .object({
            title: label,
            points: z.array(line).min(1).max(3),
            /** How the reel tells this idea aloud, naming the parts the student saw. */
            say: z.string().trim().min(1).max(260).optional(),
            term: z.string().trim().min(1).max(48).optional(),
            meaning: z.string().trim().min(1).max(160).optional(),
            /** The lesson step this idea comes from, so its board drawing can be shown with it. */
            step: z.string().max(48).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(7),
    /** Only mistakes this student really made: in this lesson or in the memory notes. */
    watch: z
      .array(z.object({ mistake: line, fix: line }).strict())
      .max(3)
      .default([]),
    /** With options, a multiple-choice check. Without, the student thinks first and then reveals the answer. */
    quiz: z
      .array(
        z
          .object({
            question: line,
            options: z.array(label).max(4).default([]),
            answer: z.number().int().min(0).max(3).default(0),
            why: line,
          })
          .strict()
          .refine(
            (q) =>
              !q.options.length ||
              (q.options.length >= 2 && q.answer < q.options.length && new Set(q.options).size === q.options.length),
            'The answer must be one of the options.',
          ),
      )
      .max(4)
      .default([]),
    next: line.optional(),
  })
  .strict();
export type Study = z.infer<typeof studySchema>;

/** A pack kept with its lesson: `key` says which progress it was written for, `by` who wrote it. */
export const keptStudySchema = z.object({
  key: z.string().max(80),
  by: z.enum(['ai', 'lesson']),
  model: z.string().max(160).optional(),
  pack: studySchema,
});
export type KeptStudy = z.infer<typeof keptStudySchema>;
