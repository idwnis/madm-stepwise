import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { WEIGHT_KINDS, parseNumber, type Problem } from '../../problem/model';
import type { RunResult } from '../../problem/run';
import { formatNumber, toLocaleDigits } from '../../i18n';
import { identity } from '../../problem/model';
import { useSettings } from '../settings';
import { Badge, Button, Card, ChoiceCard, Field, IconButton, Segmented, Select, TextInput } from '../components/ui';
import { PairwiseEditor } from './PairwiseEditor';
import { groupAgreement, groupPairwise } from '../../engine/weights/group';
import { cx } from '../components/ui';

const PRECISE = { rounding: { mode: 'precise' as const } };

/** Live: each decision maker's distance from the group and their IR. */
function GroupAgreement({ p, onPick }: { p: Problem; onPick: (k: number) => void }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const W = p.weights;
  const a = useMemo(() => {
    const matrices = [W.pairwise, ...W.experts];
    const ew = W.expertWeights.slice(0, matrices.length).map((x) => parseNumber(x));
    const valid = ew.length === matrices.length && ew.every((x) => x !== null && x > 0);
    const g = groupPairwise({ matrices, ...(valid ? { expertWeights: ew as number[] } : {}) }, PRECISE);
    return g.ok ? groupAgreement({ matrices, combined: g.value.combined, method: W.ahpMethod }, PRECISE) : null;
  }, [W.pairwise, W.experts, W.expertWeights, W.ahpMethod]);
  if (!a) return null;
  const far = Math.max(...a.distance);
  return (
    <div className="mt-3 border-t border-stone-200 pt-3">
      <p className="mb-2 text-sm font-medium">{t('editor.group.agreement')}</p>
      <ul className="space-y-1.5">
        {a.distance.map((d, k) => (
          <li key={k}>
            <button type="button" onClick={() => onPick(k)} className="grid w-full grid-cols-[7rem_1fr] items-center gap-x-3 gap-y-0.5 rounded-md px-1 py-0.5 text-start text-xs hover:bg-surface/70 focus-visible:outline-2 focus-visible:outline-primary sm:grid-cols-[8rem_1fr_11rem]">
              <span className="truncate font-medium text-stone-800">{t('editor.group.dm', { no: toLocaleDigits(String(k + 1), lang) })}</span>
              <span className="h-2 rounded-full bg-stone-200">
                <span className={cx('block h-full rounded-full', d === far && far > 0.05 ? 'bg-amber-500' : 'bg-stone-400')} style={{ width: `${Math.min(1, d) * 100}%` }} />
              </span>
              <span className="col-start-2 flex gap-3 tabular-nums text-stone-600 sm:col-start-auto sm:justify-end">
                <span dir="ltr">d = {formatNumber(d, lang, 3)}</span>
                {a.IR[k] !== undefined && <span dir="ltr" className={a.IR[k]! > 0.1 ? 'text-rose-700' : 'text-stone-500'}>IR = {formatNumber(a.IR[k]!, lang, 3)}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-1.5 text-xs text-stone-500">{t('editor.group.agreementHelp')}</p>
    </div>
  );
}

type Update = (f: (p: Problem) => Problem, coalesce?: string) => void;

function VectorInputs({ p, field, update }: { p: Problem; field: 'direct' | 'lambda'; update: Update }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const values = p.weights[field];
  const nums = values.map(parseNumber);
  const sum = nums.every((x) => x !== null) ? nums.reduce<number>((a, x) => a + x!, 0) : null;
  return (
    <div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {p.criteria.map((c, j) => (
          <Field key={j} label={c.name || '—'}>
            <TextInput value={values[j] ?? ''} inputMode="decimal" dir="ltr" className="text-center tabular-nums" aria-invalid={values[j] !== '' && nums[j] === null}
              onChange={(e) => { const v = e.target.value; update((q) => ({ ...q, weights: { ...q.weights, [field]: q.weights[field].map((x, k) => (k === j ? v : x)) } }), `${field}-${j}`); }} />
          </Field>
        ))}
      </div>
      {sum !== null && (
        <div className="mt-2"><Badge tone={Math.abs(sum - 1) < 0.005 ? 'good' : 'warn'}>{t('editor.weights.sum', { sum: formatNumber(sum, lang, 3) })}</Badge></div>
      )}
    </div>
  );
}

function Preferences({ p, update }: { p: Problem; update: Update }) {
  const { t } = useTranslation();
  const prefs = p.weights.preferences;
  const set = (k: number, pair: [number, number]) => update((q) => ({ ...q, weights: { ...q.weights, preferences: q.weights.preferences.map((x, i) => (i === k ? pair : x)) } }));
  const opts = p.alternatives.map((a, i) => <option key={i} value={i}>{a}</option>);
  return (
    <div>
      <h3 className="text-sm font-medium">{t('editor.prefs.title')}</h3>
      <p className="mb-3 mt-0.5 text-sm text-stone-600">{t('editor.prefs.help')}</p>
      {prefs.length === 0 && <p className="mb-2 text-sm text-stone-500">{t('editor.prefs.empty')}</p>}
      <ul className="space-y-2">
        {prefs.map(([a, b], k) => (
          <li key={k} className="flex flex-wrap items-center gap-2 rounded-xl bg-stone-50 p-2">
            <Select value={a} className="!w-auto flex-1" onChange={(e) => set(k, [Number(e.target.value), b])}>{opts}</Select>
            <span className="text-sm font-medium text-stone-600">{t('editor.prefs.over')}</span>
            <Select value={b} className="!w-auto flex-1" aria-invalid={a === b} onChange={(e) => set(k, [a, Number(e.target.value)])}>{opts}</Select>
            <IconButton label={t('editor.remove')} variant="danger" onClick={() => update((q) => ({ ...q, weights: { ...q.weights, preferences: q.weights.preferences.filter((_, i) => i !== k) } }))}><Trash2 size={16} /></IconButton>
          </li>
        ))}
      </ul>
      <Button size="sm" className="mt-3" disabled={p.alternatives.length < 2}
        onClick={() => update((q) => ({ ...q, weights: { ...q.weights, preferences: [...q.weights.preferences, [0, 1]] } }))}>
        <Plus size={16} />{t('editor.prefs.add')}
      </Button>
    </div>
  );
}

/** Criteria pairwise comparisons, one matrix per decision maker (group AHP, T §1-8-5). */
function GroupPairwise({ p, update }: { p: Problem; update: Update }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const W = p.weights;
  const K = W.experts.length + 1;
  const [active, setActive] = useState(0);
  const k = Math.min(active, K - 1);
  const matrix = k === 0 ? W.pairwise : W.experts[k - 1]!;
  const setMatrix = (m: number[][]) => update((q) => ({ ...q, weights: k === 0 ? { ...q.weights, pairwise: m } : { ...q.weights, experts: q.weights.experts.map((x, i) => (i === k - 1 ? m : x)) } }));
  const no = (i: number) => toLocaleDigits(String(i + 1), lang);
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-stone-50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="me-1 text-sm font-medium">{t('editor.group.title')}</span>
          <div role="tablist" className="flex flex-wrap gap-1">
            {Array.from({ length: K }, (_, i) => (
              <button key={i} type="button" role="tab" aria-selected={i === k} onClick={() => setActive(i)}
                className={`h-8 rounded-lg px-3 text-sm font-medium ${i === k ? 'bg-surface text-primary shadow-sm ring-1 ring-stone-200' : 'text-stone-600 hover:bg-surface/70'}`}>
                {t('editor.group.dm', { no: no(i) })}
              </button>
            ))}
          </div>
          <Button size="sm" variant="ghost" onClick={() => { update((q) => ({ ...q, weights: { ...q.weights, experts: [...q.weights.experts, identity(q.criteria.length)] } })); setActive(K); }}>
            <Plus size={16} />{t('editor.group.add')}
          </Button>
          {k > 0 && (
            <IconButton label={t('editor.group.remove')} variant="danger" onClick={() => { update((q) => ({ ...q, weights: { ...q.weights, experts: q.weights.experts.filter((_, i) => i !== k - 1), expertWeights: q.weights.expertWeights.filter((_, i) => i !== k) } })); setActive(k - 1); }}>
              <Trash2 size={16} />
            </IconButton>
          )}
        </div>
        <p className="mt-1.5 text-xs leading-5 text-stone-600">{t('editor.group.help')}</p>
        {K > 1 && (
          <div className="mt-2 flex flex-wrap items-end gap-2">
            {Array.from({ length: K }, (_, i) => (
              <Field key={i} label={`${t('editor.group.importance')} · ${no(i)}`} className="w-28">
                <TextInput value={W.expertWeights[i] ?? ''} inputMode="decimal" dir="ltr" className="!h-9 text-center" placeholder="1"
                  onChange={(e) => { const v = e.target.value; update((q) => { const ew = Array.from({ length: K }, (_, j) => q.weights.expertWeights[j] ?? ''); ew[i] = v; return { ...q, weights: { ...q.weights, expertWeights: ew } }; }, `ew-${i}`); }} />
              </Field>
            ))}
            <span className="pb-2 text-xs text-stone-500">{t('editor.group.importanceHelp')}</span>
          </div>
        )}
        {K > 1 && <GroupAgreement p={p} onPick={setActive} />}
      </div>
      <PairwiseEditor title={`${t('editor.criteria')} · ${t('editor.group.dm', { no: no(k) })}`} labels={p.criteria.map((c) => c.name)} matrix={matrix} onChange={setMatrix} />
    </div>
  );
}

/** The weights the current choice produces, live: no trip to the solution tab to see what entropy or AHP gave. */
function WeightsPreview({ p, weights }: { p: Problem; weights: number[] | undefined }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const sum = weights?.reduce((a, x) => a + x, 0) ?? 0;
  const w = weights && weights.length === p.criteria.length && sum > 0 ? weights.map((x) => x / sum) : null;
  const top = w ? Math.max(...w) : 0;
  return (
    <Card title={t('editor.weights.preview')}>
      {!w ? <p className="text-sm text-stone-500">{t('editor.weights.preview.pending')}</p> : (
        <>
          <p className="mb-3 text-sm text-stone-600">{t('editor.weights.preview.help')}</p>
          <ul className="max-w-2xl space-y-2" aria-live="polite">
            {w.map((x, j) => (
              <li key={j} className="grid grid-cols-[minmax(5rem,10rem)_1fr_4rem] items-center gap-3 text-sm">
                <span className="truncate text-stone-800">{p.criteria[j]!.name || '—'}</span>
                <span className="h-2.5 rounded-full bg-stone-100" aria-hidden>
                  <span className={cx('block h-full rounded-full', x === top ? 'bg-primary' : 'bg-stone-400')} style={{ width: `${top > 0 ? (x / top) * 100 : 0}%` }} />
                </span>
                <span className="text-end tabular-nums text-stone-700">{formatNumber(x, lang, shown)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

export function WeightsPanel({ p, update, run }: { p: Problem; update: Update; run?: RunResult }) {
  const { t } = useTranslation();
  const W = p.weights;
  const setW = (patch: Partial<Problem['weights']>) => update((q) => ({ ...q, weights: { ...q.weights, ...patch } }));
  return (
    <div className="space-y-4">
      <Card title={t('editor.weights.title')}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 sm:[&>:last-child:nth-child(odd)]:col-span-2">
          {WEIGHT_KINDS.map((k) => (
            <ChoiceCard key={k} name="weights" checked={W.kind === k} onChange={() => setW({ kind: k })}
              title={t(`editor.weights.kind.${k}`)} description={t(`editor.weights.desc.${k}`)} />
          ))}
        </div>
      </Card>

      <Card title={t(`editor.weights.kind.${W.kind}`)}>
        {W.kind === 'direct' && <VectorInputs p={p} field="direct" update={update} />}
        {W.kind === 'entropy' && (
          <div className="space-y-3">
            <label className="flex items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={W.useLambda} onChange={(e) => setW({ useLambda: e.target.checked })} className="h-4 w-4 accent-[var(--color-primary)]" />
              {t('editor.lambda.use')}
            </label>
            {W.useLambda && <VectorInputs p={p} field="lambda" update={update} />}
          </div>
        )}
        {(W.kind === 'ahp' || W.kind === 'leastSquares') && (
          <div className="space-y-3">
            {W.kind === 'ahp' && (
              <Field label={t('editor.ahpMethod')} className="max-w-sm">
                <Segmented label={t('editor.ahpMethod')} value={W.ahpMethod} onChange={(ahpMethod) => setW({ ahpMethod })}
                  options={[{ value: 'approximate', text: t('editor.ahpMethod.approximate') }, { value: 'eigenvector', text: t('editor.ahpMethod.eigenvector') }]} />
              </Field>
            )}
            <GroupPairwise p={p} update={update} />
          </div>
        )}
        {W.kind === 'linmap' && <Preferences p={p} update={update} />}
      </Card>
      {run && <WeightsPreview p={p} weights={run.weights} />}
    </div>
  );
}
