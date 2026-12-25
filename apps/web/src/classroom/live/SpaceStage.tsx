// A 3D view of simple shapes, adapted from the desktop Scene3D and its adapters: three.js primitives in the board's
// colours, labels that follow their shapes, rotate and zoom by mouse, touch, buttons or arrow keys, and a click that
// asks about a shape. The tutor's camera (`view`) and the shapes' states come from the scene timeline. When 3D is not
// available, the scene's description is shown instead.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Minus, Plus, RotateCcw } from 'lucide-react';
import type * as Three from 'three';

export type Solid = {
  id: string;
  kind: 'box' | 'sphere' | 'cylinder' | 'cone' | 'plane' | 'line' | 'arrow' | 'ring';
  label?: string | null;
  position: [number, number, number];
  rotation?: [number, number, number] | null;
  scale?: [number, number, number] | null;
  tone: string;
  segments?: number | null;
  /** Lit from within, like a star. */
  glow?: boolean;
  visible: boolean;
  highlighted: boolean;
};
type Props = {
  solids: Solid[];
  camera: { position: [number, number, number]; target: [number, number, number] };
  /** A camera position set by the tutor; the student's own rotation wins until it changes. */
  view?: [number, number, number];
  description: string;
  select: (label: string) => void;
  label?: string;
};
type View = 'left' | 'right' | 'up' | 'down' | 'in' | 'out' | 'reset';
type Runtime = {
  update: (solids: Solid[]) => void;
  look: (position: [number, number, number]) => void;
  adjust: (action: View) => void;
  dispose: () => void;
};

export function SpaceStage({ solids, camera, view, description, select, label = '3D view' }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const runtime = useRef<Runtime | undefined>(undefined);
  const labels = useRef(new Map<string, HTMLSpanElement>());
  const latest = useRef({ solids, select, camera });
  latest.current = { solids, select, camera };
  const [failed, fail] = useState(false);
  useLayoutEffect(() => {
    const el = host.current;
    if (!el) return;
    let gone = false;
    void (async () => {
      try {
        const THREE = await import('three');
        const { OrbitControls } = await import('three/addons/controls/OrbitControls.js');
        if (gone) return;
        const css = getComputedStyle(el);
        const colour = (tone: string) => css.getPropertyValue('--' + (tone === 'wireframe' ? 'ink' : tone)).trim() || '#a7ccff';
        const canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        canvas.className = 'space-canvas';
        const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power', preserveDrawingBuffer: !!el.closest('.film') });
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        const world = new THREE.Scene();
        world.add(new THREE.HemisphereLight('#ffffff', '#3a4560', 1.6));
        const sun = new THREE.DirectionalLight('#ffffff', 2.2);
        sun.position.set(5, 8, 6);
        world.add(sun);
        const eye = new THREE.PerspectiveCamera(45, 1, 0.01, 100000);
        const controls = new OrbitControls(eye, canvas);
        controls.enablePan = false;
        controls.minPolarAngle = 0.05;
        controls.maxPolarAngle = Math.PI - 0.05;
        const objects = new Map<string, Three.Object3D>();
        const keyOf = (s: Solid) => s.kind + ':' + (s.segments ?? 24) + ':' + s.tone;
        const make = (s: Solid): Three.Object3D => {
          const c = colour(s.tone),
            segments = Math.max(3, Math.min(64, s.segments ?? 24));
          let o: Three.Object3D;
          if (s.kind === 'arrow') {
            o = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1, c, 0.22, 0.12);
            // ArrowHelper shares its geometry; own it so disposal cannot break other arrows.
            o.traverse((child) => {
              const mesh = child as Three.Mesh;
              if (mesh.geometry) mesh.geometry = mesh.geometry.clone();
            });
          } else if (s.kind === 'line')
            o = new THREE.Line(
              new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]),
              new THREE.LineBasicMaterial({ color: c }),
            );
          else if (s.kind === 'ring') {
            const points = Array.from({ length: 129 }, (_, i) => {
              const a = (i / 128) * Math.PI * 2;
              return new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
            });
            o = new THREE.LineLoop(
              new THREE.BufferGeometry().setFromPoints(points),
              new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.45 }),
            );
          } else {
            const geometry =
              s.kind === 'sphere'
                ? new THREE.SphereGeometry(0.5, segments, Math.max(8, segments / 2))
                : s.kind === 'cylinder'
                  ? new THREE.CylinderGeometry(0.5, 0.5, 1, segments)
                  : s.kind === 'cone'
                    ? new THREE.ConeGeometry(0.5, 1, segments)
                    : s.kind === 'plane'
                      ? new THREE.PlaneGeometry(1, 1)
                      : new THREE.BoxGeometry(1, 1, 1);
            o = new THREE.Mesh(
              geometry,
              new THREE.MeshStandardMaterial({
                color: c,
                roughness: 0.75,
                metalness: 0,
                wireframe: s.tone === 'wireframe',
                side: THREE.DoubleSide,
                emissive: s.glow ? c : '#000000',
                emissiveIntensity: s.glow ? 0.85 : 0,
              }),
            );
          }
          o.userData = { key: keyOf(s), id: s.id };
          return o;
        };
        const dispose = (o: Three.Object3D) => {
          o.traverse((child) => {
            const mesh = child as Three.Mesh;
            mesh.geometry?.dispose();
            for (const m of Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [])
              m.dispose();
          });
          o.removeFromParent();
        };
        const draw = () => {
          if (gone) return;
          const w = Math.max(1, el.clientWidth),
            h = Math.max(1, el.clientHeight);
          eye.aspect = w / h;
          eye.updateProjectionMatrix();
          renderer.setSize(w, h, false);
          renderer.render(world, eye);
          // Labels follow their shapes, highlighted ones placed first. A label that would cover another moves up or
          // down a line; one with no free place, or behind the camera, is hidden (as the desktop Scene3D does).
          const placed: { l: number; t: number; r: number; b: number }[] = [];
          const ordered = [...latest.current.solids].sort((a, b) => Number(b.highlighted) - Number(a.highlighted));
          for (const s of ordered) {
            const span = labels.current.get(s.id),
              o = objects.get(s.id);
            if (!span || !o) continue;
            const p = new THREE.Vector3();
            o.getWorldPosition(p);
            p.project(eye);
            span.hidden = true;
            if (!s.visible || p.z <= -1 || p.z >= 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05) continue;
            const x = ((p.x + 1) / 2) * w,
              y = ((1 - p.y) / 2) * h,
              half = Math.min(90, 12 + (s.label?.length ?? 0) * 3.6);
            for (const dy of [0, -24, 24, -48, 48]) {
              const box = { l: x - half, t: y + dy - 34, r: x + half, b: y + dy - 12 };
              if (placed.some((q) => box.l < q.r && box.r > q.l && box.t < q.b && box.b > q.t)) continue;
              placed.push(box);
              span.style.left = x + 'px';
              span.style.top = y + dy + 'px';
              span.hidden = false;
              break;
            }
          }
        };
        const update = (list: Solid[]) => {
          const ids = new Set(list.map((s) => s.id));
          for (const [id, o] of objects)
            if (!ids.has(id)) {
              dispose(o);
              objects.delete(id);
            }
          for (const s of list) {
            let o = objects.get(s.id);
            if (o && o.userData.key !== keyOf(s)) {
              dispose(o);
              objects.delete(s.id);
              o = undefined;
            }
            if (!o) {
              o = make(s);
              objects.set(s.id, o);
              world.add(o);
            }
            o.position.fromArray(s.position);
            o.rotation.set(...(s.rotation ?? [0, 0, 0]));
            o.scale.fromArray(s.scale ?? [1, 1, 1]);
            o.visible = s.visible;
            o.traverse((child) => {
              const material = (child as Three.Mesh).material as Three.MeshStandardMaterial | undefined;
              if (material && 'emissive' in material && !s.glow) {
                material.emissive.set(s.highlighted ? colour('gold') : '#000000');
                material.emissiveIntensity = s.highlighted ? 0.45 : 0;
              }
            });
          }
          draw();
        };
        const reset = () => {
          const { position, target } = latest.current.camera;
          eye.position.fromArray(position);
          controls.target.fromArray(target);
          const distance = eye.position.distanceTo(controls.target) || 10;
          controls.minDistance = distance * 0.2;
          controls.maxDistance = distance * 5;
          controls.update();
          draw();
        };
        const look = (position: [number, number, number]) => {
          eye.position.fromArray(position);
          controls.update();
          draw();
        };
        const adjust = (action: View) => {
          if (action === 'reset') return reset();
          const offset = eye.position.clone().sub(controls.target),
            sphere = new THREE.Spherical().setFromVector3(offset),
            step = Math.PI / 12;
          if (action === 'left') sphere.theta -= step;
          if (action === 'right') sphere.theta += step;
          if (action === 'up') sphere.phi -= step;
          if (action === 'down') sphere.phi += step;
          if (action === 'in') sphere.radius *= 0.8;
          if (action === 'out') sphere.radius /= 0.8;
          sphere.phi = Math.max(controls.minPolarAngle, Math.min(controls.maxPolarAngle, sphere.phi));
          sphere.radius = Math.max(controls.minDistance, Math.min(controls.maxDistance, sphere.radius));
          eye.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sphere));
          controls.update();
          draw();
        };
        // A click (not a drag) on a shape asks about it.
        const ray = new THREE.Raycaster();
        let down: [number, number] | undefined;
        canvas.addEventListener('pointerdown', (e) => (down = [e.clientX, e.clientY]));
        canvas.addEventListener('pointerup', (e) => {
          if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
          const box = canvas.getBoundingClientRect();
          ray.setFromCamera(
            new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1),
            eye,
          );
          const hit = ray
            .intersectObjects([...objects.values()].filter((o) => o.visible), true)
            .map((h) => {
              let o: Three.Object3D | null = h.object;
              while (o && !o.userData.id) o = o.parent;
              return latest.current.solids.find((s) => s.id === o?.userData.id);
            })
            .find((s) => s?.label);
          if (hit?.label) latest.current.select(hit.label);
        });
        controls.addEventListener('change', draw);
        const lost = (e: Event) => {
          e.preventDefault();
          fail(true);
        };
        canvas.addEventListener('webglcontextlost', lost);
        el.prepend(canvas);
        const observer = new ResizeObserver(draw);
        observer.observe(el);
        runtime.current = {
          update,
          look,
          adjust,
          dispose: () => {
            observer.disconnect();
            controls.removeEventListener('change', draw);
            controls.dispose();
            for (const o of objects.values()) dispose(o);
            objects.clear();
            renderer.renderLists.dispose();
            renderer.dispose();
            renderer.forceContextLoss();
            canvas.removeEventListener('webglcontextlost', lost);
            canvas.remove();
          },
        };
        reset();
        update(latest.current.solids);
      } catch {
        if (!gone) fail(true);
      }
    })();
    return () => {
      gone = true;
      runtime.current?.dispose();
      runtime.current = undefined;
    };
  }, []);
  useEffect(() => runtime.current?.update(solids), [solids]);
  const viewKey = view?.join(',');
  useEffect(() => {
    if (view) runtime.current?.look(view);
  }, [viewKey]);
  const adjust = (a: View) => runtime.current?.adjust(a);
  if (failed) return <p className="experiment-note space-fallback">{description}</p>;
  return (
    <section className="space-stage" aria-label={label}>
      <div
        ref={host}
        className="space-view"
        role="img"
        aria-label={description}
        tabIndex={0}
        onKeyDown={(e) => {
          const a = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', '+': 'in', '=': 'in', '-': 'out', Home: 'reset' } as Record<string, View>)[e.key];
          if (a) {
            e.preventDefault();
            adjust(a);
          }
        }}
      >
        <div className="space-labels" aria-hidden="true">
          {solids
            .filter((s) => s.label)
            .map((s) => (
              <span
                key={s.id}
                hidden
                className={s.highlighted ? 'lit' : undefined}
                ref={(node) => {
                  if (node) labels.current.set(s.id, node);
                  else labels.current.delete(s.id);
                }}
              >
                {s.label}
              </span>
            ))}
        </div>
      </div>
      <div className="experiment-bar" role="group" aria-label="3D view controls">
        <button type="button" aria-label="Rotate left" onClick={() => adjust('left')}>
          <ArrowLeft />
        </button>
        <button type="button" aria-label="Rotate right" onClick={() => adjust('right')}>
          <ArrowRight />
        </button>
        <button type="button" aria-label="Tilt up" onClick={() => adjust('up')}>
          <ArrowUp />
        </button>
        <button type="button" aria-label="Tilt down" onClick={() => adjust('down')}>
          <ArrowDown />
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => adjust('in')}>
          <Plus />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => adjust('out')}>
          <Minus />
        </button>
        <button type="button" onClick={() => adjust('reset')}>
          <RotateCcw /> Reset view
        </button>
        <span className="experiment-readout">Drag to turn · scroll to zoom</span>
      </div>
    </section>
  );
}
