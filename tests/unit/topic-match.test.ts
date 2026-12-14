// Audit S5: first-match regular expressions without word boundaries opened the wrong prepared lesson.
import { expect, test } from 'vitest';
import { catalogue, getSample } from '../../apps/web/src/classroom/lessons';
import { subjectFor } from '../../packages/teacher/src/live/activities';

test.each([
  ['how plants use sun and water', undefined],
  ['Geography of India', undefined],
  ['balanced diet', undefined],
  ['cloud computing', undefined],
  ['first half of the 20th century', undefined],
  ['Times Square history', undefined],
  ['balancing chemical equations', undefined],
  ['earthquakes', undefined],
  ['rain forest animals', undefined],
  ['roots of a plant', undefined],
  ['Square roots', 'roots'],
  ['square root of 49', 'roots'],
  ['perfect squares', 'roots'],
  ['linear equations', 'algebra'],
  ['solve for x', 'algebra'],
  ['Why do we have day and night?', 'earth'],
  ['the orbit of the earth', 'earth'],
  ['equivalent fractions', 'fraction'],
  ['what is one half of 8', 'fraction'],
  ['slope of a line', 'graph'],
  ['y = 2x + 1', 'graph'],
  ['the water cycle', 'water'],
  ['why do puddles dry up', 'water'],
  ...catalogue.map((c) => [c.prompt, c.id] as [string, string]),
])('"%s" opens %s', (prompt, id) => expect(getSample(prompt)?.topic).toBe(id));

test.each([
  ['Square roots', 'square'],
  ['tiles', 'square'],
  ['Geography of India', ''],
  ['balanced diet', ''],
  ['Times Square', ''],
  ['earthquakes', ''],
  ['Earth', 'earth'],
  ['quadratic equations', 'parabola'],
  ['linear equations', 'equation'],
  ['chemical equations', ''],
])('guided practice for "%s" is %s', (prompt, kind) => expect(subjectFor(prompt)).toBe(kind));
