import type { Issue, LabelRef, Matrix, Outcome, Params, Step } from './types';

export const err = (code: string, params?: Params): Issue => ({ code, severity: 'error', ...(params ? { params } : {}) });
export const warn = (code: string, params?: Params): Issue => ({ code, severity: 'warning', ...(params ? { params } : {}) });

export const fail = <T>(issues: Issue[], steps: Step[] = []): Outcome<T> => ({ ok: false, issues, steps });
export const succeed = <T>(value: T, steps: Step[], issues: Issue[] = []): Outcome<T> => ({ ok: true, value, steps, issues });

export const altLabels = (m: number): LabelRef[] => Array.from({ length: m }, (_, index) => ({ kind: 'alt', index }));
export const critLabels = (n: number): LabelRef[] => Array.from({ length: n }, (_, index) => ({ kind: 'crit', index }));
export const keyLabel = (key: string): LabelRef => ({ kind: 'key', key });

/** Shape validation shared by every method: non-empty, rectangular, finite numbers. */
export function checkMatrix(a: Matrix, minRows = 1, minCols = 1): Issue[] {
  if (!Array.isArray(a) || a.length < minRows) return [err('input.tooFewRows', { min: minRows })];
  const n = a[0]?.length ?? 0;
  if (n < minCols) return [err('input.tooFewCols', { min: minCols })];
  for (let i = 0; i < a.length; i++) {
    if (a[i]!.length !== n) return [err('input.notRectangular', { row: i })];
    for (let j = 0; j < n; j++) {
      const x = a[i]![j];
      if (typeof x !== 'number' || !Number.isFinite(x)) return [err('input.notANumber', { row: i, col: j })];
    }
  }
  return [];
}

export function checkSquare(a: Matrix): Issue[] {
  if (!Array.isArray(a) || a.length === 0 || a.some((r) => !Array.isArray(r) || r.length !== a.length)) return [err('input.notSquare')];
  return checkMatrix(a);
}
