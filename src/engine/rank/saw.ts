import type { Direction, EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, fail, succeed } from '../core/outcome';
import { sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { num } from '../core/latex';
import { best, rankDescending, rankingTable, type Ranking } from '../core/ranking';
import { prepareWeights } from '../core/weightsInput';
import { groupStep, normalize, type NormalizationKind } from '../preprocess/normalize';
import type { NegativeFormula } from '../preprocess/linear';

export interface RankingInput {
  /** Quantified decision matrix. */
  matrix: Matrix;
  directions: Direction[];
  weights: Vector;
  normalization?: NormalizationKind;
  negativeFormula?: NegativeFormula | 'auto';
}

export interface SawValue {
  normalized: Matrix;
  effectiveDirections: Direction[];
  weights: Vector;
  /** n_ij·w_j (negated for a negative criterion that the normalization left as "smaller is better") */
  weighted: Matrix;
  ranking: Ranking;
  best: number[];
}

/**
 * SAW, T §1-8-1 (p.21–24): linear normalization (textbook default), S_i = Σ_j n_ij w_j, choose max.
 * If the chosen normalization keeps a criterion negative (vector / none), its term is subtracted —
 * a non-textbook extension needed because students may mix methods freely (PLAN Q9).
 */
export function saw(input: RankingInput, opts: EngineOptions): Outcome<SawValue> {
  const shape = checkMatrix(input.matrix);
  if (shape.length) return fail(shape);
  const m = input.matrix.length, n = input.matrix[0]!.length;
  const W = prepareWeights(input.weights, n, opts);
  if (!W.ok) return fail(W.issues);
  const kind = input.normalization ?? 'linear';
  const norm = normalize({ matrix: input.matrix, directions: input.directions, kind, ...(input.negativeFormula ? { negativeFormula: input.negativeFormula } : {}) }, opts);
  if (!norm.ok) return fail(norm.issues);
  const { normalized, effectiveDirections } = norm.value;
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const w = W.weights;
  const sign = effectiveDirections.map((x) => (x === 'negative' ? -1 : 1));
  const weighted = normalized.map((row) => row.map((x, j) => r(sign[j]! * x * w[j]!)));
  const scores = weighted.map((row) => r(sum(row)));
  const ranking = rankDescending(scores, opts);
  const subtracted = sign.some((s) => s < 0);

  const steps: Step[] = [
    groupStep('saw.normalize', 'saw.normalize', norm.steps, { kind }),
    W.step,
    {
      id: 'saw.weighted',
      titleKey: 'saw.weighted.title',
      formula: subtracted ? 'S_i = \\sum_{j \\in J^{+}} w_j n_{ij} - \\sum_{j \\in J^{-}} w_j n_{ij}' : 'S_i = \\sum_{j=1}^{n} w_j\\, n_{ij}',
      substitutions: scores.map((s, i) => ({
        target: { kind: 'row', row: i },
        latex: `S_{${i + 1}} = ${normalized[i]!.map((x, j) => `${j > 0 || sign[j]! < 0 ? (sign[j]! < 0 ? '- ' : '+ ') : ''}${num(w[j]!, d)} \\times ${num(x, d)}`).join(' ')} = ${num(s, d)}`,
      })),
      tables: [{ id: 'weighted', titleKey: 'saw.weighted.table', rowLabels: altLabels(m), colLabels: critLabels(n), values: weighted }],
      explanation: { key: 'saw.weighted.explain', params: {} },
      notes: subtracted ? [{ key: 'saw.note.negativeSubtracted' }] : [],
    },
    {
      id: 'saw.rank',
      titleKey: 'saw.rank.title',
      formula: 'A^{*} = \\left\\{ A_i \\;\\middle|\\; \\max_i \\sum_{j=1}^{n} n_{ij} w_j \\right\\}',
      tables: [rankingTable(ranking, 'saw.score')],
      explanation: {
        key: ranking.ties.some((t) => t.includes(ranking.order[0]!)) ? 'ranking.tieAtTop' : 'saw.rank.explain',
        params: { best: ranking.order[0]!, score: scores[ranking.order[0]!]! },
      },
    },
  ];
  return succeed({ normalized, effectiveDirections, weights: w, weighted, ranking, best: best(ranking) }, steps, [...W.issues, ...norm.issues]);
}
