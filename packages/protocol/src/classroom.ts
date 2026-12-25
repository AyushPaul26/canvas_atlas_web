import { elevenLanguages, type ElevenCode } from './eleven.ts';
import { z } from 'zod';
import { areas } from './visual-library.ts';
import { goalSchema, commandSchema, tutorSchema } from './live-classroom.ts';
import { keptGameSchema } from './game.ts';
import { mistakeSchema, MOST_MISTAKES } from './mistakes.ts';
import { keptStudySchema } from './study.ts';

const short = z.string().trim().min(1).max(180);
const phrase = z.string().trim().min(1).max(590);
export const visual = z.enum([
  'tiles',
  'divide',
  'garden',
  'balance',
  'fraction',
  'earth',
  'plot',
  'cycle',
  'concept',
]);
export const stepSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,48}$/),
    title: short,
    visual,
    goal: goalSchema.optional(),
    n: z.number().int().min(1).max(144).default(5),
    cues: z.array(phrase).min(2).max(6),
    extra: phrase,
    question: short,
    answer: short,
    hint: phrase,
    why: phrase,
    options: z.array(short).max(5).default([]),
    help: z
      .array(z.tuple([short, phrase]))
      .min(1)
      .max(4),
    labels: z.array(short).max(5).default([]),
  })
  .strict()
  .superRefine((step, ctx) => {
    if (step.id === 'constructor') ctx.addIssue({ code: 'custom', message: 'Invalid step identifier.' });
    if (
      step.options.length &&
      (!step.options.includes(step.answer) || new Set(step.options).size !== step.options.length)
    )
      ctx.addIssue({ code: 'custom', message: 'Answer must be one of the choices.' });
    if (['tiles', 'garden'].includes(step.visual) && step.n > 12)
      ctx.addIssue({ code: 'custom', message: 'This board fits sides up to twelve.' });
  });
export const planSchema = z
  .object({
    title: short,
    subject: short,
    reason: phrase,
    steps: z.array(stepSchema).min(1).max(7),
  })
  .strict()
  .refine((p) => new Set(p.steps.map((s) => s.id)).size === p.steps.length, 'Each step needs its own ID');
export type Plan = z.infer<typeof planSchema>;
export type Step = z.infer<typeof stepSchema>;
export const materialSchema = z.object({
  name: short,
  pages: z.array(z.string().max(7000)).max(40),
  image: z
    .string()
    .max(2000000)
    .regex(/^data:image\/(?:jpeg|png|webp);base64,[\w+/=]+$/)
    .optional(),
  object: z.string().uuid().optional(),
});
export type Material = z.infer<typeof materialSchema>;
const strokeSchema = z.object({
  color: z.enum(['gold', 'sky', 'mint']),
  points: z
    .array(z.tuple([z.number(), z.number()]))
    .min(1)
    .max(3000),
});
export type Stroke = z.infer<typeof strokeSchema>;
const attemptSchema = z.object({
  text: z.string().max(300),
  hinted: z.boolean(),
  correct: z.boolean(),
  reason: z.string().max(250).optional(),
});
export type Attempt = z.infer<typeof attemptSchema>;
const modelSchema = z.object({
  spin: z.number(),
  orbit: z.number(),
  rotate: z.boolean(),
  revolve: z.boolean(),
  three: z.boolean(),
  layout: z.number().int().min(0).max(2),
  slope: z.number().min(-3).max(3),
  parts: z.number().int().nonnegative().max(144),
  offset: z.number().int().min(0).max(4),
});
const workspaceSchema = z.object({
  model: modelSchema,
  elapsed: z.number().nonnegative(),
  focus: z.string().max(250),
  zoom: z.number().min(0.5).max(3),
  text: z.string().max(200),
  reason: z.string().max(250),
  question: z.string().max(500),
  alt: z.boolean(),
});
export const lessonSchema = z
  .object({
    id: z.string().uuid(),
    prompt: z.string().max(1600),
    created: z.number(),
    touched: z.number(),
    plan: planSchema,
    mode: z.enum(['sample', 'live', 'reading']),
    source: materialSchema.optional(),
    topic: z.string().max(110),
    /** The subject: chosen by the student, or worked out by Atlas. */
    area: z.enum(areas).optional(),
    tutor: tutorSchema.optional(),
    index: z.number().int().min(0).max(6),
    elapsed: z.number().nonnegative(),
    done: z.boolean(),
    ink: z.record(z.string(), z.array(strokeSchema).max(80)),
    attempts: z.record(z.string(), z.array(attemptSchema).max(60)),
    chat: z.record(z.string(), z.array(z.object({ q: phrase, a: z.string().max(2200) })).max(50)),
    model: modelSchema,
    workspaces: z.record(z.string(), workspaceSchema).optional(),
    /** The reel and notes last made from this lesson. */
    study: keptStudySchema.optional(),
    /** The quiz game last made from this lesson. */
    game: keptGameSchema.optional(),
    /** The class student (student memory) who took this lesson. Absent for the device's own learner. */
    learner: z.string().max(80).optional(),
  })
  .refine((s) => s.index < s.plan.steps.length, 'Invalid step')
  .refine(
    (s) => !s.tutor || s.plan.steps.every((step) => !!step.goal),
    'A live lesson needs a goal for every step.',
  );
export type Lesson = z.infer<typeof lessonSchema>;
export const voiceSchema = z.object({
  provider: z.enum(['off', 'device', 'kokoro', 'gnani', 'elevenlabs']),
  speaker: z.enum(['af_heart', 'am_michael']).optional(),
  device: z.string().max(250),
  model: z.enum(['timbre-v3.0', 'timbre-v2.5']),
  language: z.string().max(16),
  voice: z.string().max(45),
  elevenVoice: z.string().regex(/^[a-zA-Z0-9_-]{0,80}$/),
  elevenLanguage: z.enum(Object.keys(elevenLanguages) as ElevenCode[]).optional(),
  payer: z.enum(['own', 'atlas']),
});
export type Voice = z.infer<typeof voiceSchema>;
export type VoiceKey = 'gnani' | 'elevenlabs';
export const voiceConnection = z
  .object({
    provider: z.enum(['gnani', 'elevenlabs']),
    key: z.union([z.literal(''), z.string().regex(/^[!-~]{8,500}$/)]),
  })
  .strict();
export const speechRequest = z.object({ voice: voiceSchema, text: z.string().trim().min(1).max(600) }).strict();
export const prefsSchema = z.object({
  voice: voiceSchema,
  pace: z.number().min(0.5).max(2),
  paper: z.boolean(),
  ai: z.string().max(96),
  level: z.string().max(70),
  language: z.string().max(60),
  syllabus: z
    .array(
      z.object({
        id: z.string().uuid().optional(),
        name: short,
        source: z.string().max(240),
        page: z.number(),
        depends: z.string().max(180),
        prerequisites: z.array(z.string().uuid()).max(24).optional(),
      }),
    )
    .max(120)
    .refine((list) => {
      const ids = new Set<string>();
      for (const row of list) {
        if (row.prerequisites?.some((id) => !ids.has(id))) return false;
        if (row.id) {
          if (ids.has(row.id)) return false;
          ids.add(row.id);
        }
      }
      return true;
    }, 'Prerequisites must be earlier syllabus topics.'),
  syllabusVersion: z.string().uuid().optional(),
});
export type Prefs = z.infer<typeof prefsSchema>;
/** The library format this version writes. A library stamped with a later format must not be saved over. */
export const LIBRARY_FORMAT = 1;
export const librarySchema = z
  .object({
    lessons: z.array(lessonSchema).max(40),
    prefs: prefsSchema,
    /** What this device's own learner got wrong and why. A class student's list is in the class memory instead. */
    mistakes: z.array(mistakeSchema).max(MOST_MISTAKES).optional(),
    format: z.number().int().positive().optional(),
  })
  .refine((d) => new Set(d.lessons.map((l) => l.id)).size === d.lessons.length, 'Duplicate lesson ID');
export type Library = z.infer<typeof librarySchema>;
/**
 * Opens as much of a stored library as this version understands. One lesson that no longer fits the schema must not
 * hide every other lesson: it is returned in `setAside`, unchanged, so it can be kept and repaired later.
 * `newer` means the library was written by a later version, so saving here could lose its data.
 */
export function salvageLibrary(raw: unknown, fallback: () => Library) {
  const data = (raw && typeof raw === 'object' ? raw : {}) as {
    lessons?: unknown;
    prefs?: unknown;
    mistakes?: unknown;
    format?: unknown;
  };
  const newer = typeof data.format === 'number' && data.format > LIBRARY_FORMAT;
  const whole = librarySchema.safeParse(raw);
  if (whole.success) return { library: whole.data, setAside: [] as unknown[], newer };
  const base = fallback();
  let prefs = prefsSchema.safeParse(data.prefs).data;
  if (!prefs) {
    // Keep each preference that is still valid on its own.
    const stored = (data.prefs && typeof data.prefs === 'object' ? data.prefs : {}) as Record<string, unknown>;
    const merged: Record<string, unknown> = { ...base.prefs };
    for (const [name, field] of Object.entries(prefsSchema.shape)) {
      const value = field.safeParse(stored[name]);
      if (value.success) merged[name] = value.data;
    }
    prefs = prefsSchema.safeParse(merged).data ?? base.prefs;
  }
  const lessons: Lesson[] = [],
    setAside: unknown[] = [],
    ids = new Set<string>();
  for (const item of Array.isArray(data.lessons) ? data.lessons : []) {
    const lesson = lessonSchema.safeParse(item);
    if (lesson.success && !ids.has(lesson.data.id)) {
      ids.add(lesson.data.id);
      lessons.push(lesson.data);
    } else setAside.push(item);
  }
  // Over the limit: the least recently used lessons wait aside.
  while (lessons.length > 40) {
    const oldest = lessons.reduce((a, b) => (b.touched < a.touched ? b : a));
    lessons.splice(lessons.indexOf(oldest), 1);
    setAside.push(oldest);
  }
  const mistakes = (Array.isArray(data.mistakes) ? data.mistakes : [])
    .flatMap((m) => mistakeSchema.safeParse(m).data ?? [])
    .slice(0, MOST_MISTAKES);
  return {
    library: librarySchema.parse({ lessons, prefs, ...(mistakes.length ? { mistakes } : {}) }),
    setAside,
    newer,
  };
}
export const SUPER_ID = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
export const NEMOTRON_ID = 'nvidia/nemotron-3-ultra-550b-a55b';

export type Account = {
  id: string;
  name: string;
  /** The AI service that writes lessons when it is not the learner's own ChatGPT plan, such as Groq in the live demo. */
  provider?: string;
  nvidia?: 'hosted' | 'personal' | 'connect';
  granted: boolean;
  planAvailable: boolean;
  tutor?: boolean;
  eventReplay?: boolean;
  liveEvents?: boolean;
  models: { id: string; name?: string; image: boolean }[];
  local?: boolean;
  issue?: string;
  welcome?: boolean;
  hostedVoice: boolean;
  keys: ('gnani' | 'elevenlabs')[];
  storage: boolean;
};
export type Access = {
  local?: boolean;
  /** The public live demo: guided lessons with student memory, no accounts. */
  demo?: boolean;
  returning?: boolean;
  login: boolean;
  account: Account | null;
};
export const aiRequest = z
  .object({
    task: z.enum(['plan', 'ask', 'read', 'outline', 'turn', 'study', 'game']),
    command: commandSchema.optional(),
    model: z.string().max(96),
    prompt: z.string().min(1).max(1600),
    context: z.string().max(15000),
    image: materialSchema.shape.image,
  })
  .strict()
  .refine(
    (r) => (r.task === 'turn') === !!r.command && (!r.image || r.task === 'read'),
    'Check the teacher command.',
  );
