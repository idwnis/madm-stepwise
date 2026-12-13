import { type Q, add, cmp, formatQ, isZero, mul, q, sign, sub, neg } from './rational';

/** A value a + b·M with M a symbolic "very large" constant (never a number). */
export type BM = { a: Q; m: Q };

export const bm = (a: Q, m: Q = q(0)): BM => ({ a, m });
export const addBM = (x: BM, y: BM): BM => bm(add(x.a, y.a), add(x.m, y.m));
export const subBM = (x: BM, y: BM): BM => bm(sub(x.a, y.a), sub(x.m, y.m));
export const mulBMQ = (x: BM, k: Q): BM => bm(mul(x.a, k), mul(x.m, k));

/** Compares the M coefficient first, then the constant part. */
export function cmpBM(x: BM, y: BM): -1 | 0 | 1 {
  const c = cmp(x.m, y.m);
  return c !== 0 ? c : cmp(x.a, y.a);
}

const MINUS = '−';

/** `3 − 2M`, `M`, `−4/7`, `0`; a fractional M coefficient is bracketed: `(3/2)M`, `−(3/2)M`. */
export function formatBM(x: BM, decimals: number): string {
  if (isZero(x.m)) return formatQ(x.a, decimals);
  const mPart = (k: Q): string => {
    if (cmp(k, q(1)) === 0) return 'M';
    const s = formatQ(k, decimals);
    return s.includes('/') ? `(${s})M` : `${s}M`;
  };
  if (isZero(x.a)) return sign(x.m) < 0 ? MINUS + mPart(neg(x.m)) : mPart(x.m);
  const op = sign(x.m) < 0 ? MINUS : '+';
  return `${formatQ(x.a, decimals)} ${op} ${mPart(sign(x.m) < 0 ? neg(x.m) : x.m)}`;
}
