/** The MODM report: model, solution in words, caveats, and (in full) every step with its tableaux and plot. */
import type { Block } from './doc';
import type { ModmProblem } from '../problem/modm/model';
import type { ModmRun } from '../problem/modm/run';
import { BB_STOP_NOTES } from '../engine/modm/branchAndBound';
import { toNumber } from '../engine/modm/rational';
import { displayParams, formatNumber, type Names } from '../i18n';
import { goalLabel, objLabel, varLabel } from '../ui/modm/ModelPanel';
import { ltr, qText, relation } from '../ui/modm/format';
import { fixIssue, fixStep, withProblemNotes } from '../ui/modm/params';
import { goalSentences } from '../ui/modm/sentences';
import { today, type Cell, type Ctx, type DocSection, type ReportDoc, type ReportOptions } from './doc';
import { stepBlocks } from './steps';

const NONE: Names = { alternatives: [], criteria: [] };

export function modmMethodName(p: ModmProblem, t: Ctx['t']): string {
  const m = p.method;
  return t(`modm.method.${m.id}`) + (m.id === 'goal' ? ` (${t(m.mode === 'priorityTableau' ? 'modm.ui.gpA' : m.mode === 'sequential' ? 'modm.ui.gpB' : 'modm.ui.gpBoth')})` : '');
}

/** Null when the run has no solution to report. */
export function modmReport(problem: ModmProblem, run: ModmRun, c: Ctx, o: ReportOptions): ReportDoc | null {
  const out = run.outcome;
  if (!out?.ok) return null;
  const { t, lang, shown } = c;
  const r = out.value;
  const int = (x: number) => formatNumber(x, lang, 0);
  const steps = withProblemNotes(out.steps, problem.notes ?? []).map((s) => fixStep(s, lang));
  const varNames = problem.variables.map((_, j) => varLabel(problem, j));
  const names = run.model?.varNames.map((v, j) => v.trim() || varNames[j]!) ?? varNames;
  const caveats = [
    ...out.issues.filter((i) => i.severity !== 'error').map((i) => fixIssue(i, lang)).map((i) => t(i.code, displayParams(i.params, NONE, t, lang, shown))),
    ...steps.flatMap((s) => s.notes ?? []).map((n) => t(n.key, displayParams(n.params, NONE, t, lang, shown))),
  ].filter((x, k, a) => a.indexOf(x) === k);
  const sentences = goalSentences(problem, r, c);
  const pair = (name: string, v: Parameters<typeof qText>[0]) => relation(name, '=', qText(v, shown, lang));
  const num = (v: Parameters<typeof qText>[0]): Cell => ({ text: ltr(qText(v, shown, lang)), value: toNumber(v) });
  const model = steps.find((s) => s.id === 'model')?.formula;

  const main: DocSection[] = [];
  if (model) main.push({ id: 'problem', title: t('report.s.problem'), part: 'main', blocks: [{ type: 'formula', latex: [model] }] });
  const answer: Block[] = [{
    type: 'table', first: 1, head: [{ text: t('export.item') }, { text: t('export.value') }],
    rows: [...r.x.map((v, j) => [{ text: varLabel(problem, j) }, num(v)]), ...r.objectives.map((v, i) => [{ text: objLabel(problem, i), strong: true }, { ...num(v), strong: true }])],
    rules: r.objectives.length ? [r.x.length] : [],
  }];
  if (r.deviations?.length) answer.push({
    type: 'table', first: 1, caption: t('modm.tab.goals'),
    head: [{ text: t('export.goal') }, { text: t('modm.ui.priorityShort') }, { text: '\u2066d⁻\u2069' }, { text: '\u2066d⁺\u2069' }, { text: t('export.result') }],
    rows: r.deviations.map((d, i) => [
      { text: goalLabel(problem, i) }, { text: int(problem.goals[i]!.priority), value: problem.goals[i]!.priority }, num(d.minus), num(d.plus),
      { text: t(sentences[i]!.unwanted ? 'export.goal.missed' : 'export.goal.met'), ...(sentences[i]!.unwanted ? { tags: ['antiIdeal' as const] } : {}) },
    ]),
  });
  if (sentences.length) answer.push({ type: 'list', items: sentences.map((s) => s.text) });
  if (r.agreement) answer.push({ type: 'p', text: t('modm.agree.verdict', { verdict: t(r.agreement.same ? 'modm.agree.same' : 'modm.agree.different') }) });
  main.push({ id: 'answer', title: t('modm.result.title'), part: 'main', blocks: answer });
  main.push({ id: 'caveats', title: t('report.s.caveats'), part: 'main', blocks: [caveats.length ? { type: 'list', items: caveats } : { type: 'p', tone: 'muted', text: t('modm.report.noCaveats') }] });

  const extras = { varNames: names, stopNotes: [...BB_STOP_NOTES] };
  const stepSections: DocSection[] = o.detail === 'full' ? steps.map((s, k) => {
    const [head, ...blocks] = stepBlocks(s, String(k + 1), NONE, c, extras);
    return { id: `${s.id}-${k}`, title: `${int(k + 1)}. ${head!.type === 'h' ? head!.text : ''}`, part: 'steps', blocks };
  }) : [];

  const objectives = r.objectives.map((v, i) => pair(objLabel(problem, i), v)).join(t('list.sep'));
  const missed = sentences.filter((s) => s.unwanted).length;
  return {
    lang, title: o.title?.trim() || t('report.kicker'), author: o.author?.trim() ?? '', date: today(lang),
    verdict: {
      label: t('modm.result.title'), title: r.x.map((v, j) => pair(varLabel(problem, j), v)).join(t('list.sep')),
      facts: `${modmMethodName(problem, t)} · ${t('modm.report.subtitle', { n: int(problem.variables.length), k: int(problem.objectives.length), g: int(problem.goals.length) })}`,
      text: [
        objectives ? t('export.modm.objectives', { list: objectives }) : '',
        sentences.length ? t(missed ? 'export.modm.goalsMissed' : 'export.modm.goalsMet', { k: int(missed), g: int(sentences.length) }) : '',
      ].filter(Boolean).join(' '),
    },
    sections: [...main, ...stepSections], stepsTitle: t('modm.ui.steps'), footer: t('export.madeWith'),
  };
}
