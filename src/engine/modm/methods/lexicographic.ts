import type { Outcome, Step } from '../../core/types';
import { err, fail, succeed } from '../../core/outcome';
import type { Q } from '../rational';
import type { LP, LinRow, ModmMethod, ModmModel, ModmOptions, ModmResult } from '../types';
import { failLP, finalResult, modelStep, resultStep, solveStep, pushPlot } from './common';

type Lex = Extract<ModmMethod, { id: 'lexicographic' }>;

/**
 * Absolute (lexicographic) priority: optimise the objectives one by one in
 * `order`; after each stage its optimum is fixed as an `=` row for the rest.
 */
export function lexicographic(m: ModmModel, method: Lex, o: ModmOptions): Outcome<ModmResult> {
  const { order } = method;
  if (order.length === 0 || new Set(order).size !== order.length || order.some((i) => !m.objectives[i]))
    return fail([err('modm.invalidMethod', { field: 'order' })]);

  const steps: Step[] = [modelStep(m)];
  const rows: LinRow[] = [...m.system];
  let x: Q[] = [];
  for (let s = 0; s < order.length; s++) {
    const f = m.objectives[order[s]!]!;
    const lp: LP = { sense: f.sense, c: f.coeffs, varNames: m.varNames, rows: [...rows] };
    const { sol, step } = solveStep(`stage${s + 1}`, 'modm.step.lexStage', lp, o, { stage: s + 1, objective: f.name }, true);
    steps.push(step);
    if (sol.status !== 'optimal') return failLP(sol, steps);
    rows.push({ coeffs: f.coeffs, rel: '=', rhs: sol.value!, label: f.name });
    x = sol.x!;
  }

  const r = finalResult(m, x);
  pushPlot(steps, m, r.x);
  steps.push(resultStep(m, r, 'modm.explain.lexicographicResult', o, { order: order.map((i) => m.objectives[i]!.name).join(' > ') }));
  return succeed(r, steps);
}
