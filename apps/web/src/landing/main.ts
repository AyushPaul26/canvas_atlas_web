import type { Scene, SceneState } from '../scene/mount-scene';
import { clampProgress } from '../scene/orbit-model';
import { glideCamera } from './camera-glide';
import { chapters, DURATION, smooth, storyFrameAt, type StoryFrame } from './story-frame';

const story = document.querySelector<HTMLElement>('[data-orbital-story]');
const stage = document.querySelector<HTMLElement>('[data-orbit-stage]');
const canvas = document.querySelector<HTMLCanvasElement>('[data-orbit-canvas]');

if (story && stage && canvas) enhanceLanding(story, stage, canvas);

function enhanceLanding(story: HTMLElement, stage: HTMLElement, canvas: HTMLCanvasElement) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 767px), (max-aspect-ratio: 1/1)');
  let currentFrame = storyFrameAt(0, compact.matches);
  let scene: Scene<StoryFrame> | undefined;
  const rail = story.querySelector<HTMLElement>('.flight-rail')!;
  const path = rail.querySelector<SVGPathElement>('path')!;
  const pathLength = path.getTotalLength();
  const pin = rail.querySelector<HTMLElement>('.rail-pin')!;
  const panels = chapters.map((chapter, index) => {
    const cell = document.getElementById(chapter.id)!;
    const link = document.querySelector(`nav a[href="#${chapter.id}"]`);
    const ratio = chapter.at / DURATION;
    cell.style.setProperty('--at', `calc((100% - 100svh) * ${ratio})`);
    if (index) {
      const tick = document.createElement('span');
      tick.className = 'rail-tick';
      tick.style.top = `${100 * ratio}%`;
      tick.textContent = String(index).padStart(2,'0');
      rail.append(tick);
    }
    return { ...chapter, cell, link };
  });
  let request = 0;
  let generation = 0;
  let target = 0;
  let camera = { progress: 0, velocity: 0 };
  let lastFrame: number | undefined;
  let needsMeasurement = false;

  function measureScroll() {
    const bounds = story.getBoundingClientRect();
    const travel = bounds.height - stage.getBoundingClientRect().height;
    target = clampProgress(travel > 0 ? -bounds.top / travel : 0);
    const chapter = story.hasAttribute('data-directed')
      ? chapters.findLast(item => item.start <= target * DURATION)!.id
      : chapters[Math.round(target * (chapters.length - 1))].id;
    story.dataset.chapter = chapter === 'follow-the-orbit' ? 'orbit' : chapter === 'orbit-diagram' ? 'diagram' : chapter;
    story.style.setProperty('--footer-offset', Math.min(0,bounds.bottom - stage.offsetHeight) + 'px');
    needsMeasurement = false;
  }

  function directText(frame: StoryFrame) {
    const { time } = frame;
    let shade = 0;
    for (const panel of panels) {
      const enter = smooth(panel.start, panel.start + .24, time);
      const exit = smooth(panel.end - .22, panel.end, time);
      const opacity = enter * (1-exit);
      panel.cell.toggleAttribute('data-show', opacity > .001);
      if (panel.link && frame.chapter === panel.id) panel.link.setAttribute('aria-current','step');
      else panel.link?.removeAttribute('aria-current');
      if (opacity <= 0) continue;
      panel.cell.style.setProperty('--opacity',String(opacity));
      panel.cell.style.setProperty('--reveal', `${100*enter}%`);
      panel.cell.style.setProperty('--split', `${.85 + 6 * (1-enter)}px`);
      if (panel.id !== 'arrival') shade = Math.max(shade, opacity);
    }
    story.style.setProperty('--shade', String(.16 + .84 * shade));
    story.style.setProperty('--title', String(1-smooth(.98,1.27,time)));
    story.style.setProperty('--rise', `${-5*smooth(.8,1.23,time)}svh`);
    rail.style.setProperty('--progress',String(camera.progress));
    const point = path.getPointAtLength(camera.progress * pathLength);
    pin.style.transform = `translate(${point.x}px, ${point.y * rail.clientHeight / 600}px)`;
    stage.dataset.shot = frame.shot;
  }

  function setState(state: SceneState) {
    const directed = state === 'ready';
    const changed = story.hasAttribute('data-directed') !== directed;
    stage.dataset.sceneState = state;
    story.toggleAttribute('data-directed', directed);
    if (!changed) return;
    if (!directed) {
      for (const panel of panels) panel.link?.removeAttribute('aria-current');
      story.style.removeProperty('--title');
      story.style.removeProperty('--rise');
      story.style.removeProperty('--shade');
      delete stage.dataset.shot;
    }
    const anchor = panels.find(panel => '#' + panel.id === location.hash);
    if (anchor) anchor.cell.scrollIntoView({ behavior: 'instant' });
    else if (target > 0) {
      const travel = story.offsetHeight - stage.offsetHeight;
      window.scrollTo({ top: target * travel, behavior: 'instant' });
    }
    measureScroll();
    camera = { progress: target, velocity: 0 };
    drawCamera();
  }

  function drawCamera() {
    currentFrame = storyFrameAt(camera.progress, compact.matches);
    if (stage.dataset.sceneState === 'ready') directText(currentFrame);
    scene?.setFrame(currentFrame);
  }

  function update(now: number) {
    request = 0;
    if (needsMeasurement) measureScroll();

    if (scene && stage.dataset.sceneState === 'ready' && !motion.matches) {
      const elapsed = lastFrame === undefined ? 1 / 60 : Math.min((now - lastFrame) / 1000, 0.16);
      camera = glideCamera(camera, target, elapsed);
    } else {
      camera = { progress: target, velocity: 0 };
    }

    drawCamera();
    if (camera.progress !== target || camera.velocity !== 0) {
      lastFrame = now;
      request = requestAnimationFrame(update);
    } else {
      lastFrame = undefined;
    }
  }

  function requestMeasurement() {
    needsMeasurement = true;
    if (!request) request = requestAnimationFrame(update);
  }

  function releaseScene() {
    generation++;
    scene?.dispose();
    scene = undefined;
    setState('poster');
  }

  function startScene() {
    releaseScene();
    measureScroll();
    camera = { progress: target, velocity: 0 };
    lastFrame = undefined;
    drawCamera();
    if (motion.matches) return;
    const attempt = generation;

    void import('./spacewalk').then(({ mountSpacewalk }) => {
      if (attempt !== generation) return;
      scene = mountSpacewalk(canvas, setState);
      scene.setFrame(currentFrame);
    }).catch(() => {
      if (attempt === generation) releaseScene();
    });
  }

  window.addEventListener('scroll', requestMeasurement, { passive: true });
  window.addEventListener('resize', requestMeasurement);
  motion.addEventListener('change', startScene);
  window.addEventListener('pagehide', () => {
    cancelAnimationFrame(request);
    request = 0;
    releaseScene();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) startScene();
  });

  startScene();
}

