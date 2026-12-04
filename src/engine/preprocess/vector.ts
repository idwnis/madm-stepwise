import type { EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { col, cols, rows } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num, pnum } from '../core/latex';

export interface VectorNormValue { norms: Vector; normalized: Matrix }

/**
 * T §1-6(a), p.9–10: n_ij = a_ij / sqrt(Σ_i a_ij²).
 * Direction is not applied here; TOPSIS/ELECTRE use it later (ideal points, concordance sets).
 */
export function vectorNormalize(input: { matrix: Matrix }, opts: EngineOptions): Outcome<VectorNormValue> {
  const a = input.matrix;
  const shape = checkMatrix(a);
  if (shape.length) return fail(shape);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const m = rows(a), n = cols(a);

  const norms: Vector = [];
  for (let j = 0; j < n; j++) {
    const s = col(a, j).reduce((acc, x) => acc + x * x, 0);
    if (s === 0) return fail([err('normalize.zeroColumn', { col: j })]);
    norms.push(r(Math.sqrt(s)));
  }
  const normalized = a.map((row) => row.map((x, j) => r(x / norms[j]!)));

  const steps: Step[] = [
    {
      id: 'vector.norms',
      titleKey: 'vector.norms.title',
      formula: '\\lVert a_j \\rVert = \\sqrt{\\sum_{i=1}^{m} a_{ij}^2}',
      substitutions: norms.map((v, j) => ({
        target: { kind: 'col', col: j },
        latex: `\\sqrt{${col(a, j).map((x) => `${pnum(x, d)}^2`).join(' + ')}} = ${num(v, d)}`,
      })),
      tables: [{ id: 'norms', titleKey: 'vector.norms.table', rowLabels: [keyLabel('vector.norm')], colLabels: critLabels(n), values: [norms] }],
      explanation: { key: 'vector.norms.explain', params: { m } },
    },
    {
      id: 'vector.normalize',
      titleKey: 'vector.normalize.title',
      formula: 'n_{ij} = \\frac{a_{ij}}{\\sqrt{\\sum_{i=1}^{m} a_{ij}^2}}',
      substitutions: normalized.flatMap((row, i) => row.map((v, j) => ({
        target: { kind: 'cell' as const, row: i, col: j },
        latex: `n_{${i + 1}${j + 1}} = ${frac(num(a[i]![j]!, d), num(norms[j]!, d))} = ${num(v, d)}`,
      }))),
      tables: [{ id: 'normalized', titleKey: 'matrix.normalized', rowLabels: altLabels(m), colLabels: critLabels(n), values: normalized }],
      explanation: { key: 'vector.normalize.explain', params: {} },
    },
  ];
  return succeed({ norms, normalized }, steps);
}
