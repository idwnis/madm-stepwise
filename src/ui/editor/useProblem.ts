import { useUndoable } from '../useUndoable';
import { blankProblem, problemSchema, type Problem } from '../../problem/model';

const KEY = 'madm.problem.v1';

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
 * Editor state with undo / redo and automatic saving to localStorage (see `useUndoable`).
 * Typing in one field merges into a single undo entry (`coalesce` key) so undo is not one keystroke at a time.
 */
export function useProblem(names: DefaultNames) {
  const { value, ...rest } = useUndoable<Problem>(KEY, () => load(names));
  return { problem: value, ...rest };
}
