/**
 * The MODM solution tab: input problems first (each bad cell named, with a way back to its tab),
 * then the engine's issues, a result card, and the steps with their tableaux, region plot,
 * branch-and-bound tree and (goal programming, both modes) the agreement card.
 */
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsDownUp, ChevronsUpDown, FileText, Printer } from 'lucide-react';
import type { Issue, Params, Step } from '../../engine/core/types';
import type { ModmResult } from '../../engine/modm/types';
import { BB_STOP_NOTES } from '../../engine/modm/branchAndBound';
import type { ModmProblem } from '../../problem/modm/model';
import type { ModmRun } from '../../problem/modm/run';
import { displayParams, toLocaleDigits, type Lang, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { IssueList } from '../components/IssueList';
import { StepCard, type StepPayload } from '../components/StepCard';
import { rich } from '../components/RichText';
import { Badge, Button, Card, Select } from '../components/ui';
import { ModmReport } from './ModmReport';
import type { ModmTab } from './cells';
import { goalLabel, objLabel, varLabel } from './ModelPanel';
import { fsi, loc, ltr, NAME_PARAMS, pLabel, qText } from './format';
import { useGoalSentences } from './sentences';
import { TableauList } from './TableauTable';
import { RegionPlot } from './RegionPlot';
import { BBTree } from './BBTree';
import { AgreementCard } from './AgreementCard';

const NAMES: Names = { alternatives: [], criteria: [] };
const TAB_OF: Record<string, ModmTab> = { objectives: 'model', system: 'model', goals: 'goals', method: 'method' };
/** String params holding engine-formatted numbers: shown with locale digits, `P3` as P₃. */
const NUMERIC_TEXT = new Set(['value', 'achievement', 'achievementA', 'achievementB', 'constant', 'scale', 'sum', 'x']);

/**
 * List params the engine writes as plain text (`name ≥ value; …`, `name* = value; …`, `w, …`), with the
 * separator the engine joins them with. Each item gets its own LTR isolate (a name inside it gets its own
 * first-strong isolate, so a Persian name keeps its order) and locale digits; Persian joins with ؛ / ،.
 */
const LIST_TEXT: Record<string, { sep: string; fa: string }> = { bounds: { sep: '; ', fa: '؛ ' }, ideals: { sep: '; ', fa: '؛ ' }, weights: { sep: ', ', fa: '، ' } };
function listItem(item: string, lang: Lang): string {
  const named = /^(.*?)(\*? (?:≤|≥|=) )(\S+)$/.exec(item);
  return ltr(named ? `${fsi(named[1]!)}${named[2]}${loc(named[3]!, lang)}` : loc(item, lang));
}

/**
 * Engine params made ready for display: ideal indices (0-based in the engine) become 1-based
 * and name the objective when it has no name; formatted numbers get locale digits; in Persian, names
 * (objective, variable, goal) get a first-strong isolate; list params (bounds, ideals, weights, order) are isolated item by item.
 */
export function modmParams(p: Params | undefined, lang: Lang): Params | undefined {
  if (!p) return p;
  const out: Params = { ...p };
  if (typeof p.index === 'number') {
    out.index = p.index + 1;
    if (!p.objective) out.objective = `f${p.index + 1}`;
  }
  for (const k of Object.keys(out)) {
    const v = out[k];
    // in RTL prose a name (Latin like f1, or Persian) gets its own first-strong isolate; `order` is names joined by ' > '
    if (lang === 'fa' && typeof v === 'string' && NAME_PARAMS.has(k)) out[k] = fsi(v);
    if (lang === 'fa' && typeof v === 'string' && k === 'order') out[k] = ltr(v.split(' > ').map(fsi).join(' > '));
    if (typeof v === 'string' && NUMERIC_TEXT.has(k)) out[k] = ltr(loc(v.replace(/\bP(\d+)\b/g, (_, d: string) => pLabel(Number(d))), lang));
    const list = LIST_TEXT[k];
    if (typeof v === 'string' && list) out[k] = v.split(list.sep).map((item) => listItem(item, lang)).join(lang === 'fa' ? list.fa : list.sep);
  }
  return out;
}
const fixStep = (s: Step, lang: Lang): Step => ({
  ...s,
  explanation: { key: s.explanation.key, params: modmParams(s.explanation.params, lang) ?? {} },
  ...(s.notes ? { notes: s.notes.map((n) => ({ key: n.key, ...(n.params ? { params: modmParams(n.params, lang)! } : {}) })) } : {}),
  ...(s.children ? { children: s.children.map((c) => fixStep(c, lang)) } : {}),
});
/**
 * The problem's own notes (book errata of a sample) join the model step (step 1, where the model they
 * describe is shown) and the result step (so the result card and the report show them too). A step that
 * already has a note does not get it twice.
 */
export function withProblemNotes(steps: Step[], keys: readonly string[]): Step[] {
  if (!keys.length) return steps;
  return steps.map((s) => {
    if (s.id !== 'model' && s.id !== 'result') return s;
    const add = keys.filter((key) => !s.notes?.some((n) => n.key === key)).map((key) => ({ key }));
    return add.length ? { ...s, notes: [...(s.notes ?? []), ...add] } : s;
  });
}
const fixIssue = (i: Issue, lang: Lang): Issue => ({ ...i, ...(i.params ? { params: modmParams(i.params, lang)! } : {}) });

/** Where a bad cell is, in the words of its input's label ("Coefficient of x2 in f1"). */
function useWhere(p: ModmProblem) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  return (i: Issue): string => {
    const { table, row, field, col } = (i.params ?? {}) as { table?: string; row?: number; field?: string; col?: number };
    const r = row ?? 0;
    const rowName = table === 'objectives' ? objLabel(p, r) : table === 'goals' ? goalLabel(p, r)
      : t('modm.ui.constraint', { no: toLocaleDigits(String(r + 1), lang) });
    switch (field) {
      case 'coeff': return t('modm.ui.coeff', { var: varLabel(p, col ?? 0), row: rowName });
      case 'rhs': return t('modm.ui.rhs', { row: rowName });
      case 'target': return t('modm.ui.target', { row: rowName });
      case 'weightMinus': return t('modm.ui.weightMinus', { row: rowName });
      case 'weightPlus': return t('modm.ui.weightPlus', { row: rowName });
      case 'weight': return t('modm.ui.weightOf', { name: objLabel(p, col ?? 0) });
      case 'bound': {
        const m = p.method;
        return t('modm.ui.boundValue', { name: objLabel(p, m.id === 'epsConstraint' ? (m.bounds[r]?.objective ?? 0) : 0) });
      }
      default: return rowName;
    }
  };
}

function ResultCard({ problem, r, notes, onReport }: { problem: ModmProblem; r: ModmResult; notes: Step['notes']; onReport: () => void }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const sentences = useGoalSentences(problem)(r);
  const pair = (name: string, v: Parameters<typeof qText>[0]) => <span className="whitespace-nowrap"><bdi>{name}</bdi> = <bdi dir="ltr">{qText(v, shown, lang)}</bdi></span>;
  return (
    <Card title={t('modm.result.title')} action={<Button size="sm" variant="secondary" className="print:hidden" onClick={onReport}><FileText size={16} />{t('report.open')}</Button>}>
      <div className="space-y-2 text-sm leading-7 text-stone-800">
        <p className="flex flex-wrap gap-x-4">{r.x.map((v, j) => <span key={j}>{pair(varLabel(problem, j), v)}</span>)}</p>
        {r.objectives.length > 0 && <p className="flex flex-wrap gap-x-4">{r.objectives.map((v, i) => <span key={i}>{pair(objLabel(problem, i), v)}</span>)}</p>}
        {sentences.length > 0 && (
          <ul className="space-y-1">
            {sentences.map((s, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">{s.text}{s.unwanted && <Badge tone="warn">{t('modm.result.unwanted')}</Badge>}</li>
            ))}
          </ul>
        )}
        {r.agreement && <p>{t('modm.agree.verdict', { verdict: t(r.agreement.same ? 'modm.agree.same' : 'modm.agree.different') })}</p>}
        {notes?.map((n, i) => (
          <p key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
            {rich(t(n.key, displayParams(n.params, NAMES, t, lang, shown)))}
          </p>
        ))}
      </div>
    </Card>
  );
}

export function ModmSolutionView({ problem, run, onGoTo }: { problem: ModmProblem; run: ModmRun; onGoTo: (tab: ModmTab) => void }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const where = useWhere(problem);
  const [mode, setMode] = useState<{ open?: boolean; v: number }>({ v: 0 });
  const [report, setReport] = useState(false);
  const cells = run.issues.filter((i) => i.code === 'modm.cell.notANumber');
  const other = run.issues.filter((i) => i.code !== 'modm.cell.notANumber');
  const o = run.outcome;
  const steps = useMemo(() => (o ? withProblemNotes(o.steps, problem.notes ?? []).map((s) => fixStep(s, lang)) : []), [o, lang, problem.notes]);
  const issues = useMemo(() => o?.issues.map((i) => fixIssue(i, lang)) ?? [], [o, lang]);
  const agreementView = steps.find((s) => s.id === 'agreement')?.tables?.[0];
  const varNames = problem.variables.map((_, j) => varLabel(problem, j));
  const resultNotes = steps.find((s) => s.id === 'result')?.notes;
  // the contents list beside the steps (as on the MADM side): each step's title, as its card shows it
  const titles = steps.map((s) => t(s.titleKey, displayParams(s.explanation.params, NAMES, t, lang, shown)));
  const jump = (k: number) => document.getElementById(`mstep-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const payload: StepPayload = (s, open) => (
    <>
      {s.tree
        ? <BBTree tree={s.tree} varNames={run.model?.varNames ?? varNames} stopped={!!s.notes?.some((n) => BB_STOP_NOTES.includes(n.key))} />
        : s.tableaux && s.tableaux.length > 0 && <TableauList snaps={s.tableaux} initialOpen={open} />}
      {s.plot && <RegionPlot plot={s.plot} model={run.model} />}
      {s.id === 'agreement' && agreementView && o?.ok && <AgreementCard view={agreementView} same={!!o.value.agreement?.same} varNames={varNames} />}
    </>
  );

  if (report && o?.ok) return <ModmReport problem={problem} result={o.value} steps={steps} issues={issues} onBack={() => { setReport(false); scrollTo({ top: 0 }); }} />;

  return (
    <div className="space-y-4">
      {cells.length > 0 && (
        <Card title={t('modm.ui.fixCells')}>
          <ul className="space-y-2">
            {cells.map((i, k) => {
              const tab = TAB_OF[String(i.params?.table)] ?? 'model';
              return (
                <li key={k} role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-900">
                  <span className="me-auto">{t('modm.ui.badCell', { where: where(i) })}</span>
                  <Button size="sm" variant="ghost" onClick={() => onGoTo(tab)}>{t('modm.ui.goTo', { tab: t(`modm.tab.${tab}`) })}</Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <IssueList issues={other} names={NAMES} />
      {other.filter((i) => i.code === 'modm.engineError' && i.params?.detail).map((i, k) => (
        <details key={k} className="text-xs text-stone-500">
          <summary>{t('modm.ui.engineDetail')}</summary>
          <code dir="ltr" className="block whitespace-pre-wrap">{String(i.params!.detail)}</code>
        </details>
      ))}
      {o && <IssueList issues={issues} names={NAMES} />}
      {o?.ok && <ResultCard problem={problem} r={o.value} notes={resultNotes} onReport={() => { setReport(true); scrollTo({ top: 0 }); }} />}
      {steps.length > 0 && (
        <div className="pt-2 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-6">
          <nav aria-label={t('solution.contents')} className="hidden lg:block print:!hidden">
            <div className="sticky top-16 max-h-[calc(100vh-5rem)] space-y-1 overflow-y-auto pb-4">
              <h2 className="mb-2 text-xs font-medium text-stone-500">{t('solution.contents')}</h2>
              {titles.map((title, k) => (
                <button key={k} type="button" onClick={() => jump(k)}
                  className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1.5 text-start text-sm text-stone-700 hover:bg-surface hover:text-primary">
                  <span className="shrink-0 text-xs tabular-nums text-stone-400">{toLocaleDigits(String(k + 1), lang)}</span>
                  <span className="min-w-0">{rich(title)}</span>
                </button>
              ))}
            </div>
          </nav>

          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="me-auto text-base font-semibold tracking-tight text-stone-900">{t('modm.ui.steps')}</h2>
              <Button size="sm" variant="secondary" className="print:hidden" onClick={() => window.print()}><Printer size={16} />{t('print.button')}</Button>
              <Select aria-label={t('solution.jump')} value="" className="!h-8 !w-auto max-w-[14rem] text-sm lg:hidden print:hidden" onChange={(e) => jump(Number(e.target.value))}>
                <option value="" disabled>{t('solution.jump')}</option>
                {titles.map((title, k) => <option key={k} value={k}>{`${toLocaleDigits(String(k + 1), lang)}. ${title.replace(/_\{?([A-Za-z0-9]{1,3})\}?/g, '$1')}`}</option>)}
              </Select>
              <Button size="sm" variant="ghost" className="print:hidden" aria-label={t('solution.expandAll')} onClick={() => setMode((m) => ({ open: true, v: m.v + 1 }))}><ChevronsUpDown size={16} /><span className="hidden sm:inline">{t('solution.expandAll')}</span></Button>
              <Button size="sm" variant="ghost" className="print:hidden" aria-label={t('solution.collapseAll')} onClick={() => setMode((m) => ({ open: false, v: m.v + 1 }))}><ChevronsDownUp size={16} /><span className="hidden sm:inline">{t('solution.collapseAll')}</span></Button>
            </div>
            {steps.map((s, k) => (
              <div key={`${s.id}${k}-${mode.v}`} id={`mstep-${k}`} className="scroll-mt-16">
                <StepCard step={s.id === 'agreement' ? { ...s, tables: [] } : s} number={String(k + 1)} names={NAMES} payload={payload}
                  {...(mode.open !== undefined ? { initialOpen: mode.open } : {})} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
