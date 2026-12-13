import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { clampProgress, orbitPositionAt, ORBIT_RADIUS, type OrbitFrame } from '../scene/orbit-model';
import type { OrbitScene, OrbitSceneState } from '../scene/orbit-scene';
import { advanceOrbit } from './playback';

const lessonFrame: Omit<OrbitFrame, 'phase'> = {
  camera: { position: [0, 3.9, 3.9], target: [0, 0, 0] },
  trail: 1,
  diagram: 0.12,
};

function LessonVisualization({ phase }: { phase: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<OrbitScene | undefined>(undefined);
  const phaseRef = useRef(phase);
  const [state, setState] = useState<OrbitSceneState>('poster');
  const [x, , z] = orbitPositionAt(phase);
  const diagramStyle = {
    '--orbit-x': `${50 + 50 * x / ORBIT_RADIUS}%`,
    '--orbit-y': `${50 + 50 * z / ORBIT_RADIUS}%`,
  } as CSSProperties;

  useEffect(() => {
    phaseRef.current = phase;
    sceneRef.current?.setFrame({ ...lessonFrame, phase });
  }, [phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let generation = 0;

    function releaseScene() {
      generation++;
      sceneRef.current?.dispose();
      sceneRef.current = undefined;
    }

    function syncMotion() {
      releaseScene();
      setState('poster');
      if (!canvas || motion.matches) return;
      const attempt = generation;

      void import('../scene/orbit-scene').then(({ mountOrbitScene }) => {
        if (attempt !== generation) return;
        sceneRef.current = mountOrbitScene(canvas, setState);
        sceneRef.current.setFrame({ ...lessonFrame, phase: phaseRef.current });
      }).catch(() => {
        if (attempt === generation) setState('poster');
      });
    }

    syncMotion();
    motion.addEventListener('change', syncMotion);
    return () => {
      motion.removeEventListener('change', syncMotion);
      releaseScene();
    };
  }, []);

  return (
    <figure className="orbit-figure">
      <div className="lesson-viewport" data-scene-state={state} role="img" aria-label="Earth at the center of a circular path with a satellite on the path.">
        <div className="lesson-diagram" data-orbit-diagram>
          <div className="diagram-plane" style={diagramStyle}>
            <span className="diagram-ring" />
            <span className="diagram-earth" />
            <span className="diagram-probe" />
          </div>
        </div>
        <canvas ref={canvasRef} className="orbital-canvas" />
      </div>
      <figcaption className="orbits-caption">Simplified circular orbit</figcaption>
    </figure>
  );
}

type Choice = 'same' | 'changes';

function UnderstandingCheck() {
  const [choice, setChoice] = useState<Choice>();
  const [feedback, setFeedback] = useState<Choice>();

  function select(next: Choice) {
    setChoice(next);
    setFeedback(undefined);
  }

  function check(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(choice);
  }

  return (
    <form className="check-form" onSubmit={check}>
      <fieldset>
        <legend>Does the satellite’s distance from Earth’s center change in this model?</legend>
        <label className="check-choice">
          <input type="radio" name="orbit-distance" value="same" checked={choice === 'same'} onChange={() => select('same')} />
          It stays the same
        </label>
        <label className="check-choice">
          <input type="radio" name="orbit-distance" value="changes" checked={choice === 'changes'} onChange={() => select('changes')} />
          It changes
        </label>
      </fieldset>
      <button className="button" disabled={!choice}>Check answer</button>
      <div className="answer-feedback" role="status" aria-atomic="true">
        {feedback === 'same' && <p>Correct. In this circular model, the satellite stays the same distance from Earth’s center.</p>}
        {feedback === 'changes' && <p>Follow the circle and compare the distance to Earth’s center.</p>}
      </div>
    </form>
  );
}

export function OrbitLesson() {
  const phaseRef = useRef(0);
  const [phase, setPhase] = useState(0);
  const [playing, setPlaying] = useState(false);
  const progress = Math.floor(phase * 100 + 1e-9);

  useEffect(() => {
    if (!playing) return;
    let request = 0;
    let previousTime: number | undefined;

    function step(now: number) {
      if (previousTime !== undefined) {
        const next = advanceOrbit(phaseRef.current, now - previousTime);
        phaseRef.current = next;
        setPhase(next);
        if (next === 1) {
          setPlaying(false);
          return;
        }
      }
      previousTime = now;
      request = requestAnimationFrame(step);
    }

    function syncVisibility() {
      cancelAnimationFrame(request);
      previousTime = undefined;
      if (!document.hidden) request = requestAnimationFrame(step);
    }

    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      cancelAnimationFrame(request);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [playing]);

  function seek(next: number) {
    setPlaying(false);
    phaseRef.current = clampProgress(next);
    setPhase(phaseRef.current);
  }

  function togglePlayback() {
    if (!playing && phaseRef.current === 1) seek(0);
    setPlaying(!playing);
  }

  return (
    <div className="lesson-grid">
      <LessonVisualization phase={phase} />
      <div className="lesson-actions">
        <div className="playback-actions">
          <button type="button" className="button button-primary" onClick={togglePlayback}>{playing ? 'Pause' : 'Play'}</button>
          <button type="button" className="button" onClick={() => seek(0)}>Reset</button>
        </div>
        <div>
          <div className="progress-heading">
            <label htmlFor="orbit-progress">Orbit progress</label>
            <output htmlFor="orbit-progress" aria-label="Orbit position" aria-live="off">{progress}%</output>
          </div>
          <input
            id="orbit-progress"
            type="range"
            className="orbit-slider"
            min="0"
            max="100"
            value={progress}
            aria-valuetext={`${progress}% of one orbit`}
            onChange={event => seek(event.currentTarget.valueAsNumber / 100)}
          />
        </div>
        <UnderstandingCheck />
      </div>
    </div>
  );
}
