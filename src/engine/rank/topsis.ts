import type { Direction, EngineOptions, Highlight, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { col, sum } from '../core/matrix';
import { displayDecimals, makeRounder, type Rounder } from '../core/rounding';
import { frac, num, pnum } from '../core/latex';
import { best, rankDescending, rankingTable, type Ranking } from '../core/ranking';
import { prepareWeights } from '../core/weightsInput';
import { groupStep, normalize } from '../preprocess/normalize';
import type { RankingInput } from './saw';

export interface WeightedMatrixValue {
  normalized: Matrix;
  effectiveDirections: Direction[];
  weights: Vector;
  V: Matrix;
}

/** Shared by TOPSIS and ELECTRE: normalize (vector by default) and form V = N · diag(w). */
export function weightedNormalized(input: RankingInput, opts: EngineOptions, prefix: string): Outcome<WeightedMatrixValue> {
  const shape = checkMatrix(input.matrix);
  if (shape.length) return fail(shape);
  const m = input.matrix.length, n = input.matrix[0]!.length;
  const W = prepareWeights(input.weights, n, opts);
  if (!W.ok) return fail(W.issues);
  const kind = input.normalization ?? 'vector';
  const norm = normalize({ matrix: input.matrix, directions: input.directions, kind, ...(input.negativeFormula ? { negativeFormula: input.negativeFormula } : {}) }, opts);
  if (!norm.ok) return fail(norm.issues);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const w = W.weights;
  const N = norm.value.normalized;
  const V = N.map((row) => row.map((x, j) => r(x * w[j]!)));
  const steps: Step[] = [
    groupStep(`${prefix}.normalize`, `${prefix}.normalize`, norm.steps, { kind }),
    W.step,
    {
      id: `${prefix}.V`,
      titleKey: 'weightedMatrix.title',
      formula: 'V = N \\times W_{n \\times n}, \\qquad v_{ij} = n_{ij}\\, w_j',
      substitutions: V.flatMap((row, i) => row.map((v, j) => ({
        target: { kind: 'cell' as const, row: i, col: j },
        latex: `v_{${i + 1}${j + 1}} = ${num(N[i]![j]!, d)} \\times ${num(w[j]!, d)} = ${num(v, d)}`,
      }))),
      tables: [{ id: 'V', titleKey: 'weightedMatrix.table', rowLabels: altLabels(m), colLabels: critLabels(n), values: V }],
      explanation: { key: 'weightedMatrix.explain', params: {} },
    },
  ];
  return succeed({ normalized: N, effectiveDirections: norm.value.effectiveDirections, weights: w, V }, steps, [...W.issues, ...norm.issues]);
}

export interface TopsisValue extends WeightedMatrixValue {
  idealPos: Vector;
  idealNeg: Vector;
  dPos: Vector;
  dNeg: Vector;
  ranking: Ranking;
  best: number[];
}

const dist = (row: Vector, ideal: Vector, r: Rounder) => r(Math.sqrt(sum(row.map((v, j) => (v - ideal[j]!) ** 2))));

/** TOPSIS, T §1-8-2 (p.24–30). */
export function topsis(input: RankingInput, opts: EngineOptions): Outcome<TopsisValue> {
  const base = weightedNormalized(input, opts, 'topsis');
  if (!base.ok) return base;
  const { V, effectiveDirections: dirs } = base.value;
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const m = V.length, n = V[0]!.length;

  const idealPos = Array.from({ length: n }, (_, j) => (dirs[j] === 'positive' ? Math.max : Math.min)(...col(V, j)));
  const idealNeg = Array.from({ length: n }, (_, j) => (dirs[j] === 'positive' ? Math.min : Math.max)(...col(V, j)));
  const dPos = V.map((row) => dist(row, idealPos, r));
  const dNeg = V.map((row) => dist(row, idealNeg, r));
  const zero = dPos.findIndex((x, i) => x + dNeg[i]! === 0);
  if (zero >= 0) return fail([err('topsis.identicalAlternatives', { row: zero })], base.steps);
  const CL = dPos.map((p, i) => r(dNeg[i]! / (dNeg[i]! + p)));
  const ranking = rankDescending(CL, opts);

  const highlights: Highlight[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) {
    if (V[i]![j] === idealPos[j]) highlights.push({ row: i, col: j, tag: 'ideal' });
    else if (V[i]![j] === idealNeg[j]) highlights.push({ row: i, col: j, tag: 'antiIdeal' });
  }
  const distSub = (sign: '+' | '-', ideal: Vector, out: Vector) => out.map((x, i) => ({
    target: { kind: 'row' as const, row: i },
    latex: `d_{${i + 1}}^{${sign}} = \\sqrt{${V[i]!.map((v, j) => `(${num(v, d)} - ${pnum(ideal[j]!, d)})^2`).join(' + ')}} = ${num(x, d)}`,
  }));

  const steps: Step[] = [
    ...base.steps,
    {
      id: 'topsis.ideals',
      titleKey: 'topsis.ideals.title',
      formula: 'V^{+} = \\{\\max_i v_{ij} \\mid j \\in J^{+};\\; \\min_i v_{ij} \\mid j \\in J^{-}\\}, \\qquad V^{-} = \\{\\min_i v_{ij} \\mid j \\in J^{+};\\; \\max_i v_{ij} \\mid j \\in J^{-}\\}',
      tables: [
        { id: 'V', titleKey: 'weightedMatrix.table', rowLabels: altLabels(m), colLabels: critLabels(n), values: V, highlights },
        { id: 'ideals', titleKey: 'topsis.ideals.table', rowLabels: [keyLabel('topsis.idealPos'), keyLabel('topsis.idealNeg')], colLabels: critLabels(n), values: [idealPos, idealNeg] },
      ],
      explanation: { key: 'topsis.ideals.explain', params: { negatives: dirs.filter((x) => x === 'negative').length } },
    },
    {
      id: 'topsis.distances',
      titleKey: 'topsis.distances.title',
      formula: 'd_i^{+} = \\sqrt{\\sum_{j=1}^{n} (v_{ij} - v_j^{+})^2}, \\qquad d_i^{-} = \\sqrt{\\sum_{j=1}^{n} (v_{ij} - v_j^{-})^2}',
      substitutions: [...distSub('+', idealPos, dPos), ...distSub('-', idealNeg, dNeg)],
      tables: [{ id: 'd', titleKey: 'topsis.distances.table', rowLabels: altLabels(m), colLabels: [keyLabel('topsis.dPos'), keyLabel('topsis.dNeg')], values: dPos.map((p, i) => [p, dNeg[i]!]) }],
      explanation: { key: 'topsis.distances.explain', params: {} },
      notes: [{ key: 'topsis.note.indexFixed' }],
    },
    {
      id: 'topsis.closeness',
      titleKey: 'topsis.closeness.title',
      formula: 'CL_i^{*} = \\frac{d_i^{-}}{d_i^{-} + d_i^{+}}',
      substitutions: CL.map((c, i) => ({ target: { kind: 'row', row: i }, latex: `CL_{${i + 1}}^{*} = ${frac(num(dNeg[i]!, d), `${num(dNeg[i]!, d)} + ${num(dPos[i]!, d)}`)} = ${num(c, d)}` })),
      tables: [rankingTable(ranking, 'topsis.CL')],
      explanation: {
        key: ranking.ties.some((t) => t.includes(ranking.order[0]!)) ? 'ranking.tieAtTop' : 'topsis.closeness.explain',
        params: { best: ranking.order[0]!, score: CL[ranking.order[0]!]! },
      },
    },
  ];
  return succeed({ ...base.value, idealPos, idealNeg, dPos, dNeg, ranking, best: best(ranking) }, steps, base.issues);
}
