/**
 * Logging simplex over exact rationals with symbolic Big-M (or two-phase).
 * Every tableau is recorded; a snapshot carrying `entering`/`leaving` is the
 * tableau before that pivot, and the next snapshot is the tableau after it.
 *
 * Rules: Max enters the most positive Cj − Zj, Min the most negative, ties to
 * the lowest column index. Leaving row: smallest ratio over positive
 * pivot-column entries, ties to the lowest basic-variable column index.
 *
 * Deviations from that convention are labelled on the snapshot (`rule`):
 * - 'bland': once a basis repeats (a cycle; plain tie-breaking does not prevent
 *   it, e.g. Chvátal's example), the rest of that phase enters the lowest
 *   improving column (Bland's rule), which always terminates.
 * - 'driveOut': after phase 1, an artificial still basic at zero is pivoted out
 *   on a non-zero non-artificial entry, whatever its Cj − Zj. Its ratio is
 *   recorded only when that entry is positive (as in the ratio test).
 *
 * Snapshot `notes` explain what the numbers alone do not: a redundant row
 * dropped after phase 1 (`modm.note.redundantRow`), and a Big-M log that ends
 * on a ray while an artificial is still positive (`modm.note.infeasibleNotUnbounded`).
 *
 * Errors thrown here (a malformed LP, a loop that did not end) are caught by
 * `runModm` as `modm.engineError`; their messages are short and English.
 */
import { type Q, add, cmp, div, isZero, mul, neg, q, sign, sub } from './rational';
import { type BM, bm, cmpBM, mulBMQ, subBM, addBM } from './bigm';
import type { Params } from '../core/types';
import type { ArtificialMode, LinRow, LP, LPSolution, Sense, TableauSnapshot } from './types';

const ZERO = q(0);
const ONE = q(1);
const BM_ZERO = bm(ZERO);
const MAX_PIVOTS = 10_000;

interface Work {
  colNames: string[];
  isArt: boolean[];
  cj: BM[];
  basis: number[];
  b: Q[];
  body: Q[][];
}

type Log = TableauSnapshot[];

function snapshot(w: Work, phase: 1 | 2 | undefined): TableauSnapshot {
  const cb = w.basis.map((j) => w.cj[j]!);
  const zj = w.colNames.map((_, j) => {
    let z = BM_ZERO;
    for (let i = 0; i < w.basis.length; i++) z = addBM(z, mulBMQ(cb[i]!, w.body[i]![j]!));
    return z;
  });
  const snap: TableauSnapshot = {
    colNames: [...w.colNames],
    cj: [...w.cj],
    basis: [...w.basis],
    cb,
    b: [...w.b],
    body: w.body.map((r) => [...r]),
    zj,
    cjMinusZj: w.cj.map((c, j) => subBM(c, zj[j]!)),
  };
  if (phase !== undefined) snap.phase = phase;
  return snap;
}

/** Improves the objective when entered: > 0 for Max, < 0 for Min. */
const improves = (d: BM, sense: Sense): boolean => cmpBM(d, BM_ZERO) === (sense === 'max' ? 1 : -1);

function chooseEntering(d: BM[], sense: Sense, bland: boolean): number {
  let best = -1;
  for (let j = 0; j < d.length; j++) {
    if (!improves(d[j]!, sense)) continue;
    if (bland) return j;
    if (best < 0 || cmpBM(d[j]!, d[best]!) === (sense === 'max' ? 1 : -1)) best = j;
  }
  return best;
}

/** The parts of a tableau a pivot changes. */
export interface PivotTableau {
  basis: number[];
  b: Q[];
  body: Q[][];
}

/** Pivots on (row r, column e): column e becomes basic in row r. */
export function pivot(w: PivotTableau, r: number, e: number): void {
  const p = w.body[r]![e]!;
  const pr = w.body[r]!.map((x) => div(x, p));
  const pb = div(w.b[r]!, p);
  w.body[r] = pr;
  w.b[r] = pb;
  for (let i = 0; i < w.body.length; i++) {
    if (i === r) continue;
    const f = w.body[i]![e]!;
    if (isZero(f)) continue;
    w.body[i] = w.body[i]!.map((x, j) => sub(x, mul(f, pr[j]!)));
    w.b[i] = sub(w.b[i]!, mul(f, pb));
  }
  w.basis[r] = e;
}

/**
 * Ratio test for entering column e: b / entry over positive entries (null
 * elsewhere). Leaving row = smallest ratio, ties to the lowest basic column
 * index; −1 when no entry is positive.
 */
export function ratioTest(w: PivotTableau, e: number): { ratios: (Q | null)[]; row: number } {
  const ratios = w.body.map((row, i) => (sign(row[e]!) > 0 ? div(w.b[i]!, row[e]!) : null));
  let r = -1;
  for (let i = 0; i < ratios.length; i++) {
    const ri = ratios[i];
    if (ri == null) continue;
    if (r < 0) {
      r = i;
      continue;
    }
    const c = cmp(ri, ratios[r]!);
    if (c < 0 || (c === 0 && w.basis[i]! < w.basis[r]!)) r = i;
  }
  return { ratios, row: r };
}

/** Runs simplex iterations on `w`, logging each tableau. */
function runSimplex(w: Work, sense: Sense, phase: 1 | 2 | undefined, log: Log): 'optimal' | 'unbounded' {
  let bland = false;
  const seen = new Set<string>();
  for (let k = 0; k < MAX_PIVOTS; k++) {
    const snap = snapshot(w, phase);
    log.push(snap);
    const key = [...w.basis].sort((a, b) => a - b).join(',');
    if (seen.has(key)) bland = true;
    seen.add(key);
    const e = chooseEntering(snap.cjMinusZj, sense, bland);
    if (e < 0) return 'optimal';
    if (bland) snap.rule = 'bland';
    const { ratios, row: r } = ratioTest(w, e);
    snap.entering = e;
    snap.ratios = ratios;
    if (r < 0) return 'unbounded';
    snap.leaving = r;
    pivot(w, r, e);
  }
  throw new Error(`Simplex: no optimum after ${MAX_PIVOTS} pivots`);
}

/** A row with a negative rhs multiplied by −1, its relation flipped. */
export function nonNegativeRhs(row: LinRow): LinRow {
  if (sign(row.rhs) >= 0) return row;
  const rel = row.rel === '<=' ? '>=' : row.rel === '>=' ? '<=' : row.rel;
  return { ...row, coeffs: row.coeffs.map(neg), rhs: neg(row.rhs), rel };
}

/** Every row has exactly one coefficient per column; anything else is a caller bug, not a model. */
export function checkRows(rows: LinRow[], n: number, who = 'Simplex'): void {
  rows.forEach((row, i) => {
    if (row.coeffs.length !== n) throw new RangeError(`${who}: row ${i + 1} has ${row.coeffs.length} coefficients, expected ${n}`);
  });
}

const addNote = (snap: TableauSnapshot, key: string, params?: Params): void => {
  (snap.notes ??= []).push(params ? { key, params } : { key });
};

/** Builds the starting tableau: decision columns, slack/surplus per row, then artificials. */
function initialWork(lp: LP, artCost: BM): Work {
  const n = lp.c.length;
  // rows with a negative rhs are multiplied by −1 and their relation flipped
  checkRows(lp.rows, n);
  const rows = lp.rows.map(nonNegativeRhs);
  const m = rows.length;
  const colNames = lp.c.map((_, j) => lp.varNames[j] ?? `x${j + 1}`);
  const cj: BM[] = lp.c.map((c) => bm(c));
  const isArt: boolean[] = lp.c.map(() => false);
  const body: Q[][] = rows.map((row) => Array.from({ length: n }, (_, j) => row.coeffs[j] ?? ZERO));
  const basis: number[] = new Array<number>(m).fill(-1);
  const addCol = (name: string, cost: BM, art: boolean, row: number, val: Q): number => {
    colNames.push(name);
    cj.push(cost);
    isArt.push(art);
    for (let i = 0; i < m; i++) body[i]!.push(i === row ? val : ZERO);
    return colNames.length - 1;
  };
  rows.forEach((row, i) => {
    if (row.rel === '<=') basis[i] = addCol(`s${i + 1}`, BM_ZERO, false, i, ONE);
    else if (row.rel === '>=') addCol(`e${i + 1}`, BM_ZERO, false, i, neg(ONE));
  });
  rows.forEach((row, i) => {
    if (row.rel !== '<=') basis[i] = addCol(`a${i + 1}`, artCost, true, i, ONE);
  });
  return { colNames, isArt, cj, basis, b: rows.map((r) => r.rhs), body };
}

function finish(lp: LP, w: Work, last: TableauSnapshot, iterations: Log): LPSolution {
  const n = lp.c.length;
  const x: Q[] = Array.from({ length: n }, () => ZERO);
  w.basis.forEach((j, i) => {
    if (j < n) x[j] = w.b[i]!;
  });
  const value = x.reduce((s, xi, j) => add(s, mul(lp.c[j]!, xi)), ZERO);
  const basic = new Set(w.basis);
  // A non-basic column with Cj − Zj = 0 marks another optimum only when entering it moves the
  // point: a positive minimum ratio, or no positive entry at all (an optimal ray). A zero ratio
  // is a degenerate pivot that changes the basis but not the solution.
  const alternativeOptima = last.cjMinusZj.some((d, j) => {
    if (basic.has(j) || w.isArt[j] || !isZero(d.a) || !isZero(d.m)) return false;
    const { ratios, row } = ratioTest(w, j);
    return row < 0 || sign(ratios[row]!) > 0;
  });
  return { status: 'optimal', x, value, alternativeOptima, iterations };
}

const artAtPositiveLevel = (w: Work): boolean => w.basis.some((j, i) => w.isArt[j] && sign(w.b[i]!) > 0);

/** Phase-1 tableau: minimise the sum of artificials. */
const phase1Costs = (w: Work): BM[] => w.isArt.map((a) => (a ? bm(ONE) : BM_ZERO));

/** Silent phase 1 (not logged): does the system have a feasible point? */
function isFeasible(lp: LP): boolean {
  const w = initialWork(lp, BM_ZERO);
  w.cj = phase1Costs(w);
  runSimplex(w, 'min', 1, []);
  return !artAtPositiveLevel(w);
}

export function solveLPLogged(lp: LP, mode: ArtificialMode): LPSolution {
  const log: Log = [];
  const bigMCost = bm(ZERO, lp.sense === 'max' ? neg(ONE) : ONE);
  const w = initialWork(lp, bigMCost);
  const hasArt = w.isArt.some(Boolean);

  if (mode === 'bigM' || !hasArt) {
    const status = runSimplex(w, lp.sense, undefined, log);
    // An unbounded ray found while an artificial is still positive does not
    // prove the system feasible: settle it with a silent phase 1.
    if (status === 'unbounded') {
      const infeasible = artAtPositiveLevel(w) && !isFeasible(lp);
      // the last tableau shows a ray (all ratios empty); say why the verdict is not "unbounded"
      if (infeasible) addNote(log[log.length - 1]!, 'modm.note.infeasibleNotUnbounded');
      return { status: infeasible ? 'infeasible' : 'unbounded', iterations: log };
    }
    if (artAtPositiveLevel(w)) return { status: 'infeasible', iterations: log };
    return finish(lp, w, log[log.length - 1]!, log);
  }

  // Phase 1: minimise the sum of artificials.
  const realCj = w.cj;
  w.cj = phase1Costs(w);
  runSimplex(w, 'min', 1, log); // bounded below by 0, never unbounded
  if (artAtPositiveLevel(w)) return { status: 'infeasible', iterations: log };

  // Artificials still basic at zero: pivot them out, or drop a redundant row.
  const rowNo = w.basis.map((_, i) => i + 1); // original (1-based) number of each remaining row
  for (;;) {
    const r = w.basis.findIndex((j) => w.isArt[j]);
    if (r < 0) break;
    const e = w.body[r]!.findIndex((x, j) => !w.isArt[j] && !isZero(x));
    if (e < 0) {
      // no real column reaches this row: it repeats the others, and the tableau before shows it
      addNote(log[log.length - 1]!, 'modm.note.redundantRow', { row: rowNo[r]! });
      w.basis.splice(r, 1);
      w.b.splice(r, 1);
      w.body.splice(r, 1);
      rowNo.splice(r, 1);
      continue;
    }
    const last = log[log.length - 1]!;
    last.entering = e;
    last.leaving = r;
    // b is 0 here; a negative entry has no ratio (shown as "—"), as in the ratio test
    last.ratios = w.b.map((bi, i) => (i === r && sign(w.body[r]![e]!) > 0 ? div(bi, w.body[r]![e]!) : null));
    last.rule = 'driveOut';
    pivot(w, r, e);
    log.push(snapshot(w, 1));
  }

  // Phase 2: drop artificial columns (they are last) and restore the real costs.
  const keep = w.isArt.findIndex(Boolean);
  w.colNames = w.colNames.slice(0, keep);
  w.isArt = w.isArt.slice(0, keep);
  w.cj = realCj.slice(0, keep);
  w.body = w.body.map((row) => row.slice(0, keep));
  const status = runSimplex(w, lp.sense, 2, log);
  if (status === 'unbounded') return { status, iterations: log };
  return finish(lp, w, log[log.length - 1]!, log);
}
