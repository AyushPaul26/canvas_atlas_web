// The scene's experiment under the board: an explorable graph or a mechanics experiment, and the sliders the student
// and the tutor share. A `set` action moves a slider as Atlas speaks; the student's own change wins until the next.
import { onStep, stepOf, type BoardScene } from '../../../../../packages/protocol/src/board-scene';
import { GraphStage } from './GraphStage';
import { PhysicsStage } from './PhysicsStage';

type Props = {
  scene: BoardScene;
  values: Record<string, number>;
  change: (values: Record<string, number>) => void;
  running: boolean;
  select: (label: string) => void;
};

export function Experiment({ scene, values, change, running, select }: Props) {
  const { graph, physics, controls } = scene;
  if (!graph && !physics && !controls.length) return null;
  return (
    <div className="experiment">
      {graph ? (
        <GraphStage graph={graph} controls={controls} values={values} change={change} running={running} select={select} />
      ) : physics ? (
        <PhysicsStage physics={physics} controls={controls} values={values} running={running} select={select} />
      ) : null}
      {controls.length > 0 && (
        <div className="experiment-controls">
          {controls.map((c) => (
            <label key={c.id} className="lab-slider">
              <span>
                {c.label} = <strong>{+values[c.id].toFixed(3)}</strong>
                {c.unit ? ' ' + c.unit : ''}
              </span>
              <input
                type="range"
                aria-label={c.label}
                min={c.min}
                max={c.max}
                step={onStep(c, values[c.id]) ? stepOf(c) : 'any'}
                value={values[c.id]}
                onChange={(e) => change({ [c.id]: Number(e.target.value) })}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
