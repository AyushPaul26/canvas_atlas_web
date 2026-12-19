// Browser-side fixes of 19 December 2026 that can be checked without a browser.
import { expect, test } from 'vitest';
import { speechParts } from '../../apps/web/src/classroom/study/Reel';

test('a long reel card is spoken in parts a voice accepts, losing no words', () => {
  const sentence = 'Plants take in light, water and air to make their own food. ';
  const text = sentence.repeat(20).trim();
  const parts = speechParts(text);
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.every((p) => p.length <= 500)).toBe(true);
  expect(parts.join(' ')).toBe(text);
  expect(speechParts('Short card.')).toEqual(['Short card.']);
  // One sentence longer than the limit is cut at words.
  const long = speechParts(('word '.repeat(300)).trim());
  expect(long.every((p) => p.length <= 500)).toBe(true);
  expect(long.join(' ').split(' ')).toHaveLength(300);
});
