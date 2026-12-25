import { Pool } from 'pg';
import { makeApp } from './app.ts';
import { bucket, createRepository } from './repository.ts';
const env = process.env;
let pool: Pool | undefined;
if (env.DATABASE_URL) {
  pool = new Pool({
    connectionString: env.DATABASE_URL,
    max: 4,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 10000,
  });
  await pool.query('select id from atlas.users limit 0');
}
const files =
  env.SUPABASE_URL && env.SUPABASE_SECRET_KEY ? bucket(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY) : undefined;
const repo = pool ? createRepository(pool, env.ATLAS_ENCRYPTION_KEY || '', files) : undefined;
const app = await makeApp({ env, repo, site: env.ATLAS_SITE_DIR });
const cleanup = repo?.files
  ? setInterval(() => {
      void repo.collect().catch(() => console.warn('Private file cleanup pending'));
    }, 300000)
  : undefined;
cleanup?.unref();
app.addHook('onClose', async () => {
  clearInterval(cleanup);
  await pool?.end();
});
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => void app.close());
const url = await app.listen({ host: env.HOST || '127.0.0.1', port: Number(env.PORT || 4190) });
console.log('Canvas Atlas classroom listening at ' + url);
