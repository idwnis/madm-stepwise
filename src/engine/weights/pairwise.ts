import type { Issue, Matrix } from '../core/types';
import { checkSquare, err, warn } from '../core/outcome';

/** Saaty scale bounds (T Table 1-19, p.45). */
export const SAATY_MIN = 1 / 9;
export const SAATY_MAX = 9;

/** Validation shared by every method that takes a pairwise comparison matrix. */
export function checkPairwise(a: Matrix): Issue[] {
  const shape = checkSquare(a);
  if (shape.length) return shape;
  const n = a.length;
  const issues: Issue[] = [];
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = a[i]![j]!;
      if (x <= 0) return [err('pairwise.nonPositive', { row: i, col: j })];
      if (i === j && Math.abs(x - 1) > 1e-9) return [err('pairwise.diagonal', { row: i })];
      if (i < j && Math.abs(x * a[j]![i]! - 1) > 1e-3) return [err('pairwise.notReciprocal', { row: i, col: j })];
      if (i < j && (x < SAATY_MIN - 1e-9 || x > SAATY_MAX + 1e-9)) issues.push(warn('pairwise.outsideSaatyScale', { row: i, col: j }));
    }
  }
  return issues;
}
