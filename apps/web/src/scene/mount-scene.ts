import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { disposeMeshes, loadOrbitModel } from './orbit-assets';

export type SceneState = 'loading' | 'ready' | 'poster';
export type Scene<Frame> = {
  setFrame(frame: Frame): void;
  setVisible(visible: boolean): void;
  dispose(): void;
};

export type SceneContext = {
  world: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  software: boolean;
  camera: THREE.PerspectiveCamera;
  color(name: string): THREE.Color;
  surface: THREE.Texture;
  clouds: THREE.Texture;
  probe: GLTF;
  suit?: GLTF;
  station?: GLTF;
};

type Playback<Frame> = {
  render(frame: Frame, elapsed: number): void;
  dispose(): void;
};

export function mountScene<Frame>(
  canvas: HTMLCanvasElement,
  onState: (state: SceneState) => void,
  opening: boolean,
  setup: (context: SceneContext) => Playback<Frame>,
): Scene<Frame> {
  onState('loading');
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: opening });
  } catch {
    onState('poster');
    return { setFrame() {}, setVisible() {}, dispose() {} };
  }
  const styles = getComputedStyle(canvas);
  const color = (name: string) => new THREE.Color(styles.getPropertyValue(name).trim());
  const world = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(41, 1, opening ? 0.008 : 0.035, 55);
  const context = renderer.getContext();
  const info = context.getExtension('WEBGL_debug_renderer_info');
  const software = Boolean(info && /swiftshader|llvmpipe|software rasterizer|basic render driver/i.test(
    context.getParameter(info.UNMASKED_RENDERER_WEBGL),
  ));
  renderer.setClearColor(opening ? 0 : color('--scene-space'), opening ? 0 : 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = opening ? 1.12 : 1.08;
  // On CPU rasterizers the shadow pass alone can block input for several frames.
  renderer.shadowMap.enabled = !software;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  // Keep at most one spacewalk frame in flight. A slow GPU can then skip
  // straight to the latest scroll position instead of rendering stale poses.
  const gl = 'fenceSync' in context ? context : undefined;
  let fence: WebGLSync | null = null;
  let pixelBudget = software ? 360_000 : 2_300_000;
  let slowFrames = 0;
  let frame: Frame | undefined;
  let playback: Playback<Frame> | undefined;
  let disposed = false;
  let ready = false;
  let visible = true;
  let request = 0;
  let lastDraw = -Infinity;
  let frameChanged = false;
  let width = 0;
  let height = 0;
  const textures = new Set<THREE.Texture>();
  const sizeObserver = new ResizeObserver(schedule);
  const viewObserver = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));

  function schedule() {
    if (request || disposed || !playback || !frame || !visible || document.hidden) return;
    request = requestAnimationFrame(draw);
  }

  function stopFrame() {
    if (request) cancelAnimationFrame(request);
    request = 0;
    lastDraw = -Infinity;
  }

  function setVisible(next: boolean) {
    visible = next;
    if (visible) schedule();
    else stopFrame();
  }

  function draw(now: number) {
    request = 0;
    if (disposed || !playback || !frame || !visible || document.hidden) return;
    const nextWidth = canvas.clientWidth;
    const nextHeight = canvas.clientHeight;
    if (!nextWidth || !nextHeight) return;
    const resized = width !== nextWidth || height !== nextHeight;
    if (gl && fence) {
      if (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
        schedule();
        return;
      }
      gl.deleteSync(fence);
      fence = null;
      if (!software && Number.isFinite(lastDraw) && now - lastDraw > 85 && !resized) {
        if (++slowFrames >= 3) {
          pixelBudget = Math.max(440_000, pixelBudget * .5);
          slowFrames = 0;
        }
      } else slowFrames = 0;
    }
    if (opening && !frameChanged && !resized && now - lastDraw < (software ? 100 : 32)) {
      schedule();
      return;
    }
    const elapsed = Number.isFinite(lastDraw) ? Math.min((now - lastDraw) / 1000, 0.08) : 0;
    lastDraw = now;
    frameChanged = false;

    try {
      const compact = window.innerWidth <= 767 || window.innerWidth <= window.innerHeight;
      const maxRatio = opening || software ? Math.sqrt(pixelBudget / (nextWidth * nextHeight)) : Infinity;
      const pixelRatio = Math.min(window.devicePixelRatio || 1, compact ? 1.25 : 1.75, maxRatio);
      if (resized || renderer.getPixelRatio() !== pixelRatio) {
        width = nextWidth;
        height = nextHeight;
        renderer.setPixelRatio(pixelRatio);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      playback.render(frame, elapsed);
      if (opening && gl) fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!ready) {
        ready = true;
        onState('ready');
      }
      if (opening) schedule();
    } catch {
      fail();
    }
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    stopFrame();
    if (fence) gl?.deleteSync(fence);
    sizeObserver.disconnect();
    viewObserver.disconnect();
    document.removeEventListener('visibilitychange', handleVisibility);
    canvas.removeEventListener('webglcontextlost', handleContextLoss);
    playback?.dispose();
    disposeMeshes(world);
    for (const texture of textures) texture.dispose();
    textures.clear();
    world.clear();
    renderer.dispose();
  }

  function fail() {
    if (disposed) return;
    dispose();
    onState('poster');
  }

  function handleContextLoss(event: Event) {
    event.preventDefault();
    fail();
  }

  function handleVisibility() {
    if (document.hidden) stopFrame();
    else schedule();
  }

  canvas.addEventListener('webglcontextlost', handleContextLoss);
  document.addEventListener('visibilitychange', handleVisibility);
  sizeObserver.observe(canvas);
  viewObserver.observe(canvas);

  const loader = new THREE.TextureLoader();
  const media = import.meta.env.BASE_URL + 'media/';
  async function load(file: string) {
    const texture = await loader.loadAsync(media + file);
    if (disposed) texture.dispose();
    else textures.add(texture);
    return texture;
  }
  async function attach(file: string) {
    const model = await loadOrbitModel(media + file);
    if (disposed) disposeMeshes(model.scene);
    else {
      model.scene.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.castShadow = true;
          object.receiveShadow = true;
        }
        if (object instanceof THREE.SkinnedMesh) object.frustumCulled = false;
      });
      world.add(model.scene);
    }
    return model;
  }

  void Promise.all([
    load('earth-day.webp'),
    load('earth-clouds.webp'),
    attach('atlas-surveyor.glb'),
    opening ? attach('atlas-astronaut.glb') : undefined,
    opening ? attach('atlas-airlock.glb') : undefined,
  ]).then(([surface, clouds, probe, suit, station]) => {
    if (disposed) return;
    surface.colorSpace = THREE.SRGBColorSpace;
    surface.anisotropy = software ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    playback = setup({ renderer, world, camera, color, surface, clouds, probe, suit, station, software });
    schedule();
  }).catch(fail);

  return {
    setFrame(nextFrame) {
      frame = nextFrame;
      frameChanged = true;
      schedule();
    },
    setVisible,
    dispose,
  };
}

