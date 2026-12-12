/** Structural edits that keep every coefficient array the length of `variables`. */
import type { ModmProblem, ModmProblemGoal } from './model';

const without = <T>(a: T[], k: number) => a.filter((_, i) => i !== k);
const fitTo = (m: ModmProblem['method'], nObj: number): ModmProblem['method'] => {
  switch (m.id) {
    case 'weighting': return { ...m, weights: Array.from({ length: nObj }, (_, i) => m.weights[i] ?? '1') };
    case 'lexicographic': return { ...m, order: Array.from({ length: nObj }, (_, i) => i) };
    case 'epsConstraint': {
      const keep = Math.min(m.keep, Math.max(0, nObj - 1));
      return { ...m, keep, bounds: m.bounds.filter((b) => b.objective < nObj && b.objective !== keep) };
    }
    default: return m;
  }
};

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
  const next = { ...p, objectives: [...p.objectives, { name, sense: 'max' as const, coeffs: p.variables.map(() => '0') }] };
  return { ...next, method: fitTo(next.method, next.objectives.length) };
}

export function removeObjective(p: ModmProblem, k: number): ModmProblem {
  const next = { ...p, objectives: without(p.objectives, k) };
  return { ...next, method: fitTo(next.method, next.objectives.length) };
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
