import { describe, expect, it } from 'vitest';
import { glideCamera } from '../../apps/web/src/landing/camera-glide';
import { DURATION, chapters, storyFrameAt } from '../../apps/web/src/landing/story-frame';
import { advanceOrbit } from '../../apps/web/src/lesson/playback';
import { orbitPositionAt } from '../../apps/web/src/scene/orbit-model';

describe('the site orbit', () => {
  it('completes one circular revolution around the origin', () => {
    expect(orbitPositionAt(0)[0]).toBeCloseTo(1.6);
    expect(orbitPositionAt(0.25)[2]).toBeCloseTo(1.6);
    expect(orbitPositionAt(0.5)[0]).toBeCloseTo(-1.6);
    expect(orbitPositionAt(0.75)[2]).toBeCloseTo(-1.6);
    expect(orbitPositionAt(1)).toEqual(orbitPositionAt(0));

    for (const phase of [0, 0.25, 0.5, 0.75, 1]) {
      const [x, y, z] = orbitPositionAt(phase);
      expect(y).toBeCloseTo(0);
      expect(Math.hypot(x, z)).toBeCloseTo(1.6);
    }
  });

  it('keeps invalid or out-of-range phase at a valid endpoint', () => {
    expect(orbitPositionAt(Number.NaN)).toEqual(orbitPositionAt(0));
    expect(orbitPositionAt(-0.2)).toEqual(orbitPositionAt(0));
    expect(orbitPositionAt(1.2)).toEqual(orbitPositionAt(1));
  });
});

describe('the landing camera', () => {
  it('glides toward a new scroll position and settles without overshooting', () => {
    const start = { progress: 0, velocity: 0 };
    const first = glideCamera(start, 0.5, 1 / 60);
    expect(first.progress).toBeGreaterThan(0);
    expect(first.progress).toBeLessThan(0.1);
    let state = first;
    for (let frame = 0; frame < 60; frame++) {
      const next = glideCamera(state, 0.5, 1 / 60);
      expect(next.progress).toBeGreaterThanOrEqual(state.progress);
      expect(next.progress).toBeLessThanOrEqual(0.5);
      state = next;
    }
    expect(state).toEqual({ progress: 0.5, velocity: 0 });
    expect(glideCamera(state, 0, 1 / 60).progress).toBeLessThan(state.progress);
  });

  it('keeps the glide timing consistent across frame rates', () => {
    const start = { progress: 0.16, velocity: 0.11 };
    const combined = glideCamera(start, 0.72, 1 / 30);
    const split = glideCamera(glideCamera(start, 0.72, 1 / 60), 0.72, 1 / 60);
    expect(combined.progress).toBeCloseTo(split.progress, 10);
    expect(combined.velocity).toBeCloseTo(split.velocity, 10);
  });

  it('cranes over the airlock, cuts to the clip and pushes through the visor', () => {
    for (const compact of [true, false]) {
      const at = (time: number) => storyFrameAt(time / DURATION, compact);
      expect(at(0).shot).toBe('airlock');
      expect(at(1.78).camera.pitch).toBeGreaterThan(50);
      expect(at(1.78).earth.limb).toBeLessThan(at(0).earth.limb - 0.4);
      expect(at(3.04).camera.pitch).toBeLessThan(0);
      expect(at(4.25).shot).toBe('clip');
      expect(at(5.4).shot).toBe('visor');
      expect(at(7.3).camera.height).toBeLessThan(.2);
      expect(at(7.3).transition).toBe(1);
      expect(at(7.38 - 1e-6).reflection.height).toBeCloseTo(at(7.38 + 1e-6).camera.height, 4);
    }
  });

  it('anchors every link inside the settled text interval', () => {
    for (const panel of chapters) {
      expect(storyFrameAt(panel.at / DURATION, false).chapter).toBe(panel.id);
      expect(panel.at).toBeGreaterThan(panel.start + .24);
      expect(panel.at).toBeLessThan(panel.end - .22);
    }
  });

  it('reveals heat, cooling, sleeve layers and the backpack in sequence', () => {
    const at = (seconds: number) => storyFrameAt(seconds / DURATION, false);
    expect(at(8.68)).toMatchObject({ thermal: 1, cooling: 0, layers: 0 });
    expect(at(9.64)).toMatchObject({ thermal: 1, cooling: 1, layers: 0 });
    expect(at(11.46)).toMatchObject({ thermal: 0, cooling: 0, layers: 1 });
    expect(at(DURATION)).toMatchObject({ chapter: 'pack', thermal: 0, layers: 0 });
    expect(at(DURATION).camera.yaw).toBeGreaterThan(175);
    expect(storyFrameAt(0, true).camera.y).toBeGreaterThan(at(0).camera.y);
  });

  it('bounds scene progress without discontinuities at the chapter boundaries', () => {
    expect(storyFrameAt(Number.NaN, false)).toEqual(storyFrameAt(0, false));
    expect(storyFrameAt(-1, false)).toEqual(storyFrameAt(0, false));
    expect(storyFrameAt(2, false)).toEqual(storyFrameAt(1, false));

    for (const { start } of chapters.slice(1)) {
      const before = storyFrameAt(start / DURATION - 0.0001, false).camera;
      const after = storyFrameAt(start / DURATION + 0.0001, false).camera;
      expect(Math.abs(before.height - after.height)).toBeLessThan(.02);
      expect(Math.abs(before.yaw - after.yaw)).toBeLessThan(1);
    }
  });
});

describe('the sample playback clock', () => {
  it('advances by elapsed time and stops at the end of one pass', () => {
    expect(advanceOrbit(0, 3000)).toBe(0.25);
    expect(advanceOrbit(0.95, 1000)).toBe(1);
    expect(advanceOrbit(0.3, -1000)).toBe(0.3);
  });
});
