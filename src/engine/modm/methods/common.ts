import type { Issue, LabelRef, Outcome, Params, Step } from '../../core/types';
import { err, fail, keyLabel } from '../../core/outcome';
import { displayDecimals } from '../../core/rounding';
import { add, formatQ, mul, q, toNumber, type Q } from '../rational';
import { lpLatex, modelLatex } from '../latex';
import { regionPlot } from '../geometry2d';
import { solveLPLogged } from '../tableau';
import { BB_NODE_LIMIT, bbFailKey, bbIssues, bbStopNotes, branchAndBound, lpRelaxation, newBBBudget, type BBBudget } from '../branchAndBound';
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
  /** Warnings from the solve (B&B node limit). */
  issues: Issue[];
}

export const anyInteger = (integer: boolean[] = []): boolean => integer.some(Boolean);

/**
 * Solves `lp` and returns its step (tableaux; formula when `withFormula`).
 * Explanation: `modm.explain.lpOptimal` (+ `value`) or `modm.explain.lpInfeasible|lpUnbounded`.
 * When any `integer[j]` is set (a prefix of the LP's columns), the LP is solved
 * by branch-and-bound: the step carries the tree (node tableaux on each node),
 * the root relaxation's tableaux, and `sol` is the best integer solution.
 * `budget` is the solve's shared branch-and-bound budget: a method that solves
 * several LPs passes the same one to each (see branchAndBound).
 */
export function solveStep(id: string, titleKey: string, lp: LP, o: ModmOptions, params: Params = {}, withFormula = false, integer: boolean[] = [], budget: BBBudget = newBBBudget()): SolvedLP {
  if (anyInteger(integer)) return solveIntegerStep(id, titleKey, lp, o, params, withFormula, integer, budget);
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
  return { sol, step, issues: [] };
}

/**
 * The integer path. Its `sol` never carries `alternativeOptima`, so no note is
 * given: an LP relaxation's alternative optima say nothing about other integer
 * optima of the branch-and-bound.
 */
function solveIntegerStep(id: string, titleKey: string, lp: LP, o: ModmOptions, params: Params, withFormula: boolean, integer: boolean[], budget: BBBudget): SolvedLP {
  const bb = branchAndBound(lpRelaxation(lp, o.artificial), integer, lp.sense, BB_NODE_LIMIT, {}, budget);
  const best = bb.best?.sol;
  const sol: LPSolution = best
    ? { status: 'optimal', x: best.x!, value: best.value!, iterations: best.iterations }
    : { status: bb.rootStatus === 'unbounded' ? 'unbounded' : 'infeasible', iterations: bb.tree.iterations as LPSolution['iterations'] };
  const step: Step = {
    id,
    titleKey,
    ...(withFormula ? { formula: lpLatex(lp) } : {}),
    tableaux: bb.tree.iterations,
    tree: bb.tree,
    explanation: { key: best ? 'modm.explain.bbOptimal' : bbFailKey(bb), params: { ...params, nodes: bb.nodes, ...(sol.value ? { value: fmt(sol.value, o) } : {}) } },
    ...bbStopNotes(bb),
  };
  return { sol, step, issues: bbIssues(bb) };
}

/** Fails with the LP's status issue (unless an error is already given), keeping every step so far (tableaux included). */
export function failLP(sol: LPSolution, steps: Step[], issues: Issue[] = []): Outcome<ModmResult> {
  const hasError = issues.some((i) => i.severity === 'error');
  return fail(hasError ? issues : [...issues, statusIssue(sol)!], steps);
}

/** Denominators beyond this make a fraction unreadable: such values are shown as decimals, with a note. */
const LONG_DENOMINATOR = 10n ** 12n;

/**
 * The result table. When a reported value's exact denominator exceeds 10¹², a
 * note says the values are still exact but shown as decimals (the engine never
 * switches to floats).
 */
export function resultStep(m: ModmModel, r: ModmResult, explanationKey: string, o: ModmOptions, params: Params = {}): Step {
  const long = [...r.x, ...r.objectives, ...(r.value ? [r.value] : [])].some((v) => v.d > LONG_DENOMINATOR);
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
        cornerKey: 'modm.col.quantity',
        rowLabels,
        colLabels: [keyLabel('modm.col.value')],
        values: [...r.x, ...r.objectives].map((v) => [fmt(v, o)]),
      },
    ],
    explanation: { key: explanationKey, params: { ...params, ...(r.value ? { value: fmt(r.value, o) } : {}) } },
    ...(long ? { notes: [{ key: 'modm.note.longFractions' }] } : {}),
  };
}

export function finalResult(m: ModmModel, x: Q[], value?: Q): ModmResult {
  return { x, objectives: m.objectives.map((f) => evalLin(f.coeffs, x)), ...(value ? { value } : {}) };
}

/** The 2-variable plot step, or null for any other number of variables. `x` is the method's chosen point. */
export function plotStep(m: ModmModel, x: Q[]): Step | null {
  if (m.varNames.length !== 2) return null;
  const notes: NonNullable<Step['notes']> = [];
  // the corner table judges dominance at the corners only (points between them are not listed)
  if (m.goals.length === 0) notes.push({ key: 'modm.note.cornerDominance' });
  // the region (and the dominance shown on it) is the LP relaxation's; the chosen point is integer
  if (m.integer.some(Boolean)) notes.push({ key: 'modm.note.plotRelaxation' });
  return {
    id: 'plot',
    titleKey: 'modm.step.plot',
    plot: regionPlot(m, [toNumber(x[0]!), toNumber(x[1]!)]),
    explanation: { key: m.goals.length > 0 ? 'modm.explain.plotGoal' : 'modm.explain.plot', params: {} },
    ...(notes.length ? { notes } : {}),
  };
}

/** `steps.push(plotStep)` when there is one. */
export function pushPlot(steps: Step[], m: ModmModel, x: Q[]): void {
  const s = plotStep(m, x);
  if (s) steps.push(s);
}

const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
/** `x1` → `x₁`, `x10` → `x₁₀`; other (typed) names are kept as they are. */
export const subscripted = (name: string): string => {
  const m = /^([A-Za-z]+)(\d+)$/.exec(name);
  return m ? m[1]! + [...m[2]!].map((d) => SUBSCRIPT[Number(d)]).join('') : name;
};
