import { useRef, useState, type PointerEvent } from 'react';
import { Crop } from 'lucide-react';
import type { Material } from '../../../../packages/protocol/src/classroom';
type Point = { x: number; y: number };
export function PhotoCrop({ material, apply }: { material: Material; apply: (m: Material) => void }) {
  const photo = useRef<HTMLImageElement>(null);
  const first = useRef<Point>({ x: 0, y: 0 });
  const [box, set] = useState({ x: 0, y: 0, w: 1, h: 1 });
  const [issue, warn] = useState('');
  function point(e: PointerEvent) {
    const b = photo.current!.getBoundingClientRect();
    const limit = (v: number) => Math.min(1, Math.max(0, v));
    return { x: limit((e.clientX - b.left) / b.width), y: limit((e.clientY - b.top) / b.height) };
  }
  function crop() {
    const img = photo.current!,
      c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * box.w);
    c.height = Math.round(img.naturalHeight * box.h);
    if (c.width < 16 || c.height < 16) {
      warn('Choose a larger area.');
      return;
    }
    c.getContext('2d')!.drawImage(
      img,
      box.x * img.naturalWidth,
      box.y * img.naturalHeight,
      c.width,
      c.height,
      0,
      0,
      c.width,
      c.height,
    );
    apply({ ...material, image: c.toDataURL('image/jpeg', 0.86) });
  }
  return (
    <div className="stack">
      <strong>{material.name}</strong>
      <p>Drag a box around the question. Only the part you keep will be attached to the lesson.</p>
      <div
        className="cropBox"
        onPointerDown={(e) => {
          first.current = point(e);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const p = point(e),
            a = first.current;
          set({ x: Math.min(p.x, a.x), y: Math.min(p.y, a.y), w: Math.abs(a.x - p.x), h: Math.abs(a.y - p.y) });
        }}
      >
        <img ref={photo} draggable={false} alt="Worksheet to crop" src={material.image} />
        <div
          style={{
            left: box.x * 100 + '%',
            top: box.y * 100 + '%',
            width: box.w * 100 + '%',
            height: box.h * 100 + '%',
          }}
        />
      </div>
      <div className="actionRow">
        <button className="primary" onClick={crop} disabled={box.w === 1 && box.h === 1}>
          <Crop />
          Keep crop
        </button>
        <button onClick={() => apply(material)}>Use entire photo</button>
      </div>
      {issue && <p className="warning">{issue}</p>}
    </div>
  );
}
