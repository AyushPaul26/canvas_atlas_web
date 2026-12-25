// The Visual lab: every visual in the library, open to play with. No sign-in and no AI: turn it, move its sliders, open
// its parts, take a tour, or start a lesson about it.
import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Play, Square } from 'lucide-react';
import { boardSceneSchema, controlsOfModel, stageTargets, type BoardScene, type BoardSceneInput } from '../../../../../packages/protocol/src/board-scene';
import { areaNames, visualLibrary, type Area } from '../../../../../packages/protocol/src/visual-library';
import type { SceneFrame } from '../../../../../packages/scene/src/board-timeline';
import { Experiment } from '../live/Experiment';
import { examples } from './examples';
import { SubjectPicker } from './SubjectPicker';
import './visuals.css';

/** Read when the page loads: moving between pages clears the address's query. */
const asked = new URLSearchParams(location.search).get('visual');

type Entry = { id: string; area: Area; title: string; about: string; learn: string; variants?: { id: string; label: string }[]; scene: (variant?: string) => BoardSceneInput };
const entries: Entry[] = [
  ...visualLibrary.map((m) => ({
    id: m.name,
    area: m.area,
    title: m.title,
    about: m.about,
    learn: m.title,
    variants: m.variants,
    scene: (variant?: string): BoardSceneInput => ({ model: { name: m.name, variant }, controls: controlsOfModel({ name: m.name, variant }) }),
  })),
  ...examples.map((e) => ({ ...e, area: 'social' as const, scene: () => e.scene })),
];

export function VisualLab({ learn, open }: { learn: (topic: string, area: Area) => void; open?: string }) {
  const wanted = open ?? asked;
  const first = entries.find((e) => e.id === wanted) ?? entries[0];
  const [id, show] = useState(first.id),
    [area, setArea] = useState<Area>(first.area);
  const entry = entries.find((e) => e.id === id)!;
  return (
    <main className="visual-lab">
      <div className="line">
        <div>
          <span className="kicker rule">Visual lab</span>
          <h1 className="display">Play with it.</h1>
        </div>
        <SubjectPicker
          value={area}
          choose={(a) => {
            if (!a) return;
            setArea(a);
            if (entry.area !== a) show(entries.find((e) => e.area === a)!.id);
          }}
        />
      </div>
      <div className="lab-shelf" role="group" aria-label={areaNames[area] + ' visuals'}>
        {entries
          .filter((e) => e.area === area)
          .map((e) => (
            <button key={e.id} className={e.id === id ? 'on' : ''} aria-pressed={e.id === id} onClick={() => show(e.id)}>
              {e.title}
            </button>
          ))}
      </div>
      <footer className="lab-credits">
        Organs: HuBMAP Human Reference Atlas (Browne, Schlehlein, Herr II, Quardokus, Bueckle, Börner; brain from the Allen Institute),{' '}
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
          CC BY 4.0
        </a>
        , simplified and recoloured. Maps: Natural Earth and Terrain Tiles.
      </footer>
      <Bench key={id} entry={entry} learn={() => learn(entry.learn, entry.area)} />
    </main>
  );
}

function Bench({ entry, learn }: { entry: Entry; learn: () => void }) {
  const [variant, vary] = useState(entry.variants?.[0].id);
  const scene = useMemo<BoardScene>(() => boardSceneSchema.parse(entry.scene(variant)), [entry, variant]);
  const [values, setValues] = useState<Record<string, number>>({});
  const [step, tour] = useState(-1);
  const targets = useMemo(() => stageTargets(scene), [scene]);
  // On a story, the tour follows the events; elsewhere it visits each part.
  const stops = useMemo(() => {
    const events = scene.timeline?.events.map((e) => e.id);
    return events ? targets.filter((t) => events.includes(t.id)) : targets;
  }, [scene]);
  useEffect(() => {
    setValues(Object.fromEntries(scene.controls.map((c) => [c.id, c.value])));
    tour(-1);
  }, [scene]);
  useEffect(() => {
    if (step < 0) return;
    const timer = setTimeout(() => tour(step + 1 < stops.length ? step + 1 : -1), 3800);
    return () => clearTimeout(timer);
  }, [step, stops]);
  const frame = useMemo(
    () => ({
      objects: [],
      controls: {},
      positions: {},
      marks: Object.fromEntries(targets.map((t) => [t.id, { visible: true, highlighted: stops[step]?.id === t.id }])),
    }) as unknown as SceneFrame,
    [targets, stops, step],
  );
  const note = step >= 0 ? noteOf(scene, stops[step]?.id) : undefined;
  const live = Object.fromEntries(scene.controls.map((c) => [c.id, values[c.id] ?? c.value]));
  return (
    <section className="lab-bench">
      <div className="lab-head">
        <div>
          <h2>{entry.title}</h2>
          <p>{entry.about}</p>
        </div>
        {entry.variants && (
          <div className="lab-variants" role="group" aria-label="Kind">
            {entry.variants.map((v) => (
              <button key={v.id} aria-pressed={variant === v.id} onClick={() => vary(v.id)}>
                {v.label}
              </button>
            ))}
          </div>
        )}
        {stops.length > 1 && (
          <button className="outline" onClick={() => tour(step < 0 ? 0 : -1)}>
            {step < 0 ? <Play /> : <Square />} {step < 0 ? 'Take the tour' : 'Stop the tour'}
          </button>
        )}
        <button className="primary" onClick={learn}>
          Learn this with Atlas <ArrowRight />
        </button>
      </div>
      <div className="lab-table">
        <Experiment key={entry.id + variant} scene={scene} frame={frame} values={live} change={(v) => setValues((old) => ({ ...old, ...v }))} running />
        {note && (
          <p className="lab-caption" role="status">
            <mark>{stops[step].label}</mark> {note}
          </p>
        )}
      </div>
    </section>
  );
}
function noteOf(scene: BoardScene, id?: string): string {
  const part = visualLibrary.find((m) => m.name === scene.model?.name)?.parts.find((p) => p.id === id);
  const other = [...(scene.timeline?.events ?? []), ...(scene.map?.places ?? []), ...(scene.map?.areas ?? [])].find((x) => x.id === id);
  return part?.note ?? other?.note ?? '';
}
