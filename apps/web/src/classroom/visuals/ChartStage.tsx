// Figures compared on paper: bars that grow, lines that draw themselves, shares of a whole and population pyramids.
// Every mark tells its value when pointed at or reached by keyboard, and the same figures are there as a table.
import { useEffect, useState } from 'react';
import { Table2 } from 'lucide-react';
import type { SceneChart } from '../../../../../packages/protocol/src/board-scene';
import { reportExperiment } from '../live/experiment-state';
import type { Mark } from './studio';
import './visuals.css';

/** In this order, never cycled: checked for colour-blind readers on the paper background. */
const HUES = ['#2a78d6', '#e8590c', '#1f9d76', '#8a5cd6'];
const INK = '#22252d',
  SOFT = '#626979';
const [W, H] = [900, 470];

type Props = { chart: SceneChart; marks: Readonly<Record<string, Mark>>; select?: (label: string) => void };
const short = (v: number) =>
  Math.abs(v) >= 1e12 ? +(v / 1e12).toFixed(2) + ' tn' : Math.abs(v) >= 1e9 ? +(v / 1e9).toFixed(2) + ' bn' : Math.abs(v) >= 1e6 ? +(v / 1e6).toFixed(2) + ' m' : v.toLocaleString('en', { maximumFractionDigits: 2 });
/** A round step for about four grid lines. */
function steps(low: number, high: number) {
  const raw = (high - low || 1) / 4,
    power = 10 ** Math.floor(Math.log10(raw)),
    step = [1, 2, 2.5, 5, 10].map((k) => k * power).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(low / step) * step; v < high + step * 0.999; v += step) out.push(+v.toPrecision(12));
  return out;
}

export function ChartStage({ chart, marks, select }: Props) {
  const [tip, point] = useState<{ x: number; y: number; name: string; value: string } | undefined>(undefined);
  const [table, setTable] = useState(false);
  const unit = chart.unit ? (/^[%°]/.test(chart.unit) ? chart.unit : ' ' + chart.unit) : '';
  const say = (v: number) => short(v) + unit;
  useEffect(() => {
    reportExperiment({ kind: 'chart', controls: {}, readings: { chart: chart.title, ...(tip ? { pointedAt: tip.name + ': ' + tip.value } : {}) } });
  }, [chart, tip?.name]);
  const visible = (id: string) => marks[id]?.visible ?? true,
    lit = chart.series.filter((s) => marks[s.id]?.highlighted).map((s) => s.id);
  const fade = (id: string) => (lit.length && !lit.includes(id) ? 0.28 : 1);
  const hold = (x: number, y: number, name: string, value: string, series: string) => ({
    tabIndex: 0,
    role: 'button',
    'aria-label': name + ', ' + value,
    onPointerEnter: () => point({ x, y, name, value }),
    onPointerLeave: () => point(undefined),
    onFocus: () => point({ x, y, name, value }),
    onBlur: () => point(undefined),
    onClick: () => select?.(name + ', ' + value + ' (' + series + ')'),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      select?.(name + ', ' + value + ' (' + series + ')');
    },
  });
  // Many shares are easier to compare as bars than as thin slices.
  const kind = chart.kind === 'share' && chart.labels.length > 4 ? 'bar' : chart.kind;
  const [left, right, top, bottom] = [78, W - 24, 24, H - 52];
  const all = chart.series.flatMap((s) => s.values);
  const low = Math.min(0, ...all),
    ticks = steps(kind === 'line' && Math.min(...all) > 0 && Math.min(...all) > Math.max(...all) * 0.6 ? Math.min(...all) : low, Math.max(...all, 0));
  const [y0, y1] = [ticks[0], ticks.at(-1)!],
    y = (v: number) => bottom - ((v - y0) / (y1 - y0 || 1)) * (bottom - top);
  const slot = (right - left) / chart.labels.length;

  const grid = (
    <g>
      {ticks.map((t) => (
        <g key={t}>
          <path d={'M' + left + ' ' + y(t) + 'H' + right} stroke={t === 0 ? '#9aa0ac' : '#22252d1f'} strokeWidth={t === 0 ? 1.6 : 1} />
          <text x={left - 10} y={y(t) + 5} fontSize={14} fill={SOFT} textAnchor="end">
            {short(t)}
          </text>
        </g>
      ))}
      {chart.labels.map((l, i) => {
        const tight = l.length * 8 > slot - 6;
        return (
          <text key={i} x={left + slot * (i + 0.5)} y={bottom + 22} fontSize={tight ? 12 : 15} fill={INK} textAnchor={tight ? 'end' : 'middle'} transform={tight ? 'rotate(-28 ' + (left + slot * (i + 0.5)) + ' ' + (bottom + 18) + ')' : undefined}>
            {l}
          </text>
        );
      })}
    </g>
  );
  const bars = () => {
    const groups = chart.series.filter((s) => visible(s.id)),
      gap = 2,
      w = Math.min(58, (slot * 0.68) / Math.max(1, groups.length) - gap);
    return groups.flatMap((s, k) =>
      s.values.map((v, i) => {
        const x = left + slot * (i + 0.5) + (k - (groups.length - 1) / 2) * (w + gap) - w / 2,
          [a, b] = [Math.min(y(v), y(0)), Math.max(y(v), y(0))],
          color = HUES[chart.series.indexOf(s)],
          r = Math.min(4, b - a);
        const d = v >= 0 ? 'M' + x + ' ' + b + 'V' + (a + r) + 'q0 ' + -r + ' ' + r + ' ' + -r + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + b + 'Z' : 'M' + x + ' ' + a + 'V' + (b - r) + 'q0 ' + r + ' ' + r + ' ' + r + 'h' + (w - 2 * r) + 'q' + r + ' 0 ' + r + ' ' + -r + 'V' + a + 'Z';
        const name = chart.labels[i] + (chart.series.length > 1 ? ' · ' + s.label : '');
        return (
          <g key={s.id + i} className="chart-mark" opacity={fade(s.id)} {...hold(x + w / 2, a, name, say(v), chart.title)}>
            <rect x={x - 3} y={top} width={w + 6} height={bottom - top} fill="transparent" />
            <path className="chart-bar" d={d} fill={color} style={{ transformOrigin: '0 ' + y(0) + 'px', animationDelay: i * 70 + k * 40 + 'ms' }} />
            {groups.length === 1 && chart.labels.length <= 8 && (
              <text className="chart-value" x={x + w / 2} y={v >= 0 ? a - 8 : b + 18} fontSize={15} fontWeight={700} fill={INK} textAnchor="middle">
                {short(v)}
              </text>
            )}
          </g>
        );
      }),
    );
  };
  const lines = () => {
    // Names at the line ends move apart when two lines finish close together.
    const ends = chart.series.map((s, k) => ({ k, y: y(s.values.at(-1)!) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 19);
    return chart.series.map((s, k) => {
      if (!visible(s.id)) return null;
      const pts = s.values.map((v, i) => [left + slot * (i + 0.5), y(v)] as const);
      return (
        <g key={s.id} opacity={fade(s.id)}>
          <path className="chart-line" pathLength={1} d={'M' + pts.map((p) => p.join(' ')).join('L')} fill="none" stroke={HUES[k]} strokeWidth={lit.includes(s.id) ? 5 : 3} strokeLinejoin="round" strokeLinecap="round" />
          {pts.map(([x, yy], i) => (
            <g key={i} className="chart-mark" {...hold(x, yy, chart.labels[i] + (chart.series.length > 1 ? ' · ' + s.label : ''), say(s.values[i]), chart.title)}>
              <circle cx={x} cy={yy} r={16} fill="transparent" />
              <circle cx={x} cy={yy} r={5} fill={HUES[k]} stroke="#faf7ee" strokeWidth={2} />
            </g>
          ))}
          {chart.series.length > 1 && (
            <text x={pts.at(-1)![0] - 4} y={ends.find((e) => e.k === k)!.y - 12} fontSize={15} fontWeight={700} fill={INK} textAnchor="end">
              {s.label}
            </text>
          )}
        </g>
      );
    });
  };
  const share = () => {
    const s = chart.series[0],
      total = s.values.reduce((a, b) => a + b, 0),
      [cx, cy, R, r] = [290, 235, 186, 108];
    let from = -Math.PI / 2;
    return s.values.map((v, i) => {
      const to = from + (v / total) * Math.PI * 2,
        mid = (from + to) / 2,
        big = to - from > Math.PI ? 1 : 0;
      const at = (q: number, k: number) => (cx + Math.cos(q) * k).toFixed(2) + ' ' + (cy + Math.sin(q) * k).toFixed(2);
      const full = v / total > 0.9999;
      const d = full
        ? 'M' + (cx - R) + ' ' + cy + 'a' + R + ' ' + R + ' 0 1 0 ' + 2 * R + ' 0a' + R + ' ' + R + ' 0 1 0 ' + -2 * R + ' 0M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + -2 * r + ' 0Z'
        : 'M' + at(from, R) + 'A' + R + ' ' + R + ' 0 ' + big + ' 1 ' + at(to, R) + 'L' + at(to, r) + 'A' + r + ' ' + r + ' 0 ' + big + ' 0 ' + at(from, r) + 'Z';
      from = to;
      const percent = +((v / total) * 100).toFixed(1) + '%';
      return (
        <g key={i} className="chart-mark" {...hold(cx + Math.cos(mid) * R, cy + Math.sin(mid) * R, chart.labels[i], percent + ' (' + say(v) + ')', chart.title)}>
          <path className="chart-slice" d={d} fillRule="evenodd" fill={HUES[i]} stroke="#faf7ee" strokeWidth={3} style={{ animationDelay: i * 130 + 'ms' }} />
          <rect x={540} y={130 + i * 58} width={22} height={22} rx={5} fill={HUES[i]} />
          <text x={576} y={148 + i * 58} fontSize={20} fill={INK}>
            {chart.labels[i]} <tspan fontWeight={700}>{percent}</tspan>
          </text>
        </g>
      );
    });
  };
  const pyramid = () => {
    const [a, b] = chart.series,
      most = Math.max(...a.values, ...b.values) || 1,
      mid = W / 2,
      reach = 330,
      h = (bottom - top) / chart.labels.length;
    return chart.labels.map((l, i) => {
      // The youngest group, given first, stands at the bottom.
      const yy = bottom - (i + 1) * h;
      return (
        <g key={i}>
          {[a, b].map((s, k) => {
            const w = (s.values[i] / most) * reach;
            return visible(s.id) ? (
              <g key={s.id} className="chart-mark" opacity={fade(s.id)} {...hold(mid + (k ? 1 : -1) * (46 + w), yy, l + ' · ' + s.label, say(s.values[i]), chart.title)}>
                <rect x={k ? mid + 46 : mid - 46 - reach} y={yy} width={reach} height={h} fill="transparent" />
                <rect className="chart-side" x={k ? mid + 46 : mid - 46 - w} y={yy + 1.5} width={w} height={h - 3} rx={3} fill={HUES[k]} style={{ transformOrigin: (k ? mid + 46 : mid - 46) + 'px 0', animationDelay: i * 60 + 'ms' }} />
              </g>
            ) : null;
          })}
          <text x={mid} y={yy + h / 2 + 5} fontSize={14} fill={INK} textAnchor="middle">
            {l}
          </text>
        </g>
      );
    });
  };
  return (
    <section className="visual social paper chart" aria-label={chart.title} data-model="chart">
      <header>
        <h3>
          <mark>{chart.title}</mark>
        </h3>
        {(kind === 'pyramid' || (kind !== 'share' && chart.series.length > 1)) && (
          <ul className="chart-legend">
            {chart.series.map((s, k) => (
              <li key={s.id}>
                <i style={{ background: HUES[k] }} /> {s.label}
              </li>
            ))}
          </ul>
        )}
        <button aria-pressed={table} onClick={() => setTable(!table)}>
          <Table2 size={15} /> {table ? 'Chart' : 'Table'}
        </button>
      </header>
      {table ? (
        <div className="chart-table">
          <table>
            <thead>
              <tr>
                <th />
                {chart.series.map((s) => (
                  <th key={s.id}>
                    {s.label}
                    {chart.unit ? ' (' + chart.unit + ')' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.labels.map((l, i) => (
                <tr key={i}>
                  <th>{l}</th>
                  {chart.series.map((s) => (
                    <td key={s.id}>{s.values[i].toLocaleString('en')}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="chart-plot">
          <svg viewBox={'0 0 ' + W + ' ' + H} role="group" aria-label={chart.title + ' chart'} key={chart.title}>
            {kind === 'bar' || kind === 'line' ? grid : null}
            {(kind === 'bar' || kind === 'line') && chart.unit && (
              <text x={left} y={14} fontSize={13} fill={SOFT}>
                {chart.unit}
              </text>
            )}
            {kind === 'bar' ? bars() : kind === 'line' ? lines() : kind === 'share' ? share() : pyramid()}
            {tip && (
              <g className="chart-tip" transform={'translate(' + Math.max(110, Math.min(W - 110, tip.x)) + ' ' + Math.max(58, tip.y - 12) + ')'}>
                <rect x={-105} y={-50} width={210} height={46} rx={8} fill={INK} />
                <text y={-32} fontSize={13} fill="#d5d8e0" textAnchor="middle">
                  {tip.name}
                </text>
                <text y={-13} fontSize={16} fontWeight={700} fill="#fff" textAnchor="middle">
                  {tip.value}
                </text>
              </g>
            )}
          </svg>
        </div>
      )}
      {chart.source && <footer>Source: {chart.source}</footer>}
    </section>
  );
}
