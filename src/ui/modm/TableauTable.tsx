/**
 * Simplex tableaux: one table per snapshot (plain LP or multi-priority goal tableau),
 * with the pivot cell, entering column and leaving row highlighted, and a caption in words.
 */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { PrioritySnapshot, TableauSnapshot } from '../../engine/modm/types';
import { addBM, bm, mulBMQ, type BM } from '../../engine/modm/bigm';
import { absQ, isZero, q, sign, type Q } from '../../engine/modm/rational';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { bmText, colLabel, fsi, ltr, NAME_PARAMS, pLabel, qText } from './format';

export type Snapshot = TableauSnapshot | PrioritySnapshot;
const isPriority = (s: Snapshot): s is PrioritySnapshot => 'priorities' in s;

/** A disclosure whose content is only built while it is open (long tableau lists stay light). */
export function Disclosure({ summary, defaultOpen, children }: { summary: ReactNode; defaultOpen: boolean; children: () => ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)} className="group rounded-xl border border-stone-200/80 bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm font-medium text-stone-800">
        <span aria-hidden className="text-stone-400 transition-transform group-open:rotate-90 rtl:-scale-x-100">›</span>
        {summary}
      </summary>
      {open && <div className="px-3 pb-3">{children()}</div>}
    </details>
  );
}

/**
 * Σ wₖ·Pₖ over levels as one formula, e.g. "P₁", "6P₅ + P₆", "P₁ − 2P₂" (a negative weight takes the sign
 * between terms; a weight of ±1 prints bare); `zero` when every weight is 0. `fmt` formats a magnitude.
 */
export function levelSumText(ws: Q[], priorities: number[], fmt: (x: Q) => string, zero: string): string {
  let out = '';
  ws.forEach((w, k) => {
    if (isZero(w)) return;
    const m = absQ(w);
    const term = `${m.n === 1n && m.d === 1n ? '' : fmt(m)}${pLabel(priorities[k]!)}`;
    out += out ? `${sign(w) < 0 ? ' − ' : ' + '}${term}` : `${sign(w) < 0 ? '−' : ''}${term}`;
  });
  return out || zero;
}

const th = 'border-b border-stone-200 px-2.5 py-1.5 text-center text-xs font-semibold text-stone-600 whitespace-nowrap';
const td = 'px-2.5 py-1.5 text-center whitespace-nowrap';

/** One simplex tableau: Cj, CB, basis, b, variable columns, ratios, then Zj and Cj − Zj. */
export function TableauTable({ snap, index, names }: { snap: Snapshot; index: number; names?: string[] }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const Q = (x: Q) => qText(x, shown, lang);
  const B = (x: BM) => bmText(x, shown, lang);
  const col = (j: number) => names?.[j] ?? colLabel(snap.colNames[j]!);
  const pr = isPriority(snap);
  const { entering: e, leaving: l } = snap;
  const pivot = e !== undefined && l !== undefined;

  const levelSum = (ws: Q[]): string => (pr ? levelSumText(ws, snap.priorities, Q, toLocaleDigits('0', lang)) : '');
  const cjCell = (j: number) => (pr ? levelSum(snap.cj.map((r) => r[j]!)) : B(snap.cj[j]!));
  const cbCell = (i: number) => (pr ? levelSum(snap.cb.map((r) => r[i]!)) : B(snap.cb[i]!));
  const hasRatio = !!snap.ratios;

  const cls = (i: number | null, j: number | null) => {
    if (pivot && i === l && j === e) return 'hl-chosen';
    if ((e !== undefined && j === e) || (l !== undefined && i === l)) return 'hl-changed';
    return '';
  };
  const title = (i: number | null, j: number | null) =>
    pivot && i === l && j === e ? t('modm.tableau.pivot') : e !== undefined && j === e ? t('modm.tableau.enteringCol') : l !== undefined && i === l ? t('modm.tableau.leavingRow') : undefined;

  // Zj of the b column: the objective value (LP) or each level's achievement (goal tableau)
  const lpZb = !pr ? snap.b.reduce<BM>((s, b, i) => addBM(s, mulBMQ(snap.cb[i]!, b)), bm(q(0))) : null;

  const bottom: { head?: string; label: string; cells: string[]; b: string; level?: number }[] = pr
    ? [
        ...snap.zj.map((r, k) => ({ head: pLabel(snap.priorities[k]!), label: 'Zj', cells: r.map(Q), b: Q(snap.zb[k]!), level: k })),
        ...snap.cjMinusZj.map((r, k) => ({ head: pLabel(snap.priorities[k]!), label: 'Cj − Zj', cells: r.map(Q), b: '', level: k })),
      ]
    : [
        { label: 'Zj', cells: (snap as TableauSnapshot).zj.map(B), b: B(lpZb!) },
        { label: 'Cj − Zj', cells: (snap as TableauSnapshot).cjMinusZj.map(B), b: '' },
      ];

  return (
    <figure className="my-2">
      {snap.rule && (
        <p className="mb-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
          <strong className="me-1">{t(`modm.tableau.rule.${snap.rule}.title`)}:</strong>{t(`modm.tableau.rule.${snap.rule}`)}
        </p>
      )}
      {snap.notes?.map((n, i) => (
        <p key={`${n.key}-${i}`} className="mb-2 rounded-lg border border-stone-200 bg-stone-50 px-3 py-2 text-sm leading-6 text-stone-700">
          {t(n.key, Object.fromEntries(Object.entries(n.params ?? {}).map(([k, v]) => [k, typeof v === 'number' ? toLocaleDigits(String(v), lang) : NAME_PARAMS.has(k) ? fsi(v) : ltr(v)])))}
        </p>
      ))}
      <figcaption className="mb-1.5 text-sm text-stone-700">
        {pivot
          ? t('modm.tableau.caption', { enter: ltr(col(e)), leave: ltr(col(snap.basis[l]!)), pivot: ltr(Q(snap.body[l]![e]!)) })
          : t('modm.tableau.final')}
        {pr && pivot && snap.enteringLevel !== undefined && <> {t('modm.tableau.byLevel', { level: ltr(pLabel(snap.priorities[snap.enteringLevel]!)) })}</>}
      </figcaption>
      <div className="overflow-x-auto rounded-xl border border-stone-200/80 bg-surface">
        <table className="w-full border-collapse text-sm tabular-nums" aria-label={t('modm.tableau.iteration', { n: toLocaleDigits(String(index + 1), lang) })}>
          <thead>
            <tr className="bg-stone-50">
              <th dir="ltr" scope="col" className={th}>CB</th>
              <th dir="ltr" scope="col" className={th}>{t('modm.tableau.basis')}</th>
              <th dir="ltr" scope="col" className={th}>b</th>
              {snap.colNames.map((_, j) => <th dir="ltr" key={j} scope="col" className={`${th} ${cls(null, j)}`}>{col(j)}</th>)}
              {hasRatio && <th dir="ltr" scope="col" className={th}>{t('modm.tableau.ratio')}</th>}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-stone-200 text-stone-600">
              <td dir="ltr" className={td} />
              <th dir="ltr" scope="row" className={`${td} font-medium`}>Cj</th>
              <td dir="ltr" className={td} />
              {snap.colNames.map((_, j) => <td dir="ltr" key={j} className={td}>{cjCell(j)}</td>)}
              {hasRatio && <td dir="ltr" className={td} />}
            </tr>
            {snap.body.map((row, i) => (
              <tr key={i} className="odd:bg-surface even:bg-stone-50/60">
                <td dir="ltr" className={`${td} ${cls(i, null)}`}>{cbCell(i)}</td>
                <th dir="ltr" scope="row" className={`${td} font-medium text-stone-800 ${cls(i, null)}`}>{col(snap.basis[i]!)}</th>
                <td dir="ltr" className={`${td} ${cls(i, null)}`}>{Q(snap.b[i]!)}</td>
                {row.map((v, j) => <td dir="ltr" key={j} className={`${td} ${cls(i, j)}`} title={title(i, j)}>{Q(v)}</td>)}
                {hasRatio && <td dir="ltr" className={`${td} ${cls(i, null)}`}>{snap.ratios![i] ? Q(snap.ratios![i]!) : '—'}</td>}
              </tr>
            ))}
            {bottom.map((r, k) => (
              <tr key={k} className={k === 0 || (pr && r.label !== bottom[k - 1]!.label) ? 'border-t-2 border-stone-200' : ''}>
                {r.head ? <th dir="ltr" scope="row" className={`${td} font-medium text-stone-700`}>{r.head}</th> : <td dir="ltr" className={td} />}
                <th dir="ltr" scope="row" className={`${td} font-medium text-stone-700`}>{r.label}</th>
                <td dir="ltr" className={td}>{r.b}</td>
                {r.cells.map((v, j) => (
                  <td dir="ltr" key={j} className={`${td} ${r.label !== 'Zj' && e === j && (!pr || r.level === (snap as PrioritySnapshot).enteringLevel) ? 'hl-changed font-semibold' : ''}`}>{v}</td>
                ))}
                {hasRatio && <td dir="ltr" className={td} />}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {pivot && (
        <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-stone-600">
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm border border-stone-300 hl-chosen" />{t('modm.tableau.pivot')}</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-sm border border-stone-300 hl-changed" />{t('modm.tableau.enteringLeaving')}</span>
        </div>
      )}
    </figure>
  );
}

/** Every tableau of a solve as "Iteration n" disclosures; the first and last open unless `initialOpen` says otherwise. */
export function TableauList({ snaps, initialOpen, names }: { snaps: Snapshot[]; initialOpen?: boolean | undefined; names?: string[] }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  return (
    <div className="space-y-2">
      {snaps.map((s, k) => (
        <Disclosure key={k} defaultOpen={initialOpen ?? (k === 0 || k === snaps.length - 1)}
          summary={<>
            {t('modm.tableau.iteration', { n: toLocaleDigits(String(k + 1), lang) })}
            {s.phase && <span className="text-xs font-normal text-stone-500">· {t('modm.tableau.phase', { n: toLocaleDigits(String(s.phase), lang) })}</span>}
            {s.rule && <span className="rounded-full bg-amber-100 px-2 text-xs font-normal text-amber-900">{t(`modm.tableau.rule.${s.rule}.title`)}</span>}
          </>}>
          {() => <TableauTable snap={s} index={k} {...(names ? { names } : {})} />}
        </Disclosure>
      ))}
    </div>
  );
}
