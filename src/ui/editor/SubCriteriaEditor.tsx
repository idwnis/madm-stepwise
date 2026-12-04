import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { Problem, SubCriteria } from '../../problem/model';
import { addSubCriterion, removeSubCriterion, updateSub } from '../../problem/ops';
import { toLocaleDigits, type Lang } from '../../i18n';
import { Button, IconButton, TextInput } from '../components/ui';
import { ConsistencyBadge, PairwiseEditor } from './PairwiseEditor';

type Update = (f: (p: Problem) => Problem, coalesce?: string) => void;

/** Sub-criteria of one AHP criterion (T Ex 1-9): name, direct importance and a pairwise matrix each. */
export function SubCriteriaEditor({ p, j, sub, update }: { p: Problem; j: number; sub: SubCriteria; update: Update }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const set = (f: (s: SubCriteria) => SubCriteria, key?: string) => update((q) => updateSub(q, j, f), key);
  const at = <T,>(a: T[], k: number, v: T) => a.map((x, l) => (l === k ? v : x));
  return (
    <div className="space-y-3">
      <p className="text-xs leading-5 text-stone-600">{t('editor.sub.help')}</p>
      {sub.names.map((name, k) => {
        const no = toLocaleDigits(String(k + 1), lang);
        return (
          <div key={k} className="rounded-lg border border-stone-200 bg-stone-50/60 p-3">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="text-xs tabular-nums text-stone-500" aria-hidden>{no}</span>
              <TextInput value={name} aria-label={t('editor.sub.name', { no })} className="!h-9 min-w-0 flex-1 basis-40 text-sm"
                onChange={(e) => { const v = e.target.value; set((s) => ({ ...s, names: at(s.names, k, v) }), `sub-name-${j}-${k}`); }} />
              <label className="flex items-center gap-1.5 text-xs text-stone-600">
                {t('editor.sub.weight')}
                <TextInput value={sub.weights[k] ?? ''} inputMode="decimal" dir="ltr" className="!h-9 !w-20 text-center text-sm tabular-nums"
                  onChange={(e) => { const v = e.target.value; set((s) => ({ ...s, weights: at(s.weights, k, v) }), `sub-w-${j}-${k}`); }} />
              </label>
              <ConsistencyBadge matrix={sub.pairwise[k]!} />
              <IconButton label={t('editor.sub.remove', { name })} disabled={sub.names.length <= 1} onClick={() => update((q) => removeSubCriterion(q, j, k))}>
                <Trash2 size={16} />
              </IconButton>
            </div>
            <PairwiseEditor title={name} labels={p.alternatives} matrix={sub.pairwise[k]!}
              onChange={(m) => set((s) => ({ ...s, pairwise: at(s.pairwise, k, m) }))} />
          </div>
        );
      })}
      <Button size="sm" onClick={() => update((q) => addSubCriterion(q, j, t('editor.sub.default', { no: toLocaleDigits(String(sub.names.length + 1), lang) })))}>
        <Plus size={16} />{t('editor.sub.add')}
      </Button>
    </div>
  );
}
