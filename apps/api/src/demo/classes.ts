// The public demo gives every visitor a class of their own, so judges never see each other's test students. The
// class is remembered in a signed cookie; its records live in a store (Postgres on the host) and its students'
// memories in Geniffy. Classes left alone for two weeks are erased, Geniffy spaces included.
import { randomBytes } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ClientError } from '../repository.ts';
import type { MemoryBackend } from '../memory/backend.ts';
import { ClassMemory, type Limits } from '../memory/classroom.ts';
import { readCookie, signer, type ClassSource } from '../memory/routes.ts';
import type { ClassStores } from '../memory/store.ts';

export type DemoOptions = {
  cookiePrefix: string;
  secure: boolean;
  limits: Limits;
  /** Most classes held at once; the oldest idle ones are erased to make room. */
  maxClasses: number;
  /** New classes one address may open in an hour. */
  perAddressHourly: number;
  idleDays: number;
};

export function demoClasses(backend: MemoryBackend, stores: ClassStores, secret: Buffer, options: DemoOptions) {
  const name = options.cookiePrefix + 'class';
  const { sign, verify } = signer(secret);
  const open = new Map<string, Promise<ClassMemory>>();
  const opened = new Map<string, { hour: number; count: number }>();
  const load = (id: string, create: boolean) => {
    let found = open.get(id);
    if (!found) {
      found = (async () => {
        const store = stores.store(id);
        if (!create && (await store.load()) === undefined) throw new ClientError('This demo class has ended.', 410);
        return ClassMemory.open(backend, store, { id, name: 'Demo class', limits: options.limits });
      })();
      open.set(id, found);
      found.catch(() => open.delete(id));
      // Keep only recently used classes in memory; the store holds the rest.
      if (open.size > 200) open.delete(open.keys().next().value!);
    }
    return found;
  };
  const remember = (reply: FastifyReply, id: string) =>
    reply.header(
      'Set-Cookie',
      name +
        '=' +
        id +
        '.' +
        sign('class:' + id) +
        '; Max-Age=' +
        options.idleDays * 86400 +
        '; Path=/; HttpOnly; SameSite=Lax' +
        (options.secure ? '; Secure' : ''),
    );

  /** Erases classes nobody has used for `idleDays`, oldest first, and returns how many. */
  async function sweep(limit = 100) {
    const before = new Date(Date.now() - options.idleDays * 86400 * 1000);
    let erased = 0;
    for (const id of await stores.idle(before, limit)) {
      try {
        const memory = await load(id, false);
        await memory.erase();
        await stores.remove(id);
        open.delete(id);
        erased++;
      } catch (e) {
        console.warn('Could not erase an idle demo class: ' + (e as Error).message);
      }
    }
    return erased;
  }

  const source: ClassSource & { sweep: typeof sweep } = {
    sweep,
    async find(req: FastifyRequest, reply: FastifyReply | undefined, create: boolean) {
      const [id, signature = ''] = readCookie(req, name).split('.');
      if (/^[a-f0-9]{12}$/.test(id) && verify('class:' + id, signature)) {
        try {
          return await load(id, false);
        } catch (e) {
          if (!(e instanceof ClientError) || e.status !== 410 || !create) throw e;
        }
      }
      if (!create || !reply) return undefined;
      const hour = Math.floor(Date.now() / 3600000);
      const seen = opened.get(req.ip);
      const count = seen?.hour === hour ? seen.count : 0;
      if (count >= options.perAddressHourly)
        throw new ClientError('Too many new demo classes from this network. Try again in an hour.', 429, 'limit');
      opened.set(req.ip, { hour, count: count + 1 });
      if (opened.size > 5000) opened.clear();
      if ((await stores.count()) >= options.maxClasses && !(await sweep(10)))
        throw new ClientError('The live demo is full right now. Please try again later.', 503, 'limit');
      const created = randomBytes(6).toString('hex');
      const memory = await load(created, true);
      remember(reply, created);
      return memory;
    },
  };
  return source;
}
