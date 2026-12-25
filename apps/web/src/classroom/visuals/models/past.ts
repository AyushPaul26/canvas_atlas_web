// Places and machines from the past, rebuilt: the Great Pyramid going up, a street plan 4,500 years old, and the engine
// that drove the Industrial Revolution.
import * as THREE from 'three';
import {
  clamp,
  clay,
  crate,
  curve,
  dice,
  film,
  halo,
  lamp,
  mix,
  pipe,
  ramp,
  solid,
  stream,
  taper,
  tissue,
  type Builder,
  type V3,
} from '../kit';
import { hills, land, rough, trees } from './terrain';

const box = (w: number, h: number, d: number, material: THREE.Material, at: V3) => solid(new THREE.BoxGeometry(w, h, d), material, at);

export const greatPyramid: Builder = () => {
  const root = new THREE.Group(),
    roll = dice(26);
  // 1 unit is 33 m: 146.6 m tall, 230.3 m along each side, chambers at their surveyed heights.
  const u = 0.03,
    H = 146.6 * u,
    B = 230.3 * u,
    y0 = -1.9;
  // North is to the left, so the Nile lies behind, to the east.
  const nileAt = (x: number) => -5.5 + 0.35 * Math.sin(x * 0.5 + 1);
  root.add(
    land({
      x: [-8.2, 8.2],
      z: [-7.4, 5.2],
      base: y0 - 0.9,
      cells: 130,
      strata: ['#d2a869', '#b98f57', '#9a7447'],
      height: (x, z) => {
        const bank = Math.abs(z - nileAt(x));
        const dunes = 0.12 * rough(x * 0.7, z * 0.7) + 0.05 * Math.sin(x * 3 + z * 1.4 + hills(x, z) * 2);
        return y0 + mix(dunes, 0, 1 - ramp(Math.max(Math.abs(x), Math.abs(z)), B / 2, B / 2 + 1.3)) - 0.32 * (1 - ramp(bank, 0.45, 0.85)) - 0.08 * (1 - ramp(bank, 0.8, 1.7));
      },
      color: (x, z) => {
        const bank = Math.abs(z - nileAt(x));
        return new THREE.Color('#5f9a45').lerp(new THREE.Color('#e3bd7c'), ramp(bank + 0.2 * hills(x * 2, z * 2), 1.0, 1.55));
      },
    }),
  );
  const nile = solid(new THREE.PlaneGeometry(16.3, 1.9, 40, 6).rotateX(-Math.PI / 2), tissue('#2f86b8', { rough: 0.12, coat: 1, mottle: 0.25, grain: 0.9 }), [0, y0 - 0.14, -5.5], false);
  root.add(nile);
  // The blocks, course by course: only the outside of each course is made; a solid core fills the middle.
  const courses = 34,
    rise = H / courses;
  const places: { at: V3; turn: number; w: number }[] = [],
    upTo: number[] = [];
  for (let k = 0; k < courses; k++) {
    const half = (B / 2) * (1 - (k + 0.5) / courses),
      count = Math.max(1, Math.round((half * 2) / 0.27)),
      w = (half * 2) / count;
    for (let s = 0; s < 4; s++)
      for (let i = 0; i < count; i++) {
        const along = -half + (i + 0.5) * w,
          out = half - 0.1;
        const [x, z] = [[along, out], [out, -along], [-along, -out], [-out, along]][s];
        places.push({ at: [x, y0 + (k + 0.5) * rise, z], turn: s % 2 ? Math.PI / 2 : 0, w });
      }
    upTo.push(places.length);
  }
  const stone = clay('#ecd6a4', { grain: 2.2, mottle: 0.4, bump: 0.12, cut: '#d3b27a' });
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, rise * 0.95, 0.24), stone, places.length);
  blocks.castShadow = blocks.receiveShadow = true;
  blocks.frustumCulled = false;
  const d = new THREE.Object3D(),
    tone = new THREE.Color();
  places.forEach((p, i) => {
    d.position.set(...p.at);
    d.rotation.y = p.turn;
    d.scale.set(p.w * 0.955, 1, 1);
    d.updateMatrix();
    blocks.setMatrixAt(i, d.matrix);
    blocks.setColorAt(i, tone.setScalar(0.84 + roll() * 0.18));
  });
  // The core: a square block whose flat top rises with the work, always just inside the blocks.
  const coreShape = new THREE.BoxGeometry(1, 1, 1);
  const coreTop = Array.from({ length: coreShape.attributes.position.count }, (_, i) => coreShape.attributes.position.getY(i) > 0),
    coreAt = coreShape.attributes.position.clone();
  let coreLevel = -1;
  const fill = (level: number) => {
    if (coreLevel === level) return;
    coreLevel = level;
    const [low, high] = [B / 2 - 0.34, Math.max(0, (B / 2) * (1 - level) - 0.34)];
    const at = coreShape.attributes.position;
    for (let i = 0; i < at.count; i++) {
      const r = 2 * (coreTop[i] ? high : low);
      at.setXYZ(i, coreAt.getX(i) * r, coreTop[i] ? Math.min(H * level, H - 0.24) - 0.02 : 0, coreAt.getZ(i) * r);
    }
    at.needsUpdate = true;
    coreShape.computeVertexNormals();
    coreShape.computeBoundingSphere();
  };
  fill(1);
  const core = solid(coreShape, clay('#c79f63', { grain: 2.6, mottle: 0.5, cut: '#cfa768' }), [0, y0, 0]);
  const pyramid = new THREE.Group();
  pyramid.add(blocks, core);
  root.add(pyramid);
  // Rooms and passages, in the plane that runs north–south through the middle.
  const m = (x: number, y: number, z = 0): V3 => [x * u, y0 + y * u, z];
  const passage = (pts: V3[], r: number, color: string) => pipe(curve(pts, false, 0.02), r, lamp(color, { glow: 0.55 }), 50, 8);
  const king = new THREE.Group(),
    gallery = new THREE.Group(),
    tunnels = new THREE.Group();
  king.add(box(10.5 * u * 1.5, 5.8 * u * 1.5, 0.3, lamp('#ff8a4c', { glow: 0.75 }), m(11, 46.5)));
  for (let i = 0; i < 4; i++) king.add(box(10.5 * u * 1.5, 0.03, 0.28, lamp('#ffb98a', { glow: 0.5 }), m(11, 53 + i * 3)));
  king.add(halo('#ff9a5c', 1.5, 0.5));
  king.children.at(-1)!.position.set(...m(11, 46.5, 0.2));
  gallery.add(
    solid(
      new THREE.ExtrudeGeometry(new THREE.Shape([[-38, 21.5], [0.5, 42.6], [0.5, 51.5], [-38, 30.2]].map(([x, y]) => new THREE.Vector2(x * u, y * u))), { depth: 0.1, bevelEnabled: false }),
      lamp('#ffd43b', { glow: 0.6 }),
      [0, y0, -0.05],
    ),
  );
  tunnels.add(
    passage([m(-101, 17), m(-78, 6), m(-20, -20), m(0, -29)], 0.03, '#7fc4ff'),
    passage([m(-78, 6), m(-58, 12), m(-38, 22)], 0.03, '#7fc4ff'),
    passage([m(-38, 22), m(-16, 21.6), m(-1, 21.4)], 0.03, '#7fc4ff'),
    box(0.22, 0.22, 0.24, lamp('#9fd3ff', { glow: 0.5 }), m(0, 23.5)),
  );
  root.add(king, gallery, tunnels);
  // A ramp to the working level, and gangs hauling stones up it.
  const ramps = new THREE.Group();
  const wedge = solid(
    new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(4.2, 0), new THREE.Vector2(0, 1)]), { depth: 1.1, bevelEnabled: false }),
    clay('#c98f55', { grain: 2.4, mottle: 0.6, bump: 0.25 }),
    [B / 2 - 0.3, y0, 0.9],
  );
  ramps.add(wedge);
  root.add(ramps);
  const crew = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.035, 0.09, 4, 10), clay('#7b4a2c'), 60),
    loads = new THREE.InstancedMesh(new THREE.BoxGeometry(0.26, 0.15, 0.2), clay('#f0dcae', { mottle: 0.3 }), 10);
  crew.frustumCulled = loads.frustumCulled = false;
  crew.castShadow = loads.castShadow = true;
  ramps.add(crew, loads);
  // The workers' village, palms and boats.
  const village = new THREE.Group(),
    mud = clay('#c08a58', { grain: 4, mottle: 0.4 });
  for (let i = 0; i < 17; i++) {
    const [x, z] = [5.1 + (i % 5) * 0.55 + roll() * 0.12, -3.4 + Math.floor(i / 5) * 0.55 + roll() * 0.1],
      tallness = 0.18 + roll() * 0.12;
    village.add(box(0.38, tallness, 0.36, mud, [x, y0 + tallness / 2 + 0.03, z]));
    if (i % 3 === 0) village.add(box(0.14, 0.02, 0.34, clay('#f1e3c0'), [x + 0.25, y0 + 0.2, z]));
  }
  root.add(village);
  root.add(
    trees(
      Array.from({ length: 46 }, () => {
        const x = -7.9 + roll() * 15.8,
          s = roll() < 0.5 ? -1 : 1;
        return { at: [x, y0 - 0.02, nileAt(x) + s * (0.95 + roll() * 0.45)] as V3, size: 0.65 + roll() * 0.5 };
      }).filter((t) => t.at[2] > -7.2),
      '#4a8a3c',
    ),
  );
  const boats = [0, 1, 2].map((i) => {
    const g = new THREE.Group();
    const hull = solid(taper([[-0.42, 0.16, 0, 0.02], [-0.2, 0.02, 0, 0.09], [0.2, 0.02, 0, 0.09], [0.42, 0.16, 0, 0.02]], 24, 10), clay('#8a5a35'));
    const sail = solid(new THREE.PlaneGeometry(0.42, 0.5, 8, 1), clay('#f6ecd2', { side: THREE.DoubleSide }), [0, 0.42, 0]);
    g.add(hull, sail, solid(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 8), clay('#6b4527'), [0, 0.36, 0]));
    if (i !== 1) g.add(box(0.16, 0.1, 0.12, clay('#f0dcae'), [0.2, 0.12, 0]));
    root.add(g);
    return g;
  });
  const p = new THREE.Matrix4();
  let shown = 100;
  return {
    root,
    parts: [
      { id: 'pyramid', objects: [pyramid], anchor: [-1.6, y0 + H * 0.52, 1.5] },
      { id: 'kings-chamber', objects: [king], anchor: m(11, 47, 0.2), quiet: true },
      { id: 'grand-gallery', objects: [gallery], anchor: m(-18, 37, 0.1), quiet: true },
      { id: 'ramp', objects: [ramps], anchor: [B / 2 + 1.2, y0 + 0.6, 1.4] },
      { id: 'nile', objects: [nile], anchor: [-4.8, y0 - 0.1, -5.6] },
      { id: 'workers', objects: [village], anchor: [6.2, y0 + 0.25, -2.6] },
    ],
    view: [2.6, 4.6, 16.6],
    target: [0.1, -0.35, -0.6],
    ghost: true,
    sway: 0.26,
    cut: { normal: [0, 0, -1], from: B / 2 + 0.1, to: 0, skip: ['kings-chamber', 'grand-gallery', 'ramp', 'nile', 'workers'] },
    frame: ({ dt, t, v, still }) => {
      const want = v.built ?? 100;
      shown = still ? want : mix(shown, want, Math.min(1, dt * 3));
      const done = clamp(shown / 100) * courses,
        k = Math.min(courses - 1, Math.floor(done));
      const before = k ? upTo[k - 1] : 0;
      blocks.count = shown >= 99.8 ? places.length : Math.floor(before + (upTo[k] - before) * (done - k));
      const level = Math.max(0.0001, Math.min(1, done / courses));
      fill(level);
      const inside = (v.inside ?? 0) > 0.6;
      tunnels.visible = inside && shown > 40;
      if (!inside) king.visible = gallery.visible = false;
      // The ramp grows with the pyramid, up to a third of its height, and is cleared away at the end.
      const lift = Math.max(0.1, Math.min(0.34 * H, level * H)) * (1 - 0.72 * ramp(shown, 97, 100));
      wedge.scale.y = lift;
      const slopeAt = (s: number): V3 => [B / 2 - 0.3 + 4.2 * (1 - s), y0 + lift * s, 1.45];
      for (let i = 0; i < 10; i++) {
        const s = (i / 10 + t * 0.022) % 1,
          [x, y, z] = slopeAt(s),
          row = i % 2 ? 0.24 : -0.24;
        const size = ramp(s, 0, 0.05) * (1 - ramp(s, 0.95, 1)) + 0.0001;
        loads.setMatrixAt(i, p.makeRotationZ(-Math.atan2(lift, 4.2)).scale(new THREE.Vector3(size, size, size)).setPosition(x, y + 0.09, z + row));
        for (let q = 0; q < 6; q++)
          crew.setMatrixAt(i * 6 + q, p.makeScale(size, size, size).setPosition(x - 0.24 - Math.floor(q / 2) * 0.13, y + 0.1 + lift * 0.05 + 0.012 * Math.abs(Math.sin(t * 5 + q)), z + row + (q % 2 ? 0.07 : -0.07)));
      }
      crew.instanceMatrix.needsUpdate = loads.instanceMatrix.needsUpdate = true;
      boats.forEach((b, i) => {
        const x = ((t * 0.16 + i * 5.2) % 15) - 7.5;
        b.position.set(x, y0 - 0.1 + 0.015 * Math.sin(t * 1.6 + i), nileAt(x) + (i - 1) * 0.28);
        b.rotation.x = 0.04 * Math.sin(t * 1.3 + i);
      });
    },
    readings: (v) => {
      const k = clamp((v.built ?? 100) / 100);
      return [
        { label: 'Height', value: (146.6 * k).toFixed(0) + ' m' },
        // The share of the volume below a level of a pyramid.
        { label: 'Stone in place', value: (100 * (1 - (1 - k) ** 3)).toFixed(0) + '% of about 2.3 million blocks' },
        { label: 'Time', value: 'about 20 years of work' },
      ];
    },
  };
};

export const indusCity: Builder = () => {
  const root = new THREE.Group(),
    roll = dice(41);
  const y0 = -1.2;
  root.add(
    land({
      x: [-7, 7],
      z: [-4.6, 4.6],
      base: y0 - 0.8,
      cells: 110,
      strata: ['#b98d5a', '#a07748', '#846039'],
      height: (x, z) => y0 + 0.05 * rough(x, z) - 0.4 * (1 - ramp(Math.abs(z + 4.1 + 0.2 * Math.sin(x)), 0.2, 0.75)) * 1,
      color: (x, z) => new THREE.Color('#79a552').lerp(new THREE.Color('#d9b078'), ramp(z + 0.25 * hills(x * 2, z), -3.4, -2.6)),
    }),
  );
  root.add(solid(new THREE.PlaneGeometry(13.95, 1.0, 30, 4).rotateX(-Math.PI / 2), tissue('#3f97c0', { rough: 0.15, coat: 1, mottle: 0.25 }), [0, y0 - 0.12, -4.1], false));
  const brick = clay('#c46f42', { grain: 2.4, mottle: 0.3 }),
    pale = clay('#dd9562', { grain: 2.4, mottle: 0.3 }),
    roof = clay('#ecc89a', { grain: 2.4, mottle: 0.25 }),
    dark = clay('#4a2c1e'),
    paving = clay('#d8b487', { grain: 3, mottle: 0.35 });
  type Brick = { w: number; h: number; d: number; at: V3; from: V3; when: number };
  const heaps = new Map<THREE.Material, Brick[]>();
  /** Buildings go up in order from the citadel outwards. */
  const lay = (from: V3, w: number, h: number, d: number, material: THREE.Material, at: V3) => {
    if (!heaps.has(material)) heaps.set(material, []);
    heaps.get(material)!.push({ w, h, d, at, from, when: clamp(Math.hypot(from[0] + 4.4, from[2]) / 11.5) * 0.8 + 0.02 });
  };
  // The citadel: a high platform in the west with the Great Bath and the store house.
  const citadel = new THREE.Group();
  citadel.add(box(3.3, 0.62, 5.0, brick, [-4.8, y0 + 0.31, 0.4]), box(3.12, 0.05, 4.8, paving, [-4.8, y0 + 0.64, 0.4]));
  for (let i = 0; i < 6; i++) citadel.add(box(0.72, 0.105, 0.17, pale, [-3.05 + i * 0.1, y0 + 0.57 - i * 0.105, 1.7]).rotateY(Math.PI / 2));
  const hall = new THREE.Group();
  for (let x = 0; x < 4; x++) for (let z = 0; z < 3; z++) hall.add(box(0.34, 0.34, 0.3, pale, [-5.5 + x * 0.46, y0 + 0.83, 1.75 + z * 0.42]));
  citadel.add(hall);
  root.add(citadel);
  const bath = new THREE.Group(),
    top = y0 + 0.66,
    [bx, bz] = [-4.8, -0.75];
  const [pw, pd] = [1.0, 1.55];
  // Walls round a sunken pool, with steps at both ends and a row of pillars.
  bath.add(box(pw + 0.9, 0.05, 0.42, pale, [bx, top + 0.1, bz - pd / 2 - 0.24]), box(pw + 0.9, 0.05, 0.42, pale, [bx, top + 0.1, bz + pd / 2 + 0.24]));
  bath.add(box(0.42, 0.05, pd, pale, [bx - pw / 2 - 0.23, top + 0.1, bz]), box(0.42, 0.05, pd, pale, [bx + pw / 2 + 0.23, top + 0.1, bz]));
  bath.add(box(pw, 0.04, pd, dark, [bx, top - 0.02, bz]));
  const water = box(pw, 0.05, pd, tissue('#35b2dd', { rough: 0.08, coat: 1, mottle: 0.2, grain: 3 }), [bx, top + 0.05, bz]);
  bath.add(water);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) bath.add(box(pw * 0.7, 0.03, 0.09, paving, [bx, top + 0.1 - i * 0.02, bz + s * (pd / 2 - 0.05 - i * 0.09)]));
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) bath.add(box(0.085, 0.4, 0.085, brick, [bx + s * (pw / 2 + 0.34), top + 0.3, bz - pd / 2 + (i * pd) / 5]));
  for (const s of [-1, 1]) bath.add(box(0.2, 0.05, pd + 0.6, roof, [bx + s * (pw / 2 + 0.36), top + 0.52, bz]));
  root.add(bath);
  // The lower town: blocks of houses between straight streets.
  const houses = new THREE.Group(),
    streets = new THREE.Group(),
    drains = new THREE.Group(),
    wells = new THREE.Group();
  const cols = [-1.95, -0.15, 1.65, 3.45, 5.25],
    rows = [-1.95, -0.35, 1.25, 2.85],
    [cw, rd] = [1.32, 1.14];
  streets.add(box(9.4, 0.04, 6.9, paving, [1.75, y0 + 0.055, 0.5]));
  const flows: ReturnType<typeof stream>[] = [];
  const covers = crate();
  const channel = (a: V3, b: V3, seed: number) => {
    const long = Math.hypot(b[0] - a[0], b[2] - a[2]),
      mid: V3 = [(a[0] + b[0]) / 2, y0 + 0.085, (a[2] + b[2]) / 2],
      across = Math.abs(b[0] - a[0]) > 0.1;
    covers.box(across ? long : 0.1, 0.03, across ? 0.1 : long, dark, mid);
    // Brick covers, with gaps where the water shows.
    const n = Math.floor(long / 0.3);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      covers.box(across ? 0.17 : 0.14, 0.03, across ? 0.14 : 0.17, pale, [mix(a[0], b[0], k), y0 + 0.11, mix(a[2], b[2], k)]);
    }
    const s = stream(curve([[a[0], y0 + 0.13, a[2]], mid.with(1, y0 + 0.13) as unknown as V3, [b[0], y0 + 0.13, b[2]]]), { count: Math.round(long * 5), color: '#58c4ff', size: 0.13, seed });
    drains.add(s.object);
    flows.push(s);
  };
  for (let i = 0; i < cols.length - 1; i++) channel([(cols[i] + cols[i + 1]) / 2, 0, -2.75], [(cols[i] + cols[i + 1]) / 2, 0, 3.7], i + 1);
  for (let i = 0; i < rows.length - 1; i++) channel([-2.75, 0, (rows[i] + rows[i + 1]) / 2], [6.1, 0, (rows[i] + rows[i + 1]) / 2], i + 11);
  covers.pack(drains);
  for (const x of cols)
    for (const z of rows) {
      // Each block holds houses built round a courtyard.
      const wellHere = roll() < 0.4;
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const [hx, hz] = [x + (i - 1) * (cw / 3), z + (j - 1) * (rd / 3)];
          if (i === 1 && j === 1) {
            if (wellHere) {
              const w = new THREE.Group();
              w.add(
                solid(new THREE.CylinderGeometry(0.13, 0.13, 0.16, 28, 1, true), clay('#b35f38', { side: THREE.DoubleSide, grain: 9, mottle: 0.4 }), [hx, y0 + 0.14, hz]),
                solid(new THREE.TorusGeometry(0.13, 0.025, 8, 28).rotateX(Math.PI / 2), pale, [hx, y0 + 0.22, hz]),
                solid(new THREE.CircleGeometry(0.12, 24).rotateX(-Math.PI / 2), tissue('#2f9bc9', { rough: 0.1 }), [hx, y0 + 0.12, hz]),
              );
              wells.add(w);
            }
            continue;
          }
          const h = 0.26 + Math.floor(roll() * 2.4) * 0.17,
            from: V3 = [hx, y0 + 0.07, hz];
          lay(from, cw / 3 - 0.02, h, rd / 3 - 0.02, roll() < 0.5 ? brick : pale, [0, h / 2, 0]);
          lay(from, cw / 3 - 0.09, 0.025, rd / 3 - 0.09, roof, [0, h + 0.004, 0]);
          // Doors open on the side lanes, away from the main street.
          if (j !== 1 && i !== 1) lay(from, 0.075, 0.15, 0.012, dark, [0, 0.075, (j === 0 ? -1 : 1) * (rd / 6 - 0.005)]);
          if (roll() < 0.22) lay(from, 0.13, 0.1, 0.13, brick, [0.08, h + 0.05, 0]);
        }
    }
  const walls = [...heaps].map(([material, bricks]) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, bricks.length);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    houses.add(mesh);
    return { mesh, bricks };
  });
  let built = -1;
  /** Each house rises from its own ground. */
  const build = (k: number) => {
    if (Math.abs(k - built) < 0.0005) return;
    built = k;
    for (const { mesh, bricks } of walls) {
      bricks.forEach((b, i) => {
        const up = Math.max(0.001, ramp(k, b.when, b.when + 0.16));
        mesh.setMatrixAt(i, m.makeScale(b.w, b.h * up, b.d).setPosition(b.from[0] + b.at[0], b.from[1] + b.at[1] * up, b.from[2] + b.at[2]));
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
  };
  const m = new THREE.Matrix4();
  build(1);
  for (const { mesh } of walls) mesh.computeBoundingBox();
  root.add(streets, drains, houses, wells);
  // People and bullock carts in the streets.
  const folk = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.026, 0.07, 4, 8), clay('#f3e6cf'), 46);
  const tints = ['#f3e6cf', '#c94f4f', '#e0a13a', '#4f7fc9', '#6fa35a'];
  const walkers = Array.from({ length: 46 }, (_, i) => {
    folk.setColorAt(i, new THREE.Color(tints[i % 5]));
    const down = roll() < 0.5,
      lane = Math.floor(roll() * (down ? cols.length - 1 : rows.length - 1));
    return { down, line: down ? (cols[lane] + cols[lane + 1]) / 2 : (rows[lane] + rows[lane + 1]) / 2, off: (roll() < 0.5 ? -1 : 1) * 0.14, at: roll(), pace: (roll() < 0.5 ? -1 : 1) * (0.012 + roll() * 0.012) };
  });
  folk.frustumCulled = false;
  folk.castShadow = true;
  root.add(folk);
  root.add(
    trees(
      Array.from({ length: 40 }, () => ({ at: [-6.7 + roll() * 13.4, y0 + 0.02, -3.3 + roll() * 0.5] as V3, size: 0.65 + roll() * 0.5 })),
      '#5c9440',
    ),
  );
  let shown = 100;
  return {
    root,
    parts: [
      { id: 'great-bath', objects: [bath], anchor: [bx, top + 0.1, bz] },
      { id: 'citadel', objects: [citadel], anchor: [-6.2, y0 + 0.6, 2.6] },
      { id: 'houses', objects: [houses], anchor: [3.6, y0 + 0.6, 1.3] },
      { id: 'streets', objects: [streets], anchor: [(cols[2] + cols[3]) / 2, y0 + 0.1, 3.5] },
      { id: 'drains', objects: [drains], anchor: [(cols[1] + cols[2]) / 2, y0 + 0.12, 2.0] },
      { id: 'wells', objects: [wells], anchor: wells.children.length ? (() => { const c = new THREE.Box3().setFromObject(wells.children.at(-1)!).getCenter(new THREE.Vector3()); return [c.x, c.y + 0.1, c.z] as V3; })() : undefined },
    ],
    view: [1.2, 8.2, 12.6],
    target: [0.1, -1.1, 0.35],
    sway: 0.24,
    frame: ({ dt, t, v, still }) => {
      const want = v.grow ?? 100;
      shown = still ? want : mix(shown, want, Math.min(1, dt * 3));
      const k = shown / 100;
      build(k);
      for (const s of flows) s.run(t * 0.05, ramp(k, 0.3, 0.6));
      walkers.forEach((w, i) => {
        const u = (((w.at + t * w.pace) % 1) + 1) % 1,
          along = w.down ? mix(-2.7, 3.7, u) : mix(-2.7, 6.0, u),
          s = ramp(k, 0.5, 0.8) + 0.0001;
        m.makeScale(s, s, s).setPosition(w.down ? w.line + w.off : along, y0 + 0.14 + 0.008 * Math.abs(Math.sin(t * 7 + i)), w.down ? along : w.line + w.off);
        folk.setMatrixAt(i, m);
      });
      folk.instanceMatrix.needsUpdate = true;
    },
    readings: () => [
      { label: 'When', value: 'about 2600–1900 BCE' },
      { label: 'People', value: 'perhaps 40,000' },
      { label: 'Reconstruction', value: 'layout simplified from the excavated plan' },
    ],
  };
};

export const steamEngine: Builder = () => {
  const root = new THREE.Group();
  const y0 = -2.1;
  const iron = clay('#454c5c', { metal: 0.6, rough: 0.42, coat: 0.3 }),
    brass = clay('#d9a441', { metal: 0.85, rough: 0.25 });
  root.add(box(11.4, 0.28, 3.4, clay('#8a5a45', { grain: 5, mottle: 0.4, bump: 0.12 }), [0.2, y0 - 0.14, 0]));
  // The boiler, its front cut away to show the water and the steam above it.
  const boiler = new THREE.Group();
  const shell = new THREE.CylinderGeometry(1.05, 1.05, 2.7, 64, 1, true, Math.PI * 0.62, Math.PI * 1.52).rotateZ(Math.PI / 2);
  boiler.add(solid(shell, tissue('#3f7fd0', { coat: 0.6, mottle: 0.05, side: THREE.DoubleSide, bump: 0 }), [-3.75, 0.45, 0]));
  for (const x of [-5.1, -2.4]) boiler.add(solid(new THREE.CylinderGeometry(1.05, 1.05, 0.08, 64).rotateZ(Math.PI / 2), tissue('#3a70b8', { mottle: 0.05 }), [x, 0.45, 0]));
  for (const x of [-4.75, -3.75, -2.75]) boiler.add(solid(new THREE.TorusGeometry(1.07, 0.045, 10, 64).rotateY(Math.PI / 2), brass, [x, 0.45, 0]));
  const waterShape = new THREE.CylinderGeometry(0.97, 0.97, 2.6, 48, 1, false, Math.PI * 0.5, Math.PI).rotateZ(Math.PI / 2);
  const water = solid(waterShape, tissue('#4fb6f2', { opacity: 0.72, rough: 0.1, coat: 1, mottle: 0.2, side: THREE.DoubleSide }), [-3.75, 0.5, 0], false);
  // Turned so that its flat side is up.
  water.rotation.x = 0;
  boiler.add(water, box(2.6, 0.02, 1.9, tissue('#7fd0ff', { opacity: 0.75, rough: 0.08, coat: 1 }), [-3.75, 0.5, 0]));
  const bubbles = Array.from({ length: 5 }, (_, i) =>
    stream(curve([[-4.7 + i * 0.48, -0.45, 0.35], [-4.66 + i * 0.48, 0, 0.45], [-4.7 + i * 0.48, 0.46, 0.4]]), { count: 7, color: '#e9f8ff', size: 0.14, spread: 0.07, seed: i + 1 }),
  );
  boiler.add(...bubbles.map((b) => b.object));
  // The firebox below it, and a chimney.
  const firebox = new THREE.Group(),
    bricks = clay('#b2543a', { grain: 7, mottle: 0.5, bump: 0.15 });
  firebox.add(box(3.0, 0.14, 2.1, bricks, [-3.75, y0 + 0.07, 0]), box(3.0, 1.35, 0.2, bricks, [-3.75, y0 + 0.75, -0.95]));
  for (const x of [-5.15, -2.35]) firebox.add(box(0.2, 1.35, 2.1, bricks, [x, y0 + 0.75, 0]));
  const roll = dice(6);
  const coal = lamp('#ff4d12', { glow: 0.9, grain: 8, mottle: 1.2, flat: true });
  for (let i = 0; i < 46; i++) {
    const c = solid(new THREE.IcosahedronGeometry(0.11 + roll() * 0.08, 0), roll() < 0.35 ? clay('#241f22', { flat: true }) : coal, [-4.85 + roll() * 2.2, y0 + 0.24 + roll() * 0.14, -0.7 + roll() * 1.5]);
    c.rotation.set(roll() * 3, roll() * 3, 0);
    firebox.add(c);
  }
  const flames = Array.from({ length: 13 }, (_, i) => {
    const f = solid(new THREE.ConeGeometry(0.17, 0.85, 14, 4), lamp(['#ff8a1f', '#ffc23b', '#ff5a14'][i % 3], { glow: 1.3, opacity: 0.85 }), [-4.8 + (i / 12) * 2.1, y0 + 0.7, -0.45 + (i % 3) * 0.42], false);
    firebox.add(f);
    return f;
  });
  const fireGlow = halo('#ff7a2e', 3.4, 0.5);
  fireGlow.position.set(-3.75, y0 + 0.7, 0.4);
  firebox.add(fireGlow);
  const chimney = solid(taper([[-5.55, y0, -0.7, 0.34], [-5.55, 0.8, -0.7, 0.26], [-5.55, 2.75, -0.7, 0.21], [-5.55, 2.95, -0.7, 0.29]], 40, 28), iron);
  root.add(boiler, firebox, chimney);
  const smoke = stream(curve([[-5.55, 3, -0.7], [-5.4, 3.6, -0.7], [-4.9, 4.2, -0.8]]), { count: 16, color: '#8b93a3', size: 0.7, soft: true, spread: 0.12, opacity: 0.35 });
  root.add(smoke.object);
  // The cylinder, cut open in front.
  const [cy, x0, x1] = [-0.65, 0.0, 2.0];
  const cylinder = new THREE.Group();
  cylinder.add(solid(new THREE.CylinderGeometry(0.62, 0.62, x1 - x0, 56, 1, true, Math.PI * 0.72, Math.PI * 1.3).rotateZ(Math.PI / 2), tissue('#e2574c', { side: THREE.DoubleSide, mottle: 0.05, bump: 0, coat: 0.6 }), [(x0 + x1) / 2, cy, 0]));
  for (const x of [x0, x1]) cylinder.add(solid(new THREE.CylinderGeometry(0.72, 0.72, 0.12, 56).rotateZ(Math.PI / 2), tissue('#c9453b', { mottle: 0.05, coat: 0.6 }), [x, cy, 0]));
  cylinder.add(box(1.5, 0.34, 0.6, tissue('#c9453b', { mottle: 0.05 }), [1, cy + 0.78, -0.12]), box(2.3, 0.75, 0.9, iron, [1, y0 + 0.37, 0]));
  root.add(cylinder);
  const piston = new THREE.Group();
  piston.add(solid(new THREE.CylinderGeometry(0.56, 0.56, 0.24, 48).rotateZ(Math.PI / 2), tissue('#40c057', { mottle: 0.03, coat: 0.7 })));
  for (const x of [-0.06, 0.06]) piston.add(solid(new THREE.TorusGeometry(0.565, 0.018, 8, 48).rotateY(Math.PI / 2), brass, [x, 0, 0]));
  const rodLong = 2.05;
  piston.add(solid(new THREE.CylinderGeometry(0.075, 0.075, rodLong, 24).rotateZ(Math.PI / 2), clay('#dfe5ee', { metal: 0.9, rough: 0.18 }), [rodLong / 2 + 0.1, 0, 0]));
  const cross = box(0.26, 0.3, 0.34, tissue('#40c057', { mottle: 0.03 }), [rodLong + 0.15, 0, 0]);
  piston.add(cross);
  root.add(piston);
  for (const y of [0.22, -0.22]) root.add(box(1.7, 0.06, 0.3, iron, [3.0, cy + y, 0]));
  root.add(box(0.12, 1.2, 0.3, iron, [3.75, y0 + 0.6, 0]));
  // The flywheel and its crank.
  const crank = 0.68,
    link = 2.05,
    wx = 5.0;
  const wheel = new THREE.Group();
  wheel.position.set(wx, cy, -0.55);
  const purple = tissue('#7c6cf0', { mottle: 0.04, coat: 0.7 });
  wheel.add(solid(new THREE.TorusGeometry(1.38, 0.15, 20, 96), purple), solid(new THREE.CylinderGeometry(0.22, 0.22, 0.4, 32).rotateX(Math.PI / 2), purple));
  for (let i = 0; i < 6; i++) {
    const s = solid(new THREE.CylinderGeometry(0.06, 0.08, 1.3, 14), purple);
    s.position.set(Math.cos((i * Math.PI) / 3) * 0.72, Math.sin((i * Math.PI) / 3) * 0.72, 0);
    s.rotation.z = (i * Math.PI) / 3 - Math.PI / 2;
    wheel.add(s);
  }
  root.add(wheel);
  const arm = new THREE.Group();
  arm.position.set(wx, cy, 0);
  arm.add(box(crank + 0.24, 0.2, 0.12, iron, [crank / 2, 0, -0.14]), solid(new THREE.CylinderGeometry(0.09, 0.09, 0.34, 20).rotateX(Math.PI / 2), brass, [crank, 0, 0]), solid(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 20).rotateX(Math.PI / 2), iron, [0, 0, -0.4]));
  root.add(arm);
  root.add(box(0.36, 1.25, 0.25, iron, [wx, y0 + 0.72, -1.0]));
  const rod = new THREE.Group();
  rod.add(box(link, 0.13, 0.1, tissue('#ffc93c', { mottle: 0.03, coat: 0.7 }), [link / 2, 0, 0]));
  for (const x of [0, link]) rod.add(solid(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 28).rotateX(Math.PI / 2), tissue('#ffc93c', { mottle: 0.03 }), [x, 0, 0]));
  root.add(rod);
  // Steam: along the pipe, into one side of the cylinder, then the other, and out in puffs.
  const steam = new THREE.Group();
  const main = curve([[-3.3, 1.45, 0], [-3.3, 2.15, 0], [-2.6, 2.4, 0], [-0.2, 2.4, 0], [0.75, 2.2, 0], [1, 1.4, 0], [1, cy + 1, 0]]);
  root.add(pipe(main, 0.13, film('#ffe9b0', 0.24, { rim: 0.6 }), 120, 20));
  const feed = stream(main, { count: 60, color: '#fff3c9', size: 0.24, soft: true, spread: 0.05, seed: 3 });
  const above = stream(curve([[-4.9, 0.95, 0.2], [-4, 1.15, 0.3], [-3.3, 1.45, 0]]), { count: 26, color: '#fff3c9', size: 0.36, soft: true, spread: 0.18, seed: 4 });
  const fillLook = () => lamp('#ffd98a', { opacity: 0.5, glow: 0.5, side: THREE.DoubleSide });
  const [pushLeft, pushRight] = [0, 1].map(() => solid(new THREE.CylinderGeometry(0.54, 0.54, 1, 40).rotateZ(Math.PI / 2), fillLook(), [0, cy, 0], false));
  const puffs = stream(curve([[1, cy + 1, -0.3], [1.5, 1.4, -0.5], [1.75, 2.6, -0.5], [2.4, 3.7, -0.6]]), { count: 22, color: '#ffffff', size: 0.62, soft: true, spread: 0.12, opacity: 0.45, seed: 6 });
  steam.add(feed.object, above.object, pushLeft, pushRight, puffs.object);
  root.add(steam);
  let angle = 0.6,
    push = 0.45;
  return {
    root,
    parts: [
      { id: 'firebox', objects: [firebox], anchor: [-3.4, y0 + 0.7, 0.9] },
      { id: 'boiler', objects: [boiler], anchor: [-4.4, 0.8, 0.8] },
      { id: 'cylinder', objects: [cylinder], anchor: [0.35, cy + 0.6, 0.2] },
      { id: 'piston', objects: [piston], anchor: () => piston.localToWorld(new THREE.Vector3(0, 0.2, 0.5)) },
      { id: 'connecting-rod', objects: [rod], anchor: () => rod.localToWorld(new THREE.Vector3(link * 0.55, 0, 0.05)) },
      { id: 'flywheel', objects: [wheel], anchor: [wx + 0.9, cy + 1.05, -0.55] },
      { id: 'steam', objects: [steam], anchor: [-1.2, 2.42, 0.1] },
    ],
    view: [1.2, 2.6, 17],
    target: [0.1, 0.25, 0],
    sway: 0.18,
    floor: y0 - 0.29,
    frame: ({ dt, t, v, still }) => {
      const want = clamp((v.pressure ?? 45) / 100);
      push = still ? want : mix(push, want, Math.min(1, dt * 1.4));
      const speed = push < 0.08 ? 0 : 0.9 + 6.2 * push;
      angle += dt * speed;
      const a = still ? 0.9 : angle;
      // The wheel turns clockwise: the piston follows from the length of the rod.
      const [px, py] = [wx + Math.cos(a) * crank, cy - Math.sin(a) * crank],
        reach = Math.sqrt(link * link - (py - cy) ** 2),
        head = px - reach;
      piston.position.set(head - rodLong - 0.15, cy, 0);
      wheel.rotation.z = -a;
      arm.rotation.z = -a;
      rod.position.set(head, cy, 0.1);
      rod.rotation.z = Math.atan2(py - cy, reach);
      const face = piston.position.x,
        forward = Math.sin(a) < 0;
      const fill = (m: THREE.Mesh, from: number, to: number, on: boolean) => {
        const w = Math.max(0.02, to - from);
        m.scale.x = w;
        m.position.x = (from + to) / 2;
        (m.material as THREE.Material).userData.opacity = on ? 0.2 + 0.55 * push : 0.05;
      };
      fill(pushLeft, x0 + 0.06, face - 0.12, forward);
      fill(pushRight, face + 0.12, x1 - 0.06, !forward);
      feed.run(t * (0.05 + 0.28 * push), push * 1.1);
      above.run(t * (0.1 + 0.3 * push), push * 1.1);
      puffs.run(angle / (Math.PI * 2), speed ? 0.35 + push * 0.6 : 0);
      smoke.run(t * 0.14, 0.4 + push * 0.6);
      bubbles.forEach((b, i) => b.run(t * (0.25 + 0.8 * push) + i * 0.3, 0.2 + push));
      flames.forEach((f, i) => {
        const k = (0.35 + 0.75 * push) * (0.8 + 0.28 * Math.sin(t * 9 + i * 2.3) + 0.14 * Math.sin(t * 17 + i));
        f.scale.set(1, Math.max(0.08, k), 1);
        f.position.y = y0 + 0.3 + 0.42 * k;
      });
      (fireGlow.material as THREE.Material).userData.opacity = 0.2 + 0.5 * push;
    },
    readings: (v) => {
      const k = clamp((v.pressure ?? 45) / 100);
      return [
        { label: 'Turning at', value: k < 0.08 ? 'stopped: not enough steam' : 'about ' + Math.round(((0.9 + 6.2 * k) * 60) / (Math.PI * 2)) + ' turns a minute' },
        { label: 'Colours', value: 'heat orange, water blue, moving parts green, yellow and purple' },
      ];
    },
  };
};
