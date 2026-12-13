/** The printed MODM report: the model, the method, the solution in words, and caveats (kept out of the MADM report chunk). */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Printer } from 'lucide-react';
import type { Issue, Step } from '../../engine/core/types';
import type { ModmResult } from '../../engine/modm/types';
import type { ModmProblem } from '../../problem/modm/model';
import { displayParams, formatNumber, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { Button } from '../components/ui';
import { Formula } from '../components/Formula';
import { rich } from '../components/RichText';
import { objLabel, varLabel } from './ModelPanel';
import { qText } from './format';
import { useGoalSentences } from './sentences';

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
            <p className="flex flex-wrap gap-x-4">{r.x.map((v, j) => <span key={j}><bdi>{varLabel(problem, j)}</bdi> = <bdi dir="ltr">{qText(v, shown, lang)}</bdi></span>)}</p>
            {r.objectives.length > 0 && <p className="flex flex-wrap gap-x-4">{r.objectives.map((v, i) => <span key={i}><bdi>{objLabel(problem, i)}</bdi> = <bdi dir="ltr">{qText(v, shown, lang)}</bdi></span>)}</p>}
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
