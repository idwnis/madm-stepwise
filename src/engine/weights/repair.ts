/**
 * Help for an inconsistent pairwise matrix (IR > 0.1, T p.44): which single judgment to change, and to what.
 *
 * Every judgment a_ij (i < j) is tried with every value of Saaty's scale. Among the changes that bring
 * IR down to 0.1 or less, the smallest one (fewest scale steps) wins; if no single change is enough,
 * the change that lowers IR the most is offered. The judgment that disagrees most with the weights,
 * ε_ij = a_ij · w_j / w_i (1 for a perfectly consistent matrix), is reported as well.
 */
import type { Matrix } from '../core/types';
import { IRI, IR_THRESHOLD } from './ahp';

/** Saaty's scale 9 … 2, 1, 1/2 … 1/9. */
export const SAATY = [9, 8, 7, 6, 5, 4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8, 1 / 9];
const stepOf = (x: number) => SAATY.reduce((b, v, k) => (Math.abs(Math.log(v / x)) < Math.abs(Math.log(SAATY[b]! / x)) ? k : b), 0);

/** Weights by the approximate method (normalize columns, average rows) at full precision. */
export function approxWeights(a: Matrix): number[] {
  const n = a.length;
  const s = a[0]!.map((_, j) => a.reduce((t, r) => t + r[j]!, 0));
  return a.map((r) => r.reduce((t, x, j) => t + x / s[j]!, 0) / n);
}

/** IR of the matrix with approximate weights, as the solution computes it (precise mode). */
export function irOf(a: Matrix): number {
  const n = a.length;
  if (n <= 2) return 0;
  const w = approxWeights(a);
  const lambda = a.reduce((t, r, i) => t + r.reduce((u, x, j) => u + x * w[j]!, 0) / w[i]!, 0) / n;
  return (lambda - n) / (n - 1) / IRI[n]!;
}

export interface Repair {
  i: number;
  j: number;
  from: number;
  to: number;
  /** IR after the change */
  IR: number;
  /** IR now */
  before: number;
  /** the change alone is enough to reach IR ≤ 0.1 */
  enough: boolean;
}

export interface Worst { i: number; j: number; epsilon: number }

/** The judgment that disagrees most with the derived weights. */
export function worstJudgment(a: Matrix): Worst | null {
  const n = a.length;
  if (n <= 2) return null;
  const w = approxWeights(a);
  let best: Worst | null = null;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const epsilon = (a[i]![j]! * w[j]!) / w[i]!;
    if (!best || Math.abs(Math.log(epsilon)) > Math.abs(Math.log(best.epsilon))) best = { i, j, epsilon };
  }
  return best;
}

/** The suggested single change, or null when the matrix is already acceptable (or too small to be inconsistent). */
export function suggestRepair(a: Matrix): Repair | null {
  const n = a.length;
  if (n <= 2 || !IRI[n]) return null;
  const before = irOf(a);
  if (before <= IR_THRESHOLD) return null;
  let best: (Repair & { steps: number }) | null = null;
  const work = a.map((r) => [...r]);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const from = a[i]![j]!;
    const k0 = stepOf(from);
    for (let k = 0; k < SAATY.length; k++) {
      if (k === k0) continue;
      const to = SAATY[k]!;
      work[i]![j] = to; work[j]![i] = 1 / to;
      const IR = irOf(work);
      const cand = { i, j, from, to, IR, before, enough: IR <= IR_THRESHOLD, steps: Math.abs(k - k0) };
      const better = !best
        || (cand.enough && !best.enough)
        || (cand.enough && best.enough && (cand.steps < best.steps || (cand.steps === best.steps && cand.IR < best.IR)))
        || (!cand.enough && !best.enough && cand.IR < best.IR);
      if (better) best = cand;
    }
    work[i]![j] = from; work[j]![i] = 1 / from;
  }
  if (!best || best.IR >= before) return null;
  const { steps: _steps, ...repair } = best;
  return repair;
}
