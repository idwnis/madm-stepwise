import { useTranslation } from 'react-i18next';
import { METHODS, NEGATIVE_FORMULAS, NORMALIZATIONS, type MethodId, type Problem } from '../../problem/model';
import { ahpLocalMode, setAltPairwise, setAltSub, setAnpPairwise, type AhpLocalMode } from '../../problem/ops';
import { toLocaleDigits, type Lang } from '../../i18n';
import { SubCriteriaEditor } from './SubCriteriaEditor';
import { Advisor } from './Advisor';
import { Card, ChoiceCard, Field, Segmented, Select } from '../components/ui';
import { PairwiseEditor, ConsistencyBadge } from './PairwiseEditor';

type Update = (f: (p: Problem) => Problem, coalesce?: string) => void;

export function MethodsPanel({ p, update }: { p: Problem; update: Update }) {
  const { t, i18n } = useTranslation();
  const subName = (no: number) => t('editor.sub.default', { no: toLocaleDigits(String(no), i18n.language as Lang) });
  const setMode = (j: number, v: AhpLocalMode) => update((q) => (v === 'sub' ? setAltSub(q, j, [subName(1), subName(2)]) : setAltPairwise(q, j, v === 'pairwise')));
  const toggle = (m: MethodId) => update((q) => ({ ...q, methods: q.methods.includes(m) ? q.methods.filter((x) => x !== m) : METHODS.filter((x) => x === m || q.methods.includes(x)) }));
  const linearInPlay = p.normalization === 'linear' || (p.normalization === 'textbook' && p.methods.includes('saw'));
  const usesMatrixMethods = p.methods.some((m) => m !== 'ahp' && m !== 'anp') || p.methods.length === 0;
  const hasAhp = p.methods.includes('ahp'), hasAnp = p.methods.includes('anp');
  return (
    <div className="space-y-4">
      <Advisor p={p} update={update} />
      <Card title={t('editor.methods.title')}>
        <p className="mb-3 text-sm text-stone-600">{t('editor.methods.help')}</p>
        <div className="grid gap-2 sm:grid-cols-2 sm:[&>:last-child:nth-child(odd)]:col-span-2">
          {METHODS.map((m) => (
            <ChoiceCard key={m} type="checkbox" checked={p.methods.includes(m)} onChange={() => toggle(m)} title={t(`method.${m}`)} description={t(`editor.method.desc.${m}`)} />
          ))}
        </div>
        {p.methods.length === 0 && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">{t('editor.noMethods')}</p>}
      </Card>

      {usesMatrixMethods && (
        <Card title={t('editor.normalization')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t('editor.normalization')} hint={t('editor.normalization.help')}>
              <Select value={p.normalization} onChange={(e) => { const v = e.target.value as Problem['normalization']; update((q) => ({ ...q, normalization: v })); }}>
                {NORMALIZATIONS.map((k) => <option key={k} value={k}>{k === 'textbook' ? t('editor.normalization.textbook') : t(`normalization.${k}`)}</option>)}
              </Select>
            </Field>
            {linearInPlay && (
              <Field label={t('editor.negativeFormula')}>
                <Select value={p.negativeFormula} onChange={(e) => { const v = e.target.value as Problem['negativeFormula']; update((q) => ({ ...q, negativeFormula: v })); }}>
                  {NEGATIVE_FORMULAS.map((k) => <option key={k} value={k}>{t(`editor.negativeFormula.${k}`)}</option>)}
                </Select>
              </Field>
            )}
          </div>
        </Card>
      )}

      {(hasAhp || hasAnp) && (
        <Card title={t(hasAnp ? 'editor.ahpLocal.titleBoth' : 'editor.ahpLocal.title')}>
          {hasAhp && <label className="mb-4 flex items-start gap-2 rounded-xl bg-stone-50 p-3 text-sm">
            <input type="checkbox" checked={p.ahpRevised} onChange={(e) => { const v = e.target.checked; update((q) => ({ ...q, ahpRevised: v })); }} className="mt-0.5 h-4 w-4 accent-[var(--color-primary)]" />
            <span><span className="font-medium">{t('editor.ahpRevised')}</span><span className="mt-0.5 block text-xs leading-5 text-stone-600">{t('editor.ahpRevised.help')}</span></span>
          </label>}
          <p className="mb-3 text-sm text-stone-600">{t('editor.ahpLocal.help')}</p>
          <div className="space-y-4">
            {p.criteria.map((c, j) => {
              const mode = ahpLocalMode(p, j);
              const pw = mode === 'pairwise' ? p.altPairwise[j] : null;
              const sub = p.altSub[j];
              return (
                <div key={j} className="rounded-xl border border-stone-200 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="me-auto text-sm font-medium">{c.name}</h3>
                    {pw && <ConsistencyBadge matrix={pw} />}
                    <Segmented size="sm" label={c.name} value={mode} onChange={(v) => setMode(j, v)}
                      options={[{ value: 'values', text: t('editor.ahpLocal.values') }, { value: 'pairwise', text: t('editor.ahpLocal.pairwise') }, { value: 'sub', text: t('editor.ahpLocal.sub') }]} />
                  </div>
                  {pw && <PairwiseEditor title={c.name} labels={p.alternatives} matrix={pw}
                    onChange={(m) => update((q) => ({ ...q, altPairwise: q.altPairwise.map((x, k) => (k === j ? m : x)) }))} />}
                  {sub && <SubCriteriaEditor p={p} j={j} sub={sub} update={update} />}
                </div>
              );
            })}
          </div>
        </Card>
      )}
      {hasAnp && (
        <Card title={t('editor.anp.title')}>
          <p className="mb-3 text-sm leading-6 text-stone-600">{t('editor.anp.help')}</p>
          <div className="space-y-4">
            {p.alternatives.map((a, i) => {
              const pw = p.anpPairwise[i] ?? null;
              return (
                <div key={i} className="rounded-xl border border-stone-200 p-3">
                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <h3 className="me-auto text-sm font-medium">{a}</h3>
                    {pw && <ConsistencyBadge matrix={pw} />}
                    <Segmented size="sm" label={a} value={pw ? 'pairwise' : 'values'} onChange={(v) => update((q) => setAnpPairwise(q, i, v === 'pairwise'))}
                      options={[{ value: 'values', text: t('editor.anp.values') }, { value: 'pairwise', text: t('editor.ahpLocal.pairwise') }]} />
                  </div>
                  {pw && <PairwiseEditor title={a} labels={p.criteria.map((c) => c.name)} matrix={pw}
                    onChange={(m) => update((q) => ({ ...q, anpPairwise: q.alternatives.map((_, k) => (k === i ? m : q.anpPairwise[k] ?? null)) }))} />}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
}
