import { useCallback, useEffect, useRef, useState } from 'react';

const LIMIT = 100;

/**
 * Editor state with undo / redo and automatic saving to localStorage under `key` (250 ms after the last change).
 * `load` gives the starting value (read once, on mount). Typing in one field merges into a single undo entry
 * (`coalesce` key) so undo is not one keystroke at a time. At most 100 undo steps are kept.
 */
export function useUndoable<T>(key: string, load: () => T) {
  const [state, setState] = useState(() => ({ past: [] as T[], present: load(), future: [] as T[] }));
  const lastKey = useRef<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      try { localStorage.setItem(key, JSON.stringify(state.present)); } catch { /* storage full or blocked: keep editing */ }
    }, 250);
    return () => clearTimeout(id);
  }, [key, state.present]);

  const update = useCallback((f: (v: T) => T, coalesce?: string) => {
    // decide merging outside the updater: React may run updaters twice (StrictMode), so they must be pure
    const merge = coalesce !== undefined && coalesce === lastKey.current;
    lastKey.current = coalesce ?? null;
    setState((s) => {
      const next = f(s.present);
      if (next === s.present) return s;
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

  return { value: state.present, update, undo, redo, canUndo: state.past.length > 0, canRedo: state.future.length > 0 };
}
