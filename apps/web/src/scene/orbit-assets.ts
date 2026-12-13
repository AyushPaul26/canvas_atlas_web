import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export function loadOrbitModel(url: string): Promise<GLTF> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  return loader.loadAsync(url);
}

export function makeOrbitReflections(
  renderer: THREE.WebGLRenderer,
  sun: THREE.Vector3,
  maps?: { surface: THREE.Texture; clouds: THREE.Texture },
) {
  const space = new THREE.Scene();
  space.background = new THREE.Color(maps ? '#070a10' : '#0b1019');

  const reflectionCard = (direction: THREE.Vector3, width: number, height: number, color: string, intensity: number) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity) }),
    );
    mesh.position.copy(direction).normalize().multiplyScalar(5);
    mesh.lookAt(0, 0, 0);
    space.add(mesh);
  };

  const reflectionMaterials: THREE.MeshBasicMaterial[] = [];
  if (maps) {
    const solarDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.115, 32),
      new THREE.MeshBasicMaterial({ color: new THREE.Color('#fff3dc').multiplyScalar(33), toneMapped: false }),
    );
    solarDisc.position.copy(sun).multiplyScalar(5);
    solarDisc.lookAt(0, 0, 0);
    space.add(solarDisc);

    const surface = new THREE.MeshBasicMaterial({ map: maps.surface, color: new THREE.Color('#d5e4f3').multiplyScalar(1.32), toneMapped: false });
    const clouds = new THREE.MeshBasicMaterial({ alphaMap: maps.clouds, color: '#e9eff4', opacity: 0.85, transparent: true, depthWrite: false, toneMapped: false });
    reflectionMaterials.push(surface, clouds);
    const planet = new THREE.Group();
    planet.position.set(-3.01, -0.13, -3.89);
    planet.rotation.y = -2.35;
    planet.add(
      new THREE.Mesh(new THREE.SphereGeometry(4.53, 64, 44), surface),
      new THREE.Mesh(new THREE.SphereGeometry(4.55, 56, 36), clouds),
    );
    space.add(planet);
  } else {
    reflectionCard(sun, 2.1, 2.1, '#fff1d8', 9);
    reflectionCard(new THREE.Vector3(1, -0.45, 0.9), 6.9, 4.8, '#7bb8ff', 1.65);
    reflectionCard(new THREE.Vector3(-0.4, 0.18, -1), 4.2, 0.5, '#e1edff', 3.2);
  }

  const filter = new THREE.PMREMGenerator(renderer);
  try {
    return filter.fromScene(space, 0.015, 0.1, 12, { size: maps ? 128 : 96 });
  } finally {
    filter.dispose();
    for (const material of reflectionMaterials) {
      material.map = null;
      material.alphaMap = null;
    }
    disposeMeshes(space);
  }
}

export function disposeMeshes(group: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  group.traverse(object => {
    if (object instanceof THREE.SkinnedMesh) skeletons.add(object.skeleton);
    if (object instanceof THREE.Mesh || object instanceof THREE.Line || object instanceof THREE.Points) {
      geometries.add(object.geometry);
      if (Array.isArray(object.material)) object.material.forEach(material => materials.add(material));
      else materials.add(object.material);
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
  for (const skeleton of skeletons) skeleton.dispose();
}
