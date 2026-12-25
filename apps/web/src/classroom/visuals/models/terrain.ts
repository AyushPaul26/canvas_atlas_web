// Blocks of land cut out of the world like a slice of cake: a landscape on top and rock on the cut sides. Also the
// small things that stand on it: puffs of cloud and trees.
import * as THREE from 'three';
import { clay, dice, mix, organic, ramp, solid, type V3 } from '../kit';

const hash = (x: number, y: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth hills and hollows, −1 to 1. */
export function hills(x: number, y: number) {
  const [i, j] = [Math.floor(x), Math.floor(y)],
    [u, v] = [ramp(x - i, 0, 1), ramp(y - j, 0, 1)];
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v) * 2 - 1;
}
export const rough = (x: number, y: number) => hills(x, y) * 0.6 + hills(x * 2.1 + 7, y * 2.1) * 0.28 + hills(x * 4.4, y * 4.4 + 3) * 0.12;

export type Land = {
  x: [number, number];
  z: [number, number];
  /** Height of the ground, and its colour. */
  height: (x: number, z: number) => number;
  color: (x: number, z: number, y: number, steep: number) => THREE.ColorRepresentation;
  /** The bottom of the block, and the colours of its cut sides from top to bottom. */
  base: number;
  strata?: string[];
  cells?: number;
};
export function land({ x: [x0, x1], z: [z0, z1], height, color, base, strata = ['#8a6a4a', '#6f543c', '#574232', '#453529'], cells = 120 }: Land) {
  const nx = cells,
    nz = Math.max(8, Math.round((cells * (z1 - z0)) / (x1 - x0)));
  const position: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const c = new THREE.Color();
  const add = (x: number, y: number, z: number, tone: THREE.ColorRepresentation) => {
    c.set(tone);
    colors.push(c.r, c.g, c.b);
    return position.push(x, y, z) / 3 - 1;
  };
  const e = (x1 - x0) / nx;
  for (let j = 0; j <= nz; j++)
    for (let i = 0; i <= nx; i++) {
      const x = mix(x0, x1, i / nx),
        z = mix(z0, z1, j / nz),
        y = height(x, z);
      add(x, y, z, color(x, z, y, Math.hypot(height(x + e, z) - y, height(x, z + e) - y) / e));
    }
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const a = j * (nx + 1) + i,
        b = a + nx + 1;
      index.push(a, b, a + 1, b, b + 1, a + 1);
    }
  // The sides, in bands that follow the ground above.
  const side = (from: V3, to: V3, n: number) => {
    for (let k = 0; k < strata.length; k++) {
      const start = position.length / 3;
      for (let i = 0; i <= n; i++) {
        const x = mix(from[0], to[0], i / n),
          z = mix(from[2], to[2], i / n),
          top = height(x, z),
          deep = top - base;
        const wave = (q: number) => q + (q > 0 && q < 1 ? 0.03 * hills(x * 1.3 + z, q * 9) : 0);
        const [a, b] = [wave(k / strata.length), wave((k + 1) / strata.length)];
        add(x, top - deep * a, z, strata[k]);
        add(x, top - deep * b, z, strata[k]);
      }
      for (let i = 0; i < n; i++) {
        const a = start + i * 2;
        index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  };
  side([x0, 0, z1], [x1, 0, z1], nx);
  side([x1, 0, z1], [x1, 0, z0], nz);
  side([x1, 0, z0], [x0, 0, z0], 12);
  side([x0, 0, z0], [x0, 0, z1], nz);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return solid(g, clay('#ffffff', { vertexColors: true, grain: 3.5, mottle: 0.35, bump: 0.12 }));
}

/** One soft cloud. */
export function cloud(seed: number, wide = 1.6, color = '#f6f8fc') {
  const roll = dice(seed);
  const balls = Array.from({ length: 8 }, (_, i) => {
    const k = (i / 7) * 2 - 1;
    return [k * wide * 0.72, (0.3 - k * k * 0.25) * (0.5 + roll()), (roll() - 0.5) * 0.5, 0.3 + (1 - k * k) * 0.34 * (0.7 + roll() * 0.6)];
  });
  const shape = organic(
    (x, y, z) => {
      let d = 9;
      for (const [a, b, c, r] of balls) {
        const q = Math.hypot(x - a, y - b, z - c) - r,
          h = Math.max(0.22 - Math.abs(d - q), 0) / 0.22;
        d = Math.min(d, q) - h * h * 0.055;
      }
      return Math.max(d, -y - 0.2);
    },
    [-wide - 0.5, -0.4, -1],
    [wide + 0.5, 1.4, 1],
    46,
  );
  return solid(shape, clay(color, { rim: 0.35, rough: 1 }));
}
/** Many trees at once. */
export function trees(at: { at: V3; size: number }[], leaf = '#3f8f45', trunk = '#7b5535') {
  const g = new THREE.Group();
  const crown = new THREE.IcosahedronGeometry(0.2, 2),
    p = crown.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + 0.16 * hills(p.getX(i) * 14, p.getY(i) * 14 + p.getZ(i) * 9);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.2, p.getZ(i) * k);
  }
  crown.computeVertexNormals();
  const tops = new THREE.InstancedMesh(crown, clay(leaf, { grain: 9, mottle: 0.5 }), at.length),
    stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.04, 0.22, 8), clay(trunk), at.length);
  const m = new THREE.Matrix4();
  at.forEach(({ at: [x, y, z], size }, i) => {
    tops.setMatrixAt(i, m.makeScale(size, size, size).setPosition(x, y + 0.34 * size, z));
    stems.setMatrixAt(i, m.makeScale(size, size, size).setPosition(x, y + 0.1 * size, z));
  });
  tops.castShadow = stems.castShadow = tops.receiveShadow = true;
  g.add(tops, stems);
  return g;
}
