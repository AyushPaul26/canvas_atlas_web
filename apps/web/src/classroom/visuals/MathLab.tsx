// The maths labs: marker on dotted paper. Each one is drawn from the same numbers it shows, and each has something to
// take hold of: the point on the curve, the turning radius, the edge of the area, the sides of the triangle.
import { useEffect, useMemo, useRef, type PointerEvent, type ReactNode } from 'react';
import rough from 'roughjs';
import { evaluate, readExpression } from '../../../../../packages/protocol/src/expression';
import { reportExperiment } from '../live/experiment-state';
import { pressable } from '../live/press';
import { Readings, type LabProps } from './ModelStage';
import { clamp, mix, ramp, type Reading } from './numbers';

const RED = '#e5383b',
  BLUE = '#1971c2',
  GREEN = '#2b8a3e',
  ORANGE = '#e8590c',
  INK = '#22252d',
  LIT = '#ffd43b';
const W = 900,
  H = 500;
const generator = rough.generator();
/** A hand-ruled path. */
function Sketch({ d, color = INK, width = 2.6, fill, seed = 1, opacity, rough: r = 0.7 }: { d: string; color?: string; width?: number; fill?: string; seed?: number; opacity?: number; rough?: number }) {
  const paths = useMemo(
    () => generator.toPaths(generator.path(d, { stroke: color, strokeWidth: width, roughness: r, bowing: 0.6, seed, fill, fillStyle: 'hachure', hachureGap: 9, fillWeight: 1.3, hachureAngle: -45, preserveVertices: true })),
    [d, color, width, fill, seed, r],
  );
  return (
    <g opacity={opacity}>
      {paths.map((p, i) => (
        <path key={i} d={p.d} stroke={p.stroke} strokeWidth={p.strokeWidth} fill="none" strokeLinecap="round" opacity={p.strokeWidth < 1.5 ? 0.55 : 1} />
      ))}
    </g>
  );
}
type LabelProps = { x: number; y: number; children: ReactNode; color?: string; size?: number; anchor?: 'start' | 'middle' | 'end'; lit?: boolean; on?: () => void; name?: string };
/** Handwriting; highlighted in yellow while the voice names it. */
function Word({ x, y, children, color = INK, size = 21, anchor = 'middle', lit, on, name }: LabelProps) {
  const text = String(Array.isArray(children) ? children.join('') : children),
    wide = text.length * size * 0.52 + 14,
    left = anchor === 'middle' ? x - wide / 2 : anchor === 'end' ? x - wide + 7 : x - 7;
  return (
    <g {...(on && name ? pressable(name, on) : {})} className={on ? 'lab-word' : undefined}>
      <rect x={left} y={y - size * 0.95} width={wide} height={size * 1.35} rx={3} fill={LIT} opacity={lit ? 0.85 : 0} transform={'rotate(-1.2 ' + x + ' ' + y + ')'} />
      <text x={x} y={y} fill={color} fontSize={size} textAnchor={anchor}>
        {children}
      </text>
    </g>
  );
}

export function MathLab(p: LabProps) {
  const { about, values, marks, chosen, choose, model } = p;
  const lit = (id: string) => !!marks[id]?.highlighted || chosen === id;
  const shown = (id: string) => marks[id]?.visible ?? true;
  const v = Object.fromEntries(about.controls.map((c) => [c.id, values[c.id] ?? c.value]));
  const lab: Lab = { v, set: p.change, lit, shown, open: (id) => () => choose(id), running: p.running, formula: model.formula ?? undefined, name: (id) => about.parts.find((x) => x.id === id)?.label ?? id };
  const Drawing = { derivative: Derivative, integral: Integral, 'unit-circle': UnitCircle, pythagoras: Pythagoras, fractions: Fractions }[about.name];
  if (!Drawing) return null;
  return <Drawing {...lab} title={about.title} model={about.name} />;
}
type Lab = {
  v: Record<string, number>;
  set: (values: Record<string, number>) => void;
  lit: (id: string) => boolean;
  shown: (id: string) => boolean;
  open: (id: string) => () => void;
  name: (id: string) => string;
  running: boolean;
  formula?: string;
};
type Drawn = Lab & { title: string; model: string };

function Paper({ title, model, v, readings, children, drag }: { title: string; model: string; v: Record<string, number>; readings: Reading[]; children: ReactNode; drag?: (x: number, y: number) => void }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    reportExperiment({ kind: 'model', controls: v, readings: { model, ...Object.fromEntries(readings.map((r) => [r.label, r.value])) } });
  }, [JSON.stringify(v)]);
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag || !svg.current || !(e.buttons & 1)) return;
    const m = svg.current.getScreenCTM();
    if (!m) return;
    const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    drag(at.x, at.y);
  };
  return (
    <>
      <svg
        ref={svg}
        className={'lab-paper' + (drag ? ' draggable' : '')}
        viewBox={'0 0 ' + W + ' ' + H}
        role="group"
        aria-label={title}
        onPointerDown={(e) => {
          if (!drag || (e.target as Element).closest('.lab-word')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e);
        }}
        onPointerMove={move}
      >
        {children}
      </svg>
      <Readings list={readings} />
    </>
  );
}

/** The formula as a function of x, or the usual example when there is none. */
function useFormula(text: string | undefined, usual: string) {
  return useMemo(() => {
    for (const source of [text, usual]) {
      if (!source) continue;
      try {
        const read = readExpression(source, new Set());
        const f = (x: number) => evaluate(read, {}, x);
        if ([-2, -0.5, 0.7, 2].some((x) => Number.isFinite(f(x)))) return { f, text: pretty(source) };
      } catch {
        /* the usual one instead */
      }
    }
    return { f: (x: number) => x, text: 'x' };
  }, [text, usual]);
}
const pretty = (s: string) => s.replace(/\^2/g, '²').replace(/\^3/g, '³').replace(/\s*\*\s*/g, '·').replace(/-/g, '−');
const n2 = (n: number) => (Math.abs(n) < 0.005 ? '0' : String(+n.toFixed(2)).replace('-', '−'));

/** Room for a curve: the y range that shows it, without letting one steep end flatten the rest. */
function span(f: (x: number) => number, a: number, b: number): [number, number] {
  const ys = Array.from({ length: 121 }, (_, i) => f(mix(a, b, i / 120))).filter(Number.isFinite).sort((p, q) => p - q);
  if (!ys.length) return [-3, 3];
  const [low, high] = [Math.min(0, ys[Math.floor(ys.length * 0.03)]), Math.max(0, ys[Math.floor(ys.length * 0.97)])];
  const pad = Math.max(0.6, (high - low) * 0.14);
  return [low - pad, high + pad];
}
function axes(box: [number, number, number, number], a: number, b: number, [low, high]: [number, number]) {
  const [left, top, w, h] = box;
  return {
    x: (n: number) => left + ((n - a) / (b - a)) * w,
    y: (n: number) => top + h - ((n - low) / (high - low)) * h,
    backX: (px: number) => a + ((px - left) / w) * (b - a),
  };
}
function trace(f: (x: number) => number, a: number, b: number, to: { x: (n: number) => number; y: (n: number) => number }, low = -60, high = H + 60) {
  let d = '',
    pen = false;
  for (let i = 0; i <= 160; i++) {
    const x = mix(a, b, i / 160),
      y = to.y(f(x));
    if (!Number.isFinite(y) || y < low || y > high) {
      pen = false;
      continue;
    }
    d += (pen ? 'L' : 'M') + to.x(x).toFixed(1) + ' ' + y.toFixed(1);
    pen = true;
  }
  return d;
}
function Axis({ box, to, a, b, step = 1 }: { box: [number, number, number, number]; to: ReturnType<typeof axes>; a: number; b: number; step?: number }) {
  const [left, top, w, h] = box,
    y0 = clamp(to.y(0), top, top + h),
    x0 = clamp(to.x(0), left, left + w);
  return (
    <g>
      <Sketch d={'M' + left + ' ' + y0 + 'H' + (left + w)} width={1.8} color="#5c6270" />
      <Sketch d={'M' + x0 + ' ' + top + 'V' + (top + h)} width={1.8} color="#5c6270" seed={2} />
      {Array.from({ length: Math.floor((b - a) / step) + 1 }, (_, i) => Math.ceil(a) + i * step)
        .filter((n) => n && n <= b)
        .map((n) => (
          <text key={n} x={to.x(n)} y={y0 + 20} fontSize={14} fill="#626979" textAnchor="middle">
            {String(n).replace('-', '−')}
          </text>
        ))}
    </g>
  );
}

function Derivative({ v, set, lit, shown, open, name, formula, title, model }: Drawn) {
  const { f, text } = useFormula(formula, 'x^3 / 3 - x');
  const [a, b] = [-3.2, 3.2];
  const slope = (x: number) => (f(x + 1e-4) - f(x - 1e-4)) / 2e-4;
  const top: [number, number, number, number] = [60, 24, 780, 268],
    low: [number, number, number, number] = [60, 330, 780, 140];
  const to = useMemo(() => axes(top, a, b, span(f, a, b)), [f]),
    under = useMemo(() => axes(low, a, b, span(slope, a, b)), [f]);
  const curve = useMemo(() => trace(f, a, b, to, 4, 312), [f]);
  const x = v.x,
    h = v.h,
    y = f(x),
    m = slope(x),
    chord = h > 0.005 ? (f(x + h) - y) / h : m;
  /** A line through the point, cut to the width of the paper it needs. */
  const through = (k: number, reach: number) => {
    const len = reach / Math.hypot(to.x(1) - to.x(0), (to.y(0) - to.y(1)) * k);
    return 'M' + to.x(x - len) + ' ' + to.y(y - k * len) + 'L' + to.x(x + len) + ' ' + to.y(y + k * len);
  };
  const drawn = useMemo(() => trace(slope, a, x, under, 322, 480), [f, x]);
  const run = h > 0.03;
  return (
    <Paper title={title} model={model} v={v} drag={(px) => set({ x: +clamp(to.backX(px), -3, 3).toFixed(2) })} readings={[
      { label: 'Slope at x = ' + n2(x), value: n2(m) },
      ...(run ? [{ label: 'Slope across the gap', value: '(' + n2(f(x + h)) + ' − ' + n2(y) + ') ÷ ' + n2(h) + ' = ' + n2(chord) }] : []),
    ]}>
      <Axis box={top} to={to} a={a} b={b} />
      {shown('curve') && <Sketch d={curve} color={lit('curve') ? ORANGE : INK} width={lit('curve') ? 5 : 3.6} rough={0.35} />}
      <Word x={60} y={44} anchor="start" size={25} lit={lit('curve')} on={open('curve')} name={name('curve')}>
        f(x) = {text}
      </Word>
      {shown('secant') && run && (
        <g>
          <Sketch d={through(chord, 175)} color={BLUE} width={2.4} rough={0.4} seed={4} opacity={0.85} />
          <path d={'M' + to.x(x) + ' ' + to.y(y) + 'H' + to.x(x + h) + 'V' + to.y(f(x + h))} fill="none" stroke={BLUE} strokeWidth={2} strokeDasharray="5 6" />
          <circle cx={to.x(x + h)} cy={to.y(f(x + h))} r={lit('secant') ? 11 : 8} fill={BLUE} />
          <Word x={to.x(x + h / 2)} y={to.y(y) + 24} color={BLUE} size={18} lit={lit('secant')} on={open('secant')} name={name('secant')}>
            h = {n2(h)}
          </Word>
        </g>
      )}
      {shown('tangent') && (
        <g>
          <Sketch d={through(m, 190)} color={RED} width={lit('tangent') ? 6 : 4} rough={0.3} seed={3} />
          <circle className="lab-grip" cx={to.x(x)} cy={to.y(y)} r={22} fill={RED} opacity={0.14} />
          <circle cx={to.x(x)} cy={to.y(y)} r={10} fill={RED} stroke="#fff" strokeWidth={2.5} />
          <Word x={clamp(to.x(x) - 20, 150, 800)} y={clamp(to.y(y) - 26, 40, 280)} color={RED} anchor="end" lit={lit('tangent')} on={open('tangent')} name={name('tangent')}>
            slope = {n2(m)}
          </Word>
        </g>
      )}
      {shown('slope') && (
        <g>
          <Axis box={low} to={under} a={a} b={b} />
          <path d={trace(slope, a, b, under, 322, 480)} fill="none" stroke={RED} strokeWidth={2} strokeDasharray="2 8" strokeLinecap="round" opacity={0.5} />
          <Sketch d={drawn || 'M0 0'} color={RED} width={lit('slope') ? 5 : 3.4} rough={0.3} seed={5} />
          <path d={'M' + to.x(x) + ' ' + to.y(y) + 'V' + clamp(under.y(m), 322, 478)} stroke={RED} strokeWidth={1.4} strokeDasharray="3 6" opacity={0.6} />
          <circle cx={under.x(x)} cy={clamp(under.y(m), 322, 478)} r={7} fill={RED} />
          <Word x={836} y={350} anchor="end" color={RED} lit={lit('slope')} on={open('slope')} name={name('slope')}>
            slope of f, traced
          </Word>
        </g>
      )}
    </Paper>
  );
}

function Integral({ v, set, lit, shown, open, name, formula, title, model }: Drawn) {
  const { f, text } = useFormula(formula, 'x^2 / 3 + 1');
  const [a, b] = [-3.3, 4.3],
    box: [number, number, number, number] = [60, 30, 780, 410];
  const to = useMemo(() => axes(box, a, b, span(f, a, b)), [f]);
  const [from, end] = [Math.min(v.from, v.to - 0.1), v.to],
    n = Math.max(1, Math.round(v.n)),
    dx = (end - from) / n;
  const bars = Array.from({ length: n }, (_, i) => ({ x: from + i * dx, y: f(from + (i + 0.5) * dx) }));
  const total = bars.reduce((s, r) => s + r.y * dx, 0);
  // Simpson's rule, fine enough to be exact to the digits shown.
  const exact = useMemo(() => {
    const k = 400,
      h = (end - from) / k;
    let s = f(from) + f(end);
    for (let i = 1; i < k; i++) s += f(from + i * h) * (i % 2 ? 4 : 2);
    return (s * h) / 3;
  }, [f, from, end]);
  const region = useMemo(() => trace(f, from, end, to) + 'L' + to.x(end) + ' ' + to.y(0) + 'L' + to.x(from) + ' ' + to.y(0) + 'Z', [f, from, end]);
  return (
    <Paper
      title={title}
      model={model}
      v={v}
      drag={(px) => {
        const x = to.backX(px);
        // The nearer edge follows the finger.
        if (Math.abs(x - from) < Math.abs(x - end)) set({ from: +clamp(x, -3, 1).toFixed(1) });
        else set({ to: +clamp(x, 1.1, 4).toFixed(1) });
      }}
      readings={[
        { label: n + (n === 1 ? ' rectangle' : ' rectangles'), value: n2(total) },
        { label: 'Exact area', value: n2(exact) },
        { label: 'Still out by', value: String(+Math.abs(total - exact).toFixed(3)) },
      ]}
    >
      <Axis box={box} to={to} a={a} b={b} />
      {shown('area') && <path d={region} fill={lit('area') ? LIT : '#ffe8a1'} opacity={0.8} />}
      {shown('rectangles') &&
        bars.map((r, i) => {
          const [x, y, w, h] = [to.x(r.x), Math.min(to.y(r.y), to.y(0)), to.x(r.x + dx) - to.x(r.x), Math.abs(to.y(r.y) - to.y(0))];
          return n <= 16 ? (
            <Sketch key={i + '/' + n} d={'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + -w + 'Z'} color={r.y < 0 ? RED : BLUE} width={lit('rectangles') ? 3.4 : 2.2} fill={r.y < 0 ? RED : BLUE} seed={i + 1} rough={0.6} />
          ) : (
            <rect key={i + '/' + n} x={x} y={y} width={w} height={h} fill={r.y < 0 ? '#e5383b44' : '#1971c244'} stroke={r.y < 0 ? RED : BLUE} strokeWidth={1.1} />
          );
        })}
      {shown('curve') && <Sketch d={trace(f, a, b, to, 4, 470)} color={lit('curve') ? ORANGE : INK} width={lit('curve') ? 5.4 : 4} rough={0.3} />}
      {[from, end].map((x, i) => (
        <g key={i}>
          <path d={'M' + to.x(x) + ' ' + (to.y(0) + 6) + 'V' + to.y(f(x))} stroke={RED} strokeWidth={3} strokeLinecap="round" />
          <circle cx={to.x(x)} cy={to.y(0) + 6} r={11} fill={RED} stroke="#fff" strokeWidth={2.5} />
          <Word x={to.x(x)} y={to.y(0) + 44} color={RED} size={20}>
            {(i ? 'b = ' : 'a = ') + n2(x)}
          </Word>
        </g>
      ))}
      <Word x={92} y={62} anchor="start" size={25} lit={lit('curve')} on={open('curve')} name={name('curve')}>
        f(x) = {text}
      </Word>
      <Word x={92} y={98} anchor="start" size={20} color={BLUE} lit={lit('rectangles')} on={open('rectangles')} name={name('rectangles')}>
        height × width, added up
      </Word>
      <Word x={92} y={130} anchor="start" size={20} color="#a36a00" lit={lit('area')} on={open('area')} name={name('area')}>
        exact area = {n2(exact)}
      </Word>
    </Paper>
  );
}

function UnitCircle({ v, set, lit, shown, open, name, title, model }: Drawn) {
  const deg = v['angle-value'],
    q = (deg * Math.PI) / 180,
    [s, c] = [Math.sin(q), Math.cos(q)];
  const [cx, cy, r] = [235, 238, 165],
    [px, py] = [cx + c * r, cy - s * r],
    left = 470,
    wide = 390;
  const wx = left + (deg / 360) * wide;
  const wave = useMemo(() => Array.from({ length: 121 }, (_, i) => {
    const d = (deg * i) / 120;
    return (i ? 'L' : 'M') + (left + (d / 360) * wide).toFixed(1) + ' ' + (cy - Math.sin((d * Math.PI) / 180) * r).toFixed(1);
  }).join(''), [deg]);
  const whole = useMemo(() => Array.from({ length: 121 }, (_, i) => (i ? 'L' : 'M') + (left + (i / 120) * wide) + ' ' + (cy - Math.sin((i / 60) * Math.PI) * r)).join(''), []);
  const big = deg > 180 ? 1 : 0;
  return (
    <Paper
      title={title}
      model={model}
      v={v}
      drag={(x, y) => {
        if (x > left - 24) return set({ 'angle-value': Math.round(clamp((x - left) / wide) * 360) });
        const a = (Math.atan2(cy - y, x - cx) * 180) / Math.PI;
        set({ 'angle-value': Math.round((a + 360) % 360) });
      }}
      readings={[
        { label: 'sin ' + Math.round(deg) + '°', value: n2(s) },
        { label: 'cos ' + Math.round(deg) + '°', value: n2(c) },
        { label: 'sin² + cos²', value: n2(s * s) + ' + ' + n2(c * c) + ' = 1' },
      ]}
    >
      <Sketch d={'M30 ' + cy + 'H' + (left + wide + 14)} width={1.8} color="#5c6270" />
      <Sketch d={'M' + cx + ' 40V436'} width={1.8} color="#5c6270" seed={2} />
      <Sketch d={'M' + left + ' 50V426'} width={1.8} color="#5c6270" seed={3} />
      {shown('circle') && (
        <g {...pressable(name('circle'), open('circle'))} className="lab-word">
          <Sketch d={'M' + (cx + r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx - r) + ' ' + cy + 'A' + r + ' ' + r + ' 0 1 0 ' + (cx + r) + ' ' + cy} width={lit('circle') ? 5.5 : 3.4} color={lit('circle') ? ORANGE : INK} rough={0.35} />
        </g>
      )}
      {shown('angle') && deg > 0.5 && (
        <g>
          <path d={'M' + cx + ' ' + cy + 'L' + (cx + 46) + ' ' + cy + 'A46 46 0 ' + big + ' 0 ' + (cx + 46 * c) + ' ' + (cy - 46 * s) + 'Z'} fill={LIT} opacity={lit('angle') ? 1 : 0.6} />
          <Word x={cx + 78 * Math.cos(q / 2)} y={cy - 78 * Math.sin(q / 2) + 7} size={21} lit={lit('angle')} on={open('angle')} name={name('angle')}>
            {Math.round(deg)}°
          </Word>
        </g>
      )}
      <Sketch d={'M' + cx + ' ' + cy + 'L' + px + ' ' + py} width={3.4} rough={0.25} />
      {shown('cosine') && <path d={'M' + cx + ' ' + cy + 'H' + px} stroke={BLUE} strokeWidth={lit('cosine') ? 11 : 7} strokeLinecap="round" />}
      {shown('sine') && <path d={'M' + px + ' ' + cy + 'V' + py} stroke={RED} strokeWidth={lit('sine') ? 11 : 7} strokeLinecap="round" />}
      {shown('wave') && (
        <g>
          <path d={whole} fill="none" stroke={RED} strokeWidth={2} strokeDasharray="2 8" strokeLinecap="round" opacity={0.45} />
          <path d={wave} fill="none" stroke={RED} strokeWidth={lit('wave') ? 7 : 4.6} strokeLinecap="round" />
          <path d={'M' + px + ' ' + py + 'H' + wx} stroke={RED} strokeWidth={1.8} strokeDasharray="4 7" />
          <path d={'M' + wx + ' ' + cy + 'V' + py} stroke={RED} strokeWidth={5} strokeLinecap="round" opacity={0.55} />
          <circle cx={wx} cy={py} r={9} fill={RED} stroke="#fff" strokeWidth={2.5} />
          <Word x={left + wide} y={70} anchor="end" color={RED} lit={lit('wave')} on={open('wave')} name={name('wave')}>
            the heights, one after another
          </Word>
          {[90, 180, 270, 360].map((d) => (
            <text key={d} x={left + (d / 360) * wide} y={cy + 22} fontSize={14} fill="#626979" textAnchor="middle">
              {d}°
            </text>
          ))}
        </g>
      )}
      <circle className="lab-grip" cx={px} cy={py} r={24} fill={INK} opacity={0.1} />
      <circle cx={px} cy={py} r={11} fill={INK} stroke="#fff" strokeWidth={2.5} />
      {shown('sine') && (
        <Word x={px + (c < 0 ? -14 : 14)} y={(cy + py) / 2 + 7} anchor={c < 0 ? 'end' : 'start'} color={RED} lit={lit('sine')} on={open('sine')} name={name('sine')}>
          sin = {n2(s)}
        </Word>
      )}
      {shown('cosine') && (
        <Word x={(cx + px) / 2} y={cy + (s < 0 ? -14 : 30)} color={BLUE} lit={lit('cosine')} on={open('cosine')} name={name('cosine')}>
          cos = {n2(c)}
        </Word>
      )}
    </Paper>
  );
}

function Pythagoras({ v, set, lit, shown, open, name, title, model }: Drawn) {
  const { a, b, proof } = v;
  const side = a + b,
    unit = 372 / side,
    [ox, oy] = [62, 62],
    c = Math.hypot(a, b);
  const at = (x: number, y: number) => (ox + x * unit).toFixed(1) + ' ' + (oy + y * unit).toFixed(1);
  // Four copies of one triangle. First they stand in the corners, leaving c² in the middle. Then two of them slide so that
  // the pairs make rectangles, leaving a² and b². Each only slides: none is turned or stretched.
  const legs: [number, number][][] = [
    [[0, 0], [a, 0], [0, b]],
    [[side, 0], [side, a], [side - b, 0]],
    [[side, side], [side - a, side], [side, side - b]],
    [[0, side], [0, side - a], [b, side]],
  ];
  const k1 = ramp(proof, 0.05, 0.45),
    k2 = ramp(proof, 0.5, 0.92);
  // Triangle 2 joins triangle 0: its right corner moves to (a, b). Triangle 3 joins triangle 1 the same way.
  const move: [number, number][] = [
    [0, 0],
    [0, mix(0, b, k2)],
    [mix(0, -b, k1), mix(0, -a, k1)],
    [mix(0, a, k2), 0],
  ];
  const colors = ['#ff922b', '#4dabf7', '#ffa94d', '#74c0fc'];
  const done = proof > 0.93,
    begun = proof > 0.04;
  return (
    <Paper title={title} model={model} v={v} drag={(x) => set({ proof: +clamp((x - 90) / 330).toFixed(2) })} readings={[
      { label: 'a² + b²', value: n2(a * a) + ' + ' + n2(b * b) + ' = ' + n2(a * a + b * b) },
      { label: 'c²', value: n2(c * c) },
      { label: 'c', value: n2(c) },
    ]}>
      <rect x={ox} y={oy} width={372} height={372} fill="#fff" />
      {!begun && shown('square-c') && (
        <g>
          <path d={'M' + at(a, 0) + 'L' + at(side, a) + 'L' + at(b, side) + 'L' + at(0, b) + 'Z'} fill={lit('square-c') ? LIT : '#ffe8a1'} />
          <Word x={ox + 186} y={oy + 196} size={36} lit={lit('square-c')} on={open('square-c')} name={name('square-c')}>
            c²
          </Word>
        </g>
      )}
      {done && (
        <g>
          {shown('square-a') && (
            <g>
              <path d={'M' + at(0, b) + 'h' + a * unit + 'v' + a * unit + 'h' + -a * unit + 'Z'} fill={lit('square-a') ? LIT : '#ffd8a8'} />
              <Word x={ox + (a / 2) * unit} y={oy + (b + a / 2) * unit + 12} size={Math.min(36, a * unit * 0.4)} lit={lit('square-a')} on={open('square-a')} name={name('square-a')}>
                a²
              </Word>
            </g>
          )}
          {shown('square-b') && (
            <g>
              <path d={'M' + at(a, 0) + 'h' + b * unit + 'v' + b * unit + 'h' + -b * unit + 'Z'} fill={lit('square-b') ? LIT : '#d0ebff'} />
              <Word x={ox + (a + b / 2) * unit} y={oy + (b / 2) * unit + 12} size={Math.min(36, b * unit * 0.4)} lit={lit('square-b')} on={open('square-b')} name={name('square-b')}>
                b²
              </Word>
            </g>
          )}
        </g>
      )}
      {shown('triangles') &&
        legs.map((t, i) => (
          <g key={i} transform={'translate(' + move[i][0] * unit + ' ' + move[i][1] * unit + ')'} {...pressable(name('triangles'), open('triangles'))} className="lab-word">
            <path d={'M' + t.map(([x, y]) => at(x, y)).join('L') + 'Z'} fill={colors[i]} opacity={0.92} />
            <Sketch d={'M' + t.map(([x, y]) => at(x, y)).join('L') + 'Z'} width={lit('triangles') ? 4.5 : 2.6} seed={i + 1} rough={0.4} />
          </g>
        ))}
      <Sketch d={'M' + ox + ' ' + oy + 'h372v372h-372Z'} width={4} rough={0.5} seed={9} />
      <Word x={ox + (a / 2) * unit} y={oy - 16} color={ORANGE} size={25}>
        a
      </Word>
      <Word x={ox + (a + b / 2) * unit} y={oy - 16} color={BLUE} size={25}>
        b
      </Word>
      <Word x={ox - 22} y={oy + (b / 2) * unit + 8} color={BLUE} size={25}>
        b
      </Word>
      <Word x={ox - 22} y={oy + (b + a / 2) * unit + 8} color={ORANGE} size={25}>
        a
      </Word>
      <g>
        <Word x={500} y={110} anchor="start" size={26}>
          {done ? 'The same four triangles.' : begun ? 'Slide the triangles…' : 'One big square, four triangles.'}
        </Word>
        <Word x={500} y={150} anchor="start" size={26}>
          {done ? 'The same big square.' : begun ? 'Nothing is added or removed.' : 'What is left over is c².'}
        </Word>
        <Word x={500} y={190} anchor="start" size={26}>
          {done ? 'So what is left must be equal:' : ''}
        </Word>
        <Word x={680} y={278} size={46} color={done ? RED : INK} lit={done}>
          a² + b² {done ? '=' : '?'} c²
        </Word>
        {done && <Sketch d="M520 262C510 215 850 205 852 260C855 312 530 320 520 268" color={RED} width={3.4} seed={4} />}
        <Word x={680} y={362} size={25} color={GREEN}>
          {n2(a)}² + {n2(b)}² = {n2(c * c)} = {n2(c)}²
        </Word>
      </g>
    </Paper>
  );
}

function Fractions({ v, lit, shown, open, name, title, model }: Drawn) {
  const [t1, b1, t2, b2] = [v.top1, Math.max(1, v.bottom1), v.top2, Math.max(1, v.bottom2)].map(Math.round);
  const [p, q] = [t1 / b1, t2 / b2];
  const wholes = Math.max(1, Math.ceil(Math.max(p, q) - 1e-9));
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.max(1, a));
  const simple = (t: number, b: number) => (t ? t / gcd(t, b) + '/' + b / gcd(t, b) : '0');
  const common = (b1 * b2) / gcd(b1, b2);
  const row = (id: 'first' | 'second', top: number, bottom: number, y: number, color: string) => {
    const pies = Math.max(1, Math.ceil(top / bottom)),
      r = Math.min(78, 160 / Math.max(2, pies));
    return (
      shown(id) && (
        <g {...pressable(name(id) + ', ' + top + '/' + bottom, open(id))} className="lab-word">
          <rect x={36} y={y - 92} width={828} height={184} rx={12} fill={LIT} opacity={lit(id) ? 0.45 : 0} />
          <text x={92} y={y - 14} fontSize={46} fill={color} textAnchor="middle">
            {top}
          </text>
          <Sketch d={'M62 ' + y + 'h60'} width={4.4} color={color} />
          <text x={92} y={y + 46} fontSize={46} fill={color} textAnchor="middle">
            {bottom}
          </text>
          {Array.from({ length: Math.min(4, pies) }, (_, i) => {
            const cx = 235 + i * (r * 2 + 12);
            return (
              <g key={i}>
                {Array.from({ length: bottom }, (_, k) => {
                  const [a, b] = [k, k + 1].map((n) => (n / bottom) * Math.PI * 2 - Math.PI / 2),
                    on = i * bottom + k < top;
                  const d =
                    bottom === 1
                      ? 'M' + (cx - r) + ' ' + y + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0'
                      : 'M' + cx + ' ' + y + 'L' + (cx + Math.cos(a) * r) + ' ' + (y + Math.sin(a) * r) + 'A' + r + ' ' + r + ' 0 ' + (bottom === 2 ? 1 : 0) + ' 1 ' + (cx + Math.cos(b) * r) + ' ' + (y + Math.sin(b) * r) + 'Z';
                  return <path key={k} d={d} className="lab-slice" fill={on ? color : '#fff'} fillOpacity={on ? 0.82 : 1} stroke={INK} strokeWidth={2.4} strokeLinejoin="round" />;
                })}
              </g>
            );
          })}
          {/* The same amount as a bar, one whole wide. */}
          <g transform={'translate(480 ' + (y - 30) + ')'}>
            {Array.from({ length: Math.min(3, pies) }, (_, i) => (
              <g key={i} transform={'translate(0 ' + i * 34 + ')'}>
                {Array.from({ length: bottom }, (_, k) => (
                  <rect key={k} className="lab-slice" x={(k * 340) / bottom} width={340 / bottom} height={pies > 1 ? 28 : 52} fill={i * bottom + k < top ? color : '#fff'} fillOpacity={0.82} stroke={INK} strokeWidth={2.2} />
                ))}
              </g>
            ))}
          </g>
        </g>
      )
    );
  };
  const [left, wide, y] = [80, 740, 440];
  const place = (n: number) => left + (n / wholes) * wide;
  return (
    <Paper title={title} model={model} v={v} readings={[
      { label: t1 + '/' + b1, value: n2(p) + ' = ' + n2(p * 100) + '%' },
      { label: t2 + '/' + b2, value: n2(q) + ' = ' + n2(q * 100) + '%' },
      { label: 'Same bottom', value: (t1 * common) / b1 + '/' + common + ' and ' + (t2 * common) / b2 + '/' + common },
      { label: 'Simplest', value: simple(t1, b1) + ' and ' + simple(t2, b2) },
    ]}>
      {row('first', t1, b1, 104, RED)}
      {row('second', t2, b2, 296, BLUE)}
      <text x={660} y={208} fontSize={36} fill={INK} textAnchor="middle" className="lab-verdict">
        {Math.abs(p - q) < 1e-9 ? 'equal' : p < q ? t1 + '/' + b1 + ' is smaller' : t1 + '/' + b1 + ' is larger'}
      </text>
      {shown('number-line') && (
        <g {...pressable(name('number-line'), open('number-line'))} className="lab-word">
          <rect x={40} y={y - 46} width={820} height={92} rx={12} fill={LIT} opacity={lit('number-line') ? 0.45 : 0} />
          <Sketch d={'M' + (left - 16) + ' ' + y + 'H' + (left + wide + 16)} width={3.4} />
          {Array.from({ length: wholes + 1 }, (_, n) => (
            <g key={n}>
              <path d={'M' + place(n) + ' ' + (y - 14) + 'v28'} stroke={INK} strokeWidth={3} />
              <text x={place(n)} y={y + 38} fontSize={20} fill={INK} textAnchor="middle">
                {n}
              </text>
            </g>
          ))}
          {Array.from({ length: b1 * wholes + 1 }, (_, k) => (
            <path key={'a' + k} d={'M' + place(k / b1) + ' ' + y + 'v-9'} stroke={RED} strokeWidth={2} />
          ))}
          {Array.from({ length: b2 * wholes + 1 }, (_, k) => (
            <path key={'b' + k} d={'M' + place(k / b2) + ' ' + y + 'v9'} stroke={BLUE} strokeWidth={2} />
          ))}
          <circle className="lab-dot" cx={place(p)} cy={y - 15} r={10} fill={RED} stroke="#fff" strokeWidth={2} />
          <circle className="lab-dot" cx={place(q)} cy={y + 15} r={10} fill={BLUE} stroke="#fff" strokeWidth={2} />
        </g>
      )}
    </Paper>
  );
}
