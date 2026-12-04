/**
 * Group AHP (T §1-8-5, p.57–59, Ex 1-10): combine the pairwise matrices of K decision makers
 * element by element with the geometric mean, optionally weighted by the experts' importance:
 *   x'_ij = (Π_l x_ijl)^(1/K)      or      x'_ij = (Π_l x_ijl^{m_l})^(1/Σm_l)
 */
import type { EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { err, fail, keyLabel, succeed } from '../core/outcome';
import { displayDecimals, makeRounder } from '../core/rounding';
import { num } from '../core/latex';
import { checkPairwise } from './pairwise';
import { ahpConsistency, ahpWeights, type AhpWeightMethod } from './ahp';

export interface GroupValue { combined: Matrix; expertWeights: Vector }

export function groupPairwise(input: { matrices: Matrix[]; expertWeights?: Vector; labels?: 'crit' | 'alt' }, opts: EngineOptions): Outcome<GroupValue> {
  const K = input.matrices.length;
  if (K < 1) return fail([err('group.noExperts')]);
  const n = input.matrices[0]!.length;
  for (let l = 0; l < K; l++) {
    const issues = checkPairwise(input.matrices[l]!);
    if (issues.some((i) => i.severity === 'error')) return fail(issues.map((i) => ({ ...i, params: { ...i.params, expert: l + 1 } })));
    if (input.matrices[l]!.length !== n) return fail([err('group.sizeMismatch')]);
  }
  const m = input.expertWeights ?? Array<number>(K).fill(1);
  if (m.length !== K || m.some((x) => !(x > 0))) return fail([err('group.badWeights')]);
  const weighted = input.expertWeights !== undefined && m.some((x) => x !== m[0]);
  const sumM = m.reduce((a, b) => a + b, 0);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const lab = input.labels ?? 'crit';
  const labels = Array.from({ length: n }, (_, index) => ({ kind: lab, index }) as const);

  const combined: Matrix = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => {
    if (i === j) return 1;
    const logs = input.matrices.reduce((s, X, l) => s + m[l]! * Math.log(X[i]![j]!), 0);
    return r(Math.exp(logs / sumM));
  }));
  // each cell is computed directly, as in the book; the geometric mean of reciprocals is the reciprocal

  const ratio = (x: number) => (x >= 1 || Math.abs(1 / x - Math.round(1 / x)) > 1e-9 ? num(x, d) : `\\tfrac{1}{${Math.round(1 / x)}}`);
  const steps: Step[] = [
    {
      id: 'group.experts',
      titleKey: 'group.experts.title',
      tables: input.matrices.map((X, l) => ({ id: `expert-${l}`, titleKey: 'group.expert.table', titleParams: { expert: l + 1, weight: m[l]! }, rowLabels: [...labels], colLabels: [...labels], values: X.map((row) => [...row]) })),
      explanation: { key: weighted ? 'group.experts.weighted' : 'group.experts.explain', params: { experts: K } },
    },
    {
      id: 'group.combine',
      titleKey: 'group.combine.title',
      formula: weighted ? "x'_{ij} = \\Big(\\prod_{l=1}^{K} x_{ijl}^{\\,m_l}\\Big)^{1/\\sum_l m_l}" : "x'_{ij} = \\Big(\\prod_{l=1}^{K} x_{ijl}\\Big)^{1/K}",
      substitutions: combined.flatMap((row, i) => row.flatMap((x, j) => (j <= i ? [] : [{
        target: { kind: 'cell' as const, row: i, col: j },
        latex: `x'_{${i + 1}${j + 1}} = \\Big(${input.matrices.map((X, l) => (weighted ? `${ratio(X[i]![j]!)}^{${num(m[l]!, d)}}` : ratio(X[i]![j]!))).join(' \\times ')}\\Big)^{1/${num(sumM, d)}} = ${num(x, d)}`,
      }]))),
      tables: [{ id: 'combined', titleKey: 'group.combined.table', rowLabels: [...labels], colLabels: [...labels], values: combined.map((row) => [...row]) }],
      explanation: { key: 'group.combine.explain', params: { experts: K } },
      notes: [{ key: 'group.note.consistency' }],
    },
  ];
  return succeed({ combined, expertWeights: m }, steps);
}

export interface Agreement {
  /** weights of each decision maker on their own */
  weights: Vector[];
  /** IR of each decision maker's matrix (undefined for n <= 2) */
  IR: (number | undefined)[];
  /** weights from the combined matrix */
  group: Vector;
  /** distance of each decision maker from the group: ½ Σ_j |w_jl − w_j| (0 = same view, 1 = opposite) */
  distance: Vector;
}

/**
 * How close are the decision makers? Each one's own weights and IR next to the group's weights,
 * and the share of weight that would have to move for that person to agree with the group.
 */
export function groupAgreement(input: { matrices: Matrix[]; combined: Matrix; method: AhpWeightMethod }, opts: EngineOptions): Agreement | null {
  const own = (a: Matrix) => {
    const o = ahpWeights({ matrix: a, method: input.method }, opts);
    if (!o.ok) return null;
    const c = ahpConsistency({ matrix: a, w: o.value.w }, opts);
    return { w: o.value.w, IR: c.ok && a.length > 2 ? c.value.IR : undefined };
  };
  const g = own(input.combined);
  if (!g) return null;
  const each = input.matrices.map(own);
  if (each.some((x) => !x)) return null;
  const r = makeRounder(opts.rounding);
  const weights = each.map((x) => x!.w);
  return {
    weights,
    IR: each.map((x) => x!.IR),
    group: g.w,
    distance: weights.map((w) => r(w.reduce((s, x, j) => s + Math.abs(x - g.w[j]!), 0) / 2)),
  };
}

/** The agreement as a solution step. */
export function agreementStep(a: Agreement): Step {
  const n = a.group.length;
  const K = a.weights.length;
  const far = a.distance.indexOf(Math.max(...a.distance));
  const close = a.distance.indexOf(Math.min(...a.distance));
  const hasIR = a.IR.some((x) => x !== undefined);
  return {
    id: 'group.agreement',
    titleKey: 'group.agreement.title',
    formula: 'd_l = \\tfrac{1}{2} \\sum_{j} \\left| w_{jl} - w_j \\right|',
    tables: [{
      id: 'agreement',
      titleKey: 'group.agreement.table',
      rowLabels: [...Array.from({ length: K }, (_, l) => keyLabel(`dm.${l}`)), keyLabel('group.groupRow')],
      colLabels: [...Array.from({ length: n }, (_, index) => ({ kind: 'crit' as const, index })), ...(hasIR ? [keyLabel('group.ir')] : []), keyLabel('group.distance')],
      values: [
        ...a.weights.map((w, l) => [...w, ...(hasIR ? [a.IR[l] ?? null] : []), a.distance[l]!]),
        [...a.group, ...(hasIR ? [null] : []), null],
      ],
      highlights: [{ row: far, col: n + (hasIR ? 1 : 0), tag: 'max' }],
    }],
    explanation: { key: K > 1 && Math.max(...a.distance) > 0 ? 'group.agreement.explain' : 'group.agreement.same', params: { far: far + 1, close: close + 1, distance: a.distance[far]! } },
  };
}
