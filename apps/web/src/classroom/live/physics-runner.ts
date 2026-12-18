// The clock around a physics session, shared by the worker and the in-page fallback: start, run, pause, reset and
// new control values in; frames of plain shapes and measurements out. A run stops itself after `limit` seconds.
import type { ModelSession } from '../../../../../packages/simulation/src/model-contract';
import type { SceneEntity } from '../../../../../packages/protocol/src/core';
import type { PhysicsModel } from '../../../../../packages/protocol/src/physics-model';
import type { Control } from '../../../../../packages/protocol/src/core';

export type PhysicsIn =
  | { type: 'start'; model: PhysicsModel; controls: Control[]; values: Record<string, number>; run: boolean }
  | { type: 'run'; run: boolean }
  | { type: 'input'; values: Record<string, number> }
  | { type: 'reset' }
  | { type: 'stop' };
export type PhysicsOut =
  | { type: 'frame'; entities: SceneEntity[]; measurements: Record<string, number | string>; running: boolean }
  | { type: 'error'; message: string };
type Create = (model: PhysicsModel, controls: Control[], values: Record<string, number>) => ModelSession;

export function physicsRunner(create: Create, send: (m: PhysicsOut) => void, limit = 20) {
  let session: ModelSession | undefined,
    start: Extract<PhysicsIn, { type: 'start' }> | undefined,
    values: Record<string, number> = {},
    timer: ReturnType<typeof setInterval> | undefined,
    running = false;
  const post = (result: ReturnType<ModelSession['render']>) => {
    // Each moving body's position (m) and velocity (m/s), for the tutor to explain what the student sees.
    const bodies = (result.state as { bodies?: { id: string; x: number; y: number; vx: number; vy: number; mass: number | null }[] })
      .bodies ?? [];
    const readings: Record<string, number | string> = { ...result.measurements };
    for (const b of bodies.filter((b) => b.mass !== null).slice(0, 4))
      Object.assign(readings, { [b.id + '.x_m']: b.x, [b.id + '.y_m']: b.y, [b.id + '.vx_m_s']: b.vx, [b.id + '.vy_m_s']: b.vy });
    send({ type: 'frame', entities: result.entities, measurements: readings, running });
  };
  const fail = (e: unknown) => {
    stop();
    send({ type: 'error', message: e instanceof Error ? e.message : 'The experiment stopped.' });
  };
  function stop() {
    clearInterval(timer);
    timer = undefined;
    running = false;
  }
  function run(on: boolean) {
    stop();
    if (!session || !on) return session && post(session.render());
    running = true;
    let tick = 0;
    timer = setInterval(() => {
      try {
        const result = session!.step();
        if (++tick % 2 === 0) post(result);
        if (Number(result.measurements?.time_s ?? 0) >= limit) {
          stop();
          post(result);
        }
      } catch (e) {
        fail(e);
      }
    }, 1000 / 60);
  }
  function open() {
    session?.dispose();
    session = undefined;
    try {
      session = create(start!.model, start!.controls, values);
      post(session.render());
    } catch (e) {
      fail(e);
    }
  }
  return {
    receive(m: PhysicsIn) {
      if (m.type === 'start') {
        start = m;
        values = m.values;
        stop();
        open();
        run(m.run);
      } else if (m.type === 'run') run(m.run);
      else if (m.type === 'input' && session) {
        values = { ...values, ...m.values };
        try {
          post(session.input(m.values));
        } catch (e) {
          fail(e);
        }
      } else if (m.type === 'reset' && start) {
        const was = running;
        stop();
        open();
        run(was);
      } else if (m.type === 'stop') {
        stop();
        session?.dispose();
        session = undefined;
      }
    },
  };
}
