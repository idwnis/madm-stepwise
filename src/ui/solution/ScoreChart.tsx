import { useTranslation } from 'react-i18next';
import type { Ranking } from '../../engine/core/ranking';
import { formatNumber, toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { cx } from '../components/ui';
import { rich } from '../components/RichText';

/**
 * Horizontal bar chart of one method's scores (single series → one hue, winner in the strong step).
 * Rows are sorted best first; bars start at a zero baseline so negative scores (ELECTRE net) read correctly.
 * Every bar carries its value, and the ranking table in the steps is the table view.
 */
export function ScoreChart({ ranking, names, better, label }: { ranking: Ranking; names: string[]; better: 'higher' | 'lower'; label: string }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const s = ranking.scores;
  const lo = Math.min(0, ...s), hi = Math.max(0, ...s);
  const span = hi - lo || 1;
  const zero = ((0 - lo) / span) * 100;
  return (
    <figure aria-label={label}>
      <ol className="space-y-1.5">
        {ranking.order.map((i) => {
          const x = s[i]!;
          const start = Math.min(zero, ((x - lo) / span) * 100);
          const width = Math.max(Math.abs(x) / span * 100, 0.6);
          const top = ranking.ranks[i] === 1;
          const text = `${names[i]}: ${formatNumber(x, lang, shown)} · ${t('chart.rank', { rank: toLocaleDigits(String(ranking.ranks[i]), lang) })}`;
          return (
            <li key={i} title={text} className="group grid grid-cols-[minmax(4.5rem,30%)_1fr_auto] items-center gap-2 rounded-md px-1 py-0.5 hover:bg-stone-50">
              <span className={cx('truncate text-sm', top ? 'font-semibold text-stone-900' : 'text-stone-700')}>{names[i]}</span>
              <span className="relative h-3.5">
                <span className="absolute inset-y-0 w-px bg-stone-300" style={{ insetInlineStart: `${zero}%` }} />
                <span className={cx('absolute inset-y-0 transition-[width,inset-inline-start] duration-300',
                  x >= 0 ? 'rounded-e-[4px]' : 'rounded-s-[4px]',
                  top ? 'bg-accent' : 'bg-accent/35 group-hover:bg-accent/55')}
                  style={{ insetInlineStart: `${start}%`, width: `${width}%` }} />
              </span>
              <span className={cx('min-w-12 text-end text-sm tabular-nums', top ? 'font-semibold text-stone-900' : 'text-stone-600')}>{formatNumber(x, lang, shown)}</span>
            </li>
          );
        })}
      </ol>
      <figcaption className="mt-1.5 text-xs text-stone-500">{rich(label)} · {better === 'higher' ? t('chart.higherBetter') : t('chart.lowerBetter')}</figcaption>
    </figure>
  );
}
