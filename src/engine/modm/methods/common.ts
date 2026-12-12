import type { Issue, LabelRef, Outcome, Params, Step } from '../../core/types';
import { err, fail, keyLabel } from '../../core/outcome';
import { displayDecimals } from '../../core/rounding';
import { add, formatQ, mul, q, toNumber, type Q } from '../rational';
import { lpLatex, modelLatex } from '../latex';
import { regionPlot } from '../geometry2d';
import { solveLPLogged } from '../tableau';
import type { LP, LPSolution, ModmModel, ModmOptions, ModmResult } from '../types';

export const fmt = (x: Q, o: ModmOptions): string => formatQ(x, displayDecimals(o));

export function evalLin(coeffs: Q[], x: Q[]): Q {
  return coeffs.reduce((s, c, j) => add(s, mul(c, x[j] ?? q(0))), q(0));
}

/** `x` rounded half away from zero to `decimals` places, exactly. */
export function roundQ(x: Q, decimals: number): Q {
  const s = 10n ** BigInt(decimals);
  const n = x.n < 0n ? -x.n : x.n;
  const r = (n * s * 2n + x.d) / (x.d * 2n);
  return q(x.n < 0n ? -r : r, s);
}

export function modelStep(m: ModmModel): Step {
  return { id: 'model', titleKey: 'modm.step.model', formula: modelLatex(m), explanation: { key: 'modm.explain.model', params: {} } };
}

export function transformedStep(lp: LP, explanationKey: string, params: Params, notes: Step['notes'] = []): Step {
  return {
    id: 'transformed',
    titleKey: 'modm.step.transformedLP',
    formula: lpLatex(lp),
    explanation: { key: explanationKey, params },
    ...(notes.length ? { notes } : {}),
  };
}

/** Issue for a non-optimal LP, or null. */
export function statusIssue(sol: LPSolution): Issue | null {
  if (sol.status === 'infeasible') return err('modm.infeasible');
  if (sol.status === 'unbounded') return err('modm.unbounded');
  return null;
}

export interface SolvedLP {
  sol: LPSolution;
  step: Step;
}

/**
 * Solves `lp` and returns its step (tableaux; formula when `withFormula`).
 * Explanation: `modm.explain.lpOptimal` (+ `value`) or `modm.explain.lpInfeasible|lpUnbounded`.
 */
export function solveStep(id: string, titleKey: string, lp: LP, o: ModmOptions, params: Params = {}, withFormula = false): SolvedLP {
  const sol = solveLPLogged(lp, o.artificial);
  const key = sol.status === 'optimal' ? 'modm.explain.lpOptimal' : sol.status === 'infeasible' ? 'modm.explain.lpInfeasible' : 'modm.explain.lpUnbounded';
  const step: Step = {
    id,
    titleKey,
    ...(withFormula ? { formula: lpLatex(lp) } : {}),
    tableaux: sol.iterations,
    explanation: { key, params: { ...params, ...(sol.value ? { value: fmt(sol.value, o) } : {}) } },
    ...(sol.alternativeOptima ? { notes: [{ key: 'modm.note.alternativeOptima' }] } : {}),
  };
  return { sol, step };
}

/** Fails with the LP's status issue, keeping every step so far (tableaux included). */
export function failLP(sol: LPSolution, steps: Step[], issues: Issue[] = []): Outcome<ModmResult> {
  return fail([...issues, statusIssue(sol)!], steps);
}

export function resultStep(m: ModmModel, r: ModmResult, explanationKey: string, o: ModmOptions, params: Params = {}): Step {
  const rowLabels: LabelRef[] = [
    ...m.varNames.map((_, index): LabelRef => ({ kind: 'var', index })),
    ...m.objectives.map((_, index): LabelRef => ({ kind: 'obj', index })),
  ];
  return {
    id: 'result',
    titleKey: 'modm.step.result',
    tables: [
      {
        id: 'solution',
        titleKey: 'modm.table.solution',
        rowLabels,
        colLabels: [keyLabel('modm.col.value')],
        values: [...r.x, ...r.objectives].map((v) => [fmt(v, o)]),
      },
    ],
    explanation: { key: explanationKey, params: { ...params, ...(r.value ? { value: fmt(r.value, o) } : {}) } },
  };
}

export function finalResult(m: ModmModel, x: Q[], value?: Q): ModmResult {
  return { x, objectives: m.objectives.map((f) => evalLin(f.coeffs, x)), ...(value ? { value } : {}) };
}

/** The 2-variable plot step, or null for any other number of variables. `x` is the method's chosen point. */
export function plotStep(m: ModmModel, x: Q[]): Step | null {
  if (m.varNames.length !== 2) return null;
  return {
    id: 'plot',
    titleKey: 'modm.step.plot',
    plot: regionPlot(m, [toNumber(x[0]!), toNumber(x[1]!)]),
    explanation: { key: m.goals.length > 0 ? 'modm.explain.plotGoal' : 'modm.explain.plot', params: {} },
  };
}

/** `steps.push(plotStep)` when there is one. */
export function pushPlot(steps: Step[], m: ModmModel, x: Q[]): void {
  const s = plotStep(m, x);
  if (s) steps.push(s);
}
