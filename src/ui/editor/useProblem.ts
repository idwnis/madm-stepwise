import { useCallback, useEffect, useRef, useState } from 'react';
import { blankProblem, problemSchema, type Problem } from '../../problem/model';

const KEY = 'madm.problem.v1';
const LIMIT = 100;

type DefaultNames = Parameters<typeof blankProblem>[0];

/** The saved problem, or an empty one: a first visit starts blank (the intro points to the textbook examples). */
function load(names: DefaultNames): Problem {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = problemSchema.safeParse(JSON.parse(raw));
      if (p.success) return p.data;
    }
  } catch { /* fall through */ }
  return blankProblem(names);
}

/**
 * Editor state with undo / redo and automatic saving to localStorage.
 * Typing in one field merges into a single undo entry (`coalesce` key) so undo is not one keystroke at a time.
 */
export function useProblem(names: DefaultNames) {
  const [state, setState] = useState(() => ({ past: [] as Problem[], present: load(names), future: [] as Problem[] }));
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => localStorage.setItem(KEY, JSON.stringify(state.present)), 250);
    return () => clearTimeout(id);
  }, [state.present]);

  const update = useCallback((f: (p: Problem) => Problem, coalesce?: string) => {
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
