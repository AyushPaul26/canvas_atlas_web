// Fixes of 19 December 2026: page loads are not rate limited, free lessons run on the personal server without sign-in,
// student and file names are accepted as people write them, a replaced syllabus replaces, and a forgotten student
// stays forgotten.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { makeApp } from '../src/app.ts';
import { ClassMemory, studentSpace } from '../src/memory/classroom.ts';
import type { installation } from '../src/local-auth.ts';
import type { MemoryBackend } from '../src/memory/backend.ts';
import type { Tutor } from '../src/demo/tutor.ts';
import { fakeMemory } from './fake-memory.ts';

const origin = 'http://127.0.0.1:4187';
const host = '127.0.0.1:4187';
type Install = Awaited<ReturnType<typeof installation>>;
const install = (): Install => ({
  hostId: 'urn:uuid:206f2972-73a0-4acf-9842-c38012242983',
  async read() {
    return undefined;
  },
  async write() {},
});
const fraction = { kind: 'fraction' as const, value: 1, title: 'Fractions', objective: 'Add.', evidence: 'Explain.', minutes: 3 };

test('pages, fonts and images are not counted by the rate limit; the API still is', async (t) => {
  const site = await mkdtemp(join(tmpdir(), 'atlas-site-'));
  t.after(() => rm(site, { recursive: true, force: true }));
  await writeFile(join(site, 'index.html'), '<!doctype html><title>Atlas</title>');
  const app = await makeApp({ local: install(), env: { ATLAS_ORIGIN: origin }, site });
  t.after(() => app.close());
  for (let i = 0; i < 200; i++) assert.equal((await app.inject({ url: '/', headers: { host } })).statusCode, 200);
  let limited = false;
  for (let i = 0; i < 200 && !limited; i++)
    limited = (await app.inject({ url: '/api/capabilities', headers: { host } })).statusCode === 429;
  assert.equal(limited, true);
});

test('with a free model, the personal server teaches without sign-in', async (t) => {
  const asked: string[] = [];
  const guestTutor: Tutor = {
    async generate(input) {
      asked.push(input.task + ':' + input.prompt);
      return { text: 'Plants make food from light.' };
    },
  };
  const app = await makeApp({ local: install(), env: { ATLAS_ORIGIN: origin }, serve: false, guestTutor });
  t.after(() => app.close());
  const caps = (await app.inject({ url: '/api/capabilities', headers: { host } })).json();
  assert.equal(caps.login, true, 'ChatGPT sign-in is still offered');
  assert.deepEqual(
    [caps.account.id, caps.account.provider, caps.account.granted, caps.account.models[0].id],
    ['local-guest', 'Groq', true, 'groq'],
  );
  const answer = await app.inject({
    method: 'POST',
    url: '/api/ai',
    payload: { task: 'ask', prompt: 'How do plants eat?', model: 'auto', context: '' },
    headers: { host, origin, 'x-atlas': 'classroom', 'x-atlas-account': 'local-guest' },
  });
  assert.equal(answer.statusCode, 200);
  assert.equal(answer.json().text, 'Plants make food from light.');
  assert.deepEqual(asked, ['ask:How do plants eat?']);
  // Without the free model, nothing changes: no account, and AI needs sign-in.
  const plain = await makeApp({ local: install(), env: { ATLAS_ORIGIN: origin }, serve: false });
  t.after(() => plain.close());
  assert.equal((await plain.inject({ url: '/api/capabilities', headers: { host } })).json().account, null);
});

test('names and file names are accepted as people write them, and refusals say why', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-names-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fake = fakeMemory();
  const memory = { class: await ClassMemory.open(fake.backend, dir), secret: randomBytes(32) };
  const app = await makeApp({ local: install(), env: { ATLAS_ORIGIN: origin }, serve: false, memory });
  t.after(() => app.close());
  const post = (url: string, payload: unknown) =>
    app.inject({ method: 'POST', url, payload: payload as object, headers: { host, origin, 'x-atlas': 'classroom' } });
  for (const [typed, kept] of [
    ['O’Brien', "O'Brien"],
    ['7B student', '7B student'],
    ['  Asha   K. ', 'Asha K.'],
  ]) {
    const r = await post('/api/class/students', { name: typed });
    assert.equal(r.statusCode, 200, typed);
    assert.equal(r.json().name, kept);
  }
  const bad = await post('/api/class/students', { name: '<b>x</b>' });
  assert.equal(bad.statusCode, 400);
  assert.match(bad.json().message, /letters, numbers/);
  assert.match((await post('/api/class/students', { name: '   ' })).json().message, /Type the student/);

  const data = Buffer.from('Unit 1 Fractions').toString('base64');
  const first = await post('/api/class/syllabus', { filename: 'Physics & Chemistry – Class 8.pdf', data });
  assert.equal(first.statusCode, 200);
  assert.equal(first.json().name, 'Physics and Chemistry Class 8.pdf');
  assert.match((await post('/api/class/syllabus', { filename: 'notes.exe', data })).json().message, /PDF, Word/);
  // Replacing: the old file's memories go, and only the new one answers.
  const second = await post('/api/class/syllabus', { filename: 'New syllabus.txt', data });
  assert.equal(second.json().name, 'New syllabus.txt');
  const batch = [...fake.spaces.entries()].filter(([name]) => !name.includes('student'));
  assert.equal(batch.length, 1);
  assert.deepEqual(batch[0][1].map((m) => m.title), ['New syllabus.txt']);
});

test('a student forgotten while a mastery is being recorded stays forgotten', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'atlas-forget-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const fake = fakeMemory();
  // The mastery correction waits here, as the real service does while it learns, so the forget lands in between.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  let waiting = false;
  const backend: MemoryBackend = {
    forget: (name) => fake.backend.forget(name),
    space(name) {
      const space = fake.backend.space(name);
      return {
        ...space,
        async correct(id, text) {
          waiting = true;
          await held;
          return space.correct(id, text);
        },
      };
    },
  };
  const memory = await ClassMemory.open(backend, dir);
  const student = await memory.addStudent('Riya (test)');
  const answer = (text: string) => memory.attempt(student.id, { goal: fraction, answer: text, at: new Date() });
  await answer('2/5 because I added the tops and the bottoms');
  await answer('5/6 because 3/6 and 2/6 make 5/6');
  await answer('5/6, I cut both into sixths');
  while (!waiting) await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(await memory.forget(student.id), true);
  assert.equal(fake.spaces.has(studentSpace(student.id)), false);
  release();
  await Promise.all(memory.pending);
  assert.equal(fake.spaces.has(studentSpace(student.id)), false, 'the late correction must not bring the space back');
});
