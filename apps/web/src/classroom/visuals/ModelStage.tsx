// A library model on the board: the 3D studio (or a maths lab) with its callouts, a card for the part the student
// opened, live readings and the camera buttons. When 3D is not available the parts are listed instead, so the lesson
// still has something to point at.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, MessageCircleQuestion, Minus, Plus, RotateCcw, Tags, X } from 'lucide-react';
import type { SceneModel } from '../../../../../packages/protocol/src/board-scene';
import { visualModel, type VisualModel } from '../../../../../packages/protocol/src/visual-library';
import { reportExperiment, type ExperimentReport } from '../live/experiment-state';
import type { Model } from './kit';
import type { Reading } from './numbers';
import type { Mark, Studio, StudioView } from './studio';
import { MathLab } from './MathLab';
import { stageLoading } from './stage-ready';
import './visuals.css';

export type ModelProps = {
  model: SceneModel;
  values: Readonly<Record<string, number>>;
  marks: Readonly<Record<string, Mark>>;
  change: (values: Record<string, number>) => void;
  running: boolean;
  /** Ask Atlas about something. Without it (the Visual lab, no lesson) the card only informs. */
  select?: (label: string) => void;
};
const still = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function ModelStage(p: ModelProps) {
  const about = visualModel(p.model.name);
  const [chosen, choose] = useState<string | undefined>(undefined);
  useEffect(() => choose(undefined), [p.model.name, p.model.variant]);
  if (!about) return null;
  const part = about.parts.find((x) => x.id === chosen);
  return (
    <section className={'visual ' + about.area + (about.dimension === '2d' ? ' flat' : '')} aria-label={about.title} data-model={about.name}>
      {about.dimension === '2d' ? (
        <MathLab {...p} about={about} chosen={chosen} choose={choose} />
      ) : (
        <Solid key={p.model.name + '/' + (p.model.variant ?? '')} {...p} about={about} chosen={chosen} choose={choose} />
      )}
      {part && <Card title={part.label} note={part.note} close={() => choose(undefined)} ask={p.select && (() => p.select!(part.label))} />}
    </section>
  );
}

/** What the student opened, with its fact. */
export function Card({ title, when, note, close, ask }: { title: string; when?: string; note?: string | null; close: () => void; ask?: () => void }) {
  return (
    <aside className="visual-card" aria-live="polite">
      <button className="visual-close" aria-label="Close" onClick={close}>
        <X size={15} />
      </button>
      {when && <small>{when}</small>}
      <strong>
        <mark>{title}</mark>
      </strong>
      {note && <p>{note}</p>}
      {ask && (
        <button className="visual-ask" onClick={ask}>
          <MessageCircleQuestion size={15} /> Ask about this
        </button>
      )}
    </aside>
  );
}

export type LabProps = ModelProps & { about: VisualModel; chosen?: string; choose: (id: string | undefined) => void };

function Solid({ model, values, marks, running, about, chosen, choose }: LabProps) {
  const names = useMemo(() => Object.fromEntries(about.parts.map((x) => [x.id, x.label.replace(/\s*\([^)]*\)/, '')])), [about]);
  return (
    <Stage3D
      title={about.title}
      describe={about.about}
      names={names}
      load={async (light) => (await import('./models')).build(model.name, { variant: model.variant ?? undefined, formula: model.formula ?? undefined, light })}
      values={values}
      marks={marks}
      running={running}
      chosen={chosen}
      choose={choose}
      report={(readings) => ({
        kind: 'model',
        controls: { ...values },
        readings: { model: about.name, ...(chosen ? { opened: names[chosen] } : {}), ...readings },
      })}
      fallback={about.parts}
    />
  );
}

export type StageProps = {
  title: string;
  describe: string;
  names: Readonly<Record<string, string>>;
  load: (light: boolean) => Promise<Model>;
  values: Readonly<Record<string, number>>;
  marks: Readonly<Record<string, Mark>>;
  running: boolean;
  /** The part whose card is open. */
  chosen?: string;
  choose: (id: string | undefined) => void;
  report: (readings: Record<string, string>) => ExperimentReport;
  /** What to list when 3D is not available. */
  fallback: { id: string; label: string; note?: string | null }[];
};
/** The 3D studio in a frame: callouts, readings and camera buttons. */
export function Stage3D({ title, describe, names, load, values, marks, running, chosen, choose, report, fallback }: StageProps) {
  const host = useRef<HTMLDivElement>(null),
    overlay = useRef<HTMLDivElement>(null),
    studio = useRef<Studio | undefined>(undefined),
    built = useRef<Model | undefined>(undefined);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [labels, setLabels] = useState(true);
  const latest = useRef({ values, marks, running, labels, chosen });
  latest.current = { values, marks, running, labels, chosen };

  useEffect(() => {
    let live = true;
    const settled = stageLoading();
    void (async () => {
      try {
        const light = !!host.current?.closest('.paper');
        const from = performance.now();
        const [{ Studio }, made] = await Promise.all([import('./studio'), load(light)]);
        if (!live || !host.current || !overlay.current) return;
        built.current = made;
        const done = performance.now();
        const s = new Studio({
          host: host.current,
          overlay: overlay.current,
          names,
          light,
          still: still(),
          pick: (id) => choose(id && names[id] ? id : undefined),
          lost: () => setState('failed'),
        });
        studio.current = s;
        s.update(latest.current);
        await s.show(made);
        if (!live) return;
        if (import.meta.env.DEV && host.current) host.current.dataset.built = Math.round(done - from) + ' ms made, ' + Math.round(performance.now() - done) + ' ms prepared';
        setState('ready');
      } catch (error) {
        console.warn('The 3D view could not be shown.', error);
        if (live) setState('failed');
      } finally {
        settled();
      }
    })();
    return () => {
      live = false;
      settled();
      studio.current?.dispose();
      studio.current = undefined;
    };
  }, []);
  useEffect(() => studio.current?.update({ values, marks, running, labels, chosen }), [values, marks, running, labels, chosen]);

  const readings: Reading[] = state === 'ready' ? (built.current?.readings?.(values) ?? []) : [];
  useEffect(() => reportExperiment(report(Object.fromEntries(readings.map((r) => [r.label, r.value])))), [values, chosen, state]);

  if (state === 'failed')
    return (
      <div className="visual-list">
        <p>{describe} The 3D view is not available on this device, so here is what it shows.</p>
        {fallback.map((x) => (
          <button key={x.id} className={marks[x.id]?.highlighted || chosen === x.id ? 'lit' : ''} onClick={() => choose(x.id)}>
            <strong>{x.label}</strong> {x.note}
          </button>
        ))}
      </div>
    );
  const look = (action: StudioView) => () => studio.current?.look(action);
  const keys: Record<string, StudioView> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', '0': 'reset' };
  return (
    <div className="visual-view">
      <div
        className="visual-stage"
        ref={host}
        role="group"
        tabIndex={0}
        aria-label={title + '. ' + describe + ' Use the arrow keys to turn it and plus or minus to zoom.'}
        onKeyDown={(e) => {
          const action = keys[e.key];
          if (!action || e.target !== e.currentTarget) return;
          e.preventDefault();
          studio.current?.look(action);
        }}
      >
        <div className="visual-overlay" ref={overlay} />
        {state === 'loading' && (
          <div className="visual-loading" role="status">
            <i /> Setting up {title.toLowerCase()}…
          </div>
        )}
      </div>
      <div className="visual-tools">
        <button aria-label="Turn left" onClick={look('left')}>
          <ArrowLeft size={16} />
        </button>
        <button aria-label="Turn right" onClick={look('right')}>
          <ArrowRight size={16} />
        </button>
        <button aria-label="Zoom in" onClick={look('in')}>
          <Plus size={16} />
        </button>
        <button aria-label="Zoom out" onClick={look('out')}>
          <Minus size={16} />
        </button>
        <button aria-label="Reset the view" onClick={look('reset')}>
          <RotateCcw size={16} />
        </button>
        <button aria-label="Show names" aria-pressed={labels} onClick={() => setLabels(!labels)}>
          <Tags size={16} />
        </button>
      </div>
      <Readings list={readings} />
    </div>
  );
}
export function Readings({ list }: { list: Reading[] }) {
  if (!list.length) return null;
  return (
    <dl className="visual-readings">
      {list.map((r) => (
        <div key={r.label}>
          <dt>{r.label}</dt>
          <dd>{r.value}</dd>
        </div>
      ))}
    </dl>
  );
}
