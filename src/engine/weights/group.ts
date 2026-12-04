/**
 * Group AHP (T §1-8-5, p.57–59, Ex 1-10): combine the pairwise matrices of K decision makers
 * element by element with the geometric mean, optionally weighted by the experts' importance:
 *   x'_ij = (Π_l x_ijl)^(1/K)      or      x'_ij = (Π_l x_ijl^{m_l})^(1/Σm_l)
 */
import type { EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { err, fail, succeed } from '../core/outcome';
import { displayDecimals, makeRounder } from '../core/rounding';
import { num } from '../core/latex';
import { checkPairwise } from './pairwise';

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
