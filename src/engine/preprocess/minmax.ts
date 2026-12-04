import type { Direction, EngineOptions, Issue, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, err, fail, keyLabel, succeed, warn } from '../core/outcome';
import { colMax, colMin, cols, rows } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num, pnum } from '../core/latex';

export interface MinMaxValue { normalized: Matrix; max: Vector; min: Vector }

/**
 * T §1-6(c), p.12–13 ("fuzzy" normalization):
 *   J+: (a − min)/(max − min)     J−: (max − a)/(max − min)
 * A constant column (max = min) carries no information: its values are set to 0 with a warning.
 */
export function minMaxNormalize(input: { matrix: Matrix; directions: Direction[] }, opts: EngineOptions): Outcome<MinMaxValue> {
  const a = input.matrix;
  const shape = checkMatrix(a);
  if (shape.length) return fail(shape);
  const m = rows(a), n = cols(a);
  if (input.directions.length !== n) return fail([err('input.directionsLength')]);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const max = colMax(a), min = colMin(a);
  const issues: Issue[] = [];
  for (let j = 0; j < n; j++) if (max[j] === min[j]) issues.push(warn('minmax.constantColumn', { col: j }));

  const normalized = a.map((row) => row.map((x, j) => {
    const range = max[j]! - min[j]!;
    if (range === 0) return 0;
    return r(input.directions[j] === 'positive' ? (x - min[j]!) / range : (max[j]! - x) / range);
  }));

  const steps: Step[] = [
    {
      id: 'minmax.extremes',
      titleKey: 'minmax.extremes.title',
      tables: [{ id: 'extremes', titleKey: 'linear.extremes.table', rowLabels: [keyLabel('stat.max'), keyLabel('stat.min')], colLabels: critLabels(n), values: [max, min] }],
      explanation: { key: 'minmax.extremes.explain', params: {} },
    },
    {
      id: 'minmax.normalize',
      titleKey: 'minmax.normalize.title',
      formula: 'j \\in J^{+}: \\; n_{ij} = \\frac{a_{ij} - a_j^{\\min}}{a_j^{\\max} - a_j^{\\min}} \\qquad j \\in J^{-}: \\; n_{ij} = \\frac{a_j^{\\max} - a_{ij}}{a_j^{\\max} - a_j^{\\min}}',
      substitutions: normalized.flatMap((row, i) => row.map((v, j) => {
        const den = `${num(max[j]!, d)} - ${pnum(min[j]!, d)}`;
        const top = input.directions[j] === 'positive' ? `${num(a[i]![j]!, d)} - ${pnum(min[j]!, d)}` : `${num(max[j]!, d)} - ${pnum(a[i]![j]!, d)}`;
        return { target: { kind: 'cell' as const, row: i, col: j }, latex: `n_{${i + 1}${j + 1}} = ${frac(top, den)} = ${num(v, d)}` };
      })),
      tables: [{ id: 'normalized', titleKey: 'matrix.normalized', rowLabels: altLabels(m), colLabels: critLabels(n), values: normalized }],
      explanation: { key: 'minmax.normalize.explain', params: {} },
      notes: [{ key: 'minmax.note.range' }],
    },
  ];
  return succeed({ normalized, max, min }, steps, issues);
}
