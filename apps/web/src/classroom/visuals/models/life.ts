// Living things made in the workshop: a cell cut open, a nerve cell firing, DNA that unzips, a plant making food.
import * as THREE from 'three';
import {
  ball,
  blend,
  clamp,
  clay,
  curve,
  dice,
  film,
  halo,
  lamp,
  mix,
  organic,
  pipe,
  ramp,
  sign,
  skin,
  solid,
  stream,
  taper,
  tissue,
  toBall,
  toRod,
  type Builder,
  type Part,
  type V3,
} from '../kit';

const wet = { coat: 0.6, mottle: 0.2, grain: 2.4 };

/** Copies of one shape at many places, each turned its own way. */
function many(shape: THREE.BufferGeometry, material: THREE.Material, places: { at: V3; turn?: V3; size?: number }[]) {
  const mesh = new THREE.InstancedMesh(shape, material, places.length);
  const d = new THREE.Object3D();
  places.forEach(({ at, turn, size }, i) => {
    d.position.set(...at);
    d.rotation.set(...(turn ?? [0, 0, 0]));
    d.scale.setScalar(size ?? 1);
    d.updateMatrix();
    mesh.setMatrixAt(i, d.matrix);
  });
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

/** A bean-shaped power station, its lid off to show the folds inside. */
function mitochondrion(size: number) {
  const g = new THREE.Group();
  // The outer skin, with a window cut in its upper front.
  const outer = organic(
    (x, y, z) => {
      const body = Math.abs(toRod(x, y, z, [-0.34, 0, 0], [0.34, 0, 0], 0.3)) - 0.028;
      const window = Math.max(Math.abs(x) - 0.44, 0.06 - z, Math.abs(y - 0.05) - 0.2);
      return Math.max(body, -window);
    },
    [-0.75, -0.42, -0.42],
    [0.75, 0.42, 0.42],
    52,
  );
  g.add(solid(outer, tissue('#ff8a4c', { ...wet, bump: 0.02 })));
  const folds: V3[] = [];
  for (let i = 0; i <= 26; i++) folds.push([-0.46 + (i / 26) * 0.92, (i % 4 < 2 ? 1 : -1) * 0.17, 0.02]);
  const ribbon = pipe(curve(folds, false, 0.4), 0.036, tissue('#ffd08a', wet), 150, 8);
  ribbon.scale.z = 3.2;
  g.add(ribbon);
  g.scale.setScalar(size);
  return g;
}

export const cell: Builder = ({ variant }) => {
  const plant = variant === 'plant';
  const root = new THREE.Group(),
    roll = dice(17);
  const parts: Part[] = [];
  const put = (id: string, object: THREE.Object3D, extra: Partial<Part> = {}) => {
    root.add(object);
    parts.push({ id, objects: [object], ...extra });
    return object;
  };
  // The cell lies open towards the student: a bowl of cytoplasm with everything sitting in it.
  const half = plant ? { x: 3.2, y: 2.3, z: 1.5 } : { x: 2.75, y: 2.35, z: 2.1 };
  const wall = (grow: number, thick: number) => (x: number, y: number, z: number) => {
    let d: number;
    if (plant) {
      const r = 0.55 + grow,
        q = [Math.abs(x) - half.x - grow + r, Math.abs(y) - half.y - grow + r, Math.abs(z) - half.z - grow + r];
      d = Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(...q), 0) - r;
    } else {
      const k = Math.hypot(x / (half.x + grow), y / (half.y + grow), z / (half.z + grow));
      d = (k - 1) * 2.2 + 0.05 * Math.sin(x * 2.3 + 1) * Math.sin(y * 2.7) + 0.04 * Math.sin(z * 3 + x);
    }
    // Open at the front: a rounded rim instead of a sharp cut.
    return -blend(-(Math.abs(d) - thick), -(z - 0.42), 0.14);
  };
  const reach = 0.5;
  const box = (g: number): [V3, V3] => [
    [-half.x - g, -half.y - g, -half.z - g],
    [half.x + g, half.y + g, 1.1],
  ];
  const skinShape = organic(wall(0, 0.075), ...box(reach), 74);
  const membrane = solid(
    skinShape,
    plant ? tissue('#9ad36a', { ...wet, grain: 1.4, side: THREE.DoubleSide }) : tissue('#f2a07f', { ...wet, grain: 1.4, side: THREE.DoubleSide }),
  );
  put('membrane', membrane, { out: [0, 0, -1], anchor: [plant ? -3.05 : -2.35, plant ? 1.2 : 1.15, 0.3] });
  if (plant) {
    const box2 = organic(wall(0.22, 0.12), ...box(reach + 0.2), 74);
    put('cell-wall', solid(box2, clay('#5f9a45', { grain: 3, mottle: 0.35, bump: 0.1, side: THREE.DoubleSide })), {
      out: [0, 0, -1.7],
      anchor: [3.4, 1.7, 0.2],
    });
  }
  // The jelly that fills it.
  const jelly = solid(
    organic(
      (x, y, z) => {
        const inside = plant
          ? Math.max(Math.abs(x) - half.x + 0.12, Math.abs(y) - half.y + 0.12, -z - half.z + 0.12)
          : (Math.hypot(x / half.x, y / half.y, z / half.z) - 0.965) * 2.2;
        return Math.max(inside, z + 0.42 + 0.05 * Math.sin(x * 2) * Math.cos(y * 2.4));
      },
      ...box(0.1),
      48,
    ),
    skin(plant ? '#cdeeb0' : '#ffd9c2', { rough: 0.25, coat: 0.6, grain: 1.2, mottle: 0.12, rim: 0.1 }),
  );
  jelly.castShadow = false;
  root.add(jelly);
  // The nucleus: a ball with pores, a slice taken out to show the nucleolus and the threads of DNA.
  const n: V3 = plant ? [-1.85, 0.95, 0.05] : [-0.35, 0.3, 0.1],
    nr = plant ? 0.72 : 0.95;
  const core = new THREE.Group();
  core.position.set(...n);
  const husk = organic(
    (x, y, z) => {
      const d = Math.hypot(x, y, z),
        window = Math.max(-(x * 0.55 + z * 0.75 + y * 0.42) + nr * 0.36, 0);
      const q = Math.abs(d - nr) - 0.05;
      return Math.max(q, 0.06 - window);
    },
    [-nr - 0.15, -nr - 0.15, -nr - 0.15],
    [nr + 0.15, nr + 0.15, nr + 0.15],
    54,
  );
  core.add(solid(husk, tissue('#8a63d6', { ...wet, grain: 5, bump: 0.05, side: THREE.DoubleSide })));
  core.add(ball(nr * 0.93, tissue('#b79af0', { coat: 0.3, grain: 3, mottle: 0.3 })));
  core.add(ball(nr * 0.4, tissue('#5a2fa8', { grain: 6, bump: 0.12 }), [nr * 0.4, nr * 0.25, nr * 0.62]));
  const threads: V3[] = Array.from({ length: 26 }, () => {
    const q = new THREE.Vector3(roll() - 0.15, roll() - 0.3, roll() + 0.1).normalize().multiplyScalar(nr * 0.95);
    return [q.x, q.y, q.z];
  });
  core.add(pipe(curve(threads), 0.018, lamp('#ffe28a', { glow: 0.6 }), 260, 6));
  put('nucleus', core, { out: plant ? [-0.4, 0.5, 1] : [-0.1, 0.35, 1], anchor: [n[0] + nr * 0.2, n[1] + nr * 0.55, n[2] + nr * 0.7] });
  // Folded sheets beside the nucleus, dotted with ribosomes.
  const er = new THREE.Group(),
    dots: { at: V3; size?: number }[] = [];
  const sheetFrom = plant ? 0.15 : -0.35;
  for (let k = 0; k < 4; k++) {
    const r = nr + 0.24 + k * 0.17,
      pts: V3[] = [];
    for (let i = 0; i <= 30; i++) {
      const q = mix(sheetFrom - 0.75, sheetFrom + 0.75, i / 30) + 0.05 * k,
        rr = r + 0.045 * Math.sin(i * 1.1 + k * 2);
      pts.push([n[0] + Math.cos(q) * rr, n[1] + Math.sin(q) * rr, 0]);
      if (i % 2 === 0) for (const z of [-0.1, 0.16]) dots.push({ at: [n[0] + Math.cos(q) * (rr + 0.055), n[1] + Math.sin(q) * (rr + 0.055), z] });
    }
    const sheet = pipe(curve(pts), 0.05, tissue(['#4f9ae8', '#5ba7ef', '#69b3f4', '#7abff8'][k], wet), 70, 10);
    sheet.scale.z = 5;
    er.add(sheet);
  }
  put('er', er, { out: [1, 0.1, 0.6], anchor: [n[0] + nr + 0.55, n[1] + 0.05, 0.25] });
  for (let i = 0; i < 70; i++) {
    const q = roll() * Math.PI * 2,
      r = 0.45 + roll() * 0.5;
    const at: V3 = [Math.cos(q) * half.x * r * (plant ? 1.05 : 0.95), Math.sin(q) * half.y * r * (plant ? 1 : 0.92), -0.36];
    if (Math.hypot(at[0] - n[0], at[1] - n[1]) > nr + 0.2) dots.push({ at });
  }
  put('ribosomes', many(new THREE.SphereGeometry(0.036, 10, 8), tissue('#e0457b', { mottle: 0 }), dots), {
    out: [0.3, -0.2, 0.9],
    anchor: plant ? [-0.6, -1.95, -0.3] : [1.35, 1.35, -0.3],
  });
  // A stack of flattened sacs with little parcels leaving it.
  const golgi = new THREE.Group();
  for (let k = 0; k < 5; k++) {
    const w = 0.62 - Math.abs(k - 2) * 0.08;
    const bow = curve([
      [-w, 0.12 + k * 0.005, 0],
      [-w * 0.5, -0.02, 0],
      [0, -0.07, 0],
      [w * 0.5, -0.02, 0],
      [w, 0.12, 0],
    ]);
    const sac = pipe(bow, 0.048, tissue(['#f7b733', '#f5a623', '#f39a1f', '#ef8d1c', '#ea801a'][k], wet), 40, 10);
    sac.scale.z = 4.5;
    sac.position.y = k * 0.115;
    golgi.add(sac);
  }
  const parcels = [0, 1, 2, 3].map(() => ball(0.075, tissue('#ffc94f', wet)));
  golgi.add(...parcels);
  const golgiAt: V3 = plant ? [-1.9, -1.15, 0.05] : [0.55, -1.35, 0.05];
  golgi.position.set(...golgiAt);
  golgi.rotation.z = plant ? 0.15 : 0.25;
  put('golgi', golgi, { out: [0.15, -1, 0.7], anchor: [golgiAt[0] + 0.35, golgiAt[1] + 0.25, 0.3] });
  // Power stations.
  const powers = new THREE.Group();
  const where: [V3, number, number][] = plant
    ? [
        [[-0.75, 1.75, 0], 0.75, 0.2],
        [[-0.75, -1.45, 0], 0.7, -0.5],
        [[-2.65, -0.15, 0], 0.62, 1.4],
      ]
    : [
        [[-1.75, -0.65, 0.05], 0.95, 0.7],
        [[-0.75, -1.5, 0], 0.85, -0.25],
        [[-1.5, 1.35, 0], 0.8, -0.6],
        [[2.0, -0.35, 0], 0.82, 1.2],
      ];
  const beans = where.map(([at, size, turn]) => {
    const m = mitochondrion(size);
    m.position.set(...at);
    m.rotation.z = turn;
    powers.add(m);
    return m;
  });
  put('mitochondria', powers, { out: [-0.9, -0.5, 0.8], anchor: [where[0][0][0], where[0][0][1], 0.3] });
  if (!plant) {
    const sacs = new THREE.Group();
    for (const [x, y, r] of [
      [1.55, -1.1, 0.2],
      [-2.05, 0.35, 0.17],
      [0.65, 1.7, 0.19],
      [1.95, 0.8, 0.15],
    ])
      sacs.add(ball(r, tissue('#4fc3a1', { ...wet, grain: 7, bump: 0.06 }), [x, y, -0.08]));
    put('lysosomes', sacs, { out: [0.8, 0.7, 0.6], anchor: [1.55, -1.05, 0.12] });
  } else {
    const sap = organic(
      (x, y, z) => {
        const q = [Math.abs(x - 1.05) - 0.95, Math.abs(y + 0.05) - 1.15, Math.abs(z + 0.2) - 0.35];
        return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) - 0.6 + 0.04 * Math.sin(x * 3) * Math.sin(y * 2.4);
      },
      [-0.7, -2, -1.3],
      [2.8, 1.9, 0.9],
      44,
    );
    put('vacuole', solid(sap, film('#6fb8ff', 0.5, { rim: 0.6, side: THREE.FrontSide }), [0, 0, 0], false), { out: [1, 0, 1], anchor: [1.2, 0.1, 0.6] });
    const greens = new THREE.Group();
    for (const [x, y, turn] of [
      [0.4, 1.95, 0.1],
      [1.75, 1.95, -0.1],
      [2.85, 0.95, 1.5],
      [2.85, -0.75, 1.6],
      [1.7, -2.0, 0.05],
      [0.35, -2.0, -0.15],
    ]) {
      const g = new THREE.Group();
      g.add(solid(new THREE.SphereGeometry(0.42, 32, 20).scale(1, 0.56, 0.62), film('#4fd05f', 0.42, { rim: 0.5, rimColor: '#c9ffb0' }), [0, 0, 0], false));
      // Stacks of green discs inside.
      for (let k = -1; k <= 1; k++)
        for (let j = 0; j < 4; j++) g.add(solid(new THREE.CylinderGeometry(0.085, 0.085, 0.032, 20), tissue('#1f8f3e', { mottle: 0.1 }), [k * 0.23, -0.08 + j * 0.05, 0.05]));
      g.position.set(x, y, 0.02);
      g.rotation.z = turn;
      greens.add(g);
    }
    put('chloroplasts', greens, { out: [0.4, 1, 0.8], anchor: [1.75, 1.95, 0.25] });
  }
  return {
    root,
    parts,
    view: plant ? [0.6, 1.2, 12.2] : [1.3, 1.4, 11.6],
    sway: 0.26,
    spread: 1.5,
    frame: ({ t }) => {
      beans.forEach((m, i) => {
        m.position.y = where[i][0][1] + 0.05 * Math.sin(t * 0.9 + i * 2);
        m.rotation.z = where[i][2] + 0.08 * Math.sin(t * 0.6 + i);
      });
      parcels.forEach((p, i) => {
        const k = (t * 0.16 + i / 4) % 1;
        p.position.set(mix(0.5, 1.15, k) * (i % 2 ? 1 : -1), 0.25 + k * 0.45, 0.1);
        p.scale.setScalar(0.4 + 0.6 * ramp(k, 0, 0.2) * (1 - ramp(k, 0.8, 1)));
      });
      core.rotation.z = 0.05 * Math.sin(t * 0.4);
    },
    readings: () => [{ label: 'Real size', value: plant ? 'about 0.05 mm across' : 'about 0.02 mm across' }],
  };
};

export const neuron: Builder = () => {
  const root = new THREE.Group(),
    roll = dice(8);
  const heart: V3 = [-3.6, 0.2, 0];
  // Dendrites: branches that split and thin out.
  const twigs: { points: V3[]; r: [number, number] }[] = [];
  const grow = (from: V3, angle: number, tilt: number, length: number, r: number, depth: number) => {
    const points: V3[] = [from];
    let [x, y, z] = from,
      a = angle;
    for (let i = 0; i < 4; i++) {
      a += (roll() - 0.5) * 0.5;
      x += (Math.cos(a) * length) / 4;
      y += (Math.sin(a) * length) / 4;
      z += (tilt * length) / 4 + (roll() - 0.5) * 0.1;
      points.push([x, y, z]);
    }
    twigs.push({ points, r: [r, r * 0.45] });
    if (depth > 0) for (const s of [-1, 1]) grow([x, y, z], a + s * (0.35 + roll() * 0.35), tilt + (roll() - 0.5) * 0.7, length * 0.72, r * 0.5, depth - 1);
  };
  for (let i = 0; i < 7; i++) {
    const a = 0.75 + (i / 6) * (Math.PI * 2 - 1.5);
    grow([heart[0] + Math.cos(a) * 0.55, heart[1] + Math.sin(a) * 0.55, 0], a, (roll() - 0.5) * 0.7, 1.15 + roll() * 0.3, 0.17, 2);
  }
  const flesh = tissue('#7f8ff0', { ...wet, grain: 2, bump: 0.05 });
  const branches = new THREE.Group();
  for (const { points, r } of twigs)
    branches.add(solid(taper(points.map((p, i) => [p[0], p[1], p[2], mix(r[0], r[1], i / 4)] as const), 24, 10), flesh));
  const nucleusAt: V3 = [heart[0], heart[1], 0.35];
  const bodyShape = organic(
    (x, y, z) => {
      let d = toBall(x, y, z, heart, 0.78);
      for (let i = 0; i < 7; i++) {
        const a = 0.75 + (i / 6) * (Math.PI * 2 - 1.5);
        d = blend(d, toRod(x, y, z, heart, [heart[0] + Math.cos(a) * 1.05, heart[1] + Math.sin(a) * 1.05, 0], 0.32, 0.15), 0.3);
      }
      return blend(d, toRod(x, y, z, heart, [heart[0] + 1.35, heart[1] - 0.05, 0], 0.35, 0.13), 0.35);
    },
    [heart[0] - 1.4, heart[1] - 1.4, -1],
    [heart[0] + 1.6, heart[1] + 1.4, 1],
    64,
  );
  const soma = new THREE.Group();
  soma.add(solid(bodyShape, film('#93a2ff', 0.55, { rim: 0.45, coat: 0.6, side: THREE.FrontSide })));
  soma.add(ball(0.36, tissue('#ffb347', { ...wet, bump: 0.05 }), nucleusAt), ball(0.13, tissue('#d9632a'), [nucleusAt[0] + 0.12, nucleusAt[1] + 0.1, 0.66]));
  // The axon, in a gentle S, wrapped in beads of myelin.
  const fibre = curve([
    [heart[0] + 0.8, heart[1] - 0.02, 0],
    [-1.6, -0.05, 0.1],
    [0, 0.2, 0],
    [1.7, 0, -0.1],
    [3.2, 0.1, 0],
  ]);
  const axon = pipe(fibre, 0.1, tissue('#8c9bff', wet), 120, 14);
  const sheath = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = 0.12 + i * 0.142,
      b = a + 0.118;
    const pts = Array.from({ length: 9 }, (_, k) => {
      const p = fibre.getPointAt(mix(a, b, k / 8)),
        s = k / 8;
      return [p.x, p.y, p.z, 0.12 + 0.17 * Math.sin(Math.PI * clamp(s * 0.94 + 0.03)) ** 0.45] as const;
    });
    sheath.add(solid(taper(pts, 40, 22), tissue('#ffd27f', { ...wet, grain: 3, mottle: 0.12 })));
  }
  // The endings.
  const ends = new THREE.Group(),
    tips: V3[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -1.05 + (i / 5) * 2.1;
    const tip: V3 = [4.15 + Math.cos(a) * 0.75, 0.1 + Math.sin(a) * 1.45, (roll() - 0.5) * 0.7];
    tips.push(tip);
    ends.add(solid(taper([[3.15, 0.1, 0, 0.1], [3.65, 0.1 + Math.sin(a) * 0.55, tip[2] * 0.4, 0.07], [tip[0], tip[1], tip[2], 0.05]], 26, 10), tissue('#8c9bff', wet)));
    ends.add(ball(0.15, tissue('#ff8fa6', { ...wet, grain: 6 }), tip));
  }
  root.add(branches, soma, axon, sheath, ends);
  // The impulse: a bright pulse, then sparks at the endings.
  const signal = new THREE.Group();
  const pulses = [0, 1].map(() => {
    const g = new THREE.Group();
    g.add(halo('#ffe45c', 1.5, 1), halo('#ffffff', 0.55, 1));
    for (const o of g.children) {
      (o as THREE.Sprite).material.depthTest = false;
      o.renderOrder = 22;
    }
    signal.add(g);
    return g;
  });
  const feeds = twigs.filter((_, i) => i % 7 === 0).map((t, i) =>
    stream(curve([...t.points].reverse().concat([heart])), { count: 5, color: '#ffe45c', size: 0.26, soft: true, front: true, seed: i }),
  );
  const sparks = tips.map((tip, i) =>
    stream(curve([[3.15, 0.1, 0], [3.65, mix(0.1, tip[1], 0.4), tip[2] * 0.4], tip, [tip[0] + 0.5, tip[1] * 1.12, tip[2]]]), {
      count: 7,
      color: '#ff9fc0',
      size: 0.2,
      soft: true,
      front: true,
      seed: i + 30,
    }),
  );
  for (const s of [...feeds, ...sparks]) signal.add(s.object);
  root.add(signal);
  let run = 0.3;
  const p = new THREE.Vector3();
  return {
    root,
    parts: [
      { id: 'dendrites', objects: [branches], anchor: [heart[0] - 0.7, heart[1] + 1.4, 0] },
      { id: 'cell-body', objects: [soma], anchor: [heart[0], heart[1] - 0.55, 0.5] },
      { id: 'axon', objects: [axon], anchor: () => fibre.getPointAt(0.105).applyMatrix4(root.matrixWorld) },
      { id: 'myelin', objects: [sheath], anchor: () => fibre.getPointAt(0.46).add(new THREE.Vector3(0, 0.25, 0)).applyMatrix4(root.matrixWorld) },
      { id: 'terminals', objects: [ends], anchor: tips[4] },
      { id: 'signal', objects: [signal], anchor: () => pulses[0].position.clone().applyMatrix4(root.matrixWorld) },
    ],
    view: [0.2, 1.6, 15],
    target: [0.1, 0.05, 0],
    sway: 0.18,
    frame: ({ dt, v }) => {
      const speed = v.speed ?? 1;
      run += dt * 0.42 * speed;
      pulses.forEach((g, i) => {
        const k = (run + i * 0.5) % 1;
        // It leaps from gap to gap in the sheath.
        const gaps = 7,
          step = Math.floor(k * gaps),
          jump = ramp(k * gaps - step, 0.15, 0.85);
        fibre.getPointAt(clamp((step + jump) / gaps), p);
        g.position.copy(p);
        g.scale.setScalar(speed > 0 ? 0.75 + 0.5 * (1 - Math.abs(jump * 2 - 1)) : 0.001);
      });
      for (const s of feeds) s.run(run * 0.8, speed > 0 ? 1 : 0);
      for (const s of sparks) s.run(run * 1.1, speed > 0 ? 1 : 0);
    },
    readings: () => [{ label: 'Fastest signals', value: 'over 100 m/s in wrapped fibres' }],
  };
};

const BASES = { A: '#ff6b6b', T: '#ffd43b', G: '#4dabf7', C: '#51cf66' } as const;
type Base = keyof typeof BASES;
const PAIR: Record<Base, Base> = { A: 'T', T: 'A', G: 'C', C: 'G' };
export const dna: Builder = () => {
  const root = new THREE.Group(),
    turning = new THREE.Group();
  root.add(turning);
  const sequence = 'ATGCCGTAACTGGATCCAGTTACG' as string;
  const n = sequence.length,
    rise = 0.36,
    twist = (Math.PI * 2) / 10.5,
    R = 1.15;
  const strandMaterial = [tissue('#7c8cf8', { ...wet, mottle: 0.1 }), tissue('#f783ac', { ...wet, mottle: 0.1 })];
  const beads = [0, 1].map((s) => {
    const m = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 22, 16), strandMaterial[s], n);
    m.castShadow = true;
    m.frustumCulled = false;
    return m;
  });
  const tubes = [0, 1].map((s) => {
    const m = new THREE.Mesh(new THREE.BufferGeometry(), strandMaterial[s]);
    m.castShadow = true;
    m.frustumCulled = false;
    return m;
  });
  const rods = Object.fromEntries(
    (Object.keys(BASES) as Base[]).map((b) => {
      const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.105, 0.105, 1, 18), tissue(BASES[b], { ...wet, mottle: 0.06 }), n * 2);
      m.castShadow = true;
      m.frustumCulled = false;
      return [b, m];
    }),
  ) as unknown as Record<Base, THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>>;
  const spine = new THREE.Group();
  spine.add(...beads, ...tubes);
  turning.add(spine, ...Object.values(rods));
  const letters = [...sequence].flatMap((b, i) => [0, 1].map((s) => ({ i, s, sprite: sign(s ? PAIR[b as Base] : b, 0.2, '#10131c') })));
  for (const l of letters) {
    l.sprite.material.depthTest = false;
    l.sprite.renderOrder = 15;
  }
  // Letters ride on the bases while the ladder is open.
  const words = new THREE.Group();
  words.add(...letters.map((l) => l.sprite));
  turning.add(words);
  const d = new THREE.Object3D(),
    up = new THREE.Vector3(0, 1, 0);
  let drawn = -1;
  const middle = new THREE.Vector3(),
    [pa, pb] = [new THREE.Vector3(), new THREE.Vector3()];
  const pose = (open: number) => {
    if (Math.abs(open - drawn) < 0.0005) return;
    drawn = open;
    const lines: [THREE.Vector3[], THREE.Vector3[]] = [[], []];
    const used: Record<Base, number> = { A: 0, T: 0, G: 0, C: 0 };
    for (let i = 0; i < n; i++) {
      const y = (i - (n - 1) / 2) * rise;
      // The zip runs down from the top.
      const split = ramp(open * 1.35 - (1 - i / (n - 1)) * 0.95, 0, 0.4);
      const angle = i * twist;
      const ax = Math.cos(angle) * R,
        az = Math.sin(angle) * R;
      const flat = split * 0.92;
      pa.set(mix(ax, -R - 0.55 * split, flat), y, mix(az, 0, flat));
      pb.set(mix(-ax, R + 0.55 * split, flat), y, mix(-az, 0, flat));
      lines[0].push(pa.clone());
      lines[1].push(pb.clone());
      for (const [s, p] of [pa, pb].entries()) {
        d.position.copy(p);
        d.scale.setScalar(1);
        d.rotation.set(0, 0, 0);
        d.updateMatrix();
        beads[s].setMatrixAt(i, d.matrix);
      }
      middle.copy(pa).add(pb).multiplyScalar(0.5);
      const first = sequence[i] as Base;
      for (const s of [0, 1]) {
        const from = s ? pb : pa,
          b = s ? PAIR[first] : first;
        // Half the rung each, purines (A, G) a little longer; half a rung stays on its own strand when unzipped.
        const share = b === 'A' || b === 'G' ? 0.56 : 0.44;
        const to = from.clone().lerp(s ? pa : pb, share);
        const inward = middle.clone().sub(from).setY(0).normalize().multiplyScalar(R * 2 * share);
        to.lerp(from.clone().add(inward), split);
        d.position.copy(from).add(to).multiplyScalar(0.5);
        d.quaternion.setFromUnitVectors(up, to.clone().sub(from).normalize());
        d.scale.set(1, from.distanceTo(to) * 0.97, 1);
        d.updateMatrix();
        rods[b].setMatrixAt(used[b]++, d.matrix);
        const l = letters[i * 2 + s];
        l.sprite.position.copy(d.position);
        l.sprite.material.opacity = l.sprite.material.userData.opacity = split;
      }
    }
    for (const m of beads) m.instanceMatrix.needsUpdate = true;
    for (const [b, m] of Object.entries(rods)) {
      m.count = used[b as Base];
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
    tubes.forEach((t, s) => {
      t.geometry.dispose();
      t.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(lines[s]), 170, 0.115, 12);
    });
  };
  pose(0);
  const anchorOf = (b: Base) => () => {
    const m = new THREE.Matrix4();
    // The copy nearest the student, in the middle of the helix.
    let best = new THREE.Vector3(0, 0, -99);
    for (let i = 0; i < rods[b].count; i++) {
      rods[b].getMatrixAt(i, m);
      const p = new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(turning.matrixWorld);
      const want = { A: 2.2, T: 0.8, G: -0.8, C: -2.2 }[b];
      if (p.z * 0.5 - Math.abs(p.y - want) > best.z * 0.5 - Math.abs(best.y - want)) best = p;
    }
    return best;
  };
  return {
    root,
    parts: [
      { id: 'backbone', objects: [spine], anchor: () => new THREE.Vector3(1.1, 3.4, 0).applyMatrix4(root.matrixWorld) },
      { id: 'adenine', objects: [rods.A], anchor: anchorOf('A') },
      { id: 'thymine', objects: [rods.T], anchor: anchorOf('T') },
      { id: 'guanine', objects: [rods.G], anchor: anchorOf('G') },
      { id: 'cytosine', objects: [rods.C], anchor: anchorOf('C') },
    ],
    view: [0, 0.8, 16.4],
    frame: ({ dt, v }) => {
      const open = clamp(v.unzip ?? 0);
      pose(open);
      // It turns while closed, and faces the student as it opens.
      if (open < 0.02) turning.rotation.y += dt * 0.35;
      else turning.rotation.y += (Math.round(turning.rotation.y / (Math.PI * 2)) * Math.PI * 2 - turning.rotation.y) * Math.min(1, dt * 3);
    },
    readings: () => [
      { label: 'Pairs', value: 'A with T, G with C' },
      { label: 'In one human cell', value: 'about 2 m of DNA' },
    ],
  };
};

export const photosynthesis: Builder = ({ light: day }) => {
  const root = new THREE.Group(),
    roll = dice(33);
  // A block of soil, cut to show the roots.
  const soil = solid(new THREE.BoxGeometry(6.4, 1.9, 2.6, 1, 1, 1), clay('#6b4a34', { grain: 3.2, mottle: 0.7, bump: 0.25 }), [0, -2.85, -0.35]);
  const grass = solid(
    organic((x, y, z) => Math.max(Math.abs(x) - 3.22, Math.abs(z + 0.35) - 1.32, Math.abs(y + 1.84) - 0.12 - 0.03 * Math.sin(x * 5) * Math.sin(z * 6)), [-3.4, -2.2, -1.9], [3.4, -1.5, 1.2], 60),
    clay('#5fa844', { grain: 7, mottle: 0.6, bump: 0.35 }),
  );
  const pebbles = many(
    new THREE.IcosahedronGeometry(0.13, 1),
    clay('#a08b78', { flat: true }),
    Array.from({ length: 16 }, () => ({ at: [(roll() - 0.5) * 5.9, -2.2 - roll() * 1.4, 0.93] as V3, turn: [roll() * 3, roll() * 3, 0] as V3, size: 0.4 + roll() * 0.9 })),
  );
  root.add(soil, grass, pebbles);
  // Stem and roots.
  const stemPath = curve([
    [0, -1.9, 0.5],
    [0.06, -0.8, 0.45],
    [-0.05, 0.3, 0.4],
    [0.08, 1.4, 0.35],
    [0, 2.3, 0.3],
  ]);
  const stem = solid(taper([[0, -1.95, 0.5, 0.15], [0.06, -0.8, 0.45, 0.13], [-0.05, 0.3, 0.4, 0.11], [0.08, 1.4, 0.35, 0.08], [0, 2.3, 0.3, 0.04]], 60, 16), tissue('#5cae48', { grain: 5, mottle: 0.25, coat: 0.2 }));
  root.add(stem);
  const roots = new THREE.Group();
  const rootPaths: V3[][] = [];
  for (let i = 0; i < 9; i++) {
    const side = (i / 8) * 2 - 1,
      deep = 1.55 - Math.abs(side) * 0.5 + roll() * 0.15;
    const points: V3[] = [
      [0, -1.95, 0.75],
      [side * 0.5, -1.95 - deep * 0.35, 0.95],
      [side * 1.15 + (roll() - 0.5) * 0.2, -1.95 - deep * 0.72, 0.98],
      [side * 1.75 + (roll() - 0.5) * 0.3, -1.95 - deep, 0.98],
    ];
    rootPaths.push(points);
    roots.add(solid(taper(points.map((p, k) => [p[0], p[1], p[2], [0.1, 0.065, 0.04, 0.012][k]] as const), 30, 10), tissue('#f0dcb8', { mottle: 0.2, grain: 5, coat: 0.1 })));
  }
  root.add(roots);
  // Leaves: a real leaf outline with a midrib and side veins, slightly cupped.
  const leafShape = () => {
    const g = new THREE.PlaneGeometry(1, 1, 26, 18),
      p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) + 0.5,
        w = p.getY(i) * 2;
      const wide = 0.62 * Math.sin(Math.PI * u ** 0.72) ** 0.85 * (1 - u * 0.12);
      const rib = Math.abs(w) < 0.06 ? 0.02 : 0;
      p.setXYZ(i, u * 2.1, 0.16 * Math.sin(u * 2.4) - 0.32 * u * u + Math.abs(w) * 0.13 * wide + 0.012 * Math.cos(u * 46 - Math.abs(w) * 7) + rib, w * wide);
    }
    g.computeVertexNormals();
    return g;
  };
  const leaves = new THREE.Group();
  const spots: { at: V3; turn: number; tilt: number; size: number }[] = [
    { at: [0.05, -0.55, 0.45], turn: 0.15, tilt: 0.32, size: 1.12 },
    { at: [0, -0.1, 0.42], turn: Math.PI - 0.2, tilt: 0.35, size: 1.15 },
    { at: [0, 0.65, 0.4], turn: 0.35, tilt: 0.42, size: 1.0 },
    { at: [0.02, 1.05, 0.38], turn: Math.PI + 0.25, tilt: 0.45, size: 0.98 },
    { at: [0.05, 1.7, 0.34], turn: -0.25, tilt: 0.6, size: 0.75 },
    { at: [0.02, 1.95, 0.32], turn: Math.PI - 0.3, tilt: 0.65, size: 0.7 },
    { at: [0, 2.25, 0.3], turn: 1.4, tilt: 0.8, size: 0.5 },
  ];
  const green = tissue('#46a53c', { grain: 6, mottle: 0.3, vein: 0.35, veinColor: '#a7dc84', coat: 0.5, cut: undefined, side: THREE.DoubleSide, rim: 0.2, rimColor: '#d6ffb0' });
  const blades = spots.map(({ at, turn, tilt, size }) => {
    const holder = new THREE.Group();
    holder.position.set(...at);
    holder.rotation.set(0, turn, 0);
    const blade = solid(leafShape(), green);
    blade.scale.setScalar(size);
    blade.rotation.z = tilt;
    holder.add(blade);
    leaves.add(holder);
    return { blade, tilt };
  });
  root.add(leaves);
  // The Sun, and light falling on the leaves.
  const sun = new THREE.Group();
  sun.position.set(-3.6, 3.7, -0.8);
  sun.add(ball(0.58, lamp('#ffcf3f', { glow: 1.5 })), halo('#ffd25a', 4.4, day ? 0.55 : 0.9));
  const targets: V3[] = [[1.2, 0.2, 0.6], [-1.3, 0.6, 0.6], [1.1, 1.3, 0.6], [-1.0, 1.7, 0.6], [0.3, 2.5, 0.4]];
  const beams = targets.map((to, i) => stream(curve([[-3.2, 3.4, -0.6], [mix(-3.2, to[0], 0.5), mix(3.4, to[1], 0.5), 0], to]), { count: 16, color: '#ffe36b', size: 0.26, soft: true, seed: i + 50 }));
  const sunlight = new THREE.Group();
  sunlight.add(sun, ...beams.map((b) => b.object));
  root.add(sunlight);
  const climb = stemPath.getPoints(8).map((p) => [p.x, p.y, p.z] as V3);
  const waters = rootPaths.filter((_, i) => i % 2 === 0).map((pts, i) =>
    stream(curve([...[...pts].reverse(), ...climb, i % 2 ? [1.2, 1.2, 0.5] : [-1.2, 1.4, 0.5]]), { count: 34, color: '#4db4ff', size: 0.15, spread: 0.03, front: true, seed: i + 3 }),
  );
  const water = new THREE.Group();
  water.add(...waters.map((s) => s.object));
  // Small molecules drifting in and out of the leaves.
  const co2Shape = () => {
    const g = new THREE.Group();
    g.add(ball(0.1, clay('#4b5160', { rim: 0.3 }), [0, 0, 0], 16), ball(0.085, clay('#ef4b4b', { rim: 0.3 }), [0.15, 0, 0], 16), ball(0.085, clay('#ef4b4b', { rim: 0.3 }), [-0.15, 0, 0], 16));
    return g;
  };
  const o2Shape = () => {
    const g = new THREE.Group();
    g.add(ball(0.1, lamp('#ff7b7b', { glow: 0.4 }), [0.07, 0, 0], 16), ball(0.1, lamp('#ff7b7b', { glow: 0.4 }), [-0.07, 0, 0], 16));
    return g;
  };
  const sugarShape = () => {
    const g = new THREE.Group();
    g.add(solid(new THREE.CylinderGeometry(0.14, 0.14, 0.09, 6).rotateX(Math.PI / 2), lamp('#ffb84d', { glow: 0.55, flat: true })));
    return g;
  };
  const drift = (make: () => THREE.Group, paths: V3[][], each: number) => {
    const group = new THREE.Group();
    const items = paths.flatMap((pts, k) => {
      const path = curve(pts);
      return Array.from({ length: each }, (_, i) => {
        const o = make();
        group.add(o);
        return { o, path, at: i / each + k * 0.13, spin: roll() * 6 };
      });
    });
    root.add(group);
    const p = new THREE.Vector3();
    return {
      group,
      run: (phase: number, t: number, amount: number) =>
        items.forEach((x, i) => {
          const u = (((x.at + phase) % 1) + 1) % 1;
          x.path.getPointAt(u, p);
          x.o.position.copy(p);
          x.o.rotation.set(t * 0.7 + x.spin, t * 0.9, x.spin);
          x.o.scale.setScalar(Math.max(0.001, ramp(u, 0, 0.12) * (1 - ramp(u, 0.86, 1)) * (i / items.length < amount ? 1.25 : 0)));
        }),
    };
  };
  const co2 = drift(co2Shape, [
    [[4.1, 1.8, 0.8], [2.9, 1.5, 0.9], [1.6, 0.9, 0.7]],
    [[4.2, 0.2, 0.9], [3, 0.1, 1], [1.7, -0.1, 0.7]],
    [[-4.2, 0.7, 0.9], [-3, 0.6, 1], [-1.6, 0.5, 0.7]],
  ], 4);
  const oxygen = drift(o2Shape, [
    [[1.3, 1.5, 0.6], [2.2, 2.6, 0.7], [2.9, 3.9, 0.6]],
    [[-0.9, 2.1, 0.6], [-0.7, 3.1, 0.7], [-1.2, 4.1, 0.6]],
    [[0.3, 2.6, 0.6], [1, 3.4, 0.7], [1.2, 4.2, 0.6]],
  ], 4);
  const sugar = drift(sugarShape, [
    [[1.3, 0.35, 0.75], [0.4, 0.1, 0.75], [0.05, -0.9, 0.75], [0.1, -1.9, 0.9]],
    [[-1.3, 1.2, 0.7], [-0.3, 0.9, 0.7], [0, -0.3, 0.72], [0.05, -1.7, 0.9]],
  ], 4);
  root.add(water);
  const rate = (v: Readonly<Record<string, number>>) => {
    const l = clamp((v.light ?? 80) / 100),
      c = clamp((v.co2 ?? 70) / 100);
    // Whichever is scarcer sets the pace (a limiting factor), easing over near the corner.
    const a = 1 - Math.exp(-3.4 * l),
      b = 1 - Math.exp(-3.4 * c);
    return l && c ? Math.min(a, b) : 0;
  };
  let run = 0;
  return {
    root,
    parts: [
      { id: 'sunlight', objects: [sunlight], anchor: [-3.6, 3.7, -0.4] },
      { id: 'water', objects: [water], anchor: [0.06, -1.3, 0.6] },
      { id: 'carbon-dioxide', objects: [co2.group], anchor: [3, 0.9, 0.9] },
      { id: 'oxygen', objects: [oxygen.group], anchor: [2.2, 2.7, 0.7] },
      { id: 'glucose', objects: [sugar.group], anchor: [0.35, 0.05, 0.75] },
      { id: 'leaf', objects: [leaves], anchor: [-1.7, 0.6, 0.6] },
      { id: 'roots', objects: [roots], anchor: [-1.0, -2.85, 1] },
    ],
    view: [0.4, 1.6, 15.2],
    target: [0, 0.2, 0],
    sway: 0.2,
    floor: -3.8,
    frame: ({ t, dt, v }) => {
      const r = rate(v),
        l = clamp((v.light ?? 80) / 100);
      run += dt * (0.02 + 0.16 * r);
      sun.scale.setScalar(0.55 + 0.45 * l);
      for (const o of sun.children) ((o as THREE.Mesh).material as THREE.Material).userData.opacity = 0.25 + 0.75 * l;
      beams.forEach((b) => b.run(t * 0.3, l));
      for (const w of waters) w.run(run, 0.3 + 0.7 * r);
      co2.run(run * 1.2, t, clamp((v.co2 ?? 70) / 100));
      oxygen.run(run * 1.2, t, r);
      sugar.run(run * 1.1, t, r);
      blades.forEach((b, i) => (b.blade.rotation.z = b.tilt + 0.035 * Math.sin(t * 1.1 + i)));
    },
    readings: (v) => {
      const l = v.light ?? 80,
        c = v.co2 ?? 70;
      return [
        { label: 'Food made', value: Math.round(rate(v) * 100) + '% of its fastest' },
        { label: 'Held back by', value: rate(v) > 0.94 ? 'neither: it is close to its fastest' : l < c ? 'light' : l > c ? 'carbon dioxide' : 'both' },
        { label: 'Equation', value: '6CO₂ + 6H₂O + light → C₆H₁₂O₆ + 6O₂' },
      ];
    },
  };
};
