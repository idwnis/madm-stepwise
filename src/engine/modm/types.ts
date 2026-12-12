import type { Q } from './rational';
import type { BM } from './bigm';

export type Sense = 'max' | 'min';
export type Rel = '<=' | '>=' | '=';

export interface LinRow {
  coeffs: Q[];
  rel: Rel;
  rhs: Q;
  label?: string;
}

export interface LP {
  sense: Sense;
  c: Q[];
  rows: LinRow[];
  varNames: string[];
}

export type ArtificialMode = 'bigM' | 'twoPhase';

/**
 * One simplex tableau. When `entering`/`leaving` are set, this is the tableau
 * BEFORE that pivot; the next snapshot is the tableau after it.
 */
export interface TableauSnapshot {
  phase?: 1 | 2;
  /** x… (decision), s… (slack), e… (surplus), a… (artificial), d… */
  colNames: string[];
  cj: BM[];
  /** Column index of the basic variable of each row. */
  basis: number[];
  cb: BM[];
  b: Q[];
  /** body[row][column] */
  body: Q[][];
  zj: BM[];
  cjMinusZj: BM[];
  /** Column index of the entering variable. */
  entering?: number;
  /** Row index of the pivot row (its basic variable leaves: `basis[leaving]`). */
  leaving?: number;
  /** Per row: b / pivot-column entry, or null when that entry is not positive. */
  ratios?: (Q | null)[];
  /**
   * Set when this pivot does not follow the usual entering rule (message key
   * for a labelled note): 'bland' = anti-cycling after a repeated basis,
   * 'driveOut' = pivoting a zero-level artificial out after phase 1.
   */
  rule?: 'bland' | 'driveOut';
}

export interface LPSolution {
  status: 'optimal' | 'infeasible' | 'unbounded';
  x?: Q[];
  value?: Q;
  alternativeOptima?: boolean;
  iterations: TableauSnapshot[];
}
