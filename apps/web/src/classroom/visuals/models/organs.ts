// The body's organs, from the Human Reference Atlas (credited in ASSETS.md), dressed in living colour and set in
// motion: the heart beats and pumps, the lungs fill, food travels, the pupil answers the light.
import * as THREE from 'three';
import {
  anatomy,
  ball,
  canvasTexture,
  clamp,
  curve,
  dice,
  film,
  halo,
  lamp,
  mix,
  organic,
  pipe,
  ramp,
  skin,
  solid,
  stream,
  tissue,
  type Builder,
  type Part,
  type SkinOptions,
  type V3,
} from '../kit';

const BLOOD = '#ff4a4f',
  SPENT = '#4f7dff';
type Atlas = Awaited<ReturnType<typeof anatomy>>;
type Looks = Record<string, [color: string, look?: SkinOptions, extra?: Partial<Part>]>;

/** The atlas's parts, each in a group the studio may move, with the living mesh inside that the model may move. */
function dress(atlas: Atlas, root: THREE.Group, looks: Looks) {
  return Object.entries(looks).map(([id, [color, look, extra]]) => {
    const mesh = solid(atlas.get(id), tissue(color, look));
    const group = new THREE.Group();
    group.add(mesh);
    root.add(group);
    return { id, mesh, group, part: { id, objects: [group], ...extra } as Part };
  });
}
/** Points inside a part's box: 0 to 1 along each side. */
const within =
  (atlas: Atlas) =>
  (id: string, x: number, y: number, z = 0.5): V3 => {
    const b = atlas.get(id).boundingBox!;
    return [mix(b.min.x, b.max.x, x), mix(b.min.y, b.max.y, y), mix(b.min.z, b.max.z, z)];
  };
/** Scales a mesh about a point of its own space. */
function swell(mesh: THREE.Object3D, about: THREE.Vector3, x: number, y = x, z = x) {
  mesh.scale.set(x, y, z);
  mesh.position.set(about.x * (1 - x), about.y * (1 - y), about.z * (1 - z));
}

export const heart: Builder = async () => {
  const a = await anatomy('heart', 5.4),
    at = within(a);
  const root = new THREE.Group();
  const pieces = dress(a, root, {
    'left-ventricle': ['#b8322f', { vein: 0.3, cut: '#d9736a' }, { out: [0.8, -0.7, 0] }],
    'right-ventricle': ['#a5383f', { vein: 0.3, cut: '#c9686b' }, { out: [-0.8, -0.35, 0.9] }],
    'left-atrium': ['#cc5650', { cut: '#e08a80' }, { out: [0.9, 0.5, -0.8] }],
    'right-atrium': ['#8d4560', { cut: '#b97389' }, { out: [-1, 0.25, 0.1] }],
    septum: ['#c75a4d', { cut: '#e39383' }, { out: false, quiet: true }],
    valves: ['#f4dcb4', { mottle: 0.12, cut: '#ffe9c4' }, { out: false, quiet: true }],
    papillary: ['#d9776a', { cut: '#eba597' }, { out: false }],
    aorta: ['#e2413c', { vein: 0, coat: 0.7, cut: '#ff8c80' }, { out: [0.2, 1, 0.1] }],
    'pulmonary-artery': ['#4a74cf', { coat: 0.7, cut: '#8fb0f5' }, { out: [0.5, 0.9, 0.9] }],
    'pulmonary-veins': ['#dd6058', { coat: 0.7, cut: '#ff9c90' }, { out: [0.5, 0.35, -1] }],
    'vena-cava': ['#3f62b8', { coat: 0.7, cut: '#7f9fe6' }, { out: [-1, 0.7, -0.3] }],
    'coronary-arteries': ['#ffb066', { mottle: 0.2 }, { out: [0, -0.2, 1] }],
  });
  // Everything squeezes towards the ring of valves, so the chambers stay joined as they beat.
  const ring = a.centre('valves');
  const blue = curve([
    at('vena-cava', 0.45, 1),
    at('vena-cava', 0.45, 0.75, 0.55),
    at('right-atrium', 0.45, 0.55),
    at('right-ventricle', 0.25, 0.42, 0.55),
    at('right-ventricle', 0.55, 0.28, 0.72),
    at('right-ventricle', 0.72, 0.62, 0.78),
    at('pulmonary-artery', 0.5, 0.25, 0.8),
    at('pulmonary-artery', 0.55, 0.75, 0.45),
    at('pulmonary-artery', 0.98, 0.72, 0.15),
  ]);
  const red = curve([
    at('pulmonary-veins', 0.98, 0.6, 0.3),
    at('left-atrium', 0.62, 0.55, 0.4),
    at('left-ventricle', 0.42, 0.78, 0.42),
    at('left-ventricle', 0.62, 0.35, 0.5),
    at('left-ventricle', 0.36, 0.62, 0.62),
    at('aorta', 0.3, 0.2, 0.75),
    at('aorta', 0.25, 0.75, 0.75),
    at('aorta', 0.55, 0.93, 0.4),
    at('aorta', 0.85, 0.55, 0.12),
  ]);
  const flow = [
    stream(blue, { count: 150, color: SPENT, size: 0.17, spread: 0.13, front: true }),
    stream(red, { count: 150, color: BLOOD, size: 0.17, spread: 0.13, front: true, seed: 3 }),
  ];
  for (const s of flow) root.add(s.object);
  const lower = new Set(['left-ventricle', 'right-ventricle', 'septum', 'papillary', 'coronary-arteries']);
  const upper = new Set(['left-atrium', 'right-atrium']);
  let beat = 0.62,
    run = 0;
  return {
    root,
    parts: pieces.map((p) => p.part),
    view: [0.6, 0.7, 11.2],
    ghost: true,
    sway: 0.32,
    spread: 1.25,
    cut: { normal: [0, 0, -1], from: 2.4, to: 0.12, skip: ['valves', 'papillary'] },
    frame: ({ dt, v, still }) => {
      const rate = v.rate ?? 72;
      beat = (beat + (dt * rate) / 60) % 1;
      const now = still ? 0.72 : beat;
      // The atria squeeze first, the ventricles follow, then everything rests and fills.
      const top = ramp(now, 0, 0.1) - ramp(now, 0.12, 0.26),
        main = ramp(now, 0.16, 0.3) - ramp(now, 0.42, 0.66);
      for (const { id, mesh } of pieces) {
        if (lower.has(id)) {
          swell(mesh, ring, 1 - 0.085 * main, 1 - 0.06 * main, 1 - 0.085 * main);
        } else if (upper.has(id)) swell(mesh, ring, 1 - 0.075 * top + 0.03 * main);
        else if (id === 'aorta' || id === 'pulmonary-artery') swell(mesh, ring, 1 + 0.018 * main);
      }
      run += dt * (rate / 72) * (0.05 + 0.24 * main + 0.1 * top);
      const seen = mix(0.55, 1, clamp(v.inside ?? 0)) * (1 - ramp(v.explode ?? 0, 0.05, 0.3));
      for (const s of flow) {
        s.run(run);
        (s.object.material as THREE.Material).opacity = seen;
      }
    },
    readings: (v) => [
      { label: 'One beat', value: (60 / (v.rate ?? 72)).toFixed(2) + ' s' },
      { label: 'Beats in a day', value: Math.round(((v.rate ?? 72) * 1440) / 1000) + ',000' },
    ],
  };
};

export const lungs: Builder = async () => {
  const a = await anatomy('lungs', 5.2);
  const root = new THREE.Group();
  const flesh = { grain: 2.6, mottle: 0.35, bump: 0.05, coat: 0.35 };
  const lobes = dress(a, root, {
    'left-upper-lobe': ['#e88f8f', flesh],
    'left-lower-lobe': ['#d97b82', flesh],
    'right-upper-lobe': ['#ea9691', flesh],
    'right-middle-lobe': ['#df858a', flesh],
    'right-lower-lobe': ['#d5757e', flesh],
  });
  const windpipe = solid(a.get('trachea'), tissue('#f2d3b0', { mottle: 0.16, coat: 0.4 })),
    rings = solid(a.get('rings'), tissue('#fff1dc', { mottle: 0.1 })),
    bronchi = solid(a.get('bronchi'), tissue('#ffcf8f', { mottle: 0.12 }));
  root.add(windpipe, rings, bronchi);
  // Air sacs: bunches of tiny bubbles where the airways end.
  const roll = dice(11),
    spots: THREE.Vector3[] = [];
  const box = a.get('bronchi').boundingBox!,
    ends = a.get('bronchi').getAttribute('position');
  const hub = box.getCenter(new THREE.Vector3()).setY(box.max.y);
  for (let tries = 0; tries < 4000 && spots.length < 26; tries++) {
    const p = new THREE.Vector3().fromBufferAttribute(ends, Math.floor(roll() * ends.count));
    if (p.distanceTo(hub) < 1.25 || spots.some((q) => q.distanceTo(p) < 0.55)) continue;
    spots.push(p);
  }
  const sacs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.085, 14, 10),
    skin('#ff9fb0', { rough: 0.25, coat: 0.8, rim: 0.5, rimColor: '#ffe0e6' }),
    spots.length * 12,
  );
  const place = new THREE.Matrix4();
  spots.forEach((p, i) => {
    for (let k = 0; k < 12; k++) {
      const d = new THREE.Vector3(roll() - 0.5, roll() - 0.5, roll() - 0.5).normalize().multiplyScalar(0.12 + roll() * 0.03);
      sacs.setMatrixAt(i * 12 + k, place.makeTranslation(p.x + d.x, p.y + d.y, p.z + d.z));
    }
  });
  root.add(sacs);
  // The diaphragm: a domed sheet of muscle right under the lungs.
  const all = new THREE.Box3();
  for (const l of lobes) all.union(l.mesh.geometry.boundingBox!);
  const wide = all.getSize(new THREE.Vector3()),
    mid = all.getCenter(new THREE.Vector3());
  const dome = new THREE.SphereGeometry(1, 72, 24, 0, Math.PI * 2, 0, Math.PI * 0.5);
  dome.scale(wide.x * 0.52, 1.1, wide.z * 0.56);
  const muscle = solid(dome, tissue('#b4483f', { grain: 2.2, mottle: 0.5, cut: '#a4443c' }));
  const muscleGroup = new THREE.Group();
  muscle.position.set(mid.x, all.min.y - 0.55, mid.z);
  muscleGroup.add(muscle);
  root.add(muscleGroup);
  // Air, in and out along both main airways.
  const t = a.get('trachea').boundingBox!,
    c = t.getCenter(new THREE.Vector3());
  const airs = [-1, 1].flatMap((side) =>
    [0, 1].map((k) => {
      const reach =
        spots.filter((s) => Math.sign(s.x - c.x) === side).sort((p, q) => (k ? p.y - q.y : q.y - p.y))[0] ??
        new THREE.Vector3(side, -1, 0);
      return stream(
        curve([
          [c.x, t.max.y + 0.5, c.z],
          [c.x, mix(t.min.y, t.max.y, 0.6), c.z],
          [c.x + side * 0.05, t.min.y + 0.15, c.z],
          [mix(c.x, reach.x, 0.45), mix(t.min.y, reach.y, 0.35), mix(c.z, reach.z, 0.5)],
          [reach.x, reach.y, reach.z],
        ]),
        { count: 34, color: '#9fe3ff', size: 0.2, soft: true, spread: 0.05, front: true, seed: 5 + k },
      );
    }),
  );
  for (const s of airs) root.add(s.object);
  const apex = new THREE.Vector3(mid.x, all.max.y, mid.z);
  const left = lobes.slice(0, 2).map((l) => l.group),
    right = lobes.slice(2).map((l) => l.group);
  const side = (lobe: string, x: number, group: THREE.Group) => () =>
    a
      .centre(lobe)
      .add(new THREE.Vector3(x, 0, 0.6))
      .add(group.position)
      .applyMatrix4(root.matrixWorld);
  let breath = 0,
    run = 0;
  /** How full the lungs are at a moment of a breath: in a little faster than out, with a short rest. */
  const fill = (now: number) => ramp(now, 0, 0.42) - ramp(now, 0.48, 0.92);
  const deepest = spots.toSorted((p, q) => p.y - q.y)[2];
  return {
    root,
    parts: [
      { id: 'left-lung', objects: left, out: [1, 0, 0.1], anchor: side('left-upper-lobe', 0.5, left[0]) },
      { id: 'right-lung', objects: right, out: [-1, 0, 0.1], anchor: side('right-upper-lobe', -0.5, right[0]) },
      { id: 'trachea', objects: [windpipe, rings], out: [0, 1, 0], anchor: [c.x, mix(t.min.y, t.max.y, 0.7), t.max.z] },
      { id: 'bronchi', objects: [bronchi], out: false, anchor: [c.x + 0.75, t.min.y - 0.35, c.z] },
      { id: 'alveoli', objects: [sacs], out: false, anchor: deepest ? [deepest.x, deepest.y, deepest.z] : undefined },
      { id: 'diaphragm', objects: [muscleGroup], out: [0, -1, 0] },
    ],
    view: [0, 0.2, 13],
    target: [0, -0.35, 0],
    ghost: true,
    sway: 0.28,
    spread: 1.1,
    frame: ({ dt, v, still }) => {
      const rate = v.rate ?? 14;
      breath = (breath + (dt * rate) / 60) % 1;
      const now = still ? 0.42 : breath,
        full = fill(now);
      for (const l of lobes) {
        swell(l.mesh, apex, 1 + 0.045 * full, 1 + 0.075 * full, 1 + 0.07 * full);
        (l.mesh.material as THREE.Material).userData.opacity = mix(1, 0.2, clamp(v.inside ?? 0));
      }
      muscle.scale.set(1 + 0.02 * full, mix(1.15, 0.42, full), 1 + 0.02 * full);
      muscle.position.y = all.min.y - 0.55 - 0.12 * full;
      const speed = fill(Math.min(1, now + 0.02)) - fill(Math.max(0, now - 0.02));
      run += dt * speed * 4 * (rate / 14);
      for (const s of airs) s.run(run, 0.25 + Math.min(1, Math.abs(speed) * 9));
    },
    readings: (v) => [
      { label: 'One breath', value: (60 / (v.rate ?? 14)).toFixed(1) + ' s' },
      { label: 'Air moved at rest', value: 'about ' + ((v.rate ?? 14) * 0.5).toFixed(1) + ' L/min' },
    ],
  };
};

export const brain: Builder = async () => {
  const a = await anatomy('brain', 5.4);
  const root = new THREE.Group();
  const wrinkled = { grain: 2.2, mottle: 0.28, bump: 0.03, coat: 0.45 };
  const pieces = dress(a, root, {
    'frontal-lobe': ['#ef8f7c', { ...wrinkled, cut: '#f6c3b2' }, { out: [0.25, 0.35, 1] }],
    'parietal-lobe': ['#f1c069', { ...wrinkled, cut: '#f7dfae' }, { out: [0.25, 1, -0.35] }],
    'temporal-lobe': ['#74c2a0', { ...wrinkled, cut: '#b7e2cf' }, { out: [1, -0.35, 0.35] }],
    'occipital-lobe': ['#7aa7ee', { ...wrinkled, cut: '#bcd2f7' }, { out: [0.2, 0, -1] }],
    cerebellum: ['#b48be0', { ...wrinkled, grain: 5, cut: '#d9c4f0' }, { out: [0.1, -1, -0.7] }],
    'brain-stem': ['#e6b8a0', { mottle: 0.2, cut: '#f3d8c8' }, { out: [0, -1, 0] }],
    'corpus-callosum': ['#fff0d2', { mottle: 0.1, cut: '#fff7e6' }, { out: false, quiet: true }],
    thalamus: ['#ff9d5c', { mottle: 0.15, cut: '#ffc79f' }, { out: false, quiet: true }],
    hypothalamus: ['#ff6f91', { mottle: 0.15 }, { out: false }],
    hippocampus: ['#4fd0d6', { mottle: 0.15, cut: '#a5ebee' }, { out: false, quiet: true }],
    'white-matter': ['#f3e6da', { mottle: 0.12, cut: '#faf1e8' }, { out: false }],
    cingulate: ['#e5a3a0', { ...wrinkled, cut: '#f3cfcc' }, { out: false }],
  });
  // Thoughts: small lights running through the lobes.
  const roll = dice(4);
  const sparks = Array.from({ length: 9 }, () => {
    const p = (): V3 => [(roll() - 0.5) * 2.6, 0.2 + (roll() - 0.3) * 2, (roll() - 0.5) * 3.6];
    return stream(curve([p(), p(), p(), p()]), {
      count: 5,
      color: '#fff3c4',
      size: 0.22,
      soft: true,
      front: true,
      opacity: 0.8,
      seed: Math.floor(roll() * 99),
    });
  });
  for (const s of sparks) root.add(s.object);
  return {
    root,
    parts: pieces.map((p) => p.part),
    view: [10.6, 2.4, 4.6],
    ghost: true,
    sway: 0.4,
    spread: 1.3,
    cut: { normal: [-1, 0, 0], from: 2.6, to: 0.06, skip: ['hippocampus', 'thalamus', 'hypothalamus'] },
    frame: ({ t }) => sparks.forEach((s, i) => s.run(t * (0.12 + i * 0.012))),
  };
};

export const kidney: Builder = async () => {
  const a = await anatomy('kidney', 5.6),
    at = within(a);
  const root = new THREE.Group();
  const pieces = dress(a, root, {
    capsule: ['#8e3a35', { cut: '#c0645a' }],
    cortex: ['#a8483f', { cut: '#cf7c66', grain: 3 }],
    columns: ['#c06a55', { cut: '#d98f74' }],
    pyramids: ['#8b2f3c', { cut: '#a5404c', grain: 4 }],
    papillae: ['#d98a7a', { cut: '#e6a898' }],
    hilum: ['#f0cf8b', { mottle: 0.15, cut: '#f7e2b6' }, { id: 'pelvis' }],
    'renal-artery': ['#e2413c', { coat: 0.7, cut: '#ff8c80' }],
    'renal-vein': ['#4a6fc8', { coat: 0.7, cut: '#8fb0f5' }],
    ureter: ['#eec25f', { mottle: 0.15, cut: '#f8dd9b' }],
  });
  const mid = a.centre('cortex');
  // The vessels enter from the side the artery comes from.
  const side = Math.sign(a.centre('renal-artery').x - mid.x) || -1;
  const outer = (id: string) => at(id, side > 0 ? 1 : 0, 0.5),
    inner = (id: string) => at(id, side > 0 ? 0.05 : 0.95, 0.5);
  /** A point in the kidney: x towards the vessels, y up. */
  const spot = (x: number, y: number): V3 => [mid.x + side * x, mid.y + y, mid.z];
  const into = [1.25, 0, -1.3].map((y, i) =>
    stream(curve([outer('renal-artery'), inner('renal-artery'), spot(0.4, y * 0.6), spot(-0.75, y)]), {
      count: 46,
      color: BLOOD,
      size: 0.15,
      spread: 0.07,
      front: true,
      seed: i + 1,
    }),
  );
  const out = [0.9, -0.95].map((y, i) =>
    stream(curve([spot(-0.6, y * 1.2), spot(0.35, y * 0.5), inner('renal-vein'), outer('renal-vein')]), {
      count: 46,
      color: SPENT,
      size: 0.15,
      spread: 0.08,
      front: true,
      seed: i + 9,
    }),
  );
  const drain = [1.1, -1.1].map((y, i) =>
    stream(curve([spot(-0.25, y), spot(0.3, y * 0.4), ...a.spine('ureter', 9)]), {
      count: 34,
      color: '#fff1a0',
      size: 0.15,
      spread: 0.04,
      front: true,
      seed: i + 20,
    }),
  );
  for (const s of [...into, ...out, ...drain]) root.add(s.object);
  return {
    root,
    parts: pieces.map((p) => p.part),
    view: [0.8, 0.6, 12],
    ghost: true,
    sway: 0.22,
    cut: { normal: [0, 0, -1], from: 2, to: mid.z + 0.02, skip: ['renal-artery', 'renal-vein', 'ureter', 'pelvis'] },
    frame: ({ t }) => {
      for (const s of into) s.run(t * 0.16 + Math.sin(t * 7.5) * 0.004);
      for (const s of out) s.run(t * 0.14);
      for (const s of drain) s.run(t * 0.07);
    },
    readings: () => [
      { label: 'Filtered from blood', value: 'about 180 L a day, both kidneys' },
      { label: 'Urine made', value: '1–2 L a day' },
    ],
  };
};

const stops = [
  [0, 'Swallowed: about 10 seconds to the stomach'],
  [14, 'In the stomach: churned with acid for 2–4 hours'],
  [32, 'In the small intestine: nutrients pass into the blood, 3–6 hours'],
  [66, 'In the large intestine: water is taken back, a day or more'],
  [95, 'Ready to leave the body'],
] as const;
export const digestion: Builder = async () => {
  const a = await anatomy('digestion', 6),
    at = within(a);
  const root = new THREE.Group();
  const pieces = dress(a, root, {
    esophagus: ['#e39a86', { mottle: 0.25 }, { out: [0, 1, 0] }],
    stomach: ['#e07a6d', { grain: 2, coat: 0.7 }, { out: [0.9, 0.5, 0.7] }],
    liver: ['#8f3a30', { coat: 0.8, grain: 1.4 }, { out: [-1, 0.6, 0.4] }],
    pancreas: ['#f0c06f', { grain: 4, bump: 0.08 }, { out: [0.2, 0.1, 1] }],
    duodenum: ['#eaa07f', {}, { out: false }],
    'small-intestine': ['#f0a899', { grain: 2.4, coat: 0.7 }, { out: [0, -0.35, 1] }],
    'large-intestine': ['#c9705f', { grain: 2, coat: 0.6 }, { out: [0, -0.9, -0.3] }],
    rectum: ['#b5594f', {}, { out: [0, -1, 0] }],
  });
  // Down the food pipe, round the stomach, back and forth through the coils, then up, over and down the colon.
  const coils = Array.from({ length: 15 }, (_, i) =>
    at('small-intestine', i % 2 ? 0.8 : 0.2, 0.92 - (i / 14) * 0.8, 0.55 + 0.25 * Math.sin(i * 2.1)),
  );
  const way = curve([
    at('esophagus', 0.5, 1),
    at('esophagus', 0.5, 0.5),
    at('esophagus', 0.6, 0.05),
    at('stomach', 0.62, 0.72),
    at('stomach', 0.72, 0.45),
    at('stomach', 0.45, 0.16),
    at('stomach', 0.12, 0.25),
    at('duodenum', 0.15, 0.6),
    at('duodenum', 0.35, 0.15),
    ...coils,
    at('large-intestine', 0.1, 0.1),
    at('large-intestine', 0.08, 0.45),
    at('large-intestine', 0.12, 0.8, 0.6),
    at('large-intestine', 0.5, 0.74, 0.8),
    at('large-intestine', 0.88, 0.9),
    at('large-intestine', 0.92, 0.5),
    at('large-intestine', 0.86, 0.16),
    at('rectum', 0.5, 0.8),
    at('rectum', 0.5, 0.1),
  ]);
  const crumbs = stream(way, { count: 120, color: '#ffe08a', size: 0.13, spread: 0.06, front: true, opacity: 0.75 });
  const meal = new THREE.Group();
  meal.add(ball(0.17, lamp('#ffb938')), halo('#ffc75e', 1.3, 0.9));
  for (const o of meal.children) {
    o.renderOrder = 25;
    ((o as THREE.Mesh).material as THREE.Material).depthTest = false;
  }
  root.add(crumbs.object, meal);
  const find = (id: string) => pieces.find((x) => x.id === id)!.mesh;
  const [stomach, gut] = [find('stomach'), find('small-intestine')],
    [stomachAt, gutAt] = [a.centre('stomach'), a.centre('small-intestine')];
  const p = new THREE.Vector3();
  let shown = 0;
  return {
    root,
    parts: pieces.map((x) => x.part),
    view: [0.4, 0.4, 13],
    ghost: true,
    sway: 0.24,
    spread: 1.4,
    frame: ({ t, v, still }) => {
      const want = v.journey ?? 0;
      shown = still ? want : mix(shown, want, 0.06);
      way.getPointAt(clamp(shown / 100), p);
      meal.position.copy(p);
      meal.scale.setScalar(1 + 0.08 * Math.sin(t * 5));
      crumbs.run(t * 0.025);
      crumbs.object.visible = meal.visible = (v.explode ?? 0) < 0.2;
      // The stomach churns, and the gut squeezes in waves.
      swell(stomach, stomachAt, 1 + 0.02 * Math.sin(t * 1.6), 1 + 0.02 * Math.sin(t * 1.6 + 1.5), 1);
      swell(gut, gutAt, 1 + 0.01 * Math.sin(t * 2.1), 1, 1 + 0.02 * Math.sin(t * 2.1 + 1));
    },
    readings: (v) => [{ label: 'The meal', value: stops.findLast(([from]) => (v.journey ?? 0) >= from)![1] }],
  };
};

export const body: Builder = async () => {
  const a = await anatomy('body', 11),
    at = within(a);
  const root = new THREE.Group();
  const outline = solid(a.get('skin'), film('#8fc4ff', 0.05, { rim: 0.5, side: THREE.FrontSide }), [0, 0, 0], false);
  outline.renderOrder = 5;
  root.add(outline);
  const pieces = dress(a, root, {
    brain: ['#f0a7a0', { grain: 4 }, { out: [0, 1, 0.4] }],
    trachea: ['#f2d3b0', {}, { out: false }],
    esophagus: ['#e39a86', {}, { out: false }],
    lungs: ['#ef9aa0', { grain: 3, opacity: 0.72 }, { out: [-1, 0.5, 0] }],
    heart: ['#d5302f', { coat: 0.8 }, { out: [0.5, 0.5, 1] }],
    liver: ['#8f3a30', { coat: 0.8 }, { out: [-1, -0.05, 0.5] }],
    stomach: ['#f08a5c', {}, { out: [1, 0, 0.5] }],
    pancreas: ['#f0c06f', {}, { out: false }],
    kidneys: ['#b04a5c', {}, { out: [0, 0, -1], anchor: at('kidneys', 0.12, 0.4, 1) }],
    'large-intestine': ['#c9705f', {}, { out: [0.6, -0.8, 0] }],
    'small-intestine': ['#f0b0a4', {}, { out: [0, -0.7, 1] }],
  });
  const find = (id: string) => pieces.find((p) => p.id === id)!.mesh;
  const [pump, bellows] = [find('heart'), find('lungs')],
    [pumpAt, bellowsAt] = [a.centre('heart'), a.centre('lungs')];
  const middle = a.centre('stomach').y + 0.75;
  return {
    root,
    parts: pieces.map((p) => p.part),
    view: [0, middle, 13.5],
    target: [0, middle, 0],
    ghost: true,
    sway: 0.35,
    spread: 1.9,
    frame: ({ t, still }) => {
      const beat = still ? 0 : Math.max(0, Math.sin(t * 7.5)) ** 3,
        breath = still ? 0.5 : 0.5 + 0.5 * Math.sin(t * 1.4);
      swell(pump, pumpAt, 1 + 0.07 * beat);
      swell(bellows, bellowsAt, 1 + 0.035 * breath, 1 + 0.03 * breath, 1 + 0.06 * breath);
    },
  };
};

/** A closed shell of a ball round the x axis, from one angle to another (0 is the back, 180° the front). */
function shell(inner: number, outer: number, to: number) {
  const points: THREE.Vector2[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i++) {
    const q = (to * i) / steps;
    points.push(new THREE.Vector2(Math.sin(q) * outer, -Math.cos(q) * outer));
  }
  for (let i = steps; i >= 0; i--) {
    const q = (to * i) / steps;
    points.push(new THREE.Vector2(Math.max(0, Math.sin(q) * inner), -Math.cos(q) * inner));
  }
  points.push(points[0].clone());
  // Lathe turns about y; the eye looks along −x.
  return new THREE.LatheGeometry(points, 96).rotateZ(Math.PI / 2);
}

export const eye: Builder = () => {
  const root = new THREE.Group();
  const deg = Math.PI / 180;
  const sclera = solid(
    shell(1.95, 2.08, 148 * deg),
    tissue('#f3efe9', { mottle: 0.06, vein: 0.1, veinColor: '#d65a55', cut: '#ffffff', grain: 2.4 }),
  );
  const choroid = solid(shell(1.88, 1.95, 140 * deg), tissue('#7d2f33', { cut: '#8f3a3d' }));
  const retina = solid(
    shell(1.8, 1.88, 118 * deg),
    tissue('#f0884e', { vein: 0.75, veinColor: '#a3202b', grain: 1.7, mottle: 0.2, cut: '#ffb07a' }),
  );
  // The cornea: a clear dome, bulging a little beyond the ball.
  const dome = new THREE.SphereGeometry(1.32, 56, 28, 0, Math.PI * 2, 0, 58 * deg).rotateZ(Math.PI / 2).translate(-1.06, 0, 0);
  const cornea = solid(dome, film('#bfe6ff', 0.2, { rim: 0.8 }), [0, 0, 0], false);
  const lens = solid(
    new THREE.SphereGeometry(0.86, 48, 32).scale(0.44, 1, 1),
    film('#d9f3ff', 0.42, { rim: 0.9, rimColor: '#ffffff' }),
    [-1.02, 0, 0],
    false,
  );
  const ciliary = solid(
    new THREE.TorusGeometry(1.08, 0.17, 18, 72).rotateY(Math.PI / 2),
    tissue('#a4525a', { cut: '#c0727a' }),
    [-1.1, 0, 0],
  );
  // The iris: a ring whose inner edge the light moves.
  const streaks = canvasTexture(512, 64, (g) => {
    const roll = dice(21);
    g.fillStyle = '#3c78b8';
    g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 420; i++) {
      g.strokeStyle = ['#8fc3ee', '#2b5a94', '#c9e2f7', '#5b97cf', '#e0b46a'][Math.floor(roll() * 5)] + '88';
      const x = roll() * 512;
      g.beginPath();
      g.moveTo(x, roll() * 20);
      g.lineTo(x + (roll() - 0.5) * 10, 24 + roll() * 40);
      g.stroke();
    }
    g.fillStyle = '#173a63';
    g.fillRect(0, 56, 512, 8);
  });
  const ring = new THREE.BufferGeometry(),
    turns = 96;
  const spot = new Float32Array((turns + 1) * 2 * 3),
    uv = new Float32Array((turns + 1) * 2 * 2),
    faces: number[] = [];
  for (let i = 0; i <= turns; i++) {
    uv.set([i / turns, 1, i / turns, 0], i * 4);
    if (i < turns) faces.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  ring.setAttribute('position', new THREE.BufferAttribute(spot, 3));
  ring.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  ring.setIndex(faces);
  const setPupil = (r: number) => {
    for (let i = 0; i <= turns; i++) {
      const q = (i / turns) * Math.PI * 2;
      spot.set([-1.52, Math.cos(q) * r, Math.sin(q) * r, -1.42, Math.cos(q) * 1.08, Math.sin(q) * 1.08], i * 6);
    }
    ring.attributes.position.needsUpdate = true;
  };
  setPupil(0.4);
  ring.computeVertexNormals();
  ring.computeBoundingSphere();
  const iris = new THREE.Mesh(ring, skin('#ffffff', { map: streaks, rough: 0.5, side: THREE.DoubleSide, rim: 0.05 }));
  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(1, 48).rotateY(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#050308', transparent: true, opacity: 0.35, side: THREE.DoubleSide }),
  );
  hole.position.x = -1.5;
  const nerve = pipe(
    curve([
      [1.8, -0.42, 0],
      [2.4, -0.62, 0],
      [3.1, -0.95, 0],
      [3.7, -1.15, 0],
    ]),
    0.3,
    tissue('#f2cf86', { mottle: 0.2, cut: '#ffe3a8' }),
    40,
    24,
  );
  const jelly = solid(new THREE.SphereGeometry(1.79, 48, 32), film('#a9d8ff', 0.035, { rim: 0.12 }), [0, 0, 0], false);
  root.add(sclera, choroid, retina, cornea, lens, ciliary, iris, hole, nerve, jelly);
  // A small tree far in front, and its image: smaller, and upside down.
  const tree = (size: number, bright: boolean) => {
    const g = new THREE.Group(),
      leaf = bright ? lamp('#55c96a', { glow: 0.55 }) : skin('#4fae5a', { rough: 0.9, grain: 6, mottle: 0.4, bump: 0.2 }),
      bark = bright ? lamp('#c98b52', { glow: 0.5 }) : skin('#8a5a35', { rough: 0.95 });
    const crown = organic(
      (x, y, z) =>
        Math.min(
          Math.hypot(x, y - 1.05, z) - 0.48,
          Math.hypot(x - 0.3, y - 0.85, z) - 0.33,
          Math.hypot(x + 0.3, y - 0.88, z + 0.05) - 0.34,
          Math.hypot(x, y - 1.38, z) - 0.3,
        ),
      [-0.8, 0.3, -0.7],
      [0.8, 1.9, 0.7],
      26,
    );
    g.add(solid(new THREE.CylinderGeometry(0.07, 0.11, 0.75, 14), bark, [0, 0.35, 0]), solid(crown, leaf));
    g.scale.setScalar(size);
    return g;
  };
  const object = tree(1.15, false),
    image = tree(0.42, true);
  object.position.set(-6.1, -1, 0);
  image.rotation.z = Math.PI;
  image.position.set(1.52, 0.3, 0.02);
  image.scale.x *= 0.25;
  root.add(object, image);
  const top: V3 = [-6.1, 0.92, 0],
    foot: V3 = [-6.1, -0.98, 0];
  const rays = [0.24, 0, -0.24].flatMap((hit) => [
    { from: top, hit, to: [1.72, -0.4, 0] as V3, color: '#ffe27a' },
    { from: foot, hit, to: [1.76, 0.3, 0] as V3, color: '#ffb26b' },
  ]).map(({ from, hit, to, color }, i) => {
    const path = new THREE.CurvePath<THREE.Vector3>();
    const bends: V3[] = [from, [-2.3, hit * 1.25 + from[1] * 0.2, 0], [-1.02, hit + from[1] * 0.02, 0], to];
    const pts = bends.map((p) => new THREE.Vector3(...p));
    for (let k = 1; k < pts.length; k++) path.add(new THREE.LineCurve3(pts[k - 1], pts[k]));
    const line = new THREE.Mesh(
      new THREE.TubeGeometry(path, 90, 0.012, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, depthTest: false }),
    );
    line.renderOrder = 12;
    return { line, beads: stream(path, { count: 9, color, size: 0.2, soft: true, front: true, seed: i + 1 }) };
  });
  const light = new THREE.Group();
  for (const r of rays) light.add(r.line, r.beads.object);
  root.add(light);
  const pupilFor = (percent: number) => mix(0.72, 0.18, Math.sqrt(clamp(percent / 100)));
  let wide = 0.4;
  return {
    root,
    parts: [
      { id: 'cornea', objects: [cornea], anchor: [-2.32, 0.35, 0] },
      { id: 'iris', objects: [iris, ciliary], anchor: [-1.45, 0.85, 0.1] },
      { id: 'pupil', objects: [hole], anchor: [-1.5, 0, 0.1] },
      { id: 'lens', objects: [lens], anchor: [-1.02, -0.6, 0.1] },
      { id: 'retina', objects: [retina, choroid], anchor: [1.05, 1.5, 0] },
      { id: 'optic-nerve', objects: [nerve], anchor: [2.8, -0.8, 0.2] },
      { id: 'sclera', objects: [sclera], anchor: [0.4, -2.03, 0] },
      { id: 'light-rays', objects: [light], anchor: [-4.1, 0.55, 0] },
    ],
    view: [-2.6, 1.5, 13.6],
    target: [-1.25, 0, 0],
    sway: 0.14,
    cut: { normal: [0, 0, -1], from: 2.3, to: 0.02, skip: ['lens', 'light-rays', 'pupil', 'optic-nerve', 'cornea'] },
    frame: ({ t, dt, v, still }) => {
      const want = pupilFor(v.light ?? 45);
      wide = still ? want : mix(wide, want, Math.min(1, dt * 3.5));
      setPupil(wide);
      hole.scale.setScalar(wide);
      const bright = clamp((v.light ?? 45) / 100);
      for (const r of rays) {
        (r.line.material as THREE.Material).userData.opacity = mix(0.1, 0.9, bright);
        r.beads.run(t * 0.22, mix(0.2, 1, bright));
      }
    },
    readings: (v) => [
      { label: 'Pupil', value: 'about ' + (pupilFor(v.light ?? 45) * 10.4 + 0.3).toFixed(0) + ' mm wide' },
      { label: 'Image on the retina', value: 'upside down; the brain makes sense of it' },
    ],
  };
};
