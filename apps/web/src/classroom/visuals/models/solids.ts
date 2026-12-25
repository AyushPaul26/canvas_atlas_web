// Solid shapes to stretch and unfold. The faces carry a one-centimetre grid, so area can be counted, and the numbers
// under the shape are worked out from the same sizes the shape is drawn with.
import * as THREE from 'three';
import { ball, canvasTexture, clamp, curve, lamp, mix, pipe, skin, type Builder, type Reading, type Values, type V3 } from '../kit';

type Kind = 'cuboid' | 'cube' | 'cylinder' | 'cone' | 'sphere' | 'pyramid';
const f = (n: number) => String(+n.toFixed(1));
const f2 = (n: number) => String(+n.toFixed(2));

/** Sizes the drawing uses, whatever the shape needs. */
const sizes = (kind: Kind, v: Values) => ({
  w: v.width ?? 4,
  d: kind === 'cuboid' ? (v.depth ?? 3) : (v.width ?? 4),
  h: kind === 'cube' ? (v.width ?? 4) : (v.height ?? 3.4),
  r: v.radius ?? 1.8,
});
export function solidReadings(kind: Kind, v: Values): Reading[] {
  const { w, d, h, r } = sizes(kind, v),
    pi = Math.PI;
  const volume = (text: string, n: number) => ({ label: 'Volume', value: text + ' = ' + f2(n) + ' cm³' }),
    area = (text: string, n: number) => ({ label: 'Surface area', value: text + ' = ' + f2(n) + ' cm²' });
  switch (kind) {
    case 'cuboid':
      return [volume([w, d, h].map(f).join(' × '), w * d * h), area('2(' + [f(w) + '×' + f(d), f(w) + '×' + f(h), f(d) + '×' + f(h)].join(' + ') + ')', 2 * (w * d + w * h + d * h))];
    case 'cube':
      return [volume(f(w) + '³', w ** 3), area('6 × ' + f(w) + '²', 6 * w * w)];
    case 'cylinder':
      return [volume('π × ' + f(r) + '² × ' + f(h), pi * r * r * h), area('2π × ' + f(r) + ' × (' + f(r) + ' + ' + f(h) + ')', 2 * pi * r * (r + h))];
    case 'cone': {
      const s = Math.hypot(r, h);
      return [volume('⅓π × ' + f(r) + '² × ' + f(h), (pi * r * r * h) / 3), area('π × ' + f(r) + ' × (' + f(r) + ' + ' + f2(s) + ')', pi * r * (r + s))];
    }
    case 'sphere':
      return [volume('⁴⁄₃π × ' + f(r) + '³', (4 * pi * r ** 3) / 3), area('4π × ' + f(r) + '²', 4 * pi * r * r)];
    case 'pyramid': {
      const s = Math.hypot(w / 2, h);
      return [volume('⅓ × ' + f(w) + '² × ' + f(h), (w * w * h) / 3), area(f(w) + '² + 2 × ' + f(w) + ' × ' + f2(s), w * w + 2 * w * s)];
    }
  }
}

const COLORS = ['#ff6b6b', '#4dabf7', '#ffd43b', '#51cf66', '#b197fc', '#ffa94d'];
export const solidShape: Builder = ({ variant, light }) => {
  const kind = (variant ?? 'cuboid') as Kind;
  const root = new THREE.Group(),
    base = new THREE.Group(),
    faces = new THREE.Group(),
    tall = new THREE.Group(),
    wide = new THREE.Group();
  root.add(base, faces, tall, wide);
  const grid = canvasTexture(128, 128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#0000003d';
    g.lineWidth = 5;
    g.strokeRect(0, 0, 128, 128);
  });
  grid.wrapS = grid.wrapT = THREE.RepeatWrapping;
  const looks = COLORS.map((c) => skin(c, { map: grid, rough: 0.45, coat: 0.5, side: THREE.DoubleSide, rim: 0.15, opacity: 0.94 }));
  const dash = lamp('#ffd43b', { glow: 1 });
  /** A flat face from its corners, with the grid laid on it in centimetres. */
  const face = (corners: [number, number][], tone: number) => {
    const g = new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))));
    const group = new THREE.Group(),
      m = new THREE.Mesh(g, looks[tone]);
    m.castShadow = m.receiveShadow = true;
    group.add(m, new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(corners.map(([x, y]) => new THREE.Vector3(x, y, 0))), edge));
    return group;
  };
  const edge = new THREE.LineBasicMaterial({ color: light ? '#20242e' : '#ffffff', transparent: true });
  const clear = (g: THREE.Group) => {
    g.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    g.clear();
  };
  const rod = (home: THREE.Group, a: V3, b: V3) => {
    const p = pipe(curve([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], b]), 0.035, dash, 12, 8);
    for (const o of [p, ball(0.075, dash, a, 14), ball(0.075, dash, b, 14)]) {
      (o as THREE.Mesh).castShadow = false;
      o.renderOrder = 9;
      home.add(o);
    }
  };
  /** Puts a flat face on a hinge: `at` is the middle of the edge it turns about, lying in the floor. */
  const hinge = (home: THREE.Object3D, at: V3, spin: number, fold: number, child: THREE.Object3D) => {
    const turn = new THREE.Group(),
      flap = new THREE.Group();
    turn.position.set(...at);
    turn.rotation.y = spin;
    flap.rotation.x = fold;
    flap.add(child);
    turn.add(flap);
    home.add(turn);
    return flap;
  };
  const flat = -Math.PI / 2;
  let key = '';
  const heightAt = new THREE.Vector3(),
    widthAt = new THREE.Vector3(),
    faceAt = new THREE.Vector3(),
    baseAt = new THREE.Vector3();
  const build = (v: Values) => {
    const { w, d, h, r } = sizes(kind, v),
      open = clamp(v.unfold ?? 0);
    const now = [w, d, h, r, open].map((n) => n.toFixed(3)).join();
    if (now === key) return;
    key = now;
    for (const g of [base, faces, tall, wide]) clear(g);
    const y0 = -Math.min(2.4, (kind === 'sphere' ? r * 2 : h) / 2) * (1 - 0.55 * open);
    for (const g of [base, faces, tall, wide]) g.position.y = y0;
    const showSizes = open < 0.05;
    tall.visible = showSizes;
    if (kind === 'cuboid' || kind === 'cube' || kind === 'pyramid') {
      const box: [number, number][] = [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]];
      const floor = face(box, 0);
      floor.rotation.x = flat;
      base.add(floor);
      // A folded side stands up (rotation 0) and lies outwards on the floor when open (rotation −90° seen from its edge).
      const side = (at: V3, spin: number, width: number, tone: number, extra = 0) => {
        if (kind === 'pyramid') {
          const s = Math.hypot(w / 2, h),
            lean = -Math.atan2(w / 2, h);
          return hinge(faces, at, spin, mix(lean, Math.PI / 2, open), face([[-width / 2, 0], [width / 2, 0], [0, s]], tone));
        }
        const flap = hinge(faces, at, spin, mix(0, Math.PI / 2, open), face([[-width / 2, 0], [width / 2, 0], [width / 2, h], [-width / 2, h]], tone));
        if (extra) {
          // The lid stays on the back wall.
          const lid = new THREE.Group();
          lid.position.y = h;
          lid.rotation.x = mix(Math.PI / 2, 0, open);
          lid.add(face([[-width / 2, 0], [width / 2, 0], [width / 2, d], [-width / 2, d]], 5));
          flap.add(lid);
        }
        return flap;
      };
      side([0, 0, d / 2], 0, w, 1);
      side([w / 2, 0, 0], Math.PI / 2, d, 2);
      side([0, 0, -d / 2], Math.PI, w, 3, 1);
      side([-w / 2, 0, 0], -Math.PI / 2, d, 4);
      if (kind === 'pyramid') rod(tall, [0, 0, 0], [0, h, 0]);
      else rod(tall, [w / 2 + 0.22, 0, d / 2 + 0.22], [w / 2 + 0.22, h, d / 2 + 0.22]);
      rod(wide, [-w / 2, 0.02, d / 2 + 0.3], [w / 2, 0.02, d / 2 + 0.3]);
      heightAt.set(kind === 'pyramid' ? 0 : w / 2 + 0.22, h * 0.6, kind === 'pyramid' ? 0 : d / 2 + 0.22);
      widthAt.set(-w * 0.2, 0, d / 2 + 0.3);
      faceAt.set(w * 0.22, h * mix(0.55, 0, open), mix(d / 2, d / 2 + h * 0.5, open) * (kind === 'pyramid' && open < 0.5 ? 0.6 : 1));
      baseAt.set(-w * 0.35, 0, 0);
    }
    if (kind === 'cylinder') {
      const disc = (tone: number) => {
        const g = new THREE.Group(),
          c = new THREE.CircleGeometry(r, 72),
          m = new THREE.Mesh(c, looks[tone]);
        const uv = c.attributes.uv,
          p = c.attributes.position;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i), p.getY(i));
        m.castShadow = true;
        g.add(m, new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 72 }, (_, i) => new THREE.Vector3(Math.cos((i / 36) * Math.PI) * r, Math.sin((i / 36) * Math.PI) * r, 0))), edge));
        return g;
      };
      // The side unrolls from a full turn to a flat strip 2πr long, always the same area.
      const n = 90,
        long = 2 * Math.PI * r,
        bend = Math.max(1e-3, 1 - open),
        R = r / bend;
      const position: number[] = [],
        uv: number[] = [],
        index: number[] = [];
      for (let i = 0; i <= n; i++) {
        const s = (i / n - 0.5) * long,
          q = s / R;
        const [x, z] = [Math.sin(q) * R, Math.cos(q) * R - R + r];
        for (const y of [0, h]) {
          position.push(x, y, z);
          uv.push(s, y);
        }
        if (i < n) index.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      const wrap = new THREE.Mesh(g, looks[1]);
      wrap.castShadow = wrap.receiveShadow = true;
      faces.add(wrap);
      for (const y of [0, h]) {
        const pts = Array.from({ length: n + 1 }, (_, i) => new THREE.Vector3(position[i * 6], y, position[i * 6 + 2]));
        faces.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), edge));
      }
      const foot = disc(0),
        lid = disc(2);
      // Both circles stay joined to the front of the strip and swing out flat with it.
      const low = new THREE.Group(),
        high = new THREE.Group();
      low.position.set(0, 0, r);
      high.position.set(0, h, r);
      low.rotation.x = mix(0, Math.PI / 2, open);
      high.rotation.x = mix(0, -Math.PI / 2, open);
      foot.position.z = lid.position.z = -r;
      foot.rotation.x = lid.rotation.x = flat;
      low.add(foot);
      high.add(lid);
      base.add(low);
      faces.add(high);
      rod(tall, [0, 0, 0], [0, h, 0]);
      rod(wide, [0, h + 0.03, 0], [r, h + 0.03, 0]);
      wide.visible = showSizes;
      heightAt.set(0, h * 0.5, 0);
      widthAt.set(r * 0.6, h + 0.03, 0);
      faceAt.set(-r * 0.5, h * 0.4, r * 0.86);
      baseAt.set(-r * 0.4, 0, r * mix(0.85, 1.6, open));
    }
    if (kind === 'cone' || kind === 'sphere') {
      const ringLine = (y: number, q: number) =>
        new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => new THREE.Vector3(Math.cos((i / 48) * Math.PI) * q, y, Math.sin((i / 48) * Math.PI) * q))), edge);
      const glassy = looks[1];
      if (kind === 'cone') {
        const side = new THREE.Mesh(new THREE.ConeGeometry(r, h, 96, 1, true).translate(0, h / 2, 0), glassy);
        side.castShadow = true;
        faces.add(side, ringLine(0, r));
        const floor = new THREE.Mesh(new THREE.CircleGeometry(r, 72).rotateX(flat), looks[0]);
        base.add(floor);
        rod(tall, [0, 0, 0], [0, h, 0]);
        rod(wide, [0, 0.03, 0], [r, 0.03, 0]);
        heightAt.set(0, h * 0.45, 0);
        widthAt.set(r * 0.65, 0.03, 0);
        faceAt.set(-r * 0.4, h * 0.4, r * 0.42);
        baseAt.set(-r * 0.5, 0, r * 0.4);
      } else {
        const round = new THREE.Mesh(new THREE.SphereGeometry(r, 72, 48).translate(0, r, 0), glassy);
        round.castShadow = true;
        faces.add(round, ringLine(r, r));
        for (const q of [0.5, 1.5]) faces.add(ringLine(r * q, r * Math.sqrt(0.75)));
        rod(wide, [0, r, 0], [r, r, 0]);
        widthAt.set(r * 0.6, r, 0);
        faceAt.set(-r * 0.55, r * 1.3, r * 0.75);
      }
    }
    // See through the skin when there is something to measure inside.
    const inner = ['pyramid', 'cylinder', 'cone', 'sphere'].includes(kind) && showSizes;
    looks.forEach((m) => (m.userData.opacity = inner ? 0.62 : 0.94));
  };
  build({});
  const spot = (g: THREE.Group, p: THREE.Vector3) => () => g.localToWorld(p.clone());
  const parts = [
    ...(kind === 'sphere' ? [] : [{ id: 'base', objects: [base], anchor: spot(base, baseAt), out: false as const }]),
    { id: 'faces', objects: [faces], anchor: spot(faces, faceAt), out: false as const },
    ...(kind === 'sphere' ? [] : [{ id: 'height-line', objects: [tall], anchor: spot(tall, heightAt), out: false as const }]),
    { id: 'width-line', objects: [wide], anchor: spot(wide, widthAt), out: false as const },
  ];
  return {
    root,
    parts,
    view: [5.8, 5.2, 12.4],
    floor: -2.5,
    sway: 0.3,
    frame: ({ v }) => build(v),
    readings: (v) => solidReadings(kind, v),
  };
};
