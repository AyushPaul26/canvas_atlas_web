import { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, X } from 'lucide-react';
import type { Lesson, Step } from '../../../../packages/protocol/src/classroom';
import { Modal } from './shared';

function passage(item: Lesson, t: number) {
  const steps = item.plan.steps;
  if (item.tutor) {
    const entries = item.tutor.log.flatMap((e) => {
      const original = steps.find((s) => s.id === e.step);
      if (!original?.goal) return [];
      const g = original.goal;
      return e.reply.cues.slice(0, e.seen + 1).map((cue, i) => {
        const step: Step = { ...original, labels: e.reply.marks.filter((m) => m.cue <= i).map((m) => m.label) };
        if (g.kind === 'square' || g.kind === 'garden') {
          step.visual = g.kind === 'garden' ? 'garden' : 'divide';
          step.n = Math.sqrt(g.value);
          step.labels = [String(e.rows)];
        }
        return { step, label: original.title, caption: cue.say };
      });
    });
    return (
      entries[Math.min(entries.length - 1, Math.floor((t * entries.length) / 60))] ?? {
        step: steps[0],
        label: 'Your goal',
        caption: steps[0].question,
      }
    );
  }
  const last = steps.at(-1)!;
  const first = steps[0];
  const retry =
    steps.find((s) => item.attempts[s.id]?.some((a) => !a.correct && a.text)) ??
    steps.find((s) => s.visual === 'divide') ??
    steps[Math.max(0, steps.length - 2)];
  if (t < 5) return { step: first, label: 'Question', caption: first.question };
  if (t < 35) {
    const cues = steps
      .slice(0, Math.max(1, steps.length - 1))
      .flatMap((step) => step.cues.map((caption) => ({ step, caption })));
    return { ...cues[Math.floor(((t - 5) * cues.length) / 30)], label: 'Watch the change' };
  }
  if (t < 50) return { step: retry, label: 'Check the reasoning', caption: t < 42 ? retry.extra : retry.why };
  return {
    step: last,
    label: 'Try it yourself',
    caption:
      last.visual === 'garden'
        ? 'The square garden has an area of ' + last.n ** 2 + ' m². ' + last.question
        : last.question,
  };
}

type Pen = CanvasRenderingContext2D;
function paragraph(c: Pen, str: string, x: number, y: number, width: number, height: number, initial: number) {
  let size = initial,
    lines: string[];
  for (;;) {
    lines = [''];
    c.font = '500 ' + size + 'px system-ui';
    for (const word of str.split(/\s+/)) {
      const test = (lines.at(-1) + ' ' + word).trim();
      if (c.measureText(test).width <= width) lines[lines.length - 1] = test;
      else if (c.measureText(word).width <= width) lines.push(word);
      else
        for (const ch of word) {
          if (c.measureText(lines.at(-1) + ch).width > width) lines.push('');
          lines[lines.length - 1] += ch;
        }
    }
    if (lines.length * size * 1.28 <= height || size <= 16) break;
    size -= 2;
  }
  lines.forEach((l, i) => c.fillText(l, x, y + (i + 0.8) * size * 1.28, width));
}
function figure(c: Pen, s: Step, t: number) {
  c.save();
  c.translate(951, 365);
  const blue = '#8abefe',
    gold = '#ffd17e';
  const disk = (x: number, y: number, r: number, color: string) => {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fill();
  };
  c.textAlign = 'center';
  c.fillStyle = gold;
  c.font = '46px Kalam, system-ui';
  if (s.visual === 'tiles' || s.visual === 'divide' || s.visual === 'garden') {
    if (s.visual === 'garden') {
      c.fillStyle = '#14372d';
      c.fillRect(-160, -160, 320, 320);
      c.strokeStyle = '#9cddbd';
      c.strokeRect(-160, -160, 320, 320);
      c.fillStyle = gold;
      c.fillText(s.n ** 2 + ' m²', 0, 10);
      c.fillText('? m', 0, -185);
    } else {
      const n = s.n,
        rowsHint = s.goal ? Number(s.labels[0]) : t < 35 ? 2 : t < 42 ? 3 : n,
        cols = s.visual === 'divide' && rowsHint > 0 && (n * n) % rowsHint === 0 ? (n * n) / rowsHint : n;
      const rows = (n * n) / cols,
        w = 442 / cols;
      for (let i = 0; i < n * n; i++) {
        const x = -221 + (i % cols) * w,
          y = (-rows * w) / 2 + Math.floor(i / cols) * w;
        c.fillStyle = i < cols ? '#6f5033' : '#19365d';
        c.strokeStyle = i < cols ? gold : blue;
        c.beginPath();
        c.roundRect(x + 2, y + 2, w - 4, w - 4, 4);
        c.fill();
        c.stroke();
      }
      c.fillStyle = gold;
      c.fillText(rows + ' × ' + cols + ' = ' + (t < 5 ? '?' : n * n), 0, (rows * w) / 2 + 62);
    }
  } else if (s.visual === 'earth') {
    const a = t * 0.29;
    c.strokeStyle = blue;
    c.beginPath();
    c.ellipse(0, 0, 198, 100, 0, 0, Math.PI * 2);
    c.stroke();
    disk(0, 0, 40, gold);
    const x = 198 * Math.cos(a),
      y = 100 * Math.sin(a);
    disk(x, y, 29, blue);
    disk(x + 18 * Math.cos(t * 2), y + 18 * Math.sin(t * 2), 5, gold);
    c.fillStyle = blue;
    c.font = '24px system-ui';
    c.fillText('Spin and orbit · simplified', 0, 200);
  } else if (s.visual === 'fraction') {
    for (let i = 0; i < s.n; i++) {
      c.fillStyle = i < Math.floor(t * 1.5) % (s.n + 1) ? gold : blue;
      c.fillRect(-218 + (i * 436) / s.n, -50, 436 / s.n - 5, 100);
    }
    c.fillStyle = gold;
    c.fillText(s.n + ' equal parts', 0, 124);
  } else if (s.visual === 'plot') {
    const k = s.n === 1 ? -2 : 2;
    c.strokeStyle = '#537398';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-196, 0);
    c.lineTo(196, 0);
    c.moveTo(0, -182);
    c.lineTo(0, 182);
    c.stroke();
    c.strokeStyle = blue;
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(-88, 88 * k);
    c.lineTo(88, -88 * k);
    c.stroke();
    c.fillStyle = gold;
    c.fillText('y = ' + k + 'x', 0, 248);
  } else if (s.visual === 'balance') {
    const x = s.n === 4 ? 4 : 3,
      r = x === 4 ? 11 : 8;
    c.fillText('x + ' + x + ' = ' + r, 0, 0);
    c.fillStyle = blue;
    c.fillText('− ' + x + '       − ' + x, 0, 85);
  } else if (s.visual === 'cycle') {
    const labels = ['Evaporation', 'Condensation', 'Precipitation', 'Runoff'];
    labels.forEach((label, i) => {
      c.fillStyle = i === s.n - 1 ? gold : blue;
      c.fillText(label, 0, -132 + i * 92);
    });
  } else {
    c.textAlign = 'left';
    paragraph(c, s.labels.join('   →   ') || s.title, -205, -144, 445, 340, 40);
  }
  c.restore();
}
export function paint(c: Pen, item: Lesson, t: number) {
  const { step, label, caption } = passage(item, t);
  const background = c.createRadialGradient(935, 285, 50, 935, 285, 900);
  background.addColorStop(0, '#0c1c34');
  background.addColorStop(1, '#03070e');
  c.fillStyle = background;
  c.fillRect(0, 0, 1280, 720);
  c.fillStyle = '#8abefe';
  c.font = '22px monospace';
  c.fillText('CANVAS ATLAS   /   ' + label.toUpperCase(), 63, 73);
  c.fillStyle = '#fff';
  paragraph(c, step.title, 60, 133, 600, 140, 52);
  c.fillStyle = '#c0d4ef';
  paragraph(c, caption, 62, 303, 605, 305, 36);
  figure(c, step, t);
  c.fillStyle = '#2b3b4b';
  c.fillRect(60, 664, 1160, 4);
  c.fillStyle = '#ffd07d';
  c.fillRect(60, 664, (t * 1160) / 60, 4);
}
export function RecapPlayer({ item, close }: { item: Lesson; close: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [time, set] = useState(0),
    [paused, pause] = useState(false);
  const [recording, toggle] = useState(false),
    [issue, warn] = useState('');
  const recorder = useRef<MediaRecorder | null>(null);
  const media = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find(
    (t) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(t),
  );
  function cancel() {
    const r = recorder.current;
    recorder.current = null;
    if (!r) return;
    r.onstop = null;
    if (r.state !== 'inactive') r.stop();
    r.stream.getTracks().forEach((track) => track.stop());
  }
  useEffect(() => () => cancel(), []);
  useEffect(() => {
    if (paused) return;
    const start = performance.now() - time * 1000;
    const timer = setInterval(() => set(Math.min(60, (performance.now() - start) / 1000)), 66);
    return () => clearInterval(timer);
  }, [paused, recording]);
  useEffect(() => {
    paint(canvas.current!.getContext('2d')!, item, time);
    if (time >= 60) {
      pause(true);
      if (recorder.current?.state === 'recording') recorder.current.stop();
    }
  }, [time]);
  function download() {
    if (!media || !canvas.current) return;
    let stream: MediaStream | undefined;
    const fail = () => {
      cancel();
      stream?.getTracks().forEach((t) => t.stop());
      toggle(false);
      warn('Video export stopped. Retry or use PDF notes.');
    };
    try {
      paint(canvas.current.getContext('2d')!, item, 0);
      stream = canvas.current.captureStream(15);
      const r = new MediaRecorder(stream, { mimeType: media, videoBitsPerSecond: 1800000 });
      recorder.current = r;
      const pieces: Blob[] = [];
      r.ondataavailable = (e) => {
        if (e.data.size) pieces.push(e.data);
      };
      r.onerror = fail;
      r.onstop = () => {
        if (!pieces.length) {
          fail();
          return;
        }
        const a = document.createElement('a');
        const url = URL.createObjectURL(new Blob(pieces, { type: media }));
        a.href = url;
        a.download = 'canvas-atlas-recap.' + (media.includes('mp4') ? 'mp4' : 'webm');
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        cancel();
        toggle(false);
      };
      r.start(1000);
      warn('');
      set(0);
      toggle(true);
      pause(false);
    } catch {
      fail();
    }
  }
  return (
    <Modal title="60-second recap" close={close}>
      <canvas ref={canvas} width={1280} height={720} aria-label={passage(item, time).step.title} />
      <p className="reviewCaption">{passage(item, time).caption}</p>
      <input
        aria-label="Recap progress"
        type="range"
        disabled={recording}
        min={0}
        max={60}
        step={0.1}
        value={time}
        onChange={(e) => {
          pause(true);
          set(+e.target.value);
        }}
      />
      <div className="actionRow">
        {recording ? (
          <button
            onClick={() => {
              cancel();
              toggle(false);
              pause(true);
            }}
          >
            Cancel export
          </button>
        ) : (
          <>
            <button
              onClick={() => {
                if (time === 60) set(0);
                pause(!paused);
              }}
            >
              {paused ? <Play /> : <Pause />}
              {paused ? 'Play' : 'Pause'}
            </button>
            {media && (
              <button onClick={download}>
                <Download />
                Download video
              </button>
            )}
          </>
        )}
        <button aria-label="Close recap" onClick={close}>
          <X />
          Close
        </button>
      </div>
      <p className="subline">
        {recording
          ? 'Keep this tab open while recording · ' + Math.floor(time) + ' / 60 s'
          : issue ||
            'The silent video includes lesson text and diagrams. It leaves out your handwriting, answers and chat.'}
      </p>
    </Modal>
  );
}
