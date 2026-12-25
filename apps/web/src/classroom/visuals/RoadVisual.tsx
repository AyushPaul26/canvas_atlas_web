// What each stop of the roadmap will show, and the first visual already on the table while the student looks at the plan.
import { useMemo } from 'react';
import { Atom, Box, ChartNoAxesColumn, CheckCheck, Clock3, LoaderCircle, Map as MapIcon, PenLine, Spline } from 'lucide-react';
import { boardSceneSchema, controlsOfModel, stageTargets } from '../../../../../packages/protocol/src/board-scene';
import { areaFor, areaNames, suggestVisual, visualModel, type Area } from '../../../../../packages/protocol/src/visual-library';
import type { SceneFrame } from '../../../../../packages/scene/src/board-timeline';
import { Experiment } from '../live/Experiment';
import './visuals.css';

const others: Record<string, { label: string; Icon: typeof Box }> = {
  map: { label: 'Living map', Icon: MapIcon },
  timeline: { label: 'Timeline', Icon: Clock3 },
  chart: { label: 'Chart', Icon: ChartNoAxesColumn },
  graph: { label: 'Graph to move', Icon: Spline },
  physics: { label: 'Physics experiment', Icon: Atom },
  sketch: { label: 'Drawn live', Icon: PenLine },
};
/** A small tag naming the step's visual. */
export function VisualChip({ name }: { name?: string | null }) {
  const model = name ? visualModel(name) : undefined;
  const other = name ? others[name] : undefined;
  if (!model && !other) return null;
  const Icon = other?.Icon ?? (model!.area === 'maths' && model!.name !== 'solid' ? Spline : Box);
  return (
    <span className={'visual-chip ' + (model?.area ?? '')}>
      <Icon /> {other?.label ?? model!.title}
    </span>
  );
}

/** One library model, open to play with. */
export function VisualPreview({ name }: { name: string }) {
  const scene = useMemo(() => boardSceneSchema.parse({ model: { name }, controls: [] }), [name]);
  const values = useMemo(() => Object.fromEntries(controlsOfModel({ name }).map((c) => [c.id, c.value])), [name]);
  const frame = useMemo(
    () => ({ objects: [], controls: {}, positions: {}, marks: Object.fromEntries(stageTargets(scene).map((t) => [t.id, { visible: true, highlighted: false }])) }) as unknown as SceneFrame,
    [scene],
  );
  return (
    <div className="visual-preview">
      <Experiment key={name} scene={scene} frame={frame} values={values} change={() => undefined} running />
    </div>
  );
}

/** While the roadmap is being written: what Atlas has understood so far, subject first, then topic. */
export function Planning({ topic, area }: { topic: string; area?: Area }) {
  const known = area ?? areaFor(topic),
    visual = suggestVisual(topic, known);
  return (
    <ol className="planning" aria-label="Planning your lesson">
      <li className="done">
        <CheckCheck /> <b>Subject</b> {known ? areaNames[known] : 'Reading your question'}
      </li>
      <li className="done">
        <CheckCheck /> <b>Topic</b> <span>{topic}</span>
      </li>
      <li>
        <LoaderCircle className="spin" /> <b>Roadmap</b> Finding the best path
      </li>
      <li className="later">
        <Box /> <b>Visuals</b> {visual && visualModel(visual) ? visualModel(visual)!.title : 'Made live as you learn'}
      </li>
    </ol>
  );
}
