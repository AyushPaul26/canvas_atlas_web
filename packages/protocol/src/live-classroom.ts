import { z } from 'zod';
import { boardSceneSchema } from './board-scene.ts';
import { areas } from './visual-library.ts';

const phrase = z.string().trim().min(1).max(300);
const title = z.string().trim().min(1).max(120);
const id = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,35}$/)
  .refine((s) => s !== 'constructor');
export const goalSchema = z
  .object({
    title,
    objective: phrase.max(180),
    evidence: phrase.max(180),
    kind: z.enum(['square', 'garden', 'estimate', 'equation', 'parabola', 'earth', 'open', 'fraction']),
    value: z.number().int().min(1).max(144).default(1),
    minutes: z.number().int().min(1).max(15).default(3),
    page: z.number().int().min(1).max(40).nullable().optional(),
    /** What the step will show: a model of the visual library, or a kind of picture (map, timeline, chart, graph…). */
    visual: z.string().max(40).nullish(),
  })
  .strict()
  .refine(
    (g) => !['square', 'garden'].includes(g.kind) || (g.value >= 4 && Number.isInteger(Math.sqrt(g.value))),
    'Choose a square number from 4 to 144.',
  );
export const outlineSchema = z
  .object({
    title,
    subject: title,
    area: z.enum(areas).nullish().catch(undefined),
    reason: phrase,
    goals: z.array(goalSchema).min(3).max(5),
  })
  .strict();
export type Goal = z.infer<typeof goalSchema>;
export type Outline = z.infer<typeof outlineSchema>;
export const modelUseSchema = z.object({
  requested: z.string().min(1).max(96),
  reported: z.string().min(1).max(160).optional(),
});
export type ModelUse = z.infer<typeof modelUseSchema>;
const point = z.tuple([z.number().min(0).max(900), z.number().min(0).max(450)]);
const stroke = z
  .object({
    id,
    kind: z.enum(['line', 'arrow', 'box', 'ellipse', 'path', 'label']),
    points: z.array(point).min(1).max(48),
    label: title.max(64),
    tone: z.enum(['sky', 'gold', 'mint', 'ink']).default('sky'),
    cue: z.number().int().min(0).max(3),
  })
  .strict()
  .refine(
    (s) =>
      s.kind === 'label'
        ? s.points.length === 1
        : s.kind === 'path'
          ? s.points.length >= 2
          : s.points.length === 2,
    'Invalid drawing geometry.',
  );
const cueSchema = z
  .object({
    say: phrase,
    write: title.nullish(),
    focus: z.enum(['top', 'left', 'both', 'total', 'none']).optional(),
  })
  .strict();
const mark = z
  .object({
    id,
    label: title.max(66),
    column: z.number().int().min(0).max(2),
    row: z.number().int().min(0).max(2),
    shape: z.enum(['box', 'circle', 'text']),
    from: id.nullish(),
    cue: z.number().int().min(0).max(3),
  })
  .strict();
export const responseSchema = z
  .object({
    action: z.enum(['explain', 'clarify', 'demonstrate', 'experiment', 'check', 'advance', 'choice']),
    cues: z.array(cueSchema).min(1).max(4),
    marks: z.array(mark).max(9).default([]),
    drawing: z.array(stroke).max(24).optional(),
    /** The scene board (objects and timed actions). Shown in place of a drawing or diagram when present. */
    scene: boardSceneSchema.optional(),
    board: z
      .object({
        rows: z.number().int().min(1).max(144).optional(),
        variable: z.number().int().min(-9).max(144).optional(),
      })
      .strict()
      .optional(),
    question: phrase.max(240),
    verdict: z.enum(['unassessed', 'unclear', 'retry', 'correct']),
    why: phrase,
    assisted: z.boolean().default(false),
    /** After a wrong answer to an open question: the belief behind it, for the student's list of mistakes. */
    mistake: z
      .object({
        concept: z.string().trim().min(1).max(120),
        believed: z.string().trim().min(1).max(240),
        fix: z.string().trim().min(1).max(240),
      })
      .strict()
      .optional(),
    /** The id of the remembered mistake this turn's answer was about, right or wrong. */
    recalled: z.string().max(64).optional(),
  })
  .strict()
  .superRefine((r, c) => {
    const ids = new Set<string>(),
      cells = new Set<number>();
    for (const m of r.marks) {
      const cell = m.row * 3 + m.column;
      if (ids.has(m.id) || cells.has(cell) || m.cue >= r.cues.length || (m.from && !ids.has(m.from)))
        c.addIssue({ code: 'custom', message: 'Invalid board references.' });
      ids.add(m.id);
      cells.add(cell);
    }
    for (const shape of r.drawing ?? []) {
      if (ids.has(shape.id) || shape.cue >= r.cues.length)
        c.addIssue({ code: 'custom', message: 'Invalid shape reference.' });
      ids.add(shape.id);
    }
    if (r.scene && [...r.scene.objects, ...r.scene.actions].some((item) => item.cue >= r.cues.length))
      c.addIssue({ code: 'custom', message: 'A scene refers to a sentence that is not spoken.' });
  });
export type Reply = z.infer<typeof responseSchema>;
export const eventSchema = z
  .object({
    kind: z.enum([
      'start',
      'answer',
      'ask',
      'hint',
      'experiment',
      'simplify',
      'example',
      'deeper',
      'retry',
      'continue',
    ]),
    text: z.string().max(500),
    method: z.enum(['typed', 'ink', 'voice', 'photo']).default('typed'),
  })
  .strict();
export type Input = z.infer<typeof eventSchema>;
const history = z.object({
  modelUse: modelUseSchema.optional(),
  step: id,
  event: eventSchema,
  reply: responseSchema,
  revision: z.number().int(),
  rows: z.number().int(),
  helped: z.boolean(),
  focus: z.string().max(250),
  at: z.number(),
  seen: z.number().int().min(-1).max(3).default(-1),
});
const frameSchema = z.object({
  reply: responseSchema.optional(),
  aside: responseSchema.optional(),
  original: z.string().max(500).optional(),
  draft: z.string().max(500),
  ask: z.string().max(500),
  focus: z.string().max(250),
  rows: z.number().int().min(1).max(144),
  variable: z.number().min(-12).max(144),
  cue: z.number().int().min(0).max(3),
  seconds: z.number().min(0).max(600),
  helped: z.boolean(),
  repairs: z.number().int().min(0).max(99),
  independent: z.boolean(),
  success: z.boolean(),
  skipped: z.boolean(),
  resume: z.boolean().optional(),
  method: eventSchema.shape.method,
  pins: z.array(z.string().max(300)).max(4).optional(),
  crop: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional(),
  /** Slider values the student set on the scene's experiment. */
  controls: z.record(z.string().max(36), z.number().finite()).optional(),
});
export type Frame = z.infer<typeof frameSchema>;
export const tutorSchema = z.object({
  plannedBy: modelUseSchema.optional(),
  pending: z
    .object({ key: z.string().uuid(), step: id, event: eventSchema, revision: z.number().int().nonnegative() })
    .optional(),
  version: z.literal(2),
  revision: z.number().int().nonnegative(),
  planVersion: z.number().int().positive(),
  frames: z.record(id, frameSchema),
  log: z.array(history).max(100),
  origin: z
    .object({
      object: z.literal('Earth'),
      source: z.literal('NASA Earth facts'),
      question: z.string().max(500),
      spin: z.number(),
      orbit: z.number(),
      three: z.boolean(),
    })
    .optional(),
  materialText: z.string().max(1800).optional(),
  memory: z.string().max(1200).optional(),
});
export type Tutor = z.infer<typeof tutorSchema>;
export const commandSchema = z
  .object({
    lesson: z.string().uuid(),
    key: z.string().uuid(),
    revision: z.number().int().nonnegative(),
    step: id,
    goal: goalSchema,
    event: eventSchema,
    frame: frameSchema.pick({
      reply: true,
      aside: true,
      focus: true,
      rows: true,
      variable: true,
      helped: true,
      repairs: true,
      success: true,
    }),
  })
  .strict();
export type Command = z.infer<typeof commandSchema>;
