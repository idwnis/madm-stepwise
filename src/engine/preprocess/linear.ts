import type { Direction, EngineOptions, Highlight, Matrix, Outcome, Step, Substitution, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { col, colMax, colMin, cols, rows } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';

export type NegativeFormula = 'minOverA' | 'oneMinusAOverMax';

export interface LinearNormInput {
  matrix: Matrix;
  directions: Direction[];
  /** 'auto' (default) follows the book: 1 − a/max if ALL criteria are negative, otherwise min/a. */
  negativeFormula?: NegativeFormula | 'auto';
}

export interface LinearNormValue { normalized: Matrix; max: Vector; min: Vector; negativeFormula: NegativeFormula }

/** T §1-6(b), p.10–12. */
export function linearNormalize(input: LinearNormInput, opts: EngineOptions): Outcome<LinearNormValue> {
  const a = input.matrix;
  const shape = checkMatrix(a);
  if (shape.length) return fail(shape);
  const m = rows(a), n = cols(a);
  if (input.directions.length !== n) return fail([err('input.directionsLength')]);
  for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) if (a[i]![j]! < 0) return fail([err('linear.negativeValue', { row: i, col: j })]);

  const allNegative = input.directions.every((d) => d === 'negative');
  const choice = input.negativeFormula ?? 'auto';
  const negativeFormula: NegativeFormula = choice === 'auto' ? (allNegative ? 'oneMinusAOverMax' : 'minOverA') : choice;

  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const max = colMax(a), min = colMin(a);
  for (let j = 0; j < n; j++) {
    const neg = input.directions[j] === 'negative';
    if ((!neg || negativeFormula === 'oneMinusAOverMax') && max[j] === 0) return fail([err('linear.zeroColumn', { col: j })]);
    if (neg && negativeFormula === 'minOverA') {
      const i = col(a, j).findIndex((x) => x === 0);
      if (i >= 0) return fail([err('linear.zeroValue', { row: i, col: j })]);
    }
  }

  const normalized: Matrix = a.map((row) => row.map((x, j) => {
    if (input.directions[j] === 'positive') return r(x / max[j]!);
    return negativeFormula === 'minOverA' ? r(min[j]! / x) : r(1 - x / max[j]!);
  }));

  const highlights: Highlight[] = [];
  for (let j = 0; j < n; j++) {
    const neg = input.directions[j] === 'negative';
    const target = neg && negativeFormula === 'minOverA' ? min[j]! : max[j]!;
    for (let i = 0; i < m; i++) if (a[i]![j] === target) highlights.push({ row: i, col: j, tag: neg && negativeFormula === 'minOverA' ? 'min' : 'max' });
  }

  const subs: Substitution[] = [];
  normalized.forEach((row, i) => row.forEach((v, j) => {
    const x = num(a[i]![j]!, d);
    const body = input.directions[j] === 'positive'
      ? frac(x, num(max[j]!, d))
      : negativeFormula === 'minOverA' ? frac(num(min[j]!, d), x) : `1 - ${frac(x, num(max[j]!, d))}`;
    subs.push({ target: { kind: 'cell', row: i, col: j }, latex: `n_{${i + 1}${j + 1}} = ${body} = ${num(v, d)}` });
  }));

  const negFormulaTex = negativeFormula === 'minOverA'
    ? 'n_{ij} = \\frac{\\min_i a_{ij}}{a_{ij}} = \\frac{1/a_{ij}}{\\max_i (1/a_{ij})}'
    : 'n_{ij} = 1 - \\frac{a_{ij}}{\\max_i a_{ij}}';

  const steps: Step[] = [
    {
      id: 'linear.rule',
      titleKey: 'linear.rule.title',
      formula: `j \\in J^{+}: \\; n_{ij} = \\frac{a_{ij}}{\\max_i a_{ij}} \\qquad j \\in J^{-}: \\; ${negFormulaTex}`,
      explanation: {
        key: choice === 'auto' ? (allNegative ? 'linear.rule.allNegative' : 'linear.rule.mixed') : 'linear.rule.override',
        params: { negativeCount: input.directions.filter((x) => x === 'negative').length, formula: negativeFormula },
      },
    },
    {
      id: 'linear.extremes',
      titleKey: 'linear.extremes.title',
      tables: [
        { id: 'input', titleKey: 'matrix.quantified', rowLabels: altLabels(m), colLabels: critLabels(n), values: a, highlights },
        { id: 'extremes', titleKey: 'linear.extremes.table', rowLabels: [keyLabel('stat.max'), keyLabel('stat.min')], colLabels: critLabels(n), values: [max, min] },
      ],
      explanation: { key: 'linear.extremes.explain', params: {} },
    },
    {
      id: 'linear.normalize',
      titleKey: 'linear.normalize.title',
      substitutions: subs,
      tables: [{ id: 'normalized', titleKey: 'matrix.normalized', rowLabels: altLabels(m), colLabels: critLabels(n), values: normalized }],
      explanation: { key: 'linear.normalize.explain', params: {} },
      notes: [{ key: 'linear.note.proportional' }],
    },
  ];
  return succeed({ normalized, max, min, negativeFormula }, steps);
}
