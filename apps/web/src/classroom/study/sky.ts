// The reel's moving background: a soft light in the shot's colour, dust that drifts past, and the subject's own signs
// far behind the picture. A right answer throws confetti.
export const FILM_TONES = {
  sky: ['#1d4ed8', '#38bdf8'],
  mint: ['#0f766e', '#34d399'],
  gold: ['#b45309', '#fbbf24'],
  rose: ['#9f1239', '#fb7185'],
  violet: ['#5b21b6', '#a78bfa'],
} as const;
export type FilmTone = keyof typeof FILM_TONES;
const SIGNS: Record<string, string[]> = {
  science: ['⚛', '∿', '◉', 'H₂O', '⌬', '△', '☼'],
  maths: ['π', '√', '∑', '×', '∞', '÷', 'x²'],
  social: ['✦', '⌂', '◈', '⚑', '⛰', '➹', '☼'],
};
const mix = (a: string, b: string, k: number) => {
  const n = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(n(a, i) + (n(b, i) - n(a, i)) * k).toString(16).padStart(2, '0')).join('');
};
type Bit = { x: number; y: number; vx: number; vy: number; spin: number; size: number; color: string; born: number };

export class Sky {
  private deep = '#1d4ed8';
  private bright = '#38bdf8';
  private readonly dust = Array.from({ length: 46 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, r: 0.6 + ((i * 7) % 5) * 0.45, v: 0.006 + ((i * 3) % 7) * 0.0025 }));
  private bits: Bit[] = [];
  private flash = 0;
  private readonly signs: string[];
  constructor(area?: string) {
    this.signs = SIGNS[area ?? ''] ?? ['✦', '◈', '○', '△', '☼', '◇', '∿'];
  }
  /** A new shot: a breath of light. */
  cut() {
    this.flash = 1;
  }
  cheer(now: number) {
    const colors = ['#ffd43b', '#38bdf8', '#34d399', '#fb7185', '#a78bfa'];
    for (let i = 0; i < 90; i++) {
      const a = -Math.PI / 2 + ((i % 30) / 30 - 0.5) * 2.4,
        v = 0.55 + ((i * 13) % 17) / 22;
      this.bits.push({ x: 0.5, y: 0.62, vx: Math.cos(a) * v * 0.8, vy: Math.sin(a) * v, spin: i, size: 5 + (i % 5), color: colors[i % 5], born: now });
    }
  }
  /** `now` in seconds. */
  paint(canvas: HTMLCanvasElement, tone: FilmTone, now: number, dt: number, still: boolean) {
    const box = canvas.getBoundingClientRect(),
      ratio = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(box.width * ratio),
      h = Math.round(box.height * ratio);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) Object.assign(canvas, { width: w, height: h });
    const c = canvas.getContext('2d')!;
    const k = still ? 1 : Math.min(1, dt * 2.2);
    this.deep = mix(this.deep, FILM_TONES[tone][0], k);
    this.bright = mix(this.bright, FILM_TONES[tone][1], k);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    c.fillStyle = '#05070d';
    c.fillRect(0, 0, w, h);
    const glow = (x: number, y: number, r: number, color: string, alpha: string) => {
      const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * h);
      g.addColorStop(0, color + alpha);
      g.addColorStop(1, color + '00');
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    };
    const t = still ? 0 : now;
    glow(0.15 + 0.12 * Math.sin(t * 0.21), 0.05, 0.72, this.deep, 'cc');
    glow(0.9 + 0.1 * Math.cos(t * 0.17), 0.95, 0.66, this.deep, '99');
    glow(0.5, 0.46, 0.45 + 0.03 * Math.sin(t * 0.9), this.bright, '24');
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = this.bright;
    this.signs.forEach((sign, i) => {
      const y = (((i * 0.29 + 1 - t * (0.008 + i * 0.0012)) % 1.2) + 1.2) % 1.2;
      c.globalAlpha = 0.09;
      c.font = Math.round(h * (0.045 + (i % 3) * 0.018)) + 'px "Bricolage Grotesque", sans-serif';
      c.fillText(sign, (0.1 + ((i * 0.37) % 0.85) + 0.02 * Math.sin(t * 0.4 + i)) * w, (y - 0.1) * h);
    });
    c.fillStyle = '#ffffff';
    for (const d of this.dust) {
      const y = (((d.y - t * d.v) % 1) + 1) % 1;
      c.globalAlpha = 0.16 + 0.2 * Math.abs(Math.sin(t * 0.7 + d.x * 9));
      c.beginPath();
      c.arc(d.x * w, y * h, d.r * ratio, 0, 7);
      c.fill();
    }
    if (this.flash > 0) {
      c.globalAlpha = this.flash * 0.09;
      c.fillStyle = this.bright;
      c.fillRect(0, 0, w, h);
    }
    this.bits = this.bits.filter((b) => now - b.born < 2.6);
    for (const b of this.bits) {
      const s = now - b.born;
      c.save();
      c.globalAlpha = Math.max(0, 1 - s / 2.6);
      c.translate((b.x + b.vx * s) * w, (b.y + b.vy * s + 0.55 * s * s) * h);
      c.rotate(b.spin + s * 6);
      c.fillStyle = b.color;
      c.fillRect((-b.size * ratio) / 2, (-b.size * ratio) / 4, b.size * ratio, (b.size * ratio) / 2);
      c.restore();
    }
    c.globalAlpha = 1;
  }
}
