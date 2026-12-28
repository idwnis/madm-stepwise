/**
 * Validate an edited Problem and run the chosen pipeline through the engine:
 * conversion → weights → each ranking method → comparison.
 * Pure (no React, no i18n): returns issue codes and engine steps.
 */
import type { Criterion, Direction, EngineOptions, Issue, Matrix, Outcome, Step, Vector } from '../engine/core/types';
import type { Ranking } from '../engine/core/ranking';
import { quantify } from '../engine/preprocess/qualitative';
import { normalize, type NormalizationKind } from '../engine/preprocess/normalize';
import { entropyWeights } from '../engine/weights/entropy';
import { ahpWeights, ahpConsistency } from '../engine/weights/ahp';
import { leastSquaresWeights } from '../engine/weights/leastSquares';
import { linmap } from '../engine/weights/linmap';
import { saw } from '../engine/rank/saw';
import { topsis } from '../engine/rank/topsis';
import { electre } from '../engine/rank/electre';
import { anp } from '../engine/rank/anp';
import { ahpRank, type AhpLocalInput } from '../engine/rank/ahp';
import { compareRankings } from '../engine/rank/compare';
import { aggregateRankings, type AggregateValue } from '../engine/aggregate/aggregate';
import { agreementStep, groupAgreement, groupPairwise } from '../engine/weights/group';
import { parseNumber, type MethodId, type Problem } from './model';

export interface Section { titleKey: string; steps: Step[]; issues: Issue[]; failed?: boolean }
export interface MethodResult { method: MethodId | 'linmap'; ranking: Ranking; scoreKey: string }
export interface CellError { row: number; col: number; code: string; params?: Issue['params'] }
export interface RunResult {
  /** problems with the input itself (shown next to the editor) */
  inputIssues: Issue[];
  cellErrors: CellError[];
  sections: Section[];
  results: MethodResult[];
  /** criteria weights actually used (for the sensitivity explorer) */
  weights?: Vector;
  /** criteria matrix used by AHP / least squares (after combining the decision makers) */
  criteriaPairwise?: Matrix;
  aggregate?: AggregateValue;
}

const SCORE_KEY: Record<MethodId, string> = { saw: 'saw.score', topsis: 'topsis.CL', electre: 'electre.net', ahp: 'ahp.score', anp: 'anp.weight' };
const e = (code: string, params?: Issue['params']): Issue => ({ code, severity: 'error', ...(params ? { params } : {}) });

const section = <T,>(titleKey: string, o: Outcome<T>): Section => ({ titleKey, steps: o.steps, issues: o.issues, ...(o.ok ? {} : { failed: true }) });

/** Does the pipeline need the decision matrix? (AHP with pairwise comparisons for every criterion does not.) */
const HIERARCHICAL = (m: MethodId) => m === 'ahp' || m === 'anp';
export function needsMatrix(p: Problem): boolean {
  if (p.methods.some((m) => !HIERARCHICAL(m))) return true;
  if (p.weights.kind === 'entropy' || p.weights.kind === 'linmap') return true;
  if (p.methods.length > 0 && p.criteria.some((_, j) => !p.altPairwise[j] && !p.altSub[j])) return true;
  if (p.methods.includes('anp') && p.alternatives.some((_, i) => !p.anpPairwise[i])) return true;
  return p.methods.length === 0;
}

/** Where AHP reads column j's local priorities: the matrix values, the alternatives' pairwise
 *  comparisons, or sub-criteria. Pairwise and sub columns don't read the matrix at all. */
export type ColumnSource = 'values' | 'pairwise' | 'sub';
export function columnSource(p: Problem, j: number): ColumnSource {
  const own: ColumnSource = p.altSub[j] ? 'sub' : p.altPairwise[j] ? 'pairwise' : 'values';
  if (own === 'values' || !needsMatrix(p)) return own;
  // with AHP as the only method and weights not taken from the data, a pairwise or sub column is not read
  const ahpOnly = p.methods.length > 0 && p.methods.every(HIERARCHICAL) && p.weights.kind !== 'entropy' && p.weights.kind !== 'linmap'
    && (!p.methods.includes('anp') || p.alternatives.every((_, i) => !!p.anpPairwise[i]));
  return ahpOnly ? own : 'values';
}

function parseVector(texts: string[], code: string, issues: Issue[]): Vector | null {
  const out: number[] = [];
  for (let j = 0; j < texts.length; j++) {
    const x = parseNumber(texts[j] ?? '');
    if (x === null) { issues.push(e(code, { criterion: j })); return null; }
    out.push(x);
  }
  return out;
}

export function runProblem(p: Problem, opts: EngineOptions): RunResult {
  const m = p.alternatives.length, n = p.criteria.length;
  const inputIssues: Issue[] = [];
  const cellErrors: CellError[] = [];
  const sections: Section[] = [];
  const results: MethodResult[] = [];
  let weightsUsed: Vector | undefined;
  let criteriaPairwise: Matrix | undefined;
  let aggregate: AggregateValue | undefined;
  const done = (): RunResult => ({ inputIssues, cellErrors, sections, results, ...(weightsUsed ? { weights: weightsUsed } : {}), ...(criteriaPairwise ? { criteriaPairwise } : {}), ...(aggregate ? { aggregate } : {}) });

  if (m < 2) inputIssues.push(e('editor.tooFewAlternatives', { min: 2 }));
  if (n < 1) inputIssues.push(e('input.tooFewCols', { min: 1 }));
  p.alternatives.forEach((a, i) => { if (!a.trim()) inputIssues.push(e('editor.altNameEmpty', { row: i })); });
  p.criteria.forEach((c, j) => { if (!c.name.trim()) inputIssues.push(e('editor.critNameEmpty', { col: j })); });
  if (inputIssues.length) return done();

  // ── decision matrix ─────────────────────────────────────────
  const matrixNeeded = needsMatrix(p);
  let matrix: Matrix | null = null;
  let directions: Direction[] = p.criteria.map((c) => c.direction);
  if (matrixNeeded) {
    // only the columns whose local weights come from the values are read; the others get a neutral placeholder
    const unused = (j: number) => columnSource(p, j) !== 'values';
    const raw: (number | string)[][] = [];
    for (let i = 0; i < m; i++) {
      const row: (number | string)[] = [];
      for (let j = 0; j < n; j++) {
        const range = p.criteria[j]!.kind === 'qualitative' ? p.criteria[j]!.range : undefined;
        if (unused(j)) { row.push(range ? range.min : p.criteria[j]!.kind === 'qualitative' ? 'M' : 1); continue; }
        const text = p.values[i]?.[j] ?? '';
        if (text.trim() === '') { cellErrors.push({ row: i, col: j, code: 'editor.cell.empty' }); row.push(0); continue; }
        if (p.criteria[j]!.kind === 'qualitative' && !range) { row.push(text); continue; }
        const x = parseNumber(text);
        if (x === null) { cellErrors.push({ row: i, col: j, code: 'editor.cell.notNumber' }); row.push(0); }
        else if (range && (x < range.min || x > range.max)) { cellErrors.push({ row: i, col: j, code: 'editor.cell.outOfRange', params: { ...range } }); row.push(0); }
        else row.push(x);
      }
      raw.push(row);
    }
    if (cellErrors.length) {
      inputIssues.push(e('editor.cellsInvalid', { count: cellErrors.length }));
      return done();
    }
    const criteria: Criterion[] = p.criteria.map((c, j) => ({ id: `C${j + 1}`, name: c.name, kind: c.kind, direction: c.direction, ...(c.range ? { range: c.range } : {}) }));
    const q = quantify({ criteria, raw }, opts);
    if (p.criteria.some((c) => c.kind === 'qualitative') || !q.ok) sections.push(section('section.quantify', q));
    if (!q.ok) return done();
    matrix = q.value.matrix;
    directions = q.value.directions;
  }

  // ── weights ─────────────────────────────────────────────────
  const W = p.weights;
  let weights: Vector | null = null;
  // group AHP: decision makers 2…K combined with decision maker 1 by geometric mean (T §1-8-5)
  let pairwiseUsed: Matrix = W.pairwise;
  if ((W.kind === 'ahp' || W.kind === 'leastSquares') && W.experts.length > 0) {
    const K = W.experts.length + 1;
    let expertWeights: Vector | undefined;
    if (W.expertWeights.slice(0, K).some((x) => x.trim() !== '')) {
      const v = W.expertWeights.slice(0, K).map((x) => parseNumber(x));
      if (v.length < K || v.some((x) => x === null || x <= 0)) { inputIssues.push(e('group.badWeights')); return done(); }
      expertWeights = v as number[];
    }
    const g = groupPairwise({ matrices: [W.pairwise, ...W.experts], ...(expertWeights ? { expertWeights } : {}) }, opts);
    const sec = section('section.group', g);
    if (g.ok) {
      const a = groupAgreement({ matrices: [W.pairwise, ...W.experts], combined: g.value.combined, method: W.kind === 'ahp' ? W.ahpMethod : 'approximate' }, opts);
      if (a) sec.steps = [...sec.steps, agreementStep(a)];
    }
    sections.push(sec);
    if (!g.ok) return done();
    pairwiseUsed = g.value.combined;
  }
  criteriaPairwise = pairwiseUsed;
  let linmapRanking: Ranking | null = null;
  switch (W.kind) {
    case 'direct': {
      const v = parseVector(W.direct, 'editor.weightInvalid', inputIssues);
      if (v) weights = v; // the ranking methods report and normalise via prepareWeights
      break;
    }
    case 'entropy': {
      let lambda: Vector | undefined;
      if (W.useLambda) {
        const v = parseVector(W.lambda, 'editor.lambdaInvalid', inputIssues);
        if (!v) return done();
        lambda = v;
      }
      const o = entropyWeights({ matrix: matrix!, ...(lambda ? { lambda } : {}) }, opts);
      sections.push(section('section.entropy', o));
      if (o.ok) weights = o.value.adjusted?.w ?? o.value.w;
      break;
    }
    case 'ahp': {
      const o = ahpWeights({ matrix: pairwiseUsed, method: W.ahpMethod, labels: 'crit' }, opts);
      const c = o.ok ? ahpConsistency({ matrix: pairwiseUsed, w: o.value.w }, opts) : null;
      sections.push({ titleKey: 'section.ahpWeights', steps: [...o.steps, ...(c?.steps ?? [])], issues: [...o.issues, ...(c?.issues ?? [])], ...(o.ok && c?.ok ? {} : { failed: true }) });
      if (o.ok) weights = o.value.w;
      break;
    }
    case 'leastSquares': {
      const o = leastSquaresWeights({ matrix: pairwiseUsed }, opts);
      sections.push(section('section.leastSquares', o));
      if (o.ok) weights = o.value.w;
      break;
    }
    case 'linmap': {
      if (W.preferences.length === 0) { inputIssues.push(e('linmap.noPreferences')); return done(); }
      const kind: NormalizationKind = p.normalization === 'textbook' ? 'vector' : p.normalization;
      const o = linmap({ matrix: matrix!, directions, preferences: W.preferences, normalization: kind }, opts);
      sections.push(section('section.linmap', o));
      if (o.ok) { weights = o.value.w; linmapRanking = o.value.ranking; }
      break;
    }
  }
  if (inputIssues.length || !weights) return done();
  weightsUsed = weights;
  if (linmapRanking) results.push({ method: 'linmap', ranking: linmapRanking, scoreKey: 'linmap.S' });

  // ── ranking methods ────────────────────────────────────────
  const normalization = p.normalization === 'textbook' ? undefined : p.normalization;
  const negativeFormula = p.negativeFormula;
  if (p.methods.length === 0 && matrix && normalization) {
    sections.push(section('section.normalization', normalize({ matrix, directions, kind: normalization, negativeFormula }, opts)));
  }
  for (const method of p.methods) {
    if (method === 'ahp') {
      const criteria = W.kind === 'ahp' ? { pairwise: pairwiseUsed } : { weights };
      const subIssues: Issue[] = [];
      const alternatives: AhpLocalInput[] = p.criteria.map((_, j) => {
        const sub = p.altSub[j];
        if (sub) {
          const v = sub.weights.map((x) => parseNumber(x));
          if (v.some((x) => x === null || x < 0) || v.every((x) => x === 0)) subIssues.push(e('editor.subWeight', { criterion: j }));
          return { sub: { weights: v.map((x) => x ?? 0), items: sub.pairwise.map((m) => ({ pairwise: m })) } };
        }
        const pw = p.altPairwise[j];
        return pw ? { pairwise: pw } : { values: matrix!.map((r) => r[j]!), direction: directions[j]! };
      });
      if (subIssues.length) { inputIssues.push(...subIssues); return done(); }
      const o = ahpRank({ criteria, alternatives, method: W.kind === 'ahp' ? W.ahpMethod : 'approximate', revised: p.ahpRevised }, opts);
      sections.push(section('section.ahp', o));
      if (o.ok) results.push({ method, ranking: o.value.ranking, scoreKey: SCORE_KEY.ahp });
      continue;
    }
    if (method === 'anp') {
      if (p.criteria.some((_, j) => p.altSub[j])) { inputIssues.push(e('editor.anpSub')); return done(); }
      const o = anp({
        critByAlt: p.alternatives.map((_, i) => {
          const pw = p.anpPairwise[i];
          return pw ? { pairwise: pw } : { values: matrix![i]!, direction: 'positive' as const };
        }),
        altByCrit: p.criteria.map((_, j) => {
          const pw = p.altPairwise[j];
          return pw ? { pairwise: pw } : { values: matrix!.map((r) => r[j]!), direction: directions[j]! };
        }),
        method: W.kind === 'ahp' ? W.ahpMethod : 'approximate',
      }, opts);
      sections.push(section('section.anp', o));
      if (o.ok) results.push({ method, ranking: o.value.ranking, scoreKey: SCORE_KEY.anp });
      continue;
    }
    const input = { matrix: matrix!, directions, weights, ...(normalization ? { normalization } : {}), negativeFormula };
    const o = method === 'saw' ? saw(input, opts) : method === 'topsis' ? topsis(input, opts) : electre(input, opts);
    sections.push(section(`section.${method}`, o as Outcome<{ ranking: Ranking }>));
    if (o.ok) results.push({ method, ranking: o.value.ranking, scoreKey: SCORE_KEY[method] });
  }
  if (results.length >= 2) {
    const c = compareRankings(results.map((r) => ({ method: r.method, ranking: r.ranking })));
    sections.push({ titleKey: 'section.compare', steps: [c.step], issues: [] });
    const a = aggregateRankings(results.map((r) => ({ method: r.method, ranks: r.ranking.ranks })), opts);
    sections.push(section('section.aggregate', a));
    if (a.ok) aggregate = a.value;
  }
  return done();
}
