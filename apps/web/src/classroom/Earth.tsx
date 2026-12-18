import { useEffect, useRef, useState } from 'react';
import type { Lesson } from '../../../../packages/protocol/src/classroom';
import { Box, RotateCcw, ScanLine } from 'lucide-react';
type Model = Lesson['model'];
type Props = { model: Model; set: (m: Partial<Model>) => void; select: (label: string) => void };
const tau = Math.PI * 2;
export function Earth({ model, set, select }: Props) {
  const pick = useRef<((x: number, y: number) => string | undefined) | undefined>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null);
  const state = useRef(model);
  state.current = model;
  const [fail, setFail] = useState(false);
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; spin: number } | null>(null);
  const three = model.three && !fail;
  useEffect(() => {
    const el = canvas.current;
    if (!three || !el) return;
    let gone = false,
      cleanup = () => {};
    setReady(false);
    async function init() {
      const THREE = await import('three');
      if (gone || !el) return;
      const renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
      const scene = new THREE.Scene(),
        camera = new THREE.OrthographicCamera(-5, 5, 2.35, -2.35, 0.01, 60);
      camera.position.set(0, 4.5, 12);
      camera.lookAt(0, 0, 0);
      const geo = new THREE.SphereGeometry(1, 72, 48);
      const sphere = new THREE.Mesh(geo, new THREE.MeshPhongMaterial({ shininess: 7 }));
      const clouds = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.74 }));
      sphere.add(clouds);
      clouds.scale.setScalar(1.008);
      const mark = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffc263 }));
      mark.scale.setScalar(0.092);
      mark.position.set(1.015, 0, 0);
      sphere.add(mark);
      const sun = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffda92 }));
      sun.scale.setScalar(0.72);
      const light = new THREE.PointLight(0xfff8eb, 41, 0, 1.8);
      const path = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(
          Array.from(
            { length: 240 },
            (_, i) => new THREE.Vector3(3.65 * Math.cos((i * tau) / 240), 0, 3.65 * Math.sin((i * tau) / 240)),
          ),
        ),
        new THREE.LineBasicMaterial({ color: 0x587893 }),
      );
      const aura = document.createElement('canvas');
      aura.width = aura.height = 192;
      const ctx = aura.getContext('2d')!,
        glow = ctx.createRadialGradient(96, 96, 20, 96, 96, 96);
      glow.addColorStop(0, '#fff5c3');
      glow.addColorStop(0.2, '#ffad3c77');
      glow.addColorStop(1, '#ff9d2000');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 192, 192);
      const sprite = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: new THREE.CanvasTexture(aura),
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        }),
      );
      sprite.scale.setScalar(5.2);
      scene.add(sphere, path, light, sun, sprite, new THREE.AmbientLight(0xb0d0ff, 0.5));
      const ray = new THREE.Raycaster();
      pick.current = (x, y) => {
        ray.setFromCamera(new THREE.Vector2(x, y), camera);
        const hit = ray.intersectObjects([sun, sphere, mark], false)[0]?.object;
        return hit === sun ? 'Sun' : hit === sphere ? 'Earth' : hit === mark ? 'Marked point on Earth' : undefined;
      };
      let raf = 0;
      const resize = new ResizeObserver(() => {
        const w = el.clientWidth,
          h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        const half = Math.max(2.37, (4.72 * h) / w);
        camera.top = half;
        camera.bottom = -half;
        camera.right = (half * w) / h;
        camera.left = -camera.right;
        camera.updateProjectionMatrix();
      });
      resize.observe(el);
      cleanup = () => {
        resize.disconnect();
        cancelAnimationFrame(raf);
        for (const obj of [sphere, sun, clouds, mark, path, sprite]) obj.material.dispose();
        geo.dispose();
        path.geometry.dispose();
        sphere.material.map?.dispose();
        clouds.material.alphaMap?.dispose();
        sprite.material.map?.dispose();
        renderer.dispose();
        // Browsers allow only a few live WebGL contexts. Release this one now (the next 3D view gets a new canvas),
        // rather than waiting for garbage collection after repeated 2D/3D switches (audit S19).
        renderer.forceContextLoss();
      };
      const loader = new THREE.TextureLoader();
      const [map, mask] = await Promise.all(
        ['earth-day', 'earth-clouds'].map((n) => loader.loadAsync('/media/' + n + '.webp')),
      );
      if (gone) {
        map.dispose();
        mask.dispose();
        return;
      }
      map.colorSpace = THREE.SRGBColorSpace;
      sphere.material.map = map;
      clouds.material.alphaMap = mask;
      const render = () => {
        const { spin, orbit } = state.current;
        const a = orbit * tau;
        sphere.position.set(3.65 * Math.cos(a), 0, 3.65 * Math.sin(a));
        sphere.rotation.y = -spin * tau;
        const z = Number(el.dataset.zoom || 1);
        camera.zoom = z;
        const focus = sphere.position.clone().multiplyScalar(1 - 1 / z);
        camera.position.set(0, 4.5, 12).add(focus);
        camera.lookAt(focus);
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        raf = requestAnimationFrame(render);
      };
      render();
      setReady(true);
    }
    const failure = () => {
      if (!gone) {
        setFail(true);
        set({ three: false });
      }
    };
    init().catch(failure);
    el.addEventListener('webglcontextlost', failure);
    return () => {
      gone = true;
      pick.current = undefined;
      cleanup();
      el.removeEventListener('webglcontextlost', failure);
    };
  }, [three]);
  const x = 400 + 295 * Math.cos(model.orbit * tau),
    y = 166 + 104 * Math.sin(model.orbit * tau);
  return (
    <div className="earthLab">
      <div
        className="orbitView"
        style={{ touchAction: 'none' }}
        onPointerDown={(e) => {
          drag.current = { x: e.clientX, spin: model.spin };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current)
            set({ spin: (((drag.current.spin + (e.clientX - drag.current.x) / 260) % 1) + 1) % 1, rotate: false });
        }}
        onPointerUp={(event) => {
          if (three && drag.current && Math.abs(drag.current.x - event.clientX) < 4) {
            const b = event.currentTarget.getBoundingClientRect();
            const hit = pick.current?.(
              (2 * (event.clientX - b.left)) / b.width - 1,
              1 - (2 * (event.clientY - b.top)) / b.height,
            );
            if (hit) select(hit);
          }
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      >
        {three && (
          <canvas
            ref={canvas}
            data-zoom={zoom}
            role="img"
            aria-label="Earth in 3D. Drag to turn the marked point."
          />
        )}
        {(!three || !ready) && (
          <svg viewBox="0 0 800 340" role="img" aria-label="Diagram of Earth orbiting the Sun">
            <defs>
              <radialGradient id="sun">
                <stop stopColor="#fffbd1" />
                <stop offset=".6" stopColor="#ffd98c" />
                <stop offset="1" stopColor="#ffa93c" />
              </radialGradient>
              <linearGradient id="day">
                <stop stopColor="#c5ecff" />
                <stop offset=".25" stopColor="#578fd4" />
                <stop offset=".52" stopColor="#335385" />
                <stop offset=".59" stopColor="#152437" />
                <stop offset="1" stopColor="#0d1422" />
              </linearGradient>
            </defs>
            <ellipse
              cx="400"
              cy="166"
              rx="295"
              ry="104"
              fill="none"
              stroke="#82a6cf"
              strokeWidth="1.6"
              strokeDasharray="6 5"
            />
            <path d="M391 261l-14 9 15 7" fill="none" stroke="#98bff2" strokeWidth="2" />
            <circle
              r="47"
              cx="400"
              cy="166"
              fill="url(#sun)"
              style={{ filter: 'drop-shadow(0 0 23px #ffb23399)' }}
              onClick={() => select('Sun')}
            />
            <text x="400" y="243" textAnchor="middle" className="drawLabel">
              Sun
            </text>
            <g transform={'translate(' + x + ' ' + y + ')'} onClick={() => select('Earth')}>
              <circle
                r="43"
                fill="url(#day)"
                stroke="#89bcff"
                strokeWidth="2"
                transform={'rotate(' + (Math.atan2(y - 166, x - 400) * 180) / Math.PI + ')'}
              />
              <circle
                r="6"
                fill="#ffd076"
                stroke="#0b1122"
                strokeWidth="2"
                cx={35 * Math.cos(model.spin * tau)}
                cy={35 * Math.sin(model.spin * tau)}
              />
              <text textAnchor="middle" y={y > 180 ? -54 : 72} className="drawLabel">
                Earth
              </text>
            </g>
          </svg>
        )}
      </div>
      <div className="orbitTools">
        <button
          onClick={() => {
            set({ three: !three });
            setZoom(1);
          }}
          disabled={fail}
        >
          {three ? <ScanLine /> : <Box />}
          {fail ? '2D fallback' : three ? 'Diagram' : '3D view'}
        </button>
        {three && (
          <button onClick={() => setZoom(zoom === 1 ? 2.3 : 1)}>
            {zoom === 1 ? 'Follow Earth' : 'Whole orbit'}
          </button>
        )}
        <button onClick={() => set({ rotate: !model.rotate })} aria-pressed={model.rotate}>
          Spin <i />
        </button>
        <button onClick={() => set({ revolve: !model.revolve })} aria-pressed={model.revolve}>
          Orbit <i />
        </button>
        <button
          aria-label="Reset experiment"
          onClick={() => {
            setZoom(1);
            set({ spin: 0.05, orbit: 0.05, rotate: true, revolve: true });
          }}
        >
          <RotateCcw />
        </button>
      </div>
      <small>Drag Earth to turn it · Sizes and speeds simplified</small>
    </div>
  );
}
