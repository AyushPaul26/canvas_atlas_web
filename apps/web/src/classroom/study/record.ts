// Saves the reel as a real video file. Every frame, what is on the reel's stage is painted onto one canvas straight from
// the page: 3D canvases, hand-drawn SVG, names, captions, each where the browser has put it. The canvas and the reel's
// sound are recorded together, in the browser; nothing is uploaded.
//
// This is not a general page-to-picture tool. It knows what the reel is made of: boxes with a colour, a gradient, rounded
// corners and a border; text; canvases; and SVG shapes and text. Anything marked data-film="skip" is left out.

type Pen = CanvasRenderingContext2D;
const clear = (c: string) => c === 'transparent' || c === 'none' || /^rgba\([^)]*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);
const num = (s: string) => parseFloat(s) || 0;

/** The top-level parts of a CSS list, so rgb(1, 2, 3) stays whole. */
export function cssList(s: string) {
  const out: string[] = [];
  let depth = 0,
    from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    else if (s[i] === ',' && !depth) {
      out.push(s.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(s.slice(from).trim());
  return out;
}
function gradient(c: Pen, css: string, b: DOMRect): CanvasGradient | undefined {
  const m = /^(linear|radial)-gradient\((.*)\)$/s.exec(css);
  if (!m) return undefined;
  const list = cssList(m[2]);
  const turned = m[1] === 'linear' && /^(-?[\d.]+)deg$/.exec(list[0]);
  const head = !!turned || /\bat\b|^to |^circle|^ellipse|%\s+[\d.]+%\s+at/.test(list[0]);
  const stops = head ? list.slice(1) : list;
  let g: CanvasGradient;
  if (m[1] === 'linear') {
    const a = ((turned ? num(turned[1]) : 180) * Math.PI) / 180,
      dx = Math.sin(a),
      dy = -Math.cos(a);
    const half = (Math.abs(b.width * dx) + Math.abs(b.height * dy)) / 2,
      x = b.x + b.width / 2,
      y = b.y + b.height / 2;
    g = c.createLinearGradient(x - dx * half, y - dy * half, x + dx * half, y + dy * half);
  } else {
    const at = /at\s+([\d.]+)%\s+([\d.]+)%/.exec(list[0]);
    const x = b.x + (b.width * (at ? num(at[1]) : 50)) / 100,
      y = b.y + (b.height * (at ? num(at[2]) : 50)) / 100;
    g = c.createRadialGradient(x, y, 0, x, y, Math.max(b.width, b.height) * 0.8);
  }
  stops.forEach((s, i) => {
    const at = /\s+(-?[\d.]+)%$/.exec(s);
    try {
      g.addColorStop(Math.max(0, Math.min(1, at ? num(at[1]) / 100 : i / Math.max(1, stops.length - 1))), at ? s.slice(0, at.index) : s);
    } catch {
      // A colour this canvas cannot read leaves out one stop, not the picture.
    }
  });
  return g;
}

/** Paints `root` as it looks now. `scale` is video pixels for each page pixel. */
export function paintPage(c: Pen, root: HTMLElement, scale: number) {
  const base = root.getBoundingClientRect();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.clearRect(0, 0, c.canvas.width, c.canvas.height);
  const page = () => c.setTransform(scale, 0, 0, scale, -base.x * scale, -base.y * scale);
  const corner = (cs: CSSStyleDeclaration, b: DOMRect, own: number) => Math.min((cs.borderTopLeftRadius.endsWith('%') ? (num(cs.borderTopLeftRadius) * b.width) / 100 : num(cs.borderTopLeftRadius)) * own, b.width / 2, b.height / 2);

  const words = (node: Text, cs: CSSStyleDeclaration) => {
    const value = node.data;
    if (!value.trim()) return;
    const range = document.createRange();
    c.font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
    c.fillStyle = cs.color;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const upper = cs.textTransform === 'uppercase';
    if ('letterSpacing' in c) c.letterSpacing = cs.letterSpacing === 'normal' ? '0px' : cs.letterSpacing;
    for (const m of value.matchAll(/\S+/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const b = range.getClientRects()[0];
      if (!b?.width) continue;
      const shape = c.measureText('Hg'),
        tall = shape.fontBoundingBoxAscent + shape.fontBoundingBoxDescent;
      const k = tall ? b.height / tall : 1;
      page();
      c.translate(b.x, b.y + shape.fontBoundingBoxAscent * k);
      // Text inside a scaled element is measured scaled.
      if (Math.abs(k - 1) > 0.01) c.scale(k, k);
      c.fillText(upper ? m[0].toUpperCase() : m[0], 0, 0);
    }
    if ('letterSpacing' in c) c.letterSpacing = '0px';
  };

  const paintSvg = (el: SVGElement, alpha: number) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const own = alpha * num(cs.opacity);
    if (own < 0.01) return;
    const tag = el.tagName.toLowerCase();
    if (['title', 'defs', 'marker', 'clippath', 'mask', 'style', 'lineargradient', 'radialgradient', 'desc'].includes(tag)) return;
    if (tag === 'foreignobject') {
      for (const child of el.children) if (child instanceof HTMLElement) paintHtml(child, own);
      return;
    }
    const lit = /drop-shadow/.test(cs.filter);
    if (tag === 'g' || tag === 'svg' || tag === 'a') {
      if (lit) {
        c.shadowColor = /rgba?\([^)]*\)|color\([^)]*\)/.exec(cs.filter)?.[0] ?? '#ffd189';
        c.shadowBlur = 10 * scale;
      }
      for (const child of el.children) if (child instanceof SVGElement) paintSvg(child, own);
      if (lit) c.shadowBlur = 0;
      return;
    }
    const m = (el as SVGGraphicsElement).getScreenCTM?.();
    if (!m) return;
    page();
    c.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    c.globalAlpha = own;
    const paint = (value: string, box: () => DOMRect) => {
      if (clear(value)) return undefined;
      const id = /^url\(["']?#([^"')]+)/.exec(value)?.[1];
      if (!id) return value;
      const def = document.getElementById(id);
      if (!def) return undefined;
      const b = box(),
        share = (name: string, d: number) => {
          const v = def.getAttribute(name);
          return v === null ? d : v.endsWith('%') ? num(v) / 100 : num(v);
        };
      const g =
        def.tagName.toLowerCase() === 'radialgradient'
          ? c.createRadialGradient(b.x + b.width * share('cx', 0.5), b.y + b.height * share('cy', 0.5), 0, b.x + b.width * share('cx', 0.5), b.y + b.height * share('cy', 0.5), Math.max(b.width, b.height) * share('r', 0.5))
          : c.createLinearGradient(b.x + b.width * share('x1', 0), b.y + b.height * share('y1', 0), b.x + b.width * share('x2', 1), b.y + b.height * share('y2', 0));
      for (const stop of def.querySelectorAll('stop')) {
        const s = getComputedStyle(stop);
        g.addColorStop(Math.max(0, Math.min(1, stop.offset.baseVal)), s.stopColor);
      }
      return g;
    };
    const area = () => (el as SVGGraphicsElement).getBBox() as DOMRect;
    if (tag === 'text') {
      const t = el as SVGTextElement;
      c.font = [cs.fontStyle, cs.fontWeight, cs.fontSize, cs.fontFamily].join(' ');
      c.textBaseline = cs.dominantBaseline === 'middle' || cs.dominantBaseline === 'central' ? 'middle' : 'alphabetic';
      c.save();
      // Words being written on are uncovered from the left.
      const wipe = /inset\(\s*(-?[\d.]+)%?\s+(-?[\d.]+)%/.exec(cs.clipPath);
      if (wipe) {
        const b = area();
        c.beginPath();
        c.rect(b.x - b.width * 0.05, b.y - b.height, b.width * (1.05 - num(wipe[2]) / 100), b.height * 3);
        c.clip();
      }
      const runs = t.querySelectorAll('tspan').length ? [...t.querySelectorAll('tspan')] : [t];
      let x = num(t.getAttribute('x') ?? '0'),
        y = num(t.getAttribute('y') ?? '0');
      for (const run of runs) {
        const rs = run === t ? cs : getComputedStyle(run);
        const dy = run === t ? 0 : run.getAttribute('dy') ? (run.getAttribute('dy')!.endsWith('em') ? num(run.getAttribute('dy')!) * num(rs.fontSize) : num(run.getAttribute('dy')!)) : 0;
        if (run.hasAttribute('x')) x = num(run.getAttribute('x')!);
        if (run !== t && run.hasAttribute('y')) y = num(run.getAttribute('y')!);
        y += dy;
        c.textAlign = rs.textAnchor === 'middle' ? 'center' : rs.textAnchor === 'end' ? 'right' : 'left';
        const words = run.textContent ?? '';
        const line = paint(rs.stroke, area);
        if (line && num(rs.strokeWidth) > 0) {
          c.strokeStyle = line;
          c.lineWidth = num(rs.strokeWidth);
          c.lineJoin = 'round';
          c.strokeText(words, x, y);
        }
        const fill = paint(rs.fill, area);
        if (fill) {
          c.fillStyle = fill;
          c.fillText(words, x, y);
        }
        if (run !== t && !run.hasAttribute('x')) x += c.measureText(words).width;
      }
      c.restore();
      return;
    }
    const get = (name: string) => {
      const v = (el as unknown as Record<string, SVGAnimatedLength | undefined>)[name];
      return v?.baseVal?.value ?? num(el.getAttribute(name) ?? '0');
    };
    let path: Path2D | undefined;
    if (tag === 'path') {
      // A curve animated in CSS is read from the style, others from the attribute.
      const d = el.getAttribute('d');
      if (d) path = new Path2D(d);
    } else {
      path = new Path2D();
      if (tag === 'circle') path.arc(num(cs.cx) || get('cx'), num(cs.cy) || get('cy'), Math.max(0, num(cs.r) || get('r')), 0, Math.PI * 2);
      else if (tag === 'ellipse') path.ellipse(get('cx'), get('cy'), Math.max(0, get('rx')), Math.max(0, get('ry')), 0, 0, Math.PI * 2);
      else if (tag === 'rect') path.roundRect(get('x'), get('y'), get('width'), get('height'), Math.min(get('rx') || get('ry'), get('width') / 2, get('height') / 2));
      else if (tag === 'line') {
        path.moveTo(get('x1'), get('y1'));
        path.lineTo(get('x2'), get('y2'));
      } else if (tag === 'polyline' || tag === 'polygon') {
        const pts = (el.getAttribute('points') ?? '').trim().split(/[\s,]+/).map(Number);
        for (let i = 0; i + 1 < pts.length; i += 2) if (i) path.lineTo(pts[i], pts[i + 1]); else path.moveTo(pts[i], pts[i + 1]);
        if (tag === 'polygon') path.closePath();
      } else return;
    }
    if (!path) return;
    const fill = paint(cs.fill, area);
    if (fill) {
      c.globalAlpha = own * num(cs.fillOpacity || '1');
      c.fillStyle = fill;
      c.fill(path, cs.fillRule === 'evenodd' ? 'evenodd' : 'nonzero');
    }
    const line = paint(cs.stroke, area),
      width = num(cs.strokeWidth);
    if (line && width > 0) {
      c.globalAlpha = own * num(cs.strokeOpacity || '1');
      c.strokeStyle = line;
      c.lineWidth = width;
      c.lineCap = cs.strokeLinecap as CanvasLineCap;
      c.lineJoin = cs.strokeLinejoin === 'round' ? 'round' : 'miter';
      if (cs.strokeDasharray !== 'none') {
        // Lengths given against pathLength (ink that draws itself) are turned into the path's own.
        const said = el.getAttribute('pathLength'),
          unit = said ? (el as SVGGeometryElement).getTotalLength() / (num(said) || 1) : 1;
        c.setLineDash(cs.strokeDasharray.split(/[\s,]+/).map((v) => num(v) * unit));
        c.lineDashOffset = num(cs.strokeDashoffset) * unit;
      }
      c.stroke(path);
      c.setLineDash([]);
      c.lineDashOffset = 0;
    }
    const tip = /#([^"')]+)/.exec(cs.markerEnd)?.[1];
    if (tip && line) {
      // An arrowhead at the end of the line, along its last stretch.
      const g = el as SVGGeometryElement,
        far = g.getTotalLength(),
        end = g.getPointAtLength(far),
        before = g.getPointAtLength(Math.max(0, far - 4)),
        a = Math.atan2(end.y - before.y, end.x - before.x),
        s = Math.max(8, width * 3.4);
      c.fillStyle = line;
      c.beginPath();
      c.moveTo(end.x, end.y);
      c.lineTo(end.x - s * Math.cos(a - 0.42), end.y - s * Math.sin(a - 0.42));
      c.lineTo(end.x - s * Math.cos(a + 0.42), end.y - s * Math.sin(a + 0.42));
      c.fill();
    }
  };

  const paintHtml = (el: HTMLElement, alpha: number) => {
    if (el.dataset.film === 'skip' || el.hidden) return;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    const own = alpha * num(cs.opacity);
    if (own < 0.01) return;
    const b = el.getBoundingClientRect();
    // How far the element is scaled by its ancestors, for its corners and borders.
    const size = el.offsetWidth ? b.width / el.offsetWidth : 1;
    page();
    c.globalAlpha = own;
    const r = corner(cs, b, size);
    const outline = () => {
      c.beginPath();
      c.roundRect(b.x, b.y, b.width, b.height, r);
    };
    if (b.width && b.height && cs.display !== 'contents') {
      if (!clear(cs.backgroundColor)) {
        c.fillStyle = cs.backgroundColor;
        outline();
        c.fill();
      }
      for (const layer of cssList(cs.backgroundImage).reverse()) {
        const g = layer === 'none' ? undefined : cs.backgroundSize !== 'auto' && /px/.test(cs.backgroundSize) ? undefined : gradient(c, layer, b);
        if (!g) continue;
        c.fillStyle = g;
        outline();
        c.fill();
      }
      const edge = num(cs.borderTopWidth) * size;
      if (edge && cs.borderTopStyle !== 'none' && !clear(cs.borderTopColor)) {
        c.strokeStyle = cs.borderTopColor;
        c.lineWidth = edge;
        c.beginPath();
        c.roundRect(b.x + edge / 2, b.y + edge / 2, Math.max(0, b.width - edge), Math.max(0, b.height - edge), Math.max(0, r - edge / 2));
        c.stroke();
      }
    }
    const cut = cs.overflowX !== 'visible' && b.width > 0;
    if (cut) {
      c.save();
      outline();
      c.clip();
    }
    if (el instanceof HTMLCanvasElement) {
      if (el.width && el.height) {
        page();
        c.drawImage(el, b.x, b.y, b.width, b.height);
      }
    } else
      for (const child of el.childNodes) {
        if (child instanceof Text) {
          c.globalAlpha = own;
          words(child, cs);
        } else if (child instanceof SVGElement) {
          const clip = getComputedStyle(child).overflowX !== 'visible',
            box = child.getBoundingClientRect();
          if (clip) {
            c.save();
            page();
            c.beginPath();
            c.rect(box.x, box.y, box.width, box.height);
            c.clip();
          }
          paintSvg(child, own);
          if (clip) c.restore();
        } else if (child instanceof HTMLElement) paintHtml(child, own);
      }
    if (cut) c.restore();
  };
  paintHtml(root, 1);
  c.globalAlpha = 1;
}

const TYPES = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const videoType = () => (typeof MediaRecorder === 'undefined' ? undefined : TYPES.find((t) => MediaRecorder.isTypeSupported(t)));

/** Records the reel's stage from now until `finish` (which gives the file) or `cancel`. */
export function recordReel(root: HTMLElement, sound?: MediaStream) {
  const type = videoType();
  if (!type) throw Error('This browser cannot save videos.');
  const canvas = document.createElement('canvas'),
    box = root.getBoundingClientRect();
  // 720 pixels wide, as a phone video; the height follows the stage and is even, as encoders ask.
  const scale = 720 / box.width;
  canvas.width = 720;
  canvas.height = Math.round((box.height * scale) / 2) * 2;
  const pen = canvas.getContext('2d', { alpha: false })!;
  paintPage(pen, root, scale);
  const stream = canvas.captureStream(30);
  for (const track of sound?.getAudioTracks() ?? []) stream.addTrack(track);
  const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 5_000_000 });
  const pieces: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size) pieces.push(e.data);
  };
  let raf = 0,
    last = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // Thirty pictures a second are enough, and leave time for the stage itself.
    if (now - last < 30) return;
    last = now;
    paintPage(pen, root, scale);
  };
  raf = requestAnimationFrame(frame);
  recorder.start(1000);
  const end = () => {
    cancelAnimationFrame(raf);
    canvas.width = canvas.height = 1;
  };
  return {
    pause: () => recorder.state === 'recording' && recorder.pause(),
    resume: () => recorder.state === 'paused' && recorder.resume(),
    cancel: () => {
      recorder.ondataavailable = null;
      if (recorder.state !== 'inactive') recorder.stop();
      stream.getVideoTracks().forEach((t) => t.stop());
      end();
    },
    finish: () =>
      new Promise<{ file: Blob; extension: string }>((resolve, reject) => {
        const done = () => {
          stream.getVideoTracks().forEach((t) => t.stop());
          end();
          if (pieces.length) resolve({ file: new Blob(pieces, { type: type.split(';')[0] }), extension: type.includes('mp4') ? 'mp4' : 'webm' });
          else reject(Error('The video could not be saved.'));
        };
        recorder.onstop = done;
        recorder.onerror = () => reject(Error('The video could not be saved.'));
        if (recorder.state === 'inactive') done();
        else recorder.stop();
      }),
  };
}
