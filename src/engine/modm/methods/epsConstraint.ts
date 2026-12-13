import type { Outcome } from '../../core/types';
import { err, fail, succeed } from '../../core/outcome';
import type { LP, ModmMethod, ModmModel, ModmOptions, ModmResult } from '../types';
import { failLP, finalResult, fmt, modelStep, resultStep, solveStep, transformedStep, pushPlot } from './common';

type Eps = Extract<ModmMethod, { id: 'epsConstraint' }>;

/** ε-constraint: keep one objective, turn the others into `fᵢ ≥ εᵢ` / `fᵢ ≤ εᵢ` rows. */
export function epsConstraint(m: ModmModel, method: Eps, o: ModmOptions): Outcome<ModmResult> {
  const kept = m.objectives[method.keep];
  if (!kept) return fail([err('modm.invalidMethod', { field: 'keep' })]);
  if (method.bounds.some((b) => b.objective === method.keep || !m.objectives[b.objective]))
    return fail([err('modm.invalidMethod', { field: 'bounds' })]);

  const lp: LP = {
    sense: kept.sense,
    c: kept.coeffs,
    varNames: m.varNames,
    rows: [
      ...m.system,
      ...method.bounds.map((b) => ({ coeffs: m.objectives[b.objective]!.coeffs, rel: b.rel, rhs: b.value, label: m.objectives[b.objective]!.name })),
    ],
  };
  const steps = [
    modelStep(m),
    transformedStep(lp, 'modm.explain.epsConstraint', {
      objective: kept.name,
      bounds: method.bounds.map((b) => `${m.objectives[b.objective]!.name} ${b.rel === '<=' ? '≤' : '≥'} ${fmt(b.value, o)}`).join('; '),
    }),
  ];
  const { sol, step, issues } = solveStep('lp', 'modm.step.solveLP', lp, o, {}, false, m.integer);
  steps.push(step);
  if (sol.status !== 'optimal') return failLP(sol, steps, issues);

  const r = finalResult(m, sol.x!, sol.value);
  pushPlot(steps, m, r.x);
  steps.push(resultStep(m, r, 'modm.explain.epsConstraintResult', o, { objective: kept.name }));
  return succeed(r, steps, issues);
}
