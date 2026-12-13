/**
 * Convex quadratic programming by the primal active-set method:
 *   Min ½ xᵀHx + cᵀx  s.t. the rows, x ≥ 0   (H symmetric positive semidefinite).
 *
 * Constraint indices (in `active`): the rows 0…m−1, then m + j for xⱼ ≥ 0.
 * The start is a vertex found by the logging simplex (Min cᵀx over the rows,
 * or any vertex when that LP is unbounded). Each iteration solves the
 * equality-constrained subproblem on the working set from its KKT system;
 * a zero step with all inequality multipliers ≥ 0 is optimal, otherwise the
 * most negative multiplier leaves; a non-zero step is cut at the first
 * blocking constraint, which joins the working set. Everything is exact (Q).
 *
 * Anti-cycling: at a degenerate point a zero step can add a constraint that a
 * later iteration drops again. Once an iterate (point and working set) repeats,
 * the rest of the run uses Bland-style lowest-index choices: the lowest-index
 * constraint with a negative multiplier leaves, and ties among blocking
 * constraints go to the lowest index (always the case). The iteration cap
 * stays as the last resort.
 */
import { add, cmp, div, isZero, mul, neg, q, sign, sub, toNumber, fromNumber, type Q } from './rational';
import { solveLPLogged } from './tableau';
import type { ArtificialMode, LinRow, LPSolution } from './types';

const ZERO = q(0);
const MAX_ITERATIONS = 1000;

export interface QPIteration<T> {
  /** Working set at this iterate (constraint indices, ascending). */
  active: number[];
  x: T[];
  /** Multiplier of each working-set constraint, aligned with `active` (empty when the subproblem has none). */
  multipliers: T[];
}

export interface QPExactResult {
  status: 'optimal' | 'infeasible' | 'unbounded';
  x?: Q[];
  value?: Q;
  steps: QPIteration<Q>[];
  /** The LP that found the starting vertex. */
  start: LPSolution;
}

/** A constraint aᵀx ≥ b (or = b). */
interface Con {
  a: Q[];
  b: Q;
  eq: boolean;
}

const dot = (a: Q[], x: Q[]): Q => a.reduce((s, ai, j) => add(s, mul(ai, x[j]!)), ZERO);

/**
 * Solves M z = r by Gaussian elimination; free unknowns are set to 0.
 * Returns null when the system is inconsistent.
 */
function gaussSolve(M: Q[][], r: Q[]): Q[] | null {
  const rows = M.map((row, i) => [...row, r[i]!]);
  const n = M[0]?.length ?? 0;
  const pivots: number[] = [];
  let pr = 0;
  for (let col = 0; col < n && pr < rows.length; col++) {
    const p = rows.findIndex((row, i) => i >= pr && !isZero(row[col]!));
    if (p < 0) continue;
    [rows[pr], rows[p]] = [rows[p]!, rows[pr]!];
    const piv = rows[pr]![col]!;
    rows[pr] = rows[pr]!.map((v) => div(v, piv));
    for (let i = 0; i < rows.length; i++) {
      if (i === pr || isZero(rows[i]![col]!)) continue;
      const f = rows[i]![col]!;
      rows[i] = rows[i]!.map((v, j) => sub(v, mul(f, rows[pr]![j]!)));
    }
    pivots.push(col);
    pr++;
  }
  for (let i = pr; i < rows.length; i++) if (!isZero(rows[i]![n]!)) return null;
  const z: Q[] = new Array<Q>(n).fill(ZERO);
  pivots.forEach((col, i) => (z[col] = rows[i]![n]!));
  return z;
}

/** A basis of the null space of K (rows × n). */
function nullSpace(K: Q[][], n: number): Q[][] {
  const rows = K.map((r) => [...r]);
  const pivots: number[] = [];
  let pr = 0;
  for (let col = 0; col < n && pr < rows.length; col++) {
    const p = rows.findIndex((row, i) => i >= pr && !isZero(row[col]!));
    if (p < 0) continue;
    [rows[pr], rows[p]] = [rows[p]!, rows[pr]!];
    const piv = rows[pr]![col]!;
    rows[pr] = rows[pr]!.map((v) => div(v, piv));
    for (let i = 0; i < rows.length; i++) {
      if (i === pr || isZero(rows[i]![col]!)) continue;
      const f = rows[i]![col]!;
      rows[i] = rows[i]!.map((v, j) => sub(v, mul(f, rows[pr]![j]!)));
    }
    pivots.push(col);
    pr++;
  }
  const basis: Q[][] = [];
  for (let free = 0; free < n; free++) {
    if (pivots.includes(free)) continue;
    const z: Q[] = new Array<Q>(n).fill(ZERO);
    z[free] = q(1);
    pivots.forEach((col, i) => (z[col] = neg(rows[i]![free]!)));
    basis.push(z);
  }
  return basis;
}

const rank = (A: Q[][], n: number): number => n - nullSpace(A, n).length;

function constraints(rows: LinRow[], n: number): Con[] {
  const cons: Con[] = rows.map((r) => {
    const a = Array.from({ length: n }, (_, j) => r.coeffs[j] ?? ZERO);
    return r.rel === '<=' ? { a: a.map(neg), b: neg(r.rhs), eq: false } : { a, b: r.rhs, eq: r.rel === '=' };
  });
  for (let j = 0; j < n; j++) cons.push({ a: Array.from({ length: n }, (_, k) => (k === j ? q(1) : ZERO)), b: ZERO, eq: false });
  return cons;
}

/** Exact active-set QP. `H` must be symmetric positive semidefinite. */
export function solveQPExact(H: Q[][], c: Q[], rows: LinRow[], mode: ArtificialMode = 'bigM'): QPExactResult {
  const n = c.length;
  const varNames = c.map((_, j) => `x${j + 1}`);
  let start = solveLPLogged({ sense: 'min', c, rows, varNames }, mode);
  if (start.status === 'unbounded') start = solveLPLogged({ sense: 'min', c: c.map(() => ZERO), rows, varNames }, mode);
  if (start.status !== 'optimal') return { status: 'infeasible', steps: [], start };

  const cons = constraints(rows, n);
  let x = start.x!;
  // working set: equalities, then active inequalities, keeping the rows independent
  const W: number[] = [];
  const tryAdd = (i: number) => {
    const A = [...W, i].map((k) => cons[k]!.a);
    if (rank(A, n) === W.length + 1) W.push(i);
  };
  cons.forEach((con, i) => con.eq && tryAdd(i));
  cons.forEach((con, i) => !con.eq && cmp(dot(con.a, x), con.b) === 0 && tryAdd(i));

  const steps: QPIteration<Q>[] = [];
  const seen = new Set<string>();
  let bland = false;
  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    W.sort((a, b) => a - b);
    const key = `${W.join(',')}|${x.map((v) => `${v.n}/${v.d}`).join(',')}`;
    if (seen.has(key)) bland = true;
    seen.add(key);
    const k = W.length;
    const A = W.map((i) => cons[i]!.a);
    const g = H.map((row, i) => add(dot(row, x), c[i]!));
    // [H −Aᵀ; A 0] [p; λ] = [−g; 0]
    const M: Q[][] = [
      ...H.map((row, i) => [...row, ...A.map((a) => neg(a[i]!))]),
      ...A.map((a) => [...a, ...new Array<Q>(k).fill(ZERO)]),
    ];
    const z = gaussSolve(M, [...g.map(neg), ...new Array<Q>(k).fill(ZERO)]);
    let p: Q[];
    let lambda: Q[] = [];
    let unboundedDir = false;
    if (z) {
      p = z.slice(0, n);
      lambda = z.slice(n);
    } else {
      // singular, inconsistent subproblem: descend along a direction where the objective is linear
      const Z = nullSpace([...H, ...A], n);
      p = new Array<Q>(n).fill(ZERO);
      for (const v of Z) {
        const t = dot(v, g);
        p = p.map((pj, j) => sub(pj, mul(t, v[j]!)));
      }
      unboundedDir = true;
    }
    steps.push({ active: [...W], x, multipliers: lambda });

    if (p.every(isZero)) {
      let worst = -1;
      W.forEach((i, idx) => {
        if (cons[i]!.eq || sign(lambda[idx]!) >= 0) return;
        // W is ascending, so under Bland the first negative multiplier is the lowest index
        if (worst < 0 || (!bland && cmp(lambda[idx]!, lambda[worst]!) < 0)) worst = idx;
      });
      if (worst < 0) {
        const value = add(mul(q(1, 2), dot(x, H.map((row) => dot(row, x)))), dot(c, x));
        return { status: 'optimal', x, value, steps, start };
      }
      W.splice(worst, 1);
      continue;
    }

    let alpha: Q | null = unboundedDir ? null : q(1);
    let blocking = -1;
    cons.forEach((con, i) => {
      if (W.includes(i)) return;
      const ap = dot(con.a, p);
      if (sign(ap) >= 0) return;
      const t = div(sub(con.b, dot(con.a, x)), ap);
      if (alpha === null || cmp(t, alpha) < 0) {
        alpha = t;
        blocking = i;
      }
    });
    if (alpha === null) return { status: 'unbounded', steps, start };
    const step = alpha as Q;
    x = x.map((xj, j) => add(xj, mul(step, p[j]!)));
    if (blocking >= 0) W.push(blocking);
  }
  throw new Error(`Active-set QP: no optimum after ${MAX_ITERATIONS} iterations`);
}

/** Active-set QP on numbers (converted to exact rationals inside). */
export function solveQP(
  H: number[][],
  c: number[],
  rows: LinRow[],
): { status: QPExactResult['status']; x: number[]; value: number; steps: QPIteration<number>[] } {
  const r = solveQPExact(H.map((row) => row.map(fromNumber)), c.map(fromNumber), rows);
  const nums = (xs: Q[]) => xs.map(toNumber);
  return {
    status: r.status,
    x: r.x ? nums(r.x) : [],
    value: r.value ? toNumber(r.value) : 0,
    steps: r.steps.map((s) => ({ active: s.active, x: nums(s.x), multipliers: nums(s.multipliers) })),
  };
}
