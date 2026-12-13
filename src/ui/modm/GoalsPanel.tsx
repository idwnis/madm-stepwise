import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Scale, Trash2 } from 'lucide-react';
import type { ModmProblem, ModmProblemGoal } from '../../problem/modm/model';
import { addGoal, removeGoal } from '../../problem/modm/ops';
import { defaultUnwanted } from '../../engine/modm/methods/goal';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button, Card, IconButton } from '../components/ui';
import { NumCell, RelSelect, badNumber, nextName } from './cells';
import { parseQ } from '../../engine/modm/rational';
import { goalLabel, varLabel } from './ModelPanel';
import type { ModmUpdate } from './useModmProblem';
import { rowKeys } from './rowKeys';

const CHECK = 'h-4 w-4 accent-[var(--color-primary)]';
const CAPTION = 'text-[11px] text-stone-500';

/**
 * Priority as typed text (Persian digits allowed): a whole number ≥ 1 is applied as you type;
 * on leaving the field anything else is clamped to a whole number ≥ 1, or reverts when it is not a number.
 */
function PriorityInput({ value, label, onChange }: { value: number; label: string; onChange: (n: number) => void }) {
  const { lang } = useSettings();
  const [text, setText] = useState<string | null>(null);
  const read = (s: string) => { const q = parseQ(s); return q ? Number(q.n) / Number(q.d) : null; };
  return (
    <input value={text ?? toLocaleDigits(String(value), lang)} inputMode="numeric" dir="ltr" autoComplete="off" aria-label={label}
      aria-invalid={text !== null && !(Number.isInteger(read(text)) && read(text)! >= 1)}
      className="h-9 w-16 rounded-md border border-stone-200 bg-surface px-2 text-center tabular-nums text-stone-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 aria-[invalid=true]:border-rose-300 aria-[invalid=true]:bg-rose-50"
      onChange={(e) => {
        const s = e.target.value;
        setText(s);
        const n = read(s);
        if (n !== null && Number.isInteger(n) && n >= 1 && n !== value) onChange(n);
      }}
      onBlur={() => {
        if (text === null) return;
        const n = read(text);
        if (n !== null) { const c = Math.max(1, Math.floor(n)); if (c !== value) onChange(c); }
        setText(null);
      }} />
  );
}

export function GoalsPanel({ p, update }: { p: ModmProblem; update: ModmUpdate }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const [weightsOpen, setWeightsOpen] = useState(false);
  const shared = p.goals.some((g, i) => p.goals.some((h, j) => j !== i && h.priority === g.priority));
  // a bad weight is always shown, so the error it counts can be seen and fixed
  const badWeight = p.goals.some((g) => (g.unwantedMinus && badNumber(g.weightMinus)) || (g.unwantedPlus && badNumber(g.weightPlus)));
  const showWeights = shared || weightsOpen || badWeight;
  const keys = rowKeys(p);
  const set = (i: number, f: (g: ModmProblemGoal) => ModmProblemGoal, coalesce?: string) =>
    update((q) => ({ ...q, goals: q.goals.map((g, k) => (k === i ? f(g) : g)) }), coalesce);

  return (
    <Card title={t('modm.ui.goals')}
      action={<>
        {!shared && !badWeight && p.goals.length > 0 && (
          <Button size="sm" variant="ghost" aria-pressed={weightsOpen} onClick={() => setWeightsOpen(!weightsOpen)}><Scale size={16} />{t('modm.ui.weights')}</Button>
        )}
        <Button size="sm" onClick={() => update((q) => addGoal(q, nextName('G', q.goals.map((g) => g.name))))}><Plus size={16} />{t('modm.ui.addGoal')}</Button>
      </>}>
      <p className="mb-3 text-sm leading-6 text-stone-600">{t('modm.ui.goalsHelp')}</p>
      {showWeights && p.goals.length > 0 && <p className="mb-3 text-sm leading-6 text-stone-600">{t('modm.ui.weightsHelp')}</p>}
      {p.goals.length === 0 && <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">{t('modm.ui.goalsEmpty')}</p>}
      <ol className="space-y-3">
        {p.goals.map((g, i) => {
          const name = goalLabel(p, i);
          return (
            <li key={keys.goals[i]} className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
              <div className="flex items-center gap-2">
                <input value={g.name} dir="ltr" autoComplete="off" aria-label={t('modm.ui.goalName', { no: toLocaleDigits(String(i + 1), lang) })}
                  className="h-9 w-20 rounded-md border border-stone-200 bg-surface px-2 text-center font-medium text-stone-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                  onChange={(e) => { const x = e.target.value; set(i, (h) => ({ ...h, name: x }), `goal-name-${i}`); }} />
                <label className="ms-auto flex items-center gap-2 text-sm text-stone-700">
                  {t('modm.ui.priorityShort')}
                  <PriorityInput value={g.priority} label={t('modm.ui.priority', { row: name })} onChange={(x) => set(i, (h) => ({ ...h, priority: x }))} />
                </label>
                <IconButton label={t('modm.ui.removeGoal', { name })} variant="danger" onClick={() => update((q) => removeGoal(q, i))}><Trash2 size={16} /></IconButton>
              </div>

              {/* left-hand side, then relation + target kept together: one wrapped row that reads like the goal's equation */}
              <div className="mt-2 flex flex-wrap items-end gap-1.5" dir="ltr">
                {p.variables.map((_, k) => (
                  <label key={keys.variables[k]} className="flex w-20 flex-col items-center gap-0.5">
                    <span className={CAPTION} aria-hidden>{varLabel(p, k)}</span>
                    <NumCell value={g.coeffs[k] ?? ''} label={t('modm.ui.coeff', { var: varLabel(p, k), row: name })}
                      onChange={(x) => set(i, (h) => ({ ...h, coeffs: h.coeffs.map((c, j) => (j === k ? x : c)) }), `goal-${i}-${k}`)} />
                  </label>
                ))}
                <div className="flex items-end gap-1.5">
                  <label className="flex flex-col items-center gap-0.5">
                    <span className={CAPTION} aria-hidden>{t('modm.ui.relShort')}</span>
                    <RelSelect value={g.rel} options={['<=', '>=', '='] as const} label={t('modm.ui.rel', { row: name })}
                      onChange={(rel) => { const u = defaultUnwanted(rel); set(i, (h) => ({ ...h, rel, unwantedMinus: u.minus, unwantedPlus: u.plus })); }} />
                  </label>
                  <label className="flex w-24 flex-col items-center gap-0.5">
                    <span className={CAPTION} aria-hidden>{t('modm.ui.targetShort')}</span>
                    <NumCell value={g.target} label={t('modm.ui.target', { row: name })}
                      onChange={(x) => set(i, (h) => ({ ...h, target: x }), `goal-target-${i}`)} />
                  </label>
                </div>
              </div>

              <fieldset className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                <legend className="sr-only">{t('modm.ui.unwanted')}</legend>
                <span className="text-xs font-medium text-stone-600" aria-hidden>{t('modm.ui.unwanted')}:</span>
                {(['minus', 'plus'] as const).map((side) => {
                  const on = side === 'minus' ? g.unwantedMinus : g.unwantedPlus;
                  const key = side === 'minus' ? 'unwantedMinus' : 'unwantedPlus';
                  const wKey = side === 'minus' ? 'weightMinus' : 'weightPlus';
                  return (
                    <span key={side} className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-sm text-stone-800" dir="ltr">
                        <input type="checkbox" className={CHECK} checked={on} aria-label={t(side === 'minus' ? 'modm.ui.unwantedMinus' : 'modm.ui.unwantedPlus', { row: name })}
                          onChange={(e) => { const x = e.target.checked; set(i, (h) => ({ ...h, [key]: x })); }} />
                        <span aria-hidden>{side === 'minus' ? 'd⁻' : 'd⁺'}</span>
                      </label>
                      {showWeights && on && (
                        <label className="flex items-center gap-1.5">
                          <span className="text-xs text-stone-600" aria-hidden>{t('modm.ui.weightShort')}</span>
                          <span className="w-16"><NumCell value={g[wKey]} label={t(side === 'minus' ? 'modm.ui.weightMinus' : 'modm.ui.weightPlus', { row: name })}
                            onChange={(x) => set(i, (h) => ({ ...h, [wKey]: x }), `goal-${wKey}-${i}`)} /></span>
                        </label>
                      )}
                    </span>
                  );
                })}
              </fieldset>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
