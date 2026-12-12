/**
 * Validate an edited ModmProblem and run the engine. Pure.
 *
 * Every typed cell is parsed with `parseQ`. If ANY cell fails, the engine is not called: each
 * failure becomes an issue `modm.cell.notANumber` and the result has no outcome.
 * Issue params (all 0-based, like the MADM cell errors): `table` ∈ 'objectives' | 'system' | 'goals' | 'method',
 * `row` = row within that table (for 'method': the bound index), `field` ∈ 'coeff' | 'rhs' | 'target' |
 * 'weightMinus' | 'weightPlus' | 'weight' | 'bound', and `col` = variable index for 'coeff' cells
 * (objective index for method 'weight' cells; omitted otherwise).
 */
import type { Issue, Outcome } from '../../engine/core/types';
import { parseQ, type Q } from '../../engine/modm/rational';
import { solveModm } from '../../engine/modm';
import type { Goal, LinRow, ModmMethod, ModmModel, ModmOptions, ModmResult, Objective } from '../../engine/modm/types';
import type { ModmProblem } from './model';

export interface ModmRun { issues: Issue[]; outcome?: Outcome<ModmResult> }

export function runModm(p: ModmProblem, o: ModmOptions): ModmRun {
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
    weightMinus: num(g.weightMinus, 'goals', i, 'weightMinus'),
    weightPlus: num(g.weightPlus, 'goals', i, 'weightPlus'),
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
  const outcome = solveModm(model, method, o);
  return { issues: [], outcome };
}
