import { expect } from 'vitest';
import type { EngineOptions, Outcome } from '../core/types';

export const PRECISE: EngineOptions = { rounding: { mode: 'precise' } };
export const BOOK: EngineOptions = { rounding: { mode: 'rounded', decimals: 3 } };

export function unwrap<T>(o: Outcome<T>): T {
  if (!o.ok) throw new Error('Expected ok outcome, got issues: ' + JSON.stringify(o.issues));
  return o.value;
}

export function expectClose(actual: number | number[] | number[][], expected: number | readonly number[] | readonly (readonly number[])[], tol = 1e-9) {
  const a = JSON.stringify(actual);
  const walk = (x: unknown, y: unknown, path: string) => {
    if (Array.isArray(y)) {
      expect(Array.isArray(x), `${path} should be array in ${a}`).toBe(true);
      expect((x as unknown[]).length, `${path} length`).toBe(y.length);
      y.forEach((v, i) => walk((x as unknown[])[i], v, `${path}[${i}]`));
    } else {
      const diff = Math.abs((x as number) - (y as number));
      expect(diff <= tol, `${path}: got ${x}, expected ${y} (tol ${tol})`).toBe(true);
    }
  };
  walk(actual, expected, 'value');
}
