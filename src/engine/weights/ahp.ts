import type { EngineOptions, Issue, Matrix, Outcome, Step, Vector } from '../core/types';
import { critLabels, err, fail, keyLabel, succeed, warn } from '../core/outcome';
import { argMax, colSums, matVec, sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';
import { checkPairwise } from './pairwise';

/** Random inconsistency index IRI (T Table 1-18, p.44). */
export const IRI: Record<number, number> = { 1: 0, 2: 0, 3: 0.58, 4: 0.9, 5: 1.12, 6: 1.24, 7: 1.32, 8: 1.41, 9: 1.45, 10: 1.51 };
export const IR_THRESHOLD = 0.1;

export type AhpWeightMethod = 'approximate' | 'eigenvector';

export interface AhpWeightsValue {
  method: AhpWeightMethod;
  w: Vector;
  /** approximate method: column sums and the column-normalized matrix */
  colSums: Vector;
  normalized: Matrix;
  /** eigenvector method only */
  iterations?: number;
}

/**
 * Relative weights from a pairwise comparison matrix.
 * - 'approximate' (T p.43, 47–48, textbook default): normalize each column by its sum, average each row.
 * - 'eigenvector': principal right eigenvector by power iteration (exact; shown for comparison, PLAN Q4).
 * `labels` says whether rows are criteria or alternatives (only affects the trace).
 */
export function ahpWeights(
  input: { matrix: Matrix; method: AhpWeightMethod; labels?: 'crit' | 'alt' },
  opts: EngineOptions,
): Outcome<AhpWeightsValue> {
  const a = input.matrix;
  const check = checkPairwise(a);
  if (check.some((i) => i.severity === 'error')) return fail(check);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const n = a.length;
  const labels = critLabels(n).map((l) => (input.labels === 'alt' ? { kind: 'alt' as const, index: (l as { index: number }).index } : l));

  const sums = colSums(a).map(r);
  const normalized = a.map((row) => row.map((x, j) => r(x / sums[j]!)));

  const steps: Step[] = [
    {
      id: 'ahp.matrix',
      titleKey: 'ahp.matrix.title',
      tables: [{ id: 'pairwise', titleKey: 'ahp.matrix.table', rowLabels: [...labels, keyLabel('stat.sum')], colLabels: labels, values: [...a, sums] }],
      explanation: { key: 'ahp.matrix.explain', params: { n, comparisons: (n * (n - 1)) / 2 } },
      notes: [{ key: 'ahp.note.reciprocal' }],
    },
  ];

  if (input.method === 'approximate') {
    const w = normalized.map((row) => r(sum(row) / n));
    steps.push(
      {
        id: 'ahp.normalize',
        titleKey: 'ahp.normalize.title',
        formula: '\\bar{a}_{ij} = \\frac{a_{ij}}{\\sum_{i=1}^{n} a_{ij}}',
        substitutions: normalized.flatMap((row, i) => row.map((v, j) => ({
          target: { kind: 'cell' as const, row: i, col: j },
          latex: `\\bar{a}_{${i + 1}${j + 1}} = ${frac(num(a[i]![j]!, d), num(sums[j]!, d))} = ${num(v, d)}`,
        }))),
        tables: [{ id: 'normalized', titleKey: 'ahp.normalize.table', rowLabels: labels, colLabels: labels, values: normalized }],
        explanation: { key: 'ahp.normalize.explain', params: {} },
      },
      {
        id: 'ahp.average',
        titleKey: 'ahp.average.title',
        formula: 'w_i = \\frac{1}{n} \\sum_{j=1}^{n} \\bar{a}_{ij}',
        substitutions: w.map((x, i) => ({
          target: { kind: 'row', row: i },
          latex: `w_{${i + 1}} = \\frac{${normalized[i]!.map((v) => num(v, d)).join(' + ')}}{${n}} = ${num(x, d)}`,
        })),
        tables: [{ id: 'w', titleKey: 'weights.table', rowLabels: [keyLabel('weights.w')], colLabels: labels, values: [w], highlights: [{ row: 0, col: argMax(w), tag: 'max' }] }],
        explanation: { key: 'ahp.average.explain', params: { top: argMax(w), topW: w[argMax(w)]! } },
        notes: [{ key: 'ahp.note.approximateEigenvector' }],
      },
    );
    return succeed({ method: 'approximate', w, colSums: sums, normalized }, steps, check);
  }

  // Power iteration on a positive matrix (Perron–Frobenius guarantees convergence).
  let v: Vector = Array(n).fill(1 / n);
  let iterations = 0;
  for (; iterations < 10_000; iterations++) {
    const next = matVec(a, v);
    const s = sum(next);
    const nv = next.map((x) => x / s);
    const delta = Math.max(...nv.map((x, i) => Math.abs(x - v[i]!)));
    v = nv;
    if (delta < 1e-14) break;
  }
  const w = v.map(r);
  steps.push({
    id: 'ahp.eigenvector',
    titleKey: 'ahp.eigenvector.title',
    formula: 'A\\,w = \\lambda_{\\max}\\, w, \\qquad w^{(t+1)} = \\frac{A\\,w^{(t)}}{\\sum_i (A\\,w^{(t)})_i}',
    tables: [{ id: 'w', titleKey: 'weights.table', rowLabels: [keyLabel('weights.w')], colLabels: labels, values: [w], highlights: [{ row: 0, col: argMax(w), tag: 'max' }] }],
    explanation: { key: 'ahp.eigenvector.explain', params: { iterations, top: argMax(w) } },
    notes: [{ key: 'ahp.note.exactVsApproximate' }],
  });
  return succeed({ method: 'eigenvector', w, colSums: sums, normalized, iterations }, steps, check);
}

export interface ConsistencyValue {
  n: number;
  WSV?: Vector;
  CV?: Vector;
  lambdaMax?: number;
  II?: number;
  IRI?: number;
  IR?: number;
  /** undefined when it cannot be judged (n > 10, no IRI value) */
  acceptable?: boolean;
}

/** Consistency check, T p.43–44 and worked in p.50–51: WSV, CV, λmax, II, IR (≤ 0.10). */
export function ahpConsistency(input: { matrix: Matrix; w: Vector }, opts: EngineOptions): Outcome<ConsistencyValue> {
  const a = input.matrix;
  const check = checkPairwise(a);
  if (check.some((i) => i.severity === 'error')) return fail(check);
  const n = a.length;
  if (input.w.length !== n) return fail([err('weights.lengthMismatch', { expected: n })]);
  if (input.w.some((x) => !(x > 0))) return fail([err('weights.nonPositive')]);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const w = input.w;
  const issues: Issue[] = [...check];

  if (n <= 2) {
    return succeed({ n, IR: 0, II: 0, acceptable: true }, [{
      id: 'ahp.consistency.trivial',
      titleKey: 'ahp.consistency.title',
      explanation: { key: 'ahp.consistency.trivial', params: { n } },
    }], issues);
  }

  const WSV = matVec(a, w).map(r);
  const CV = WSV.map((x, i) => r(x / w[i]!));
  const lambdaMax = r(sum(CV) / n);
  const II = r((lambdaMax - n) / (n - 1));
  const iri = IRI[n];
  const steps: Step[] = [
    {
      id: 'ahp.wsv',
      titleKey: 'ahp.wsv.title',
      formula: 'WSV = D \\times W',
      substitutions: WSV.map((x, i) => ({
        target: { kind: 'row', row: i },
        latex: `WSV_{${i + 1}} = ${a[i]!.map((aij, j) => `${num(aij, d)} \\times ${num(w[j]!, d)}`).join(' + ')} = ${num(x, d)}`,
      })),
      explanation: { key: 'ahp.wsv.explain', params: {} },
    },
    {
      id: 'ahp.cv',
      titleKey: 'ahp.cv.title',
      formula: 'CV_i = \\frac{WSV_i}{w_i}',
      substitutions: CV.map((x, i) => ({ target: { kind: 'row', row: i }, latex: `CV_{${i + 1}} = ${frac(num(WSV[i]!, d), num(w[i]!, d))} = ${num(x, d)}` })),
      explanation: { key: 'ahp.cv.explain', params: {} },
    },
    {
      id: 'ahp.lambdaMax',
      titleKey: 'ahp.lambdaMax.title',
      formula: '\\lambda_{\\max} = \\frac{1}{n} \\sum_{i=1}^{n} CV_i',
      substitutions: [{ target: { kind: 'scalar', name: 'lambdaMax' }, latex: `\\lambda_{\\max} = \\frac{${CV.map((x) => num(x, d)).join(' + ')}}{${n}} = ${num(lambdaMax, d)}` }],
      explanation: { key: 'ahp.lambdaMax.explain', params: { lambdaMax, n } },
    },
    {
      id: 'ahp.II',
      titleKey: 'ahp.II.title',
      formula: 'II = \\frac{\\lambda_{\\max} - n}{n - 1}',
      substitutions: [{ target: { kind: 'scalar', name: 'II' }, latex: `II = ${frac(`${num(lambdaMax, d)} - ${n}`, `${n} - 1`)} = ${num(II, d)}` }],
      explanation: { key: 'ahp.II.explain', params: { II } },
    },
  ];

  if (iri === undefined) {
    issues.push(warn('ahp.noRandomIndex', { n }));
    return succeed({ n, WSV, CV, lambdaMax, II }, steps, issues);
  }
  const IR = r(II / iri);
  const acceptable = IR <= IR_THRESHOLD;
  steps.push({
    id: 'ahp.IR',
    titleKey: 'ahp.IR.title',
    formula: 'IR = \\frac{II}{IRI}',
    substitutions: [{ target: { kind: 'scalar', name: 'IR' }, latex: `IR = ${frac(num(II, d), num(iri, 2))} = ${num(IR, d)} ${acceptable ? '\\le' : '>'} 0.10` }],
    tables: [{ id: 'iri', titleKey: 'ahp.iri.table', rowLabels: [keyLabel('ahp.n'), keyLabel('ahp.iri')], colLabels: Object.keys(IRI).map((k) => keyLabel(`n.${k}`)), values: [Object.keys(IRI).map(Number), Object.values(IRI)], highlights: [{ row: 1, col: n - 1, tag: 'chosen' }] }],
    explanation: { key: acceptable ? 'ahp.IR.acceptable' : 'ahp.IR.revise', params: { IR, n, IRI: iri } },
  });
  if (!acceptable) issues.push(warn('ahp.inconsistent', { IR }));
  return succeed({ n, WSV, CV, lambdaMax, II, IRI: iri, IR, acceptable }, steps, issues);
}
