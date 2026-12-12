import type { Outcome } from '../core/types';
import { err, fail } from '../core/outcome';
import type { ModmMethod, ModmModel, ModmOptions, ModmResult } from './types';
import { epsConstraint } from './methods/epsConstraint';
import { weighting } from './methods/weighting';
import { lexicographic } from './methods/lexicographic';
import { globalCriterion } from './methods/globalCriterion';
import { solveGoal } from './methods/goal';

/** Runs one MODM method on a model. Integer variables are not handled yet. */
export function solveModm(m: ModmModel, method: ModmMethod, o: ModmOptions): Outcome<ModmResult> {
  if (method.id === 'goal') return solveGoal(m, method.mode, o);
  if (method.id === 'globalCriterion' && method.p === 2) return fail([err('modm.notImplemented', { method: method.id })]);
  if (m.objectives.length === 0) return fail([err('modm.noObjectives')]);
  switch (method.id) {
    case 'epsConstraint':
      return epsConstraint(m, method, o);
    case 'weighting':
      return weighting(m, method, o);
    case 'lexicographic':
      return lexicographic(m, method, o);
    case 'globalCriterion':
      return globalCriterion(m, o);
  }
}
