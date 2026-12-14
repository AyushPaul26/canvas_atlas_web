// Typesets short maths captions ("2 × 18 = 36", "√36 = 6", "y = x² - 4") with KaTeX. Prose stays as text.
// KaTeX runs with trust disabled, so model text cannot create links, styles or HTML.
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { flag } from '../flags';

const MATHS = /[=×÷√²³^≤≥<>±]|\d\s*[-+*/x]\s*\d/;

/** LaTeX for a short maths caption, or undefined when the text is prose. */
export function toLatex(text: string): string | undefined {
  const t = text.trim();
  if (!t || t.length > 120 || !MATHS.test(t)) return undefined;
  // Mostly words (more than four words of three or more letters) reads better as plain text.
  if ((t.match(/[A-Za-z]{3,}/g) ?? []).length > 4) return undefined;
  const escaped = t
    .replace(/\\/g, '')
    .replace(/[{}#$%&_~]/g, (c) => '\\' + c)
    .replace(/√\s*\(([^)]*)\)/g, '\\sqrt{$1}')
    .replace(/√\s*([\d.]+|[A-Za-z])/g, '\\sqrt{$1}')
    .replace(/²/g, '^{2}')
    .replace(/³/g, '^{3}')
    .replace(/\^(\d+)/g, '^{$1}')
    .replace(/×/g, ' \\times ')
    .replace(/(\d)\s*x\s*(\d)/g, '$1 \\times $2')
    .replace(/÷/g, ' \\div ')
    .replace(/±/g, ' \\pm ')
    .replace(/≤/g, ' \\le ')
    .replace(/≥/g, ' \\ge ')
    .replace(/[−–]/g, '-');
  // Words of two or more letters become upright text; single letters stay as variables.
  return escaped.replace(/(?<![\\A-Za-z])([A-Za-z]{2,}(?:\s+[A-Za-z]{2,})*)/g, (word, _w, at: number, all: string) =>
    all[at - 1] === '\\' ? word : '\\text{ ' + word + ' }',
  );
}

export function MathText({ text }: { text: string }) {
  const latex = flag('handDrawn') ? toLatex(text) : undefined;
  if (!latex) return <>{text}</>;
  let html: string;
  try {
    html = katex.renderToString(latex, { throwOnError: true, trust: false, strict: 'ignore', output: 'html' });
  } catch {
    return <>{text}</>;
  }
  return <span className="math-text" role="math" aria-label={text} dangerouslySetInnerHTML={{ __html: html }} />;
}
