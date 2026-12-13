import { useCallback } from 'react';
import { useUndoable } from '../useUndoable';
import { carryRowKeys } from './rowKeys';
import { emptyModm, modmProblemSchema, type ModmProblem } from '../../problem/modm/model';

const KEY = 'modm-problem-v1';

/** The saved MODM problem, or the small starter model. */
function load(): ModmProblem {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = modmProblemSchema.safeParse(JSON.parse(raw));
      if (p.success) return p.data;
    }
  } catch { /* fall through */ }
  return emptyModm();
}

/**
 * MODM editor state with undo / redo and automatic saving to localStorage (the same `useUndoable` as MADM).
 * Typing in one field merges into a single undo entry (`coalesce` key).
 */
export function useModmProblem() {
  const { value, update: raw, ...rest } = useUndoable<ModmProblem>(KEY, load);
  // every edit hands the rows it kept their React keys (see rowKeys.ts)
  const update = useCallback((f: (p: ModmProblem) => ModmProblem, coalesce?: string) =>
    raw((p) => { const next = f(p); carryRowKeys(p, next); return next; }, coalesce), [raw]);
  return { problem: value, update, ...rest };
}

export type ModmUpdate = ReturnType<typeof useModmProblem>['update'];
