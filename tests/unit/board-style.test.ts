import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { toLatex } from '../../apps/web/src/classroom/live/MathText';
import { seedOf, shapePaths } from '../../apps/web/src/classroom/live/Sketch';

describe('maths captions', () => {
  it('typesets short equations and leaves prose alone', () => {
    expect(toLatex('2 × 18 = 36')).toBe('2  \\times  18 = 36');
    expect(toLatex('√36 = 6')).toBe('\\sqrt{36} = 6');
    expect(toLatex('y = x² - 4')).toBe('y = x^{2} - 4');
    expect(toLatex('6 x 6 = 36')).toBe('6 \\times 6 = 36');
    expect(toLatex('Two rows of eighteen tiles cover all thirty six')).toBeUndefined();
    expect(toLatex('Trace the top edge')).toBeUndefined();
  });
  it('keeps units and words as upright text', () => {
    expect(toLatex('7 m × 7 m = 49 m²')).toBe('7 m  \\times  7 m = 49 m^{2}');
    expect(toLatex('area = 36 tiles')).toBe('\\text{ area } = 36 \\text{ tiles }');
  });
  it('produces LaTeX KaTeX accepts, and escapes characters that could break it', () => {
    for (const text of ['2 × 18 = 36', '√36 = 6', 'y = x² - 4', 'area = 36 tiles', '50% of 8 = 4', 'x_1 = {2}'])
      expect(() => katex.renderToString(toLatex(text) ?? text, { throwOnError: true, trust: false })).not.toThrow();
  });
});

describe('hand-drawn shapes', () => {
  type Shape = Parameters<typeof shapePaths>[0];
  const box: Shape = { id: 'leaf-box', kind: 'box', points: [[100, 100], [300, 220]], label: 'Leaf', tone: 'mint', cue: 0 };
  const copy = (s: Shape): Shape => ({ ...s, points: s.points.map((p) => [p[0], p[1]] as [number, number]) });
  it('draws the same object identically every time (stable wobble)', () => {
    const a = shapePaths(copy(box));
    const b = shapePaths(copy(box));
    expect(a.map((p) => p.d)).toEqual(b.map((p) => p.d));
    expect(seedOf('leaf-box')).toBe(seedOf('leaf-box'));
    expect(seedOf('leaf-box')).not.toBe(seedOf('stem'));
  });
  it('gives filled shapes a hatched fill plus an outline, arrows a head, and labels no strokes', () => {
    const filled = shapePaths(copy(box));
    expect(filled.some((p) => p.fill)).toBe(true);
    expect(filled.some((p) => !p.fill)).toBe(true);
    const arrow = shapePaths({ id: 'co2', kind: 'arrow', points: [[50, 50], [200, 120]], label: 'CO2 in', tone: 'sky', cue: 1 });
    expect(arrow.length).toBeGreaterThanOrEqual(2);
    expect(shapePaths({ id: 'name', kind: 'label', points: [[400, 60]], label: 'Leaf', tone: 'ink', cue: 0 })).toEqual([]);
    const closed = shapePaths({
      id: 'blob',
      kind: 'path',
      points: [[10, 10], [80, 10], [80, 80], [10, 10]],
      label: 'Region',
      tone: 'gold',
      cue: 0,
    });
    expect(closed.some((p) => p.fill)).toBe(true);
  });
});
