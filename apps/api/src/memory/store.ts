// Where a class's records live: a file on this computer (personal classroom), or Postgres for the public demo, whose
// host has no lasting disk. The students' memories themselves always live in Geniffy.
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Pool } from 'pg';

export interface ClassStore {
  load(): Promise<unknown | undefined>;
  save(state: unknown): Promise<void>;
}
/** Many classes, for the public demo: one per visitor. */
export interface ClassStores {
  store(id: string): ClassStore;
  /** Classes not saved since `before`, oldest first. */
  idle(before: Date, limit: number): Promise<string[]>;
  remove(id: string): Promise<void>;
  count(): Promise<number>;
}

/** One class in one file, written atomically. */
export function fileStore(file: string): ClassStore {
  return {
    async load() {
      try {
        return JSON.parse(await readFile(file, 'utf8'));
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
        throw e;
      }
    },
    async save(state) {
      const temp = file + '.' + process.pid + '.tmp';
      await writeFile(temp, JSON.stringify(state, null, 1), { mode: 0o600 });
      await rename(temp, file);
    },
  };
}

const classFile = /^class-([a-f0-9]{12})\.json$/;
export async function fileStores(dir: string): Promise<ClassStores> {
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = (id: string) => join(dir, 'class-' + id + '.json');
  return {
    store: (id) => fileStore(path(id)),
    async idle(before, limit) {
      const rows: { id: string; at: number }[] = [];
      for (const name of await readdir(dir)) {
        const id = classFile.exec(name)?.[1];
        if (id) rows.push({ id, at: (await stat(join(dir, name))).mtimeMs });
      }
      return rows
        .filter((r) => r.at < before.getTime())
        .sort((a, b) => a.at - b.at)
        .slice(0, limit)
        .map((r) => r.id);
    },
    remove: (id) => rm(path(id), { force: true }),
    async count() {
      return (await readdir(dir)).filter((n) => classFile.test(n)).length;
    },
  };
}

export async function pgStores(pool: Pool): Promise<ClassStores> {
  await pool.query(
    'create table if not exists atlas_demo_class (id text primary key, state jsonb not null, touched timestamptz not null default now())',
  );
  return {
    store: (id) => ({
      async load() {
        return (await pool.query('select state from atlas_demo_class where id = $1', [id])).rows[0]?.state;
      },
      async save(state) {
        await pool.query(
          'insert into atlas_demo_class (id, state, touched) values ($1, $2, now()) on conflict (id) do update set state = excluded.state, touched = now()',
          [id, JSON.stringify(state)],
        );
      },
    }),
    async idle(before, limit) {
      return (
        await pool.query('select id from atlas_demo_class where touched < $1 order by touched limit $2', [
          before,
          limit,
        ])
      ).rows.map((r) => r.id as string);
    },
    async remove(id) {
      await pool.query('delete from atlas_demo_class where id = $1', [id]);
    },
    async count() {
      return Number((await pool.query('select count(*) as n from atlas_demo_class')).rows[0].n);
    },
  };
}
