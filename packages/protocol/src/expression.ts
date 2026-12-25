// Plain maths the tutor writes ("a*x^2 - c", "2 sin(t)", "√(x)") read into the desktop engine's expression tree
// (`MathExpression` in math-model.ts). A small recursive-descent reader: nothing is evaluated as code, only the known
// operators, functions, x, t, pi, e and the scene's own control names are accepted.
import type { MathExpression } from './math-model.ts';

const FUNCTIONS = { sin: 'sin', cos: 'cos', tan: 'tan', sqrt: 'sqrt', abs: 'abs', exp: 'exp', ln: 'ln', log: 'ln' } as const;
type Op = Exclude<MathExpression, number | { control: string } | { variable: 'x' | 't' }>['op'];
type Token = { kind: 'number'; value: number } | { kind: 'name'; value: string } | { kind: 'symbol'; value: string };

function tokens(source: string, names: ReadonlySet<string>): Token[] {
  const text = source
    .replace(/[−–]/g, '-')
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/√/g, ' sqrt ')
    .replace(/π/g, ' pi ');
  const out: Token[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z]\w*)|(\*\*|[-+*/^()]))/y;
  let at = 0;
  while (at < text.length) {
    if (/^\s*$/.test(text.slice(at))) break;
    pattern.lastIndex = at;
    const m = pattern.exec(text);
    if (!m) throw Error('Unexpected "' + text.slice(at).trim().slice(0, 8) + '" in ' + source);
    at = pattern.lastIndex;
    if (m[1]) out.push({ kind: 'number', value: Number(m[1]) });
    else if (m[2]) {
      // A control named with hyphens ("side-length") is one name; otherwise "-" is subtraction (x-1).
      let name = m[2];
      const start = at - m[2].length;
      for (const known of names)
        if (known.length > name.length && known.startsWith(m[2] + '-') && text.startsWith(known, start)) name = known;
      at += name.length - m[2].length;
      out.push({ kind: 'name', value: name });
    }
    else out.push({ kind: 'symbol', value: m[3] === '**' ? '^' : m[3] });
  }
  return out;
}

const op = (name: Op, ...args: MathExpression[]): MathExpression => ({ op: name, args });
/** Long sums and products become balanced trees, so they stay within the engine's depth limit. */
function balanced(items: MathExpression[], name: 'add' | 'multiply'): MathExpression {
  if (items.length === 1) return items[0];
  const half = Math.ceil(items.length / 2);
  return op(name, balanced(items.slice(0, half), name), balanced(items.slice(half), name));
}

/**
 * Reads `source` into an expression. `names` are the control IDs it may use; `point` refuses x (a point's coordinates
 * may use t and controls, never the plot variable).
 */
export function readExpression(source: string, names: ReadonlySet<string>, point = false): MathExpression {
  const list = tokens(source, names);
  let i = 0;
  const peek = () => list[i];
  const is = (value: string) => peek()?.kind === 'symbol' && peek()!.value === value;
  const expect = (value: string) => {
    if (!is(value)) throw Error('Expected "' + value + '" in ' + source);
    i++;
  };
  // An operand can start a term with no sign between: 2x, 3(x + 1), x(x - 2), 2 sin(t).
  const startsOperand = () => !!peek() && (peek()!.kind !== 'symbol' || peek()!.value === '(');

  function sum(): MathExpression {
    const terms = [signed()];
    while (is('+') || is('-')) {
      const minus = peek()!.value === '-';
      i++;
      const term = signed();
      terms.push(minus ? op('negate', term) : term);
    }
    return balanced(terms, 'add');
  }
  function signed(): MathExpression {
    if (is('-')) {
      i++;
      return op('negate', signed());
    }
    if (is('+')) i++;
    return product();
  }
  function product(): MathExpression {
    const factors = [power()];
    for (;;) {
      if (is('*')) {
        i++;
        factors.push(power());
      } else if (is('/')) {
        i++;
        const divisor = power();
        factors.push(op('divide', factors.pop()!, divisor));
      } else if (startsOperand()) factors.push(power());
      else break;
    }
    return balanced(factors, 'multiply');
  }
  function power(): MathExpression {
    const base = atom();
    if (!is('^')) return base;
    i++;
    // Right-associative: 2^3^2 = 2^(3^2). A negative exponent is allowed: x^-1.
    const exponent = is('-') ? (i++, op('negate', power())) : power();
    return op('power', base, exponent);
  }
  function atom(): MathExpression {
    const t = peek();
    if (!t) throw Error('Incomplete expression: ' + source);
    i++;
    if (t.kind === 'number') return t.value;
    if (t.kind === 'symbol') {
      if (t.value !== '(') throw Error('Unexpected "' + t.value + '" in ' + source);
      const inner = sum();
      expect(')');
      return inner;
    }
    const name = t.value;
    if (Object.hasOwn(FUNCTIONS, name)) {
      const fn = FUNCTIONS[name as keyof typeof FUNCTIONS];
      // sin(x) or sin x: a function applies to the following operand.
      return op(fn, is('(') ? atom() : power());
    }
    if (name === 'x' || name === 't') {
      if (name === 'x' && point) throw Error('A point cannot use x; use a control or t: ' + source);
      return { variable: name };
    }
    if (name === 'pi') return Math.PI;
    if (name === 'e') return Math.E;
    if (names.has(name)) return { control: name };
    throw Error('Unknown name "' + name + '" in ' + source);
  }
  const result = sum();
  if (i < list.length) throw Error('Unexpected "' + String(peek()!.value) + '" in ' + source);
  return result;
}

/** Whether an expression changes with time, so its graph animates. */
export const usesTime = (e: MathExpression): boolean =>
  typeof e !== 'number' && ('variable' in e ? e.variable === 't' : 'args' in e && e.args.some(usesTime));

/**
 * The value of an expression for given control values, x and time t (seconds). NaN when undefined (a division by
 * zero, the root of a negative number) or out of range, never an exception.
 */
export function evaluate(e: MathExpression, controls: Readonly<Record<string, number>> = {}, x = 0, t = 0): number {
  if (typeof e === 'number') return e;
  if ('control' in e) return Number(controls[e.control]);
  if ('variable' in e) return e.variable === 'x' ? x : t;
  const a = evaluate(e.args[0], controls, x, t),
    b = e.args.length === 2 ? evaluate(e.args[1], controls, x, t) : 0;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return NaN;
  let v: number;
  switch (e.op) {
    case 'add':
      v = a + b;
      break;
    case 'subtract':
      v = a - b;
      break;
    case 'multiply':
      v = a * b;
      break;
    case 'divide':
      v = b === 0 ? NaN : a / b;
      break;
    case 'power':
      v = a ** b;
      break;
    case 'negate':
      v = -a;
      break;
    case 'sin':
      v = Math.sin(a);
      break;
    case 'cos':
      v = Math.cos(a);
      break;
    case 'tan':
      v = Math.abs(Math.cos(a)) < 1e-10 ? NaN : Math.tan(a);
      break;
    case 'sqrt':
      v = Math.sqrt(a);
      break;
    case 'abs':
      v = Math.abs(a);
      break;
    case 'exp':
      v = Math.exp(a);
      break;
    default:
      v = Math.log(a);
  }
  return Number.isFinite(v) && Math.abs(v) <= 1_000_000 ? v : NaN;
}

/** The `{expression}` parts of a label such as "Area = {s*s} cm²". */
export const PLACEHOLDER = /\{([^{}]{1,60})\}/g;
/** A number as a board label shows it: at most two decimals, no trailing zeros. */
export const shown = (v: number) => (Number.isFinite(v) ? String(Number(v.toFixed(2))) : '?');
