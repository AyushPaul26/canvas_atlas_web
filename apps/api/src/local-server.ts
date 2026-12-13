import { fileURLToPath } from 'node:url';
import { makeApp } from './app.ts';
import { installation } from './local-auth.ts';
import { startSpeech } from './local-speech.ts';

// This is a separate personal launcher. No .env, proxy, hosted client, database or desktop login.
const port = Number(process.argv[2] ?? 4187);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid local port');
const host = '127.0.0.1';
const local = await installation(fileURLToPath(new URL('../../../private/web-login/', import.meta.url)));
const app = await makeApp({ env: { ATLAS_ORIGIN: 'http://' + host + ':' + port }, local });
for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => void app.close());
let speech: Awaited<ReturnType<typeof startSpeech>> | undefined;
app.addHook('onClose', async () => {
  await speech?.close();
});
const address = await app.listen({ port, host });
try {
  speech = await startSpeech(port);
} catch {
  console.warn('Local voice service unavailable. Device voices and captions are still available.');
}
console.log('Canvas Atlas personal classroom ' + address + '/teach/');
