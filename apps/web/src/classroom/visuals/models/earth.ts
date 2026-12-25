// The Earth and beyond: the planets in motion, the layers under our feet, a volcano cut open, and water going round.
import * as THREE from 'three';
import {
  ball,
  canvasTexture,
  clamp,
  clay,
  curve,
  dice,
  halo,
  lamp,
  mix,
  organic,
  blend,
  toBall,
  ramp,
  skin,
  solid,
  stream,
  taper,
  tissue,
  type Builder,
  type Part,
  type V3,
} from '../kit';
import { cloud, hills, land, rough, trees } from './terrain';

const load = (url: string) =>
  new Promise<THREE.Texture | undefined>((done) =>
    new THREE.TextureLoader().load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.wrapS = THREE.RepeatWrapping;
        t.anisotropy = 8;
        done(t);
      },
      undefined,
      () => done(undefined),
    ),
  );
function stars(count: number, seed: number) {
  const roll = dice(seed),
    at = new Float32Array(count * 3),
    tone = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const y = roll() * 2 - 1,
      q = roll() * Math.PI * 2,
      r = 70 + roll() * 40,
      s = Math.sqrt(1 - y * y),
      b = 0.35 + roll() ** 3 * 0.9;
    at.set([Math.cos(q) * s * r, y * r, Math.sin(q) * s * r], i * 3);
    tone.set([b, b * (0.9 + roll() * 0.1), b * (0.92 + roll() * 0.16)], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.BufferAttribute(tone, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true }));
}

/** A planet's face: bands for the giants, blotches and craters for the rocky ones. */
function surface(colors: string[], banded: boolean, seed: number, spot?: string) {
  return canvasTexture(512, 256, (g) => {
    const roll = dice(seed);
    const image = g.createImageData(512, 256),
      tones = colors.map((c) => new THREE.Color(c).convertLinearToSRGB());
    const c = new THREE.Color();
    for (let y = 0; y < 256; y++)
      for (let x = 0; x < 512; x++) {
        const q = (x / 512) * Math.PI * 2,
          [a, b] = [Math.cos(q) * 2.2 + 9, Math.sin(q) * 2.2 + 9],
          v = (y / 256) * 2 - 1;
        const swirl = rough(a * 1.6 + seed, b * 1.6 + v * 5);
        const k = banded
          ? clamp((hills(0.5, v * 7 + swirl * 0.35 + seed) * 0.5 + 0.5) * 0.8 + 0.2 * (rough(a * 2, v * 22 + b) * 0.5 + 0.5))
          : clamp(rough(a * 2.4 + seed, b * 2.4 + v * 4.5) * 0.75 + 0.5);
        const f = k * (tones.length - 1),
          i = Math.min(tones.length - 2, Math.floor(f));
        c.copy(tones[i]).lerp(tones[i + 1], f - i);
        image.data.set([c.r * 255, c.g * 255, c.b * 255, 255], (y * 512 + x) * 4);
      }
    g.putImageData(image, 0, 0);
    if (!banded)
      for (let i = 0; i < 60; i++) {
        const [x, y, r] = [roll() * 512, 30 + roll() * 196, 1.5 + roll() ** 3 * 9];
        g.fillStyle = '#00000026';
        g.beginPath();
        g.arc(x, y, r, 0, 7);
        g.fill();
        g.strokeStyle = '#ffffff22';
        g.stroke();
      }
    if (spot) {
      g.fillStyle = spot;
      g.beginPath();
      g.ellipse(330, 168, 34, 17, 0, 0, 7);
      g.fill();
    }
  });
}
type Planet = { id: string; r: number; far: number; days: number; tilt: number; colors: string[]; banded?: boolean; spot?: string };
const PLANETS: Planet[] = [
  { id: 'mercury', r: 0.17, far: 1.75, days: 88, tilt: 0, colors: ['#5b544f', '#9a9088', '#c9bfb4'] },
  { id: 'venus', r: 0.27, far: 2.45, days: 225, tilt: 3.1, colors: ['#c98a3c', '#efc27a', '#fae6b8'], banded: true },
  { id: 'earth', r: 0.29, far: 3.25, days: 365.25, tilt: 0.41, colors: ['#1d4f91', '#3f8f5a', '#e8e4d8'] },
  { id: 'mars', r: 0.21, far: 4.0, days: 687, tilt: 0.44, colors: ['#7f3316', '#c65a2c', '#eda36f'] },
  { id: 'jupiter', r: 0.74, far: 5.45, days: 4331, tilt: 0.05, colors: ['#8f5f3f', '#d9b48c', '#f3e3c9', '#b57a52'], banded: true, spot: '#b4472ecc' },
  { id: 'saturn', r: 0.6, far: 7.2, days: 10747, tilt: 0.47, colors: ['#b8935a', '#ead3a0', '#f7ebcd'], banded: true },
  { id: 'uranus', r: 0.43, far: 8.75, days: 30589, tilt: 1.71, colors: ['#8fdfe3', '#b9f0f0', '#d9fbfa'], banded: true },
  { id: 'neptune', r: 0.42, far: 10.0, days: 59800, tilt: 0.49, colors: ['#1f3fa8', '#3f6fe8', '#7fa9ff'], banded: true },
];
export const solarSystem: Builder = async ({ light }) => {
  const root = new THREE.Group();
  if (!light) root.add(stars(900, 3));
  const day = await load('/media/earth-day.webp');
  const sun = new THREE.Group();
  const fire = surface(['#ff8a1f', '#ffc13b', '#fff0a8'], false, 8);
  sun.add(
    new THREE.Mesh(new THREE.SphereGeometry(1.02, 56, 40), new THREE.MeshBasicMaterial({ map: fire, color: new THREE.Color('#ffffff').multiplyScalar(1.25) })),
    halo('#ffb53d', 5, 0.85),
    halo('#ffdf8c', 3, 0.7),
  );
  const glare = new THREE.PointLight('#fff0d6', 160, 60, 1.7);
  root.add(sun, glare);
  const ringTone = light ? '#5b6b8f' : '#8fa9d9';
  const made = PLANETS.map((p, i) => {
    const holder = new THREE.Group(),
      map = p.id === 'earth' && day ? day : surface(p.colors, !!p.banded, i + 2, p.spot);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(p.r, 44, 32), skin('#ffffff', { map, rough: 0.85, rim: 0.3, rimColor: p.colors.at(-1) }));
    const lean = new THREE.Group();
    lean.rotation.z = p.tilt;
    lean.add(globe);
    if (p.id === 'saturn') {
      const bands = canvasTexture(256, 4, (g) => {
        for (let x = 0; x < 256; x++) {
          const k = x / 256,
            gap = k > 0.62 && k < 0.7;
          g.fillStyle = 'rgba(' + [235, 215, 170].map((c) => Math.round(c * (0.75 + 0.25 * hills(k * 26, 1)))).join(',') + ',' + (gap ? 0.06 : 0.55 + 0.35 * hills(k * 15, 4)) + ')';
          g.fillRect(x, 0, 1, 4);
        }
      });
      const shape = new THREE.RingGeometry(p.r * 1.3, p.r * 2.25, 120, 1),
        uv = shape.attributes.uv,
        at = shape.attributes.position;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (Math.hypot(at.getX(k), at.getY(k)) / p.r - 1.3) / 0.95, 0.5);
      const ring = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ map: bands, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      lean.add(ring);
    }
    holder.add(lean);
    if (p.id === 'earth') {
      const moon = new THREE.Group();
      moon.add(ball(0.075, clay('#c9c6c0', { grain: 20, mottle: 0.4 }), [0.52, 0, 0], 18));
      holder.add(moon);
      holder.userData.moon = moon;
    }
    const orbit = new THREE.Mesh(
      new THREE.TorusGeometry(p.far, 0.011, 6, 200).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: ringTone, transparent: true, opacity: 0.38 }),
    );
    root.add(holder, orbit);
    return { ...p, holder, globe, start: [0.6, 2.4, -0.5, 3.6, 0.35, 2.75, 5.1, 3.9][i] };
  });
  // Rocks between Mars and Jupiter.
  const roll = dice(12),
    belt = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.02, 0), clay('#9d9488', { flat: true }), 420),
    m = new THREE.Matrix4();
  for (let i = 0; i < 420; i++) {
    const q = roll() * Math.PI * 2,
      r = 4.52 + roll() * 0.32,
      s = 0.5 + roll() * 1.3;
    belt.setMatrixAt(i, m.makeScale(s, s, s).setPosition(Math.cos(q) * r, (roll() - 0.5) * 0.12, Math.sin(q) * r));
  }
  root.add(belt);
  let years = 0;
  return {
    root,
    parts: [
      { id: 'sun', objects: [sun], anchor: [0, 0.7, 0.5] },
      ...made.map((p): Part => ({ id: p.id, objects: [p.holder], anchor: () => p.holder.getWorldPosition(new THREE.Vector3()) })),
    ],
    view: [0, 9.2, 20],
    target: [0, -0.4, 0],
    frame: ({ dt, t, v }) => {
      // One Earth year every 14 seconds at normal speed; every other planet keeps its true pace beside it.
      years += (dt * (v.speed ?? 1)) / 14;
      for (const p of made) {
        const q = p.start + (years * Math.PI * 2 * 365.25) / p.days;
        p.holder.position.set(Math.cos(q) * p.far, 0, -Math.sin(q) * p.far);
        p.globe.rotation.y = t * 0.5;
        const moon = p.holder.userData.moon as THREE.Object3D | undefined;
        if (moon) moon.rotation.y = years * Math.PI * 2 * 13.37;
      }
      belt.rotation.y = years * 1.4;
      sun.rotation.y = t * 0.05;
    },
    readings: () => [{ label: 'Not to scale', value: 'real planets are far smaller and much farther apart' }],
  };
};

export const earthLayers: Builder = async () => {
  const root = new THREE.Group();
  const [day, clouds] = await Promise.all([load('/media/earth-day.webp'), load('/media/earth-clouds.webp')]);
  const start = Math.PI,
    sweep = Math.PI * 1.5;
  /** A ball with the quarter that faces the student taken out. */
  const opened = (r: number) => {
    const g = new THREE.SphereGeometry(r, 96, 64, start, sweep),
      uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, (start + uv.getX(i) * sweep) / (Math.PI * 2));
    return g;
  };
  /** The two flat faces of a layer where it was cut, shaded from its outer to its inner colour. */
  const faces = (inner: number, outer: number, from: string, to: string, glow: number) => {
    const g = new THREE.Group();
    const flat = new THREE.RingGeometry(inner, outer, 72, 10, -Math.PI / 2, Math.PI),
      at = flat.attributes.position,
      color = new Float32Array(at.count * 3),
      [a, b] = [new THREE.Color(from), new THREE.Color(to)],
      c = new THREE.Color();
    for (let i = 0; i < at.count; i++) {
      c.copy(b).lerp(a, clamp((Math.hypot(at.getX(i), at.getY(i)) - inner) / (outer - inner)));
      color.set([c.r, c.g, c.b], i * 3);
    }
    flat.setAttribute('color', new THREE.BufferAttribute(color, 3));
    const look = skin('#ffffff', { vertexColors: true, side: THREE.DoubleSide, rough: 0.8, grain: 3, mottle: 0.45, rim: 0 });
    look.emissive.set(to);
    look.emissiveIntensity = glow;
    g.add(new THREE.Mesh(flat, look));
    const other = new THREE.Mesh(flat, look);
    other.rotation.y = -Math.PI / 2;
    g.add(other);
    return g;
  };
  // Radii to scale (the crust is drawn about three times too thick, or it could not be seen).
  const R = 3,
    moho = 2.92,
    core = 1.64,
    heartOf = 0.575;
  const crust = new THREE.Group(),
    mantle = new THREE.Group(),
    outer = new THREE.Group(),
    inner = new THREE.Group();
  crust.add(solid(opened(R), skin('#ffffff', { map: day, rough: 0.75, rim: 0.5, rimColor: '#7fb6ff' })));
  if (clouds) {
    const veil = new THREE.Mesh(opened(R * 1.012), new THREE.MeshStandardMaterial({ alphaMap: clouds, color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }));
    crust.add(veil);
  }
  crust.add(faces(moho, R, '#5b3d2a', '#8a5a3a', 0.02));
  mantle.add(solid(opened(moho), tissue('#b8401c', { coat: 0, side: THREE.DoubleSide })), faces(core, moho, '#a8321a', '#ff8a2e', 0.12));
  outer.add(solid(opened(core), lamp('#ff9a1f', { glow: 0.35 })), faces(heartOf, core, '#ffa01f', '#ffd84a', 0.4));
  inner.add(solid(new THREE.SphereGeometry(heartOf, 56, 40), lamp('#fff3bf', { glow: 0.75 })), halo('#ffe08a', 2.6, 0.55));
  // Slow currents: hot rock rising and cool rock sinking in the mantle, faster swirls of liquid iron in the core.
  const swirls = [
    ...[-1.05, -0.35, 0.35, 1.05].map((q, i) => ({ q, r: 2.28, size: 0.44, dir: i % 2 ? 1 : -1, home: mantle, color: '#ffc27a', count: 22 })),
    ...[-0.95, 0, 0.95].map((q, i) => ({ q, r: 1.12, size: 0.3, dir: i % 2 ? 1 : -1, home: outer, color: '#fffbe0', count: 16 })),
  ].flatMap((s, i) =>
    [0, 1].map((face) => {
      const pts = Array.from({ length: 12 }, (_, k): V3 => {
        const a = (k / 12) * Math.PI * 2 * s.dir;
        const [r, side] = [s.r + Math.cos(a) * s.size, Math.sin(a) * s.size * 0.95];
        const [x, y] = [Math.cos(s.q) * r - Math.sin(s.q) * side, Math.sin(s.q) * r + Math.cos(s.q) * side];
        return face ? [0.02, y, x] : [x, y, 0.02];
      });
      const flow = stream(curve(pts, true), { count: s.count, color: s.color, size: 0.16, soft: true, loop: true, seed: i });
      s.home.add(flow.object);
      return { flow, speed: s.home === outer ? 0.13 : 0.035 };
    }),
  );
  const layers = [crust, mantle, outer, inner];
  root.add(...layers);
  const far = [-2.5, -0.9, 0.9, 2.9];
  const spot = (g: THREE.Group, p: V3) => () => g.localToWorld(new THREE.Vector3(...p));
  return {
    root,
    parts: [
      { id: 'crust', objects: [crust], out: false, anchor: spot(crust, [-1.15, 2.55, 1.05]) },
      { id: 'mantle', objects: [mantle], out: false, anchor: spot(mantle, [1.75, 1.45, 0.02]) },
      { id: 'outer-core', objects: [outer], out: false, anchor: spot(outer, [0.95, -0.6, 0.02]) },
      { id: 'inner-core', objects: [inner], out: false, anchor: spot(inner, [0.2, 0.25, 0.48]) },
    ],
    view: [6.6, 3.6, 10.4],
    sway: 0.12,
    frame: ({ t, v }) => {
      const k = clamp(v.explode ?? 0);
      layers.forEach((g, i) => (g.position.x = far[i] * k * 0.8) && (g.position.z = -far[i] * k * 0.35));
      if (!k) for (const g of layers) g.position.set(0, 0, 0);
      for (const s of swirls) s.flow.run(t * s.speed);
    },
    readings: () => [
      { label: 'To the centre', value: '6,371 km' },
      { label: 'Temperature there', value: 'over 5,000 °C' },
    ],
  };
};

export const volcano: Builder = () => {
  const root = new THREE.Group(),
    roll = dice(14);
  const top = 2.55,
    base = -3.3;
  /** The height of the mountain at a distance from its middle: steep near the top, with a crater. */
  const slope = (r: number) => {
    const cone = -1.05 + 3.9 * Math.exp(-r / 1.45);
    return r < 0.5 ? mix(top - 0.62, top - 0.12, ramp(r, 0.12, 0.5)) : Math.min(top - 0.1, cone);
  };
  const height = (x: number, z: number) => {
    const r = Math.hypot(x, z);
    return slope(r) + 0.1 * rough(x * 1.5, z * 1.5) * ramp(r, 0.4, 1.4) + 0.05 * hills(Math.atan2(z, x) * 7, r) * ramp(r, 0.5, 1.2) * (1 - ramp(r, 2.5, 4));
  };
  const ground = land({
    x: [-4.6, 4.6],
    z: [-3.6, 0],
    height,
    base,
    cells: 150,
    strata: ['#7b5a41', '#6a4c39', '#5a4133', '#4b372d', '#3e2e28'],
    color: (x, z, y, steep) => {
      const c = new THREE.Color('#5f8f48').lerp(new THREE.Color('#7d6a55'), clamp(ramp(y, -0.75, 0.5) + steep * 0.12));
      c.lerp(new THREE.Color('#4a4240'), ramp(y, 0.6, 2.2));
      return c.multiplyScalar(0.9 + 0.2 * hills(x * 3, z * 3));
    },
  });
  root.add(ground);
  // The cut face: layers of ash and lava laid down one eruption after another, over older rock.
  const layers = new THREE.Group();
  const tones = ['#8d8279', '#5a3a33', '#a1968a', '#6b4238', '#8a7f77', '#4f342f', '#998d82', '#5f3d35'];
  const n = tones.length;
  for (let k = 0; k < n; k++) {
    const line = (q: number, x: number) => {
      const r = Math.abs(x),
        y = height(x, 0);
      return mix(-1.35 - 0.05 * r, y, q) + (q > 0 && q < 1 ? 0.03 * hills(x * 2, q * 20) : 0);
    };
    const [a, b] = [1 - k / n, 1 - (k + 1) / n];
    const s = new THREE.Shape();
    const xs = Array.from({ length: 91 }, (_, i) => -4.6 + (9.2 * i) / 90);
    xs.forEach((x, i) => (i ? s.lineTo(x, line(a, x)) : s.moveTo(x, line(a, x))));
    [...xs].reverse().forEach((x) => s.lineTo(x, line(b, x)));
    const strip = solid(new THREE.ShapeGeometry(s), clay(tones[k], { grain: 5, mottle: 0.45, side: THREE.DoubleSide }), [0, 0, 0.012]);
    layers.add(strip);
  }
  root.add(layers);
  // Melted rock: the chamber, the pipe, a side vent and the pool in the crater.
  const hot = lamp('#ff5a14', { glow: 0.95, grain: 2.6, mottle: 0.9, rough: 0.7, rim: 0.5, rimColor: '#ffd24a' });
  const chamberShape = organic(
    (x, y, z) => {
      let d = toBall(x / 1.55, (y + 2.45) * 1.45, z * 1.3, [0, 0, 0], 1.0);
      d = blend(d, toBall(x, y, z, [1.1, -2.2, 0], 0.5), 0.35);
      d = blend(d, toBall(x, y, z, [-1.15, -2.6, 0], 0.45), 0.35);
      return Math.max(d, -z - 0.05) + 0.05 * hills(x * 3, y * 3);
    },
    [-2.4, -3.3, -0.2],
    [2.4, -1.4, 1.1],
    52,
  );
  const chamber = new THREE.Group();
  chamber.add(solid(chamberShape, hot, [0, 0, -0.12], false), halo('#ff7a2e', 4.6, 0.4));
  chamber.children[1].position.set(0, -2.4, 0.4);
  const vent = new THREE.Group();
  const ventCold = solid(taper([[0, -1.7, 0.02, 0.24], [0.06, -0.6, 0.02, 0.17], [-0.04, 0.7, 0.02, 0.15], [0, top - 0.55, 0.02, 0.21]], 60, 18), clay('#3a2320', { rim: 0.1 }), [0, 0, 0], false);
  const rise = solid(taper([[0, -1.8, 0.1, 0.2], [0.06, -0.6, 0.1, 0.145], [-0.04, 0.7, 0.1, 0.125], [0, top - 0.5, 0.1, 0.18]], 90, 18), hot, [0, 0, 0], false);
  const riseIndex = rise.geometry.index!.count;
  const side = solid(taper([[0.04, -0.7, 0.05, 0.08], [0.7, -0.15, 0.05, 0.06], [1.35, 0.42, 0.05, 0.05]], 40, 12), hot, [0, 0, 0], false);
  vent.add(ventCold, rise, side);
  const crater = solid(new THREE.TorusGeometry(0.56, 0.09, 12, 48, Math.PI).rotateX(-Math.PI / 2), clay('#3f3532', { grain: 6, bump: 0.3 }), [0, top - 0.13, 0]);
  const pool = solid(new THREE.CircleGeometry(0.42, 32, 0, Math.PI).rotateX(-Math.PI / 2), hot, [0, top - 0.5, 0], false);
  root.add(chamber, vent, crater, pool);
  // Rivers of lava down the slopes.
  const lava = new THREE.Group();
  const flows = [-0.35, -1.15, -1.95, -2.8].map((q, i) => {
    const pts = Array.from({ length: 9 }, (_, k) => {
      const r = 0.42 + (k / 8) * (1.9 + (i % 2) * 0.7),
        a = q + 0.16 * Math.sin(k * 0.9 + i);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      return [x, height(x, z) + 0.02, z, mix(0.1, 0.17, k / 8)] as const;
    });
    const mesh = solid(taper(pts, 70, 10), hot, [0, 0, 0], false);
    lava.add(mesh);
    return { mesh, count: mesh.geometry.index!.count };
  });
  const drops = Array.from({ length: 70 }, () => ({ q: roll() * Math.PI * 2, out: 0.25 + roll() * 0.95, up: 3.1 + roll() * 2.4, at: roll(), size: 0.4 + roll() * 0.9 }));
  const bombs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.06, 1), lamp('#ff8a2e', { glow: 1.6 }), drops.length);
  bombs.frustumCulled = false;
  lava.add(bombs);
  root.add(lava);
  // The ash column: puffs that rise, swell and drift with the wind.
  const puffs = Array.from({ length: 70 }, (_, i) => ({ at: i / 70 + roll() * 0.01, q: roll() * Math.PI * 2, r: roll(), size: 0.75 + roll() * 0.6 }));
  const puff = new THREE.IcosahedronGeometry(0.42, 3),
    pp = puff.attributes.position;
  for (let i = 0; i < pp.count; i++) {
    const k = 1 + 0.22 * hills(pp.getX(i) * 6, pp.getY(i) * 6 + pp.getZ(i) * 5);
    pp.setXYZ(i, pp.getX(i) * k, pp.getY(i) * k, pp.getZ(i) * k);
  }
  puff.computeVertexNormals();
  const ash = new THREE.InstancedMesh(puff, clay('#6d6865', { grain: 4, mottle: 0.4, rim: 0.12, rimColor: '#ffb27a' }), puffs.length);
  ash.frustumCulled = false;
  ash.castShadow = true;
  const ashGroup = new THREE.Group();
  ashGroup.add(ash);
  root.add(ashGroup);
  root.add(trees(Array.from({ length: 34 }, () => {
    const x = (roll() < 0.5 ? -1 : 1) * (2.5 + roll() * 1.9),
      z = -0.25 - roll() * 3.1;
    return { at: [x, height(x, z), z] as V3, size: 0.55 + roll() * 0.4 };
  }), '#3f7a3c'));
  const feed = stream(curve([[0, -2.5, 0.75], [0.03, -1.4, 0.5], [0.06, -0.5, 0.35], [-0.04, 0.8, 0.35], [0, top - 0.4, 0.35]]), { count: 40, color: '#ffe28a', size: 0.2, soft: true, spread: 0.07, seed: 2 });
  chamber.add(feed.object);
  const glow = new THREE.PointLight('#ff6a1f', 0, 9, 1.6);
  glow.position.set(0, top + 0.5, 0.4);
  root.add(glow);
  let force = 0.35,
    run = 0;
  const m = new THREE.Matrix4();
  return {
    root,
    parts: [
      { id: 'magma-chamber', objects: [chamber], anchor: [0.9, -2.3, 0.8] },
      { id: 'vent', objects: [vent], anchor: [0.05, 0.1, 0.25] },
      { id: 'crater', objects: [crater, pool], anchor: [0.5, top - 0.1, -0.1] },
      { id: 'lava', objects: [lava], anchor: [-0.95, height(-0.95, -0.35) + 0.1, -0.35] },
      { id: 'ash-cloud', objects: [ashGroup], anchor: [0.7, top + 1.7, 0] },
      { id: 'rock-layers', objects: [layers], anchor: [-1.7, -0.45, 0.05] },
    ],
    view: [2.2, 3.1, 15],
    target: [0, 0.55, 0],
    sway: 0.18,
    floor: base - 0.02,
    frame: ({ dt, t, v, still }) => {
      const want = clamp((v.pressure ?? 35) / 100);
      force = still ? want : mix(force, want, Math.min(1, dt * 1.8));
      const filled = ramp(force, 0.12, 0.62),
        burst = ramp(force, 0.66, 0.92),
        smoke = Math.max(0.12 * ramp(force, 0.25, 0.5), burst);
      run += dt * (0.05 + 0.32 * force);
      feed.run(run, 0.3 + 0.7 * force);
      rise.geometry.setDrawRange(0, Math.floor((riseIndex / 3) * filled) * 3);
      side.visible = force > 0.6;
      pool.visible = force > 0.6;
      flows.forEach((f, i) => f.mesh.geometry.setDrawRange(0, Math.floor((f.count / 3) * clamp(burst * 1.25 - i * 0.08)) * 3));
      lava.visible = burst > 0.02;
      hot.emissiveIntensity = 0.75 + 0.45 * force + 0.12 * Math.sin(t * 3.1);
      drops.forEach((d, i) => {
        const life = 1.55,
          s = ((t * 0.62 + d.at) % 1) * life;
        const y = top - 0.3 + d.up * s * 1.12 - 3.9 * s * s,
          [x, z] = [Math.cos(d.q) * d.out * s, Math.sin(d.q) * d.out * s];
        const alive = burst > 0.05 && i / drops.length < burst && y > height(x, z) - 0.05;
        const k = alive ? d.size : 0.0001;
        bombs.setMatrixAt(i, m.makeScale(k, k, k).setPosition(x, y, z));
      });
      bombs.instanceMatrix.needsUpdate = true;
      puffs.forEach((p, i) => {
        const u = (p.at + run * 0.55) % 1,
          up = u ** 0.75 * (1.1 + 2.35 * burst),
          spread = 0.12 + 1.35 * u ** 1.7 * burst + 0.2 * u;
        const k = (i / puffs.length < smoke * 1.05 ? 1 : 0.0001) * p.size * mix(0.32, 1.5, u) * ramp(u, 0, 0.05) * (1 - ramp(u, 0.84, 1)) * mix(0.45, 1, burst);
        ash.setMatrixAt(i, m.makeRotationY(p.q + t * 0.2).scale(new THREE.Vector3(k + 1e-4, k + 1e-4, k + 1e-4)).setPosition(Math.cos(p.q) * p.r * spread + 0.75 * u * u, top - 0.2 + up, Math.sin(p.q) * p.r * spread));
      });
      ash.instanceMatrix.needsUpdate = true;
      glow.intensity = 26 * burst + 5 * ramp(force, 0.5, 0.7);
      root.position.x = burst > 0.1 && !still ? Math.sin(t * 47) * 0.012 * burst : 0;
    },
    readings: (v) => {
      const p = v.pressure ?? 35;
      return [
        { label: 'Now', value: p < 25 ? 'sleeping' : p < 66 ? 'magma is rising' : p < 80 ? 'it begins to erupt' : 'a full eruption' },
        { label: 'Magma', value: '700–1,200 °C' },
      ];
    },
  };
};

export const waterCycle: Builder = ({ light }) => {
  const root = new THREE.Group(),
    roll = dice(9);
  const level = -0.95;
  // Sea on the left, a beach, plains, then mountains on the right with a river valley running back down.
  const river: V3[] = [
    [3.55, 1.25, -1.0],
    [2.75, 0.55, -0.55],
    [2.05, -0.05, 0.2],
    [1.2, -0.42, 0.35],
    [0.3, -0.66, 0.75],
    [-0.6, -0.86, 0.6],
    [-1.35, -0.98, 0.8],
  ];
  const course = curve(river),
    bed = course.getPoints(70);
  const height = (x: number, z: number) => {
    const inland = ramp(x, -1.9, 0.4),
      peaks = ramp(x, 1.1, 3.5);
    let y = mix(-2.0, -0.62, inland) + 0.09 * rough(x * 1.4 + 3, z * 1.4) * inland;
    y += peaks * (1.55 + 1.35 * rough(x * 0.75 + 1.7, z * 0.85 + 4.2) + 0.35 * Math.abs(hills(x * 2.2, z * 2.2)));
    let near = 9,
      depth = 0;
    for (const p of bed) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < near) {
        near = d;
        depth = p.y;
      }
    }
    return mix(Math.min(depth - 0.05, y), y, ramp(near, 0.1, 0.75));
  };
  root.add(
    land({
      x: [-4.7, 4.7],
      z: [-2.5, 2.1],
      height,
      base: -3.1,
      cells: 130,
      strata: ['#8d6b48', '#a58358', '#5e6f86', '#5b4a3d', '#48392f'],
      color: (x, z, y, steep) => {
        const c = new THREE.Color('#e2c78d');
        c.lerp(new THREE.Color('#6fae4c'), ramp(y, -0.86, -0.62));
        c.lerp(new THREE.Color('#8a8073'), clamp(ramp(y, 0.4, 1.3) + ramp(steep, 1, 2.2) * 0.8));
        c.lerp(new THREE.Color('#ffffff'), ramp(y + 0.25 * hills(x * 4, z * 4), 1.55, 2.0));
        return c;
      },
    }),
  );
  const waves = new THREE.PlaneGeometry(4.6, 4.58, 60, 60).rotateX(-Math.PI / 2);
  const seaTop = new THREE.Mesh(waves, tissue('#2f8fd6', { rough: 0.12, coat: 1, mottle: 0.25, grain: 1.2, bump: 0.05, opacity: 0.88, rim: 0.3, rimColor: '#bfe6ff' }));
  seaTop.position.set(-2.38, level, -0.2);
  const face = (w: number) => new THREE.PlaneGeometry(w, 1.02);
  const deep = tissue('#1f6fb5', { rough: 0.2, coat: 0.8, opacity: 0.62, mottle: 0.1, side: THREE.DoubleSide });
  const front = new THREE.Mesh(face(3.35), deep);
  front.position.set(-3.02, level - 0.52, 2.09);
  const left = new THREE.Mesh(face(4.58), deep);
  left.position.set(-4.68, level - 0.52, -0.2);
  left.rotation.y = -Math.PI / 2;
  const sea = new THREE.Group();
  sea.add(seaTop, front, left);
  root.add(sea);
  root.add(
    trees(
      Array.from({ length: 200 }, () => [-0.4 + roll() * 3.3, -2.3 + roll() * 4.2] as const)
        .filter(([x, z]) => height(x, z) > -0.62 && height(x, z) < 0.55 && bed.every((p) => Math.hypot(p.x - x, p.z - z) > 0.32))
        .slice(0, 75)
        .map(([x, z]) => ({ at: [x, height(x, z), z] as V3, size: 0.5 + roll() * 0.45 })),
    ),
  );
  const flowing = new THREE.Group();
  const water = tissue('#4fb2f0', { rough: 0.12, coat: 1, mottle: 0.2 });
  const ribbon = solid(taper(river.map((p, i) => [p[0], p[1] - 0.02, p[2], mix(0.05, 0.17, i / 6)] as const), 120, 12), water, [0, 0, 0], false);
  ribbon.scale.y = 1;
  const rush = stream(course, { count: 60, color: '#e9f7ff', size: 0.13, spread: 0.06, soft: true, seed: 5 });
  rush.object.position.y = 0.1;
  flowing.add(ribbon, rush.object);
  root.add(flowing);
  const sun = new THREE.Group();
  sun.position.set(-3.5, 3.5, -1.6);
  sun.add(ball(0.55, lamp('#ffcf3f', { glow: 1.5 })), halo('#ffd25a', 4.2, light ? 0.55 : 0.85));
  root.add(sun);
  // Vapour climbs from the sea, clouds form and drift to the mountains, and rain falls there.
  const vapour = new THREE.Group();
  const climbs = Array.from({ length: 7 }, (_, i) => {
    const x = -4.1 + i * 0.42,
      z = -1.5 + (i % 3) * 1.3;
    return stream(curve([[x, level, z], [x + 0.15, level + 1.1, z], [x - 0.05, level + 2.1, z], [x + 0.5, level + 3.35, z * 0.6 - 0.2]]), { count: 16, color: '#bfe9ff', size: 0.3, soft: true, spread: 0.08, seed: i + 1 });
  });
  vapour.add(...climbs.map((s) => s.object));
  root.add(vapour);
  const sky = new THREE.Group();
  const clouds = [0, 1, 2, 3].map((i) => {
    const c = cloud(i + 2, 1.05 + (i % 2) * 0.3);
    sky.add(c);
    return c;
  });
  const storm = cloud(21, 1.7, '#aab4c6');
  storm.position.set(3.0, 3.0, -0.4);
  sky.add(storm);
  root.add(sky);
  const drops = Array.from({ length: 150 }, () => [1.6 + roll() * 2.7, roll(), -1.3 + roll() * 1.9] as const);
  const streak = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 5), lamp('#8fd0ff', { glow: 0.6 }), drops.length);
  streak.frustumCulled = false;
  const rain = new THREE.Group();
  rain.add(streak);
  root.add(rain);
  const under = new THREE.Group();
  const seep = [0.6, 1.5, 2.6].map((x, i) =>
    stream(curve([[x + 0.9, -0.9, 2.14], [x + 0.35, -1.45, 2.14], [x - 0.7, -1.75, 2.14], [x - 2, -1.82, 2.14]]), { count: 18, color: '#4db4ff', size: 0.17, spread: 0.03, seed: i + 8 }),
  );
  under.add(...seep.map((s) => s.object));
  root.add(under);
  const m = new THREE.Matrix4(),
    grounds = drops.map(([x, , z]) => height(x, z));
  const seaAt = waves.attributes.position as THREE.BufferAttribute;
  let run = 0.2;
  return {
    root,
    parts: [
      { id: 'sun', objects: [sun], anchor: [-3.5, 3.5, -1.2] },
      { id: 'sea', objects: [sea], anchor: [-3.4, level, 1.6] },
      { id: 'evaporation', objects: [vapour], anchor: [-2.7, 0.7, 0.3] },
      { id: 'condensation', objects: [sky], anchor: [0.2, 3.1, 0] },
      { id: 'precipitation', objects: [rain], anchor: [3.1, 2.1, 0.2] },
      { id: 'runoff', objects: [flowing], anchor: [1.2, -0.35, 0.35] },
      { id: 'groundwater', objects: [under], anchor: [1.1, -1.65, 2.14] },
    ],
    view: [0.8, 4.4, 14.8],
    target: [0, 0.35, 0],
    sway: 0.2,
    floor: -3.12,
    frame: ({ dt, t, v }) => {
      const heat = clamp((v.heat ?? 60) / 100);
      run += dt * (0.02 + 0.13 * heat);
      sun.scale.setScalar(0.65 + 0.45 * heat);
      climbs.forEach((s, i) => s.run(run + i * 0.13, 0.1 + heat));
      clouds.forEach((c, i) => {
        // Born over the sea, blown inland, merged into the storm.
        const u = (run * 0.5 + i / 4) % 1;
        c.position.set(mix(-3.1, 2.5, u), 2.75 + 0.35 * Math.sin(u * 3 + i), -0.7 + (i % 3) * 0.45);
        c.scale.setScalar(Math.max(0.001, mix(0.2, 0.85, ramp(u, 0, 0.3)) * (1 - ramp(u, 0.85, 1)) * (0.45 + 0.6 * heat)));
      });
      storm.scale.setScalar(0.5 + 0.55 * heat);
      drops.forEach(([x, at, z], i) => {
        const u = (at + t * 1.15) % 1,
          y = mix(2.95, grounds[i], u),
          k = i / drops.length < heat ? 1 : 0.0001;
        streak.setMatrixAt(i, m.makeScale(k, k, k).setPosition(x, y, z));
      });
      streak.instanceMatrix.needsUpdate = true;
      rush.run(t * 0.09 + run * 0.5);
      seep.forEach((s) => s.run(run * 0.5));
      for (let i = 0; i < seaAt.count; i++) seaAt.setY(i, 0.025 * Math.sin(seaAt.getX(i) * 4 + t * 1.6) + 0.02 * Math.sin(seaAt.getZ(i) * 5 - t * 1.2));
      seaAt.needsUpdate = true;
      waves.computeVertexNormals();
    },
    readings: () => [
      { label: 'Time spent in the air', value: 'about 9 days for a water molecule' },
      { label: 'In the sea', value: 'thousands of years' },
    ],
  };
};
