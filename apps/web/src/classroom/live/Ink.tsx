import { useRef, useState, type PointerEvent } from 'react';
import type { Stroke } from '../../../../../packages/protocol/src/classroom';
import type { Frame } from '../../../../../packages/protocol/src/live-classroom';
export type Tool = 'pointer' | 'draw' | 'erase' | 'select';
type Box = NonNullable<Frame['crop']>;
export function cropInk(ink: Stroke[], box: Box) {
  const [x, y, w, h] = box;
  if (w < 8 || h < 8) throw Error('Select a larger area around your writing.');
  const c = document.createElement('canvas');
  c.width = Math.ceil(w + 16);
  c.height = Math.ceil(h + 16);
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.translate(8 - x, 8 - y);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  for (const line of ink) {
    ctx.beginPath();
    for (const [a, b] of line.points) ctx.lineTo(a, b);
    ctx.stroke();
  }
  const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
  if (!pixels.some((v) => v < 100)) throw Error('Draw your working or select a region containing ink.');
  return c.toDataURL('image/png');
}
export function Ink({
  ink,
  tool,
  box,
  draw,
  crop,
}: {
  ink: Stroke[];
  tool: Tool;
  box: Frame['crop'];
  draw: (s: Stroke[]) => void;
  crop: (b: Box) => void;
}) {
  const ref = useRef<Stroke | undefined>(undefined);
  const [line, preview] = useState<Stroke>();
  const [region, set] = useState<Box>();
  function point(e: PointerEvent<SVGSVGElement>): [number, number] {
    const b = e.currentTarget.getBoundingClientRect();
    return [
      Math.max(0, Math.min(1000, Math.round((1000 * (e.clientX - b.left)) / b.width))),
      Math.max(0, Math.min(600, Math.round((600 * (e.clientY - b.top)) / b.height))),
    ];
  }
  const selection = region ?? box;
  return (
    <svg
      className={'ink ' + (tool === 'pointer' ? '' : tool === 'erase' ? 'erase' : 'pen')}
      aria-label="Handwriting layer"
      viewBox="0 0 1000 600"
      preserveAspectRatio="none"
      onPointerDown={(e) => {
        if (tool === 'pointer' || !e.isPrimary) return;
        const [x, y] = point(e);
        if (tool === 'erase') {
          const i = ink.findLastIndex((l) => l.points.some(([a, b]) => Math.hypot(a - x, b - y) < 24));
          if (i >= 0) draw(ink.filter((_, j) => j !== i));
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        ref.current = { color: 'gold', points: [[x, y]] };
      }}
      onPointerMove={(e) => {
        if (!ref.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const [x, y] = point(e);
        if (tool === 'select') {
          const [a, b] = ref.current.points[0];
          set([Math.min(a, x), Math.min(b, y), Math.abs(a - x), Math.abs(b - y)]);
        } else if (ref.current.points.length < 3000) {
          ref.current.points.push([x, y]);
          preview({ ...ref.current });
        }
      }}
      onPointerUp={() => {
        if (ref.current && tool === 'draw' && ref.current.points.length > 1) draw([...ink, ref.current]);
        if (region && tool === 'select') crop(region);
        ref.current = undefined;
        preview(undefined);
        set(undefined);
      }}
      onPointerCancel={() => {
        ref.current = undefined;
        preview(undefined);
        set(undefined);
      }}
    >
      {(line ? [...ink, line] : ink).map((s, i) => (
        <polyline
          key={i}
          points={s.points.map(([x, y]) => x + ',' + y).join(' ')}
          stroke="var(--gold)"
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      ))}
      {selection && (
        <rect
          x={selection[0]}
          y={selection[1]}
          width={selection[2]}
          height={selection[3]}
          stroke="var(--sky)"
          strokeDasharray="7 5"
          fill="#90c3ff18"
          strokeWidth="2"
        />
      )}
    </svg>
  );
}
