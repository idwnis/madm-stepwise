import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ChevronDown, ChevronsDownUp, ChevronsUpDown, FileText, Lightbulb, Printer, Trophy } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { MethodResult, RunResult } from '../../problem/run';
import type { Step } from '../../engine/core/types';
import { displayParams, formatNumber, toLocaleDigits, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { useRangeText } from '../editor/ranges';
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
  const range = useRangeText();
  const W = problem.weights;
  return (
    <div className="hidden space-y-3 print:block">
      <h2 className="text-lg font-medium">{t('print.data')}</h2>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            <th className="border border-stone-300 px-2 py-1"><span className="sr-only">{t('alt')}</span></th>
            {problem.criteria.map((c, j) => (
              <th key={j} className="border border-stone-300 px-2 py-1 font-medium">{c.name}<div className="text-xs font-normal">{t(`direction.${c.direction}`)}{c.unit ? ` · ${c.unit}` : ''}{c.range ? ` · ${range.text(c.range)}` : ''}</div></th>
            ))}
          </tr>
        </thead>
        <tbody>
          {problem.alternatives.map((a, i) => (
            <tr key={i}>
              <th className="border border-stone-300 px-2 py-1 text-start font-medium">{a}</th>
              {problem.criteria.map((c, j) => {
                const v = problem.values[i]?.[j] ?? '';
                return <td key={j} className="border border-stone-300 px-2 py-1 text-center tabular-nums">{c.kind === 'qualitative' && !c.range && v ? t(`scale.${v}`) : v}</td>;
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
  // each method's section starts closed, so the page opens on the answer instead of ~20 screens of steps
  const [openSecs, setOpenSecs] = useState<ReadonlySet<number>>(() => new Set());
  const [current, setCurrent] = useState(0);
  // the step being read, as "section-step" (null when only a section header is in view)
  const [currentStep, setCurrentStep] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const names: Names = { alternatives: problem.alternatives, criteria: problem.criteria.map((c) => c.name), sub: problem.criteria.map((_, j) => problem.altSub[j]?.names ?? []) };
  // step numbers run on through closed sections, so they stay the same however many are open
  const firstNo = run.sections.reduce<number[]>((acc, sec, k) => [...acc, k === 0 ? 0 : acc[k - 1]! + run.sections[k - 1]!.steps.length], []);
  const sectionCount = run.sections.length;

  // every hook runs before the early returns below, so the hook order never changes between renders
  // Printing (button or Cmd/Ctrl+P): open every step and every "idea" panel first.
  useEffect(() => {
    const open = () => {
      flushSync(() => { setOpenSecs(new Set(Array.from({ length: sectionCount }, (_, k) => k))); setMode((m) => ({ open: true, v: m.v + 1 })); });
      document.querySelectorAll('details').forEach((d) => { d.open = true; });
    };
    addEventListener('beforeprint', open);
    return () => removeEventListener('beforeprint', open);
  }, [sectionCount]);

  // the contents list marks the section and the step being read: the last ones whose top has passed a
  // reading line just under the sticky tabs (the usual scroll-spy rule)
  useEffect(() => {
    const LINE = 120;
    const spy = () => {
      const els = [...document.querySelectorAll<HTMLElement>('[data-toc]')];
      const passed = (el: HTMLElement) => el.getBoundingClientRect().top <= LINE;
      const secs = els.filter((el) => !el.dataset.toc!.includes('-'));
      if (!secs.length) return;
      const sec = [...secs].reverse().find(passed) ?? secs[0]!;
      const k = sec.dataset.toc!;
      const step = els.filter((el) => el.dataset.toc!.startsWith(`${k}-`)).reverse().find(passed);
      setCurrent(Number(k));
      setCurrentStep(step ? step.dataset.toc! : null);
    };
    // a few dozen rectangle reads: cheap enough to run on every scroll event
    spy();
    addEventListener('scroll', spy, { passive: true });
    return () => removeEventListener('scroll', spy);
  }, [sectionCount, run, report, openSecs, mode.v]);

  // keep the marked entry in sight inside the (scrolling) contents list, without moving the page
  useEffect(() => {
    const nav = navRef.current;
    const el = nav?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!nav || !el) return;
    const top = el.offsetTop - nav.offsetTop, bottom = top + el.offsetHeight;
    if (top < nav.scrollTop + 24) nav.scrollTop = Math.max(0, top - 24);
    else if (bottom > nav.scrollTop + nav.clientHeight - 24) nav.scrollTop = bottom - nav.clientHeight + 24;
  }, [current, currentStep]);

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

  const toggle = (k: number, open?: boolean) => setOpenSecs((s) => {
    const next = new Set(s);
    if (open ?? !next.has(k)) next.add(k); else next.delete(k);
    return next;
  });
  // jumping opens the section first, then scrolls once it has rendered
  const jump = (k: number) => {
    flushSync(() => toggle(k, true));
    setCurrent(k);
    document.getElementById(`sec-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const jumpStep = (k: number, i: number) => {
    flushSync(() => toggle(k, true));
    setCurrent(k);
    setCurrentStep(`${k}-${i}`);
    document.getElementById(`step-${k}-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const stepTitle = (st: Step) => t(st.titleKey, displayParams(st.explanation.params, names, t, lang, shown));
  // a menu option takes plain text: p_{ij} → pij
  const plain = (x: string) => x.replace(/_\{?([A-Za-z0-9]{1,3})\}?/g, '$1');
  const all = (open: boolean) => {
    setOpenSecs(open ? new Set(run.sections.map((_, k) => k)) : new Set());
    setMode((m) => ({ open, v: m.v + 1 }));
  };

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
          <div ref={navRef} className="sticky top-16 max-h-[calc(100vh-5rem)] space-y-1 overflow-y-auto overscroll-contain pb-4 pe-1">
            <h2 className="mb-2 text-xs font-medium text-stone-500">{t('solution.contents')}</h2>
            {run.sections.map((sec, k) => (
              <div key={k}>
                <button type="button" onClick={() => jump(k)} aria-current={current === k && currentStep === null ? 'location' : undefined}
                  className={cx('block w-full rounded-lg border-s-2 px-2 py-1.5 text-start text-sm transition-colors hover:bg-surface hover:text-primary',
                    current === k ? 'border-primary bg-surface font-medium text-stone-900' : 'border-transparent text-stone-700')}>
                  {t(sec.titleKey)}{sec.failed && <span className="ms-1 text-rose-600">•</span>}
                </button>
                {/* only an open method lists its steps: a closed one stays a single line */}
                {openSecs.has(k) && sec.steps.length > 0 && (
                  <ol className="mb-1.5 mt-0.5 space-y-px ps-2">
                    {sec.steps.map((st, i) => {
                      const on = currentStep === `${k}-${i}`;
                      return (
                        <li key={st.id}>
                          <button type="button" onClick={() => jumpStep(k, i)} aria-current={on ? 'location' : undefined}
                            className={cx('flex w-full items-baseline gap-1.5 rounded-md px-2 py-1 text-start text-xs leading-5 transition-colors hover:bg-surface hover:text-primary',
                              on ? 'bg-surface font-medium text-primary' : 'text-stone-500')}>
                            <span className="shrink-0 tabular-nums">{toLocaleDigits(String(firstNo[k]! + i + 1), lang)}</span>
                            <span className="min-w-0">{rich(stepTitle(st))}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                )}
              </div>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="me-auto text-lg font-medium">{t('solution.steps')}</h2>
            <Button size="sm" variant="secondary" className="print:hidden" onClick={() => window.print()}><Printer size={16} />{t('print.button')}</Button>
            <Select aria-label={t('solution.jump')} value="" className="!h-8 !w-auto max-w-[14rem] text-sm lg:hidden"
              onChange={(e) => { const [k, i] = e.target.value.split('-').map(Number); if (i === undefined) jump(k!); else jumpStep(k!, i); }}>
              <option value="" disabled>{t('solution.jump')}</option>
              {run.sections.map((sec, k) => [
                <option key={k} value={String(k)}>{t(sec.titleKey)}</option>,
                ...(openSecs.has(k) ? sec.steps : []).map((st, i) => <option key={`${k}-${i}`} value={`${k}-${i}`}>{`\u00a0\u00a0\u00a0${toLocaleDigits(String(firstNo[k]! + i + 1), lang)}. ${plain(stepTitle(st))}`}</option>),
              ])}
            </Select>
            <Button size="sm" variant="ghost" className="print:hidden" onClick={() => all(true)}><ChevronsUpDown size={16} /><span className="hidden sm:inline">{t('solution.expandAll')}</span></Button>
            <Button size="sm" variant="ghost" className="print:hidden" onClick={() => all(false)}><ChevronsDownUp size={16} /><span className="hidden sm:inline">{t('solution.collapseAll')}</span></Button>
          </div>
          <p className="text-sm text-stone-600 print:hidden">{t('solution.section.help')}</p>
          {run.sections.map((sec, k) => {
            const open = openSecs.has(k);
            const bodyId = `sec-body-${k}`;
            return (
              <section key={`${k}-${mode.v}`} id={`sec-${k}`} data-toc={k} className="scroll-mt-16 space-y-3">
                <h3 className="text-base font-semibold text-oxblood">
                  <button type="button" onClick={() => toggle(k)} aria-expanded={open} aria-controls={bodyId}
                    className={cx('flex w-full items-center gap-2.5 rounded-xl text-start transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                      !open && 'border border-stone-200 bg-surface px-4 py-3 hover:border-stone-300')}>
                    <span className="size-[7px] shrink-0 rotate-45 bg-saffron" aria-hidden />
                    <span className="min-w-0">{t(sec.titleKey)}</span>
                    {sec.failed && <Badge tone="bad">{t('issue.error')}</Badge>}
                    <span className="ms-auto flex shrink-0 items-center gap-2 text-xs font-normal text-stone-500 print:hidden">
                      <span className="hidden sm:inline">{t('solution.section.count', { count: toLocaleDigits(String(sec.steps.length), lang) as unknown as number })}</span>
                      <span className="text-primary">{open ? t('solution.section.hide') : t('solution.section.show')}</span>
                      <ChevronDown size={16} className={cx('text-primary transition-transform', open && 'rotate-180')} aria-hidden />
                    </span>
                  </button>
                </h3>
                {open && (
                  <div id={bodyId} className="space-y-3">
                    <details className="group rounded-xl border border-stone-200 bg-surface px-3 py-2 text-sm">
                      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-stone-800">
                        <Lightbulb size={16} className="text-primary" />{t('why.title')}
                        <span className="ms-auto text-xs text-stone-500 group-open:hidden">{t('step.expand')}</span>
                      </summary>
                      <p className="mt-2 leading-7 text-stone-800">{rich(t(`why.${sec.titleKey}`))}</p>
                    </details>
                    <IssueList issues={sec.issues} names={names} />
                    {sec.steps.map((s, i) => (
                      <div key={s.id} id={`step-${k}-${i}`} data-toc={`${k}-${i}`} className="scroll-mt-20">
                        <StepCard step={s} number={String(firstNo[k]! + i + 1)} names={names} {...(mode.open !== undefined ? { initialOpen: mode.open } : {})} />
                      </div>
                    ))}
                  </div>
                )}
                {!open && sec.issues.length > 0 && <IssueList issues={sec.issues} names={names} />}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
