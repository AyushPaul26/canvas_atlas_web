// A relief map on the table: real mountains and coasts (Natural Earth relief and boundaries, open elevation data), with
// pins, lit routes and tinted countries. Boundaries are the Indian-viewpoint edition of Natural Earth.
import * as THREE from 'three';
import type { SceneMap } from '../../../../../../packages/protocol/src/board-scene';
import { ball, clamp, clay, curve, halo, lamp, mix, pipe, ramp, solid, stream, type Model, type Part, type V3 } from '../kit';

type Box = readonly [west: number, south: number, east: number, north: number];
type Ring = [number, number][];
type Atlas = {
  countries: { id: string; name: string; polys: Ring[][]; box: Box }[];
  rivers: { name: string; rank: number; lines: Ring[] }[];
};
const REGIONS: Record<SceneMap['region'], Box> = {
  world: [-170, -56, 180, 78],
  india: [66, 5.5, 99, 37.5],
  'south-asia': [59, 3, 101, 40],
  asia: [26, -11, 148, 58],
  'middle-east': [25, 11, 66, 44],
  europe: [-13, 34.5, 45, 61.8],
  mediterranean: [-10, 27, 44, 50],
  africa: [-20, -36, 54, 38.5],
  'north-america': [-140, 8, -52, 66],
  'south-america': [-84, -56, -33, 14],
  oceania: [108, -48, 180, 2],
};
const SHEETS: { name: string; box: Box }[] = [
  { name: 'asia', box: [55, -2, 105, 42] },
  { name: 'europe', box: [-14, 8, 66, 62] },
  { name: 'world', box: [-180, -60, 180, 84] },
];
const TONES: Record<string, string> = { ink: '#f4f1e6', sky: '#4dabf7', gold: '#ffc42e', mint: '#38d9a9', rose: '#ff6b81', violet: '#a98bff', muted: '#adb5bd' };
const PINS: Record<string, string> = { city: '#ff5d5d', capital: '#ffd43b', port: '#4dabf7', battle: '#ff922b', monument: '#b197fc', event: '#ff5d8f', nature: '#51cf66' };

type Rgb = readonly [number, number, number];
const SEA: [number, Rgb][] = [[0, [98, 170, 196]], [0.2, [66, 138, 178]], [0.55, [38, 96, 146]], [1, [20, 58, 104]]];
const GREEN: [number, Rgb][] = [[0, [112, 152, 88]], [0.05, [150, 170, 98]], [0.13, [196, 178, 112]], [0.28, [178, 132, 84]], [0.45, [150, 116, 94]], [0.58, [200, 192, 186]], [0.75, [244, 244, 244]]];
const SAND: [number, Rgb][] = [[0, [214, 184, 124]], [0.1, [206, 170, 108]], [0.28, [178, 132, 84]], [0.45, [156, 122, 98]], [0.58, [200, 192, 186]], [0.75, [244, 244, 244]]];
const COLD: Rgb = [226, 232, 232];
/** The great dry lands, as soft ovals: longitude, latitude, half width, half height. */
const DRY = [[8, 23, 30, 8.5], [47, 23, 13, 9], [58, 31, 8, 5], [71.5, 27, 4, 3.4], [61, 41, 12, 5], [83, 39.5, 9, 3.2], [104, 42.5, 13, 4], [22, -24, 8, 6], [133, -25, 16, 7], [-112, 32, 8, 6], [-69, -24, 3, 7], [-69, -44, 4, 7], [45, 6, 6, 5]];
const shade = (scale: [number, Rgb][], t: number): Rgb => {
  const i = Math.max(1, scale.findIndex(([at]) => at >= t) < 0 ? scale.length - 1 : scale.findIndex(([at]) => at >= t));
  const [[a, from], [b, to]] = [scale[i - 1], scale[i]],
    k = clamp((t - a) / (b - a));
  return [mix(from[0], to[0], k), mix(from[1], to[1], k), mix(from[2], to[2], k)];
};
/** The colour of land at a height (0 to 1 is sea level to the highest peak). */
function landColour(t: number, lon: number, lat: number): Rgb {
  let dry = 0;
  // Deserts have ragged edges.
  const wander = 0.16 * Math.sin(lon * 1.7 + lat * 0.9) + 0.12 * Math.sin(lat * 2.3 - lon * 1.1) + 0.08 * Math.sin(lon * 4.1 + lat * 3.3);
  for (const [x, y, w, h] of DRY) dry = Math.max(dry, 1 - ramp(Math.hypot((lon - x) / w, (lat - y) / h) + wander, 0.45, 1.3));
  const [a, b] = [shade(GREEN, t), shade(SAND, t)],
    cold = ramp(Math.abs(lat), 60, 74) * 0.85;
  return [0, 1, 2].map((i) => mix(mix(a[i], b[i], dry), COLD[i], cold)) as unknown as Rgb;
}

const holds = (b: Box, x: number, y: number) => x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3];
/** The region asked for, or the smallest one that holds every point when it does not. */
export function regionFor(map: SceneMap): SceneMap['region'] {
  const points = [...map.places.map((p) => p.at), ...map.routes.flatMap((r) => r.points), ...map.areas.flatMap((a) => a.outline ?? [])];
  const fits = (r: SceneMap['region']) => points.every(([x, y]) => holds(REGIONS[r], x, y));
  if (!points.length || fits(map.region)) return map.region;
  return (Object.keys(REGIONS) as SceneMap['region'][]).filter(fits).sort((a, b) => spread(REGIONS[a]) - spread(REGIONS[b]))[0] ?? 'world';
}

const spread = (b: Box) => (b[2] - b[0]) * (b[3] - b[1]);
/** What the map shows: the region, or a closer window when everything on it happens in one small corner. */
export function viewFor(map: SceneMap): Box {
  const asked = regionFor(map);
  let region = REGIONS[asked];
  const points = [...map.places.map((p) => p.at), ...map.routes.flatMap((r) => r.points)];
  // Tinted land and named rivers need their surroundings, and one place on a world map shows where in the world it is.
  if (!points.length || map.areas.length || map.rivers?.length) return region;
  if (asked !== 'world' || points.length > 1) region = Object.values(REGIONS).filter((b) => points.every(([x, y]) => holds(b, x, y))).sort((a, b) => spread(a) - spread(b))[0];
  if (points.length < 2) return region;
  const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
  const [west, east, south, north] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const [rw, rh] = [region[2] - region[0], region[3] - region[1]];
  if (Math.max((east - west) / rw, (north - south) / rh) > 0.4) return region;
  const wide = Math.max(19, (east - west) * 1.35, (north - south) * 2.3),
    tall = Math.max((north - south) * 1.9, wide / 1.5);
  if (wide >= rw * 0.9 || tall >= rh * 0.9) return region;
  const x = clamp((west + east) / 2 - wide / 2, region[0], region[2] - wide),
    y = clamp((south + north) / 2 - tall / 2, region[1], region[3] - tall);
  return [x, y, x + wide, y + tall];
}

const picture = (url: string) =>
  new Promise<HTMLImageElement>((done, fail) => {
    const i = new Image();
    i.onload = () => done(i);
    i.onerror = () => fail(Error('The map picture could not be loaded.'));
    i.src = url;
  });
let atlas: Promise<Atlas> | undefined;
/** Coordinates are stored as steps of a hundredth of a degree, the first one absolute. */
const unpack = (flat: number[]): Ring => {
  let x = 0,
    y = 0;
  const out: Ring = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([(x += flat[i]) / 100, (y += flat[i + 1]) / 100]);
  return out;
};
function loadAtlas() {
  atlas ??= fetch('/maps/atlas.json')
    .then((r) => {
      if (!r.ok) throw Error('The map outlines could not be loaded.');
      return r.json() as Promise<{ countries: { id: string; name: string; polys: number[][][] }[]; rivers: { name: string; rank: number; lines: number[][] }[] }>;
    })
    .then((raw) => ({
      countries: raw.countries.map((c) => {
        const polys = c.polys.map((p) => p.map(unpack));
        const all = polys.flatMap((p) => p[0]);
        return { id: c.id, name: c.name, polys, box: [Math.min(...all.map((q) => q[0])), Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[0])), Math.max(...all.map((q) => q[1]))] as const };
      }),
      rivers: raw.rivers.map((r) => ({ name: r.name, rank: r.rank, lines: r.lines.map(unpack) })),
    }))
    .catch((error) => {
      atlas = undefined;
      throw error;
    });
  return atlas;
}
const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, '').replace(/\b(river|the)\b/g, '').trim();

export async function mapModel(map: SceneMap): Promise<Model> {
  const box = viewFor(map);
  const sheet = SHEETS.find((s) => holds(s.box, box[0] + 3, box[1] + 3) && holds(s.box, box[2] - 3, box[3] - 3)) ?? SHEETS[2];
  const [land, relief, heights] = await Promise.all([loadAtlas(), picture('/maps/relief-' + sheet.name + '.webp'), picture('/maps/height-' + sheet.name + '.webp')]);
  // Flat map with degrees squeezed towards the poles, so shapes keep their proportions at this latitude.
  const middle = (box[1] + box[3]) / 2,
    squeeze = Math.cos((middle * Math.PI) / 180);
  const [dw, dh] = [(box[2] - box[0]) * squeeze, box[3] - box[1]];
  const k = Math.min(9.6 / dw, 6.6 / dh),
    [W, H] = [dw * k, dh * k];
  const toX = (lon: number) => ((lon - box[0]) / (box[2] - box[0]) - 0.5) * W,
    toZ = (lat: number) => (0.5 - (lat - box[1]) / (box[3] - box[1])) * H;

  // The painted sheet: relief, borders, rivers, faint country names.
  const big = 2048,
    [cw, ch] = W >= H ? [big, Math.round((big * H) / W)] : [Math.round((big * W) / H), big];
  const px = (lon: number) => ((lon - box[0]) / (box[2] - box[0])) * cw,
    py = (lat: number) => (1 - (lat - box[1]) / (box[3] - box[1])) * ch;
  const crop = (image: HTMLImageElement, g: CanvasRenderingContext2D, w: number, h: number) => {
    const sx = image.width / (sheet.box[2] - sheet.box[0]),
      sy = image.height / (sheet.box[3] - sheet.box[1]);
    // A region may reach a little past the sheet: the part that exists lands in its true place.
    const [x0, x1, y0, y1] = [Math.max(box[0], sheet.box[0]), Math.min(box[2], sheet.box[2]), Math.min(box[3], sheet.box[3]), Math.max(box[1], sheet.box[1])];
    const fx = w / (box[2] - box[0]),
      fy = h / (box[3] - box[1]);
    g.drawImage(image, (x0 - sheet.box[0]) * sx, (sheet.box[3] - y0) * sy, (x1 - x0) * sx, (y0 - y1) * sy, (x0 - box[0]) * fx, (box[3] - y0) * fy, (x1 - x0) * fx, (y0 - y1) * fy);
  };
  const canvas = (w: number, h: number) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d', { willReadFrequently: w < 1000 })!] as const;
  };
  const [paint, g] = canvas(cw, ch);
  const line = (ring: Ring, close: boolean) => {
    ring.forEach(([x, y], i) => (i ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y))));
    if (close) g.closePath();
  };
  const inView = (b: Box) => b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1];
  const near = land.countries.filter((c) => inView(c.box));
  const unit = Math.max(cw, ch) / 2048;
  g.lineJoin = g.lineCap = 'round';
  // Sea by depth, pale along the coasts; land by height and dryness; then the hill shading over it.
  const [tw, th] = [640, Math.max(60, Math.round((640 * ch) / cw))];
  const [, hs] = canvas(tw, th);
  hs.fillStyle = 'rgb(128,128,128)';
  hs.fillRect(0, 0, tw, th);
  crop(heights, hs, tw, th);
  const level = hs.getImageData(0, 0, tw, th);
  const tint = (pick: (v: number, lon: number, lat: number) => Rgb) => {
    const [c, q] = canvas(tw, th),
      out = q.createImageData(tw, th);
    for (let j = 0; j < th; j++)
      for (let i = 0; i < tw; i++) {
        const n = (j * tw + i) * 4,
          [r, gg, b] = pick(level.data[n], mix(box[0], box[2], i / tw), mix(box[3], box[1], j / th));
        out.data[n] = r;
        out.data[n + 1] = gg;
        out.data[n + 2] = b;
        out.data[n + 3] = 255;
      }
    q.putImageData(out, 0, 0);
    return c;
  };
  g.imageSmoothingQuality = 'high';
  g.drawImage(tint((v) => shade(SEA, clamp((127 - v) / 127))), 0, 0, cw, ch);
  g.beginPath();
  for (const c of near) for (const p of c.polys) line(p[0], true);
  for (const [wide, alpha] of [[26, 0.1], [16, 0.14], [8, 0.2]]) {
    g.strokeStyle = 'rgba(190,232,240,' + alpha + ')';
    g.lineWidth = wide * unit;
    g.stroke();
  }
  g.save();
  g.clip();
  g.drawImage(tint((v, lon, lat) => landColour(clamp((v - 129) / 126) ** 2, lon, lat)), 0, 0, cw, ch);
  g.globalCompositeOperation = 'multiply';
  crop(relief, g, cw, ch);
  // Flat ground is a light grey in the shading: lift it back to its own colour.
  g.globalCompositeOperation = 'color-dodge';
  g.fillStyle = 'rgb(52,52,52)';
  g.fillRect(0, 0, cw, ch);
  g.restore();
  const wanted = (map.rivers ?? []).map(plain).filter(Boolean),
    // "Ganga" and "Ganges" are one river.
    called = (name: string) => wanted.some((w) => plain(name).includes(w) || w.includes(plain(name)) || (/^gang/.test(w) && /^gang/.test(plain(name))));
  const most = dw > 90 ? 3 : 5;
  for (const r of land.rivers) {
    const main = r.name && called(r.name);
    if (!main && r.rank > most) continue;
    g.beginPath();
    for (const l of r.lines) line(l, false);
    g.strokeStyle = main ? '#35c3ff' : '#3f8fc4aa';
    g.lineWidth = (main ? 8 : 2.2) * unit;
    if (main) {
      g.shadowColor = '#0a2b45';
      g.shadowBlur = 8;
    }
    g.stroke();
    g.shadowBlur = 0;
  }
  for (const c of near) {
    g.beginPath();
    for (const p of c.polys) for (const ring of p) line(ring, true);
    g.strokeStyle = '#1b2733b0';
    g.lineWidth = 3.4 * unit;
    g.stroke();
    g.strokeStyle = '#ffffffc0';
    g.lineWidth = 1.5 * unit;
    g.stroke();
  }
  // Names of the countries that have room for one.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const c of near) {
    const main = c.polys.map((p) => p[0]).sort((a, b) => area(b) - area(a))[0];
    const [cx, cy] = centre(main),
      wide = (Math.max(...main.map((q) => q[0])) - Math.min(...main.map((q) => q[0]))) * (cw / (box[2] - box[0]));
    if (!holds(box, cx, cy) || wide < 120 * unit) continue;
    const name = c.name.toUpperCase(),
      size = clamp((wide / name.length) * 1.05, 15 * unit, 44 * unit);
    if (size * name.length * 0.72 > wide * 1.25) continue;
    g.font = '600 ' + size + 'px "DM Sans", sans-serif';
    g.letterSpacing = size * 0.14 + 'px';
    g.lineWidth = size * 0.22;
    g.strokeStyle = '#0f1a2480';
    g.fillStyle = '#ffffffb0';
    g.strokeText(name, px(cx), py(cy));
    g.fillText(name, px(cx), py(cy));
  }
  const sheetMap = new THREE.CanvasTexture(paint);
  sheetMap.colorSpace = THREE.SRGBColorSpace;
  sheetMap.anisotropy = 8;

  // Height of the ground, from the elevation picture.
  const nx = 300,
    nz = Math.max(60, Math.round((nx * H) / W));
  const [, hg] = canvas(nx + 1, nz + 1);
  hg.fillStyle = 'rgb(100,100,100)';
  hg.fillRect(0, 0, nx + 1, nz + 1);
  crop(heights, hg, nx + 1, nz + 1);
  const data = hg.getImageData(0, 0, nx + 1, nz + 1).data;
  // Wide maps get gentler mountains, or the Himalaya would hide China.
  const tall = clamp(26 / dw, 0.3, 1) * 0.85;
  const raise = (v: number) => (v >= 129 ? 0.035 + ((v - 129) / 126) ** 1.55 * tall : -0.02 * clamp((128 - v) / 60));
  const at = (i: number, j: number) => raise(data[(clamp(j, 0, nz) * (nx + 1) + clamp(i, 0, nx)) * 4]);
  const ground = (x: number, z: number) => {
    const [u, v] = [clamp(x / W + 0.5) * nx, clamp(z / H + 0.5) * nz],
      [i, j] = [Math.floor(u), Math.floor(v)];
    return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j);
  };
  const sheetShape = new THREE.PlaneGeometry(W, H, nx, nz).rotateX(-Math.PI / 2);
  const p = sheetShape.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, at(i % (nx + 1), Math.floor(i / (nx + 1))));
  sheetShape.computeVertexNormals();
  const root = new THREE.Group();
  const terrain = solid(sheetShape, clay('#ffffff', { map: sheetMap, rough: 0.85, rim: 0 }));
  root.add(terrain);
  // It rests on a slab with a pale edge, like a printed map on a board.
  root.add(solid(new THREE.BoxGeometry(W + 0.24, 0.22, H + 0.24), clay('#e9dfc8'), [0, -0.16, 0]));
  root.add(solid(new THREE.BoxGeometry(W + 0.02, 0.1, H + 0.02), clay('#2f6189'), [0, -0.1, 0]));

  const parts: Part[] = [];
  const growing: { id: string; run: (age: number, t: number, still: boolean) => void; age: number }[] = [];
  // Tinted land.
  for (const [n, a] of map.areas.entries()) {
    const [c, q] = canvas(1024, Math.round((1024 * H) / W));
    const [sx, sy] = [c.width / cw, c.height / ch];
    const rings = [...(a.countries ?? []).flatMap((id) => land.countries.find((x) => x.id === id)?.polys ?? []), ...(a.outline ? [[a.outline as Ring]] : [])];
    if (!rings.length) continue;
    q.beginPath();
    for (const poly of rings)
      for (const ring of poly) {
        ring.forEach(([x, y], i) => (i ? q.lineTo(px(x) * sx, py(y) * sy) : q.moveTo(px(x) * sx, py(y) * sy)));
        q.closePath();
      }
    const tone = TONES[a.tone] ?? TONES.sky;
    q.fillStyle = tone + '7d';
    q.fill('evenodd');
    q.strokeStyle = tone;
    q.lineWidth = 5;
    q.lineJoin = 'round';
    // A drawn outline of an old state is only approximate: a dashed edge says so.
    if (a.outline?.length) q.setLineDash([16, 10]);
    q.stroke();
    const map2 = new THREE.CanvasTexture(c);
    map2.colorSpace = THREE.SRGBColorSpace;
    const film = new THREE.Mesh(sheetShape, new THREE.MeshBasicMaterial({ map: map2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 - n, polygonOffsetUnits: -2 }));
    film.position.y = 0.006 + n * 0.003;
    film.renderOrder = 2 + n;
    root.add(film);
    const biggest = rings.map((r) => r[0]).sort((x, y) => area(y) - area(x))[0],
      [lx, ly] = centre(biggest);
    parts.push({ id: a.id, objects: [film], anchor: [toX(clamp(lx, box[0], box[2])), ground(toX(lx), toZ(ly)) + 0.05, toZ(clamp(ly, box[1], box[3]))], out: false });
  }
  // Routes: drawn along the ground from their first point, then alive with travellers.
  for (const [n, r] of map.routes.entries()) {
    const tone = TONES[r.tone] ?? TONES.gold,
      pts: V3[] = [];
    for (let i = 1; i < r.points.length; i++) {
      const [a, b] = [r.points[i - 1], r.points[i]].map(([x, y]) => [toX(x), toZ(y)]);
      const steps = Math.max(2, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.35));
      for (let s = i === 1 ? 0 : 1; s <= steps; s++) {
        const [x, z] = [mix(a[0], b[0], s / steps), mix(a[1], b[1], s / steps)];
        pts.push([x, Math.max(ground(x, z), 0.02) + 0.07, z]);
      }
    }
    const path = curve(pts),
      tube = pipe(path, 0.045, lamp(tone, { glow: 0.85, opacity: 0.96 }), Math.min(700, pts.length * 7), 8);
    tube.castShadow = false;
    // A route stays in sight where it passes behind a mountain.
    (tube.material as THREE.Material).depthTest = false;
    tube.renderOrder = 8;
    const travellers = stream(path, { count: Math.max(6, Math.round(path.getLength() * 1.6)), color: '#ffffff', size: 0.17, soft: true, seed: n + 1 }),
      tip = halo(tone, 0.9, 1);
    tip.material.depthTest = false;
    const group = new THREE.Group();
    group.add(tube, travellers.object, tip);
    root.add(group);
    const total = tube.geometry.index!.count / 3,
      spot = new THREE.Vector3();
    growing.push({
      id: r.id,
      age: 0,
      run: (age, t, still) => {
        const done = still ? 1 : ramp(age, 0, 2.6);
        tube.geometry.setDrawRange(0, Math.floor(total * done) * 3);
        travellers.run(t * 0.07, done >= 1 ? 1 : 0);
        path.getPointAt(done, spot);
        tip.position.copy(spot);
        tip.scale.setScalar(done < 1 ? 0.9 : 0.5 + 0.12 * Math.sin(t * 4));
      },
    });
    const half = path.getPointAt(0.5);
    parts.push({ id: r.id, objects: [group], anchor: [half.x, half.y, half.z], out: false });
  }
  // Pins drop onto their places and ring when they land.
  const long = clamp(10 / Math.max(6, map.places.length), 0.55, 1);
  for (const place of map.places) {
    const [x, z] = [toX(place.at[0]), toZ(place.at[1])],
      y = ground(x, z),
      tone = PINS[place.kind ?? 'city'];
    const pin = new THREE.Group();
    pin.position.set(x, y, z);
    const stem = 0.34 * long + 0.1,
      star = place.kind === 'capital' || place.kind === 'monument';
    const head = star ? solid(new THREE.OctahedronGeometry(0.13), lamp(tone, { glow: 0.35, coat: 0.8 }), [0, stem + 0.08, 0]) : ball(0.105, lamp(tone, { glow: 0.3, coat: 0.9 }), [0, stem + 0.06, 0], 26);
    pin.add(solid(new THREE.CylinderGeometry(0.016, 0.008, stem, 8), clay('#f4f1e6', { metal: 0.5, rough: 0.3 }), [0, stem / 2, 0]), head);
    const wave = new THREE.Mesh(new THREE.RingGeometry(0.8, 1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: tone, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false }));
    wave.position.y = 0.05;
    pin.add(wave);
    root.add(pin);
    growing.push({
      id: place.id,
      age: 0,
      run: (age, t, still) => {
        const fall = still ? 1 : clamp(age / 0.45);
        head.position.y = stem + 0.07 + (1 - fall * fall) * 1.6 + (fall >= 1 && !still ? Math.max(0, Math.sin((age - 0.45) * 11)) * 0.12 * Math.exp(-(age - 0.45) * 4) : 0);
        if (star) head.rotation.y = t;
        const u = (t * 0.55 + x) % 1;
        wave.scale.setScalar(0.06 + u * 0.24);
        (wave.material as THREE.Material).userData.opacity = (1 - u) * 0.8;
      },
    });
    parts.push({ id: place.id, objects: [pin], anchor: [x, y + stem + 0.06, z], out: false });
  }
  const flat = clamp(Math.max(W / 9.6, H / 6.6), 0.8, 1);
  return {
    root,
    parts,
    tags: true,
    view: [0, 11.6 * flat, 5.6 * flat],
    target: [0, 0, 0.1],
    sway: 0.05,
    floor: -0.28,
    frame: ({ dt, t, seen, still }) => {
      for (const x of growing) {
        x.age = seen(x.id) ? x.age + dt : 0;
        x.run(x.age, t, still);
      }
    },
    readings: () => [{ label: 'Borders', value: 'as today (Indian edition of Natural Earth)' + (map.areas.some((a) => a.outline?.length) ? '; dashed areas are approximate' : '') }],
  };
}

function area(ring: Ring) {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(s / 2);
}
/** The middle of an outline, weighted by its area. */
function centre(ring: Ring): [number, number] {
  let [x, y, s] = [0, 0, 0];
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    s += f;
    x += (ring[j][0] + ring[i][0]) * f;
    y += (ring[j][1] + ring[i][1]) * f;
  }
  return Math.abs(s) < 1e-9 ? ring[0] : [x / (3 * s), y / (3 * s)];
}
