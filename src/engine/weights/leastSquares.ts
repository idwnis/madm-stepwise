import type { EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { argMax, solve } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { num } from '../core/latex';
import { checkPairwise } from './pairwise';

export interface LeastSquaresValue { B: Matrix; w: Vector; lagrange: number }

/**
 * Weighted least squares (named in T p.13; procedure from Hwang & Yoon 1981, after Chu, Kalaba & Spingarn 1979).
 *   minimise  Σ_i Σ_j (a_ij w_j − w_i)²   s.t.  Σ_i w_i = 1
 * Setting the derivatives of the Lagrangian to zero gives the linear system
 *   Σ_m B_lm w_m + λ/2 = 0  (l = 1..n),   Σ w = 1,
 *   B_ll = Σ_{i≠l} a_il² + (n − 1),   B_lm = −(a_lm + a_ml)  (l ≠ m).
 */
export function leastSquaresWeights(input: { matrix: Matrix }, opts: EngineOptions): Outcome<LeastSquaresValue> {
  const a = input.matrix;
  const check = checkPairwise(a);
  if (check.some((i) => i.severity === 'error')) return fail(check);
  const n = a.length;
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);

  const B: Matrix = Array.from({ length: n }, (_, l) => Array.from({ length: n }, (_, m) => {
    if (l !== m) return r(-(a[l]![m]! + a[m]![l]!));
    let s = n - 1;
    for (let i = 0; i < n; i++) if (i !== l) s += a[i]![l]! ** 2;
    return r(s);
  }));
  // unknowns: w_1..w_n, μ = λ/2
  const system = [...B.map((row) => [...row, 1]), [...Array(n).fill(1), 0]];
  const rhs = [...Array(n).fill(0), 1];
  const x = solve(system, rhs);
  if (!x) return fail([err('leastSquares.singular')]);
  const w = x.slice(0, n).map(r);
  const lagrange = r(2 * x[n]!);

  const labels = critLabels(n);
  const steps: Step[] = [
    {
      id: 'ls.objective',
      titleKey: 'ls.objective.title',
      formula: '\\min_{w} \\; \\sum_{i=1}^{n}\\sum_{j=1}^{n} \\left(a_{ij} w_j - w_i\\right)^2 \\quad \\text{s.t.} \\; \\sum_{i=1}^{n} w_i = 1',
      explanation: { key: 'ls.objective.explain', params: {} },
      notes: [{ key: 'source.hwangYoon' }],
    },
    {
      id: 'ls.system',
      titleKey: 'ls.system.title',
      formula: 'B_{ll} = \\sum_{i \\ne l} a_{il}^2 + (n-1), \\qquad B_{lm} = -(a_{lm} + a_{ml}), \\qquad B\\,w + \\tfrac{\\lambda}{2}\\,\\mathbf{1} = 0, \\;\\; \\mathbf{1}^{T} w = 1',
      substitutions: B.map((row, l) => ({
        target: { kind: 'row', row: l },
        latex: `${row.map((b, m) => `${num(b, d)}\\,w_{${m + 1}}`).join(' + ').replace(/\+ -/g, '- ')} + \\tfrac{\\lambda}{2} = 0`,
      })),
      tables: [{ id: 'B', titleKey: 'ls.B.table', rowLabels: labels, colLabels: labels, values: B }],
      explanation: { key: 'ls.system.explain', params: { n } },
    },
    {
      id: 'ls.solution',
      titleKey: 'ls.solution.title',
      tables: [{ id: 'w', titleKey: 'weights.table', rowLabels: [keyLabel('weights.w')], colLabels: labels, values: [w], highlights: [{ row: 0, col: argMax(w), tag: 'max' }] }],
      explanation: { key: 'ls.solution.explain', params: { top: argMax(w), lambda: lagrange } },
    },
  ];
  return succeed({ B, w, lagrange }, steps, check);
}
