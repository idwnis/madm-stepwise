/** Helpers that write actual numbers into LaTeX. Formulas always use Latin digits (PLAN Q8). */

export function num(x: number, decimals: number): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : x < 0 ? '-\\infty' : '\\text{NaN}';
  if (Number.isInteger(x)) return String(x);
  const s = x.toFixed(decimals);
  // keep at least one significant digit for tiny numbers instead of printing 0.000
  if (Number(s) === 0 && x !== 0) return x.toPrecision(2);
  return s;
}

/** Number wrapped in parentheses when negative, for use inside sums/products. */
export function pnum(x: number, decimals: number): string {
  const s = num(x, decimals);
  return x < 0 ? `(${s})` : s;
}

export const frac = (a: string, b: string) => `\\frac{${a}}{${b}}`;
export const sub = (name: string, ...idx: (number | string)[]) => `${name}_{${idx.join('')}}`;
