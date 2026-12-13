import type { Issue, Outcome, Step } from '../../core/types';
import { err, fail, succeed, warn } from '../../core/outcome';
import { absQ, add, cmp, div, isZero, mul, neg, q, sign, type Q } from '../rational';
import type { LP, ModmMethod, ModmModel, ModmOptions, ModmResult } from '../types';
import { failLP, finalResult, fmt, modelStep, pushPlot, resultStep, roundQ, solveStep, subscripted, transformedStep } from './common';

type Weighting = Extract<ModmMethod, { id: 'weighting' }>;

/**
 * Weighting: Max Z = Σ wᵢ·fᵢ/sᵢ over the system, where a Min objective enters
 * as Max(−fᵢ) and sᵢ = Σⱼ|cᵢⱼ| when `normalize` (else 1). Weights not summing
 * to 1 are rescaled with a warning. In rounded mode the combined coefficients
 * are rounded to the display decimals before solving (the book, p.100).
 */
export function weighting(m: ModmModel, method: Weighting, o: ModmOptions): Outcome<ModmResult> {
  const k = m.objectives.length;
  if (method.weights.length !== k) return fail([err('modm.invalidMethod', { field: 'weights' })]);
  if (method.weights.some((w) => sign(w) < 0)) return fail([err('modm.invalidMethod', { field: 'weights' })]);
  const sum = method.weights.reduce(add, q(0));
  if (isZero(sum)) return fail([err('modm.invalidMethod', { field: 'weights' })]);

  const issues: Issue[] = [];
  const notes: NonNullable<Step['notes']> = [];
  let weights = method.weights;
  if (cmp(sum, q(1)) !== 0) {
    weights = weights.map((w) => div(w, sum));
    issues.push(warn('modm.weightsSum', { sum: fmt(sum, o) }));
    notes.push({ key: 'modm.note.weightsRescaled', params: { sum: fmt(sum, o) } });
  }

  let c: Q[] = m.varNames.map(() => q(0));
  m.objectives.forEach((f, i) => {
    let coeffs = f.coeffs;
    if (f.sense === 'min') {
      coeffs = coeffs.map(neg);
      notes.push({ key: 'modm.note.minToMax', params: { objective: f.name } });
    }
    let scale = q(1);
    if (method.normalize) {
      const s = coeffs.reduce((acc, x) => add(acc, absQ(x)), q(0));
      // an all-zero objective has no scale to remove: it is left as it is, with its own note
      if (isZero(s)) notes.push({ key: 'modm.note.zeroObjective', params: { objective: f.name } });
      else {
        scale = s;
        notes.push({ key: 'modm.note.normalized', params: { objective: f.name, scale: fmt(scale, o) } });
      }
    }
    const w = div(weights[i]!, scale);
    c = c.map((cj, j) => add(cj, mul(w, coeffs[j] ?? q(0))));
  });
  if (o.rounding.mode === 'rounded') {
    const { decimals } = o.rounding;
    const exact = c;
    c = c.map((cj) => roundQ(cj, decimals));
    notes.push({ key: 'modm.note.weightsRounded', params: { decimals } });
    // rounding can erase a variable from the combined objective: say which
    c.forEach((cj, j) => {
      if (isZero(cj) && !isZero(exact[j]!)) notes.push({ key: 'modm.note.roundedToZero', params: { variable: subscripted(m.varNames[j]!), decimals } });
    });
  }

  const lp: LP = { sense: 'max', c, varNames: m.varNames, rows: m.system };
  const steps = [modelStep(m), transformedStep(lp, 'modm.explain.weighting', { weights: weights.map((w) => fmt(w, o)).join(', ') }, notes)];
  const { sol, step, issues: solveIssues } = solveStep('lp', 'modm.step.solveLP', lp, o, {}, false, m.integer);
  steps.push(step);
  issues.push(...solveIssues);
  if (sol.status !== 'optimal') return failLP(sol, steps, issues);

  const r = finalResult(m, sol.x!, sol.value);
  pushPlot(steps, m, r.x);
  steps.push(resultStep(m, r, 'modm.explain.weightingResult', o));
  return succeed(r, steps, issues);
}
