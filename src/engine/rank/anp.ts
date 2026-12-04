import type { EngineOptions, Issue, LabelRef, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';
import { best, rankDescending, rankingTable, type Ranking } from '../core/ranking';
import { groupStep } from '../preprocess/normalize';
import { ahpConsistency, ahpWeights, type AhpWeightMethod } from '../weights/ahp';
import type { AhpLeafInput } from './ahp';

export interface AnpConsistencyEntry { kind: 'critByAlt' | 'altByCrit'; index: number; IR?: number; acceptable?: boolean }

export interface AnpValue {
  /** column-stochastic supermatrix, order [criteria…, alternatives…] */
  supermatrix: Matrix;
  /** the odd power W^(2k+1) used as the limit */
  limit: Matrix;
  power: number;
  criteriaWeights: Vector;
  alternativeWeights: Vector;
  consistency: AnpConsistencyEntry[];
  ranking: Ranking;
  best: number[];
}

const matMul = (a: Matrix, b: Matrix): Matrix => a.map((row) => b[0]!.map((_, j) => row.reduce((s, x, k) => s + x * b[k]![j]!, 0)));
const maxDiff = (a: Matrix, b: Matrix) => Math.max(...a.flatMap((r, i) => r.map((x, j) => Math.abs(x - b[i]![j]!))));

/**
 * ANP with two clusters that depend on each other (T §1-8-7, Ex 1-12/1-13): the weights of the criteria
 * depend on the alternative, and the weights of the alternatives on the criterion. The column-stochastic
 * supermatrix W = [[0, P], [Q, 0]] is periodic, so the limit is taken over odd powers, W = lim W^(2k+1).
 *
 * `critByAlt[i]`: criteria weights with respect to alternative i (pairwise, or values: x_ij / Σ_j x_ij).
 * `altByCrit[j]`: alternative weights with respect to criterion j (pairwise, or values, 1/x for a negative criterion).
 */
export function anp(
  input: { critByAlt: AhpLeafInput[]; altByCrit: AhpLeafInput[]; method: AhpWeightMethod },
  opts: EngineOptions,
): Outcome<AnpValue> {
  const m = input.critByAlt.length, n = input.altByCrit.length;
  if (m < 2) return fail([err('input.tooFewRows', { min: 2 })]);
  if (n < 1) return fail([err('input.tooFewCols', { min: 1 })]);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const issues: Issue[] = [];
  const steps: Step[] = [];
  const consistency: AnpConsistencyEntry[] = [];

  type Local = { ok: true; w: Vector; steps: Step[] } | { ok: false; issues: Issue[] };
  const local = (a: AhpLeafInput, size: number, labels: 'alt' | 'crit', where: Record<string, number>, entry: Pick<AnpConsistencyEntry, 'kind' | 'index'>): Local => {
    if ('pairwise' in a) {
      if (a.pairwise.length !== size) return { ok: false, issues: [err('anp.sizeMismatch', where)] };
      const o = ahpWeights({ matrix: a.pairwise, method: input.method, labels }, opts);
      if (!o.ok) return { ok: false, issues: o.issues.map((i) => ({ ...i, params: { ...i.params, ...where } })) };
      const c = ahpConsistency({ matrix: a.pairwise, w: o.value.w }, opts);
      if (!c.ok) return { ok: false, issues: c.issues };
      consistency.push({ ...entry, ...(c.value.IR !== undefined ? { IR: c.value.IR } : {}), ...(c.value.acceptable !== undefined ? { acceptable: c.value.acceptable } : {}) });
      issues.push(...[...o.issues, ...c.issues].map((i) => ({ ...i, params: { ...i.params, ...where } })));
      return { ok: true, w: o.value.w, steps: [...o.steps, ...c.steps] };
    }
    if (a.values.length !== size) return { ok: false, issues: [err('anp.sizeMismatch', where)] };
    const bad = a.values.findIndex((x) => !(x > 0));
    if (bad >= 0) return { ok: false, issues: [err('anp.nonPositive', { ...where, index: bad })] };
    const t = a.direction === 'positive' ? a.values : a.values.map((x) => 1 / x);
    const s = sum(t);
    const w = t.map((x) => r(x / s));
    const lab: LabelRef[] = labels === 'alt' ? altLabels(size) : critLabels(size);
    return {
      ok: true, w, steps: [{
        id: 'anp.values',
        titleKey: 'anp.values.title',
        formula: a.direction === 'positive' ? 'w_k = \\frac{x_k}{\\sum_k x_k}' : 'w_k = \\frac{1/x_k}{\\sum_k 1/x_k}',
        substitutions: w.map((x, k) => ({
          target: { kind: 'row', row: k },
          latex: `w_{${k + 1}} = ${a.direction === 'positive' ? frac(num(a.values[k]!, d), num(s, d)) : frac(`1/${num(a.values[k]!, d)}`, num(s, Math.max(d, 6)))} = ${num(x, d)}`,
        })),
        tables: [{ id: 'local', titleKey: 'ahp.local.table', rowLabels: lab, colLabels: [keyLabel('ahp.value'), keyLabel('ahp.localWeight')], values: w.map((x, k) => [a.values[k]!, x]) }],
        explanation: { key: a.direction === 'positive' ? 'anp.values.share' : 'anp.values.inverse', params: where },
      }],
    };
  };

  // 1. criteria with respect to each alternative (columns of the alternatives in W)
  const P: Vector[] = [];
  for (let i = 0; i < m; i++) {
    const o = local(input.critByAlt[i]!, n, 'crit', { row: i }, { kind: 'critByAlt', index: i });
    if (!o.ok) return fail(o.issues);
    P.push(o.w);
    steps.push(groupStep(`anp.crit.${i}`, 'anp.critByAlt', o.steps, { row: i }));
  }
  // 2. alternatives with respect to each criterion (columns of the criteria in W)
  const Q: Vector[] = [];
  for (let j = 0; j < n; j++) {
    const o = local(input.altByCrit[j]!, m, 'alt', { criterion: j }, { kind: 'altByCrit', index: j });
    if (!o.ok) return fail(o.issues);
    Q.push(o.w);
    steps.push(groupStep(`anp.alt.${j}`, 'anp.altByCrit', o.steps, { criterion: j }));
  }

  // 3. supermatrix, order [C1…Cn, A1…Am]; column k holds the weights with respect to element k
  const N = n + m;
  const W: Matrix = Array.from({ length: N }, () => Array<number>(N).fill(0));
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) W[j]![n + i] = P[i]![j]!;
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) W[n + i]![j] = Q[j]![i]!;
  const labels: LabelRef[] = [...critLabels(n), ...altLabels(m)];
  steps.push({
    id: 'anp.supermatrix',
    titleKey: 'anp.supermatrix.title',
    formula: 'W = \\begin{bmatrix} 0 & W_{CA} \\\\ W_{AC} & 0 \\end{bmatrix}',
    tables: [{ id: 'W', titleKey: 'anp.supermatrix.table', rowLabels: labels, colLabels: labels, values: W }],
    explanation: { key: 'anp.supermatrix.explain', params: { n, m } },
  });

  // 4. limit over odd powers (W is periodic with period 2)
  const W2 = matMul(W, W);
  let cur = W, power = 1;
  const powers: { k: number; M: Matrix }[] = [];
  for (; power < 2001; power += 2) {
    const next = matMul(W2, cur);
    if (power === 1 || power === 3) powers.push({ k: power + 2, M: next });
    const done = maxDiff(next, cur) < 1e-10;
    cur = next;
    if (done) { power += 2; break; }
  }
  const limit = cur.map((row) => row.map((x) => r(x)));
  const criteriaWeights = Array.from({ length: n }, (_, j) => limit[j]![n]!);
  const alternativeWeights = Array.from({ length: m }, (_, i) => limit[n + i]![0]!);
  steps.push({
    id: 'anp.limit',
    titleKey: 'anp.limit.title',
    formula: 'W^{\\infty} = \\lim_{k \\to \\infty} W^{2k+1}',
    tables: [
      ...powers.slice(0, 1).map((p) => ({ id: `W${p.k}`, titleKey: 'anp.power.table', titleParams: { power: p.k }, rowLabels: labels, colLabels: labels, values: p.M.map((row) => row.map((x) => r(x))) })),
      { id: 'limit', titleKey: 'anp.limit.table', titleParams: { power }, rowLabels: labels, colLabels: labels, values: limit },
    ],
    explanation: { key: 'anp.limit.explain', params: { power } },
  });

  // 5. result
  const ranking = rankDescending(alternativeWeights, opts);
  steps.push({
    id: 'anp.result',
    titleKey: 'anp.result.title',
    tables: [
      { id: 'crit', titleKey: 'anp.criteriaWeights.table', rowLabels: critLabels(n), colLabels: [keyLabel('weights.w')], values: criteriaWeights.map((x) => [x]) },
      rankingTable(ranking, 'anp.weight'),
    ],
    explanation: {
      key: ranking.ties.some((t) => t.includes(ranking.order[0]!)) ? 'ranking.tieAtTop' : 'anp.result.explain',
      params: { best: ranking.order[0]!, score: alternativeWeights[ranking.order[0]!]!, top: criteriaWeights.indexOf(Math.max(...criteriaWeights)) },
    },
  });
  return succeed({ supermatrix: W, limit, power, criteriaWeights, alternativeWeights, consistency, ranking, best: best(ranking) }, steps, issues);
}
