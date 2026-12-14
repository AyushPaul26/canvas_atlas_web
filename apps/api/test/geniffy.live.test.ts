import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { geniffyBackend } from '../src/memory/backend.ts';

// Talks to the real Geniffy service, so it runs only when GENIFFY_API_KEY is in the environment:
// `npm run test:geniffy` reads it from .env. It writes to a throwaway test space and erases it afterwards.
test(
  'Geniffy: a note is learned, comes back in a briefing, can be corrected, and the test space is erased',
  { skip: !process.env.GENIFFY_API_KEY && 'GENIFFY_API_KEY is not set (npm run test:geniffy reads it from .env)' },
  async (t) => {
    const backend = geniffyBackend();
    assert.ok(backend, 'the key was refused by the SDK');
    const name = 'test_atlas_' + randomBytes(4).toString('hex');
    t.after(() => backend.forget(name));
    const space = backend.space(name);
    const source = await space.add({
      title: 'Test attempt',
      labels: { kind: 'test' },
      text: 'On 2026-12-15 the test student added the denominators when adding fractions: they answered 1/2 + 1/3 = 2/5.',
    });
    assert.equal(await space.wait(source.id, 90000), 'learned');
    assert.match(await space.briefing('fractions'), /denominator|2\/5|fraction/i);
    const learned = await space.list({ kind: 'test' });
    assert.ok(learned.length > 0, 'memories learned from a labelled note can be found by its labels');
    await space.correct(
      learned[0].id,
      'On 2026-12-17 the test student mastered adding fractions with unlike denominators.',
    );
  },
);
