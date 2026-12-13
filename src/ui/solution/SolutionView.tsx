import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ChevronsDownUp, ChevronsUpDown, FileText, Lightbulb, Printer, Trophy } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { MethodResult, RunResult } from '../../problem/run';
import { displayParams, formatNumber, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { StepCard } from '../components/StepCard';
import { IssueList } from '../components/IssueList';
import { Badge, Button, Card, Select, cx } from '../components/ui';
import { ScoreChart } from './ScoreChart';
import { Hasse } from './Hasse';
import { Sensitivity } from './Sensitivity';
import { Robustness } from './Robustness';
import { Report } from './Report';
import { rich } from '../components/RichText';

import { issueTab, type TabId } from './issueTab';

const winnersOf = (r: MethodResult) => r.ranking.order.filter((i) => r.ranking.ranks[i] === 1);

function Conclusion({ r, names }: { r: MethodResult; names: Names }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const top = winnersOf(r);
  const params = { name: top.map((i) => names.alternatives[i]).join('، '), score: formatNumber(r.ranking.scores[top[0]!]!, lang, shown) };
  return <p className="text-[15px] leading-7 text-stone-800">{t(top.length > 1 ? 'conclusion.tie' : `conclusion.${r.method}`, params)}</p>;
}

function ResultSummary({ run, names, onReport }: { run: RunResult; names: Names; onReport?: (() => void) | undefined }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  if (run.results.length === 0) return null;
  const sets = run.results.map((r) => winnersOf(r).join(','));
  const agree = sets.every((s) => s === sets[0]);
  const many = run.results.length > 1;
  // the verdict: the common winner, or the mean-rank winner when the methods disagree
  const mean = run.aggregate?.meanRank.ranking;
  const verdict = agree ? winnersOf(run.results[0]!) : mean ? mean.order.filter((i) => mean.ranks[i] === 1) : [];
  const share = (i: number) => run.results.filter((r) => winnersOf(r).includes(i)).length;
  const n = (x: number) => formatNumber(x, lang, 0);
  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <Trophy size={20} className="mt-1 shrink-0 text-saffron" aria-hidden />
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-medium text-oxblood">{t(verdict.length > 1 ? 'solution.verdict.tie' : 'solution.best')}</h2>
          <p className="mt-1 text-2xl font-medium leading-tight text-stone-900 sm:text-3xl">{verdict.map((i) => names.alternatives[i]).join('، ') || '—'}</p>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            {!many ? t('solution.verdict.one', { method: t(`method.${run.results[0]!.method}`) })
              : agree ? t('solution.verdict.all', { count: n(run.results.length) })
              : t('solution.verdict.split', { count: n(share(verdict[0] ?? -1)), total: n(run.results.length) })}
          </p>
        </div>
        {onReport && <Button size="sm" variant="secondary" className="print:hidden" onClick={onReport}><FileText size={16} />{t('report.open')}</Button>}
      </div>
      <div className={cx('mt-5 grid gap-x-8 gap-y-6 border-t border-stone-100 pt-5', many && 'md:grid-cols-2', run.results.length >= 3 && 'xl:grid-cols-3')}>
        {run.results.map((r) => (
          <div key={r.method} className="min-w-0 space-y-2">
            {many && <h3 className="text-sm font-medium text-stone-900">{t(`method.${r.method}`)}</h3>}
            <Conclusion r={r} names={names} />
            <ScoreChart ranking={r.ranking} names={names.alternatives} better={r.method === 'linmap' ? 'lower' : 'higher'} label={`${t(`method.${r.method}`)} · ${t(r.scoreKey)}`} />
          </div>
        ))}
      </div>
    </Card>
  );
}

/** Only on paper: the problem as entered and the pipeline, so a printed solution stands on its own. */
function PrintHeader({ problem }: { problem: Problem }) {
  const { t } = useTranslation();
  const { rounded, decimals, lang } = useSettings();
  const W = problem.weights;
  return (
    <div className="hidden space-y-3 print:block">
      <h2 className="text-lg font-medium">{t('print.data')}</h2>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="border border-stone-300 px-2 py-1"><span className="sr-only">{t('alt')}</span></th>
            {problem.criteria.map((c, j) => (
              <th key={j} className="border border-stone-300 px-2 py-1 font-medium">{c.name}<div className="text-xs font-normal">{t(`direction.${c.direction}`)}{c.unit ? ` · ${c.unit}` : ''}</div></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {problem.alternatives.map((a, i) => (
            <tr key={i}>
              <th className="border border-stone-300 px-2 py-1 text-start font-medium">{a}</th>
              {problem.criteria.map((c, j) => {
                const v = problem.values[i]?.[j] ?? '';
                return <td key={j} className="border border-stone-300 px-2 py-1 text-center tabular-nums">{c.kind === 'qualitative' && v ? t(`scale.${v}`) : v}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-sm">
        {t('print.pipeline', {
          weights: t(`editor.weights.kind.${W.kind}`),
          methods: problem.methods.map((m) => t(`method.${m}`)).join('، ') || '—',
          normalization: problem.normalization === 'textbook' ? t('editor.normalization.textbook') : t(`normalization.${problem.normalization}`),
          rounding: rounded ? t('solution.mode.rounded', { d: formatNumber(decimals, lang, 0) }) : t('solution.mode.precise'),
        })}
      </p>
    </div>
  );
}

function CombinedRanking({ run, names }: { run: RunResult; names: Names }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const a = run.aggregate;
  if (!a) return null;
  const rows = names.alternatives.map((name, i) => ({ name, i }));
  const order = [...rows].sort((x, y) => a.poset.level[x.i]! - a.poset.level[y.i]! || a.meanRank.mean[x.i]! - a.meanRank.mean[y.i]!);
  const num = (x: number) => formatNumber(x, lang, shown);
  return (
    <Card title={t('solution.combined')}>
      <p className="mb-3 text-sm text-stone-600">{t('solution.combined.help')}</p>
      <div className="grid gap-5 md:grid-cols-2">
        <div className="overflow-x-auto">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="text-xs text-stone-500">
                <th className="py-1 text-start font-medium">{t('alt')}</th>
                <th className="py-1 text-center font-medium">{t('agg.meanRank')}</th>
                <th className="py-1 text-center font-medium">{t('agg.borda')}</th>
                <th className="py-1 text-center font-medium">{t('agg.copeland')}</th>
              </tr>
            </thead>
            <tbody>
              {order.map(({ name, i }) => (
                <tr key={i} className="border-t border-stone-100">
                  <td className="py-1.5 font-medium">{name}</td>
                  <td className="py-1.5 text-center">{num(a.meanRank.mean[i]!)}</td>
                  <td className="py-1.5 text-center">{num(a.borda.C[i]!)}</td>
                  <td className="py-1.5 text-center">{num(a.copeland.score[i]!)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Hasse poset={a.poset} names={names.alternatives} />
      </div>
    </Card>
  );
}

function RoundingChip() {
  const { t } = useTranslation();
  const { rounded, setRounded, decimals, lang } = useSettings();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-surface px-3 py-2 text-sm text-stone-700">
      <span className="me-auto">{rounded ? t('solution.mode.rounded', { d: formatNumber(decimals, lang, 0) }) : t('solution.mode.precise')}</span>
      <Button size="sm" variant="secondary" onClick={() => setRounded(!rounded)}>
        {t('solution.mode.switch')}: {rounded ? t('app.rounding.precise') : t('app.rounding.rounded')}
      </Button>
    </div>
  );
}

export function SolutionView({ problem, run, onGoTo }: { problem: Problem; run: RunResult; onGoTo: (tab: TabId) => void }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const [mode, setMode] = useState<{ open?: boolean; v: number }>({ v: 0 });
  const [report, setReport] = useState(false);
  const names: Names = { alternatives: problem.alternatives, criteria: problem.criteria.map((c) => c.name), sub: problem.criteria.map((_, j) => problem.altSub[j]?.names ?? []) };
  let stepNo = 0;

  // every hook runs before the early returns below, so the hook order never changes between renders
  // Printing (button or Cmd/Ctrl+P): open every step and every "idea" panel first.
  useEffect(() => {
    const open = () => {
      flushSync(() => setMode((m) => ({ open: true, v: m.v + 1 })));
      document.querySelectorAll('details').forEach((d) => { d.open = true; });
    };
    addEventListener('beforeprint', open);
    return () => removeEventListener('beforeprint', open);
  }, []);

  if (run.inputIssues.length) {
    return (
      <Card className="border-rose-200" title={<span className="inline-flex items-center gap-2 text-rose-800"><AlertCircle size={18} />{t('solution.blocked')}</span>}>
        <ul className="space-y-2">
          {run.inputIssues.map((i, k) => (
            <li key={k} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="me-auto">{t(i.code, displayParams(i.params, names, t, lang, shown))}</span>
              <Button size="sm" onClick={() => onGoTo(issueTab(i.code))}>{t(`editor.tab.${issueTab(i.code)}`)}</Button>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  const jump = (k: number) => document.getElementById(`sec-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  if (report) return <Report problem={problem} run={run} names={names} onBack={() => { setReport(false); scrollTo({ top: 0 }); }} />;

  return (
    <div className="space-y-5">
      <PrintHeader problem={problem} />
      <ResultSummary run={run} names={names} onReport={run.results.length ? () => { setReport(true); scrollTo({ top: 0 }); } : undefined} />
      <CombinedRanking run={run} names={names} />
      <Sensitivity problem={problem} run={run} />
      <Robustness problem={problem} run={run} />
      <div className="print:hidden"><RoundingChip /></div>

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6">
        <nav aria-label={t('solution.contents')} className="hidden lg:block print:!hidden">
          <div className="sticky top-16 space-y-1">
            <h2 className="mb-2 text-xs font-medium text-stone-500">{t('solution.contents')}</h2>
            {run.sections.map((sec, k) => (
              <button key={k} type="button" onClick={() => jump(k)}
                className="block w-full rounded-lg px-2 py-1.5 text-start text-sm text-stone-700 hover:bg-surface hover:text-primary">
                {t(sec.titleKey)}{sec.failed && <span className="ms-1 text-rose-600">•</span>}
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="me-auto text-lg font-medium">{t('solution.steps')}</h2>
            <Button size="sm" variant="secondary" className="print:hidden" onClick={() => window.print()}><Printer size={16} />{t('print.button')}</Button>
            <Select aria-label={t('solution.jump')} value="" className="!h-8 !w-auto text-sm lg:hidden" onChange={(e) => jump(Number(e.target.value))}>
              <option value="" disabled>{t('solution.jump')}</option>
              {run.sections.map((sec, k) => <option key={k} value={k}>{t(sec.titleKey)}</option>)}
            </Select>
            <Button size="sm" variant="ghost" className="print:hidden" onClick={() => setMode((m) => ({ open: true, v: m.v + 1 }))}><ChevronsUpDown size={16} /><span className="hidden sm:inline">{t('solution.expandAll')}</span></Button>
            <Button size="sm" variant="ghost" className="print:hidden" onClick={() => setMode((m) => ({ open: false, v: m.v + 1 }))}><ChevronsDownUp size={16} /><span className="hidden sm:inline">{t('solution.collapseAll')}</span></Button>
          </div>
          {run.sections.map((sec, k) => (
            <section key={`${k}-${mode.v}`} id={`sec-${k}`} className="scroll-mt-16 space-y-3">
              <h3 className="flex items-center gap-2.5 text-base font-semibold text-oxblood">
                <span className="size-[7px] shrink-0 rotate-45 bg-saffron" aria-hidden />{t(sec.titleKey)}
                {sec.failed && <Badge tone="bad">{t('issue.error')}</Badge>}
              </h3>
              <details className="group rounded-xl border border-stone-200 bg-surface px-3 py-2 text-sm">
                <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-stone-800">
                  <Lightbulb size={16} className="text-primary" />{t('why.title')}
                  <span className="ms-auto text-xs text-stone-500 group-open:hidden">{t('step.expand')}</span>
                </summary>
                <p className="mt-2 leading-7 text-stone-800">{rich(t(`why.${sec.titleKey}`))}</p>
              </details>
              <IssueList issues={sec.issues} names={names} />
              {sec.steps.map((s) => { stepNo += 1; return <StepCard key={s.id} step={s} number={String(stepNo)} names={names} {...(mode.open !== undefined ? { initialOpen: mode.open } : {})} />; })}
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
