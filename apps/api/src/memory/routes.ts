// Student memory over HTTP, for the personal (loopback) server only. Which student is learning comes from a signed
// cookie set when the student is chosen on this computer, never from an id in a request body, so one student's
// requests can only reach their own space.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { join } from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { goalSchema } from '../../../../packages/protocol/src/live-classroom.ts';
import { ClientError } from '../repository.ts';
import { MemoryError } from './backend.ts';
import type { ClassMemory } from './classroom.ts';

const TOPICS = ['fractions', 'square roots', 'equations', 'quadratics', 'days and years', 'open'] as const;
const studentId = z.string().regex(/^[a-f0-9]{12}$/);
const OFF =
  'Student memory is off. Add GENIFFY_API_KEY to the .env file in the living-canvas folder and restart the classroom.';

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

export function classRoutes(app: FastifyInstance, origin: string, memory: ClassMemory | undefined, secret: Buffer) {
  const name = 'atlas-' + new URL(origin).port + '-student';
  const sign = (id: string) =>
    createHmac('sha256', secret)
      .update('student:' + id)
      .digest('base64url');
  const studentOf = (req: FastifyRequest) => {
    const value =
      req.headers.cookie
        ?.split(';')
        .map((v) => v.trim())
        .find((v) => v.startsWith(name + '='))
        ?.slice(name.length + 1) ?? '';
    const [id, signature = ''] = value.split('.');
    if (!studentId.safeParse(id).success || !memory?.student(id)) return undefined;
    const expected = Buffer.from(sign(id)),
      given = Buffer.from(signature);
    return expected.length === given.length && timingSafeEqual(expected, given) ? id : undefined;
  };
  const choose = (reply: FastifyReply, id: string, seconds: number) =>
    reply.header(
      'Set-Cookie',
      name + '=' + (seconds ? id + '.' + sign(id) : '') + '; Max-Age=' + seconds + '; Path=/; HttpOnly; SameSite=Lax',
    );
  const on = () => {
    if (!memory) throw new ClientError(OFF, 503, 'memory-off');
    return memory;
  };
  const current = (req: FastifyRequest) => {
    const id = studentOf(req);
    if (!id) throw new ClientError('Choose who is learning first.', 409, 'no-student');
    return id;
  };
  // Memory problems become a clear message; teaching itself never depends on them.
  const guard = async <T>(run: () => Promise<T>) => {
    try {
      return await run();
    } catch (e) {
      if (e instanceof MemoryError) throw new ClientError(e.message, 503, 'memory');
      throw e;
    }
  };
  const limit = { config: { rateLimit: { max: 60, timeWindow: '1 minute' } } };

  app.get('/api/class', async (req) => {
    if (!memory) return { enabled: false, reason: OFF };
    const id = studentOf(req);
    return { enabled: true, current: id ? memory.student(id) : null, ...memory.overview() };
  });
  app.post('/api/class/students', limit, async (req) => {
    const { name } = z
      .object({
        name: z
          .string()
          .trim()
          .min(1)
          .max(40)
          .regex(/^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'()-]*$/u),
      })
      .parse(req.body);
    return on().addStudent(name);
  });
  app.post('/api/class/select', limit, async (req, reply) => {
    const { id } = z.object({ id: studentId }).parse(req.body);
    const s = on().student(id);
    if (!s) throw new ClientError('That student is not in this class.', 404);
    choose(reply, id, 60 * 60 * 24 * 30);
    return s;
  });
  app.post('/api/class/leave', limit, async (_req, reply) => {
    choose(reply, '', 0);
    return { ok: true };
  });
  app.post('/api/class/forget', limit, async (req, reply) => {
    const { id } = z.object({ id: studentId }).parse(req.body);
    const signedIn = studentOf(req) === id;
    if (!(await guard(() => on().forget(id)))) throw new ClientError('That student is not in this class.', 404);
    if (signedIn) choose(reply, '', 0);
    return { ok: true };
  });
  app.post('/api/class/remembers', limit, async (req) => {
    const { id } = z.object({ id: studentId }).parse(req.body);
    if (!on().student(id)) throw new ClientError('That student is not in this class.', 404);
    return { briefing: await guard(() => on().remembers(id)) };
  });
  app.post('/api/class/syllabus', { config: { rateLimit: { max: 6, timeWindow: '1 minute' } } }, async (req) => {
    const { filename, data } = z
      .object({
        filename: z.string().regex(/^[\w ()[\].,'-]{1,120}\.(?:pdf|docx|pptx|xlsx|txt|md|csv)$/i),
        data: z.string().max(5_600_000),
      })
      .parse(req.body);
    const bytes = Buffer.from(data, 'base64');
    if (!bytes.length || bytes.length > 4 * 1024 * 1024) throw new ClientError('Choose a file under 4 MB.', 413);
    return guard(() => on().addSyllabus(filename, new Uint8Array(bytes)));
  });
  app.post('/api/memory/session', limit, async (req) => {
    const { topic } = z.object({ topic: z.enum(TOPICS) }).parse(req.body);
    const id = current(req);
    return { student: on().student(id), ...(await guard(() => on().session(id, topic))) };
  });
  app.post('/api/memory/attempt', limit, async (req) => {
    const body = z
      .object({
        goal: goalSchema,
        question: z.string().max(300).optional(),
        answer: z.string().trim().min(1).max(500),
        verdict: z.enum(['correct', 'retry', 'unclear', 'unassessed']).optional(),
        variable: z.number().int().min(-12).max(144).optional(),
      })
      .parse(req.body);
    const id = current(req);
    return guard(() => on().attempt(id, body));
  });

  /** The briefing for the AI model's prompt, when a student is learning. Never delays a turn by more than 3 s. */
  return async (req: FastifyRequest, cue: string) => {
    const id = memory && studentOf(req);
    if (!memory || !id) return undefined;
    return Promise.race([
      memory.briefingForModel(id, cue.slice(0, 500)).catch(() => undefined),
      sleep(3000, undefined, { ref: false }),
    ]);
  };
}
