/**
 * Multi-priority (Lee) goal-programming simplex over exact rationals: one
 * tableau with one Cj − Zj row per priority level, always Min. A ≥ or =
 * system row that has no ready +1 unit column gets an artificial, weighted 1
 * at an internal top level P0.
 *
 * Entering: the highest level k with a negative Cj − Zj in a column whose
 * entries in all levels above k are zero; the most negative there, ties to
 * the lowest column index. Optimal when no level has such a column.
 * Leaving: as in `tableau.ts` (smallest ratio, ties to the lowest basic
 * column index).
 *
 * Once a basis repeats (a cycle), the rest of the run enters the lowest column
 * that is eligible at any level (Bland's rule on the lexicographic objective,
 * which terminates); those snapshots are labelled `rule: 'bland'`.
 */
import { type Q, add, cmp, isZero, mul, q, sign, sub } from './rational';
import { checkRows, nonNegativeRhs, pivot, ratioTest } from './tableau';
import type { PriorityLP, PrioritySnapshot, PrioritySolution } from './types';

const ZERO = q(0);
const ONE = q(1);
const MAX_PIVOTS = 10_000;

interface Work {
  colNames: string[];
  priorities: number[];
  /** cj[level][column] */
  cj: Q[][];
  basis: number[];
  b: Q[];
  body: Q[][];
}

function snapshot(w: Work): PrioritySnapshot {
  const m = w.basis.length;
  const cb = w.cj.map((row) => w.basis.map((j) => row[j]!));
  const zj = cb.map((cbk) =>
    w.colNames.map((_, j) => {
      let z = ZERO;
      for (let i = 0; i < m; i++) z = add(z, mul(cbk[i]!, w.body[i]![j]!));
      return z;
    }),
  );
  const zb = cb.map((cbk) => {
    let z = ZERO;
    for (let i = 0; i < m; i++) z = add(z, mul(cbk[i]!, w.b[i]!));
    return z;
  });
  return {
    colNames: [...w.colNames],
    priorities: [...w.priorities],
    cj: w.cj.map((r) => [...r]),
    basis: [...w.basis],
    cb,
    b: [...w.b],
    body: w.body.map((r) => [...r]),
    zj,
    cjMinusZj: w.cj.map((row, k) => row.map((c, j) => sub(c, zj[k]![j]!))),
    zb,
  };
}

/** Level at which column j may enter (its first non-zero Cj − Zj is negative), or −1. */
function eligibleLevel(d: Q[][], j: number): number {
  for (let k = 0; k < d.length; k++) {
    const s = sign(d[k]![j]!);
    if (s !== 0) return s < 0 ? k : -1;
  }
  return -1;
}

function chooseEntering(d: Q[][], nCols: number, bland: boolean): { col: number; level: number } | null {
  let col = -1;
  let level = -1;
  for (let j = 0; j < nCols; j++) {
    const k = eligibleLevel(d, j);
    if (k < 0) continue;
    if (bland) return { col: j, level: k };
    // a higher level (smaller k) wins; within a level, the most negative, ties to the lowest index
    if (col < 0 || k < level || (k === level && cmp(d[k]![j]!, d[k]![col]!) < 0)) {
      col = j;
      level = k;
    }
  }
  return col < 0 ? null : { col, level };
}

/** True when column j of `body` is the unit vector with 1 in row i. */
const isUnitCol = (body: Q[][], j: number, i: number): boolean =>
  body.every((row, r) => cmp(row[j]!, r === i ? ONE : ZERO) === 0);

function initialWork(p: PriorityLP): Work {
  const n = p.varNames.length;
  p.levels.forEach((level, k) => {
    // one weight per column: a longer or shorter level would be cut or padded silently
    if (level.length !== n) throw new RangeError(`Priority simplex: level ${k + 1} has ${level.length} weights, expected ${n}`);
    if (level.some((w) => sign(w) < 0)) throw new RangeError(`Priority simplex: level ${k + 1} has a negative weight`);
  });
  checkRows(p.rows, n, 'Priority simplex');
  const rows = p.rows.map(nonNegativeRhs);
  const m = rows.length;
  const colNames = [...p.varNames];
  const isArt: boolean[] = colNames.map(() => false);
  const body: Q[][] = rows.map((row) => Array.from({ length: n }, (_, j) => row.coeffs[j] ?? ZERO));
  const basis: number[] = new Array<number>(m).fill(-1);
  const addCol = (name: string, art: boolean, row: number, val: Q): number => {
    colNames.push(name);
    isArt.push(art);
    for (let i = 0; i < m; i++) body[i]!.push(i === row ? val : ZERO);
    return colNames.length - 1;
  };
  const used = new Set<number>();
  const take = (i: number, j: number) => {
    basis[i] = j;
    used.add(j);
  };
  rows.forEach((_, i) => {
    const j = p.initialBasis?.[i];
    if (j === undefined || j < 0) return;
    if (j >= n || !isUnitCol(body, j, i) || used.has(j))
      throw new RangeError(`Priority simplex: initial basis of row ${i + 1} is not a unit column`);
    take(i, j);
  });
  // Inequality rows always get their slack / surplus column, even when an
  // explicit initial basis names another basic variable for the row.
  rows.forEach((row, i) => {
    const given = basis[i]! >= 0;
    if (row.rel === '<=') {
      const s = addCol(`s${i + 1}`, false, i, ONE);
      if (!given) take(i, s);
      return;
    }
    if (row.rel === '>=') addCol(`e${i + 1}`, false, i, q(-1));
    if (given) return;
    // a ready +1 unit column of this row (the d⁻ of a goal row)
    const j = Array.from({ length: n }, (_, c) => c).find((c) => !used.has(c) && isUnitCol(body, c, i));
    if (j !== undefined) take(i, j);
  });
  rows.forEach((_, i) => {
    if (basis[i]! < 0) take(i, addCol(`a${i + 1}`, true, i, ONE));
  });
  const N = colNames.length;
  const userLevels = p.levels.map((level) => Array.from({ length: N }, (_, j) => (j < n ? level[j]! : ZERO)));
  const hasArt = isArt.some(Boolean);
  const cj = hasArt ? [isArt.map((a) => (a ? ONE : ZERO)), ...userLevels] : userLevels;
  const priorities = [...(hasArt ? [0] : []), ...p.levels.map((_, k) => k + 1)];
  return { colNames, priorities, cj, basis, b: rows.map((r) => r.rhs), body };
}

export function solvePriorityLP(p: PriorityLP): PrioritySolution {
  const w = initialWork(p);
  const log: PrioritySnapshot[] = [];
  let bland = false;
  const seen = new Set<string>();
  for (let it = 0; it < MAX_PIVOTS; it++) {
    const snap = snapshot(w);
    log.push(snap);
    const key = [...w.basis].sort((a, b) => a - b).join(',');
    if (seen.has(key)) bland = true;
    seen.add(key);
    const choice = chooseEntering(snap.cjMinusZj, w.colNames.length, bland);
    if (!choice) {
      const hasP0 = w.priorities[0] === 0;
      if (hasP0 && !isZero(snap.zb[0]!)) return { status: 'infeasible', iterations: log };
      const x = p.varNames.map(() => ZERO);
      w.basis.forEach((j, i) => {
        if (j < x.length) x[j] = w.b[i]!;
      });
      return { status: 'optimal', x, achievement: snap.zb.slice(hasP0 ? 1 : 0), iterations: log };
    }
    const { ratios, row } = ratioTest(w, choice.col);
    // with non-negative weights every level is bounded below by 0, so an
    // eligible column always has a positive entry
    if (row < 0) throw new Error('Priority simplex: eligible column has no positive entry');
    snap.entering = choice.col;
    snap.enteringLevel = choice.level;
    snap.ratios = ratios;
    snap.leaving = row;
    if (bland) snap.rule = 'bland';
    pivot(w, row, choice.col);
  }
  throw new Error(`Priority simplex: no optimum after ${MAX_PIVOTS} pivots`);
}
