import * as THREE from 'three';
import { sample, smooth, type StoryFrame } from './story-frame';

const rad = THREE.MathUtils.DEG2RAD;
const depthPoint = new THREE.Vector3();
const local = new THREE.Vector3();
const rotation = new THREE.Euler();

// Place the station along a camera ray at a separate depth from the astronaut.
// The hatch, clip and truss keep their perspective even on a tall display.
function inFrame(camera: THREE.PerspectiveCamera, x: number, y: number, depth: number, out: THREE.Vector3) {
  const p = camera.projectionMatrix.elements;
  return out.set((2*x-1+p[8])*depth/p[0], (1-2*y+p[9])*depth/p[5], -depth)
    .applyQuaternion(camera.quaternion).add(camera.position);
}

function place(
  object: THREE.Object3D, camera: THREE.PerspectiveCamera, depth: number,
  x: number, y: number, scale: number, tilt: number, yaw: number, roll: number,
) {
  inFrame(camera, x, y, depth, object.position);
  object.scale.setScalar(scale * 2 * depth / camera.projectionMatrix.elements[5]);
  object.quaternion.setFromEuler(rotation.set(tilt*rad, yaw*rad, roll*rad, 'ZYX')).premultiply(camera.quaternion);
}

// Time, hatch centre, radius as fraction of frame height, pitch, yaw, roll.
const hatchPath = [
  [0,.976,1.064,.445,-61,5,13], [.81,.976,1.064,.445,-61,5,13],
  [1.58,.966,1.128,.462,-52,5,9], [2.22,.999,1.035,.429,-48,7,6],
  [2.64,1.012,.979,.446,-44,5,8], [3.03,1.342,1.28,.51,-41,8,8],
  [3.42,1.14,.98,.493,-44,5,9], [3.78,1.01,.714,.447,-30,8,-9],
  [4.12,1.018,.615,.476,-24,13,-16],
];

const arrayPath = [
  [1.72,1.63,.2,.24,-27,18,47], [2.54,1.255,.12,.25,-25,23,46],
  [3.08,1.225,.56,.28,-26,15,46], [3.39,.822,.411,.385,-17,11,46],
  [3.72,.513,.19,.343,-17,21,49], [4.1,.303,-.041,.326,-22,37,59],
];

export function spaceStation(world: THREE.Scene, station: THREE.Group, probe: THREE.Group, suit: THREE.Group) {
  const hatch = station.getObjectByName('Airlock')!;
  const wing = station.getObjectByName('Array')!;
  const clip = station.getObjectByName('Clip')!;
  hatch.add(clip);
  const cuff = new THREE.Vector3(.004,.738,.275);
  const points = Array.from({ length: 6 }, () => new THREE.Vector3());
  const curve = new THREE.CatmullRomCurve3(points);
  const line = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(new Float32Array(97*3), 3);
  positions.setUsage(THREE.DynamicDrawUsage);
  line.setAttribute('position', positions);
  const colors = new THREE.BufferAttribute(new Float32Array(97*3), 3);
  line.setAttribute('color', colors);
  const tether = new THREE.Line(line, new THREE.LineBasicMaterial({ vertexColors: true, toneMapped: false }));
  tether.frustumCulled = false;
  world.add(tether);

  return (frame: StoryFrame, camera: THREE.PerspectiveCamera, clock: number, reflection: boolean) => {
    const { time, shot, compact } = frame;
    const distance = camera.position.distanceTo(suit.position);
    const sway = Math.sin(.66 * clock + .31);
    const clipShot = shot === 'clip';
    hatch.visible = shot === 'airlock' || clipShot;
    wing.visible = (time > 1.72 && shot === 'airlock') || (shot === 'visor' && !reflection);
    probe.visible = shot === 'visor' && !reflection && time < 6.46;
    tether.visible = shot !== 'visor' || reflection;
    if (clipShot) {
      const t = smooth(4.1,4.61,time);
      place(hatch,camera,3,.57,.54-.08*t,3.12,-55,9,-16);
      local.copy(cuff).multiplyScalar(hatch.scale.x).applyQuaternion(hatch.quaternion);
      hatch.position.sub(local);
    } else if (shot === 'airlock') {
      const [x,y,size,tilt,yaw,roll] = sample(hatchPath,time);
      place(hatch,camera,distance*1.16,compact ? x+.12 : x, compact ? .73 + .6*(y-.63) : y,
        compact ? size*.57 : size, tilt,yaw,roll);
      const [ax,ay,as,at,az,ar] = sample(arrayPath,time);
      place(wing,camera,distance*1.95,ax,ay,as,at,az,ar);
    } else if (wing.visible) {
      const slide = smooth(4.55,7.3,time);
      place(wing,camera,4.6,.412-.244*slide,.975+.19*slide,.252+slide*.18,-12,15,18);
      place(probe,camera,4.3,1.05+slide*.16,.556,.22,36,-24,29);
    }
    if (!tether.visible) return;
    suit.updateMatrixWorld(true);
    if (clipShot) {
      hatch.localToWorld(points[0].copy(cuff));
      for (let i=1; i<points.length; i++) {
        inFrame(camera, .57 + i*.018, .54 - smooth(4.1,4.61,time)*.08 - i*.18, 3+.14*i, points[i]);
      }
    } else {
      suit.localToWorld(points[0].set(.237,-.035,.099));
      const rear = smooth(12.43,12.87,time);
      const over = smooth(1.03,1.69,time) * (1-smooth(2.11,2.78,time));
      const approach = smooth(2.54,3.77,time);
      const depth = distance * .99;
      const above = (compact ? .564 : .452) + .018*sway + .014*over - .115*approach;
      const out = compact ? .885 : .777 + .112*over + .111*approach;
      inFrame(camera,out-.082,above+.085,depth,points[2]);
      inFrame(camera,out,above,depth*1.04,points[3]);
      if (hatch.visible) hatch.localToWorld(points[5].copy(cuff));
      else inFrame(camera,1.27,.90,depth*1.13,points[5]);
      points[4].lerpVectors(points[3],points[5],.45).addScaledVector(depthPoint.set(compact ? .006 : .028,.041,0).applyQuaternion(camera.quaternion),depth);
      points[1].lerpVectors(points[0],points[2],.35).addScaledVector(depthPoint.set(.006,-.026,.032).applyQuaternion(camera.quaternion),depth);
      if (rear) {
        for (let i=1; i<6; i++) {
          const x = .575 - .017*i + .017*Math.sin(i*2.3 + sway);
          points[i].lerp(inFrame(camera,x,.686 + .082*i,depth*(1+.04*i),depthPoint),rear);
        }
      }
    }
    const heat = reflection ? 1 : shot === 'visor' ? 0 : frame.thermal;
    for (let i=0; i<positions.count; i++) {
      const t = i / (positions.count - 1);
      curve.getPoint(t,local);
      positions.setXYZ(i,local.x,local.y,local.z);
      const v = .035 + .81 * ((1 + Math.sin(13*t+clock*.32))*.5)**3;
      colors.setXYZ(i, v*(1-.27*heat), v*(1-.89*heat), v*(1-.95*heat));
    }
    positions.needsUpdate = colors.needsUpdate = true;
  };
}

