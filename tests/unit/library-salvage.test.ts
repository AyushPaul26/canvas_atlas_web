// Audit S1: one saved lesson that failed the schema used to hide the whole library and disable saving.
import { expect, test } from 'vitest';
import { librarySchema, salvageLibrary } from '../../packages/protocol/src/classroom';
import { blank } from '../../apps/web/src/classroom/store';
import { catalogue, newLesson } from '../../apps/web/src/classroom/lessons';

const lesson = (touched = Date.now()) => ({ ...newLesson(catalogue[0].plan, 'sample', 'Squares'), touched });

test('a valid library opens unchanged', () => {
  const library = { ...blank(), lessons: [lesson()] };
  const opened = salvageLibrary(library, blank);
  expect(opened).toEqual({ library: librarySchema.parse(library), setAside: [], newer: false });
});

test('a lesson that no longer fits is set aside, unchanged, and the rest open', () => {
  const good = lesson();
  const broken = { ...lesson(), index: 99 };
  const opened = salvageLibrary({ ...blank(), lessons: [good, broken, { ...good }] }, blank);
  expect(opened.library.lessons.map((l) => l.id)).toEqual([good.id]);
  expect(opened.setAside).toEqual([broken, good]);
  expect(opened.newer).toBe(false);
});

test('invalid preferences keep every field that is still valid', () => {
  const prefs = { ...blank().prefs, pace: 1.5, level: 'Class 9', voice: { provider: 'retired-provider' } };
  const opened = salvageLibrary({ lessons: [lesson()], prefs }, blank);
  expect(opened.library.prefs).toMatchObject({ pace: 1.5, level: 'Class 9', voice: blank().prefs.voice });
  expect(opened.library.lessons).toHaveLength(1);
});

test('over the limit, the least recently used lessons wait aside', () => {
  const lessons = Array.from({ length: 42 }, (_, i) => lesson(1000 + i));
  const opened = salvageLibrary({ ...blank(), lessons }, blank);
  expect(opened.library.lessons).toHaveLength(40);
  expect(opened.setAside.map((l) => (l as { touched: number }).touched)).toEqual([1000, 1001]);
});

test('a library from a newer version is reported, and garbage opens as an empty library', () => {
  expect(salvageLibrary({ ...blank(), format: 2 }, blank).newer).toBe(true);
  expect(salvageLibrary({ ...blank(), format: 1 }, blank).newer).toBe(false);
  expect(salvageLibrary('not a library', blank)).toEqual({ library: blank(), setAside: [], newer: false });
});
