import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ChevronsDownUp, ChevronsUpDown, Lightbulb, Trophy } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { MethodResult, RunResult } from '../../problem/run';
import { displayParams, formatNumber, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { StepCard } from '../components/StepCard';
import { IssueList } from '../components/IssueList';
import { Badge, Button, Card, Select, cx } from '../components/ui';
import { ScoreChart } from './ScoreChart';
import { rich } from '../components/RichText';

export type TabId = 'data' | 'weights' | 'methods' | 'solution';

/** Which tab an input issue belongs to, so the student can jump to it. */
export function issueTab(code: string): TabId {
  if (code.startsWith('editor.weight') || code.startsWith('editor.lambda') || code.startsWith('linmap.')) return 'weights';
  return 'data';
}

const winnersOf = (r: MethodResult) => r.ranking.order.filter((i) => r.ranking.ranks[i] === 1);

function Conclusion({ r, names }: { r: MethodResult; names: Names }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const top = winnersOf(r);
  const params = { name: top.map((i) => names.alternatives[i]).join('، '), score: formatNumber(r.ranking.scores[top[0]!]!, lang, shown) };
  return <p className="text-[15px] leading-7 text-stone-800">{t(top.length > 1 ? 'conclusion.tie' : `conclusion.${r.method}`, params)}</p>;
}

function ResultSummary({ run, names }: { run: RunResult; names: Names }) {
  const { t } = useTranslation();
  if (run.results.length === 0) return null;
  const sets = run.results.map((r) => winnersOf(r).join(','));
  const agree = sets.every((s) => s === sets[0]);
  return (
    <Card className="border-emerald-200 bg-gradient-to-b from-emerald-50/70 to-white"
      title={<span className="inline-flex items-center gap-2"><Trophy size={18} className="text-emerald-700" />{t('solution.summary')}</span>}>
      {run.results.length > 1 && (
        <p className={cx('mb-4 rounded-lg px-3 py-2 text-sm font-medium', agree ? 'bg-emerald-100/70 text-emerald-900' : 'bg-amber-50 text-amber-900')}>
          {agree ? t('solution.agree.all', { name: winnersOf(run.results[0]!).map((i) => names.alternatives[i]).join('، ') }) : t('solution.agree.not')}
        </p>
      )}
      <div className={cx('grid gap-5', run.results.length > 1 && 'md:grid-cols-2')}>
        {run.results.map((r) => (
          <div key={r.method} className="min-w-0 space-y-2">
            {run.results.length > 1 && <h3 className="text-sm font-semibold text-stone-900">{t(`method.${r.method}`)}</h3>}
            <Conclusion r={r} names={names} />
            <ScoreChart ranking={r.ranking} names={names.alternatives} better={r.method === 'linmap' ? 'lower' : 'higher'} label={`${t(`method.${r.method}`)} · ${t(r.scoreKey)}`} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function RoundingChip() {
  const { t } = useTranslation();
  const { rounded, setRounded, decimals, lang } = useSettings();
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm text-stone-700">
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
  const names: Names = { alternatives: problem.alternatives, criteria: problem.criteria.map((c) => c.name) };
  let stepNo = 0;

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

  return (
    <div className="space-y-5">
      <ResultSummary run={run} names={names} />
      <RoundingChip />

      <div className="lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6">
        <nav aria-label={t('solution.contents')} className="hidden lg:block">
          <div className="sticky top-16 space-y-1">
            <h2 className="mb-2 text-xs font-semibold text-stone-500">{t('solution.contents')}</h2>
            {run.sections.map((sec, k) => (
              <button key={k} type="button" onClick={() => jump(k)}
                className="block w-full rounded-lg px-2 py-1.5 text-start text-sm text-stone-700 hover:bg-white hover:text-accent">
                {t(sec.titleKey)}{sec.failed && <span className="ms-1 text-rose-600">•</span>}
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="me-auto text-lg font-semibold">{t('solution.steps')}</h2>
            <Select aria-label={t('solution.jump')} value="" className="!h-8 !w-auto text-sm lg:hidden" onChange={(e) => jump(Number(e.target.value))}>
              <option value="" disabled>{t('solution.jump')}</option>
              {run.sections.map((sec, k) => <option key={k} value={k}>{t(sec.titleKey)}</option>)}
            </Select>
            <Button size="sm" variant="ghost" onClick={() => setMode((m) => ({ open: true, v: m.v + 1 }))}><ChevronsUpDown size={16} /><span className="hidden sm:inline">{t('solution.expandAll')}</span></Button>
            <Button size="sm" variant="ghost" onClick={() => setMode((m) => ({ open: false, v: m.v + 1 }))}><ChevronsDownUp size={16} /><span className="hidden sm:inline">{t('solution.collapseAll')}</span></Button>
          </div>
          {run.sections.map((sec, k) => (
            <section key={`${k}-${mode.v}`} id={`sec-${k}`} className="scroll-mt-16 space-y-3">
              <h3 className="flex items-center gap-2 text-base font-semibold text-accent">
                <span className="h-4 w-1 rounded-full bg-accent" />{t(sec.titleKey)}
                {sec.failed && <Badge tone="bad">{t('issue.error')}</Badge>}
              </h3>
              <details className="group rounded-xl border border-amber-200/70 bg-amber-50/50 px-3 py-2 text-sm">
                <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-amber-900">
                  <Lightbulb size={16} />{t('why.title')}
                  <span className="ms-auto text-xs text-amber-800/70 group-open:hidden">{t('step.expand')}</span>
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
