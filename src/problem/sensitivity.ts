/**
 * Weight sensitivity: change one criterion's weight, rescale the others proportionally
 * (so Σw = 1 and their ratios stay), and see whether each method still picks the same winner.
 */
import type { EngineOptions, Vector } from '../engine/core/types';
import type { Problem } from './model';
import { runProblem } from './run';

/** w with w_j set to x and the other weights rescaled proportionally. */
export function shiftWeight(w: Vector, j: number, x: number): Vector {
  const rest = 1 - w[j]!;
  const n = w.length;
  return w.map((v, k) => (k === j ? x : rest > 1e-12 ? (v * (1 - x)) / rest : (1 - x) / (n - 1)));
}

/** The same problem, but with the given weights typed in directly (LINMAP / entropy are not re-run). */
export function withWeights(p: Problem, w: Vector): Problem {
  return { ...p, weights: { ...p.weights, kind: 'direct', direct: w.map((x) => String(x)), experts: [] } };
}

export type Winners = Record<string, number[]>;

export function winnersAt(p: Problem, w: Vector, opts: EngineOptions): Winners {
  const r = runProblem(withWeights(p, w), opts);
  return Object.fromEntries(r.results.filter((x) => x.method !== 'linmap').map((x) => [x.method, x.ranking.order.filter((i) => x.ranking.ranks[i] === 1)]));
}

const same = (a: Winners, b: Winners) => Object.keys(a).every((k) => (a[k] ?? []).join() === (b[k] ?? []).join());

export interface Stability { criterion: number; weight: number; lo: number; hi: number }

/**
 * For every criterion, the interval of its weight (others rescaled) over which every method keeps its
 * current winner. Scanned on a grid of `steps` points, then refined by bisection at both ends.
 */
export function stability(p: Problem, w: Vector, opts: EngineOptions, steps = 40): Stability[] {
  const base = winnersAt(p, w, opts);
  const ok = (j: number, x: number) => same(winnersAt(p, shiftWeight(w, j, x), opts), base);
  return w.map((wj, j) => {
    const edge = (dirn: -1 | 1) => {
      let good = wj, prev = wj;
      for (let s = 1; s <= steps; s++) {
        const x = dirn < 0 ? wj - (wj * s) / steps : wj + ((1 - wj) * s) / steps;
        if (!ok(j, x)) { good = prev; let bad = x; for (let it = 0; it < 12; it++) { const mid = (good + bad) / 2; if (ok(j, mid)) good = mid; else bad = mid; } return good; }
        prev = x;
      }
      return dirn < 0 ? 0 : 1;
    };
    return { criterion: j, weight: wj, lo: edge(-1), hi: edge(1) };
  });
}
