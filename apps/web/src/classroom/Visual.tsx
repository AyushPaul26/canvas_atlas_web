import { useRef, useEffect, useState } from 'react';
import type { Lesson, Step } from '../../../../packages/protocol/src/classroom';
import { Earth } from './Earth';
export type VisualProps = {
  step: Step;
  model: Lesson['model'];
  set: (m: Partial<Lesson['model']>) => void;
  select: (label: string) => void;
  phase: number;
  reveal: boolean;
  alt: boolean;
};
export function Visual(p: VisualProps) {
  const { step: s, model: m, select, phase: stage, alt, set } = p;
  if (s.visual === 'earth') return <Earth model={m} select={select} set={set} />;
  if (alt)
    return (
      <div className="alternative">
        <span className="kicker">Another way to see it</span>
        <h2>{s.extra}</h2>
        <p>{s.question}</p>
      </div>
    );
  if (s.visual === 'concept')
    return (
      <div className="alternative">
        <span className="kicker">{s.title}</span>
        <h2>{s.labels[0] || s.cues[stage]}</h2>
        {s.labels.length > 1 && (
          <div className="chain">
            {s.labels.slice(1, stage + 2).map((v, i) => (
              <button key={i} onClick={() => select(v)}>
                {v}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  if (s.visual === 'cycle')
    return (
      <div className="chart">
        <svg viewBox="0 0 850 390" aria-label="Evaporation, condensation, precipitation and runoff" role="img">
          <defs>
            <linearGradient id="sea" x2="0" y2="1">
              <stop stopColor="#4896ce" />
              <stop offset="1" stopColor="#0c315a" />
            </linearGradient>
          </defs>
          <circle cx="128" cy="81" r="40" fill="#ffcd72" style={{ filter: 'drop-shadow(0 0 22px #ffa22e77)' }} />
          <path d="M40 288 Q100 280 224 290 T505 280 L810 360 H40Z" fill="url(#sea)" />
          <path d="M360 324L637 145L808 294V360H335Z" fill="#264a4d" stroke="#79c5b3" strokeWidth="2" />
          <path d="M542 206L637 145L703 204L645 183L614 213L613 186Z" fill="#e6f1f6" />
          <path d="M666 200Q534 242 594 262T372 324" stroke="#91cfff" strokeWidth="8" fill="none" />
          <g onClick={() => select('Cloud')} fill="#c0d7ef">
            <path d="M364 113a31 31 0 0 1 15 -59a51 51 0 0 1 91 0a36 36 0 0 1 63 17a23 23 0 0 1 0 46Z" />
          </g>
          {[0, 1, 2, 3].map((i) => (
            <g key={i}>
              <path
                className="flow"
                d={'M' + (153 + i * 24) + ' 274q-30 -65 86 -146'}
                fill="none"
                stroke="#76bae9"
                strokeWidth="3"
                strokeDasharray="9 11"
              />
              <path
                className="flow"
                d={'M' + (485 + i * 20) + ' 126l-25 99'}
                stroke="#9cdfff"
                strokeWidth="4"
                strokeDasharray="9 8"
              />
            </g>
          ))}
          {['Evaporation', 'Condensation', 'Precipitation', 'Runoff'].map((x, i) => (
            <text
              onClick={() => select(x)}
              key={x}
              x={[44, 561, 296, 530][i]}
              y={[201, 80, 186, 306][i]}
              className="drawLabel"
              style={{ fill: s.n === i + 1 ? 'var(--gold)' : 'var(--ink)' }}
            >
              {x}
            </text>
          ))}
        </svg>
      </div>
    );
  if (s.visual === 'balance') {
    const add = s.n === 4 ? 4 : 3,
      right = add === 3 ? 8 : 11,
      r = m.offset;
    return (
      <div className="chart">
        <svg viewBox="0 0 800 335">
          <text className="eq" x="400" y="55" textAnchor="middle">
            x {r !== add && '+ ' + (add - r)} = {right - r}
          </text>
          <path d="M400 198l-44 96h88Z" fill="#294e7c" stroke="#9bc8ff" />
          <path d="M91 195H709" stroke="var(--sky)" strokeWidth="5" />
          <rect
            x="111"
            y="131"
            width="59"
            height="59"
            rx="10"
            fill="#31598a"
            stroke="#b4d2ff"
            onClick={() => select('Unknown x')}
          />
          <text className="drawLabel" x="134" y="167" style={{ fill: 'white' }}>
            x
          </text>
          {[add, right].map((n, j) =>
            Array.from({ length: n }, (_, i) => (
              <circle
                key={i}
                cx={(j ? 476 : 196) + (i % 6) * 39}
                cy={172 - Math.floor(i / 6) * 40}
                r="16"
                fill="#ffc773"
                stroke="#ffe5b5"
                style={{ opacity: i < n - r ? 1 : 0.1 }}
                onClick={() => select(j ? 'Right side' : 'Left side')}
              />
            )),
          )}
        </svg>
        <label>
          Subtract {r} from both sides{' '}
          <input
            aria-label="Subtract from both sides"
            type="range"
            value={r}
            min="0"
            max={add}
            onChange={(e) => set({ offset: +e.target.value })}
          />
        </label>
      </div>
    );
  }
  if (s.visual === 'fraction')
    return (
      <div className="strip">
        <span className="hand">
          {m.parts} / {s.n}
        </span>
        <div>
          {Array.from({ length: s.n }, (_, i) => (
            <button
              aria-label={'Fill ' + (i + 1) + ' pieces'}
              key={i}
              aria-pressed={i < m.parts}
              onClick={() => {
                set({ parts: m.parts === i + 1 ? i : i + 1 });
                select('Piece ' + (i + 1));
              }}
            />
          ))}
        </div>
        <p>Tap a piece to fill the strip up to it.</p>
      </div>
    );
  if (s.visual === 'plot')
    return (
      <div className="chart">
        <svg viewBox="0 0 790 350">
          {Array.from({ length: 15 }, (_, i) => (
            <path key={i} d={'M' + (40 + 24 * i) + ' 7v336 M40 ' + (7 + 24 * i) + 'h336'} stroke="var(--line)" />
          ))}
          <path d="M40 175H385M208 348V3" stroke="var(--muted)" strokeWidth="1.5" />
          <g className="drawLabel">
            <text x="391" y="183">
              x
            </text>
            <text x="218" y="17">
              y
            </text>
          </g>
          <path
            d={
              'M' +
              (208 - 168 / Math.max(1, Math.abs(m.slope))) +
              ' ' +
              (175 + 168 * Math.sign(m.slope)) +
              'L' +
              (208 + 168 / Math.max(1, Math.abs(m.slope))) +
              ' ' +
              (175 - 168 * Math.sign(m.slope))
            }
            stroke="var(--sky)"
            strokeWidth="4"
          />
          <circle
            cx="256"
            cy={175 - 48 * m.slope}
            r="8"
            fill="var(--gold)"
            onClick={() => select('Point (2, ' + 2 * m.slope + ')')}
          />
          <text className="eq" x="475" y="155">
            y = {m.slope}x
          </text>
          <text x="475" y="219" className="drawLabel">
            Point (2, {2 * m.slope})
          </text>
        </svg>
        <label>
          Slope {m.slope}
          <input type="range" min="-3" max="3" value={m.slope} onChange={(e) => set({ slope: +e.target.value })} />
        </label>
      </div>
    );
  return <Tiles {...p} />;
}
function Tiles({ step: s, model, phase, select, reveal, set }: VisualProps) {
  const box = useRef<HTMLDivElement>(null);
  const [tall, resize] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([e]) => resize(e.contentRect.height > e.contentRect.width * 0.92));
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const divide = s.visual === 'divide',
    garden = s.visual === 'garden',
    n = s.n;
  const choices = Array.from({ length: n - 1 }, (_, i) => i + 2)
    .filter((rows) => (n * n) % rows === 0)
    .map((rows) => (n * n) / rows);
  const layouts = Array.from(new Set([choices[0] ?? n, choices[1] ?? n, n]));
  const cols = divide ? (layouts[model.layout] ?? n) : n;
  const rows = (n * n) / cols;
  const unit = 320 / cols;
  const height = unit * rows;
  const top = 202 - height / 2;
  const count = !garden || reveal;
  const root = s.title.includes('root') || divide || garden;
  const eq = (divide || root) && !reveal && phase < 2 ? '?' : String(n);
  return (
    <div className="tileDemo" ref={box}>
      <svg
        viewBox={tall ? '0 0 500 745' : '0 0 890 415'}
        role="group"
        aria-label={garden ? 'Square garden' : n * n + ' tiles in ' + rows + ' rows of ' + cols}
      >
        <defs>
          <linearGradient id="tileBlue" x2=".4" y2="1">
            <stop stopColor="#375e93" />
            <stop offset="1" stopColor="#142d51" />
          </linearGradient>
          <linearGradient id="tileGold" x2="0" y2="1">
            <stop stopColor="#987040" />
            <stop offset="1" stopColor="#402a19" />
          </linearGradient>
        </defs>
        {count ? (
          <g>
            {Array.from({ length: n * n }, (_, i) => {
              const r = Math.floor(i / cols),
                c = i % cols,
                a = r === 0;
              return (
                <rect
                  key={i}
                  width={unit - 3}
                  height={unit - 3}
                  rx={Math.min(5, unit / 10)}
                  style={{
                    transform: 'translate(' + (105 + c * unit) + 'px,' + (top + r * unit) + 'px)',
                    opacity: !divide && !reveal && phase === 0 && r > 0 ? 0.18 : 1,
                    transitionDelay: Math.min(i * 3, 150) + 'ms',
                  }}
                  className="tile"
                  onClick={() => select('Tile ' + (i + 1) + ' · row ' + (r + 1) + ', column ' + (c + 1))}
                  stroke={a ? '#ffda96' : '#87b2e8'}
                  strokeWidth="1.3"
                  fill={a ? 'url(#tileGold)' : 'url(#tileBlue)'}
                />
              );
            })}
          </g>
        ) : (
          <g onClick={() => select('Area of the garden')}>
            <rect
              x="105"
              y="42"
              width="320"
              height="320"
              fill="#15372d"
              stroke="#a7e5c0"
              strokeWidth="3"
              strokeDasharray="12 6"
            />
            <text x="265" y="213" className="eq" textAnchor="middle" style={{ fill: '#d7f8da' }}>
              49 m²
            </text>
          </g>
        )}
        <g stroke="var(--gold)" fill="none" strokeWidth="1.7">
          <path d={'M104 ' + (top - 5) + 'v-9q150 1 160 -3q8 4 157 3v9'} />
        </g>
        <text className="drawLabel gold" x="265" textAnchor="middle" y={top - 22}>
          {count ? cols + ' across' : '? m'}
        </text>
        <g className="matrixY" style={{ opacity: phase === 0 && !divide ? 0.22 : 1 }}>
          <path d={'M95 ' + top + 'h-9v' + (height - 3) + 'h9'} fill="none" stroke="var(--sky)" strokeWidth="2" />
          <text className="drawLabel" x="77" y="209" textAnchor="end">
            {count ? rows + ' rows' : '? m'}
          </text>
        </g>
        <g
          className="formula"
          transform={tall ? 'translate(-427 375)' : undefined}
          onClick={() => select(divide ? n * n + ' ÷ ' + rows + ' = ' + cols : 'Side length')}
        >
          {divide && (
            <text className="drawLabel gold" x="510" y="61">
              {n * n} ÷ {rows} = {cols}
            </text>
          )}
          <text className="eq" x="505" y="143">
            {count ? cols + ' × ' + rows + ' = ' + (root || reveal ? n * n : '?') : '? × ? = 49'}
          </text>
          <path
            opacity={tall ? 0 : 1}
            className="trace"
            d="M497 124Q492 111 446 114l9 -8m-9 8 11 9"
            fill="none"
            stroke="var(--gold)"
            strokeWidth="2"
          />
          <text className="drawLabel" x="510" y="186">
            {garden ? 'Area in square metres' : divide && rows !== cols ? 'Unequal sides' : 'All the tiles'}
          </text>
          <path d="M503 215h335" stroke="var(--line)" />
          <g style={{ opacity: phase > 0 || reveal || divide ? 1 : 0.12 }}>
            <text className="eq" x="505" y="289">
              {root
                ? '√' + n * n + ' = ' + (reveal ? eq : '?') + (garden ? ' m' : '')
                : n + '² = ' + (reveal ? n * n : '?')}
            </text>
            <text className="drawLabel gold" x="514" y="339">
              {root ? 'Length of one side' : 'Area of the square'}
            </text>
          </g>
        </g>
      </svg>
      {divide && (
        <div className="orbitTools layouts">
          {layouts.map((c, i) => (
            <button key={c} aria-pressed={model.layout === i} onClick={() => set({ layout: i })}>
              {(n * n) / c} × {c}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
