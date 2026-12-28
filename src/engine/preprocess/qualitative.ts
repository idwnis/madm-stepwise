import type { Criterion, Direction, EngineOptions, Highlight, Issue, Matrix, Outcome, ScoreRange, Step, Substitution } from '../core/types';
import { num } from '../core/latex';
import { altLabels, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';

/**
 * T §1-5 (p.7–9): 11-point bipolar interval scale.
 * Values are for a POSITIVE criterion; a negative criterion uses 10 − value
 * (very high = 1 … very low = 9). Intermediate levels (2, 4, 6, 8) are allowed —
 * e.g. "relatively high" = M_H gives 6 (positive) / 4 (negative), as in Table 1-3.
 */
export const DEFAULT_SCALE = {
  VL: 1, VL_L: 2, L: 3, L_M: 4, M: 5, M_H: 6, H: 7, H_VH: 8, VH: 9,
} as const satisfies Record<string, number>;
export type ScaleLabel = keyof typeof DEFAULT_SCALE;

/** The score of a negative criterion counted from the other end of its range (without float noise such as 1 − 0.9). */
export const reverseScore = (x: number, { min, max }: ScoreRange) => Number((min + max - x).toPrecision(12));

export interface QuantifyInput {
  criteria: Criterion[];
  /** One row per alternative. Quantitative cells: numbers. Qualitative cells: scale labels (or an already-scored number). */
  raw: (number | string)[][];
  scale?: Record<string, number>;
}

export interface QuantifyValue {
  matrix: Matrix;
  /** Directions after conversion: a qualitative criterion is always positive afterwards (T p.8–9). */
  directions: Direction[];
}

export function quantify(input: QuantifyInput, opts: EngineOptions): Outcome<QuantifyValue> {
  const { criteria, raw } = input;
  const scale: Record<string, number> = input.scale ?? DEFAULT_SCALE;
  const n = criteria.length;
  if (raw.length < 1) return fail([err('input.tooFewRows', { min: 1 })]);
  const issues: Issue[] = [];
  const matrix: Matrix = [];
  const highlights: Highlight[] = [];
  const reversals: Substitution[] = [];
  const decimals = opts.rounding.mode === 'rounded' ? opts.rounding.decimals : opts.displayDecimals ?? 4;

  for (let i = 0; i < raw.length; i++) {
    const row = raw[i]!;
    if (row.length !== n) return fail([err('input.notRectangular', { row: i })]);
    const out: number[] = [];
    for (let j = 0; j < n; j++) {
      const c = criteria[j]!;
      const cell = row[j];
      if (c.kind === 'quantitative') {
        const x = typeof cell === 'number' ? cell : typeof cell === 'string' && cell.trim() !== '' ? Number(cell) : NaN;
        if (!Number.isFinite(x)) return fail([err('input.notANumber', { row: i, col: j })]);
        out.push(x);
      } else if (c.range) {
        const { min, max } = c.range;
        if (typeof cell !== 'number' || !Number.isFinite(cell)) return fail([err('input.notANumber', { row: i, col: j })]);
        if (cell < min || cell > max) return fail([err('qualitative.outsideRange', { row: i, col: j, min, max })]);
        if (c.direction === 'positive') { out.push(cell); continue; }
        const r = reverseScore(cell, c.range);
        out.push(r);
        highlights.push({ row: i, col: j, tag: 'changed' });
        const [a, b, x, y] = [min, max, cell, r].map((v) => num(v, decimals));
        reversals.push({ target: { kind: 'cell', row: i, col: j }, latex: `r_{${i + 1}${j + 1}} = ${a} + ${b} - ${x} = ${y}` });
      } else if (typeof cell === 'number') {
        if (!Number.isFinite(cell) || cell < 0 || cell > 10) return fail([err('qualitative.scoreOutOfRange', { row: i, col: j })]);
        out.push(cell); // already a score on the 0–10 scale
      } else {
        const v = cell === undefined ? undefined : scale[cell];
        if (v === undefined) return fail([err('qualitative.unknownLabel', { row: i, col: j, label: String(cell) })]);
        out.push(c.direction === 'positive' ? v : 10 - v);
        highlights.push({ row: i, col: j, tag: 'changed' });
      }
    }
    matrix.push(out);
  }

  const qualIdx = criteria.flatMap((c, j) => (c.kind === 'qualitative' ? [j] : []));
  const flipped = criteria.flatMap((c, j) => (c.kind === 'qualitative' && c.direction === 'negative' ? [j] : []));
  const directions: Direction[] = criteria.map((c) => (c.kind === 'qualitative' ? 'positive' : c.direction));

  const labels = Object.keys(scale);
  const ranged = qualIdx.filter((j) => criteria[j]!.range);
  const steps: Step[] = [];
  // the book's scale is left out when every qualitative criterion has a range of its own
  if (ranged.length === 0 || ranged.length < qualIdx.length) {
    steps.push({
      id: 'qualitative.scale',
      titleKey: 'qualitative.scale.title',
      tables: [{
        id: 'scale',
        titleKey: 'qualitative.scale.table',
        rowLabels: labels.map((l) => keyLabel(`scale.${l}`)),
        colLabels: [keyLabel('direction.positive'), keyLabel('direction.negative')],
        values: labels.map((l) => [scale[l]!, 10 - scale[l]!]),
      }],
      explanation: { key: 'qualitative.scale.explain', params: {} },
    });
  }
  if (ranged.length) {
    steps.push({
      id: 'qualitative.range',
      titleKey: 'qualitative.range.title',
      ...(reversals.length ? { formula: 'r_{ij} = \\min + \\max - x_{ij}', substitutions: reversals } : {}),
      tables: [{
        id: 'range',
        titleKey: 'qualitative.range.table',
        cornerKey: 'crit',
        rowLabels: ranged.map((j) => ({ kind: 'crit', index: j })),
        colLabels: [keyLabel('qualitative.range.min'), keyLabel('qualitative.range.max')],
        values: ranged.map((j) => [criteria[j]!.range!.min, criteria[j]!.range!.max]),
      }],
      explanation: { key: reversals.length ? 'qualitative.range.explain.reversed' : 'qualitative.range.explain', params: {} },
    });
  }
  steps.push(
    {
      id: 'qualitative.convert',
      titleKey: 'qualitative.convert.title',
      tables: [
        { id: 'raw', titleKey: 'matrix.raw', rowLabels: altLabels(raw.length), colLabels: critLabels(n), values: raw.map((r) => [...r]) },
        { id: 'quantified', titleKey: 'matrix.quantified', rowLabels: altLabels(raw.length), colLabels: critLabels(n), values: matrix, highlights },
      ],
      explanation: {
        key: !qualIdx.length ? 'qualitative.convert.none' : ranged.length ? 'qualitative.convert.ranges' : 'qualitative.convert.explain',
        params: { converted: highlights.length, criteria: qualIdx.length },
      },
      notes: flipped.map((j) => ({ key: 'qualitative.negativeBecomesPositive', params: { crit: j } })),
    },
  );
  return succeed({ matrix, directions }, steps, issues);
}
