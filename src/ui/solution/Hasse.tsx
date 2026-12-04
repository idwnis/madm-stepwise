import { useTranslation } from 'react-i18next';
import type { PosetValue } from '../../engine/aggregate/aggregate';
import { useSettings } from '../settings';

/**
 * Hasse diagram of the merged partial order (T §1-10, p.77): one row per level, a line from each
 * alternative to the ones it directly dominates. Alternatives on one row are incomparable.
 */
export function Hasse({ poset, names }: { poset: PosetValue; names: string[] }) {
  const { t } = useTranslation();
  const { dir } = useSettings();
  const levels = Math.max(...poset.level) + 1;
  const rows = Array.from({ length: levels }, (_, l) => poset.level.flatMap((v, i) => (v === l ? [i] : [])));
  const W = 560, rowH = 84, nodeH = 34, top = 12;
  const pos = new Map<number, { x: number; y: number }>();
  rows.forEach((row, l) => row.forEach((alt, k) => {
    const frac = (k + 1) / (row.length + 1);
    pos.set(alt, { x: dir === 'rtl' ? W * (1 - frac) : W * frac, y: top + l * rowH + nodeH / 2 });
  }));
  const height = top * 2 + (levels - 1) * rowH + nodeH;
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${height}`} className="h-auto w-full max-w-xl" role="img" aria-label={t('agg.hasse')}>
        {poset.edges.map(([a, b]) => {
          const p = pos.get(a)!, q = pos.get(b)!;
          return <line key={`${a}-${b}`} x1={p.x} y1={p.y + nodeH / 2} x2={q.x} y2={q.y - nodeH / 2} stroke="var(--color-stone-400)" strokeWidth={2} />;
        })}
        {[...pos.entries()].map(([alt, p]) => {
          const name = names[alt] ?? `A${alt + 1}`;
          const w = Math.min(180, Math.max(64, name.length * 9 + 28));
          const top1 = poset.level[alt] === 0;
          return (
            <g key={alt}>
              <rect x={p.x - w / 2} y={p.y - nodeH / 2} width={w} height={nodeH} rx={10}
                fill={top1 ? 'var(--color-primary)' : 'var(--color-surface)'} stroke={top1 ? 'var(--color-primary)' : 'var(--color-stone-300)'} strokeWidth={1.5} />
              <text x={p.x} y={p.y} dominantBaseline="central" textAnchor="middle" fontSize={14} fontWeight={600}
                fill={top1 ? 'var(--color-primary-foreground)' : 'var(--color-stone-800)'} style={{ fontFamily: 'inherit' }}>{name}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="mt-1 text-xs leading-5 text-stone-500">{t('agg.hasse.help')}</figcaption>
    </figure>
  );
}
