// Which subject: three cards, one choice. Atlas plans for the subject first and the topic second.
import { FlaskConical, Globe2, Sigma, Sparkles } from 'lucide-react';
import { areaNames, areas, type Area } from '../../../../../packages/protocol/src/visual-library';

const icons = { science: FlaskConical, maths: Sigma, social: Globe2 };
const hints: Record<Area, string> = {
  science: '3D organs, cells, planets',
  maths: 'Graphs and shapes to move',
  social: 'Maps, timelines, lost cities',
};

type Props = {
  value?: Area;
  choose: (area: Area | undefined) => void;
  /** What the typed words suggest, shown when nothing is chosen. */
  guess?: Area;
  /** Show what each subject offers, and a choice to leave it to Atlas. */
  full?: boolean;
};
export function SubjectPicker({ value, choose, guess, full }: Props) {
  return (
    <div className={'subjects' + (full ? ' full' : '')} role="radiogroup" aria-label="Subject">
      {areas.map((a) => {
        const Icon = icons[a];
        return (
          <button key={a} type="button" role="radio" aria-checked={value === a} className={a + (!value && guess === a ? ' guess' : '')} onClick={() => choose(a)}>
            <Icon />
            <span>
              {areaNames[a]}
              {full && <small>{!value && guess === a ? 'Looks like this one' : hints[a]}</small>}
            </span>
          </button>
        );
      })}
      {full && (
        <button type="button" role="radio" aria-checked={!value} className="any" onClick={() => choose(undefined)}>
          <Sparkles />
          <span>
            Let Atlas decide
            <small>Any subject</small>
          </span>
        </button>
      )}
    </div>
  );
}
