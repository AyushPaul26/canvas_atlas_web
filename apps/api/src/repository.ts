import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { librarySchema, type Library } from '../../../packages/protocol/src/classroom.ts';

export type Db = { query: (sql: string, vars?: unknown[]) => Promise<{ rows: any[] }> };
export type Files = {
  write: (k: string, v: string) => Promise<void>;
  read: (k: string) => Promise<string>;
  remove: (k: string) => Promise<void>;
};
export class ClientError extends Error {
  status: number;
  /** A stable machine-readable reason, for errors the browser can recover from on its own. */
  code?: string;
  constructor(message: string, status = 400, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export const random = () => randomBytes(32).toString('base64url');
export const hash = (s: string) => createHash('sha256').update(s).digest('base64url');
export type Session = { owner: string; name: string; token: string | null; granted_until: number };
export function createRepository(db: Db, master: string, files?: Files) {
  const key = Buffer.from(master, 'base64');
  if (key.length !== 32) throw Error('Set ATLAS_ENCRYPTION_KEY to 32 random bytes encoded as base64.');
  function seal(value: unknown, scope: string) {
    const iv = randomBytes(12),
      c = createCipheriv('aes-256-gcm', key, iv);
    c.setAAD(Buffer.from(scope));
    const content = Buffer.concat([c.update(JSON.stringify(value)), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), content]).toString('base64url');
  }
  function open(value: string, scope: string) {
    const raw = Buffer.from(value, 'base64url');
    const dec = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12));
    dec.setAuthTag(raw.subarray(12, 28));
    dec.setAAD(Buffer.from(scope));
    return JSON.parse(Buffer.concat([dec.update(raw.subarray(28)), dec.final()]).toString());
  }
  async function one(sql: string, vars: unknown[]) {
    return (await db.query(sql, vars)).rows[0];
  }
  async function collect() {
    if (!files) return;
    const old = await db.query('select object_key from atlas.removals limit 40');
    for (const { object_key: k } of old.rows) {
      await files.remove(k);
      await db.query('delete from atlas.removals where object_key=$1', [k]);
    }
  }
  return {
    files: !!files,
    async challenge(id: string, data: { nonce: string; verifier: string; state: string; grantOwner?: string }) {
      await db.query('delete from atlas.logins where expires <= $1', [Date.now()]);
      await db.query('delete from atlas.sessions where expires <= $1', [Date.now()]);
      await db.query('insert into atlas.logins values($1,$2,$3)', [hash(id), seal(data, id), Date.now() + 600000]);
    },
    async consume(id: string) {
      const row = await one('delete from atlas.logins where id=$1 and expires>$2 returning challenge', [
        hash(id),
        Date.now(),
      ]);
      return row
        ? (open(row.challenge, id) as { nonce: string; verifier: string; state: string; grantOwner?: string })
        : null;
    },
    async login(owner: string, name: string, token?: string, ttl = 0) {
      const handle = random();
      await db.query(
        'insert into atlas.users(id,name) values($1,$2) on conflict(id) do update set name=excluded.name',
        [owner, name.slice(0, 100)],
      );
      await db.query('insert into atlas.sessions values($1,$2,$3,$4,$5)', [
        hash(handle),
        owner,
        token ? seal(token, owner + handle) : null,
        Date.now() + 86400000,
        Date.now() + ttl,
      ]);
      return handle;
    },
    async logout(id: string) {
      await db.query('delete from atlas.sessions where id=$1', [hash(id)]);
    },
    async revoke(id: string) {
      await db.query('update atlas.sessions set token=null,granted_until=0 where id=$1', [hash(id)]);
    },
    async session(id: string): Promise<Session | null> {
      if (!id) return null;
      const row = await one(
        'select s.owner,u.name,s.token,s.granted_until from atlas.sessions s join atlas.users u on s.owner=u.id where s.id=$1 and expires>$2',
        [hash(id), Date.now()],
      );
      if (!row) return null;
      return {
        ...row,
        token: row.token && Number(row.granted_until) > Date.now() ? open(row.token, row.owner + id) : null,
      };
    },
    async providers(owner: string) {
      return (await db.query('select provider from atlas.connections where owner=$1', [owner])).rows.map(
        (r) => r.provider,
      );
    },
    async setSecret(owner: string, provider: string, secret: string) {
      if (!secret) {
        await db.query('delete from atlas.connections where owner=$1 and provider=$2', [owner, provider]);
        return;
      }
      await db.query(
        'insert into atlas.connections values($1,$2,$3) on conflict(owner,provider) do update set secret=excluded.secret',
        [owner, provider, seal(secret, owner + provider)],
      );
    },
    async secret(owner: string, provider: string): Promise<string | undefined> {
      const v = await one('select secret from atlas.connections where owner=$1 and provider=$2', [
        owner,
        provider,
      ]);
      return v ? open(v.secret, owner + provider) : undefined;
    },
    async consumeVoice(day: string, characters: number, max: number) {
      if (characters > max) return false;
      const row = await one(
        'insert into atlas.usage(bucket,total) values ($1,$2) on conflict(bucket) do update set total=atlas.usage.total+excluded.total where atlas.usage.total+excluded.total<=$3 returning total',
        [day, characters, max],
      );
      return !!row;
    },
    async library(owner: string) {
      const result = await db.query(
        'select u.preferences,u.revision,l.id,l.state,l.object_key from atlas.users u left join atlas.lessons l on l.owner=u.id where u.id=$1 order by l.touched desc',
        [owner],
      );
      const u = result.rows[0];
      if (!u?.preferences) return { library: null, version: u?.revision ?? 0 };
      const lessons = [];
      for (const r of result.rows) {
        if (!r.id) continue;
        const lesson = open(r.state, owner + r.id);
        if (r.object_key) {
          if (!files) throw new ClientError('Private files are temporarily unavailable.', 503);
          lesson.source = open(await files.read(r.object_key), r.object_key);
        }
        lessons.push(lesson);
      }
      return { library: librarySchema.parse({ prefs: open(u.preferences, owner), lessons }), version: u.revision };
    },
    async save(owner: string, library: Library | null, version: number) {
      const current = await one('select revision from atlas.users where id=$1', [owner]);
      if (current?.revision !== version)
        throw new ClientError('A newer save exists. Reload before editing again.', 409);
      const next = [];
      const uploaded: string[] = [];
      const before = (await db.query('select object_key from atlas.lessons where owner=$1', [owner])).rows.map(
        (r) => r.object_key,
      );
      try {
        for (const lesson of library?.lessons ?? []) {
          const { source, ...state } = lesson;
          let ref = null;
          if (source) {
            if (!files)
              throw new ClientError(
                'Private uploads are unavailable. Remove the attachment or use the sample locally.',
                409,
              );
            const prefix = owner + '/' + lesson.id + '-' + hash(JSON.stringify(source));
            ref = before.find((k) => k === prefix || k?.startsWith(prefix + '-'));
            if (!ref) {
              ref = prefix + '-' + random();
              uploaded.push(ref);
              await files.write(ref, seal(source, ref));
            }
          }
          next.push({
            id: lesson.id,
            state: seal(state, owner + lesson.id),
            touched: lesson.touched,
            object_key: ref,
          });
        }
        // A single statement provides optimistic concurrency and an atomic checkpoint.
        const row = await one(
          'with u as (update atlas.users set revision=revision+1,preferences=$2 where id=$1 and revision=$3 returning id,revision), ' +
            'incoming as (select * from jsonb_to_recordset($4::jsonb) as t(id uuid,state text,touched bigint,object_key text)), ' +
            'retired as (insert into atlas.removals select l.object_key from atlas.lessons l,u where l.owner=u.id and l.object_key is not null and not exists(select 1 from incoming i where i.object_key=l.object_key) on conflict do nothing), ' +
            'removed as (delete from atlas.lessons l using u where l.owner=u.id and not exists (select 1 from incoming i where i.id=l.id)), ' +
            'changed as (insert into atlas.lessons(owner,id,state,touched,object_key) select u.id,i.id,i.state,i.touched,i.object_key from u,incoming i on conflict(owner,id) do update set state=excluded.state,touched=excluded.touched,object_key=excluded.object_key) select revision from u',
          [owner, library ? seal(library.prefs, owner) : null, version, JSON.stringify(next)],
        );
        if (!row) throw new ClientError('A newer save exists. Reload before editing again.', 409);
        await collect().catch(() => console.warn('Private file cleanup pending'));
        return { version: row.revision };
      } catch (e) {
        // A concurrent save must never lose its file. Only retire unique uploads without a current owner.
        if (uploaded.length) {
          await db.query(
            'insert into atlas.removals(object_key) select k from unnest($1::text[]) k where not exists (select 1 from atlas.lessons l where l.object_key=k) on conflict do nothing',
            [uploaded],
          );
          await collect().catch(() => console.warn('Private file cleanup pending'));
        }
        throw e;
      }
    },
    collect,
  };
}
export type Repository = ReturnType<typeof createRepository>;
export function bucket(url: string, key: string): Files {
  const base = new URL(url);
  if (base.protocol !== 'https:' || !base.hostname.endsWith('.supabase.co'))
    throw Error('Set an HTTPS Supabase project URL.');
  async function run(k: string, method: string, body?: string) {
    const response = await fetch(base.origin + '/storage/v1/object/atlas-materials/' + k, {
      method,
      headers: {
        apikey: key,
        ...(key.startsWith('ey') ? { Authorization: 'Bearer ' + key } : {}),
        'Content-Type': 'application/octet-stream',
        'x-upsert': 'true',
      },
      body,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok && !(method === 'DELETE' && response.status === 404))
      throw new ClientError('The private material store is unavailable.', 503);
    return response.text();
  }
  return {
    read: (k) => run(k, 'GET'),
    write: async (k, v) => {
      await run(k, 'POST', v);
    },
    remove: async (k) => {
      await run(k, 'DELETE');
    },
  };
}
