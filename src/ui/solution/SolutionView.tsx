import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ChevronsDownUp, ChevronsUpDown, Trophy } from 'lucide-react';
import type { Problem } from '../../problem/model';
import type { RunResult } from '../../problem/run';
import { rankingTable } from '../../engine/core/ranking';
import { displayParams, formatNumber, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { StepCard } from '../components/StepCard';
import { IssueList } from '../components/IssueList';
import { MatrixTable } from '../components/MatrixTable';
import { Badge, Button, Card } from '../components/ui';

export type TabId = 'data' | 'weights' | 'methods' | 'solution';

/** Which tab an input issue belongs to, so the student can jump to it. */
export function issueTab(code: string): TabId {
  if (code.startsWith('editor.weight') || code.startsWith('editor.lambda') || code.startsWith('linmap.')) return 'weights';
  return 'data';
}

export function ResultSummary({ run, names }: { run: RunResult; names: Names }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  if (run.results.length === 0) return null;
  const single = run.results.length === 1 ? run.results[0]! : null;
  return (
    <Card className="border-emerald-200 bg-gradient-to-b from-emerald-50/70 to-white" title={<span className="inline-flex items-center gap-2"><Trophy size={18} className="text-emerald-700" />{t('solution.summary')}</span>}>
      {single ? (
        <>
          <p className="text-[15px] text-stone-800">
            {t('preview.winner', { name: single.ranking.order.filter((i) => single.ranking.ranks[i] === 1).map((i) => names.alternatives[i]).join('، ') })}
            <span className="ms-2 text-sm text-stone-500">({t(`method.${single.method}`)})</span>
          </p>
          <MatrixTable view={rankingTable(single.ranking, single.scoreKey)} names={names} />
        </>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-start text-xs text-stone-500"><th className="py-1 text-start font-medium">{t('solution.method')}</th><th className="py-1 text-start font-medium">{t('solution.best')}</th><th /></tr></thead>
            <tbody>
              {run.results.map((r) => {
                const top = r.ranking.order.filter((i) => r.ranking.ranks[i] === 1);
                return (
                  <tr key={r.method} className="border-t border-emerald-100">
                    <td className="py-2 font-medium">{t(`method.${r.method}`)}</td>
                    <td className="py-2 font-semibold text-emerald-800">{top.map((i) => names.alternatives[i]).join('، ')}</td>
                    <td className="py-2 text-end tabular-nums text-stone-500"><span className="text-xs">{t(r.scoreKey)}</span> {formatNumber(r.ranking.scores[top[0]!]!, lang, shown)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

export function SolutionView({ problem, run, onGoTo }: { problem: Problem; run: RunResult; onGoTo: (tab: TabId) => void }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const [mode, setMode] = useState<{ open?: boolean; v: number }>({ v: 0 });
  const names: Names = { alternatives: problem.alternatives, criteria: problem.criteria.map((c) => c.name) };
  const blocked = [...run.inputIssues];
  let stepNo = 0;

  if (blocked.length) {
    return (
      <Card className="border-rose-200" title={<span className="inline-flex items-center gap-2 text-rose-800"><AlertCircle size={18} />{t('solution.blocked')}</span>}>
        <ul className="space-y-2">
          {blocked.map((i, k) => (
            <li key={k} className="flex flex-wrap items-center gap-2 text-sm">
              <span className="me-auto">{t(i.code, displayParams(i.params, names, t, lang, shown))}</span>
              <Button size="sm" onClick={() => onGoTo(issueTab(i.code))}>{t(`editor.tab.${issueTab(i.code)}`)}</Button>
            </li>
          ))}
        </ul>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <ResultSummary run={run} names={names} />
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="me-auto text-lg font-semibold">{t('solution.steps')}</h2>
        <Button size="sm" variant="ghost" onClick={() => setMode((m) => ({ open: true, v: m.v + 1 }))}><ChevronsUpDown size={16} />{t('solution.expandAll')}</Button>
        <Button size="sm" variant="ghost" onClick={() => setMode((m) => ({ open: false, v: m.v + 1 }))}><ChevronsDownUp size={16} />{t('solution.collapseAll')}</Button>
      </div>
      {run.sections.map((sec, k) => (
        <section key={`${k}-${mode.v}`} className="space-y-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-accent">
            <span className="h-4 w-1 rounded-full bg-accent" />{t(sec.titleKey)}
            {sec.failed && <Badge tone="bad">{t('issue.error')}</Badge>}
          </h3>
          <IssueList issues={sec.issues} names={names} />
          {sec.steps.map((s) => { stepNo += 1; return <StepCard key={s.id} step={s} number={String(stepNo)} names={names} {...(mode.open !== undefined ? { initialOpen: mode.open } : {})} />; })}
        </section>
      ))}
    </div>
  );
}
