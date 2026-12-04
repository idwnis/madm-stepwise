import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SlidersHorizontal } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { RunResult } from '../../problem/run';
import { shiftWeight, stability, winnersAt } from '../../problem/sensitivity';
import { bySensitivity } from '../../problem/robustness';
import { formatNumber } from '../../i18n';
import { useSettings } from '../settings';
import { Badge, Button, Card, Field, Select, cx } from '../components/ui';

/** Move one criterion's weight and watch the winners; plus the range over which nothing changes. */
export function Sensitivity({ problem, run }: { problem: Problem; run: RunResult }) {
  const { t } = useTranslation();
  const { lang, opts } = useSettings();
  const w0 = run.weights;
  const [j, setJ] = useState(0);
  const [x, setX] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);
  const methods = run.results.filter((r) => r.method !== 'linmap');
  const crit = problem.criteria.map((c) => c.name);
  const jj = Math.min(j, crit.length - 1);
  const value = x ?? w0?.[jj] ?? 0;
  const w = useMemo(() => (w0 ? shiftWeight(w0, jj, value) : null), [w0, jj, value]);
  const winners = useMemo(() => (w ? winnersAt(problem, w, opts) : {}), [problem, w, opts]);
  const base = useMemo(() => (w0 ? winnersAt(problem, w0, opts) : {}), [problem, w0, opts]);
  const table = useMemo(() => (showTable && w0 ? stability(problem, w0, opts) : null), [showTable, problem, w0, opts]);
  if (!w0 || !w || methods.length === 0) return null;
  const pct = (v: number) => formatNumber(v, lang, 2);
  const changed = Object.keys(winners).some((k) => (winners[k] ?? []).join() !== (base[k] ?? []).join());

  return (
    <Card title={<span className="inline-flex items-center gap-2"><SlidersHorizontal size={18} className="text-stone-500" />{t('sens.title')}</span>} className="print:hidden">
      <p className="mb-4 text-sm leading-6 text-stone-600">{t('sens.help')}</p>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-4">
          <Field label={t('sens.criterion')}>
            <Select value={jj} onChange={(e) => { setJ(Number(e.target.value)); setX(null); }}>
              {crit.map((c, k) => <option key={k} value={k}>{c}</option>)}
            </Select>
          </Field>
          <div>
            <div className="mb-1 flex items-center justify-between text-sm">
              <span className="text-stone-600">{t('sens.weightOf', { name: crit[jj] })}</span>
              <span className="font-medium tabular-nums">{pct(value)}</span>
            </div>
            <input type="range" min={0} max={1} step={0.01} value={value} aria-label={t('sens.weightOf', { name: crit[jj] })}
              onChange={(e) => setX(Number(e.target.value))} className="w-full accent-[var(--color-primary)]" dir="ltr" />
            <div className="flex justify-between text-xs text-stone-500" dir="ltr"><span>{pct(0)}</span><span>{pct(1)}</span></div>
            {x !== null && <Button size="sm" variant="ghost" className="mt-1" onClick={() => setX(null)}>{t('sens.reset')}</Button>}
          </div>
          <ul className="space-y-1">
            {crit.map((c, k) => (
              <li key={k} className="grid grid-cols-[minmax(4rem,35%)_1fr_3rem] items-center gap-2 text-xs">
                <span className={cx('truncate', k === jj ? 'font-medium text-stone-900' : 'text-stone-600')}>{c}</span>
                <span className="relative h-2 rounded-full bg-stone-100">
                  <span className={cx('absolute inset-y-0 start-0 rounded-full', k === jj ? 'bg-primary' : 'bg-stone-400')} style={{ width: `${w[k]! * 100}%` }} />
                </span>
                <span className="text-end tabular-nums text-stone-600">{pct(w[k]!)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-medium">{t('sens.winners')}</h3>
          <ul className="space-y-1.5">
            {methods.map((r) => {
              const now = winners[r.method] ?? [];
              const diff = now.join() !== (base[r.method] ?? []).join();
              return (
                <li key={r.method} className={cx('flex items-center justify-between rounded-lg px-3 py-2 text-sm', diff ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-stone-50')}>
                  <span className="font-medium">{t(`method.${r.method}`)}</span>
                  <span className={cx('font-medium', diff ? 'text-amber-900' : 'text-stone-800')}>{now.map((i) => problem.alternatives[i]).join('، ')}</span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-sm">{changed ? <Badge tone="warn">{t('sens.changed')}</Badge> : <Badge tone="good">{t('sens.same')}</Badge>}</p>
        </div>
      </div>

      <div className="mt-5 border-t border-stone-100 pt-4">
        {!table ? (
          <Button size="sm" onClick={() => setShowTable(true)}>{t('sens.compute')}</Button>
        ) : (
          <div>
            <h3 className="mb-1 text-sm font-medium">{t('sens.table')}</h3>
            <p className="mb-3 text-xs leading-5 text-stone-500">{t('sens.tableHelp')} {t('sens.chartHelp')}</p>
            <ul className="space-y-2.5">
              {bySensitivity(table).map((s) => {
                const robust = s.margin === Infinity;
                return (
                  <li key={s.criterion} className="grid grid-cols-[minmax(4rem,25%)_1fr] items-center gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(5rem,22%)_1fr_auto]">
                    <span className="truncate font-medium">{crit[s.criterion]}</span>
                    <span className="relative h-3 rounded-full bg-stone-100" aria-hidden>
                      <span className={cx('absolute inset-y-0 rounded-full', robust ? 'bg-emerald-100' : 'bg-primary-soft ring-1 ring-inset ring-primary/30')} style={{ insetInlineStart: `${s.lo * 100}%`, width: `${(s.hi - s.lo) * 100}%` }} />
                      <span className="absolute -inset-y-0.5 w-0.5 -translate-x-1/2 rounded-full bg-stone-900 rtl:translate-x-1/2" style={{ insetInlineStart: `${s.weight * 100}%` }} />
                    </span>
                    <span className="col-start-2 whitespace-nowrap text-xs tabular-nums text-stone-600 sm:col-start-auto sm:text-end">
                      {robust ? <span className="text-emerald-700">{t('sens.any')}</span> : <>{t('sens.rangeValue', { lo: pct(s.lo), hi: pct(s.hi) })} <span className="text-stone-400">({t('sens.marginValue', { x: pct(s.margin) })})</span></>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
