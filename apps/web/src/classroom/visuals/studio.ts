// The studio: one stage, light and camera for every 3D model in the visual library. It owns the renderer, the
// textbook-style callouts, the cutaway and pull-apart sliders, what is lit and what steps back, the camera's gentle push
// towards the part being spoken about, clicking, and pausing. A model only describes itself (kit.ts).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { clamp, dressOf, mix, vec, type Model, type Part, type Values } from './kit';

export type Mark = { visible: boolean; highlighted: boolean };
export type StudioState = {
  values: Values;
  marks: Readonly<Record<string, Mark>>;
  running: boolean;
  labels: boolean;
  /** The part whose card is open. */
  chosen?: string;
};
export type StudioView = 'left' | 'right' | 'up' | 'down' | 'in' | 'out' | 'reset';
type Setup = {
  host: HTMLElement;
  overlay: HTMLElement;
  names: Readonly<Record<string, string>>;
  light: boolean;
  still: boolean;
  pick: (id: string | undefined) => void;
  lost: () => void;
};
type Callout = { part: Part; button: HTMLButtonElement; line: SVGPolylineElement; dot: SVGCircleElement; side: number; y?: number; middle: THREE.Vector3 };

/** Soft boxes of light around an empty room, for reflections. */
function reflections(renderer: THREE.WebGLRenderer, light: boolean) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(light ? '#8d929b' : '#141a26');
  const card = (at: [number, number, number], w: number, h: number, color: string, power: number) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
    );
    m.position.set(...at);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  card([0, 6, 1], 7, 5, '#ffffff', light ? 5 : 6);
  card([-6, 1.5, 3], 3, 6, '#cfe0ff', light ? 3 : 4);
  card([6, 1, -2], 3, 6, '#ffe2c4', light ? 2.6 : 3.6);
  card([0, -5, 0], 10, 10, light ? '#d8d3c8' : '#26304a', 0.8);
  const filter = new THREE.PMREMGenerator(renderer);
  const target = filter.fromScene(room, 0.04);
  filter.dispose();
  room.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      (o.material as THREE.Material).dispose();
    }
  });
  return target;
}

export class Studio {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly eye = new THREE.PerspectiveCamera(32, 1, 0.05, 400);
  private readonly controls: OrbitControls;
  private readonly canvas = document.createElement('canvas');
  private readonly svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  private readonly key = new THREE.DirectionalLight('#fff4e6', 2.6);
  private readonly watch: ResizeObserver;
  private readonly seen: IntersectionObserver;
  private readonly environment: THREE.WebGLRenderTarget;
  private readonly cleanup: (() => void)[] = [];
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e3);
  private model?: Model;
  private callouts: Callout[] = [];
  private home = { eye: new THREE.Vector3(0, 1, 12), target: new THREE.Vector3() };
  private state: StudioState = { values: {}, marks: {}, running: true, labels: true };
  private time = 0;
  private last = 0;
  private raf = 0;
  private awake = 0;
  private visible = true;
  private held = false;
  /** When the student last moved the camera: it is theirs for a while after. */
  private touched = -1e9;
  private wide = 0;
  private tall = 0;
  private slow = { frames: 0, sum: 0, level: 0 };
  private hover?: string;
  /** Where the two columns of names stand. */
  private readonly columns: { [-1]?: number; 1?: number } = {};
  /** The corners of the model at rest, to keep its names clear of it. */
  private corners: THREE.Vector3[] = [];
  private ready = false;
  private beat = 0;
  /** Room taken at the bottom left by the readings. */
  private foot = 0;
  private gone = false;
  private readonly at: Setup;

  constructor(at: Setup) {
    this.at = at;
    const { canvas } = this;
    canvas.className = 'studio-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!at.host.closest('.film') });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = at.light ? 1.02 : 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    // Shadows follow at a third of the pace: nobody sees the difference, and slow computers do.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.localClippingEnabled = true;
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.environment = reflections(this.renderer, at.light);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = at.light ? 0.75 : 0.6;
    this.scene.add(new THREE.HemisphereLight('#eaf2ff', at.light ? '#cbb89a' : '#2a2233', at.light ? 0.9 : 0.55));
    this.key.position.set(4.5, 8, 6.5);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.radius = 5;
    this.key.shadow.bias = -0.0009;
    this.key.shadow.normalBias = 0.045;
    Object.assign(this.key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.5, far: 32 });
    const back = new THREE.DirectionalLight('#9cc4ff', at.light ? 0.7 : 1.7);
    back.position.set(-6, 4, -7);
    this.scene.add(this.key, back);
    this.controls = new OrbitControls(this.eye, canvas);
    Object.assign(this.controls, { enablePan: false, enableDamping: !at.still, dampingFactor: 0.09, rotateSpeed: 0.75, zoomSpeed: 0.7 });
    this.svg.setAttribute('class', 'studio-lines');
    this.svg.setAttribute('aria-hidden', 'true');
    at.host.prepend(canvas);
    at.overlay.prepend(this.svg);

    const listen = <K extends keyof HTMLElementEventMap>(name: K, run: (e: HTMLElementEventMap[K]) => void) => {
      canvas.addEventListener(name, run);
      this.cleanup.push(() => canvas.removeEventListener(name, run));
    };
    const grab = () => {
      this.held = true;
      this.touched = performance.now();
    };
    this.controls.addEventListener('start', grab);
    this.controls.addEventListener('end', () => (this.touched = performance.now()));
    this.controls.addEventListener('change', () => this.wake(500));
    let down: [number, number] | undefined;
    listen('pointerdown', (e) => (down = [e.clientX, e.clientY]));
    listen('pointerup', (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
      at.pick(this.hit(e));
    });
    listen('pointermove', (e) => {
      if (e.buttons) return;
      const id = this.hit(e);
      if (id === this.hover) return;
      this.hover = id;
      canvas.style.cursor = id ? 'pointer' : '';
      this.wake(400);
    });
    listen('pointerleave', () => {
      this.hover = undefined;
      this.wake(400);
    });
    const lost = (e: Event) => {
      e.preventDefault();
      at.lost();
    };
    canvas.addEventListener('webglcontextlost', lost);
    this.cleanup.push(() => canvas.removeEventListener('webglcontextlost', lost));
    this.watch = new ResizeObserver(() => this.resize());
    this.watch.observe(at.host);
    this.seen = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.wake(300);
    });
    this.seen.observe(at.host);
    const shown = () => this.wake(300);
    document.addEventListener('visibilitychange', shown);
    this.cleanup.push(() => document.removeEventListener('visibilitychange', shown));
  }

  /** Puts a model on the stage. */
  async show(model: Model) {
    this.model = model;
    this.scene.add(model.root);
    model.root.updateMatrixWorld(true);
    if (model.floor !== undefined) {
      const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 48), new THREE.ShadowMaterial({ opacity: this.at.light ? 0.16 : 0.42 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = model.floor;
      floor.receiveShadow = true;
      this.scene.add(floor);
    }
    this.home = { eye: vec(model.view), target: vec(model.target ?? [0, 0, 0]) };
    this.controls.target.copy(this.home.target);
    const whole = new THREE.Box3().setFromObject(model.root),
      middle = whole.getCenter(new THREE.Vector3());
    const parts = new THREE.Box3();
    for (const part of model.parts) for (const o of part.objects) parts.expandByObject(o);
    const { min, max } = parts.isEmpty() ? whole : parts;
    for (const y of [min.y, max.y]) this.corners.push(new THREE.Vector3(min.x, y, middle.z), new THREE.Vector3(max.x, y, middle.z));
    // A surface shared by two parts would light up in both, so each part gets its own.
    const owner = new Map<THREE.Material, string>();
    for (const part of model.parts) {
      const own = new Map<THREE.Material, THREE.Material>();
      for (const o of part.objects)
        o.traverse((c) => {
          const mesh = c as THREE.Mesh,
            m = mesh.material;
          if (!m || Array.isArray(m)) return;
          if (!owner.has(m)) owner.set(m, part.id);
          if (owner.get(m) === part.id || !m.userData.again) return;
          if (!own.has(m)) own.set(m, (m.userData.again as () => THREE.Material)());
          mesh.material = own.get(m)!;
        });
    }
    for (const part of model.parts) {
      const box = new THREE.Box3();
      for (const o of part.objects) {
        o.userData.part = part.id;
        o.userData.rest = o.position.clone();
        box.expandByObject(o);
        if (model.cut && !model.cut.skip?.includes(part.id))
          o.traverse((c) => {
            for (const m of materialsOf(c)) {
              m.clippingPlanes = [this.plane];
              m.clipShadows = true;
            }
          });
      }
      const centre = box.isEmpty() ? new THREE.Vector3() : box.getCenter(new THREE.Vector3());
      const away = part.out === false ? new THREE.Vector3() : part.out ? vec(part.out).normalize() : centre.clone().sub(middle);
      if (away.lengthSq() > 1e-6) away.normalize();
      for (const o of part.objects) o.userData.away = away;
      const name = this.at.names[part.id];
      if (!name) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'studio-label';
      button.dataset.part = part.id;
      button.textContent = name;
      button.addEventListener('click', () => this.at.pick(part.id));
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline'),
        dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '3');
      this.svg.append(line, dot);
      this.at.overlay.append(button);
      this.callouts.push({ part, button, line, dot, side: 0, middle: centre });
    }
    this.resize();
    this.reset();
    // Surfaces are prepared before the first picture, without holding up the page.
    model.frame?.({ t: 0, dt: 0, v: this.state.values, lit: new Set(), seen: () => true, still: this.at.still });
    this.pose(new Set(), 1);
    await this.renderer.compileAsync(this.scene, this.eye).catch(() => undefined);
    if (this.gone) return;
    this.ready = true;
    this.canvas.dataset.ready = 'true';
    this.wake(1500);
  }

  update(state: Partial<StudioState>) {
    this.state = { ...this.state, ...state };
    this.wake(900);
  }
  /** Keeps drawing for a while, even when the lesson is paused, so a change settles on screen. */
  private wake(ms: number) {
    this.awake = Math.max(this.awake, performance.now() + ms);
    if (!this.raf && !this.gone && this.ready) {
      this.last = 0;
      this.raf = requestAnimationFrame(this.tick);
    }
  }
  private resize() {
    const w = Math.max(1, this.at.host.clientWidth),
      h = Math.max(1, this.at.host.clientHeight);
    if (w === this.wide && h === this.tall) return;
    this.wide = w;
    this.tall = h;
    this.eye.aspect = w / h;
    // A narrow stage sees less from side to side, so the lens opens until the model fits again.
    this.eye.fov = 32 * Math.max(1, Math.min(2, 1.18 / this.eye.aspect));
    this.eye.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    this.wake(300);
  }
  look(action: StudioView) {
    if (action === 'reset') return this.reset();
    const s = new THREE.Spherical().setFromVector3(this.eye.position.clone().sub(this.controls.target)),
      step = Math.PI / 10;
    if (action === 'left') s.theta -= step;
    if (action === 'right') s.theta += step;
    if (action === 'up') s.phi -= step;
    if (action === 'down') s.phi += step;
    if (action === 'in') s.radius *= 0.82;
    if (action === 'out') s.radius /= 0.82;
    s.phi = clamp(s.phi, 0.1, Math.PI - 0.1);
    s.radius = clamp(s.radius, this.controls.minDistance, this.controls.maxDistance);
    this.eye.position.copy(this.controls.target).add(new THREE.Vector3().setFromSpherical(s));
    this.held = true;
    this.touched = performance.now();
    this.controls.update();
    this.wake(500);
  }
  reset() {
    this.held = false;
    this.touched = -1e9;
    this.eye.position.copy(this.home.eye);
    this.controls.target.copy(this.home.target);
    const d = this.home.eye.distanceTo(this.home.target);
    this.controls.minDistance = d * 0.25;
    this.controls.maxDistance = d * 2.2;
    this.controls.update();
    this.wake(600);
  }

  private readonly ray = new THREE.Raycaster();
  private hit(e: MouseEvent) {
    if (!this.model) return undefined;
    const box = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(
      new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1),
      this.eye,
    );
    const inside = this.state.values.inside ?? 0;
    for (const h of this.ray.intersectObject(this.model.root, true)) {
      if (h.object instanceof THREE.Points || h.object instanceof THREE.Sprite || h.object instanceof THREE.Line) continue;
      if (inside > 0.02 && this.model.cut && materialsOf(h.object).some((m) => m.clippingPlanes?.length) && this.plane.distanceToPoint(h.point) < 0)
        continue;
      if (materialsOf(h.object).every((m) => m.opacity < 0.2)) continue;
      let o: THREE.Object3D | null = h.object,
        shown = true,
        id: string | undefined;
      for (; o; o = o.parent) {
        shown &&= o.visible;
        id ??= o.userData.part as string | undefined;
      }
      if (shown && id) return id;
    }
    return undefined;
  }

  private readonly tick = (now: number) => {
    this.raf = 0;
    if (this.gone || !this.ready || !this.model) return;
    const { model, state } = this;
    const playing = state.running && !this.at.still;
    if (this.visible && !document.hidden && (playing || now < this.awake)) this.raf = requestAnimationFrame(this.tick);
    const dt = this.last ? Math.min(0.06, (now - this.last) / 1000) : 1 / 60;
    if (this.last && playing) this.measure(now - this.last);
    this.last = now;
    if (playing) this.time += dt;

    const lit = new Set<string>();
    for (const [id, m] of Object.entries(state.marks)) if (m.highlighted) lit.add(id);
    if (state.chosen) lit.add(state.chosen);
    // Sway, until the student takes hold.
    if (model.sway && !this.at.still) {
      const want = this.held || (state.values.inside ?? 0) > 0.5 ? 0 : Math.sin(this.time * 0.35) * model.sway;
      model.root.rotation.y += (want - model.root.rotation.y) * Math.min(1, dt * 2.5);
    }
    this.pose(lit, dt);
    model.frame?.({ t: this.time, dt: playing ? dt : 0, v: state.values, lit, seen: (id) => state.marks[id]?.visible ?? true, still: this.at.still });
    this.camera(lit, dt, now);
    this.controls.update();
    if (this.beat++ % 3 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.eye);
    if (import.meta.env.DEV) this.canvas.dataset.cost = this.renderer.info.render.calls + ' draws, ' + Math.round(this.renderer.info.render.triangles / 1000) + 'k triangles, ' + this.renderer.info.programs?.length + ' programs';
    if (this.beat % 30 === 2) this.foot = (this.at.host.parentElement?.querySelector<HTMLElement>(':scope > .visual-readings')?.offsetHeight ?? 0) + 14;
    this.label(lit);
  };
  /** A slow computer gets fewer pixels first, then no shadows. */
  private measure(ms: number) {
    const s = this.slow;
    if (ms > 400 || s.level > 2) return;
    s.frames++;
    s.sum += ms;
    if (s.frames < 45) return;
    if (s.sum / s.frames > 36) {
      s.level++;
      if (s.level === 1) this.renderer.setPixelRatio(1);
      if (s.level === 2) this.key.castShadow = false;
      if (s.level === 3) this.renderer.setPixelRatio(0.75);
      this.renderer.setSize(this.wide, this.tall, false);
    }
    s.frames = s.sum = 0;
  }
  /** Shown or hidden, lit or stepping back, cut open, pulled apart. */
  private pose(lit: ReadonlySet<string>, dt: number) {
    const model = this.model!,
      { values, marks } = this.state;
    const k = this.at.still ? 1 : Math.min(1, dt * 6);
    if (model.cut) {
      const open = clamp(values.inside ?? 0);
      this.plane.set(vec(model.cut.normal).normalize(), open <= 0.004 ? 1e3 : mix(model.cut.from, model.cut.to, open));
      model.root.updateMatrixWorld();
      this.plane.applyMatrix4(model.root.matrixWorld);
    }
    const apart = clamp(values.explode ?? 0) * (model.spread ?? 1.4);
    const focused = [...lit].some((id) => model.parts.some((p) => p.id === id));
    for (const part of model.parts) {
      const on = lit.has(part.id),
        show = marks[part.id]?.visible ?? true,
        near = this.hover === part.id;
      for (const o of part.objects) {
        o.userData.shown = mix(o.userData.shown ?? 1, show ? 1 : 0, k);
        if (o.userData.rest && 'explode' in values) {
          const goal = (o.userData.rest as THREE.Vector3).clone().addScaledVector(o.userData.away as THREE.Vector3, apart);
          o.position.lerp(goal, this.at.still ? 1 : Math.min(1, dt * 8));
        }
        o.traverse((c) => {
          for (const m of materialsOf(c)) {
            const base = (m.userData.opacity ??= m.opacity) as number,
              film = (m.userData.clear ??= m.transparent) as boolean,
              dress = dressOf(m);
            const back = focused && !on;
            const want = base * (o.userData.shown as number) * (back && model.ghost ? (m.userData.glass ? 0.5 : 0.13) : back && !dress ? 0.45 : 1);
            m.opacity = mix(m.opacity, want, k);
            if (Math.abs(m.opacity - want) < 0.004) m.opacity = want;
            const clear = m.opacity < 0.995 || film || m.userData.glass || m.alphaTest > 0 || m.blending !== THREE.NormalBlending;
            if (m.transparent !== clear) m.transparent = clear;
            if (!m.userData.glass && dress) m.depthWrite = m.opacity > 0.6;
            if (dress) {
              dress.uLit.value = mix(dress.uLit.value, on ? 0.8 : near ? 0.4 : 0, k);
              dress.uDim.value = mix(dress.uDim.value, back && !model.ghost ? 1 : 0, k);
            }
          }
        });
        o.visible = (o.userData.shown as number) > 0.02;
      }
    }
  }
  /** The camera leans towards what is lit, and settles back; never against the student's own hand. */
  private camera(lit: ReadonlySet<string>, dt: number, now: number) {
    if (now - this.touched < 9000 || this.at.still) return;
    const spots = this.callouts.filter((c) => lit.has(c.part.id)).map((c) => this.anchor(c));
    const target = this.home.target.clone(),
      eye = this.home.eye.clone();
    if (spots.length) {
      const middle = spots.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(spots.length);
      target.lerp(middle, 0.42);
      const away = eye.clone().sub(this.home.target).multiplyScalar(spots.length > 2 ? 0.94 : 0.82);
      // A step round to the side the part is on.
      const turn = clamp(Math.atan2(middle.x - this.home.target.x, 9), -0.3, 0.3);
      eye.copy(target).add(away.applyAxisAngle(new THREE.Vector3(0, 1, 0), turn));
    } else if (this.held) return;
    const k = Math.min(1, dt * 1.5);
    this.controls.target.lerp(target, k);
    this.eye.position.lerp(eye, k);
    if (spots.length) this.held = false;
  }
  private anchor(c: Callout) {
    const at = c.part.anchor;
    if (typeof at === 'function') return at();
    const lead = c.part.objects[0];
    const p = at ? vec(at) : c.middle.clone();
    if (lead?.userData.rest) p.add(lead.position).sub(lead.userData.rest as THREE.Vector3);
    return p.applyMatrix4(this.model!.root.matrixWorld);
  }
  /** Names in two tidy columns with thin lines to their parts, as in a good textbook. */
  private label(lit: ReadonlySet<string>) {
    const { wide: w, tall: h } = this,
      { marks, labels } = this.state;
    const narrow = w < 560;
    const centre = this.controls.target.clone().project(this.eye),
      cx = ((centre.x + 1) / 2) * w;
    type Row = { c: Callout; x: number; y: number; on: boolean };
    const columns: Record<number, Row[]> = { [-1]: [], 1: [] };
    for (const c of this.callouts) {
      const on = lit.has(c.part.id) || this.hover === c.part.id;
      const shown = (marks[c.part.id]?.visible ?? true) && (on || (labels && !c.part.quiet && !narrow));
      const p = this.anchor(c).project(this.eye);
      const hide = !shown || p.z > 1 || Math.abs(p.x) > 1.15 || Math.abs(p.y) > 1.15;
      c.button.hidden = hide;
      c.line.style.display = c.dot.style.display = hide ? 'none' : '';
      if (hide) {
        c.y = undefined;
        continue;
      }
      const x = ((p.x + 1) / 2) * w,
        y = ((1 - p.y) / 2) * h;
      // A name changes sides only when its part has clearly crossed over.
      if (!c.side || Math.abs(x - cx) > 36) c.side = x < cx ? -1 : 1;
      columns[c.side].push({ c, x, y, on });
    }
    if (this.model!.tags) return this.tag([...columns[-1], ...columns[1]].sort((a, b) => +b.on - +a.on || a.y - b.y));
    // The columns stand close to the model, not at the far edges of a wide board.
    const all = [...columns[-1], ...columns[1]];
    const reach = this.corners.map((v) => ((v.clone().project(this.eye).x + 1) / 2) * w);
    const edges = [cx, ...all.map((r) => r.x), ...reach];
    // Beside the model when it fits, at the board's edge when the model fills it.
    const room1 = Math.max(130, ...all.map((r) => r.c.button.offsetWidth)) + 34;
    const want = { [-1]: Math.max(12, Math.min(...edges) - room1), 1: Math.min(w - 12, Math.max(...edges) + room1) };
    for (const side of [-1, 1] as const) {
      const old = this.columns[side];
      this.columns[side] = old === undefined || this.at.still || Math.abs(old - want[side]) > w / 2 ? want[side] : mix(old, want[side], 0.05);
    }
    // Too many names on one side: the ones nearest the middle move across.
    const room = Math.max(3, Math.floor((h - 24) / 30));
    for (const side of [-1, 1])
      while (columns[side].length > room || columns[side].length > columns[-side].length + 3) {
        const i = columns[side].reduce((best, r, k, all) => (Math.abs(r.x - cx) < Math.abs(all[best].x - cx) ? k : best), 0);
        const [moved] = columns[side].splice(i, 1);
        columns[-side].push(moved);
        if (columns[-side].length > room) break;
      }
    for (const side of [-1, 1]) {
      const rows = columns[side].sort((a, b) => a.y - b.y);
      const floor = h - 18 - (narrow ? 0 : side < 0 ? this.foot : 50);
      const gap = Math.min(34, (floor - 10) / Math.max(1, rows.length));
      const ys = rows.map((r) => clamp(r.y, 18, floor));
      for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
      const over = ys.length ? ys.at(-1)! - floor : 0;
      if (over > 0) for (let i = ys.length - 1, limit = floor; i >= 0; i--, limit -= gap) ys[i] = Math.min(ys[i], limit);
      rows.forEach(({ c, x, y, on }, i) => {
        c.y = c.y === undefined || this.at.still ? ys[i] : mix(c.y, ys[i], 0.16);
        c.button.style.transform = 'translate(' + this.columns[side as 1 | -1]!.toFixed(1) + 'px,' + c.y.toFixed(1) + 'px) translate(' + (side < 0 ? '0' : '-100%') + ',-50%)';
        c.button.classList.toggle('lit', on);
        const from = this.columns[side as 1 | -1]! - side * (c.button.offsetWidth + 3);
        const elbow = from - side * Math.min(26, Math.abs(x - from) * 0.4);
        c.line.setAttribute('points', from + ',' + c.y.toFixed(1) + ' ' + elbow.toFixed(1) + ',' + c.y.toFixed(1) + ' ' + x.toFixed(1) + ',' + y.toFixed(1));
        c.line.setAttribute('class', on ? 'lit' : '');
        c.dot.setAttribute('class', on ? 'lit' : '');
        c.dot.setAttribute('cx', x.toFixed(1));
        c.dot.setAttribute('cy', y.toFixed(1));
      });
    }
  }

  /** Names beside their pins: right, left, above or below, wherever there is room; the lit one chooses first. */
  private tag(rows: { c: Callout; x: number; y: number; on: boolean }[]) {
    const taken: [number, number, number, number][] = rows.map(({ x, y }) => [x - 7, y - 7, x + 7, y + 7]);
    const bottom = this.tall - 54;
    for (const { c, x, y, on } of rows) {
      const [bw, bh] = [c.button.offsetWidth, c.button.offsetHeight];
      const spots: [number, number][] = [[x + 13, y - bh / 2], [x - 13 - bw, y - bh / 2], [x - bw / 2, y - bh - 13], [x - bw / 2, y + 13], [x + 11, y - bh - 6], [x + 11, y + 6], [x - 11 - bw, y - bh - 6], [x - 11 - bw, y + 6]];
      const cost = spots.map(([l, t], i) => {
        let sum = i * 6 + (c.side === i ? -14 : 0);
        if (l < 4 || l + bw > this.wide - 4 || t < 4 || t + bh > bottom) sum += 4000;
        for (const [a, b, d, e] of taken) sum += Math.max(0, Math.min(l + bw, d) - Math.max(l, a)) * Math.max(0, Math.min(t + bh, e) - Math.max(t, b));
        return sum;
      });
      const best = cost.indexOf(Math.min(...cost)),
        [l, t] = spots[best];
      // Where even the best place covers another name, the quieter one waits.
      const crowded = !on && cost[best] > 260;
      c.side = best;
      c.button.style.transform = 'translate(' + l.toFixed(1) + 'px,' + t.toFixed(1) + 'px)';
      c.button.style.visibility = crowded ? 'hidden' : '';
      c.button.classList.toggle('lit', on);
      c.line.style.display = c.dot.style.display = 'none';
      if (!crowded) taken.push([l, t, l + bw, t + bh]);
    }
  }

  dispose() {
    this.gone = true;
    cancelAnimationFrame(this.raf);
    this.watch.disconnect();
    this.seen.disconnect();
    for (const undo of this.cleanup) undo();
    this.controls.dispose();
    this.model?.dispose?.();
    this.scene.traverse((o) => {
      (o as THREE.Mesh).geometry?.dispose();
      if (o instanceof THREE.InstancedMesh) o.dispose();
      for (const m of materialsOf(o)) {
        // A bead's picture is shared between models and stays.
        if (!(o instanceof THREE.Points)) for (const v of Object.values(m)) if (v instanceof THREE.Texture) v.dispose();
        m.dispose();
      }
    });
    this.environment.dispose();
    this.key.shadow.map?.dispose();
    this.renderer.renderLists.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.svg.remove();
    for (const c of this.callouts) c.button.remove();
  }
}
function materialsOf(o: THREE.Object3D): THREE.Material[] {
  const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  return !m ? [] : Array.isArray(m) ? m : [m];
}
