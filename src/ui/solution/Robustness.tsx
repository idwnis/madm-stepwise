import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Shuffle } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { RunResult } from '../../problem/run';
import { monteCarloSteps, rankReversal, type MonteCarlo, type Reversal } from '../../problem/robustness';
import { formatNumber } from '../../i18n';
import { useSettings } from '../settings';
import { Badge, Button, Card, Segmented, Select, cx } from '../components/ui';

const SPREADS = ['0.1', '0.25', '0.5'] as const;
type Spread = (typeof SPREADS)[number];
const SAMPLES = 1000;

/**
 * Robustness of the result: Monte Carlo on all weights at once (rank acceptability) and the
 * rank reversal test (remove one alternative, see whether the others swap places).
 */
export function Robustness({ problem, run }: { problem: Problem; run: RunResult }) {
  const { t } = useTranslation();
  const { lang, opts } = useSettings();
  const [spread, setSpread] = useState<Spread>('0.25');
  const [mc, setMc] = useState<MonteCarlo | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [rev, setRev] = useState<{ tested: number; reversals: Reversal[] } | null>(null);
  const [method, setMethod] = useState<string>('');
  const job = useRef(0);
  const w = run.weights;
  const methods = run.results.filter((r) => r.method !== 'linmap');

  // a new problem or new weights make old results stale
  useEffect(() => { job.current++; setMc(null); setProgress(null); setRev(null); }, [problem, w, opts]);

  if (!w || methods.length === 0) return null;
  const pct = (x: number) => t('pct', { x: formatNumber(x * 100, lang, x > 0 && x < 0.01 ? 1 : 0) });
  const alt = (i: number) => problem.alternatives[i] ?? '';

  const simulate = (s: Spread) => {
    const id = ++job.current;
    const it = monteCarloSteps(problem, w, opts, { samples: SAMPLES, spread: Number(s), seed: 1 });
    setProgress(0);
    const tick = () => {
      if (id !== job.current) return;
      const t0 = performance.now();
      let r = it.next();
      while (!r.done && performance.now() - t0 < 24) r = it.next();
      if (r.done) { setMc(r.value); setProgress(null); } else { setProgress(r.value); setTimeout(tick, 0); }
    };
    setTimeout(tick, 0);
  };
  const chosen = methods.find((r) => r.method === method) ?? methods[0]!;
  const acc = mc?.acceptability[chosen.method];
  const m = problem.alternatives.length;

  return (
    <Card title={<span className="inline-flex items-center gap-2"><Shuffle size={18} className="text-stone-500" />{t('robust.title')}</span>} className="print:break-inside-avoid">
      <p className="mb-4 text-sm leading-6 text-stone-600">{t('robust.help')}</p>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-stone-600" id="robust-spread">{t('robust.spread')}</span>
        <Segmented label={t('robust.spread')} value={spread} size="sm"
          onChange={(s) => { setSpread(s); if (mc || progress !== null) simulate(s); }}
          options={SPREADS.map((s) => ({ value: s, text: t('robust.spreadValue', { x: formatNumber(Number(s) * 100, lang, 0) }) }))} />
        <Button size="sm" variant={mc ? 'ghost' : 'primary'} className="print:hidden" disabled={progress !== null} onClick={() => simulate(spread)}>
          {mc ? t('robust.again') : t('robust.run', { n: formatNumber(SAMPLES, lang, 0) })}
        </Button>
      </div>

      {progress !== null && (
        <div className="mt-4" role="status" aria-live="polite">
          <p className="mb-1 text-xs text-stone-500">{t('robust.running', { p: pct(progress) })}</p>
          <div className="h-1.5 overflow-hidden rounded-full bg-stone-200"><div className="h-full bg-accent transition-[width]" style={{ width: `${progress * 100}%` }} /></div>
        </div>
      )}

      {mc && progress === null && (
        <div className="mt-5 space-y-5">
          <p className="text-[15px] leading-7 text-stone-900">
            {t(mc.allKeep >= 0.95 ? 'robust.verdict.firm' : mc.allKeep >= 0.7 ? 'robust.verdict.fair' : 'robust.verdict.weak', { share: pct(mc.allKeep), n: formatNumber(mc.samples, lang, 0), s: t('robust.spreadValue', { x: formatNumber(mc.spread * 100, lang, 0) }) })}
          </p>

          <div className="grid gap-x-6 gap-y-5 md:grid-cols-2 xl:grid-cols-3">
            {methods.map((r) => {
              const a = mc.acceptability[r.method];
              if (!a) return null;
              const base = mc.base[r.method] ?? [];
              const order = a.map((row, i) => ({ i, first: row[0]! })).sort((x, y) => y.first - x.first);
              return (
                <div key={r.method}>
                  <h3 className="mb-2 text-sm font-medium">{t(`method.${r.method}`)}</h3>
                  <ul className="space-y-1.5">
                    {order.map(({ i, first }) => (
                      <li key={i} className="grid grid-cols-[minmax(3.5rem,30%)_1fr_3rem] items-center gap-2 text-sm">
                        <span className={cx('truncate', base.includes(i) ? 'font-medium text-stone-900' : 'text-stone-600')}>{alt(i)}</span>
                        <span className="h-2 rounded-full bg-stone-100">
                          <span className={cx('block h-full rounded-full', base.includes(i) ? 'bg-accent' : 'bg-stone-300')} style={{ width: `${first * 100}%` }} />
                        </span>
                        <span className="text-end tabular-nums text-stone-700">{pct(first)}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-1.5 text-xs text-stone-500">{t('robust.firstShare')}</p>
                </div>
              );
            })}
          </div>

          {acc && (
            <div className="border-t border-stone-100 pt-4">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <h3 className="me-auto text-sm font-medium">{t('robust.matrix')}</h3>
                {methods.length > 1 && (
                  <Select aria-label={t('robust.method')} value={chosen.method} onChange={(e) => setMethod(e.target.value)} className="!h-8 !w-auto text-sm">
                    {methods.map((r) => <option key={r.method} value={r.method}>{t(`method.${r.method}`)}</option>)}
                  </Select>
                )}
              </div>
              <p className="mb-2 text-xs leading-5 text-stone-500">{t('robust.matrixHelp')}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm tabular-nums">
                  <thead>
                    <tr className="text-xs text-stone-500">
                      <th className="py-1 text-start font-medium">{t('alt')}</th>
                      {Array.from({ length: m }, (_, r) => <th key={r} className="px-1 py-1 text-center font-medium">{t('robust.rank', { r: formatNumber(r + 1, lang, 0) })}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {acc.map((row, i) => (
                      <tr key={i} className="border-t border-stone-100">
                        <td className="py-1.5 pe-2 font-medium">{alt(i)}</td>
                        {row.map((x, r) => (
                          <td key={r} className="p-0.5 text-center">
                            <span className={cx('block rounded-md px-1 py-1', x >= 0.5 ? 'text-white' : x > 0 ? 'text-stone-800' : 'text-stone-300')}
                              style={x > 0 ? { backgroundColor: `color-mix(in oklab, var(--color-accent) ${Math.round(10 + x * 90)}%, white)` } : undefined}>
                              {x > 0 ? pct(x) : '–'}
                            </span>
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="mt-5 border-t border-stone-100 pt-4">
        <h3 className="mb-1 text-sm font-medium">{t('robust.reversal')}</h3>
        <p className="mb-3 text-xs leading-5 text-stone-500">{t('robust.reversalHelp')}</p>
        {!rev ? (
          <Button size="sm" className="print:hidden" disabled={m < 3} onClick={() => setRev(rankReversal(problem, opts))}>{t('robust.reversalRun')}</Button>
        ) : rev.reversals.length === 0 ? (
          <Badge tone="good">{t('robust.reversalNone', { n: formatNumber(rev.tested, lang, 0) })}</Badge>
        ) : (
          <ul className="space-y-1.5">
            {rev.reversals.map((x, k) => (
              <li key={k} className="rounded-lg bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-950 ring-1 ring-amber-200">
                <span className="font-medium">{t(`method.${x.method}`)}</span>
                {': '}
                {t('robust.reversalItem', { removed: alt(x.removed), pairs: x.pairs.map(([a, b]) => t('robust.pair', { a: alt(b), b: alt(a) })).join(t('list.sep')) })}
              </li>
            ))}
          </ul>
        )}
        {m < 3 && <p className="mt-2 text-xs text-stone-500">{t('robust.reversalFew')}</p>}
      </div>
    </Card>
  );
}
