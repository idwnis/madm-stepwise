import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import { WEIGHT_KINDS, parseNumber, type Problem } from '../../problem/model';
import { formatNumber } from '../../i18n';
import { useSettings } from '../settings';
import { Badge, Button, Card, ChoiceCard, Field, IconButton, Segmented, Select, TextInput } from '../components/ui';
import { PairwiseEditor } from './PairwiseEditor';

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
      <h3 className="text-sm font-semibold">{t('editor.prefs.title')}</h3>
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

export function WeightsPanel({ p, update }: { p: Problem; update: Update }) {
  const { t } = useTranslation();
  const W = p.weights;
  const setW = (patch: Partial<Problem['weights']>) => update((q) => ({ ...q, weights: { ...q.weights, ...patch } }));
  return (
    <div className="space-y-4">
      <Card title={t('editor.weights.title')}>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
              <input type="checkbox" checked={W.useLambda} onChange={(e) => setW({ useLambda: e.target.checked })} className="h-4 w-4 accent-[var(--color-accent)]" />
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
            <PairwiseEditor title={t('editor.criteria')} labels={p.criteria.map((c) => c.name)} matrix={W.pairwise} onChange={(pairwise) => setW({ pairwise })} />
          </div>
        )}
        {W.kind === 'linmap' && <Preferences p={p} update={update} />}
      </Card>
    </div>
  );
}
