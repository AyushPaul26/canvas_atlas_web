// Runs a scene's mechanics experiment off the page thread: the desktop physics engine (Matter.js through
// `createPhysicsModelSession`) steps at 60 Hz and posts every second frame. The model is validated data only.
import { createPhysicsModelSession } from '../../../../../packages/simulation/src/physics-model';
import type { ModelSession } from '../../../../../packages/simulation/src/model-contract';
import { physicsRunner, type PhysicsIn, type PhysicsOut } from './physics-runner';

const runner = physicsRunner(
  (model, controls, values): ModelSession => createPhysicsModelSession(model, controls, values),
  (message: PhysicsOut) => postMessage(message),
);
onmessage = (event: MessageEvent<PhysicsIn>) => runner.receive(event.data);
