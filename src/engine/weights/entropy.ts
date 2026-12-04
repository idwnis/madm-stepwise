import type { EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { argMax, col, colSums, cols, rows, sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';

export interface EntropyInput {
  /** Quantified decision matrix (raw values, NOT normalized — T p.14–15). */
  matrix: Matrix;
  /** Optional subjective weights λ_j (T step 5, p.16). */
  lambda?: Vector;
}

export interface EntropyValue {
  colSums: Vector;
  P: Matrix;
  k: number;
  E: Vector;
  d: Vector;
  sumD: number;
  w: Vector;
  adjusted?: { lambdaW: Vector; sumLambdaW: number; w: Vector };
}

/** Shannon entropy weights, T §1-7 (p.13–20). Criterion direction plays no role (T p.16). */
export function entropyWeights(input: EntropyInput, opts: EngineOptions): Outcome<EntropyValue> {
  const a = input.matrix;
  const shape = checkMatrix(a);
  if (shape.length) return fail(shape);
  const m = rows(a), n = cols(a);
  if (m < 2) return fail([err('entropy.tooFewAlternatives')]);
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) if (a[i]![j]! < 0) return fail([err('entropy.negativeValue', { row: i, col: j })]);
  const sums = colSums(a);
  const zc = sums.findIndex((s) => s === 0);
  if (zc >= 0) return fail([err('entropy.zeroColumn', { col: zc })]);
  const { lambda } = input;
  if (lambda) {
    if (lambda.length !== n) return fail([err('weights.lengthMismatch', { expected: n })]);
    if (lambda.some((x) => !Number.isFinite(x) || x < 0)) return fail([err('weights.negative')]);
    if (sum(lambda) === 0) return fail([err('weights.allZero')]);
  }

  const r = makeRounder(opts.rounding);
  const dd = displayDecimals(opts);
  const P = a.map((row) => row.map((x, j) => r(x / sums[j]!)));
  const k = r(1 / Math.log(m));
  const plnp = (p: number) => (p === 0 ? 0 : p * Math.log(p)); // 0·ln0 := 0
  const E = Array.from({ length: n }, (_, j) => r(-k * sum(col(P, j).map(plnp))));
  const d = E.map((e) => r(1 - e));
  const sumD = r(sum(d));
  if (sumD <= 0) return fail([err('entropy.noInformation')]);
  const w = d.map((x) => r(x / sumD));
  const hasZeroP = P.some((row) => row.some((p) => p === 0));

  const steps: Step[] = [
    {
      id: 'entropy.p',
      titleKey: 'entropy.p.title',
      formula: 'p_{ij} = \\frac{a_{ij}}{\\sum_{i=1}^{m} a_{ij}}',
      substitutions: P.flatMap((row, i) => row.map((p, j) => ({
        target: { kind: 'cell' as const, row: i, col: j },
        latex: `p_{${i + 1}${j + 1}} = ${frac(num(a[i]![j]!, dd), num(sums[j]!, dd))} = ${num(p, dd)}`,
      }))),
      tables: [
        { id: 'input', titleKey: 'matrix.quantified', rowLabels: [...altLabels(m), keyLabel('stat.sum')], colLabels: critLabels(n), values: [...a, sums] },
        { id: 'P', titleKey: 'entropy.p.table', rowLabels: altLabels(m), colLabels: critLabels(n), values: P },
      ],
      explanation: { key: 'entropy.p.explain', params: {} },
    },
    {
      id: 'entropy.k',
      titleKey: 'entropy.k.title',
      formula: 'k = \\frac{1}{\\ln m}',
      substitutions: [{ target: { kind: 'scalar', name: 'k' }, latex: `k = ${frac('1', `\\ln ${m}`)} = ${num(k, dd)}` }],
      explanation: { key: 'entropy.k.explain', params: { m, k } },
    },
    {
      id: 'entropy.E',
      titleKey: 'entropy.E.title',
      formula: 'E_j = -k \\sum_{i=1}^{m} p_{ij} \\ln p_{ij}',
      substitutions: E.map((e, j) => ({
        target: { kind: 'col', col: j },
        latex: `E_{${j + 1}} = -${num(k, dd)}\\left[${col(P, j).map((p) => `${num(p, dd)}\\ln(${num(p, dd)})`).join(' + ')}\\right] = ${num(e, dd)}`,
      })),
      tables: [{ id: 'E', titleKey: 'entropy.E.table', rowLabels: [keyLabel('entropy.E')], colLabels: critLabels(n), values: [E] }],
      explanation: { key: 'entropy.E.explain', params: {} },
      notes: hasZeroP ? [{ key: 'entropy.note.zeroLogZero' }] : [],
    },
    {
      id: 'entropy.d',
      titleKey: 'entropy.d.title',
      formula: 'd_j = 1 - E_j',
      substitutions: d.map((x, j) => ({ target: { kind: 'col', col: j }, latex: `d_{${j + 1}} = 1 - ${num(E[j]!, dd)} = ${num(x, dd)}` })),
      tables: [{ id: 'd', titleKey: 'entropy.d.table', rowLabels: [keyLabel('entropy.d')], colLabels: [...critLabels(n), keyLabel('stat.sum')], values: [[...d, sumD]] }],
      explanation: { key: 'entropy.d.explain', params: { sumD } },
    },
    {
      id: 'entropy.w',
      titleKey: 'entropy.w.title',
      formula: 'w_j = \\frac{d_j}{\\sum_{j=1}^{n} d_j}',
      substitutions: w.map((x, j) => ({ target: { kind: 'col', col: j }, latex: `w_{${j + 1}} = ${frac(num(d[j]!, dd), num(sumD, dd))} = ${num(x, dd)}` })),
      tables: [{
        id: 'w', titleKey: 'weights.table', rowLabels: [keyLabel('weights.w')], colLabels: critLabels(n), values: [w],
        highlights: [{ row: 0, col: argMax(w), tag: 'max' }],
      }],
      explanation: { key: 'entropy.w.explain', params: { top: argMax(w), topW: w[argMax(w)]! } },
      notes: [{ key: 'entropy.note.dispersion' }],
    },
  ];

  let adjusted: EntropyValue['adjusted'];
  if (lambda) {
    const lambdaW = lambda.map((l, j) => r(l * w[j]!));
    const sumLambdaW = r(sum(lambdaW));
    const wAdj = lambdaW.map((x) => r(x / sumLambdaW));
    adjusted = { lambdaW, sumLambdaW, w: wAdj };
    steps.push({
      id: 'entropy.adjust',
      titleKey: 'entropy.adjust.title',
      formula: "w'_j = \\frac{\\lambda_j w_j}{\\sum_{j=1}^{n} \\lambda_j w_j}",
      substitutions: wAdj.map((x, j) => ({
        target: { kind: 'col', col: j },
        latex: `w'_{${j + 1}} = ${frac(`${num(lambda[j]!, dd)} \\times ${num(w[j]!, dd)}`, num(sumLambdaW, dd))} = ${frac(num(lambdaW[j]!, dd), num(sumLambdaW, dd))} = ${num(x, dd)}`,
      })),
      tables: [{
        id: 'adjust', titleKey: 'entropy.adjust.table',
        rowLabels: [keyLabel('weights.lambda'), keyLabel('weights.w'), keyLabel('weights.lambdaW'), keyLabel('weights.wAdjusted')],
        colLabels: [...critLabels(n), keyLabel('stat.sum')],
        values: [[...lambda, sum(lambda)], [...w, sum(w)], [...lambdaW, sumLambdaW], [...wAdj, sum(wAdj)]],
      }],
      explanation: { key: 'entropy.adjust.explain', params: { top: argMax(wAdj) } },
    });
  }

  return succeed({ colSums: sums, P, k, E, d, sumD, w, ...(adjusted ? { adjusted } : {}) }, steps);
}
