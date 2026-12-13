import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { ModmProblem } from '../../problem/modm/model';
import { addConstraint, addObjective, addVariable, removeConstraint, removeObjective, removeVariable } from '../../problem/modm/ops';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button, Card, IconButton, TextInput } from '../components/ui';
import { NumCell, RelSelect, nextName } from './cells';
import type { ModmUpdate } from './useModmProblem';
import { rowKeys } from './rowKeys';

type Props = { p: ModmProblem; update: ModmUpdate };

export const varLabel = (p: ModmProblem, k: number) => p.variables[k]?.name.trim() || `x${k + 1}`;
export const objLabel = (p: ModmProblem, i: number) => p.objectives[i]?.name.trim() || `f${i + 1}`;
export const goalLabel = (p: ModmProblem, i: number) => p.goals[i]?.name.trim() || `G${i + 1}`;

const setAt = <T,>(a: T[], k: number, v: T) => a.map((x, i) => (i === k ? v : x));
const TH = 'border-b border-stone-200 bg-stone-100 px-2 py-2 text-center text-xs font-medium text-stone-600';

function Variables({ p, update }: Props) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const keys = rowKeys(p);
  return (
    <Card title={t('modm.ui.variables')}
      action={<Button size="sm" onClick={() => update((q) => addVariable(q, nextName('x', q.variables.map((v) => v.name))))}><Plus size={16} />{t('modm.ui.addVariable')}</Button>}>
      <p className="mb-3 text-sm leading-6 text-stone-600">{t('modm.ui.variablesHelp')}</p>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {p.variables.map((v, k) => (
          <li key={keys.variables[k]} className="flex items-center gap-2">
            <TextInput value={v.name} dir="ltr" className="!h-9 min-w-0 flex-1" aria-invalid={!v.name.trim()}
              aria-label={t('modm.ui.varName', { no: toLocaleDigits(String(k + 1), lang) })}
              onChange={(e) => { const x = e.target.value; update((q) => ({ ...q, variables: setAt(q.variables, k, { ...q.variables[k]!, name: x }) }), `var-${k}`); }} />
            <label className="flex shrink-0 items-center gap-1.5 text-sm text-stone-700">
              <input type="checkbox" checked={v.integer} className="h-4 w-4 accent-[var(--color-primary)]"
                aria-label={t('modm.ui.integerOf', { name: varLabel(p, k) })}
                onChange={(e) => { const x = e.target.checked; update((q) => ({ ...q, variables: setAt(q.variables, k, { ...q.variables[k]!, integer: x }) })); }} />
              <span aria-hidden>{t('modm.ui.integer')}</span>
            </label>
            <IconButton label={t('modm.ui.removeVariable', { name: varLabel(p, k) })} variant="danger" disabled={p.variables.length <= 1}
              onClick={() => update((q) => removeVariable(q, k))}><Trash2 size={16} /></IconButton>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Objectives({ p, update }: Props) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const keys = rowKeys(p);
  return (
    <Card title={t('modm.ui.objectives')}
      action={<Button size="sm" onClick={() => update((q) => addObjective(q, nextName('f', q.objectives.map((o) => o.name))))}><Plus size={16} />{t('modm.ui.addObjective')}</Button>}>
      <p className="mb-3 text-sm leading-6 text-stone-600">{t('modm.ui.objectivesHelp')}</p>
      <div className="-mx-4 overflow-x-auto sm:mx-0 sm:rounded-xl sm:border sm:border-stone-200">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th scope="col" className={TH}>{t('modm.ui.name')}</th>
              <th scope="col" className={TH}>{t('modm.ui.senseShort')}</th>
              {p.variables.map((_, k) => <th key={keys.variables[k]} scope="col" className={TH} dir="ltr">{varLabel(p, k)}</th>)}
              <th className={TH}><span className="sr-only">{t('editor.remove')}</span></th>
            </tr>
          </thead>
          <tbody>
            {p.objectives.map((o, i) => (
              <tr key={keys.objectives[i]}>
                <td className="border-b border-stone-100 p-1">
                  <input value={o.name} dir="ltr" autoComplete="off" aria-label={t('modm.ui.objName', { no: toLocaleDigits(String(i + 1), lang) })}
                    className="h-9 w-20 rounded-md border border-stone-200 bg-surface px-2 text-center font-medium text-stone-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                    onChange={(e) => { const x = e.target.value; update((q) => ({ ...q, objectives: setAt(q.objectives, i, { ...q.objectives[i]!, name: x }) }), `obj-name-${i}`); }} />
                </td>
                <td className="border-b border-stone-100 p-1">
                  <select value={o.sense} aria-label={t('modm.ui.sense', { name: objLabel(p, i) })}
                    className="h-9 cursor-pointer rounded-md border border-stone-200 bg-surface px-1.5 text-sm text-stone-900 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
                    onChange={(e) => { const x = e.target.value as 'max' | 'min'; update((q) => ({ ...q, objectives: setAt(q.objectives, i, { ...q.objectives[i]!, sense: x }) })); }}>
                    <option value="max">{t('modm.ui.max')}</option>
                    <option value="min">{t('modm.ui.min')}</option>
                  </select>
                </td>
                {p.variables.map((_, k) => (
                  <td key={keys.variables[k]} className="border-b border-stone-100 p-1">
                    <NumCell value={o.coeffs[k] ?? ''} label={t('modm.ui.coeff', { var: varLabel(p, k), row: objLabel(p, i) })}
                      onChange={(x) => update((q) => ({ ...q, objectives: setAt(q.objectives, i, { ...q.objectives[i]!, coeffs: setAt(q.objectives[i]!.coeffs, k, x) }) }), `obj-${i}-${k}`)} />
                  </td>
                ))}
                <td className="border-b border-stone-100 p-1 text-center">
                  <IconButton label={t('modm.ui.removeObjective', { name: objLabel(p, i) })} variant="danger" disabled={p.objectives.length <= 1}
                    onClick={() => update((q) => removeObjective(q, i))}><Trash2 size={16} /></IconButton>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function System({ p, update }: Props) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const rowName = (i: number) => t('modm.ui.constraint', { no: toLocaleDigits(String(i + 1), lang) });
  const keys = rowKeys(p);
  return (
    <Card title={t('modm.ui.system')}
      action={<Button size="sm" onClick={() => update((q) => addConstraint(q))}><Plus size={16} />{t('modm.ui.addConstraint')}</Button>}>
      <p className="mb-3 text-sm leading-6 text-stone-600">{t('modm.ui.systemHelp')}</p>
      {p.system.length === 0 ? <p className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">{t('modm.ui.systemEmpty')}</p> : (
        <div className="-mx-4 overflow-x-auto sm:mx-0 sm:rounded-xl sm:border sm:border-stone-200">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className={TH}><span className="sr-only">{t('modm.ui.system')}</span></th>
                {p.variables.map((_, k) => <th key={keys.variables[k]} scope="col" className={TH} dir="ltr">{varLabel(p, k)}</th>)}
                <th scope="col" className={TH}>{t('modm.ui.relShort')}</th>
                <th scope="col" className={TH}>{t('modm.ui.rhsShort')}</th>
                <th className={TH}><span className="sr-only">{t('editor.remove')}</span></th>
              </tr>
            </thead>
            <tbody>
              {p.system.map((r, i) => (
                <tr key={keys.system[i]}>
                  <th scope="row" className="whitespace-nowrap border-b border-stone-100 px-2 text-start text-xs font-medium text-stone-500">{rowName(i)}</th>
                  {p.variables.map((_, k) => (
                    <td key={keys.variables[k]} className="border-b border-stone-100 p-1">
                      <NumCell value={r.coeffs[k] ?? ''} label={t('modm.ui.coeff', { var: varLabel(p, k), row: rowName(i) })}
                        onChange={(x) => update((q) => ({ ...q, system: setAt(q.system, i, { ...q.system[i]!, coeffs: setAt(q.system[i]!.coeffs, k, x) }) }), `sys-${i}-${k}`)} />
                    </td>
                  ))}
                  <td className="border-b border-stone-100 p-1 text-center">
                    <RelSelect value={r.rel} options={['<=', '>=', '='] as const} label={t('modm.ui.rel', { row: rowName(i) })}
                      onChange={(x) => update((q) => ({ ...q, system: setAt(q.system, i, { ...q.system[i]!, rel: x }) }))} />
                  </td>
                  <td className="border-b border-stone-100 p-1">
                    <NumCell value={r.rhs} label={t('modm.ui.rhs', { row: rowName(i) })}
                      onChange={(x) => update((q) => ({ ...q, system: setAt(q.system, i, { ...q.system[i]!, rhs: x }) }), `sys-rhs-${i}`)} />
                  </td>
                  <td className="border-b border-stone-100 p-1 text-center">
                    <IconButton label={t('modm.ui.removeConstraint', { row: rowName(i) })} variant="danger"
                      onClick={() => update((q) => removeConstraint(q, i))}><Trash2 size={16} /></IconButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function ModelPanel({ p, update }: Props) {
  return (
    <div className="space-y-4">
      {/* variables first: the coefficient columns below are named from them */}
      <Variables p={p} update={update} />
      <Objectives p={p} update={update} />
      <System p={p} update={update} />
    </div>
  );
}
