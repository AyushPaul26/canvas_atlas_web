import { screenText } from '../student-safety.ts';
// Student memory over HTTP. Which student is learning comes from a signed cookie set when the student is chosen,
// never from an id in a request body, so one student's requests can only reach their own space. The cookie is signed
// together with its class, so it cannot be carried into another class either.
//
// The personal classroom has one class (the teacher on this computer). The public demo gives every visitor a class
// of their own (see demo/classes.ts); `ClassSource` hides the difference.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { goalSchema } from '../../../../packages/protocol/src/live-classroom.ts';
import { practiceSchema } from '../../../../packages/protocol/src/mistakes.ts';
import { ClientError } from '../repository.ts';
import { MemoryError } from './backend.ts';
import { LimitError, type ClassMemory } from './classroom.ts';

const TOPICS = ['fractions', 'square roots', 'equations', 'quadratics', 'days and years', 'open'] as const;
const studentId = z.string().regex(/^[a-f0-9]{12}$/);
const OFF =
  'Student memory is off. Add GENIFFY_API_KEY to the .env file in the living-canvas folder and restart the classroom.';

/** Finds the class a request belongs to. With `create`, makes one (and remembers it in a cookie) when there is none. */
export interface ClassSource {
  find(req: FastifyRequest, reply: FastifyReply | undefined, create: boolean): Promise<ClassMemory | undefined>;
}
export const singleClass = (memory: ClassMemory | undefined): ClassSource | undefined =>
  memory && { find: async () => memory };

export type RouteOptions = {
  /** Cookie name prefix and attributes: "atlas-4187-" on the loopback server, "__Host-atlas-" on HTTPS. */
  cookiePrefix: string;
  secure?: boolean;
  /** Largest syllabus file. */
  syllabusBytes?: number;
  /** Asked before anything is written to memory; false means today's shared allowance is used up. */
  allowWrite?: () => boolean;
};

/** The secret that signs the student cookie, created once and kept beside the class file. */
export async function cookieSecret(dir: string) {
  const file = join(dir, 'cookie-secret');
  try {
    return Buffer.from((await readFile(file, 'utf8')).trim(), 'hex');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
    const secret = randomBytes(32);
    await writeFile(file, secret.toString('hex'), { mode: 0o600, flag: 'wx' });
    return secret;
  }
}

export function readCookie(req: FastifyRequest, name: string) {
  return (
    req.headers.cookie
      ?.split(';')
      .map((v) => v.trim())
      .find((v) => v.startsWith(name + '='))
      ?.slice(name.length + 1) ?? ''
  );
}
export function signer(secret: Buffer) {
  const sign = (text: string) => createHmac('sha256', secret).update(text).digest('base64url');
  return {
    sign,
    verify(text: string, signature: string) {
      const expected = Buffer.from(sign(text)),
        given = Buffer.from(signature);
      return expected.length === given.length && timingSafeEqual(expected, given);
    },
  };
}

export function classRoutes(
  app: FastifyInstance,
  classes: ClassSource | undefined,
  secret: Buffer,
  options: RouteOptions,
) {
  const name = options.cookiePrefix + 'student';
  const { sign, verify } = signer(secret);
  const studentOf = (req: FastifyRequest, memory: ClassMemory | undefined) => {
    const [id, signature = ''] = readCookie(req, name).split('.');
    if (!memory || !studentId.safeParse(id).success || !memory.student(id)) return undefined;
    return verify('student:' + memory.id + ':' + id, signature) ? id : undefined;
  };
  const choose = (reply: FastifyReply, memory: ClassMemory | undefined, id: string, seconds: number) =>
    reply.header(
      'Set-Cookie',
      name +
        '=' +
        (seconds && memory ? id + '.' + sign('student:' + memory.id + ':' + id) : '') +
        '; Max-Age=' +
        seconds +
        '; Path=/; HttpOnly; SameSite=Lax' +
        (options.secure ? '; Secure' : ''),
    );
  const on = async (req: FastifyRequest, reply?: FastifyReply, create = false) => {
    const memory = classes && (await classes.find(req, reply, create));
    if (!memory) throw new ClientError(classes ? 'Open My class first.' : OFF, classes ? 409 : 503, 'memory-off');
    return memory;
  };
  const current = (req: FastifyRequest, memory: ClassMemory) => {
    const id = studentOf(req, memory);
    if (!id) throw new ClientError('Choose who is learning first.', 409, 'no-student');
    return id;
  };
  const writable = () => {
    if (options.allowWrite && !options.allowWrite())
      throw new ClientError(
        'The live demo has used today’s memory allowance. It resets at midnight (UTC).',
        429,
        'limit',
      );
  };
  // Memory problems become a clear message; teaching itself never depends on them.
  const guard = async <T>(run: () => Promise<T>) => {
    try {
      return await run();
    } catch (e) {
      if (e instanceof MemoryError) throw new ClientError(e.message, 503, 'memory');
      if (e instanceof LimitError) throw new ClientError(e.message, 429, 'limit');
      throw e;
    }
  };
  const limit = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };

  app.get('/api/class', async (req, reply) => {
    if (!classes) return { enabled: false, reason: OFF };
    const memory = await on(req, reply, true);
    const id = studentOf(req, memory);
    return { enabled: true, current: id ? memory.student(id) : null, mistakes: id ? memory.mistakes(id) : [], ...memory.overview() };
  });
  app.post('/api/class/students', limit, async (req, reply) => {
    const raw = z.object({ name: z.string().max(200) }).parse(req.body).name;
    // Typographic apostrophes and dashes (phones type them) are the plain ones; spaces are single.
    const name = raw
      .replace(/[\u2018\u2019\u02bc`]/g, "'")
      .replace(/[\u2010-\u2015]/g, '-')
      .replace(/\s+/g, ' ')
      .trim();
    if (!name) throw new ClientError('Type the student’s name.');
    if (name.length > 40) throw new ClientError('Use a name of 40 characters or fewer.');
    if (!/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'()&/-]*$/u.test(name))
      throw new ClientError('Use letters, numbers, spaces and . , \' ( ) & / - in the name.');
    writable();
    const memory = await on(req, reply, true);
    return guard(() => memory.addStudent(name));
  });
  app.post('/api/class/select', limit, async (req, reply) => {
    const { id } = z.object({ id: studentId }).parse(req.body);
    const memory = await on(req, reply);
    const s = memory.student(id);
    if (!s) throw new ClientError('That student is not in this class.', 404);
    choose(reply, memory, id, 60 * 60 * 24 * 30);
    return s;
  });
  app.post('/api/class/leave', limit, async (_req, reply) => {
    choose(reply, undefined, '', 0);
    return { ok: true };
  });
  app.post('/api/class/forget', limit, async (req, reply) => {
    const { id } = z.object({ id: studentId }).parse(req.body);
    const memory = await on(req, reply);
    const signedIn = studentOf(req, memory) === id;
    if (!(await guard(() => memory.forget(id)))) throw new ClientError('That student is not in this class.', 404);
    if (signedIn) choose(reply, undefined, '', 0);
    return { ok: true };
  });
  app.post('/api/class/remembers', limit, async (req, reply) => {
    const { id } = z.object({ id: studentId }).parse(req.body);
    const memory = await on(req, reply);
    if (!memory.student(id)) throw new ClientError('That student is not in this class.', 404);
    return { briefing: await guard(() => memory.remembers(id)) };
  });
  app.post('/api/class/syllabus', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req, reply) => {
    const max = options.syllabusBytes ?? 4 * 1024 * 1024;
    const sent = z
      .object({ filename: z.string().max(400), data: z.string().max(Math.ceil(max / 3) * 4 + 4) })
      .parse(req.body);
    const { data } = sent;
    const type = /\.(pdf|docx|pptx|xlsx|txt|md|csv)$/i.exec(sent.filename.trim())?.[1];
    if (!type) throw new ClientError('Choose a PDF, Word, PowerPoint, Excel, text, Markdown or CSV file.');
    // Any name is accepted: what memory stores is a plain version of it ("Physics & Chemistry.pdf" → "Physics and Chemistry.pdf").
    const stem =
      sent.filename
        .trim()
        .slice(0, -type.length - 1)
        .normalize('NFKD')
        .replace(/&/g, ' and ')
        .replace(/[^\w ()[\].,'-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 100) || 'Syllabus';
    const filename = stem + '.' + type.toLowerCase();
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.length > max)
      throw new ClientError('Choose a file under ' + Math.round(max / 1024 / 1024) + ' MB.', 413);
    writable();
    const memory = await on(req, reply);
    return guard(() => memory.addSyllabus(filename, new Uint8Array(bytes)));
  });
  app.post('/api/memory/session', limit, async (req, reply) => {
    const { topic, about } = z
      .object({ topic: z.enum(TOPICS), about: z.string().trim().min(1).max(300).optional() })
      .parse(req.body);
    if (about) screenText(about);
    const memory = await on(req, reply);
    const id = current(req, memory);
    return { student: memory.student(id), ...(await guard(() => memory.session(id, topic, about))) };
  });
  app.post('/api/memory/attempt', limit, async (req, reply) => {
    const body = z
      .object({
        goal: goalSchema,
        question: z.string().max(300).optional(),
        answer: z.string().trim().min(1).max(500),
        verdict: z.enum(['correct', 'retry', 'unclear', 'unassessed']).optional(),
        variable: z.number().int().min(-12).max(144).optional(),
      })
      .parse(req.body);
    const memory = await on(req, reply);
    const id = current(req, memory);
    writable();
    return guard(() => memory.attempt(id, body));
  });

  /** An answer from the quiz game, a warm-up or an open question, with the belief behind a wrong one. */
  app.post('/api/memory/practice', limit, async (req, reply) => {
    const body = practiceSchema.parse(req.body);
    const memory = await on(req, reply);
    const id = current(req, memory);
    writable();
    return guard(() => memory.practice(id, body));
  });

  /** The briefing for the AI model's prompt, when a student is learning. Never delays a turn by more than 3 s. */
  return async (req: FastifyRequest, cue: string) => {
    const memory = classes && (await classes.find(req, undefined, false));
    const id = studentOf(req, memory);
    if (!memory || !id) return undefined;
    return Promise.race([
      memory.briefingForModel(id, cue.slice(0, 500)).catch(() => undefined),
      sleep(3000, undefined, { ref: false }),
    ]);
  };
}
