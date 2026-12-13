import * as THREE from 'three';
import { orbitPositionAt, type OrbitFrame } from './orbit-model';
import { createPlanet } from './planet';
import { makeOrbitReflections } from './orbit-assets';
import { mountScene, type Scene, type SceneState } from './mount-scene';

export type OrbitSceneState = SceneState;
export type OrbitScene = Scene<OrbitFrame>;

const SEGMENTS = 240;
const SUN = new THREE.Vector3(1.1, 3.5, 5.2).normalize();

function makeStars(color: THREE.Color) {
  let seed = 1981;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0x100000000;
  }

  const points: THREE.Vector3[] = [];
  for (let index = 0; index < 470; index++) {
    const azimuth = random() * Math.PI * 2;
    const vertical = random() * 2 - 1;
    const horizontal = Math.sqrt(1 - vertical ** 2);
    const radius = 15 + 18 * random();
    points.push(new THREE.Vector3(
      Math.cos(azimuth) * horizontal * radius,
      vertical * radius,
      Math.sin(azimuth) * horizontal * radius,
    ));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  const material = new THREE.PointsMaterial({ color, size: 0.032, opacity: 0.68, transparent: true });
  return new THREE.Points(geometry, material);
}

function makeGuideGrid(color: THREE.Color) {
  const points: THREE.Vector3[] = [];
  const radius = 1.015;
  const addRing = (latitude: number, rotate: number) => {
    for (let index = 0; index < 72; index++) {
      for (const end of [index, index + 1]) {
        const angle = end / 72 * Math.PI * 2;
        const horizontal = Math.cos(latitude) * radius;
        const point = new THREE.Vector3(
          Math.cos(angle) * horizontal,
          Math.sin(latitude) * radius,
          Math.sin(angle) * horizontal,
        );
        point.applyEuler(new THREE.Euler(rotate, 0, 0));
        points.push(point);
      }
    }
  };
  addRing(0, 0);
  addRing(Math.PI / 6, 0);
  addRing(-Math.PI / 6, 0);
  addRing(0, Math.PI / 2);
  addRing(0, Math.PI / 3);
  const material = new THREE.LineBasicMaterial({ color, opacity: 0, transparent: true, depthWrite: false });
  return new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), material);
}

export function mountOrbitScene(canvas: HTMLCanvasElement, onState: (state: OrbitSceneState) => void): OrbitScene {
  return mountScene<OrbitFrame>(canvas, onState, false, ({ world, camera, renderer, color, surface, clouds, probe }) => {
    const sun = new THREE.DirectionalLight(color('--scene-sunlight'), 3.45);
    sun.position.copy(SUN).multiplyScalar(6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -0.65;
    sun.shadow.camera.right = 0.65;
    sun.shadow.camera.top = 0.65;
    sun.shadow.camera.bottom = -0.65;
    sun.shadow.camera.near = 4.7;
    sun.shadow.camera.far = 7.3;
    sun.shadow.bias = -0.0001;
    sun.shadow.normalBias = 0.0014;
    world.add(sun, sun.target, new THREE.HemisphereLight(color('--scene-skylight'), color('--scene-nightside'), 0.38));
    world.add(makeStars(color('--scene-starlight')));

    const planet = createPlanet(SUN, color('--scene-atmosphere'));
    const schematic = new THREE.Mesh(
      new THREE.SphereGeometry(1.005, 72, 48),
      new THREE.MeshBasicMaterial({ color: color('--scene-diagram'), transparent: true, opacity: 0, depthWrite: false }),
    );
    schematic.renderOrder = 4;
    const grid = makeGuideGrid(color('--scene-grid'));
    grid.renderOrder = 5;
    world.add(planet.group, schematic, grid);

    const orbitCoordinates = Array.from({ length: SEGMENTS + 1 }, (_, index) => new THREE.Vector3(
      ...orbitPositionAt(index / SEGMENTS),
    ));
    const trail = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(orbitCoordinates),
      new THREE.LineBasicMaterial({ color: color('--orbit-tint'), transparent: true, opacity: 0.82 }),
    );
    world.add(trail);


    const satellite = probe.scene;
    const reflections = makeOrbitReflections(renderer, SUN);
    planet.setMaps(surface, clouds);
    world.environment = reflections.texture;
    world.environmentIntensity = 0.79;

    return {
      render(frame) {
        camera.position.set(...frame.camera.position);
        camera.lookAt(...frame.camera.target);
        planet.update(-2.45 + frame.phase * 0.54, 0.027 + frame.phase * 0.045, 1, frame.diagram);
        schematic.material.opacity = frame.diagram * 0.94;
        grid.material.opacity = frame.diagram * 0.72;
        satellite.position.set(...orbitPositionAt(frame.phase));
        satellite.scale.setScalar(0.34);
        satellite.rotation.set(-0.12, 0.65 * Math.cos(frame.phase * Math.PI * 2) - 0.14, 0.15);
        sun.target.position.copy(satellite.position);
        sun.position.copy(satellite.position).addScaledVector(SUN, 6);
        trail.geometry.setDrawRange(0, Math.floor(frame.trail * SEGMENTS) + 1);
        renderer.render(world, camera);
      },
      dispose() {
        sun.shadow.dispose();
        reflections.dispose();
      },
    };
  });
}

