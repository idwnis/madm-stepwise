/** The MADM report: problem, weights, rankings, robustness, caveats, and (in full) every step of the solution. */
import { irOf } from '../engine/weights/repair';
import type { EngineOptions } from '../engine/core/types';
import type { Problem } from '../problem/model';
import type { MethodResult, RunResult } from '../problem/run';
import { bySensitivity, monteCarlo, type MonteCarlo } from '../problem/robustness';
import { stability, type Stability } from '../problem/sensitivity';
import { displayParams, formatNumber, toLocaleDigits, type Names } from '../i18n';
import { parseNumber } from '../problem/model';
import { rangeText } from './labels';
import { today, type Block, type Cell, type Ctx, type DocSection, type ReportDoc, type ReportOptions } from './doc';
import { stepBlocks } from './steps';
import { hasseSvg } from './svg';

export interface Robust { mc: MonteCarlo; sens: (Stability & { margin: number })[] }

/** The two robustness checks the report quotes. They solve the problem hundreds of times, so callers may run them later. */
export function robustness(p: Problem, run: RunResult, opts: EngineOptions): Robust | undefined {
  const w = run.weights;
  if (!w || run.results.length === 0) return undefined;
  return { mc: monteCarlo(p, w, opts, { samples: 500, spread: 0.25, seed: 1 }), sens: bySensitivity(stability(p, w, opts)) };
}

export const problemNames = (p: Problem): Names => ({ alternatives: p.alternatives, criteria: p.criteria.map((c) => c.name), sub: p.criteria.map((_, j) => p.altSub[j]?.names ?? []) });

const winnersOf = (r: MethodResult) => r.ranking.order.filter((i) => r.ranking.ranks[i] === 1);

export function madmReport(problem: Problem, run: RunResult, c: Ctx, o: ReportOptions & { robust?: Robust | undefined; computing?: boolean }): ReportDoc {
  const { t, lang, shown } = c;
  const names = problemNames(problem);
  const { results, weights: w } = run;
  const robust = o.robust;
  const num = (x: number) => formatNumber(x, lang, shown);
  const int = (x: number) => formatNumber(x, lang, 0);
  const pct = (x: number) => t('pct', { x: int(x * 100) });
  const alt = (i: number) => names.alternatives[i] ?? '';
  const join = (x: string[]) => x.join(t('list.sep'));
  const mean = run.aggregate?.meanRank;
  const sets = results.map((r) => winnersOf(r).join(','));
  const agree = sets.every((s) => s === sets[0]);
  const verdict = results.length === 0 ? [] : agree ? winnersOf(results[0]!) : mean ? mean.ranking.order.filter((i) => mean.ranking.ranks[i] === 1) : [];
  const W = problem.weights;
  const weightName = t(`editor.weights.kind.${W.kind}`);
  const methodNames = join(results.map((r) => t(`method.${r.method}`)));
  const compared = W.kind === 'ahp' || W.kind === 'leastSquares';

  // consistency of every pairwise matrix the student typed
  const inconsistent: string[] = [];
  if (compared && run.criteriaPairwise && run.criteriaPairwise.length > 2 && irOf(run.criteriaPairwise) > 0.1) inconsistent.push(t('report.matrix.criteria'));
  if (problem.methods.some((m) => m === 'ahp' || m === 'anp')) {
    problem.criteria.forEach((k, j) => {
      const pw = problem.altPairwise[j];
      if (pw && pw.length > 2 && irOf(pw) > 0.1) inconsistent.push(k.name);
      problem.altSub[j]?.pairwise.forEach((m, x) => { if (m.length > 2 && irOf(m) > 0.1) inconsistent.push(`${k.name} › ${problem.altSub[j]!.names[x] ?? ''}`); });
    });
  }
  const warnings = run.sections.flatMap((s) => s.issues.filter((i) => i.severity === 'warning'))
    .map((i) => t(i.code, displayParams(i.params, names, t, lang, shown)))
    .filter((x, k, a) => a.indexOf(x) === k);

  // the conclusion, written from the numbers
  const top = robust?.sens[0];
  const keep = robust?.mc.allKeep;
  const conclusion = [
    verdict.length ? t(verdict.length > 1 ? 'report.conclusion.tie' : 'report.conclusion.best', { name: join(verdict.map(alt)), methods: methodNames, weights: weightName }) : '',
    results.length > 1 ? t(agree ? 'report.conclusion.agree' : 'report.conclusion.split') : '',
    keep !== undefined ? t(keep >= 0.95 ? 'report.conclusion.firm' : keep >= 0.7 ? 'report.conclusion.fair' : 'report.conclusion.weak', { share: pct(keep) }) : '',
    top && top.margin !== Infinity ? t('report.conclusion.sensitive', { crit: names.criteria[top.criterion], lo: num(top.lo), hi: num(top.hi) }) : '',
    inconsistent.length ? t('report.conclusion.inconsistent') : '',
    o.computing ? t('report.computing') : '',
  ].filter(Boolean).join(' ');

  const main: DocSection[] = [];
  const section = (id: string, title: string, blocks: Block[]) => main.push({ id, title, part: 'main', blocks });

  section('problem', t('report.s.problem'), [{
    type: 'table', first: 1,
    head: [{ text: t('alt') }, ...problem.criteria.map((k) => ({ text: k.name }))],
    rows: [
      [{ text: t('editor.direction'), muted: true }, ...problem.criteria.map((k) => ({ text: t(`direction.${k.direction}`), muted: true }))],
      ...(problem.criteria.some((k) => k.unit || k.range) ? [[{ text: t('export.unitOrRange'), muted: true }, ...problem.criteria.map((k) => ({ text: k.range ? rangeText(k.range, c) : k.unit || '—', muted: true }))]] : []),
      ...problem.alternatives.map((a, i) => [{ text: a }, ...problem.criteria.map((k, j): Cell => {
        const v = problem.values[i]?.[j] ?? '';
        const used = !(problem.altPairwise[j] || problem.altSub[j]) || problem.methods.some((m) => m !== 'ahp' && m !== 'anp');
        if (!used) return { text: t('report.pairwiseCell'), muted: true };
        if (k.kind === 'qualitative' && !k.range && v) return { text: t(`scale.${v}`) };
        const x = parseNumber(v);
        return { text: lang === 'fa' ? toLocaleDigits(v.replace(/(\d)\.(\d)/g, '$1٫$2'), lang) : v, ...(x !== null ? { value: x } : {}) };
      })]),
    ],
    rules: [problem.criteria.some((k) => k.unit || k.range) ? 2 : 1],
  }]);

  if (w) {
    const max = Math.max(...w);
    section('weights', t('report.s.weights'), [
      { type: 'p', tone: 'muted', text: `${t('report.weightsBy', { kind: weightName })}${W.experts.length > 0 && compared ? ` ${t('report.weightsGroup', { k: int(W.experts.length + 1) })}` : ''}` },
      { type: 'bars', head: [t('crit'), t('export.weight')], items: w.map((x, j) => ({ label: names.criteria[j]!, text: num(x), value: x, share: max > 0 ? x / max : 0 })) },
      ...(W.kind === 'ahp' && run.criteriaPairwise && run.criteriaPairwise.length > 2 ? [{ type: 'p', tone: 'muted', text: `\u2066IR = ${formatNumber(irOf(run.criteriaPairwise), lang, 3)}\u2069` } as const] : []),
    ]);
  }

  if (results.length > 0) {
    const order = mean ? mean.ranking.order : results[0]!.ranking.order;
    const best = (i: number, cell: Cell): Cell => (verdict.includes(i) ? { ...cell, tags: ['chosen'], strong: true } : cell);
    const poset = run.aggregate?.poset;
    const norm = problem.normalization === 'textbook' ? t('editor.normalization.textbook') : t(`normalization.${problem.normalization}`);
    section('ranking', t('report.s.ranking'), [
      { type: 'p', tone: 'muted', text: t('report.rankingHelp', { methods: methodNames, normalization: norm, rounding: c.rounded ? t('solution.mode.rounded', { d: int(shown) }) : t('solution.mode.precise') }) },
      {
        type: 'table', first: 1,
        head: [{ text: t('alt') }, ...results.flatMap((r) => [{ text: t('export.rankIn', { method: t(`method.${r.method}`) }) }, { text: t('export.scoreIn', { method: t(`method.${r.method}`) }) }]), ...(mean ? [{ text: t('agg.meanRank') }] : [])],
        rows: order.map((i) => [
          { text: alt(i) },
          ...results.flatMap((r): Cell[] => [{ text: int(r.ranking.ranks[i]!), value: r.ranking.ranks[i]!, strong: r.ranking.ranks[i] === 1 }, { text: num(r.ranking.scores[i]!), value: r.ranking.scores[i]! }]),
          ...(mean ? [{ text: num(mean.mean[i]!), value: mean.mean[i]! }] : []),
        ].map((cell) => best(i, cell))),
      },
      ...(poset ? [{ type: 'image', ...hasseSvg(poset, names.alternatives, lang === 'fa'), alt: t('agg.hasse'), notes: [t('agg.hasse.help')] } satisfies Block] : []),
    ]);
  }

  if (robust) {
    section('robustness', t('report.s.robustness'), [
      { type: 'p', text: t('report.mc', { share: pct(robust.mc.allKeep), n: int(robust.mc.samples) }) },
      { type: 'list', items: results.filter((r) => robust.mc.acceptability[r.method]).map((r) => {
        const a = robust.mc.acceptability[r.method]!, b = robust.mc.base[r.method] ?? [];
        return `${t(`method.${r.method}`)}${t('list.colon')}${t('report.mcMethod', { name: join(b.map(alt)), share: pct(Math.min(...b.map((i) => a[i]![0]!))) })}`;
      }) },
      { type: 'p', text: robust.sens.every((s) => s.margin === Infinity) ? t('report.sensNone') : t('report.sens', { crit: names.criteria[top!.criterion], w: num(top!.weight), lo: num(top!.lo), hi: num(top!.hi) }) },
    ]);
  }

  const caveats = [...(inconsistent.length ? [t('report.inconsistent', { list: join(inconsistent) })] : []), ...warnings];
  section('caveats', t('report.s.caveats'), [caveats.length ? { type: 'list', items: caveats } : { type: 'p', tone: 'muted', text: t('report.noCaveats') }]);

  let no = 0;
  const steps: DocSection[] = o.detail === 'full' ? run.sections.map((s, k) => ({
    id: `${s.titleKey}-${k}`, title: t(s.titleKey), part: 'steps', blocks: s.steps.flatMap((st) => stepBlocks(st, String(++no), names, c)),
  })) : [];

  const best = verdict.length ? join(verdict.map(alt)) : '—';
  return {
    lang, title: o.title?.trim() || t('report.kicker'), author: o.author?.trim() ?? '', date: today(lang),
    verdict: {
      label: t(verdict.length > 1 ? 'solution.verdict.tie' : 'solution.best'), title: best,
      facts: t('report.subtitle', { m: int(problem.alternatives.length), n: int(problem.criteria.length) }), text: conclusion,
    },
    sections: [...main, ...steps], stepsTitle: t('solution.steps'), footer: t('export.madeWith'),
  };
}
