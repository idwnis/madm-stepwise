import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp } from 'lucide-react';
import type { ModmProblem, ModmProblemMethod } from '../../problem/modm/model';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Card, ChoiceCard, IconButton, Segmented } from '../components/ui';
import { NumCell, RelSelect } from './cells';
import { objLabel } from './ModelPanel';
import type { ModmUpdate } from './useModmProblem';
import { rowKeys } from './rowKeys';

type MethodId = ModmProblemMethod['id'];
const METHODS: MethodId[] = ['epsConstraint', 'weighting', 'lexicographic', 'globalCriterion', 'goal'];

/** Bounds of an ε-constraint model: one per objective other than the kept one, ≥ for Max and ≤ for Min. */
const epsBounds = (p: ModmProblem, keep: number, old: Extract<ModmProblemMethod, { id: 'epsConstraint' }>['bounds'] = []) =>
  p.objectives.flatMap((o, i) => (i === keep ? [] : [old.find((b) => b.objective === i) ?? { objective: i, rel: o.sense === 'max' ? '>=' as const : '<=' as const, value: '0' }]));

/** The default settings of a method for the current objectives. */
export function defaultMethod(p: ModmProblem, id: MethodId): ModmProblemMethod {
  const n = p.objectives.length;
  switch (id) {
    case 'epsConstraint': return { id, keep: 0, bounds: epsBounds(p, 0) };
    case 'weighting': return { id, weights: p.objectives.map(() => '1'), normalize: false };
    case 'lexicographic': return { id, order: Array.from({ length: n }, (_, i) => i) };
    case 'globalCriterion': return { id, p: 1 };
    case 'goal': return { id, mode: 'priorityTableau' };
  }
}

const SUB = 'mt-4 space-y-3 border-t border-stone-200/70 pt-4';
const CHECK = 'h-4 w-4 accent-[var(--color-primary)]';

function Settings({ p, update }: { p: ModmProblem; update: ModmUpdate }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const m = p.method;
  const keys = rowKeys(p).objectives;
  const setMethod = (f: (m: ModmProblemMethod) => ModmProblemMethod, coalesce?: string) => update((q) => ({ ...q, method: f(q.method) }), coalesce);

  if (m.id === 'epsConstraint') {
    return (
      <div className={SUB}>
        <label className="flex flex-wrap items-center gap-2 text-sm font-medium text-stone-800">
          {t('modm.ui.keep')}
          <select value={m.keep} dir="ltr" className="h-9 cursor-pointer rounded-md border border-stone-200 bg-surface px-2 text-sm text-stone-900"
            onChange={(e) => { const keep = Number(e.target.value); update((q) => (q.method.id === 'epsConstraint' ? { ...q, method: { ...q.method, keep, bounds: epsBounds(q, keep, q.method.bounds) } } : q)); }}>
            {p.objectives.map((_, i) => <option key={i} value={i}>{objLabel(p, i)}</option>)}
          </select>
        </label>
        <fieldset>
          <legend className="text-sm font-medium text-stone-800">{t('modm.ui.bounds')}</legend>
          {p.objectives.length <= 1 && <p className="mt-1 text-sm text-stone-600">{t('modm.ui.noBounds')}</p>}
          <ul className="mt-2 space-y-2">
            {p.objectives.map((_, i) => {
              if (i === m.keep) return null;
              const k = m.bounds.findIndex((b) => b.objective === i);
              const b = m.bounds[k];
              const name = objLabel(p, i);
              return (
                <li key={keys[i]} className="flex flex-wrap items-center gap-2" dir="ltr">
                  <label className="flex w-20 items-center gap-1.5 text-sm font-medium text-stone-800">
                    <input type="checkbox" className={CHECK} checked={!!b} aria-label={t('modm.ui.boundOn', { name })}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setMethod((x) => x.id !== 'epsConstraint' ? x : on
                          ? { ...x, bounds: [...x.bounds, { objective: i, rel: p.objectives[i]!.sense === 'max' ? '>=' as const : '<=' as const, value: '0' }].sort((a, c) => a.objective - c.objective) }
                          : { ...x, bounds: x.bounds.filter((y) => y.objective !== i) });
                      }} />
                    <span aria-hidden>{name}</span>
                  </label>
                  {b && <>
                    <RelSelect value={b.rel} options={['>=', '<='] as const} label={t('modm.ui.boundRel', { name })}
                      onChange={(rel) => setMethod((x) => (x.id === 'epsConstraint' ? { ...x, bounds: x.bounds.map((y) => (y.objective === i ? { ...y, rel } : y)) } : x))} />
                    <span className="w-24"><NumCell value={b.value} label={t('modm.ui.boundValue', { name })}
                      onChange={(value) => setMethod((x) => (x.id === 'epsConstraint' ? { ...x, bounds: x.bounds.map((y) => (y.objective === i ? { ...y, value } : y)) } : x), `bound-${i}`)} /></span>
                  </>}
                </li>
              );
            })}
          </ul>
        </fieldset>
      </div>
    );
  }
  if (m.id === 'weighting') {
    return (
      <div className={SUB}>
        <div className="flex flex-wrap gap-3" dir="ltr">
          {p.objectives.map((_, i) => (
            <label key={keys[i]} className="flex items-center gap-2 text-sm font-medium text-stone-800">
              <span aria-hidden>{objLabel(p, i)}</span>
              <span className="w-24"><NumCell value={m.weights[i] ?? ''} label={t('modm.ui.weightOf', { name: objLabel(p, i) })}
                onChange={(w) => setMethod((x) => (x.id === 'weighting' ? { ...x, weights: x.weights.map((y, k) => (k === i ? w : y)) } : x), `weight-${i}`)} /></span>
            </label>
          ))}
        </div>
        <label className="flex items-start gap-2 text-sm text-stone-700">
          <input type="checkbox" className={`${CHECK} mt-1`} checked={m.normalize}
            onChange={(e) => { const normalize = e.target.checked; setMethod((x) => (x.id === 'weighting' ? { ...x, normalize } : x)); }} />
          {t('modm.ui.normalize')}
        </label>
      </div>
    );
  }
  if (m.id === 'lexicographic') {
    const move = (k: number, d: -1 | 1) => setMethod((x) => {
      if (x.id !== 'lexicographic') return x;
      const order = [...x.order];
      [order[k], order[k + d]] = [order[k + d]!, order[k]!];
      return { ...x, order };
    });
    return (
      <div className={SUB}>
        <p className="text-sm font-medium text-stone-800" id="modm-lex-order">{t('modm.ui.order')}</p>
        <ol aria-labelledby="modm-lex-order" className="space-y-1.5">
          {m.order.map((i, k) => (
            <li key={keys[i] !== undefined && m.order.indexOf(i) === k ? keys[i] : `bad-${k}`} className="flex items-center gap-2 rounded-lg border border-stone-200 bg-surface px-3 py-1.5">
              <span className="w-6 text-xs tabular-nums text-stone-500" aria-hidden>{toLocaleDigits(String(k + 1), lang)}.</span>
              <span className="flex-1 font-medium text-stone-900" dir="ltr">{objLabel(p, i)}</span>
              <IconButton label={t('modm.ui.moveUp', { name: objLabel(p, i) })} disabled={k === 0} onClick={() => move(k, -1)}><ArrowUp size={16} /></IconButton>
              <IconButton label={t('modm.ui.moveDown', { name: objLabel(p, i) })} disabled={k === m.order.length - 1} onClick={() => move(k, 1)}><ArrowDown size={16} /></IconButton>
            </li>
          ))}
        </ol>
      </div>
    );
  }
  if (m.id === 'globalCriterion') {
    return (
      <div className={SUB}>
        <p className="text-sm font-medium text-stone-800" aria-hidden>{t('modm.ui.p')}</p>
        <Segmented label={t('modm.ui.p')} value={String(m.p) as '1' | '2'} onChange={(v) => setMethod(() => ({ id: 'globalCriterion', p: v === '2' ? 2 : 1 }))}
          options={[{ value: '1', text: t('modm.ui.p1') }, { value: '2', text: t('modm.ui.p2') }]} />
      </div>
    );
  }
  return (
    <div className={SUB}>
      {p.goals.length === 0 && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t('modm.ui.noGoalsForMethod')}</p>}
      <p className="text-sm font-medium text-stone-800" aria-hidden>{t('modm.ui.gpMode')}</p>
      <Segmented label={t('modm.ui.gpMode')} value={m.mode} className="flex-wrap" onChange={(mode) => setMethod(() => ({ id: 'goal', mode }))}
        options={[{ value: 'priorityTableau', text: t('modm.ui.gpA') }, { value: 'sequential', text: t('modm.ui.gpB') }, { value: 'both', text: t('modm.ui.gpBoth') }]} />
      <p className="text-xs leading-5 text-stone-600">{t('modm.ui.gpModeHelp')}</p>
    </div>
  );
}

export function MethodPanel({ p, update }: { p: ModmProblem; update: ModmUpdate }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <Card title={t('modm.ui.method')}>
        <div role="radiogroup" aria-label={t('modm.ui.method')} className="grid gap-2 sm:grid-cols-2 sm:[&>:last-child:nth-child(odd)]:col-span-2">
          {METHODS.map((id) => (
            <ChoiceCard key={id} name="modm-method" checked={p.method.id === id} title={t(`modm.method.${id}`)} description={t(`modm.method.${id}.desc`)}
              onChange={() => update((q) => (q.method.id === id ? q : { ...q, method: defaultMethod(q, id) }))} />
          ))}
        </div>
        <Settings p={p} update={update} />
      </Card>
      <Card title={t('modm.ui.artificial')}>
        <Segmented label={t('modm.ui.artificial')} value={p.artificial} onChange={(artificial) => update((q) => ({ ...q, artificial }))}
          options={[{ value: 'bigM', text: t('modm.ui.bigM') }, { value: 'twoPhase', text: t('modm.ui.twoPhase') }]} />
        <p className="mt-2 text-xs leading-5 text-stone-600">{t('modm.ui.artificialHelp')}</p>
      </Card>
    </div>
  );
}
