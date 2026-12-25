// Matter and energy: atoms that can be built, molecules in their true shapes, particles that melt and boil, a circuit
// that obeys Ohm's law and a magnet whose field is worked out, not drawn.
import * as THREE from 'three';
import {
  ball,
  canvasTexture,
  clamp,
  clay,
  curve,
  dice,
  film,
  halo,
  lamp,
  mix,
  pipe,
  ramp,
  sign,
  skin,
  solid,
  stream,
  tissue,
  type Builder,
  type Part,
  type V3,
} from '../kit';

const glossy = { coat: 0.9, rough: 0.3, rim: 0.25, bump: 0 };

const ELEMENTS =
  'Hydrogen H,Helium He,Lithium Li,Beryllium Be,Boron B,Carbon C,Nitrogen N,Oxygen O,Fluorine F,Neon Ne,Sodium Na,Magnesium Mg,Aluminium Al,Silicon Si,Phosphorus P,Sulfur S,Chlorine Cl,Argon Ar,Potassium K,Calcium Ca'
    .split(',')
    .map((e) => e.split(' '));
/** Neutrons in the most common form of each element. */
const NEUTRONS = [0, 2, 4, 5, 6, 6, 7, 8, 10, 10, 12, 12, 14, 14, 16, 16, 18, 22, 20, 20];
const SHELLS = [2, 8, 8, 2];

export const atom: Builder = () => {
  const root = new THREE.Group();
  const nucleus = new THREE.Group(),
    shells = new THREE.Group(),
    electrons = new THREE.Group();
  const most = 40;
  const [protonLook, neutronLook] = [tissue('#ff5d5d', { ...glossy, mottle: 0.05 }), tissue('#8fa3bf', { ...glossy, mottle: 0.05 })];
  const seat: THREE.Vector3[] = [];
  for (let i = 0; i < most; i++) {
    const y = 1 - (2 * (i + 0.5)) / most,
      q = i * 2.39996;
    seat.push(new THREE.Vector3(Math.cos(q) * Math.sqrt(1 - y * y), y, Math.sin(q) * Math.sqrt(1 - y * y)));
  }
  const [protons, neutrons] = [protonLook, neutronLook].map((m) => {
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.21, 26, 20), m, 24);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    return mesh;
  });
  nucleus.add(protons, neutrons);
  const radii = [1.35, 2.05, 2.75, 3.4],
    tilts = [0.35, -0.5, 0.95, -1.05];
  const orbits = radii.map((r, i) => {
    const plane = new THREE.Group();
    plane.rotation.set(1.05 + tilts[i] * 0.3, tilts[i] * 0.55, 0);
    const ring = solid(new THREE.TorusGeometry(r, 0.014, 8, 160), lamp('#7cc4ff', { opacity: 0.55, glow: 0.7 }), [0, 0, 0], false);
    const ringGroup = new THREE.Group();
    ringGroup.rotation.copy(plane.rotation);
    ringGroup.add(ring);
    shells.add(ringGroup);
    const dots = Array.from({ length: 8 }, () => {
      const e = new THREE.Group();
      e.add(ball(0.115, lamp('#58b6ff', { glow: 0.9 })), halo('#58b6ff', 0.75, 0.75));
      plane.add(e);
      return e;
    });
    electrons.add(plane);
    return { ring: ringGroup, dots, r };
  });
  root.add(nucleus, shells, electrons);
  let built = 0;
  const m = new THREE.Matrix4(),
    p = new THREE.Vector3();
  const build = (z: number) => {
    if (z === built) return;
    built = z;
    const n = NEUTRONS[z - 1],
      total = z + n;
    // Packed from the middle out, protons and neutrons mixed evenly.
    const spots = Array.from({ length: total }, (_, i) => {
      if (total === 1) return p.clone().set(0, 0, 0);
      const layer = total <= 4 ? 0.62 : 1.16;
      const outer = i >= Math.floor(total * 0.26) || total <= 4;
      const r = (outer ? layer * Math.cbrt(total / 14) : 0.42 * Math.cbrt(total / 14)) * 0.42;
      const q = seat[Math.floor((i * 17) % most)];
      return q.clone().multiplyScalar(r + (outer ? 0.05 : 0));
    });
    // Push overlapping balls apart a little.
    for (let k = 0; k < 60; k++)
      for (let a = 0; a < total; a++)
        for (let b = a + 1; b < total; b++) {
          const d = spots[a].clone().sub(spots[b]),
            far = d.length() || 0.01,
            gap = 0.355 - far;
          if (gap <= 0) continue;
          d.multiplyScalar((gap / far) * 0.5);
          spots[a].add(d);
          spots[b].sub(d);
        }
    let [np, nn] = [0, 0];
    for (let i = 0; i < total; i++) {
      const wantProton = np / z <= (n ? nn / n : 2) && np < z;
      m.makeTranslation(spots[i].x, spots[i].y, spots[i].z);
      if (wantProton) protons.setMatrixAt(np++, m);
      else neutrons.setMatrixAt(nn++, m);
    }
    protons.count = np;
    neutrons.count = nn;
    protons.instanceMatrix.needsUpdate = neutrons.instanceMatrix.needsUpdate = true;
    protons.computeBoundingSphere();
    neutrons.computeBoundingSphere();
    let left = z;
    orbits.forEach((o, i) => {
      const here = Math.min(left, SHELLS[i]);
      left -= here;
      o.ring.visible = here > 0;
      o.dots.forEach((e, k) => (e.visible = k < here));
      o.dots.forEach((e, k) => (e.userData.share = here ? k / here : 0));
    });
  };
  build(6);
  const first = (mesh: THREE.InstancedMesh, right: number) => () => {
    let best = new THREE.Vector3(0, 0, 0),
      score = -99;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      const q = new THREE.Vector3().setFromMatrixPosition(m).applyMatrix4(nucleus.matrixWorld);
      if (q.x * right + q.z > score) {
        score = q.x * right + q.z;
        best = q;
      }
    }
    return best;
  };
  const count = (v: Readonly<Record<string, number>>) => Math.round(clamp(v['protons-count'] ?? 6, 1, 20));
  return {
    root,
    parts: [
      { id: 'nucleus', objects: [], anchor: [0, 0.5, 0] },
      { id: 'protons', objects: [protons], anchor: first(protons, 1) },
      { id: 'neutrons', objects: [neutrons], anchor: first(neutrons, -1) },
      { id: 'electrons', objects: [electrons], anchor: () => orbits[0].dots[0].getWorldPosition(new THREE.Vector3()) },
      { id: 'shells', objects: [shells], anchor: () => new THREE.Vector3(-orbits.findLast((o) => o.ring.visible)!.r, 0, 0).applyMatrix4(orbits.findLast((o) => o.ring.visible)!.ring.matrixWorld) },
    ],
    view: [0, 1.6, 10.4],
    frame: ({ t, v }) => {
      build(count(v));
      nucleus.rotation.set(t * 0.12, t * 0.22, 0);
      nucleus.position.set(Math.sin(t * 21) * 0.008, Math.cos(t * 23) * 0.008, 0);
      orbits.forEach((o, i) =>
        o.dots.forEach((e) => {
          const q = (e.userData.share as number) * Math.PI * 2 + (t * 1.7) / (1 + i * 0.55) + i;
          e.position.set(Math.cos(q) * o.r, Math.sin(q) * o.r, 0);
        }),
      );
    },
    readings: (v) => {
      const z = count(v),
        [name, symbol] = ELEMENTS[z - 1];
      let left = z;
      const shell = SHELLS.map((s) => {
        const here = Math.min(left, s);
        left -= here;
        return here;
      }).filter(Boolean);
      return [
        { label: 'Element', value: name + ' (' + symbol + ')' },
        { label: 'Neutrons', value: String(NEUTRONS[z - 1]) },
        { label: 'Electrons in shells', value: shell.join(', ') },
        { label: 'Scale', value: 'the real nucleus is about 100,000 times smaller than the atom' },
      ];
    },
  };
};

type AtomKind = 'O' | 'H' | 'C' | 'N' | 'Na' | 'Cl';
const ATOMS: Record<AtomKind, { color: string; r: number; part: string }> = {
  O: { color: '#ff4d4d', r: 0.95, part: 'oxygen-atoms' },
  H: { color: '#f1f4fa', r: 0.62, part: 'hydrogen-atoms' },
  C: { color: '#3f4654', r: 1.02, part: 'carbon-atoms' },
  N: { color: '#4d79ff', r: 0.98, part: 'nitrogen-atoms' },
  Na: { color: '#b07bff', r: 0.62, part: 'sodium' },
  Cl: { color: '#54d06a', r: 1.05, part: 'chlorine' },
};
/** Atoms, bonds (with how many pairs they share) and facts of each molecule. */
const MOLECULES: Record<string, { atoms: [AtomKind, V3][]; bonds: [number, number, number][]; facts: [string, string][]; view?: V3 }> = {
  water: {
    atoms: [['O', [0, 0.35, 0]], ['H', [1.38, -0.72, 0]], ['H', [-1.38, -0.72, 0]]],
    bonds: [[0, 1, 1], [0, 2, 1]],
    facts: [['Shape', 'bent, 104.5° between the bonds'], ['Why it is special', 'one end is slightly −, the other slightly +']],
  },
  'carbon-dioxide': {
    atoms: [['C', [0, 0, 0]], ['O', [1.95, 0, 0]], ['O', [-1.95, 0, 0]]],
    bonds: [[0, 1, 2], [0, 2, 2]],
    facts: [['Shape', 'straight, 180°'], ['Bonds', 'two double bonds']],
  },
  oxygen: {
    atoms: [['O', [1.0, 0, 0]], ['O', [-1.0, 0, 0]]],
    bonds: [[0, 1, 2]],
    facts: [['Bond', 'one double bond'], ['In the air', 'about 21%']],
  },
  methane: {
    atoms: [['C', [0, 0, 0]], ['H', [0, 1.75, 0]], ['H', [1.65, -0.583, 0]], ['H', [-0.825, -0.583, 1.429]], ['H', [-0.825, -0.583, -1.429]]],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1], [0, 4, 1]],
    facts: [['Shape', 'a tetrahedron, 109.5°'], ['Found in', 'natural gas']],
  },
  ammonia: {
    atoms: [['N', [0, 0.4, 0]], ['H', [1.56, -0.22, 0]], ['H', [-0.78, -0.22, 1.351]], ['H', [-0.78, -0.22, -1.351]]],
    bonds: [[0, 1, 1], [0, 2, 1], [0, 3, 1]],
    facts: [['Shape', 'a low pyramid, 107°'], ['Used in', 'fertiliser']],
  },
  salt: {
    atoms: [-1.5, -0.5, 0.5, 1.5].flatMap((x, i) =>
      [-1.5, -0.5, 0.5, 1.5].flatMap((y, j) =>
        [-1.5, -0.5, 0.5, 1.5].map((z, k) => [(i + j + k) % 2 ? 'Na' : 'Cl', [x * 1.22, y * 1.22, z * 1.22]] as [AtomKind, V3]),
      ),
    ),
    bonds: [],
    facts: [['Bonding', 'ionic: + and − ions pull together'], ['Pattern', 'each ion has 6 opposite neighbours']],
    view: [5.5, 4.2, 11.5],
  },
};
export const molecule: Builder = ({ variant }) => {
  const kind = variant && MOLECULES[variant] ? variant : 'water';
  const { atoms, bonds, facts, view } = MOLECULES[kind];
  const root = new THREE.Group(),
    spin = new THREE.Group();
  root.add(spin);
  const groups = new Map<string, THREE.Group>();
  const group = (id: string) => {
    let g = groups.get(id);
    if (!g) {
      g = new THREE.Group();
      groups.set(id, g);
      spin.add(g);
    }
    return g;
  };
  const balls = atoms.map(([el, at]) => {
    const a = ATOMS[el],
      b = ball(a.r, tissue(a.color, { ...glossy, mottle: 0.04 }), at, kind === 'salt' ? 26 : 44);
    group(a.part).add(b);
    return b;
  });
  const bar = clay('#c9d2e3', { rough: 0.35, coat: 0.5, rim: 0.2 });
  for (const [a, b, pairs] of bonds) {
    const [p, q] = [new THREE.Vector3(...atoms[a][1]), new THREE.Vector3(...atoms[b][1])];
    for (let k = 0; k < pairs; k++) {
      const off = pairs > 1 ? (k ? 0.17 : -0.17) : 0;
      const rod = solid(new THREE.CylinderGeometry(pairs > 1 ? 0.1 : 0.13, pairs > 1 ? 0.1 : 0.13, p.distanceTo(q), 20), bar);
      rod.position.copy(p).add(q).multiplyScalar(0.5);
      rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(p).normalize());
      rod.position.add(new THREE.Vector3(off, 0, 0).applyQuaternion(rod.quaternion));
      group('bonds').add(rod);
    }
  }
  // Water's lopsided charge, and salt's ions.
  if (kind === 'water') {
    const [minus, plus, plus2] = [sign('δ−', 0.42, '#ffb3b3'), sign('δ+', 0.42, '#bfe0ff'), sign('δ+', 0.42, '#bfe0ff')];
    minus.position.set(0, 1.75, 0);
    plus.position.set(2.05, -1.45, 0);
    plus2.position.set(-2.05, -1.45, 0);
    spin.add(minus, plus, plus2);
  }
  const facing = (id: string): Part['anchor'] => () => {
    const spots = groups.get(id)!.children.map((c) => c.getWorldPosition(new THREE.Vector3()));
    return spots.reduce((best, s) => (s.z + s.y * 0.2 > best.z + best.y * 0.2 ? s : best));
  };
  return {
    root,
    parts: [...groups].map(([id, g]) => ({ id, objects: [g], anchor: facing(id) })),
    view: view ?? [0, 0.8, 11],
    frame: ({ t, v, still }) => {
      const size = v.fill ?? 0.45;
      balls.forEach((b, i) => {
        b.scale.setScalar(kind === 'salt' ? size * 0.92 : size * 1.32);
        // Bonds are springs: the atoms are never quite still.
        const [x, y, z] = atoms[i][1],
          k = still ? 0 : 0.028 * Math.sin(t * 9 + i * 1.9);
        b.position.set(x * (1 + k), y * (1 + k), z * (1 + k));
      });
      spin.rotation.y = still ? 0.4 : t * 0.32;
      spin.rotation.x = 0.12 * Math.sin(t * 0.5);
    },
    readings: () => facts.map(([label, value]) => ({ label, value })),
  };
};

export const matter: Builder = () => {
  const root = new THREE.Group(),
    roll = dice(5);
  const w = 2.1,
    h = 5.2,
    base = -2.4;
  // A glass jar on a heater.
  const jar = solid(new THREE.CylinderGeometry(w + 0.12, w + 0.12, h, 72, 1, true), film('#cfe6ff', 0.07, { rim: 0.75 }), [0, base + h / 2, 0], false);
  const foot = solid(new THREE.CylinderGeometry(w + 0.12, w + 0.12, 0.1, 72), film('#cfe6ff', 0.16, { rim: 0.5 }), [0, base - 0.05, 0], false);
  const rim = solid(new THREE.TorusGeometry(w + 0.12, 0.05, 12, 90).rotateX(Math.PI / 2), film('#e6f3ff', 0.4, { rim: 0.9 }), [0, base + h, 0], false);
  const container = new THREE.Group();
  container.add(jar, foot, rim);
  const heater = new THREE.Group(),
    coil = lamp('#ff7a2e', { glow: 0 });
  heater.add(solid(new THREE.CylinderGeometry(2.55, 2.75, 0.4, 64), clay('#3b4150', { rough: 0.5, metal: 0.5 }), [0, base - 0.42, 0]));
  const loops: V3[] = Array.from({ length: 90 }, (_, i) => {
    const q = i * 0.24,
      r = 0.25 + (i / 90) * 1.95;
    return [Math.cos(q) * r, base - 0.2, Math.sin(q) * r];
  });
  heater.add(pipe(curve(loops), 0.07, coil, 420, 8));
  root.add(container, heater);
  // Particles in a neat crystal, each with a place in the lattice.
  const gap = 0.52,
    r = 0.24,
    home: V3[] = [];
  for (let y = 0; y < 5; y++)
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) {
        const at: V3 = [x * gap + (y % 2 ? gap / 2 : 0) - gap / 4, r + y * gap * 0.86, z * gap + (y % 2 ? gap / 2 : 0) - gap / 4];
        if (Math.hypot(at[0], at[2]) < 1.3) home.push(at);
      }
  const n = home.length;
  const look = tissue('#5bb8ff', { ...glossy, mottle: 0.03 });
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 24, 18), look, n);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  root.add(mesh);
  const at = home.map((p) => new THREE.Vector3(p[0], p[1], p[2])),
    speed = home.map(() => new THREE.Vector3((roll() - 0.5) * 2, (roll() - 0.5) * 2, (roll() - 0.5) * 2));
  const d = new THREE.Vector3(),
    m = new THREE.Matrix4(),
    tint = new THREE.Color();
  let temperature = -30;
  /** One small step: springs hold a solid, closeness and weight hold a liquid, and nothing holds a gas. */
  const step = (dt: number, T: number) => {
    const solidness = 1 - ramp(T, -3, 3),
      gas = ramp(T, 97, 104);
    const heat = Math.sqrt(clamp((T + 90) / 250, 0.02, 1));
    const cruise = mix(mix(1.5 * heat, 0.0, solidness), 5.2 * heat, gas);
    const shake = 0.02 + 0.11 * heat;
    for (let i = 0; i < n; i++) {
      const p = at[i],
        s = speed[i];
      if (solidness > 0.5) {
        const [hx, hy, hz] = home[i];
        d.set(hx, hy, hz).sub(p);
        s.addScaledVector(d, dt * 34).multiplyScalar(Math.max(0, 1 - dt * 5));
        s.x += (roll() - 0.5) * shake * 60 * dt * 2.2;
        s.y += (roll() - 0.5) * shake * 60 * dt * 2.2;
        s.z += (roll() - 0.5) * shake * 60 * dt * 2.2;
      } else {
        s.y -= mix(7.5, 0, gas) * dt;
        s.x += (roll() - 0.5) * 9 * heat * dt * 3;
        s.z += (roll() - 0.5) * 9 * heat * dt * 3;
        s.y += (roll() - 0.5) * 7 * heat * dt * 3;
        const now = s.length() || 0.01;
        s.multiplyScalar(mix(1, cruise / now, Math.min(1, dt * 3)));
      }
      p.addScaledVector(s, dt);
    }
    // Neighbours keep their distance; in a liquid they also hold on a little.
    const near = r * 2 * 0.98;
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          d.copy(at[i]).sub(at[j]);
          const far = d.length();
          if (far >= near || far === 0) continue;
          d.multiplyScalar(((near - far) / far) * 0.5);
          at[i].add(d);
          at[j].sub(d);
          if (gas > 0.5 && k === 0) {
            const a = speed[i].clone();
            speed[i].lerp(speed[j], 0.8);
            speed[j].lerp(a, 0.8);
          }
        }
    for (let i = 0; i < n; i++) {
      const p = at[i],
        s = speed[i],
        out = Math.hypot(p.x, p.z);
      if (out > w - r) {
        const [nx, nz] = [p.x / out, p.z / out],
          into = s.x * nx + s.z * nz;
        p.x = nx * (w - r);
        p.z = nz * (w - r);
        if (into > 0) {
          s.x -= 1.9 * into * nx;
          s.z -= 1.9 * into * nz;
        }
      }
      if (p.y < r) {
        p.y = r;
        s.y = Math.abs(s.y) * 0.6;
      }
      if (p.y > h - r) {
        p.y = h - r;
        s.y = -Math.abs(s.y);
      }
    }
  };
  const paint = (T: number) => {
    for (let i = 0; i < n; i++) mesh.setMatrixAt(i, m.makeTranslation(at[i].x, at[i].y + base, at[i].z));
    mesh.instanceMatrix.needsUpdate = true;
    look.color.copy(tint.set('#4f8dff')).lerp(tint.clone().set('#ff7a4d'), ramp(T, -30, 150));
  };
  paint(temperature);
  const named = (T: number) => (T < 0 ? 'Solid (ice)' : T < 100 ? 'Liquid (water)' : 'Gas (steam)');
  return {
    root,
    parts: [
      { id: 'particles', objects: [mesh], anchor: () => new THREE.Vector3(at[n - 1].x, at[n - 1].y + base, at[n - 1].z).applyMatrix4(root.matrixWorld) },
      { id: 'container', objects: [container], anchor: [w, base + h * 0.8, 0] },
      { id: 'heater', objects: [heater], anchor: [-2.2, base - 0.35, 1] },
    ],
    view: [1.5, 3.2, 14],
    target: [0, 0, 0],
    floor: base - 0.62,
    sway: 0.2,
    frame: ({ dt, v, still }) => {
      const T = v.temperature ?? -30;
      temperature = still ? T : mix(temperature, T, Math.min(1, dt * 2.5));
      if (still) for (let k = 0; k < 90; k++) step(1 / 60, T);
      else if (dt > 0) for (let k = 0; k < 2; k++) step(Math.min(dt, 0.034) / 2, temperature);
      paint(temperature);
      coil.emissiveIntensity = 1.8 * ramp(temperature, -20, 120);
    },
    readings: (v) => [
      { label: 'State', value: named(v.temperature ?? -30) },
      { label: 'Typical speed of a particle', value: Math.round(Math.sqrt((3 * 8.314 * ((v.temperature ?? -30) + 273)) / 0.018)) + ' m/s' },
      { label: 'Pressure', value: '1 atmosphere' },
    ],
  };
};

export const circuit: Builder = ({ light }) => {
  const root = new THREE.Group();
  const y = 0;
  const board = solid(new THREE.BoxGeometry(8.6, 0.24, 5.4), clay(light ? '#c79a66' : '#8a6340', { grain: 1.2, mottle: 0.35, bump: 0.05 }), [0, y - 0.28, 0]);
  root.add(board);
  const copper = tissue('#e08a4a', { coat: 0.8, metal: 0.75, rough: 0.28, mottle: 0 });
  const [L, W] = [3.3, 1.8];
  // The loop, with rounded corners, starting at the battery's + end (right) and running anticlockwise from above.
  const loop: V3[] = [
    [1.15, y, W],
    [L - 0.4, y, W],
    [L, y, W - 0.4],
    [L, y, -W + 0.4],
    [L - 0.4, y, -W],
    [-L + 0.4, y, -W],
    [-L, y, -W + 0.4],
    [-L, y, W - 0.4],
    [-L + 0.4, y, W],
    [-1.15, y, W],
  ];
  const path = new THREE.CurvePath<THREE.Vector3>();
  for (let i = 1; i < loop.length; i++) path.add(new THREE.LineCurve3(new THREE.Vector3(...loop[i - 1]), new THREE.Vector3(...loop[i])));
  const wire = new THREE.Group();
  // Real gaps for the bulb (at the back) and the switch (on the left).
  const run = (...pts: V3[]) => wire.add(pipe(curve(pts, false, 0.05), 0.065, copper, 90, 12));
  run([1.15, y, W], [L - 0.35, y, W], [L, y, W - 0.35], [L, y, -W + 0.35], [L - 0.35, y, -W], [0.42, y, -W]);
  run([-0.42, y, -W], [-L + 0.35, y, -W], [-L, y, -W + 0.35], [-L, y, -0.62]);
  run([-L, y, 0.62], [-L, y, W - 0.35], [-L + 0.35, y, W], [-1.15, y, W]);
  root.add(wire);
  // The battery lies along the front.
  const battery = new THREE.Group();
  const wrap = canvasTexture(512, 256, (g) => {
    g.fillStyle = '#1e2330';
    g.fillRect(0, 0, 512, 256);
    g.fillStyle = '#ffb52e';
    g.fillRect(330, 0, 182, 256);
    g.fillStyle = '#ffffff';
    g.font = '700 110px "DM Sans", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const at of [64, 192]) {
      g.fillText('−', 90, at);
      g.fillStyle = '#1e2330';
      g.fillText('+', 430, at);
      g.fillStyle = '#ffffff';
    }
  });
  wrap.rotation = Math.PI / 2;
  wrap.center.set(0.5, 0.5);
  const can = solid(new THREE.CylinderGeometry(0.42, 0.42, 1.95, 48), skin('#ffffff', { map: wrap, rough: 0.35, coat: 0.6 }));
  can.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  battery.add(can, solid(new THREE.CylinderGeometry(0.15, 0.15, 0.2, 24).rotateZ(Math.PI / 2), clay('#d6dbe4', { metal: 0.9, rough: 0.25 }), [1.06, 0, 0]));
  battery.add(solid(new THREE.CylinderGeometry(0.38, 0.38, 0.06, 32).rotateZ(Math.PI / 2), clay('#d6dbe4', { metal: 0.9, rough: 0.25 }), [-1, 0, 0]));
  battery.position.set(0, 0.24, W);
  // The bulb stands at the back.
  const bulb = new THREE.Group();
  const outline = new THREE.SplineCurve(
    [
      [0.001, 1.62],
      [0.32, 1.55],
      [0.56, 1.28],
      [0.6, 1.0],
      [0.48, 0.68],
      [0.27, 0.42],
      [0.24, 0.24],
    ].map(([a, b]) => new THREE.Vector2(a, b)),
  );
  const glass = solid(new THREE.LatheGeometry(outline.getPoints(50), 64), film('#fff6dc', 0.1, { rim: 0.8 }), [0, 0, 0], false);
  const filament = lamp('#ffb03b', { glow: 0 });
  const coil: V3[] = Array.from({ length: 60 }, (_, i) => [-0.22 + (i / 59) * 0.44, 1.03 + Math.cos(i * 0.9) * 0.045, Math.sin(i * 0.9) * 0.045]);
  const post = clay('#c9cfda', { metal: 0.8, rough: 0.3 });
  bulb.add(
    solid(new THREE.CylinderGeometry(0.27, 0.25, 0.36, 32), clay('#b9c0cc', { metal: 0.9, rough: 0.3 }), [0, 0.12, 0]),
    pipe(curve(coil), 0.014, filament, 260, 6),
    pipe(curve([[-0.1, 0.25, 0], [-0.13, 0.7, 0], [-0.22, 1.03, 0]]), 0.014, post, 20, 6),
    pipe(curve([[0.1, 0.25, 0], [0.13, 0.7, 0], [0.22, 1.03, 0]]), 0.014, post, 20, 6),
    solid(new THREE.BoxGeometry(1.0, 0.16, 0.7), clay('#2c3242', { rough: 0.6 }), [0, -0.08, 0]),
    glass,
  );
  const glow = halo('#ffcf66', 5, 0);
  glow.position.y = 1.03;
  const shine = new THREE.PointLight('#ffcf7a', 0, 12, 1.6);
  shine.position.y = 1.1;
  bulb.add(glow, shine);
  bulb.position.set(0, 0, -W);
  // A knife switch on the left.
  const knife = new THREE.Group(),
    blade = new THREE.Group();
  blade.add(solid(new THREE.BoxGeometry(0.1, 0.09, 1.3), clay('#e2b05e', { metal: 0.85, rough: 0.25 }), [0, 0, 0.62]));
  blade.add(solid(new THREE.CapsuleGeometry(0.1, 0.32, 8, 18).rotateX(Math.PI / 2), clay('#d43c3c', { coat: 0.6, rough: 0.4 }), [0, 0.02, 1.42]));
  blade.position.set(0, 0.2, -0.62);
  knife.add(
    solid(new THREE.BoxGeometry(0.62, 0.12, 1.75), clay('#2c3242', { rough: 0.6 }), [0, -0.1, 0]),
    solid(new THREE.BoxGeometry(0.2, 0.36, 0.16), clay('#e2b05e', { metal: 0.85, rough: 0.25 }), [0, 0.08, -0.62]),
    solid(new THREE.BoxGeometry(0.2, 0.3, 0.16), clay('#e2b05e', { metal: 0.85, rough: 0.25 }), [0, 0.05, 0.62]),
    blade,
  );
  knife.position.set(-L, 0, 0);
  root.add(battery, bulb, knife);
  // Electrons leave the − end, so they run the loop backwards.
  const lifted = new THREE.CurvePath<THREE.Vector3>();
  for (let i = loop.length - 1; i > 0; i--) lifted.add(new THREE.LineCurve3(new THREE.Vector3(...loop[i]).setY(0.13), new THREE.Vector3(...loop[i - 1]).setY(0.13)));
  const charge = stream(lifted, { count: 56, color: '#4fb4ff', size: 0.24, seed: 2, front: false });
  root.add(charge.object);
  const current = (v: Readonly<Record<string, number>>) => ((v.closed ?? 1) >= 0.5 ? (v.voltage ?? 6) / Math.max(1, v.resistance ?? 6) : 0);
  let phase = 0,
    lever = 0,
    warm = 0;
  return {
    root,
    parts: [
      { id: 'battery', objects: [battery], anchor: [0, 0.5, W] },
      { id: 'bulb', objects: [bulb], anchor: [0.3, 1.3, -W] },
      { id: 'switch', objects: [knife], anchor: [-L, 0.35, 0.5] },
      { id: 'wire', objects: [wire], anchor: [L, 0.05, 0.3] },
      { id: 'electrons', objects: [charge.object], anchor: [1.9, 0.13, W] },
    ],
    view: [1.4, 6.4, 11.6],
    target: [0, 0.1, 0],
    floor: -0.41,
    sway: 0.16,
    frame: ({ dt, v, still }) => {
      const I = current(v),
        power = I * I * (v.resistance ?? 6);
      const k = still ? 1 : Math.min(1, dt * 9);
      lever = mix(lever, (v.closed ?? 1) >= 0.5 ? 0 : 1, k);
      blade.rotation.x = -0.85 * lever;
      phase += dt * I * 0.05;
      charge.run(phase);
      warm = mix(warm, clamp(Math.sqrt(power / 14)), still ? 1 : Math.min(1, dt * 7));
      filament.emissiveIntensity = warm * 5;
      glow.material.userData.opacity = warm * (light ? 0.75 : 1);
      glow.scale.setScalar(2.2 + warm * 3.6);
      shine.intensity = warm * 26;
    },
    readings: (v) => {
      const I = current(v);
      return [
        { label: 'Current', value: I.toFixed(2) + ' A' },
        { label: 'Ohm’s law', value: (v.voltage ?? 6) + ' V ÷ ' + (v.resistance ?? 6) + ' Ω = ' + ((v.voltage ?? 6) / Math.max(1, v.resistance ?? 6)).toFixed(2) + ' A' },
        { label: 'Bulb power', value: (I * I * (v.resistance ?? 6)).toFixed(1) + ' W' },
        ...((v.closed ?? 1) < 0.5 ? [{ label: 'Switch', value: 'open: no current flows' }] : []),
      ];
    },
  };
};

export const magnet: Builder = () => {
  const root = new THREE.Group();
  const half = 1.35;
  // Field of a bar magnet: a line of + poles at one end and − at the other, spread over the end faces.
  const poles = [-0.22, 0, 0.22].flatMap((y) => [-0.2, 0, 0.2].map((z) => [y, z]));
  const field = (p: THREE.Vector3, out = new THREE.Vector3()) => {
    out.set(0, 0, 0);
    for (const [y, z] of poles)
      for (const s of [1, -1]) {
        const dx = p.x - s * (half - 0.12),
          dy = p.y - y,
          dz = p.z - z,
          r3 = (dx * dx + dy * dy + dz * dz + 0.004) ** 1.5;
        out.x += (s * dx) / r3;
        out.y += (s * dy) / r3;
        out.z += (s * dz) / r3;
      }
    return out;
  };
  const block = (side: number, color: string, letter: string) => {
    const g = new THREE.Group();
    g.add(solid(new THREE.BoxGeometry(half, 0.78, 0.7), tissue(color, { coat: 0.8, mottle: 0.04, bump: 0 }), [(side * half) / 2, 0, 0]));
    const s = sign(letter, 0.7, '#ffffff');
    s.position.set((side * half) / 2, 0, 0.42);
    g.add(s);
    return g;
  };
  const north = block(1, '#e5383b', 'N'),
    south = block(-1, '#3a6fe0', 'S');
  root.add(north, south);
  // Follow the field out of the north pole until it comes home, at several strengths, all the way round.
  const lines = new THREE.Group(),
    runs: ReturnType<typeof stream>[] = [];
  const glow = lamp('#ffd65c', { glow: 0.55, opacity: 0.62 });
  const trace = (y: number, z: number) => {
    const p = new THREE.Vector3(half + 0.03, y, z),
      points = [p.clone()],
      b = new THREE.Vector3();
    for (let i = 0; i < 1500; i++) {
      field(p, b).normalize();
      p.addScaledVector(b, 0.045);
      if (i % 5 === 0) points.push(p.clone());
      if (p.length() > 9) break;
      if (p.x < -half + 0.05 && Math.abs(p.y) < 0.4 && Math.abs(p.z) < 0.36) break;
    }
    return points;
  };
  const around = 8;
  for (const [ring, r] of [0.1, 0.2, 0.31].entries())
    for (let k = 0; k < around; k++) {
      const q = ((k + (ring % 2) * 0.5) / around) * Math.PI * 2;
      const pts = trace(Math.cos(q) * r * 1.15, Math.sin(q) * r);
      if (pts.length < 6 || pts.at(-1)!.length() > 8.5) continue;
      const path = new THREE.CatmullRomCurve3(pts);
      const tube = solid(new THREE.TubeGeometry(path, 130, 0.014, 6), glow, [0, 0, 0], false);
      lines.add(tube);
      const s = stream(path, { count: 7, color: '#ffe89a', size: 0.17, soft: true, seed: ring * 9 + k });
      runs.push(s);
      lines.add(s.object);
    }
  root.add(lines);
  // Compasses that point along the field where they stand.
  const compasses = new THREE.Group();
  const needles = (
    [
      [2.6, 1.35, 0.6],
      [0, 2.15, 0.6],
      [-2.6, 1.35, 0.6],
      [-2.9, -0.9, 0.6],
      [0, -2.05, 0.6],
      [2.9, -0.9, 0.6],
    ] as V3[]
  ).map((at) => {
    const g = new THREE.Group();
    g.position.set(...at);
    g.add(solid(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 40).rotateX(Math.PI / 2), clay('#f7f3e8', { rough: 0.4, coat: 0.6 })));
    g.add(solid(new THREE.TorusGeometry(0.36, 0.04, 12, 48), clay('#c79a4b', { metal: 0.85, rough: 0.3 }), [0, 0, 0.05]));
    const needle = new THREE.Group();
    const half1 = solid(new THREE.ConeGeometry(0.075, 0.27, 4).rotateZ(-Math.PI / 2), clay('#e5383b'), [0.135, 0, 0.1]),
      half2 = solid(new THREE.ConeGeometry(0.075, 0.27, 4).rotateZ(Math.PI / 2), clay('#38435c'), [-0.135, 0, 0.1]);
    needle.add(half1, half2);
    g.add(needle);
    compasses.add(g);
    const b = field(g.position);
    return { needle, to: Math.atan2(b.y, b.x) };
  });
  root.add(compasses);
  return {
    root,
    parts: [
      { id: 'north-pole', objects: [north], anchor: [half * 0.7, -0.3, 0.36] },
      { id: 'south-pole', objects: [south], anchor: [-half * 0.7, -0.3, 0.36] },
      { id: 'field-lines', objects: [lines], anchor: [0, 1.5, 0] },
      { id: 'compasses', objects: [compasses], anchor: [2.6, 1.35, 0.7] },
    ],
    view: [0.8, 1.8, 13.4],
    sway: 0.34,
    frame: ({ t, v, still }) => {
      const s = v.strength ?? 1;
      runs.forEach((r) => r.run(t * 0.07 * Math.sqrt(s), clamp(0.35 + s * 0.35)));
      glow.userData.opacity = clamp(0.25 + s * 0.35, 0, 0.95);
      needles.forEach((n, i) => (n.needle.rotation.z = n.to + (still ? 0 : (0.09 / Math.max(0.35, s)) * Math.sin(t * 2.6 + i))));
    },
    readings: () => [{ label: 'Direction', value: 'out of N, round and into S' }],
  };
};
