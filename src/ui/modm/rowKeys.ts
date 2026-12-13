/**
 * Stable React keys for the editable MODM rows (variables, objectives, constraints, goals), so removing a row
 * does not hand its DOM (focus, an input being typed into) to the row below. The keys are not stored in the
 * problem or the saved files: each problem object gets them on first use, and an edit carries them from the
 * old problem to the new one (`carryRowKeys`). Undo and redo bring back earlier problem objects, and with them
 * the keys those had.
 */
import type { ModmProblem } from '../../problem/modm/model';

type Section = 'variables' | 'objectives' | 'system' | 'goals';
export type RowKeys = Record<Section, string[]>;
const SECTIONS: Section[] = ['variables', 'objectives', 'system', 'goals'];

const cache = new WeakMap<object, RowKeys>();
let counter = 0;
const fresh = () => `r${++counter}`;

/**
 * Keys of `next` rows from the `prev` rows and keys: a row object that is still there keeps its key (rows not
 * touched by an edit are the same objects); a changed row takes the key at its index if that is free; others
 * get new keys.
 */
function reconcile(prev: readonly object[], prevKeys: readonly string[], next: readonly object[]): string[] {
  const used = new Set<string>();
  const out: (string | undefined)[] = next.map((row) => {
    const j = prev.findIndex((r, k) => r === row && !used.has(prevKeys[k]!));
    if (j < 0) return undefined;
    used.add(prevKeys[j]!);
    return prevKeys[j];
  });
  return out.map((k, i) => {
    if (k) return k;
    const atIndex = prevKeys[i];
    if (atIndex !== undefined && !used.has(atIndex)) { used.add(atIndex); return atIndex; }
    return fresh();
  });
}

/** The row keys of a problem (new keys the first time a problem object is seen). */
export function rowKeys(p: ModmProblem): RowKeys {
  let k = cache.get(p);
  if (!k) {
    k = Object.fromEntries(SECTIONS.map((s) => [s, p[s].map(fresh)])) as RowKeys;
    cache.set(p, k);
  }
  return k;
}

/** Gives `next` (made by editing `prev`) the keys of the rows it kept from `prev`. */
export function carryRowKeys(prev: ModmProblem, next: ModmProblem): void {
  if (prev === next || cache.has(next)) return;
  const old = rowKeys(prev);
  cache.set(next, Object.fromEntries(SECTIONS.map((s) => [s, reconcile(prev[s], old[s], next[s])])) as RowKeys);
}
