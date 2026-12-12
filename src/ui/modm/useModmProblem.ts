import { useCallback, useEffect, useRef, useState } from 'react';
import { emptyModm, modmProblemSchema, type ModmProblem } from '../../problem/modm/model';

const KEY = 'modm-problem-v1';
const LIMIT = 100;

/** The saved MODM problem, or the small starter model. */
function load(lang: string): ModmProblem {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = modmProblemSchema.safeParse(JSON.parse(raw));
      if (p.success) return p.data;
    }
  } catch { /* fall through */ }
  return emptyModm(lang);
}

/**
 * MODM editor state with undo / redo and automatic saving to localStorage (mirrors `useProblem`).
 * Typing in one field merges into a single undo entry (`coalesce` key).
 */
export function useModmProblem(lang: string) {
  const [state, setState] = useState(() => ({ past: [] as ModmProblem[], present: load(lang), future: [] as ModmProblem[] }));
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => localStorage.setItem(KEY, JSON.stringify(state.present)), 250);
    return () => clearTimeout(id);
  }, [state.present]);

  const update = useCallback((f: (p: ModmProblem) => ModmProblem, coalesce?: string) => {
    setState((s) => {
      const next = f(s.present);
      if (next === s.present) return s;
      const merge = coalesce !== undefined && coalesce === lastKey.current;
      lastKey.current = coalesce ?? null;
      return { past: merge ? s.past : [...s.past, s.present].slice(-LIMIT), present: next, future: [] };
    });
  }, []);

  const undo = useCallback(() => {
    lastKey.current = null;
    setState((s) => (s.past.length ? { past: s.past.slice(0, -1), present: s.past.at(-1)!, future: [s.present, ...s.future] } : s));
  }, []);
  const redo = useCallback(() => {
    lastKey.current = null;
    setState((s) => (s.future.length ? { past: [...s.past, s.present], present: s.future[0]!, future: s.future.slice(1) } : s));
  }, []);

  return { problem: state.present, update, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}

export type ModmUpdate = ReturnType<typeof useModmProblem>['update'];
