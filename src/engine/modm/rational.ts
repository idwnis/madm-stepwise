/** Exact rational numbers over bigint. Invariant: d > 0 and gcd(|n|, d) = 1. */
export type Q = { n: bigint; d: bigint };

const MINUS = '−';

const abs = (x: bigint): bigint => (x < 0n ? -x : x);

function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

function make(n: bigint, d: bigint): Q {
  if (d === 0n) throw new RangeError('Rational with zero denominator');
  if (d < 0n) {
    n = -n;
    d = -d;
  }
  const g = gcd(n, d);
  return g > 1n ? { n: n / g, d: d / g } : { n, d };
}

const big = (x: number | bigint): bigint => {
  if (typeof x === 'bigint') return x;
  if (!Number.isInteger(x)) throw new RangeError('q() needs integers; use fromNumber for decimals');
  return BigInt(x);
};

export function q(n: number | bigint, d: number | bigint = 1): Q {
  return make(big(n), big(d));
}

export const add = (a: Q, b: Q): Q => make(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q): Q => make(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q): Q => make(a.n * b.n, a.d * b.d);
export function div(a: Q, b: Q): Q {
  if (b.n === 0n) throw new RangeError('Division by zero');
  return make(a.n * b.d, a.d * b.n);
}
export const neg = (a: Q): Q => ({ n: -a.n, d: a.d });
export function cmp(a: Q, b: Q): -1 | 0 | 1 {
  const l = a.n * b.d;
  const r = b.n * a.d;
  return l < r ? -1 : l > r ? 1 : 0;
}
export const isZero = (a: Q): boolean => a.n === 0n;
/** |a| */
export const absQ = (a: Q): Q => (a.n < 0n ? neg(a) : a);
export const sign = (a: Q): -1 | 0 | 1 => (a.n < 0n ? -1 : a.n > 0n ? 1 : 0);
export const toNumber = (a: Q): number => Number(a.n) / Number(a.d);

/** Most digits (before and after the point together) a typed number may have: more would only build giant bigints. */
const MAX_DIGITS = 200;

/** Exact value of a plain decimal literal: [-]digits[.digits][e[+-]exp]. */
function fromDecimal(text: string, maxDigits = Infinity): Q | null {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (!m) return null;
  const [, s, ip = '', fp = '', ex = '0'] = m;
  if (ip === '' && fp === '') return null;
  if (ip.length + fp.length > maxDigits) return null;
  let n = BigInt(ip + fp);
  if (s === '-') n = -n;
  const e = Number(ex) - fp.length;
  return e >= 0 ? q(n * 10n ** BigInt(e)) : make(n, 10n ** BigInt(-e));
}

export function fromNumber(x: number): Q {
  if (!Number.isFinite(x)) throw new RangeError('fromNumber needs a finite number');
  return fromDecimal(x.toString()) as Q;
}

/** Persian (۰-۹) and Arabic-Indic (٠-٩) digits to Latin; ٫ to '.'; ٬ dropped; ∕ ⁄ to '/'. */
function normalize(text: string): string {
  return text
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/٬/g, '')
    .replace(/[∕⁄]/g, '/')
    .replace(/−/g, '-')
    .trim();
}

/** Typed text may not ask for a huge power of ten (|exponent| > MAX_EXP) — it would build a giant bigint. */
const MAX_EXP = 30;
const expOk = (s: string): boolean => {
  const m = /[eE]([+-]?\d+)$/.exec(s);
  return !m || Math.abs(Number(m[1])) <= MAX_EXP;
};

/**
 * Accepts `12`, `-0.074`, `4/7`, Persian/Arabic digits. Null when unusable (incl. zero denominator,
 * and more than `MAX_DIGITS` digits in either part of a fraction).
 */
export function parseQ(text: string): Q | null {
  const t = normalize(text);
  if (!expOk(t.includes('/') ? t.slice(0, t.indexOf('/')).trim() : t) || !expOk(t.slice(t.indexOf('/') + 1).trim())) return null;
  if (t === '') return null;
  const slash = t.indexOf('/');
  if (slash < 0) return fromDecimal(t, MAX_DIGITS);
  const a = fromDecimal(t.slice(0, slash).trim(), MAX_DIGITS);
  const b = fromDecimal(t.slice(slash + 1).trim(), MAX_DIGITS);
  if (!a || !b || isZero(b)) return null;
  return div(a, b);
}

/** Integer; else fraction a/b when b ≤ 1000; else decimal with `decimals` places. */
export function formatQ(x: Q, decimals: number): string {
  const neg_ = x.n < 0n;
  const n = abs(x.n);
  const sgn = neg_ ? MINUS : '';
  if (x.d === 1n) return sgn + n.toString();
  if (x.d <= 1000n) return `${sgn}${n}/${x.d}`;
  const scale = 10n ** BigInt(decimals);
  // round half up on the magnitude
  const r = (n * scale * 2n + x.d) / (x.d * 2n);
  const digits = r.toString().padStart(decimals + 1, '0');
  const int = digits.slice(0, digits.length - decimals);
  const frac = digits.slice(digits.length - decimals);
  const body = decimals > 0 ? `${int}.${frac}` : int;
  return (r === 0n ? '' : sgn) + body;
}
