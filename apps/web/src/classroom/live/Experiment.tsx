// The scene's stage under the board: a model from the visual library, a map with its timeline, a chart, an explorable
// graph or a mechanics experiment, and the sliders the student
// and the tutor share. A `set` action moves a slider as Atlas speaks; the student's own change wins until the next.
import { hasStage, onStep, stepOf, type BoardScene } from '../../../../../packages/protocol/src/board-scene';
import type { SceneFrame } from '../../../../../packages/scene/src/board-timeline';
import { GraphStage } from './GraphStage';
import { PhysicsStage } from './PhysicsStage';
import { OrbitStage } from './OrbitStage';
import { SpaceStage } from './SpaceStage';
import { ModelStage } from '../visuals/ModelStage';
import { StoryStage } from '../visuals/StoryStage';
import { ChartStage } from '../visuals/ChartStage';

type Props = {
  scene: BoardScene;
  /** The timeline's state: 3D shapes and bodies shown or lit, 3D moves and the tutor's 3D camera. */
  frame: SceneFrame;
  values: Record<string, number>;
  /** Sliders the tutor is moving right now, shown as such. */
  driven?: string[];
  change: (values: Record<string, number>) => void;
  running: boolean;
  /** Shows a moving slider's value short: the reel, where it is read at a glance. */
  short?: boolean;
  /** Asks Atlas about something. Left out where there is no lesson (the Visual lab). */
  select?: (label: string) => void;
};
const quiet = () => undefined;

export function Experiment({ scene, frame, values, driven = [], change, running, short, select: ask }: Props) {
  const { graph, physics, space, orbits, model, map, timeline, chart, controls } = scene;
  const select = ask ?? quiet;
  if (!hasStage(scene) && !controls.length) return null;
  return (
    <div className="experiment">
      {model ? (
        <ModelStage model={model} values={values} marks={frame.marks} change={change} running={running} select={ask} />
      ) : map || timeline ? (
        <StoryStage map={map} timeline={timeline} marks={frame.marks} running={running} select={ask} />
      ) : chart ? (
        <ChartStage chart={chart} marks={frame.marks} select={ask} />
      ) : graph ? (
        <GraphStage graph={graph} controls={controls} values={values} change={change} running={running} select={select} />
      ) : physics ? (
        <PhysicsStage physics={physics} controls={controls} values={values} running={running} select={select} />
      ) : orbits ? (
        <OrbitStage orbits={orbits} marks={frame.marks} view={frame.view} running={running} select={select} />
      ) : space ? (
        <SpaceStage
          solids={space.nodes.map((n) => ({
            ...n,
            position: frame.positions[n.id] ?? n.position,
            visible: frame.marks[n.id]?.visible ?? true,
            highlighted: frame.marks[n.id]?.highlighted ?? false,
          }))}
          camera={space.camera}
          view={frame.view}
          description={space.description}
          select={select}
        />
      ) : null}
      {controls.length > 0 && (
        <div className="experiment-controls">
          {controls.map((c) => (
            <label key={c.id} className={'lab-slider' + (driven.includes(c.id) ? ' driven' : '')}>
              <span>
                {c.label} = <strong>{+values[c.id].toFixed(short ? (c.max - c.min > 20 ? 0 : 1) : 3)}</strong>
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
