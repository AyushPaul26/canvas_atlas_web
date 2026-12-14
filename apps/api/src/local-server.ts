import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { mkdir } from 'node:fs/promises';
import { makeApp } from './app.ts';
import { installation } from './local-auth.ts';
import { startSpeech } from './local-speech.ts';
import { geniffyBackend } from './memory/backend.ts';
import { ClassMemory } from './memory/classroom.ts';
import { cookieSecret } from './memory/routes.ts';

// This is a separate personal launcher. No proxy, hosted client, database or desktop login. The only setting read
// from .env is GENIFFY_API_KEY, by the Geniffy SDK.
const port = Number(process.argv[2] ?? 4187);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid local port');
const host = '127.0.0.1';
const local = await installation(fileURLToPath(new URL('../../../private/web-login/', import.meta.url)));
// ATLAS_SITE_DIR lets a second instance serve its own build, leaving apps/api/site untouched.
const site = process.env.ATLAS_SITE_DIR ? resolve(process.env.ATLAS_SITE_DIR) : undefined;
// Student memory (Geniffy) is on when GENIFFY_API_KEY is set, in the environment or in .env in the folder the
// server runs from. The class file and the cookie secret stay in .atlas-data, which git ignores.
const data = fileURLToPath(new URL('../../../.atlas-data/', import.meta.url));
const backend = geniffyBackend();
const memory = {
  class: backend ? await ClassMemory.open(backend, data) : undefined,
  secret: await cookieSecret(await mkdir(data, { recursive: true, mode: 0o700 }).then(() => data)),
};
console.log(backend ? 'Student memory: on (Geniffy).' : 'Student memory: off. Add GENIFFY_API_KEY to .env to turn it on.');
const app = await makeApp({ env: { ATLAS_ORIGIN: 'http://' + host + ':' + port }, local, site, memory });
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => void app.close());
let speech: Awaited<ReturnType<typeof startSpeech>> | undefined;
app.addHook('onClose', async () => {
  await speech?.close();
});
const address = await app.listen({ port, host });
try {
  speech = await startSpeech(port, site);
} catch {
  console.warn('Local voice service unavailable. Device voices and captions are still available.');
}
console.log('Canvas Atlas personal classroom ' + address + '/teach/');
