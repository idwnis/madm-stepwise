import { useTranslation } from 'react-i18next';
import type { HighlightTag, MatrixView } from '../../engine/core/types';
import { displayParams, formatNumber, labelText, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { rich } from './RichText';

/** One engine MatrixView as a table: labels resolved to names, numbers in the current locale, highlights coloured. */
export function MatrixTable({ view, names }: { view: MatrixView; names: Names }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const tags = new Map<string, HighlightTag[]>();
  for (const h of view.highlights ?? []) {
    const k = `${h.row}:${h.col}`;
    tags.set(k, [...(tags.get(k) ?? []), h.tag]);
  }
  const used = [...new Set((view.highlights ?? []).map((h) => h.tag))];
  const label = (l: MatrixView['rowLabels'][number]) => rich(labelText(l, names, t, lang));
  const cell = (v: number | string | null) => {
    if (v === null) return '—';
    if (typeof v === 'number') return formatNumber(v, lang, shown);
    if (v === '+inf') return '+∞';
    if (v === '-inf') return '−∞';
    return v.includes('.') ? t(v) : t(`scale.${v}`);
  };

  return (
    <figure className="my-3">
      <figcaption className="mb-1.5 text-sm font-medium text-stone-600">{rich(t(view.titleKey, displayParams(view.titleParams, names, t, lang, shown)))}</figcaption>
      <div className="overflow-x-auto rounded-xl border border-stone-200/80 bg-surface">
        <table className="w-full border-collapse text-sm tabular-nums">
          <thead>
            <tr className="bg-stone-50">
              <th className="border-b border-stone-200 px-3 py-2"><span className="sr-only">{t('alt')}</span></th>
              {view.colLabels.map((c, j) => (
                <th key={j} scope="col" className="border-b border-stone-200 px-3 py-2.5 text-center text-xs font-semibold text-stone-600">{label(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.values.map((row, i) => (
              <tr key={i} className="odd:bg-surface even:bg-stone-50/60">
                <th scope="row" className="whitespace-nowrap border-e border-stone-200 px-3 py-1.5 text-start font-medium text-stone-700">{label(view.rowLabels[i]!)}</th>
                {row.map((v, j) => {
                  const hs = tags.get(`${i}:${j}`) ?? [];
                  return (
                    <td key={j} className={`px-3 py-1.5 text-center ${hs.map((h) => `hl-${h}`).join(' ')}`} title={hs.map((h) => t(`tag.${h}`)).join('، ')}>
                      {cell(v)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {used.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-stone-600">
          {used.map((tag) => (
            <span key={tag} className="inline-flex items-center gap-1">
              <span className={`inline-block h-3 w-3 rounded-sm border border-stone-300 hl-${tag}`} />
              {t(`tag.${tag}`)}
            </span>
          ))}
        </div>
      )}
    </figure>
  );
}
