// Launcher for the public live demo (Render, Docker or any Node 24 host).
//
//   GENIFFY_API_KEY      required, the Geniffy key (kept on this server only)
//   ATLAS_ORIGIN         required, the public address, such as https://canvas-atlas.onrender.com
//   ATLAS_COOKIE_SECRET  required, at least 32 random characters, signs the class and student cookies
//   DATABASE_URL         Postgres for the demo classes' records; without it they are kept in ATLAS_DATA_DIR
//   PORT                 set by the host (default 8080)
//   ATLAS_DEMO_DAILY_WRITES  answers and students saved to memory per day across the demo (default 600)
//   GROQ_API_KEY         optional, a Groq key for AI lessons on any topic; without it only the guided lessons run
//   ATLAS_GROQ_MODELS    optional, the Groq models to use in order, separated by commas
//   ATLAS_DEMO_DAILY_AI  AI requests per day across the demo (default 250); ATLAS_DEMO_VISITOR_AI per visitor (60)
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { setInterval } from 'node:timers';
import { mkdir } from 'node:fs/promises';
import pg from 'pg';
import { cookieSecret } from './memory/routes.ts';
import { geniffyBackend } from './memory/backend.ts';
import { fileStores, pgStores } from './memory/store.ts';
import { demoClasses } from './demo/classes.ts';
import { makeDemoApp } from './demo/app.ts';
import { groqTutor, nemotronTutor } from './demo/tutor.ts';

// Keys may come from .env in the project folder; settings already in the environment win.
try {
  process.loadEnvFile(fileURLToPath(new URL('../../../.env', import.meta.url)));
} catch {
  // No .env file: the host supplies the settings.
}
const need = (name: string) => {
  const value = process.env[name]?.trim();
  if (!value) throw Error(name + ' is required for the live demo.');
  return value;
};
// Render sets RENDER_EXTERNAL_URL to the service's public address, so ATLAS_ORIGIN can be left out there.
if (!process.env.ATLAS_ORIGIN && process.env.RENDER_EXTERNAL_URL)
  process.env.ATLAS_ORIGIN = process.env.RENDER_EXTERNAL_URL;
// A run on this computer needs no settings beyond the keys in .env: the address is this computer's, and the cookie
// secret is made once and kept in .atlas-data. A public host must still set both.
const port = Number(process.env.PORT) || 8080;
const hosted = !!process.env.ATLAS_ORIGIN;
const origin = (process.env.ATLAS_ORIGIN?.trim() || 'http://127.0.0.1:' + port).replace(/\/$/, '');
if (!/^https?:\/\/[^/]+$/.test(origin)) throw Error('ATLAS_ORIGIN must be an address such as https://example.com');
const secret = hosted
  ? Buffer.from(need('ATLAS_COOKIE_SECRET'))
  : await cookieSecret(
      await mkdir(fileURLToPath(new URL('../../../.atlas-data/demo/', import.meta.url)), { recursive: true }).then(() =>
        fileURLToPath(new URL('../../../.atlas-data/demo/', import.meta.url)),
      ),
    );
if (secret.length < 32) throw Error('ATLAS_COOKIE_SECRET must be at least 32 characters.');
const backend = geniffyBackend();
if (!backend) throw Error('GENIFFY_API_KEY is required for the live demo.');

let pool: pg.Pool | undefined;
if (process.env.DATABASE_URL) {
  // TLS follows the address (sslmode=require); DATABASE_SSL=on forces it for hosts whose address leaves it out.
  pool = new pg.Pool({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    ...(process.env.DATABASE_SSL === 'on' ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  // An idle connection the database closes must not stop the demo.
  pool.on('error', (e) => console.warn('Database connection dropped: ' + e.message));
}
const stores = pool
  ? await pgStores(pool)
  : await fileStores(
      resolve(process.env.ATLAS_DATA_DIR ?? fileURLToPath(new URL('../../../.atlas-data/demo/', import.meta.url))),
    );
const secure = origin.startsWith('https://');
const classes = demoClasses(backend, stores, secret, {
  cookiePrefix: secure ? '__Host-atlas-' : 'atlas-demo-',
  secure,
  limits: { students: 6, attemptsPerDay: 250 },
  maxClasses: 2000,
  perAddressHourly: 20,
  idleDays: 14,
});
const groqKey = process.env.GROQ_API_KEY?.trim();
const nvidiaKey = process.env.NVIDIA_API_KEY?.trim();
const nemotron = nvidiaKey ? nemotronTutor(nvidiaKey, { usage: (line) => console.log(line) }) : undefined;
const tutor = groqKey
  ? groqTutor(groqKey, {
      models: process.env.ATLAS_GROQ_MODELS?.split(',')
        .map((m) => m.trim())
        .filter(Boolean),
      usage: (line) => console.log(line),
    })
  : undefined;
const site = resolve(process.env.ATLAS_SITE_DIR ?? fileURLToPath(new URL('../site-demo/', import.meta.url)));
const app = await makeDemoApp({
  origin,
  classes,
  secret,
  site,
  dailyWrites: Number(process.env.ATLAS_DEMO_DAILY_WRITES) || 600,
  tutor,
  nemotron,
  dailyAi: Number(process.env.ATLAS_DEMO_DAILY_AI) || 250,
  visitorAi: Number(process.env.ATLAS_DEMO_VISITOR_AI) || 60,
});
const sweep = () => classes.sweep().catch((e) => console.warn('Sweep failed: ' + (e as Error).message));
void sweep();
setInterval(sweep, 6 * 3600 * 1000).unref();
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void app.close().then(() => pool?.end()));
await app.listen({ port, host: hosted ? '0.0.0.0' : '127.0.0.1' });
console.log(
  'Canvas Atlas live demo on ' +
    origin +
    '/teach/ (student memory: Geniffy, records: ' +
    (pool ? 'Postgres' : 'files') +
    ', AI lessons: ' +
    ([tutor && 'Groq', nemotron && 'NVIDIA'].filter(Boolean).join(', ') || 'off') +
    ')',
);
