import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Printer } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { MethodResult, RunResult } from '../../problem/run';
import { monteCarlo, bySensitivity, type MonteCarlo } from '../../problem/robustness';
import { stability, type Stability } from '../../problem/sensitivity';
import { irOf } from '../../engine/weights/repair';
import { displayParams, formatNumber, toLocaleDigits, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { Button } from '../components/ui';
import { Formula } from '../components/Formula';
import { rich } from '../components/RichText';
import type { Issue, Step } from '../../engine/core/types';
import type { ModmResult } from '../../engine/modm/types';
import type { ModmProblem } from '../../problem/modm/model';
import { objLabel, varLabel } from '../modm/ModelPanel';
import { qText } from '../modm/format';
import { useGoalSentences } from '../modm/sentences';

const winnersOf = (r: MethodResult) => r.ranking.order.filter((i) => r.ranking.ranks[i] === 1);

function Section({ no, title, children }: { no: number; title: string; children: ReactNode }) {
  const { lang } = useSettings();
  return (
    <section className="break-inside-avoid border-t border-stone-200 pt-5">
      <h3 className="mb-3 flex items-baseline gap-3 text-base font-medium text-stone-900">
        <span className="min-w-5 text-sm tabular-nums text-primary-strong">{formatNumber(no, lang, 0)}</span>{title}
      </h3>
      <div className="ps-8">{children}</div>
    </section>
  );
}

const th = 'border-b border-stone-200 px-2 py-1.5 text-xs font-medium text-stone-500';
const td = 'border-b border-stone-100 px-2 py-1.5';

/** One document that sums the decision up: problem, weights, rankings, robustness, caveats. */
export function Report({ problem, run, names, onBack }: { problem: Problem; run: RunResult; names: Names; onBack: () => void }) {
  const { t } = useTranslation();
  const { lang, opts, shown, rounded, decimals } = useSettings();
  const [robust, setRobust] = useState<{ mc: MonteCarlo; sens: (Stability & { margin: number })[] } | null>(null);
  const w = run.weights;

  // robustness takes a moment; let the report paint first
  useEffect(() => {
    if (!w || run.results.length === 0) return;
    const id = setTimeout(() => {
      const mc = monteCarlo(problem, w, opts, { samples: 500, spread: 0.25, seed: 1 });
      setRobust({ mc, sens: bySensitivity(stability(problem, w, opts)) });
    }, 30);
    return () => clearTimeout(id);
  }, [problem, w, opts, run.results.length]);

  const num = (x: number) => formatNumber(x, lang, shown);
  const pct = (x: number) => t('pct', { x: formatNumber(x * 100, lang, 0) });
  const alt = (i: number) => names.alternatives[i] ?? '';
  const results = run.results;
  const mean = run.aggregate?.meanRank;
  const sets = results.map((r) => winnersOf(r).join(','));
  const agree = sets.every((s) => s === sets[0]);
  const verdict = results.length === 0 ? [] : agree ? winnersOf(results[0]!) : mean ? mean.ranking.order.filter((i) => mean.ranking.ranks[i] === 1) : [];
  const W = problem.weights;
  const weightName = t(`editor.weights.kind.${W.kind}`);
  const methodNames = problem.methods.map((m) => t(`method.${m}`)).join(t('list.sep'));

  // consistency of every pairwise matrix the student typed
  const inconsistent: string[] = [];
  if ((W.kind === 'ahp' || W.kind === 'leastSquares') && run.criteriaPairwise && run.criteriaPairwise.length > 2 && irOf(run.criteriaPairwise) > 0.1) inconsistent.push(t('report.matrix.criteria'));
  if (problem.methods.some((m) => m === 'ahp' || m === 'anp')) {
    problem.criteria.forEach((c, j) => {
      const pw = problem.altPairwise[j];
      if (pw && pw.length > 2 && irOf(pw) > 0.1) inconsistent.push(c.name);
      problem.altSub[j]?.pairwise.forEach((m, k) => { if (m.length > 2 && irOf(m) > 0.1) inconsistent.push(`${c.name} › ${problem.altSub[j]!.names[k] ?? ''}`); });
    });
  }
  const warnings = run.sections.flatMap((s) => s.issues.filter((i) => i.severity === 'warning'))
    .map((i) => t(i.code, displayParams(i.params, names, t, lang, shown)))
    .filter((x, k, a) => a.indexOf(x) === k);

  // the conclusion, written from the numbers
  const top = robust?.sens[0];
  const keep = robust?.mc.allKeep;
  const conclusion = [
    verdict.length ? t(verdict.length > 1 ? 'report.conclusion.tie' : 'report.conclusion.best', { name: verdict.map(alt).join(t('list.sep')), methods: methodNames, weights: weightName }) : '',
    results.length > 1 ? t(agree ? 'report.conclusion.agree' : 'report.conclusion.split') : '',
    keep !== undefined ? t(keep >= 0.95 ? 'report.conclusion.firm' : keep >= 0.7 ? 'report.conclusion.fair' : 'report.conclusion.weak', { share: pct(keep) }) : '',
    top && top.margin !== Infinity ? t('report.conclusion.sensitive', { crit: names.criteria[top.criterion], lo: num(top.lo), hi: num(top.hi) }) : '',
    inconsistent.length ? t('report.conclusion.inconsistent') : '',
  ].filter(Boolean).join(' ');

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={16} className="rtl:-scale-x-100" />{t('report.back')}</Button>
        <Button size="sm" variant="secondary" className="ms-auto" onClick={() => window.print()}><Printer size={16} />{t('print.button')}</Button>
      </div>

      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-stone-200 bg-surface p-5 shadow-card sm:p-8 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header>
          <p className="text-sm text-stone-500">{t('report.kicker')} · {new Date().toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
          <h2 className="mt-1 text-2xl font-medium leading-tight text-stone-900 sm:text-3xl">
            {verdict.length ? verdict.map(alt).join(t('list.sep')) : '—'}
          </h2>
          <p className="mt-1 text-sm text-stone-600">{t('report.subtitle', { m: formatNumber(problem.alternatives.length, lang, 0), n: formatNumber(problem.criteria.length, lang, 0) })}</p>
          <p className="mt-4 text-[15px] leading-8 text-stone-800">{conclusion}{!robust && w && results.length > 0 && <span className="text-stone-400"> {t('report.computing')}</span>}</p>
        </header>

        <Section no={1} title={t('report.s.problem')}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr>
                  <th className={`${th} text-start`}>{t('alt')}</th>
                  {problem.criteria.map((c, j) => (
                    <th key={j} className={`${th} text-center`}>
                      <span className="block text-stone-800">{c.name}</span>
                      <span className="font-normal">{t(`direction.${c.direction}`)}{c.unit ? ` · ${c.unit}` : ''}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {problem.alternatives.map((a, i) => (
                  <tr key={i}>
                    <th className={`${td} text-start font-medium`}>{a}</th>
                    {problem.criteria.map((c, j) => {
                      const v = problem.values[i]?.[j] ?? '';
                      const used = !(problem.altPairwise[j] || problem.altSub[j]) || problem.methods.some((m) => m !== 'ahp' && m !== 'anp');
                      return <td key={j} className={`${td} text-center`}>{!used ? <span className="text-stone-400">{t('report.pairwiseCell')}</span> : c.kind === 'qualitative' && v ? t(`scale.${v}`) : toLocaleDigits(v, lang)}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>

        {w && (
          <Section no={2} title={t('report.s.weights')}>
            <p className="mb-3 text-sm text-stone-600">{t('report.weightsBy', { kind: weightName })}{W.experts.length > 0 && (W.kind === 'ahp' || W.kind === 'leastSquares') ? ` ${t('report.weightsGroup', { k: formatNumber(W.experts.length + 1, lang, 0) })}` : ''}</p>
            <ul className="space-y-1.5">
              {w.map((x, j) => (
                <li key={j} className="grid grid-cols-[minmax(5rem,30%)_1fr_3.5rem] items-center gap-3 text-sm">
                  <span className="truncate">{names.criteria[j]}</span>
                  <span className="h-2 rounded-full bg-stone-100"><span className="block h-full rounded-full bg-stone-400 print:bg-stone-500" style={{ width: `${(x / Math.max(...w)) * 100}%` }} /></span>
                  <span className="text-end tabular-nums">{num(x)}</span>
                </li>
              ))}
            </ul>
            {W.kind === 'ahp' && run.criteriaPairwise && run.criteriaPairwise.length > 2 && (
              <p className="mt-2 text-xs text-stone-500" dir="auto">IR = {formatNumber(irOf(run.criteriaPairwise), lang, 3)}</p>
            )}
          </Section>
        )}

        {results.length > 0 && (
          <Section no={3} title={t('report.s.ranking')}>
            <p className="mb-3 text-sm text-stone-600">{t('report.rankingHelp', { methods: methodNames, normalization: problem.normalization === 'textbook' ? t('editor.normalization.textbook') : t(`normalization.${problem.normalization}`), rounding: rounded ? t('solution.mode.rounded', { d: formatNumber(decimals, lang, 0) }) : t('solution.mode.precise') })}</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm tabular-nums">
                <thead>
                  <tr>
                    <th className={`${th} text-start`}>{t('alt')}</th>
                    {results.map((r) => <th key={r.method} className={`${th} text-center`}>{t(`method.${r.method}`)}</th>)}
                    {mean && <th className={`${th} text-center`}>{t('agg.meanRank')}</th>}
                  </tr>
                </thead>
                <tbody>
                  {(mean ? mean.ranking.order : results[0]!.ranking.order).map((i) => (
                    <tr key={i}>
                      <th className={`${td} text-start font-medium ${verdict.includes(i) ? 'text-primary-strong' : ''}`}>{alt(i)}</th>
                      {results.map((r) => (
                        <td key={r.method} className={`${td} text-center`}>
                          {formatNumber(r.ranking.ranks[i]!, lang, 0)}
                          <span className="ms-1.5 text-xs text-stone-400">({num(r.ranking.scores[i]!)})</span>
                        </td>
                      ))}
                      {mean && <td className={`${td} text-center font-medium`}>{num(mean.mean[i]!)}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-stone-500">{t('report.rankingNote')}</p>
          </Section>
        )}

        {w && results.length > 0 && (
          <Section no={4} title={t('report.s.robustness')}>
            {!robust ? <p className="text-sm text-stone-400">{t('report.computing')}</p> : (
              <div className="space-y-3 text-sm leading-7 text-stone-800">
                <p>{t('report.mc', { share: pct(robust.mc.allKeep), n: formatNumber(robust.mc.samples, lang, 0) })}</p>
                <ul className="space-y-1">
                  {results.filter((r) => robust.mc.acceptability[r.method]).map((r) => {
                    const a = robust.mc.acceptability[r.method]!;
                    const b = robust.mc.base[r.method] ?? [];
                    return <li key={r.method} className="text-stone-700"><span className="font-medium text-stone-900">{t(`method.${r.method}`)}</span>{t('list.colon')}{t('report.mcMethod', { name: b.map(alt).join(t('list.sep')), share: pct(Math.min(...b.map((i) => a[i]![0]!))) })}</li>;
                  })}
                </ul>
                <p>
                  {robust.sens.every((s) => s.margin === Infinity) ? t('report.sensNone') : t('report.sens', { crit: names.criteria[robust.sens[0]!.criterion], w: num(robust.sens[0]!.weight), lo: num(robust.sens[0]!.lo), hi: num(robust.sens[0]!.hi) })}
                </p>
              </div>
            )}
          </Section>
        )}

        <Section no={w && results.length > 0 ? 5 : 4} title={t('report.s.caveats')}>
          {inconsistent.length === 0 && warnings.length === 0 ? <p className="text-sm text-stone-600">{t('report.noCaveats')}</p> : (
            <ul className="list-disc space-y-1 ps-4 text-sm leading-6 text-stone-700 marker:text-stone-400">
              {inconsistent.length > 0 && <li>{t('report.inconsistent', { list: inconsistent.join(t('list.sep')) })}</li>}
              {warnings.map((x, k) => <li key={k}>{x}</li>)}
            </ul>
          )}
          <p className="mt-3 text-xs leading-5 text-stone-500">{t('report.footer')}</p>
        </Section>
      </article>
    </div>
  );
}

const NO_NAMES: Names = { alternatives: [], criteria: [] };

/** The printed MODM report: the model, the method, the solution in words, and caveats. */
export function ModmReport({ problem, result: r, steps, issues, onBack }: { problem: ModmProblem; result: ModmResult; steps: Step[]; issues: Issue[]; onBack: () => void }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const sentences = useGoalSentences(problem)(r);
  const model = steps.find((s) => s.id === 'model')?.formula;
  const m = problem.method;
  const caveats = [
    ...issues.filter((i) => i.severity !== 'error').map((i) => t(i.code, displayParams(i.params, NO_NAMES, t, lang, shown))),
    ...steps.flatMap((s) => s.notes ?? []).map((n) => t(n.key, displayParams(n.params, NO_NAMES, t, lang, shown))),
  ].filter((x, k, a) => a.indexOf(x) === k);
  const methodName = t(`modm.method.${m.id}`) + (m.id === 'goal' ? ` (${t(m.mode === 'priorityTableau' ? 'modm.ui.gpA' : m.mode === 'sequential' ? 'modm.ui.gpB' : 'modm.ui.gpBoth')})` : '');

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={16} className="rtl:-scale-x-100" />{t('report.back')}</Button>
        <Button size="sm" variant="secondary" className="ms-auto" onClick={() => window.print()}><Printer size={16} />{t('print.button')}</Button>
      </div>
      <article className="mx-auto max-w-3xl space-y-6 rounded-2xl border border-stone-200 bg-surface p-5 shadow-card sm:p-8 print:max-w-none print:border-0 print:p-0 print:shadow-none">
        <header>
          <p className="text-sm text-stone-500">{t('report.kicker')} · {new Date().toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-GB', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
          <h2 className="mt-1 text-2xl font-medium leading-tight text-stone-900 sm:text-3xl">{methodName}</h2>
          <p className="mt-1 text-sm text-stone-600">{t('modm.report.subtitle', { n: formatNumber(problem.variables.length, lang, 0), k: formatNumber(problem.objectives.length, lang, 0), g: formatNumber(problem.goals.length, lang, 0) })}</p>
        </header>
        {model && (
          <Section no={1} title={t('report.s.problem')}>
            <div className="overflow-x-auto" dir="ltr"><Formula latex={model} block /></div>
          </Section>
        )}
        <Section no={model ? 2 : 1} title={t('modm.result.title')}>
          <div className="space-y-2 text-sm leading-7 text-stone-800">
            <p className="flex flex-wrap gap-x-4">{r.x.map((v, j) => <span key={j}><bdi>{varLabel(problem, j)}</bdi> = {qText(v, shown, lang)}</span>)}</p>
            {r.objectives.length > 0 && <p className="flex flex-wrap gap-x-4">{r.objectives.map((v, i) => <span key={i}><bdi>{objLabel(problem, i)}</bdi> = {qText(v, shown, lang)}</span>)}</p>}
            {sentences.length > 0 && <ul className="list-disc space-y-1 ps-4 marker:text-stone-400">{sentences.map((x, i) => <li key={i}>{x.text}</li>)}</ul>}
            {r.agreement && <p>{t('modm.agree.verdict', { verdict: t(r.agreement.same ? 'modm.agree.same' : 'modm.agree.different') })}</p>}
          </div>
        </Section>
        <Section no={model ? 3 : 2} title={t('report.s.caveats')}>
          {caveats.length === 0 ? <p className="text-sm text-stone-600">{t('modm.report.noCaveats')}</p> : (
            <ul className="list-disc space-y-1 ps-4 text-sm leading-6 text-stone-700 marker:text-stone-400">{caveats.map((x, k) => <li key={k}>{rich(x)}</li>)}</ul>
          )}
          <p className="mt-3 text-xs leading-5 text-stone-500">{t('modm.report.footer')}</p>
        </Section>
      </article>
    </div>
  );
}
