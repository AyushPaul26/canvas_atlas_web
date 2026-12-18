// Experiments a tutor designs: plain-maths graphs read safely into the desktop maths engine, and mechanics checked
// against the desktop physics rules. The engines themselves are the desktop's, run here as they run in the browser.
import { describe, expect, test } from 'vitest';
import { readExpression, usesTime } from '../../packages/protocol/src/expression';
import { boardSceneSchema, engineControls, graphModel } from '../../packages/protocol/src/board-scene';
import { createMathModelSession } from '../../packages/simulation/src/math-model';
import { createPhysicsModelSession } from '../../packages/simulation/src/physics-model';
import type { MathExpression } from '../../packages/protocol/src/math-model';

function value(e: MathExpression, x = 0, controls: Record<string, number> = {}, t = 0): number {
  if (typeof e === 'number') return e;
  if ('control' in e) return controls[e.control];
  if ('variable' in e) return e.variable === 'x' ? x : t;
  const [a, b = 0] = e.args.map((arg) => value(arg, x, controls, t));
  return { add: a + b, subtract: a - b, multiply: a * b, divide: a / b, power: a ** b, negate: -a, sin: Math.sin(a), cos: Math.cos(a), tan: Math.tan(a), sqrt: Math.sqrt(a), abs: Math.abs(a), exp: Math.exp(a), ln: Math.log(a) }[e.op];
}
const names = new Set(['a', 'c', 'side-length']);

describe('reading plain maths', () => {
  test.each([
    ['a*x^2 - c', 3, 13],
    ['a x² − c', 3, 13],
    ['2x + 1', 3, 7],
    ['2(x + 1)', 3, 8],
    ['x(x - 2)', 3, 3],
    ['-x^2', 3, -9],
    ['2^3^2', 0, 512],
    ['x^-1', 4, 0.25],
    ['sqrt(x) + abs(-2)', 9, 5],
    ['√x', 16, 4],
    ['sin(pi/2) * 3', 0, 3],
    ['x-1', 5, 4],
    ['side-length * 2', 0, 8],
    ['1+2+3+4+5+6+7+8+9+10+11+12', 0, 78],
  ])('%s at x = %d is %d', (source, x, expected) => {
    expect(value(readExpression(source, names), x, { a: 2, c: 5, 'side-length': 4 })).toBeCloseTo(expected, 9);
  });
  test.each(['alert(1)', 'x; c', 'b * x', 'constructor', '2 +', '(x', 'x)', 'Math.max(x)', '"x"'])('"%s" is refused', (source) =>
    expect(() => readExpression(source, names)).toThrow(),
  );
  test('a point may not use x, and time is noticed', () => {
    expect(() => readExpression('x + 1', names, true)).toThrow(/cannot use x/);
    expect(usesTime(readExpression('2 sin(t)', names, true))).toBe(true);
    expect(usesTime(readExpression('a + 1', names, true))).toBe(false);
  });
});

const parabola = {
  controls: [
    { id: 'c', label: 'c', min: -9, max: 9, value: 4 },
    { id: 'h', label: 'Point x', min: -4, max: 4, value: 1 },
  ],
  graph: {
    left: -5,
    right: 5,
    bottom: -10,
    top: 10,
    plots: [{ id: 'curve', label: 'y = x² − c', y: 'x^2 - c' }],
    points: [{ id: 'p', label: 'P', x: 'h', y: 'h^2 - c', dragX: 'h' }],
  },
};

describe('graphs', () => {
  test('a graph runs in the desktop maths engine and follows its controls', () => {
    const scene = boardSceneSchema.parse(parabola);
    const session = createMathModelSession(graphModel(scene.graph!, scene.controls), engineControls(scene.controls), {});
    const first = session.render().state as { points: { x: number; y: number }[]; curves: unknown[] };
    expect(first.points[0]).toMatchObject({ x: 1, y: -3 });
    expect(first.curves).toHaveLength(1);
    const moved = session.input({ h: 3 }).state as { points: { x: number; y: number }[] };
    expect(moved.points[0]).toMatchObject({ x: 3, y: 5 });
    expect(() => session.input({ h: 40 })).toThrow();
  });
  test.each([
    [{ ...parabola.graph, plots: [{ id: 'curve', y: 'x^2 - k' }] }, /Unknown name ..k../],
    [{ ...parabola.graph, points: [{ id: 'p', x: 'h + 1', y: '0', dragX: 'h' }] }, /directly reference/],
    [{ ...parabola.graph, left: 5 }, /positive width/],
  ])('an invalid graph is refused with its reason', (graph, reason) => {
    const r = boardSceneSchema.safeParse({ ...parabola, graph });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(reason);
  });
});

const ramp = {
  controls: [{ id: 'g', label: 'Gravity', min: 0, max: 20, value: 9.8, unit: 'm/s²' }],
  physics: {
    bodies: [
      { id: 'ground', shape: 'rect', x: 5, y: 6, width: 12, height: 0.4, isStatic: true, color: '#5b6b80' },
      { id: 'ball', shape: 'circle', x: 2, y: 1, radius: 0.4, restitution: 0.6, label: 'Ball' },
    ],
    bindings: [{ controlId: 'g', target: 'gravityY' }],
  },
};

describe('mechanics', () => {
  test('a valid experiment runs in the desktop physics engine and falls under gravity', () => {
    const scene = boardSceneSchema.parse(ramp);
    const session = createPhysicsModelSession(
      { version: 1, kind: 'physics', ...scene.physics! },
      engineControls(scene.controls),
      {},
    );
    const y0 = (session.render().state as { bodies: { id: string; y: number }[] }).bodies[1].y;
    for (let i = 0; i < 30; i++) session.step();
    const y1 = (session.render().state as { bodies: { id: string; y: number }[] }).bodies[1].y;
    expect(y1).toBeGreaterThan(y0);
    expect(session.render().measurements?.time_s).toBeCloseTo(0.5, 5);
    session.dispose();
  });
  test.each([
    [{ ...ramp, controls: [{ ...ramp.controls[0], max: 80 }] }, /between -50 and 50/],
    [{ ...ramp, physics: { ...ramp.physics, bindings: [{ controlId: 'g', target: 'velocityX', bodyId: 'ground' }] } }, /moving body/],
    [{ ...ramp, physics: { ...ramp.physics, bindings: [] } }, /must set a physics value/],
    [{ ...ramp, graph: parabola.graph }, /at most one/],
  ])('an invalid experiment is refused with its reason', (raw, reason) => {
    const r = boardSceneSchema.safeParse(raw);
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(reason);
  });
});
