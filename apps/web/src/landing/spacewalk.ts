import * as THREE from 'three';
import { makeOrbitReflections } from '../scene/orbit-assets';
import { mountScene, type SceneContext, type SceneState } from '../scene/mount-scene';
import { makeLimb } from './earth-limb';
import { spaceStation } from './station';
import { dressSuit, makeSleeve } from './suit-materials';
import { smooth, type StoryFrame } from './story-frame';

const rad = THREE.MathUtils.DEG2RAD;
const focus = new THREE.Vector3();
const target = new THREE.Vector3();
const sunlight = new THREE.Vector3(-.95,1.12,.76).normalize();

function moveCamera(camera: THREE.PerspectiveCamera, pose: StoryFrame['camera'], time: number) {
  const { x, y, height, focusY, focusZ, yaw, pitch, roll } = pose;
  camera.fov = 32;
  const distance = height / (2 * Math.tan(camera.fov*rad*.5));
  const pan = rad * (yaw + Math.sin(.39*time)*.62);
  const tilt = rad * (pitch + Math.sin(.48*time)*.4);
  focus.set(0,focusY,focusZ);
  camera.position.set(Math.sin(pan)*Math.cos(tilt),Math.sin(tilt),Math.cos(pan)*Math.cos(tilt))
    .multiplyScalar(distance).add(focus);
  camera.lookAt(focus);
  camera.rotateZ(-roll * rad);
  camera.updateProjectionMatrix();
  // An off-axis lens keeps the subject in the right third without toe-in distortion.
  camera.projectionMatrix.elements[8] = 1 - 2*x;
  camera.projectionMatrix.elements[9] = 2*y - 1;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
}

function setup(context: SceneContext) {
  const { world, renderer, camera, surface, clouds, probe, suit, station } = context;
  if (!suit || !station) throw new Error('Missing spacewalk models');
  const character = suit.scene;
  const mixer = new THREE.AnimationMixer(character);
  mixer.clipAction(suit.animations[0]).play();
  const light = new THREE.DirectionalLight('#fff4e5', 4.15);
  light.castShadow = true;
  light.shadow.mapSize.set(1024,1024);
  light.shadow.normalBias = .0024;
  light.shadow.bias = -.00018;
  const fill = new THREE.HemisphereLight('#dce9ff','#b5c6df',.32);
  world.add(light,light.target,fill);
  clouds.wrapS = clouds.wrapT = THREE.RepeatWrapping;
  const reflections = context.software ? undefined : makeOrbitReflections(renderer, sunlight, { surface, clouds });
  world.environment = reflections?.texture ?? null;
  if (context.software) fill.intensity = .53;
  world.environmentIntensity = .46;
  const limb = makeLimb(context);
  const hardware = spaceStation(world,station.scene,probe.scene,character);
  const sleeve = makeSleeve(character);
  const materials = dressSuit(character,surface,clouds);
  const portal = new THREE.WebGLRenderTarget(1,1,{ depthBuffer: true });
  const label = renderer.domElement.parentElement?.querySelector<HTMLElement>('[data-suit-label]');
  const caption = label?.querySelector('span');
  const anchors = [
    { start: 3.03, end: 3.76, name: 'Pressure seal', point: new THREE.Vector3(.13,.52,.14) },
    { start: 5.75, end: 6.43, name: 'Gold coating', point: new THREE.Vector3(.088,.69,.278) },
    { start: 13.25, end: 14.6, name: 'Oxygen supply', point: new THREE.Vector3(-.11,.8,-.442) },
  ];
  let clock = 0;

  function labelSuit({ time, compact }: StoryFrame) {
    if (!label || !caption) return;
    const anchor = anchors.find(item => time >= item.start && time < item.end);
    if (!anchor || compact) {
      label.style.opacity = '0';
      return;
    }
    character.localToWorld(target.copy(anchor.point)).project(camera);
    if (caption.textContent !== anchor.name) caption.textContent = anchor.name;
    const x = (target.x + 1) * renderer.domElement.clientWidth / 2 - 4;
    const y = (1 - target.y) * renderer.domElement.clientHeight / 2 - 32;
    label.style.transform = `translate(${x}px,${y}px)`;
    label.style.opacity = String(smooth(anchor.start,anchor.start+.18,time) * (1-smooth(anchor.end-.18,anchor.end,time)));
  }

  function draw(frame: StoryFrame, reflection: boolean) {
    const pose = reflection ? frame.reflection : frame.camera;
    const zoom = smooth(1.65,.45,pose.height);
    const roll = Math.sin(clock*.49);
    const bob = Math.sin(clock*.57);
    const sway = Math.sin(clock*.39+.44);
    const clip = frame.shot === 'clip';
    const heat = reflection ? 1 : frame.shot === 'visor' ? 0 : frame.thermal;
    moveCamera(camera,pose,clock);
    character.visible = !clip;
    character.rotation.set(.023*sway,.025*bob,.039*roll);
    character.position.set(.017*sway,.035*bob,.014*roll).multiplyScalar(1-zoom);
    // Ease the pivot up to the visor while closing in, keeping the glass centred.
    if (zoom) {
      target.set(0,.71,.18);
      character.position.addScaledVector(target,zoom);
      character.position.addScaledVector(target.applyQuaternion(character.quaternion),-zoom);
    }
    sleeve(frame.layers);
    hardware(frame,camera,clock,reflection);
    limb(frame,camera.aspect,clock,heat);
    materials.uDive.value = !reflection && frame.shot === 'visor' ? frame.transition : 0;
    materials.uExit.value = !reflection && frame.shot === 'visor' ? smooth(7.08,7.34,frame.time) : 0;
    materials.uHeat.value = heat;
    materials.uCooling.value = frame.cooling;
    materials.uReflection.value = !reflection && frame.transition > 0 && frame.shot === 'visor' ? portal.texture : null;
    renderer.getDrawingBufferSize(materials.uResolution.value);
    light.target.position.copy(clip ? camera.position : character.position);
    if (clip) light.target.position.addScaledVector(camera.getWorldDirection(target),3);
    const radius = clip ? 1.33 : 2.04;
    const shadow = light.shadow.camera;
    if (shadow.right !== radius) {
      Object.assign(shadow, { left: -radius, right: radius, top: radius, bottom: -radius, near: 3, far: 13 });
      shadow.updateProjectionMatrix();
    }
    light.position.set(-1.15,clip ? .13 : 1.03,.62).normalize()
      .applyQuaternion(camera.quaternion).multiplyScalar(8).add(light.target.position);
    renderer.render(world,camera);
  }

  return {
    render(frame: StoryFrame, elapsed: number) {
      clock += elapsed;
      mixer.update(elapsed);
      if (frame.shot === 'visor' && frame.transition > 0) {
        const maxEdge = context.software ? 432 : 1440;
        const scale = Math.min(1, maxEdge / Math.max(renderer.domElement.width,renderer.domElement.height));
        portal.setSize(Math.max(1,Math.round(renderer.domElement.width*scale)),Math.max(1,Math.round(renderer.domElement.height*scale)));
        renderer.setRenderTarget(portal);
        renderer.shadowMap.autoUpdate = false;
        draw(frame,true);
        renderer.shadowMap.autoUpdate = true;
        renderer.setRenderTarget(null);
      }
      draw(frame,false);
      labelSuit(frame);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(character);
      portal.dispose();
      light.shadow.dispose();
      reflections?.dispose();
    },
  };
}

export function mountSpacewalk(canvas: HTMLCanvasElement, onState: (state: SceneState) => void) {
  return mountScene<StoryFrame>(canvas,onState,true,setup);
}

