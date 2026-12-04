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
export type AhpLeafInput = { pairwise: Matrix } | { values: Vector; direction: Direction };
/**
 * A criterion split into sub-criteria (T Ex 1-9): direct importance of each sub-criterion
 * plus a leaf input per sub-criterion; the criterion's local weights are Σ_k v_k · w_ik.
 */
export type AhpSubInput = { sub: { weights: Vector; items: AhpLeafInput[] } };
export type AhpLocalInput = AhpLeafInput | AhpSubInput;

export interface AhpConsistencyEntry {
  /** -1 = criteria matrix, otherwise criterion index */
  criterion: number;
  /** sub-criterion index, when the matrix belongs to a sub-criterion */
  sub?: number;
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

  // 2. local weights of the alternatives per criterion (or per sub-criterion, then combined)
  const columns: Vector[] = [];
  let m = -1;
  type Leaf = { ok: true; column: Vector; steps: Step[] } | { ok: false; issues: Issue[] };
  const leaf = (a: AhpLeafInput, j: number, k?: number): Leaf => {
    const where: Record<string, number> = k === undefined ? { criterion: j } : { criterion: j, sub: k };
    const id = k === undefined ? `ahp.local.${j}` : `ahp.local.${j}.${k}`;
    if ('pairwise' in a) {
      const o = ahpWeights({ matrix: a.pairwise, method: input.method, labels: 'alt' }, opts);
      if (!o.ok) return { ok: false, issues: o.issues.map((i) => ({ ...i, params: { ...i.params, ...where } })) };
      const c = ahpConsistency({ matrix: a.pairwise, w: o.value.w }, opts);
      if (!c.ok) return { ok: false, issues: c.issues };
      consistency.push({ criterion: j, ...(k === undefined ? {} : { sub: k }), ...(c.value.IR !== undefined ? { IR: c.value.IR } : {}), ...(c.value.acceptable !== undefined ? { acceptable: c.value.acceptable } : {}) });
      issues.push(...o.issues.map((i) => ({ ...i, params: { ...i.params, ...where } })), ...c.issues.map((i) => ({ ...i, params: { ...i.params, ...where } })));
      return { ok: true, column: o.value.w, steps: [groupStep(id, k === undefined ? 'ahp.local' : 'ahp.subLocal', [...o.steps, ...c.steps], where)] };
    }
    const bad = a.values.findIndex((x) => !(x > 0));
    if (bad >= 0) return { ok: false, issues: [err('ahp.quantitativeNonPositive', { ...where, row: bad })] };
    const t = a.direction === 'positive' ? a.values : a.values.map((x) => 1 / x);
    const s = sum(t);
    const wloc = t.map((x) => r(x / s));
    return {
      ok: true, column: wloc, steps: [{
        id,
        titleKey: 'ahp.quantitative.title',
        formula: a.direction === 'positive' ? 'w_i = \\frac{x_i}{\\sum_i x_i}' : 'w_i = \\frac{1/x_i}{\\sum_i 1/x_i}',
        substitutions: wloc.map((x, i) => ({
          target: { kind: 'row', row: i },
          latex: `w_{${i + 1}} = ${a.direction === 'positive' ? frac(num(a.values[i]!, d), num(s, d)) : frac(`1/${num(a.values[i]!, d)}`, num(s, Math.max(d, 6)))} = ${num(x, d)}`,
        })),
        tables: [{ id: 'local', titleKey: 'ahp.local.table', rowLabels: altLabels(wloc.length), colLabels: [keyLabel('ahp.value'), keyLabel('ahp.localWeight')], values: wloc.map((x, i) => [a.values[i]!, x]) }],
        explanation: { key: k === undefined ? 'ahp.quantitative.explain' : 'ahp.quantitative.explainSub', params: { ...where, direction: a.direction } },
      }],
    };
  };
  const sizeOf = (a: AhpLeafInput) => ('pairwise' in a ? a.pairwise.length : a.values.length);
  for (let j = 0; j < n; j++) {
    const a = input.alternatives[j]!;
    const leaves = 'sub' in a ? a.sub.items : [a];
    for (const x of leaves) {
      if (m === -1) m = sizeOf(x);
      if (sizeOf(x) !== m) return fail([err('ahp.alternativesSizeMismatch', { criterion: j, expected: m })]);
    }
    if (!('sub' in a)) {
      const o = leaf(a, j);
      if (!o.ok) return fail(o.issues);
      columns.push(o.column);
      steps.push(...o.steps);
      continue;
    }
    const K = a.sub.items.length;
    if (K === 0 || a.sub.weights.length !== K) return fail([err('ahp.subSizeMismatch', { criterion: j })]);
    if (a.sub.weights.some((v) => !Number.isFinite(v) || v < 0) || sum(a.sub.weights) === 0) return fail([err('ahp.subBadWeights', { criterion: j })]);
    const vs = sum(a.sub.weights);
    const v = Math.abs(vs - 1) > 0.005 ? a.sub.weights.map((x) => r(x / vs)) : a.sub.weights;
    const children: Step[] = [];
    const subCols: Vector[] = [];
    for (let k = 0; k < K; k++) {
      const o = leaf(a.sub.items[k]!, j, k);
      if (!o.ok) return fail(o.issues);
      subCols.push(o.column);
      children.push(...o.steps);
    }
    const combined = Array.from({ length: m }, (_, i) => r(sum(subCols.map((c, k) => v[k]! * c[i]!))));
    const subLabels = Array.from({ length: K }, (_, k) => keyLabel(`sub.${j}.${k}`));
    children.push({
      id: `ahp.subCombine.${j}`,
      titleKey: 'ahp.subCombine.title',
      formula: 'w_{ij} = \\sum_{k} v_k \\, w_{ik}',
      substitutions: combined.map((x, i) => ({
        target: { kind: 'row', row: i },
        latex: `w_{${i + 1}} = ${subCols.map((c, k) => `${num(v[k]!, d)} \\times ${num(c[i]!, d)}`).join(' + ')} = ${num(x, d)}`,
      })),
      tables: [{ id: 'sub', titleKey: 'ahp.subCombine.table', rowLabels: [...altLabels(m), keyLabel('ahp.subWeight')], colLabels: [...subLabels, keyLabel('ahp.combined')],
        values: [...combined.map((x, i) => [...subCols.map((c) => c[i]!), x]), [...v, sum(v)]] }],
      explanation: { key: vs === sum(v) ? 'ahp.subCombine.explain' : 'ahp.subCombine.explainRenorm', params: { criterion: j, sum: vs } },
    });
    columns.push(combined);
    steps.push(groupStep(`ahp.local.${j}`, 'ahp.subTree', children, { criterion: j, count: K }));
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
