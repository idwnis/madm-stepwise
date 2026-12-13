/** Shared bits of the MODM editor: number cells (checked per cell as you type), relation selects, per-tab error counts. */
import type { SelectHTMLAttributes } from 'react';
import { parseQ } from '../../engine/modm/rational';
import type { ModmProblem } from '../../problem/modm/model';
import { cx } from '../components/ui';

export type ModmTab = 'model' | 'goals' | 'method' | 'solution';

/** A typed number that the engine cannot read (empty, "1/", "abc"…). */
export const badNumber = (text: string) => parseQ(text) === null;

/** Invalid cells per editor tab, with the same rules as `runModm` (a weight of a wanted deviation is ignored). */
export function invalidCells(p: ModmProblem): Record<ModmTab, number> {
  const count = (xs: string[]) => xs.filter(badNumber).length;
  const coeffs = (c: string[]) => count(p.variables.map((_, k) => c[k] ?? ''));
  let model = 0, goals = 0, method = 0;
  for (const o of p.objectives) model += coeffs(o.coeffs);
  for (const r of p.system) model += coeffs(r.coeffs) + count([r.rhs]);
  for (const g of p.goals) {
    goals += coeffs(g.coeffs) + count([g.target]);
    if (g.unwantedMinus) goals += count([g.weightMinus]);
    if (g.unwantedPlus) goals += count([g.weightPlus]);
  }
  const m = p.method;
  if (m.id === 'weighting') method += count(m.weights);
  if (m.id === 'epsConstraint') method += count(m.bounds.map((b) => b.value));
  return { model, goals, method, solution: 0 };
}

export function NumCell({ value, label, onChange, className }: { value: string; label: string; onChange: (v: string) => void; className?: string }) {
  return (
    <input value={value} dir="ltr" autoComplete="off" spellCheck={false} aria-label={label} aria-invalid={badNumber(value)}
      className={cx('h-9 w-full min-w-16 rounded-md border border-transparent bg-stone-50 px-2 text-center tabular-nums text-stone-900 hover:border-stone-300 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/25',
        'aria-[invalid=true]:border-rose-300 aria-[invalid=true]:bg-rose-50', className)}
      onChange={(e) => onChange(e.target.value)} />
  );
}

export const REL_TEXT = { '<=': '≤', '>=': '≥', '=': '=' } as const;

export function RelSelect<T extends keyof typeof REL_TEXT>({ value, options, label, onChange, ...rest }:
  { value: T; options: readonly T[]; label: string; onChange: (v: T) => void } & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'value' | 'onChange'>) {
  return (
    <select value={value} aria-label={label} dir="ltr" onChange={(e) => onChange(e.target.value as T)} {...rest}
      className="h-9 cursor-pointer rounded-md border border-stone-200 bg-surface px-1.5 text-center text-sm text-stone-900 hover:border-stone-300 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25">
      {options.map((r) => <option key={r} value={r}>{REL_TEXT[r]}</option>)}
    </select>
  );
}

/** "x3" for a new variable, skipping names already taken. */
export function nextName(prefix: string, taken: string[]): string {
  let k = taken.length + 1;
  while (taken.includes(`${prefix}${k}`)) k += 1;
  return `${prefix}${k}`;
}
