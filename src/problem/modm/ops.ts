/** Structural edits that keep every coefficient array the length of `variables`. */
import type { ModmProblem, ModmProblemGoal } from './model';

const without = <T>(a: T[], k: number) => a.filter((_, i) => i !== k);
export function addVariable(p: ModmProblem, name: string): ModmProblem {
  return {
    ...p,
    variables: [...p.variables, { name, integer: false }],
    objectives: p.objectives.map((o) => ({ ...o, coeffs: [...o.coeffs, '0'] })),
    system: p.system.map((r) => ({ ...r, coeffs: [...r.coeffs, '0'] })),
    goals: p.goals.map((g) => ({ ...g, coeffs: [...g.coeffs, '0'] })),
  };
}

export function removeVariable(p: ModmProblem, k: number): ModmProblem {
  return {
    ...p,
    variables: without(p.variables, k),
    objectives: p.objectives.map((o) => ({ ...o, coeffs: without(o.coeffs, k) })),
    system: p.system.map((r) => ({ ...r, coeffs: without(r.coeffs, k) })),
    goals: p.goals.map((g) => ({ ...g, coeffs: without(g.coeffs, k) })),
  };
}

export function addObjective(p: ModmProblem, name: string): ModmProblem {
  const n = p.objectives.length;
  const m = p.method;
  const method: ModmProblem['method'] = m.id === 'weighting' ? { ...m, weights: [...m.weights, '1'] }
    : m.id === 'lexicographic' ? { ...m, order: [...m.order, n] } : m;
  return { ...p, objectives: [...p.objectives, { name, sense: 'max' as const, coeffs: p.variables.map(() => '0') }], method };
}

export function removeObjective(p: ModmProblem, k: number): ModmProblem {
  const m = p.method;
  const shift = (i: number) => (i > k ? i - 1 : i);
  let method: ModmProblem['method'] = m;
  if (m.id === 'weighting') method = { ...m, weights: without(m.weights, k) };
  else if (m.id === 'lexicographic') method = { ...m, order: m.order.filter((i) => i !== k).map(shift) };
  else if (m.id === 'epsConstraint') {
    const keep = m.keep === k ? 0 : shift(m.keep);
    // drop the removed objective's bounds, and any bound on the (possibly new) kept objective
    const bounds = m.bounds.filter((b) => b.objective !== k).map((b) => ({ ...b, objective: shift(b.objective) })).filter((b) => b.objective !== keep);
    method = { ...m, keep, bounds };
  }
  return { ...p, objectives: without(p.objectives, k), method };
}

export function addConstraint(p: ModmProblem): ModmProblem {
  return { ...p, system: [...p.system, { coeffs: p.variables.map(() => '0'), rel: '<=', rhs: '0' }] };
}

export function removeConstraint(p: ModmProblem, k: number): ModmProblem {
  return { ...p, system: without(p.system, k) };
}

export function addGoal(p: ModmProblem, name: string): ModmProblem {
  const g: ModmProblemGoal = {
    name, coeffs: p.variables.map(() => '0'), rel: '>=', target: '0',
    unwantedMinus: true, unwantedPlus: false, priority: 1, weightMinus: '1', weightPlus: '1',
  };
  return { ...p, goals: [...p.goals, g] };
}

export function removeGoal(p: ModmProblem, k: number): ModmProblem {
  return { ...p, goals: without(p.goals, k) };
}
