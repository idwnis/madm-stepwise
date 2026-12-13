/**
 * Validate an edited ModmProblem and run the engine. Pure.
 *
 * Every typed cell is parsed with `parseQ`. If ANY cell fails, the engine is not called: each
 * failure becomes an issue `modm.cell.notANumber` and the result has no outcome.
 * Issue params (all 0-based, like the MADM cell errors): `table` ∈ 'objectives' | 'system' | 'goals' | 'method',
 * `row` = row within that table (for 'method': the bound index), `field` ∈ 'coeff' | 'rhs' | 'target' |
 * 'weightMinus' | 'weightPlus' | 'weight' | 'bound', and `col` = variable index for 'coeff' cells
 * (objective index for method 'weight' cells; omitted otherwise).
 * Cross-field mismatches give `modm.problem.inconsistent` {field, row?} and also skip the engine.
 * The problem's own `artificial` setting overrides `o.artificial` (so callers need not pass one).
 * An exception thrown by the engine becomes the issue `modm.engineError` {detail} (the raw message, English).
 */
import type { Issue, Outcome } from '../../engine/core/types';
import { parseQ, type Q } from '../../engine/modm/rational';
import { solveModm } from '../../engine/modm';
import type { Goal, LinRow, ModmMethod, ModmModel, ModmOptions, ModmResult, Objective } from '../../engine/modm/types';
import type { ModmProblem } from './model';

/** `model` is the parsed engine model (set whenever the engine ran), for views that need exact data (a clicked point). */
export interface ModmRun { issues: Issue[]; outcome?: Outcome<ModmResult>; model?: ModmModel }

/** Cross-field checks: arrays whose length or indices must agree with the objectives / variables. */
function inconsistencies(p: ModmProblem): Issue[] {
  const out: Issue[] = [];
  const bad = (field: string, row?: number) => out.push({ code: 'modm.problem.inconsistent', severity: 'error', params: { field, ...(row === undefined ? {} : { row }) } });
  const nv = p.variables.length, no = p.objectives.length;
  p.objectives.forEach((r, i) => { if (r.coeffs.length > nv) bad('objectives', i); });
  p.system.forEach((r, i) => { if (r.coeffs.length > nv) bad('system', i); });
  p.goals.forEach((r, i) => { if (r.coeffs.length > nv) bad('goals', i); });
  const m = p.method;
  if (m.id === 'weighting' && m.weights.length !== no) bad('method.weights');
  if (m.id === 'lexicographic' && (m.order.length !== no || new Set(m.order).size !== no || m.order.some((i) => i < 0 || i >= no))) bad('method.order');
  if (m.id === 'epsConstraint') {
    if (m.keep < 0 || m.keep >= no) bad('method.keep');
    m.bounds.forEach((b, i) => { if (b.objective < 0 || b.objective >= no) bad('method.bounds', i); });
  }
  return out;
}

export function runModm(p: ModmProblem, o: Omit<ModmOptions, 'artificial'> & Partial<Pick<ModmOptions, 'artificial'>>): ModmRun {
  const shape = inconsistencies(p);
  if (shape.length) return { issues: shape };
  const issues: Issue[] = [];
  const num = (text: string | undefined, table: string, row: number, field: string, col?: number): Q => {
    const v = parseQ(text ?? '');
    if (v === null) {
      issues.push({ code: 'modm.cell.notANumber', severity: 'error', params: { table, row, field, ...(col === undefined ? {} : { col }) } });
      return { n: 0n, d: 1n };
    }
    return v;
  };
  const coeffs = (texts: string[], table: string, row: number): Q[] =>
    p.variables.map((_, k) => num(texts[k], table, row, 'coeff', k));

  const objectives: Objective[] = p.objectives.map((ob, i) => ({ name: ob.name, sense: ob.sense, coeffs: coeffs(ob.coeffs, 'objectives', i) }));
  const system: LinRow[] = p.system.map((r, i) => ({ coeffs: coeffs(r.coeffs, 'system', i), rel: r.rel, rhs: num(r.rhs, 'system', i, 'rhs') }));
  const goals: Goal[] = p.goals.map((g, i) => ({
    name: g.name,
    coeffs: coeffs(g.coeffs, 'goals', i),
    rel: g.rel,
    target: num(g.target, 'goals', i, 'target'),
    unwanted: { minus: g.unwantedMinus, plus: g.unwantedPlus },
    priority: g.priority,
    // a side that is not unwanted has no deviation weight: a blank or bad entry there is ignored
    weightMinus: g.unwantedMinus ? num(g.weightMinus, 'goals', i, 'weightMinus') : (parseQ(g.weightMinus) ?? { n: 1n, d: 1n }),
    weightPlus: g.unwantedPlus ? num(g.weightPlus, 'goals', i, 'weightPlus') : (parseQ(g.weightPlus) ?? { n: 1n, d: 1n }),
  }));

  const m = p.method;
  let method: ModmMethod;
  switch (m.id) {
    case 'epsConstraint':
      method = { id: 'epsConstraint', keep: m.keep, bounds: m.bounds.map((b, i) => ({ objective: b.objective, rel: b.rel, value: num(b.value, 'method', i, 'bound') })) };
      break;
    case 'weighting':
      method = { id: 'weighting', weights: m.weights.map((w, i) => num(w, 'method', 0, 'weight', i)), normalize: m.normalize };
      break;
    default:
      method = m;
  }

  if (issues.length) return { issues };
  const model: ModmModel = { varNames: p.variables.map((v) => v.name), integer: p.variables.map((v) => v.integer), objectives, system, goals };
  try {
    const outcome = solveModm(model, method, { ...o, artificial: p.artificial });
    return { issues: [], outcome, model };
  } catch (e) {
    // an engine invariant broke (e.g. a pivot loop that did not terminate): an error issue, never a crash
    return { issues: [{ code: 'modm.engineError', severity: 'error', params: { detail: e instanceof Error ? e.message : String(e) } }], model };
  }
}
