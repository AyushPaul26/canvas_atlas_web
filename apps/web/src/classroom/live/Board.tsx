import { useEffect, useState } from 'react';
import type { Goal, Frame, Reply } from '../../../../../packages/protocol/src/live-classroom';
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import { pairs } from '../../../../../packages/teacher/src/live/activities';
import { boardChange } from '../../../../../packages/teacher/src/live/reducer';
import { Earth } from '../Earth';
import { SketchDiagram, SketchDrawing } from './Sketch';
import { MathText } from './MathText';
import { FractionStrips } from './FractionStrips';
import { pressable } from './press';
import { SceneBoard, type Narration } from './SceneBoard';
import { flag } from '../flags';

type Props = {
  goal: Goal;
  frame: Frame;
  choose: (label: string) => void;
  patch: (p: Partial<Frame>) => void;
  model: Lesson['model'];
  setModel: (patch: Partial<Lesson['model']>) => void;
  playing: boolean;
  freeze: boolean;
  asideCue?: number;
  live?: boolean;
  /** Where narration is, for scenes that move in time with the voice. */
  narration?: () => Narration | undefined;
  paused?: boolean;
};
export function FreeDrawing({ r, cue, select }: { r: Reply; cue: number; select: Props['choose'] }) {
  return (
    <svg viewBox="0 0 900 450" role="group" aria-label="Live sketch" className="lesson-art live-sketch">
      {r.drawing
        ?.filter((s) => s.cue <= cue)
        .map((s) => {
          const [[x, y], [x2, y2] = [x, y]] = s.points;
          const color = 'var(--' + s.tone + ')',
            w = Math.abs(x2 - x),
            h = Math.abs(y2 - y);
          const angle = (Math.atan2(y2 - y, x2 - x) * 180) / Math.PI;
          const size = Math.max(15, Math.min(26, 1200 / s.label.length));
          const labelX = Math.max(8, Math.min(890 - Math.min(875, s.label.length * size * 0.63), x)),
            labelY = Math.min(434, Math.max(28, y));
          return (
            <g
              data-object={s.id}
              key={s.id}
              className="atlas-node"
              tabIndex={0}
              aria-label={s.label}
              role="button"
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  select(s.label);
                }
              }}
              onClick={() => select(s.label)}
              fill={color}
              fillOpacity=".095"
              stroke={color}
              strokeWidth="3.5"
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <title>{s.label}</title>
              {s.kind === 'box' ? (
                <rect x={Math.min(x, x2)} y={Math.min(y, y2)} width={w} height={h} rx={8} />
              ) : s.kind === 'ellipse' ? (
                <ellipse cx={(x + x2) / 2} cy={(y + y2) / 2} rx={w / 2} ry={h / 2} />
              ) : s.kind === 'label' ? (
                <text x={labelX} y={labelY} style={{ fontSize: size }} fillOpacity="1" stroke="none">
                  {s.label}
                </text>
              ) : (
                <>
                  <polyline pathLength={1} points={s.points.map((p) => p.join(',')).join(' ')} fill="none" />
                  {s.kind === 'arrow' && (
                    <path
                      transform={'translate(' + x2 + ' ' + y2 + ') rotate(' + angle + ')'}
                      d="M-14 -7L0 0L-14 7"
                      fill="none"
                    />
                  )}
                </>
              )}
            </g>
          );
        })}
    </svg>
  );
}
export function Diagram({ r, cue, select }: { r: Reply; cue: number; select: Props['choose'] }) {
  const shown = r.marks.filter((m) => m.cue <= cue);
  const x = (col: number) => 145 + col * 305,
    y = (row: number) => 75 + row * 150;
  return (
    <svg className="lesson-art" viewBox="0 0 900 450" role="group" aria-label="Interactive diagram">
      <defs>
        <marker id="tip" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
          <path d="M0 0L8 4L0 8Z" fill="var(--sky)" />
        </marker>
      </defs>
      {shown.map((m) => {
        const origin = shown.find((k) => k.id === m.from);
        if (!origin) return null;
        const dx = x(m.column) - x(origin.column),
          dy = y(m.row) - y(origin.row);
        const scale = 1 / Math.max(Math.abs(dx / 125), Math.abs(dy / 59));
        return (
          <line
            key={'edge-' + m.id}
            pathLength={1}
            x1={x(origin.column) + dx * scale}
            y1={y(origin.row) + dy * scale}
            x2={x(m.column) - dx * scale}
            y2={y(m.row) - dy * scale}
            stroke="var(--sky)"
            strokeWidth="2"
            markerEnd="url(#tip)"
          />
        );
      })}
      {shown.map((m) => (
        <g
          key={m.id}
          data-object={m.id}
          className="atlas-node"
          transform={'translate(' + x(m.column) + ' ' + y(m.row) + ')'}
          {...pressable(m.label, () => select(m.label))}
        >
          {m.shape !== 'text' && (
            <rect
              x="-119"
              y="-53"
              width="238"
              height="106"
              rx={m.shape === 'circle' ? 53 : 12}
              stroke={m.cue === cue ? 'var(--gold)' : 'var(--sky)'}
              strokeWidth="2"
              fill="var(--base)"
            />
          )}
          <foreignObject x="-111" y="-49" width="222" height="98">
            <div className="diagram-label">{m.label}</div>
          </foreignObject>
        </g>
      ))}
    </svg>
  );
}
function Square({ goal: g, frame: f, choose, patch }: Props) {
  const n = g.value,
    garden = g.kind === 'garden' && !f.success;
  const rows = g.kind === 'garden' ? Math.sqrt(n) : f.rows;
  const cols = n / rows,
    match = rows === cols;
  const unit = Math.min(392 / cols, 314 / rows, 72),
    w = cols * unit,
    h = rows * unit;
  const left = 260 - w / 2,
    top = 205 - h / 2,
    focus = f.reply?.cues[f.cue]?.focus;
  const gold = 'var(--gold)',
    blue = 'var(--sky)',
    mint = 'var(--mint)';
  const topColor = match && focus === 'both' ? mint : gold;
  const sideColor = match && focus === 'both' ? mint : blue;
  const visible = f.success || f.helped || !match || f.repairs > 0 || f.reply?.action === 'experiment';
  const layout = pairs(n).filter((v) => v > 1 || n < 9);
  const select = (label: string) => pressable(label, () => choose(label));
  // One tab stop for the whole grid; the arrow keys move between tiles (a roving tab index).
  const [tile, setTile] = useState(0);
  const tileName = (i: number) =>
    'Tile ' + (i + 1) + ', row ' + (Math.floor(i / cols) + 1) + ', column ' + ((i % cols) + 1);
  const moveTile = (e: React.KeyboardEvent<SVGElement>, i: number) => {
    const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -i, End: n - 1 - i }[e.key];
    if (step === undefined) return;
    e.preventDefault();
    const next = Math.max(0, Math.min(n - 1, i + step));
    setTile(next);
    (e.currentTarget.ownerSVGElement?.querySelector('[data-tile="' + (next + 1) + '"]') as SVGElement | null)?.focus();
  };
  return (
    <div className="square-lab">
      <svg
        className="lesson-art"
        viewBox="0 0 860 416"
        role="group"
        aria-label={garden ? 'Square garden' : n + ' tiles in ' + rows + ' rows of ' + cols}
      >
        {garden ? (
          <g {...select('Garden area')}>
            <rect
              x={left}
              y={top}
              width={w}
              height={h}
              rx="9"
              fill="#58bb9130"
              stroke={mint}
              strokeWidth="3"
              strokeDasharray="10 6"
            />
            <text className="atlas-sum" x="260" y="219" textAnchor="middle">
              {n} m²
            </text>
          </g>
        ) : (
          Array.from({ length: n }, (_, i) => {
            const col = i % cols,
              row = Math.floor(i / cols);
            const fill = row === 0 ? topColor : col === 0 && focus !== 'top' ? sideColor : '#7298ca';
            return (
              <rect
                data-tile={i + 1}
                key={i}
                className="atlas-tile"
                width={Math.max(1, unit - 3)}
                height={Math.max(1, unit - 3)}
                rx={Math.min(5, unit * 0.09)}
                style={{
                  transform: 'translate(' + (left + col * unit) + 'px,' + (top + row * unit) + 'px)',
                  transitionDelay: Math.min(i * 4, 140) + 'ms',
                }}
                stroke={fill}
                fill={fill}
                fillOpacity={fill === '#7298ca' ? 0.16 : 0.54}
                {...pressable(tileName(i), () => choose(tileName(i)))}
                tabIndex={i === Math.min(tile, n - 1) ? 0 : -1}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    choose(tileName(i));
                  } else moveTile(e, i);
                }}
                onFocus={() => setTile(i)}
              />
            );
          })
        )}
        <g {...select('Top edge' + (garden ? '' : ' · ' + cols + ' across'))}>
          <path
            d={'M' + left + ' ' + (top - 7) + ' v-7 h' + w + ' v7'}
            stroke={topColor}
            strokeWidth="3"
            fill="none"
          />
          <text x="260" y={top - 24} textAnchor="middle" fill={topColor}>
            {garden ? '? m' : visible ? cols + ' across' : 'Count across'}
          </text>
        </g>
        <g {...select('Left edge' + (garden ? '' : ' · ' + rows + ' down'))}>
          <path
            d={'M' + (left - 8) + ' ' + top + ' h-7 v' + h + ' h7'}
            stroke={sideColor}
            strokeWidth="3"
            fill="none"
          />
          <text x={left - 23} y="214" textAnchor="end" fill={sideColor}>
            {garden || !visible ? '?' : rows}
          </text>
        </g>
        <g {...select('Area · ' + n)}>
          <text x="516" y="120" fill={blue}>
            {garden ? 'Garden area' : match ? 'Equal sides' : 'Unequal sides'}
          </text>
          <text x="513" y="182" className="atlas-sum">
            {garden ? n + ' m²' : visible ? rows + ' × ' + cols + ' = ' + n : '? × ? = ' + n}
          </text>
        </g>
        <path stroke="var(--line)" d="M515 216h315" />
        <g {...select('Square root of ' + n)}>
          <text x="516" y="270" fill={gold}>
            {garden ? 'Length of one side' : 'Side of the square'}
          </text>
          <text x="512" y="333" className="atlas-sum">
            √{n} = {f.success ? Math.sqrt(n) : '?'}
            {g.kind === 'garden' ? ' m' : ''}
          </text>
        </g>
      </svg>
      {g.kind === 'square' && (
        <div className="orbitTools layouts">
          {layout.map((r) => (
            <button
              key={r}
              disabled={f.success}
              aria-pressed={rows === r}
              onClick={() => patch({ rows: r, focus: 'Arrangement · ' + r + ' × ' + n / r })}
            >
              {r} × {n / r}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
function Graph({ frame: f, choose, patch }: Props) {
  const c = f.variable;
  const points = Array.from({ length: 161 }, (_, i) => {
    const x = (i - 80) / 20;
    return [350 + x * 65, 190 - (x * x - c) * 17].join(',');
  }).join(' ');
  return (
    <div className="square-lab">
      <svg className="lesson-art" viewBox="0 0 700 375">
        <path d="M25 190H675M350 10V360" stroke="var(--muted)" strokeWidth="2" />
        <polyline
          stroke="var(--sky)"
          strokeWidth="4"
          points={points}
          fill="none"
          {...pressable('Parabola, c = ' + c, () => choose('Parabola, c = ' + c))}
        />
        {c >= 0 &&
          [...new Set([Math.sqrt(c), -Math.sqrt(c)])].map((x) => (
            <circle
              key={x}
              cx={350 + x * 65}
              cy="190"
              r="8"
              fill="var(--gold)"
              {...pressable('Root at x = ' + x.toFixed(2), () => choose('Root at x = ' + x.toFixed(2)))}
            />
          ))}
        <text x="25" y="54" fill="var(--ink)">
          y = x² {c < 0 ? '+' : '−'} {Math.abs(c)}
        </text>
      </svg>
      <label className="lab-slider">
        c = {c}
        <input
          aria-label="Value of c"
          type="range"
          min="-9"
          max="9"
          value={c}
          onChange={(e) => patch({ variable: +e.target.value, focus: 'c = ' + e.target.value })}
        />
      </label>
    </div>
  );
}
function Globe({ model, setModel, choose, freeze }: Props) {
  const [view, set] = useState(model);
  useEffect(() => {
    if (freeze) return;
    const timer = setInterval(
      () =>
        set((m) => ({
          ...m,
          spin: m.rotate ? (m.spin + 0.003) % 1 : m.spin,
          orbit: m.revolve ? (m.orbit + 0.001) % 1 : m.orbit,
        })),
      40,
    );
    return () => clearInterval(timer);
  }, [freeze]);
  useEffect(() => {
    if (freeze) setModel(view);
  }, [freeze]);
  return (
    <Earth
      model={view}
      set={(m) => {
        set({ ...view, ...m });
        setModel({ ...view, ...m });
      }}
      select={choose}
    />
  );
}
export function Board(p: Props) {
  const { goal: g, frame: f, choose, patch } = p;
  const r = f.reply;
  const aside = f.aside,
    demo = boardChange(g, aside);
  const other =
    aside &&
    (aside.scene?.objects.length ||
      aside.scene?.graph ||
      aside.scene?.physics ||
      aside.scene?.space ||
      aside.scene?.orbits ||
      aside.drawing?.length ||
      aside.marks.length ||
      demo);
  const current = other ? aside : r;
  const cue = other ? (p.asideCue ?? 0) : f.cue;
  const handDrawn = flag('handDrawn');
  const scene = current?.scene;
  if (current && scene && (scene.objects.length || scene.graph || scene.physics || scene.space || scene.orbits) && flag('richBoard'))
    return (
      <SceneBoard
        scene={scene}
        sentences={current.cues.map((c) => c.say)}
        cue={cue}
        aside={!!other}
        narration={p.narration}
        playing={p.playing}
        paused={!!p.paused}
        select={choose}
        stored={other ? undefined : f.controls}
        store={other ? undefined : (controls) => patch({ controls })}
      />
    );
  if (current?.drawing?.length)
    return handDrawn ? (
      <SketchDrawing r={current} cue={cue} select={choose} />
    ) : (
      <FreeDrawing r={current} cue={cue} select={choose} />
    );
  if (current?.marks.length && (other || g.kind === 'open' || p.live))
    return handDrawn ? (
      <SketchDiagram r={current} cue={cue} select={choose} />
    ) : (
      <Diagram r={current} cue={cue} select={choose} />
    );
  if (aside && demo) {
    // A temporary experiment belongs to this question. Keep the original controls and student work intact.
    return (
      <Board
        {...p}
        frame={{ ...f, ...demo, aside: undefined, reply: aside, cue }}
        patch={(change) => {
          const { rows, variable, focus } = change;
          patch({ aside: { ...aside, board: { rows, variable } }, ...(focus ? { focus } : {}) });
        }}
      />
    );
  }
  if (!r)
    return (
      <div className="lesson-intro">
        <span className="kicker">Learning goal</span>
        <h2>{g.objective}</h2>
      </div>
    );
  if (g.kind === 'fraction')
    return <FractionStrips goal={g} frame={f} choose={choose} patch={patch} />;
  if (g.kind === 'square' || g.kind === 'garden') return <Square {...p} />;
  if (g.kind === 'earth') return <Globe {...p} />;
  if (g.kind === 'parabola') return <Graph {...p} />;
  if (g.kind === 'equation') {
    const n = g.value,
      k = f.variable;
    return (
      <div className="lesson-intro">
        <span className="kicker">Subtract {k} from each side</span>
        <h2>
          <button onClick={() => choose('Left hand side')}>x {n - k ? ' + ' + (n - k) : ''}</button> ={' '}
          <button onClick={() => choose('Right hand side')}>{2 * n + 2 - k}</button>
        </h2>
        <label className="lab-slider">
          Remove{' '}
          <input
            type="range"
            aria-label="Remove from both sides"
            value={k}
            min="0"
            max={n}
            onChange={(e) => patch({ variable: +e.target.value })}
          />
        </label>
      </div>
    );
  }
  if (g.kind === 'estimate')
    return (
      <div className="lesson-intro">
        <span className="kicker">Nearest whole numbers</span>
        <h2>□ &lt; √{g.value} &lt; □</h2>
        <label className="lab-slider">
          {f.variable}² = {f.variable ** 2}
          <input
            type="range"
            min="0"
            max="12"
            aria-label="Test a side"
            value={f.variable}
            onChange={(e) => patch({ variable: +e.target.value })}
          />
        </label>
      </div>
    );
  const notes = (aside ?? r).cues
    .slice(0, (aside ? (p.asideCue ?? 0) : f.cue) + 1)
    .map((c) => c.write)
    .filter(Boolean);
  return (
    <div className="lesson-intro board-steps">
      <span className="kicker">{g.title}</span>
      {notes.length ? (
        notes.map((note, i) => (
          <button key={i} onClick={() => choose(note!)}>
            <MathText text={note!} />
          </button>
        ))
      ) : (
        <h2>{g.objective}</h2>
      )}
    </div>
  );
}
