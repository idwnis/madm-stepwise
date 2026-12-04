import type { Direction, EngineOptions, Issue, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';
import { best, rankDescending, rankingTable, type Ranking } from '../core/ranking';
import { prepareWeights } from '../core/weightsInput';
import { groupStep } from '../preprocess/normalize';
import { ahpConsistency, ahpWeights, type AhpWeightMethod } from '../weights/ahp';

export type AhpCriteriaInput = { pairwise: Matrix } | { weights: Vector };
/** Per criterion: a pairwise matrix of the alternatives, or quantitative values (T Ex 1-9, 1-12). */
export type AhpLocalInput = { pairwise: Matrix } | { values: Vector; direction: Direction };

export interface AhpConsistencyEntry {
  /** -1 = criteria matrix, otherwise criterion index */
  criterion: number;
  IR?: number;
  acceptable?: boolean;
}

export interface AhpRankValue {
  criteriaWeights: Vector;
  /** local[i][j] = weight of alternative i with respect to criterion j */
  local: Matrix;
  consistency: AhpConsistencyEntry[];
  ranking: Ranking;
  best: number[];
}

/**
 * AHP with one level of criteria (T §1-8-4, p.40–51):
 * criteria weights → local weights of the alternatives per criterion → score_i = Σ_j w_j · local_ij.
 * Quantitative criteria need no pairwise comparison: values are normalized to sum 1, using 1/x for a
 * negative criterion (T p.52–53, p.66).
 */
export function ahpRank(
  input: { criteria: AhpCriteriaInput; alternatives: AhpLocalInput[]; method: AhpWeightMethod; revised?: boolean },
  opts: EngineOptions,
): Outcome<AhpRankValue> {
  const n = input.alternatives.length;
  if (n === 0) return fail([err('input.tooFewCols', { min: 1 })]);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const issues: Issue[] = [];
  const steps: Step[] = [];
  const consistency: AhpConsistencyEntry[] = [];

  // 1. criteria weights
  let cw: Vector;
  if ('pairwise' in input.criteria) {
    if (input.criteria.pairwise.length !== n) return fail([err('ahp.criteriaSizeMismatch', { expected: n })]);
    const o = ahpWeights({ matrix: input.criteria.pairwise, method: input.method, labels: 'crit' }, opts);
    if (!o.ok) return fail(o.issues.map((i) => ({ ...i, params: { ...i.params, matrix: 'criteria' } })));
    const c = ahpConsistency({ matrix: input.criteria.pairwise, w: o.value.w }, opts);
    if (!c.ok) return fail(c.issues);
    cw = o.value.w;
    consistency.push({ criterion: -1, ...(c.value.IR !== undefined ? { IR: c.value.IR } : {}), ...(c.value.acceptable !== undefined ? { acceptable: c.value.acceptable } : {}) });
    issues.push(...o.issues, ...c.issues);
    steps.push(groupStep('ahp.criteria', 'ahp.criteria', [...o.steps, ...c.steps]));
  } else {
    const W = prepareWeights(input.criteria.weights, n, opts);
    if (!W.ok) return fail(W.issues);
    cw = W.weights;
    issues.push(...W.issues);
    steps.push(groupStep('ahp.criteria', 'ahp.criteria', [W.step]));
  }

  // 2. local weights of the alternatives per criterion
  const columns: Vector[] = [];
  let m = -1;
  for (let j = 0; j < n; j++) {
    const a = input.alternatives[j]!;
    const size = 'pairwise' in a ? a.pairwise.length : a.values.length;
    if (m === -1) m = size;
    if (size !== m) return fail([err('ahp.alternativesSizeMismatch', { criterion: j, expected: m })]);
    if ('pairwise' in a) {
      const o = ahpWeights({ matrix: a.pairwise, method: input.method, labels: 'alt' }, opts);
      if (!o.ok) return fail(o.issues.map((i) => ({ ...i, params: { ...i.params, criterion: j } })));
      const c = ahpConsistency({ matrix: a.pairwise, w: o.value.w }, opts);
      if (!c.ok) return fail(c.issues);
      columns.push(o.value.w);
      consistency.push({ criterion: j, ...(c.value.IR !== undefined ? { IR: c.value.IR } : {}), ...(c.value.acceptable !== undefined ? { acceptable: c.value.acceptable } : {}) });
      issues.push(...o.issues.map((i) => ({ ...i, params: { ...i.params, criterion: j } })), ...c.issues.map((i) => ({ ...i, params: { ...i.params, criterion: j } })));
      steps.push(groupStep(`ahp.local.${j}`, 'ahp.local', [...o.steps, ...c.steps], { criterion: j }));
    } else {
      const bad = a.values.findIndex((x) => !(x > 0));
      if (bad >= 0) return fail([err('ahp.quantitativeNonPositive', { criterion: j, row: bad })]);
      const t = a.direction === 'positive' ? a.values : a.values.map((x) => 1 / x);
      const s = sum(t);
      const wloc = t.map((x) => r(x / s));
      columns.push(wloc);
      steps.push({
        id: `ahp.local.${j}`,
        titleKey: 'ahp.quantitative.title',
        formula: a.direction === 'positive' ? 'w_i = \\frac{x_i}{\\sum_i x_i}' : 'w_i = \\frac{1/x_i}{\\sum_i 1/x_i}',
        substitutions: wloc.map((x, i) => ({
          target: { kind: 'row', row: i },
          latex: `w_{${i + 1}} = ${a.direction === 'positive' ? frac(num(a.values[i]!, d), num(s, d)) : frac(`1/${num(a.values[i]!, d)}`, num(s, Math.max(d, 6)))} = ${num(x, d)}`,
        })),
        tables: [{ id: 'local', titleKey: 'ahp.local.table', rowLabels: altLabels(m), colLabels: [keyLabel('ahp.value'), keyLabel('ahp.localWeight')], values: wloc.map((x, i) => [a.values[i]!, x]) }],
        explanation: { key: 'ahp.quantitative.explain', params: { criterion: j, direction: a.direction } },
      });
    }
  }
  if (m < 1) return fail([err('input.tooFewRows', { min: 1 })]);

  // 2b. revised AHP (Belton & Gear, T §1-8-6): divide each local weight by the largest in its column
  if (input.revised) {
    const before: Matrix = Array.from({ length: m }, (_, i) => columns.map((c) => c[i]!));
    for (let j = 0; j < columns.length; j++) {
      const mx = Math.max(...columns[j]!);
      columns[j] = columns[j]!.map((x) => r(x / mx));
    }
    steps.push({
      id: 'ahp.revised',
      titleKey: 'ahp.revised.title',
      formula: "w'_{ij} = \\frac{w_{ij}}{\\max_i w_{ij}}",
      substitutions: columns.flatMap((c, j) => c.map((x, i) => ({
        target: { kind: 'cell' as const, row: i, col: j },
        latex: `w'_{${i + 1}${j + 1}} = ${frac(num(before[i]![j]!, d), num(Math.max(...before.map((row) => row[j]!)), d))} = ${num(x, d)}`,
      }))),
      tables: [{ id: 'revised', titleKey: 'ahp.revised.table', rowLabels: altLabels(m), colLabels: critLabels(n), values: Array.from({ length: m }, (_, i) => columns.map((c) => c[i]!)) }],
      explanation: { key: 'ahp.revised.explain', params: {} },
    });
  }

  // 3. synthesis
  const local: Matrix = Array.from({ length: m }, (_, i) => columns.map((c) => c[i]!));
  const scores = local.map((row) => r(sum(row.map((x, j) => x * cw[j]!))));
  const ranking = rankDescending(scores, opts);
  steps.push({
    id: 'ahp.synthesis',
    titleKey: 'ahp.synthesis.title',
    formula: 'score_i = \\sum_{j=1}^{n} w_j \\, w_{ij}^{\\text{local}}',
    substitutions: scores.map((s, i) => ({
      target: { kind: 'row', row: i },
      latex: `score_{${i + 1}} = ${local[i]!.map((x, j) => `${num(cw[j]!, d)} \\times ${num(x, d)}`).join(' + ')} = ${num(s, d)}`,
    })),
    tables: [
      { id: 'local', titleKey: 'ahp.localMatrix.table', rowLabels: [...altLabels(m), keyLabel('weights.w')], colLabels: critLabels(n), values: [...local, cw] },
      rankingTable(ranking, 'ahp.score'),
    ],
    explanation: {
      key: ranking.ties.some((t) => t.includes(ranking.order[0]!)) ? 'ranking.tieAtTop' : 'ahp.synthesis.explain',
      params: { best: ranking.order[0]!, score: scores[ranking.order[0]!]!, inconsistent: consistency.filter((c) => c.acceptable === false).length },
    },
  });
  return succeed({ criteriaWeights: cw, local, consistency, ranking, best: best(ranking) }, steps, issues);
}
