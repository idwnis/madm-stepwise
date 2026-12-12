import type { Outcome, Step } from '../../core/types';
import { err, fail, succeed } from '../../core/outcome';
import { add, div, isZero, mul, neg, q, sign, type Q } from '../rational';
import type { LP, ModmModel, ModmOptions, ModmResult } from '../types';
import { failLP, finalResult, fmt, modelStep, resultStep, solveStep, transformedStep, pushPlot } from './common';

/**
 * Global criterion, p = 1: find each ideal fᵢ* (one LP each), then
 * Min Σ dᵢ with dᵢ = (fᵢ* − fᵢ) / |fᵢ*| for Max and (fᵢ − fᵢ*) / |fᵢ*| for Min
 * (the book’s (fᵢ* − fᵢ) / fᵢ* when fᵢ* > 0). The LP minimises the linear part;
 * the criterion is that value plus the constant Σ ±fᵢ* / |fᵢ*|.
 */
export function globalCriterion(m: ModmModel, o: ModmOptions): Outcome<ModmResult> {
  const steps: Step[] = [modelStep(m)];
  const ideals: Q[] = [];
  for (let i = 0; i < m.objectives.length; i++) {
    const f = m.objectives[i]!;
    const lp: LP = { sense: f.sense, c: f.coeffs, varNames: m.varNames, rows: m.system };
    const { sol, step } = solveStep(`ideal${i + 1}`, 'modm.step.idealLP', lp, o, { objective: f.name, index: i }, true);
    steps.push(step);
    if (sol.status !== 'optimal') return failLP(sol, steps);
    if (isZero(sol.value!)) return fail([err('modm.zeroIdeal', { objective: f.name, index: i })], steps);
    ideals.push(sol.value!);
  }

  let c: Q[] = m.varNames.map(() => q(0));
  let constant = q(0);
  m.objectives.forEach((f, i) => {
    const fstar = ideals[i]!;
    const scale = sign(fstar) < 0 ? neg(fstar) : fstar;
    // Max: (f* − f)/|f*| ; Min: (f − f*)/|f*|
    const dir = f.sense === 'max' ? q(-1) : q(1);
    c = c.map((cj, j) => add(cj, div(mul(dir, f.coeffs[j] ?? q(0)), scale)));
    constant = add(constant, div(mul(neg(dir), fstar), scale));
  });

  const lp: LP = { sense: 'min', c, varNames: m.varNames, rows: m.system };
  steps.push(
    transformedStep(lp, 'modm.explain.globalCriterion', {
      p: 1,
      ideals: m.objectives.map((f, i) => `${f.name}* = ${fmt(ideals[i]!, o)}`).join('; '),
      constant: fmt(constant, o),
    }),
  );
  const { sol, step } = solveStep('lp', 'modm.step.solveLP', lp, o);
  steps.push(step);
  if (sol.status !== 'optimal') return failLP(sol, steps);

  const r = finalResult(m, sol.x!, add(constant, sol.value!));
  pushPlot(steps, m, r.x);
  steps.push(resultStep(m, r, 'modm.explain.globalCriterionResult', o, { p: 1 }));
  return succeed(r, steps);
}
