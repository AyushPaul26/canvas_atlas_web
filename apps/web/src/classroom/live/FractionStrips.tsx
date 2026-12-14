import type { Frame, Goal, Reply } from '../../../../../packages/protocol/src/live-classroom';
import { lcm, problemFor, show, sumOf } from '../../../../../packages/teacher/src/live/fractions';
import { MathText } from './MathText';

const LEFT = 130,
  WIDTH = 620,
  HEIGHT = 64;

/** One strip of the same length for every fraction: `parts` equal pieces, the first `filled` shaded, cut lines at `cuts`. */
function Strip({
  y,
  filled,
  parts,
  cuts,
  label,
  tone,
  choose,
}: {
  y: number;
  filled: number;
  parts: number;
  cuts: number;
  label: string;
  tone: 'sky' | 'gold' | 'mint';
  choose: () => void;
}) {
  const piece = WIDTH / parts;
  return (
    <g className={'fraction-strip ' + tone} onClick={choose}>
      <text x={LEFT - 24} y={y + HEIGHT / 2 + 9} textAnchor="end" className="fraction-label">
        {label}
      </text>
      {Array.from({ length: parts }, (_, i) => (
        <rect
          key={i}
          x={LEFT + i * piece}
          y={y}
          width={piece}
          height={HEIGHT}
          rx={i === 0 || i === parts - 1 ? 6 : 0}
          className={i < filled ? 'piece filled' : 'piece'}
        />
      ))}
      {cuts > 1 &&
        Array.from({ length: cuts - 1 }, (_, i) => {
          const x = LEFT + ((i + 1) * WIDTH) / cuts;
          return <line key={i} x1={x} x2={x} y1={y - 6} y2={y + HEIGHT + 6} className="cut" />;
        })}
    </g>
  );
}

/** a/b + c/d as two strips the student cuts into matching pieces with a slider; the total appears once they match. */
export function FractionStrips({
  goal: g,
  frame: f,
  reply,
  cue,
  choose,
  patch,
}: {
  goal: Goal;
  frame: Frame;
  reply?: Reply;
  cue: number;
  choose: (label: string) => void;
  patch: (p: Partial<Frame>) => void;
}) {
  const [a, b, c, d] = problemFor(g.value);
  const cuts = Math.max(1, Math.min(12, f.variable || 1));
  const fits = cuts > 1 && cuts % b === 0 && cuts % d === 0;
  const shown = fits || f.success;
  const each = fits ? cuts : lcm(b, d);
  const together = a * (each / b) + c * (each / d);
  const total = sumOf([a, b, c, d]);
  const notes = (reply?.cues ?? [])
    .slice(0, cue + 1)
    .map((x) => x.write)
    .filter(Boolean) as string[];
  return (
    <div className="lesson-intro fraction-board">
      <span className="kicker">{g.title}</span>
      <svg
        viewBox="0 0 900 330"
        role="img"
        aria-label={
          a +
          '/' +
          b +
          ' and ' +
          c +
          '/' +
          d +
          ' as strips of the same length' +
          (cuts > 1 ? ', cut into ' + cuts + ' pieces' : '')
        }
      >
        <Strip
          y={20}
          filled={a}
          parts={b}
          cuts={cuts}
          label={a + '/' + b}
          tone="sky"
          choose={() => choose('Strip ' + a + '/' + b)}
        />
        <Strip
          y={120}
          filled={c}
          parts={d}
          cuts={cuts}
          label={c + '/' + d}
          tone="gold"
          choose={() => choose('Strip ' + c + '/' + d)}
        />
        {shown && (
          <Strip
            y={230}
            filled={together}
            parts={Math.max(each, together)}
            cuts={1}
            label={'= ' + show(total)}
            tone="mint"
            choose={() => choose('Total ' + show(total))}
          />
        )}
      </svg>
      <p className={fits ? 'fraction-status fits' : 'fraction-status'} aria-live="polite">
        {cuts === 1
          ? 'Move the slider to cut both strips into equal pieces.'
          : fits
            ? 'Pieces of 1/' +
              cuts +
              ' fit both strips: ' +
              a * (cuts / b) +
              ' + ' +
              c * (cuts / d) +
              ' = ' +
              together +
              ' pieces.'
            : 'Pieces of 1/' + cuts + ' do not fit both strips yet.'}
      </p>
      <label className="lab-slider">
        Cut into {cuts} {cuts === 1 ? 'piece' : 'pieces'}
        <input
          type="range"
          min="1"
          max="12"
          aria-label="Cut both strips into equal pieces"
          value={cuts}
          onChange={(e) => patch({ variable: +e.target.value })}
        />
      </label>
      {notes.map((note, i) => (
        <button key={i} className="fraction-note" onClick={() => choose(note)}>
          <MathText text={note} />
        </button>
      ))}
    </div>
  );
}
