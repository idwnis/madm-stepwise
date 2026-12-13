import type { Q } from './rational';
import type { BM } from './bigm';
import type { EngineOptions, LabelRef, Params } from '../core/types';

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
  /** Labelled remarks on this tableau (message keys), e.g. a redundant row dropped after it. */
  notes?: { key: string; params?: Params }[];
}

export interface LPSolution {
  status: 'optimal' | 'infeasible' | 'unbounded';
  x?: Q[];
  value?: Q;
  alternativeOptima?: boolean;
  iterations: TableauSnapshot[];
}

/**
 * Goal programming with pre-emptive priorities (Lee), always Min. Goal rows
 * are '=' rows whose own d⁻ and d⁺ columns are already in `coeffs`.
 */
export interface PriorityLP {
  rows: LinRow[];
  /** One name per column of `coeffs` (x…, d…). */
  varNames: string[];
  /** levels[k][col] = weight (≥ 0) of column `col` at priority P(k+1); each level has exactly varNames.length entries (else a throw). */
  levels: Q[][];
  /**
   * Optional starting basic column (an index into `varNames`) per row. A row
   * with a negative rhs is first multiplied by −1, and the column must be a +1
   * unit column of the row as flipped: a goal row's d⁻ normally, its d⁺ when
   * the target is negative (as `buildGoalLP` sets it). Missing or −1 = default:
   * the slack of a ≤ row, else a +1 unit column of the (flipped) row, else an
   * artificial. Inequality rows keep their slack / surplus column either way.
   * Throws when a given column is not such a unit column.
   */
  initialBasis?: number[];
}

/**
 * One multi-priority tableau: one Cj / CB / Zj / Cj − Zj row per priority
 * level. When an artificial is needed, an internal level P0 (weight 1 on each
 * artificial) comes first. A snapshot carrying `entering`/`leaving` is the
 * tableau BEFORE that pivot, as in `TableauSnapshot`.
 */
export interface PrioritySnapshot extends Omit<TableauSnapshot, 'cj' | 'cb' | 'zj' | 'cjMinusZj'> {
  /** Priority number of each level row: 0 for P0, then 1…k. */
  priorities: number[];
  cj: Q[][];
  cb: Q[][];
  zj: Q[][];
  cjMinusZj: Q[][];
  /** Zj of the b column per level: the level's current achievement (Σ CB·b). */
  zb: Q[];
  /** Index of the level row (into `cj`, `cjMinusZj`, …) that chose `entering`. */
  enteringLevel?: number;
}

export interface PrioritySolution {
  status: 'optimal' | 'infeasible';
  /** Value of each column of `varNames` (x and d). */
  x?: Q[];
  /** Achievement per user priority P1…Pk (P0 excluded). */
  achievement?: Q[];
  iterations: PrioritySnapshot[];
}

// ── MODM model ───────────────────────────────────────────────────────────

export interface Objective {
  name: string;
  sense: Sense;
  coeffs: Q[];
}

export interface Goal {
  name: string;
  coeffs: Q[];
  rel: Rel;
  target: Q;
  /** Default from rel: >= → minus, <= → plus, = → both. */
  unwanted: { minus: boolean; plus: boolean };
  /** 1 = most important. */
  priority: number;
  /** Cardinal weights inside the level, default 1. */
  weightMinus: Q;
  weightPlus: Q;
}

export interface ModmModel {
  varNames: string[];
  integer: boolean[];
  objectives: Objective[];
  system: LinRow[];
  goals: Goal[];
}

export type ModmMethod =
  | { id: 'epsConstraint'; keep: number; bounds: { objective: number; rel: '>=' | '<='; value: Q }[] }
  | { id: 'weighting'; weights: Q[]; normalize: boolean }
  | { id: 'lexicographic'; order: number[] }
  | { id: 'globalCriterion'; p: 1 | 2 }
  | { id: 'goal'; mode: 'priorityTableau' | 'sequential' | 'both' };

export interface ModmOptions extends EngineOptions {
  artificial: ArtificialMode;
}

export interface ModmResult {
  x: Q[];
  objectives: Q[];
  /** Optimum of the single LP solved last (weighting Z, global criterion value, ε-constraint kept objective). */
  value?: Q;
  deviations?: { minus: Q; plus: Q }[];
  achievement?: Q[];
  agreement?: { same: boolean; note?: string };
}

// ── view payloads ────────────────────────────────────────────────────────

/** A 2-variable region plot. */
export interface RegionPlot {
  lines: { label: string; a: number; b: number; c: number; kind: 'system' | 'goal'; arrows?: { minus: [number, number]; plus: [number, number] } }[];
  /** level 0 = system region, k = after priority k. */
  polygons: { level: number; points: [number, number][] }[];
  corners: { name: string; x: [number, number]; f: number[]; status: 'optimal' | 'nondominated' | 'dominated' }[];
  chosen?: [number, number];
  box: { xMax: number; yMax: number };
  /** The system region is unbounded and was cut by the box. */
  clipped?: boolean;
}

/** One node of a branch-and-bound tree. */
export interface BBNode {
  id: string;
  bounds: { var: number; rel: '<=' | '>='; value: number }[];
  relaxation: { status: string; x?: number[]; value?: number[] };
  branchVar?: number;
  pruned?: 'infeasible' | 'bound' | 'integer';
  incumbent?: boolean;
  children: BBNode[];
  /** The node's tableaux; empty when `tableauxDropped`. */
  iterations: (TableauSnapshot | PrioritySnapshot)[];
  /** The tableaux were not kept: the tree's display budget was spent (see branchAndBound). */
  tableauxDropped?: boolean;
}
