// The workshop the library's 3D models are made in: materials that look like living tissue, glass and paper, organic
// shapes, tubes, streams of particles, and the real anatomy files. Everything a model needs that is not specific to it.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clamp, mix, ramp, type Reading } from './numbers';

export { clamp, mix, ramp, type Reading };

export type V3 = readonly [number, number, number];
export type Values = Readonly<Record<string, number>>;
/** One named, clickable part of a model. */
export type Part = {
  id: string;
  objects: THREE.Object3D[];
  /** Where its callout points, in the model's own space. The middle of the part by default. */
  anchor?: V3 | (() => THREE.Vector3);
  /** Which way it goes when the model is pulled apart. Away from the middle by default; false stays. */
  out?: V3 | false;
  /** No callout until it is lit (for a part inside others). */
  quiet?: boolean;
};
export type Moment = {
  /** Seconds of the model's own time: it stands still while the lesson is paused. */
  t: number;
  dt: number;
  v: Values;
  lit: ReadonlySet<string>;
  /** Whether a part is on the board now. */
  seen: (id: string) => boolean;
  /** The student asked for less motion: show a good still picture. */
  still: boolean;
};
export type Model = {
  root: THREE.Object3D;
  parts: Part[];
  /** Where the camera stands, and what it looks at. */
  view: V3;
  target?: V3;
  /** Parts that are not lit turn to glass, so a lit part inside is seen. Otherwise they only step back in tone. */
  ghost?: boolean;
  /** Names stand right beside their parts, as on a map, instead of in columns. */
  tags?: boolean;
  /** Height of the floor that catches the shadow. */
  floor?: number;
  /** The "inside" slider moves this cut through the model: a normal, and the plane's distance when closed and open. */
  cut?: { normal: V3; from: number; to: number; skip?: string[] };
  /** How far the "explode" slider moves the parts. */
  spread?: number;
  /** It sways gently until the student takes hold of it. */
  sway?: number;
  frame?: (m: Moment) => void;
  readings?: (v: Values) => Reading[];
  dispose?: () => void;
};
export type Options = { variant?: string; formula?: string; light: boolean };
export type Builder = (options: Options) => Model | Promise<Model>;

export const vec = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
/** The same "random" numbers every time, so a model never changes between visits. */
export function dice(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ——— Materials ———

// Noise with its own slope (value in x, slope in yzw), so bumps need no extra samples.
const NOISE = /* glsl */ `
float aHash(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
vec4 aNoise(vec3 x){ vec3 i=floor(x),f=fract(x),u=f*f*(3.-2.*f),s=6.*f*(1.-f);
 float a=aHash(i),b=aHash(i+vec3(1,0,0)),c=aHash(i+vec3(0,1,0)),d=aHash(i+vec3(1,1,0)),
  e=aHash(i+vec3(0,0,1)),g=aHash(i+vec3(1,0,1)),h=aHash(i+vec3(0,1,1)),k=aHash(i+vec3(1,1,1));
 float k1=b-a,k2=c-a,k3=e-a,k4=a-b-c+d,k5=a-c-e+h,k6=a-b-e+g,k7=-a+b+c-d+e-g-h+k;
 return vec4(a+k1*u.x+k2*u.y+k3*u.z+k4*u.x*u.y+k5*u.y*u.z+k6*u.z*u.x+k7*u.x*u.y*u.z,
  s*vec3(k1+k4*u.y+k6*u.z+k7*u.y*u.z,k2+k5*u.z+k4*u.x+k7*u.z*u.x,k3+k6*u.x+k5*u.y+k7*u.x*u.y)); }
vec4 aFbm(vec3 p){ return aNoise(p)*.55+aNoise(p*2.1+3.7)*vec4(.3,vec3(.63))+aNoise(p*4.3+9.1)*vec4(.15,vec3(.645)); }
`;
export type SkinOptions = {
  rough?: number;
  metal?: number;
  /** Wet shine. */
  coat?: number;
  opacity?: number;
  /** How finely the surface varies, and how strongly it is mottled, bumpy and veined. */
  grain?: number;
  mottle?: number;
  bump?: number;
  vein?: number;
  veinColor?: string;
  /** Light caught at the edges. */
  rim?: number;
  rimColor?: string;
  /** See-through in the middle, solid at the edges, like a soap bubble or a membrane. */
  glass?: boolean;
  /** The colour of a cut surface. */
  cut?: string;
  glow?: number;
  flat?: boolean;
  side?: THREE.Side;
  map?: THREE.Texture;
  vertexColors?: boolean;
};
type Dress = Record<'uLit' | 'uDim', { value: number }>;
/** The dials the studio turns on every dressed material: how lit it is, and how far it steps back. */
export const dressOf = (m: THREE.Material) => m.userData.dress as Dress | undefined;

export function skin(color: string, o: SkinOptions = {}) {
  const m = new THREE.MeshPhysicalMaterial({
    color,
    roughness: o.rough ?? 0.5,
    metalness: o.metal ?? 0,
    clearcoat: o.coat ?? 0,
    clearcoatRoughness: 0.35,
    transparent: (o.opacity ?? 1) < 1 || !!o.glass,
    opacity: o.opacity ?? 1,
    emissive: o.glow ? color : '#000000',
    emissiveIntensity: o.glow ?? 0,
    flatShading: !!o.flat,
    side: o.side ?? (o.cut ? THREE.DoubleSide : THREE.FrontSide),
    map: o.map ?? null,
    vertexColors: !!o.vertexColors,
    depthWrite: !o.glass,
  });
  const dress: Dress = { uLit: { value: 0 }, uDim: { value: 0 } };
  const own = {
    uTurn: { value: new THREE.Matrix3() },
    uGrain: { value: o.grain ?? 3 },
    uMottle: { value: o.mottle ?? 0 },
    uBump: { value: o.bump ?? 0 },
    uVein: { value: o.vein ?? 0 },
    uVeinColor: { value: new THREE.Color(o.veinColor ?? '#5a1020') },
    uRim: { value: new THREE.Color(o.rimColor ?? '#ffffff').multiplyScalar(o.rim ?? 0.12) },
    uGlass: { value: o.glass ? 1 : 0 },
    uCap: { value: o.cut ? 1 : 0 },
    uCut: { value: new THREE.Color(o.cut ?? '#000000') },
    uLitColor: { value: new THREE.Color('#ffd27a') },
  };
  // Plain surfaces skip the grain altogether, which also makes them quicker to prepare.
  if (o.mottle || o.bump || o.vein || o.cut) m.defines!.A_GRAIN = '';
  if (o.bump) m.defines!.A_BUMP = '';
  m.userData.again = () => skin(color, o);
  m.userData.dress = dress;
  m.userData.opacity = m.opacity;
  m.userData.glass = !!o.glass;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, dress, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nvarying vec3 vLocal; uniform mat3 uTurn; uniform float uLit,uDim,uGrain,uMottle,uBump,uVein,uGlass,uCap; uniform vec3 uVeinColor,uRim,uCut,uLitColor;' +
          NOISE,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float aN = .5;
        #ifdef A_GRAIN
        aN = aFbm(vLocal*uGrain).x;
        diffuseColor.rgb *= 1. + (aN-.5)*uMottle;
        if(uVein>0.){ float aV = abs(aNoise(vLocal*uGrain*.55+5.).x-.5); diffuseColor.rgb = mix(diffuseColor.rgb,uVeinColor,(1.-smoothstep(0.,.045,aV))*uVein); }
        #endif`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        #ifdef A_BUMP
        vec3 aG = uTurn*aFbm(vLocal*uGrain*2.6).yzw*(uBump*uGrain*2.6); normal = normalize(normal-(aG-dot(aG,normal)*normal));
        #endif`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float aF = pow(1.-clamp(abs(dot(normalize(vViewPosition),normal)),0.,1.),2.4);
        outgoingLight += uRim*aF;
        if(uCap>.5 && !gl_FrontFacing) outgoingLight = uCut*(.72+.42*aN);
        if(uGlass>.5) diffuseColor.a = clamp(diffuseColor.a + aF*(1.-diffuseColor.a)*.85,0.,1.);
        float aGrey = dot(outgoingLight,vec3(.3,.59,.11));
        outgoingLight = mix(outgoingLight,vec3(aGrey)*.42,uDim*.62);
        outgoingLight = mix(outgoingLight,outgoingLight*1.18+uLitColor*(.10+.55*aF),uLit);
        #include <opaque_fragment>`,
      );
  };
  // The bumps are worked out in the model's own space and turned to face the camera with it.
  m.onBeforeRender = (_renderer, _scene, _camera, _geometry, object) => void own.uTurn.value.copy(object.normalMatrix);
  m.customProgramCacheKey = () => 'atlas-skin';
  return m;
}
/** Wet living tissue. */
export const tissue = (color: string, o: SkinOptions = {}) =>
  skin(color, { rough: 0.42, coat: 0.55, grain: 1.7, mottle: 0.42, bump: 0.05, rim: 0.22, rimColor: '#ffd9cf', cut: '#c8625c', ...o });
/** Clay or painted card, for landscapes and buildings. */
export const clay = (color: string, o: SkinOptions = {}) => skin(color, { rough: 0.92, rim: 0.05, ...o });
/** A see-through film. */
export const film = (color: string, opacity = 0.16, o: SkinOptions = {}) =>
  skin(color, { rough: 0.12, coat: 0.7, opacity, glass: true, rim: 0.35, rimColor: color, side: THREE.DoubleSide, ...o });
/** Something that shines by itself. */
export const lamp = (color: string, o: SkinOptions = {}) => skin(color, { glow: 1.1, rough: 0.6, rim: 0.4, rimColor: color, ...o });

// ——— Shapes ———

export function solid(geometry: THREE.BufferGeometry, material: THREE.Material, at: V3 = [0, 0, 0], shadow = true) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...at);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}
export const ball = (r: number, material: THREE.Material, at?: V3, detail = 40) =>
  solid(new THREE.SphereGeometry(r, detail, Math.round(detail * 0.7)), material, at);
export const curve = (points: readonly V3[], closed = false, tension = 0.5) =>
  new THREE.CatmullRomCurve3(points.map(vec), closed, 'catmullrom', tension);
export const pipe = (path: THREE.Curve<THREE.Vector3>, r: number, material: THREE.Material, steps = 80, sides = 14, closed = false) =>
  solid(new THREE.TubeGeometry(path, steps, r, sides, closed), material);

/** A tube whose thickness changes along the way: points are x, y, z, radius. */
export function taper(points: readonly (readonly [number, number, number, number])[], steps = 60, sides = 16) {
  const path = curve(points.map((p) => [p[0], p[1], p[2]] as const));
  const geometry = new THREE.TubeGeometry(path, steps, 1, sides, false);
  const position = geometry.attributes.position as THREE.BufferAttribute;
  const centre = new THREE.Vector3(),
    p = new THREE.Vector3();
  for (let i = 0; i <= steps; i++) {
    path.getPointAt(i / steps, centre);
    const f = path.getUtoTmapping(i / steps, 0) * (points.length - 1),
      k = Math.min(points.length - 2, Math.floor(f));
    const r = mix(points[k][3], points[k + 1][3], ramp(f - k, 0, 1));
    for (let j = 0; j <= sides; j++) {
      const n = i * (sides + 1) + j;
      p.fromBufferAttribute(position, n).sub(centre).multiplyScalar(r).add(centre);
      position.setXYZ(n, p.x, p.y, p.z);
    }
  }
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * An organic shape from a distance function (negative inside): surface nets over a grid, with smooth normals taken
 * from the function itself. Used where flesh, rock or cloud blends into one another.
 */
export function organic(f: (x: number, y: number, z: number) => number, low: V3, high: V3, cells = 56) {
  const size = Math.max(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / cells;
  const n = [0, 1, 2].map((a) => Math.ceil((high[a] - low[a]) / size) + 1);
  const at = (i: number, j: number, k: number) => i + n[0] * (j + n[1] * k);
  const d = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) d[at(i, j, k)] = f(low[0] + i * size, low[1] + j * size, low[2] + k * size);
  const vertex = new Int32Array(d.length).fill(-1);
  const positions: number[] = [],
    index: number[] = [];
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        let sx = 0,
          sy = 0,
          sz = 0,
          crossings = 0;
        const corner = (c: number) => d[at(i + (c & 1), j + ((c >> 1) & 1), k + ((c >> 2) & 1))];
        for (let c = 0; c < 8; c++)
          for (const bit of [1, 2, 4]) {
            if (c & bit) continue;
            const a = corner(c),
              b = corner(c | bit);
            if (a < 0 === b < 0) continue;
            const t = a / (a - b);
            sx += (c & 1) + (bit === 1 ? t : 0);
            sy += ((c >> 1) & 1) + (bit === 2 ? t : 0);
            sz += ((c >> 2) & 1) + (bit === 4 ? t : 0);
            crossings++;
          }
        if (!crossings) continue;
        vertex[at(i, j, k)] = positions.length / 3;
        positions.push(low[0] + (i + sx / crossings) * size, low[1] + (j + sy / crossings) * size, low[2] + (k + sz / crossings) * size);
      }
  const quad = (a: number, b: number, c: number, e: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || e < 0) return;
    if (flip) index.push(a, c, b, a, e, c);
    else index.push(a, b, c, a, c, e);
  };
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const here = d[at(i, j, k)] < 0;
        const v = (a: number, b: number, c: number) => vertex[at(i - a, j - b, k - c)];
        if (here !== d[at(i + 1, j, k)] < 0) quad(v(0, 0, 0), v(0, 1, 0), v(0, 1, 1), v(0, 0, 1), here);
        if (here !== d[at(i, j + 1, k)] < 0) quad(v(0, 0, 0), v(0, 0, 1), v(1, 0, 1), v(1, 0, 0), here);
        if (here !== d[at(i, j, k + 1)] < 0) quad(v(0, 0, 0), v(1, 0, 0), v(1, 1, 0), v(0, 1, 0), here);
      }
  const normals = new Float32Array(positions.length),
    e = size * 0.4,
    g = new THREE.Vector3();
  for (let i = 0; i < positions.length; i += 3) {
    const [x, y, z] = [positions[i], positions[i + 1], positions[i + 2]];
    g.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize();
    normals.set([g.x, g.y, g.z], i);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setIndex(index);
  // The grid's winding depends on which side is inside: make the faces agree with the normals.
  if (index.length) {
    const [a, b, c] = [0, 1, 2].map((q) => new THREE.Vector3().fromArray(positions, index[q] * 3));
    const face = b.sub(a).cross(c.sub(a));
    if (face.dot(new THREE.Vector3().fromArray(normals, index[0] * 3)) < 0) {
      for (let q = 0; q < index.length; q += 3) [index[q + 1], index[q + 2]] = [index[q + 2], index[q + 1]];
      geometry.setIndex(index);
    }
  }
  return geometry;
}
/** Joins two distances with a soft seam of width k. */
export const blend = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};
export const toBall = (x: number, y: number, z: number, c: V3, r: number) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
/** Distance to a rod between two points, with its own thickness at each end. */
export function toRod(x: number, y: number, z: number, a: V3, b: V3, ra: number, rb = ra) {
  const [bx, by, bz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    [px, py, pz] = [x - a[0], y - a[1], z - a[2]];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
}

/** Many still boxes of a few materials, drawn together: one draw for each material. */
export function crate() {
  const heaps = new Map<THREE.Material, THREE.BufferGeometry[]>();
  return {
    box(w: number, h: number, d: number, material: THREE.Material, at: V3) {
      if (!heaps.has(material)) heaps.set(material, []);
      heaps.get(material)!.push(new THREE.BoxGeometry(w, h, d).translate(...at));
    },
    pack(into: THREE.Object3D) {
      for (const [material, all] of heaps) {
        into.add(solid(mergeGeometries(all), material));
        for (const g of all) g.dispose();
      }
    },
  };
}

// ——— Pictures ———

export function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
/** A soft round glow that always faces the student. */
export function halo(color: string, size: number, strength = 0.8) {
  const c = new THREE.Color(color);
  const rgb = [c.r, c.g, c.b].map((v) => Math.round(THREE.MathUtils.clamp(new THREE.Color(v, v, v).convertLinearToSRGB().r, 0, 1) * 255)).join(',');
  const map = canvasTexture(128, 128, (g) => {
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(' + rgb + ',1)');
    r.addColorStop(0.25, 'rgba(' + rgb + ',.55)');
    r.addColorStop(0.6, 'rgba(' + rgb + ',.13)');
    r.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
  });
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map, transparent: true, opacity: strength, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  sprite.scale.setScalar(size);
  return sprite;
}
/** Words painted on a small card that faces the student (symbols such as + and Na⁺). */
export function sign(text: string, size: number, color = '#ffffff') {
  const map = canvasTexture(256, 128, (g) => {
    g.font = '700 74px "DM Sans", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = color;
    g.fillText(text, 128, 68);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false }));
  sprite.scale.set(size * 2, size, 1);
  return sprite;
}

// ——— Things that move along a path ———

const beads = new Map<string, THREE.Texture>();
function beadTexture(color: string, soft: boolean) {
  const key = color + soft;
  let map = beads.get(key);
  if (!map) {
    const c = new THREE.Color(color).getStyle(),
      pale = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.72).getStyle(),
      deep = new THREE.Color(color).multiplyScalar(0.45).getStyle();
    map = canvasTexture(64, 64, (g) => {
      const r = g.createRadialGradient(soft ? 32 : 24, soft ? 32 : 22, 1, 32, 32, 31);
      r.addColorStop(0, pale);
      r.addColorStop(soft ? 0.25 : 0.45, c);
      r.addColorStop(1, soft ? c.replace('rgb', 'rgba').replace(')', ',0)') : deep);
      g.fillStyle = r;
      g.beginPath();
      g.arc(32, 32, 30, 0, Math.PI * 2);
      g.fill();
    });
    beads.set(key, map);
  }
  return map;
}
export type Stream = {
  object: THREE.Points;
  /** Places the beads: `phase` is how far the stream has run (in whole lengths), `amount` how many flow (0 to 1). */
  run: (phase: number, amount?: number) => void;
};
/** Beads that follow a path, spread out a little, fading in and out at its ends. */
export function stream(
  path: THREE.Curve<THREE.Vector3>,
  o: { count?: number; color?: string; size?: number; spread?: number; soft?: boolean; seed?: number; loop?: boolean; front?: boolean; opacity?: number } = {},
): Stream {
  const count = o.count ?? 40,
    roll = dice(o.seed ?? 7),
    steps = 160;
  const spine = path.getSpacedPoints(steps);
  const offsets = Array.from({ length: count }, (_, i) => ({
    at: (i + roll() * 0.7) / count,
    side: new THREE.Vector3(roll() - 0.5, roll() - 0.5, roll() - 0.5).multiplyScalar(2 * (o.spread ?? 0)),
  }));
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage),
    scale = new THREE.BufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aScale', scale);
  const material = new THREE.PointsMaterial({
    map: beadTexture(o.color ?? '#ffffff', !!o.soft),
    size: o.size ?? 0.12,
    transparent: true,
    opacity: o.opacity ?? 1,
    alphaTest: o.soft ? 0.01 : 0.35,
    depthWrite: !o.soft,
    depthTest: !o.front,
    blending: o.soft ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  material.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aScale;')
      .replace('gl_PointSize = size;', 'gl_PointSize = size*aScale;');
  };
  material.customProgramCacheKey = () => 'atlas-beads';
  material.userData.opacity = material.opacity;
  const object = new THREE.Points(geometry, material);
  object.frustumCulled = false;
  if (o.front) object.renderOrder = 20;
  const p = new THREE.Vector3();
  const run = (phase: number, amount = 1) => {
    for (let i = 0; i < count; i++) {
      const { at, side } = offsets[i];
      const u = (((at + phase) % 1) + 1) % 1,
        f = u * steps,
        k = Math.min(steps - 1, Math.floor(f));
      p.copy(spine[k]).lerp(spine[k + 1], f - k).add(side);
      position.setXYZ(i, p.x, p.y, p.z);
      const ends = o.loop ? 1 : Math.min(ramp(u, 0, 0.06), 1 - ramp(u, 0.94, 1));
      scale.setX(i, ends * (i / count < amount ? 1 : 0));
    }
    position.needsUpdate = true;
    scale.needsUpdate = true;
  };
  run(0);
  return { object, run };
}

// ——— Real anatomy ———

let loader: GLTFLoader | undefined;
/**
 * The named meshes of an anatomy file, in ordinary numbers and one shared space: centred, and scaled so that the
 * largest side is `size`. Organs keep their true places relative to each other.
 */
export async function anatomy(file: string, size: number, ignore: string[] = []) {
  loader ??= new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('/models/' + file + '.glb');
  gltf.scene.updateMatrixWorld(true);
  const found = new Map<string, THREE.BufferGeometry>(),
    box = new THREE.Box3();
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const source = o.geometry as THREE.BufferGeometry,
      g = new THREE.BufferGeometry();
    for (const name of ['position', 'normal'] as const) {
      const a = source.getAttribute(name);
      const plain = new Float32Array(a.count * 3);
      for (let i = 0; i < a.count; i++) plain.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
      g.setAttribute(name, new THREE.BufferAttribute(plain, 3));
    }
    g.setIndex(source.index ? Array.from(source.index.array) : null);
    g.applyMatrix4(o.matrixWorld);
    g.computeBoundingBox();
    const id = (o.name || o.parent?.name || '').replace(/_\d+$/, '');
    found.set(id, g);
    if (!ignore.includes(id)) box.union(g.boundingBox!);
    source.dispose();
  });
  const middle = box.getCenter(new THREE.Vector3()),
    s = size / Math.max(...box.getSize(new THREE.Vector3()).toArray());
  for (const g of found.values()) {
    g.translate(-middle.x, -middle.y, -middle.z).scale(s, s, s);
    g.computeBoundingBox();
  }
  const get = (id: string) => {
    const g = found.get(id);
    if (!g) throw Error('The ' + file + ' model has no ' + id);
    return g;
  };
  return {
    get,
    centre: (id: string) => get(id).boundingBox!.getCenter(new THREE.Vector3()),
    /** The middle of a tube-like part at several heights, from top to bottom. */
    spine: (id: string, steps: number): V3[] => {
      const g = get(id),
        p = g.attributes.position,
        { min, max } = g.boundingBox!;
      const sums = Array.from({ length: steps }, () => [0, 0, 0, 0]);
      for (let i = 0; i < p.count; i++) {
        const s = sums[clamp(Math.floor(((max.y - p.getY(i)) / (max.y - min.y)) * steps), 0, steps - 1)];
        s[0] += p.getX(i);
        s[1] += p.getY(i);
        s[2] += p.getZ(i);
        s[3]++;
      }
      return sums.filter((s) => s[3]).map((s) => [s[0] / s[3], s[1] / s[3], s[2] / s[3]] as const);
    },
    /** A point in atlas metres, in the model's space. */
    place: (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).sub(middle).multiplyScalar(s),
    scale: s,
  };
}
