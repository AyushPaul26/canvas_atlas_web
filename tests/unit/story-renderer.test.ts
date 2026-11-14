// @vitest-environment jsdom
import { createElement } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import SceneCanvas from '../../apps/desktop/src/renderer/SceneCanvas';

vi.mock('react-konva', async () => {
  const { createElement } = await import('react');
  const Group = ({ children }: { children?: React.ReactNode }) => createElement('div', {}, children);
  return { Stage: ({ children, x, y, scaleX }: { children?: React.ReactNode; x: number; y: number; scaleX: number }) => createElement('div', { 'data-testid': 'konva-stage', 'data-camera': JSON.stringify({ x, y, scale: scaleX }) }, children), Layer: Group, Shape: Group, Text: Group, Arrow: Group, Rect: Group, Group };
});
let width = 960, height = 540, resize: () => void;
beforeEach(() => {
  width = 960; height = 540;
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => height);
  vi.stubGlobal('ResizeObserver', class { constructor(callback: () => void) { resize = callback; } observe() {} disconnect() {} });
  window.matchMedia = vi.fn().mockReturnValue({ matches: true });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const props = () => ({ entities: [{ id: 'eq', kind: 'equation' as const, x: 100, y: 80, text: 'x=1' }], selected: [] as string[], onSelect: vi.fn(), onChange: vi.fn(), timelineControlled: true, cameraOverride: { x: 80, y: 40, zoom: 2 } });
const camera = () => JSON.parse(screen.getByTestId('konva-stage').getAttribute('data-camera')!);
it('uses the logical letterbox camera for shapes and equations on wide and narrow resize', () => {
  render(createElement(SceneCanvas, { ...props(), cameraSpace: 'logical-story' }));
  expect(camera()).toEqual({ x: 80, y: 40, scale: 2 });
  act(() => { width = 1920; resize(); });
  expect(camera()).toEqual({ x: 560, y: 40, scale: 2 });
  const equation = document.querySelector('.equations-layer > div') as HTMLElement;
  expect(equation.style.left).toBe('760px'); expect(equation.style.top).toBe('200px');
  act(() => { width = 480; resize(); });
  expect(camera()).toEqual({ x: 40, y: 155, scale: 1 });
  expect(equation.style.left).toBe('140px'); expect(equation.style.top).toBe('235px');
});
it('creates learner notes in unchanged world coordinates after resize and leaves legacy overrides untouched', () => {
  const p = props(); const view = render(createElement(SceneCanvas, { ...p, cameraSpace: 'logical-story' }));
  act(() => { width = 480; resize(); });
  fireEvent.click(screen.getByRole('button', { name: /Add.*note/i }));
  const note = p.onChange.mock.calls[0][0].find((entity: { semanticRole?: string }) => entity.semanticRole === 'learner-note');
  expect(note).toMatchObject({ x: 200, y: 115 });
  view.unmount(); render(createElement(SceneCanvas, props()));
  expect(camera()).toEqual({ x: 80, y: 40, scale: 2 });
});
