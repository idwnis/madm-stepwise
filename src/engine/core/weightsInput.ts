import type { EngineOptions, Issue, Step, Vector } from './types';
import { critLabels, err, keyLabel, warn } from './outcome';
import { sum } from './matrix';
import { makeRounder } from './rounding';

/**
 * Validate weights supplied to a ranking method. Weights whose sum is 1 within 0.005
 * (e.g. the book's rounded weights summing to 1.001) are used as given; others are rescaled to Σ = 1.
 */
export function prepareWeights(w: Vector, n: number, opts: EngineOptions):
  { ok: true; weights: Vector; issues: Issue[]; step: Step } | { ok: false; issues: Issue[] } {
  if (w.length !== n) return { ok: false, issues: [err('weights.lengthMismatch', { expected: n })] };
  if (w.some((x) => !Number.isFinite(x) || x < 0)) return { ok: false, issues: [err('weights.negative')] };
  const s = sum(w);
  if (s === 0) return { ok: false, issues: [err('weights.allZero')] };
  const r = makeRounder(opts.rounding);
  const issues: Issue[] = [];
  let weights = w;
  if (Math.abs(s - 1) > 0.005) {
    weights = w.map((x) => r(x / s));
    issues.push(warn('weights.renormalized', { sum: s }));
  }
  return {
    ok: true,
    weights,
    issues,
    step: {
      id: 'weights.used',
      titleKey: 'weights.used.title',
      formula: weights === w ? undefined : "w'_j = \\frac{w_j}{\\sum_j w_j}",
      tables: [{ id: 'w', titleKey: 'weights.table', rowLabels: [keyLabel('weights.w')], colLabels: [...critLabels(n), keyLabel('stat.sum')], values: [[...weights, sum(weights)]] }],
      explanation: { key: weights === w ? 'weights.used.asGiven' : 'weights.used.renormalized', params: { sum: s } },
    },
  };
}
