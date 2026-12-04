import type { Matrix, Vector } from './types';

export const rows = (a: Matrix) => a.length;
export const cols = (a: Matrix) => a[0]?.length ?? 0;
export const col = (a: Matrix, j: number): Vector => a.map((r) => r[j]!);
export const sum = (v: Vector) => v.reduce((s, x) => s + x, 0);
export const mapM = (a: Matrix, f: (x: number, i: number, j: number) => number): Matrix =>
  a.map((r, i) => r.map((x, j) => f(x, i, j)));
export const colSums = (a: Matrix): Vector => Array.from({ length: cols(a) }, (_, j) => sum(col(a, j)));
export const colMax = (a: Matrix): Vector => Array.from({ length: cols(a) }, (_, j) => Math.max(...col(a, j)));
export const colMin = (a: Matrix): Vector => Array.from({ length: cols(a) }, (_, j) => Math.min(...col(a, j)));
export const matVec = (a: Matrix, v: Vector): Vector => a.map((r) => sum(r.map((x, j) => x * v[j]!)));
export const argMax = (v: Vector) => v.reduce((best, x, i) => (x > v[best]! ? i : best), 0);
export const argMin = (v: Vector) => v.reduce((best, x, i) => (x < v[best]! ? i : best), 0);

/** Solve A x = b by Gaussian elimination with partial pivoting. Returns null if singular. */
export function solve(A: Matrix, b: Vector): Vector | null {
  const n = A.length;
  const M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    if (Math.abs(M[p]![c]!) < 1e-14) return null;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  return M.map((r, i) => r[n]! / r[i]!);
}
