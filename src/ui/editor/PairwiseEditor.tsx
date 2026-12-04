import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { SAATY_VALUES, saatyText } from '../../problem/model';
import { setPairwise } from '../../problem/ops';
import { ahpConsistency, ahpWeights } from '../../engine/weights/ahp';
import { suggestRepair } from '../../engine/weights/repair';
import { formatNumber, toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Badge, Button, cx } from '../components/ui';

const PRECISE = { rounding: { mode: 'precise' as const } };
const nearest = (x: number) => SAATY_VALUES.reduce((b, v) => (Math.abs(Math.log(v / x)) < Math.abs(Math.log(b / x)) ? v : b), 1);

/** Live weights + IR of a pairwise matrix (exactly what the solution will show, at full precision). */
export function useConsistency(matrix: number[][]) {
  return useMemo(() => {
    const w = ahpWeights({ matrix, method: 'approximate' }, PRECISE);
    if (!w.ok) return null;
    const c = ahpConsistency({ matrix, w: w.value.w }, PRECISE);
    return { w: w.value.w, IR: c.ok ? c.value.IR : undefined, acceptable: c.ok ? c.value.acceptable : undefined };
  }, [matrix]);
}

export function ConsistencyBadge({ matrix }: { matrix: number[][] }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const c = useConsistency(matrix);
  if (!c) return null;
  if (c.IR === undefined) return <Badge>{t('editor.pairwise.trivial')}</Badge>;
  return (
    <Badge tone={c.acceptable ? 'good' : 'bad'}>
      <span dir="ltr">{t('editor.pairwise.ir', { IR: formatNumber(c.IR, lang, 3) })}</span>
      <span>· {c.acceptable ? t('editor.pairwise.ok') : t('editor.pairwise.bad')}</span>
    </Badge>
  );
}

/**
 * n×n pairwise comparison matrix on Saaty's scale. Only the upper triangle is edited;
 * the lower triangle shows the reciprocal (a_ji = 1/a_ij, T p.45).
 */
export function PairwiseEditor({ labels, matrix, onChange, title }: { labels: string[]; matrix: number[][]; onChange: (m: number[][]) => void; title: string }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const c = useConsistency(matrix);
  const fix = useMemo(() => (c?.acceptable === false ? suggestRepair(matrix) : null), [c, matrix]);
  const opt = (x: number) => toLocaleDigits(saatyText(x), lang);
  return (
    <div>
      <div className="-mx-4 overflow-x-auto sm:mx-0 sm:rounded-xl sm:border sm:border-stone-200">
        <table className="w-full border-separate border-spacing-0 text-sm" aria-label={title}>
          <thead>
            <tr>
              <th className="sticky start-0 z-10 border-b border-stone-200 bg-stone-100 px-3 py-2"><span className="sr-only">{t('alt')}</span></th>
              {labels.map((l, j) => <th key={j} scope="col" className="min-w-20 border-b border-stone-200 bg-stone-100 px-2 py-2 text-center font-medium text-stone-800">{l}</th>)}
              <th scope="col" className="border-b border-s border-stone-200 bg-primary-soft px-3 py-2 text-center font-medium text-primary">{t('editor.pairwise.weights')}</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((l, i) => (
              <tr key={i}>
                <th scope="row" className="sticky start-0 z-10 max-w-36 truncate border-b border-e border-stone-200 bg-surface px-3 py-1.5 text-start font-medium text-stone-800">{l}</th>
                {labels.map((_, j) => {
                  const x = matrix[i]?.[j] ?? 1;
                  if (i === j) return <td key={j} className="border-b border-stone-100 bg-stone-50 px-2 text-center text-stone-400">{opt(1)}</td>;
                  if (i > j) return <td key={j} className="border-b border-stone-100 px-2 text-center tabular-nums text-stone-500" dir="ltr">{opt(nearest(x))}</td>;
                  return (
                    <td key={j} className={cx('border-b border-stone-100 p-1', fix && fix.i === i && fix.j === j && 'bg-amber-50')}>
                      <select value={String(nearest(x))} aria-label={`${l} / ${labels[j]}`}
                        onChange={(e) => onChange(setPairwise(matrix, i, j, Number(e.target.value)))}
                        className={cx('h-9 w-full cursor-pointer rounded-md border bg-surface', fix && fix.i === i && fix.j === j ? 'border-amber-400 ring-2 ring-amber-200' : 'border-stone-300', 'px-1 text-center tabular-nums focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25',
                          x > 1 && 'font-medium text-primary', x < 1 && 'text-stone-700')}>
                        {SAATY_VALUES.map((v) => <option key={v} value={String(v)}>{opt(v)}</option>)}
                      </select>
                    </td>
                  );
                })}
                <td className="border-b border-s border-stone-200 bg-primary-soft/50 px-3 text-center font-medium tabular-nums text-stone-900">{c ? formatNumber(c.w[i]!, lang, 3) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-stone-600">
        <ConsistencyBadge matrix={matrix} />
        <span>{t('editor.pairwise.help')}</span>
      </div>
      {fix && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950 ring-1 ring-amber-200" role="note">
          <p className="min-w-0 flex-1">
            {t(fix.enough ? 'editor.repair.enough' : 'editor.repair.partial', {
              a: labels[fix.i], b: labels[fix.j], from: opt(nearest(fix.from)), to: opt(fix.to),
              ir: formatNumber(fix.IR, lang, 3), before: formatNumber(fix.before, lang, 3),
            })}
          </p>
          <Button size="sm" variant="secondary" onClick={() => onChange(setPairwise(matrix, fix.i, fix.j, fix.to))}>{t('editor.repair.apply')}</Button>
        </div>
      )}
    </div>
  );
}
