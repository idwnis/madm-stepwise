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
import { ahpRank, type AhpLocalInput } from '../engine/rank/ahp';
import { compareRankings } from '../engine/rank/compare';
import { parseNumber, type MethodId, type Problem } from './model';

export interface Section { titleKey: string; steps: Step[]; issues: Issue[]; failed?: boolean }
export interface MethodResult { method: MethodId | 'linmap'; ranking: Ranking; scoreKey: string }
export interface CellError { row: number; col: number; code: string }
export interface RunResult {
  /** problems with the input itself (shown next to the editor) */
  inputIssues: Issue[];
  cellErrors: CellError[];
  sections: Section[];
  results: MethodResult[];
}

const SCORE_KEY: Record<MethodId, string> = { saw: 'saw.score', topsis: 'topsis.CL', electre: 'electre.net', ahp: 'ahp.score' };
const e = (code: string, params?: Issue['params']): Issue => ({ code, severity: 'error', ...(params ? { params } : {}) });

const section = <T,>(titleKey: string, o: Outcome<T>): Section => ({ titleKey, steps: o.steps, issues: o.issues, ...(o.ok ? {} : { failed: true }) });

/** Does the pipeline need the decision matrix? (AHP with pairwise comparisons for every criterion does not.) */
export function needsMatrix(p: Problem): boolean {
  if (p.methods.some((m) => m !== 'ahp')) return true;
  if (p.weights.kind === 'entropy' || p.weights.kind === 'linmap') return true;
  if (p.methods.includes('ahp') && p.altPairwise.some((m) => m === null)) return true;
  return p.methods.length === 0;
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
  const done = () => ({ inputIssues, cellErrors, sections, results });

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
    const raw: (number | string)[][] = [];
    for (let i = 0; i < m; i++) {
      const row: (number | string)[] = [];
      for (let j = 0; j < n; j++) {
        const text = p.values[i]?.[j] ?? '';
        if (text.trim() === '') { cellErrors.push({ row: i, col: j, code: 'editor.cell.empty' }); row.push(0); continue; }
        if (p.criteria[j]!.kind === 'qualitative') { row.push(text); continue; }
        const x = parseNumber(text);
        if (x === null) { cellErrors.push({ row: i, col: j, code: 'editor.cell.notNumber' }); row.push(0); } else row.push(x);
      }
      raw.push(row);
    }
    if (cellErrors.length) {
      inputIssues.push(e('editor.cellsInvalid', { count: cellErrors.length }));
      return done();
    }
    const criteria: Criterion[] = p.criteria.map((c, j) => ({ id: `C${j + 1}`, name: c.name, kind: c.kind, direction: c.direction }));
    const q = quantify({ criteria, raw }, opts);
    if (p.criteria.some((c) => c.kind === 'qualitative') || !q.ok) sections.push(section('section.quantify', q));
    if (!q.ok) return done();
    matrix = q.value.matrix;
    directions = q.value.directions;
  }

  // ── weights ─────────────────────────────────────────────────
  const W = p.weights;
  let weights: Vector | null = null;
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
      const o = ahpWeights({ matrix: W.pairwise, method: W.ahpMethod, labels: 'crit' }, opts);
      const c = o.ok ? ahpConsistency({ matrix: W.pairwise, w: o.value.w }, opts) : null;
      sections.push({ titleKey: 'section.ahpWeights', steps: [...o.steps, ...(c?.steps ?? [])], issues: [...o.issues, ...(c?.issues ?? [])], ...(o.ok && c?.ok ? {} : { failed: true }) });
      if (o.ok) weights = o.value.w;
      break;
    }
    case 'leastSquares': {
      const o = leastSquaresWeights({ matrix: W.pairwise }, opts);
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
  if (linmapRanking) results.push({ method: 'linmap', ranking: linmapRanking, scoreKey: 'linmap.S' });

  // ── ranking methods ────────────────────────────────────────
  const normalization = p.normalization === 'textbook' ? undefined : p.normalization;
  const negativeFormula = p.negativeFormula;
  if (p.methods.length === 0 && matrix && normalization) {
    sections.push(section('section.normalization', normalize({ matrix, directions, kind: normalization, negativeFormula }, opts)));
  }
  for (const method of p.methods) {
    if (method === 'ahp') {
      const criteria = W.kind === 'ahp' ? { pairwise: W.pairwise } : { weights };
      const alternatives: AhpLocalInput[] = p.criteria.map((_, j) => {
        const pw = p.altPairwise[j];
        return pw ? { pairwise: pw } : { values: matrix!.map((r) => r[j]!), direction: directions[j]! };
      });
      const o = ahpRank({ criteria, alternatives, method: W.kind === 'ahp' ? W.ahpMethod : 'approximate' }, opts);
      sections.push(section('section.ahp', o));
      if (o.ok) results.push({ method, ranking: o.value.ranking, scoreKey: SCORE_KEY.ahp });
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
  }
  return done();
}
