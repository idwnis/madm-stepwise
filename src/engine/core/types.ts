import type { TableauSnapshot, PrioritySnapshot, RegionPlot, BBNode } from '../modm/types';

/** Shared engine types. The engine is pure: no UI, no i18n strings — only keys and numbers. */

export type Direction = 'positive' | 'negative';
export type CriterionKind = 'quantitative' | 'qualitative';

/** Lowest and highest score of a qualitative criterion scored in numbers. */
export interface ScoreRange { min: number; max: number }

export interface Criterion {
  id: string;
  name: string;
  kind: CriterionKind;
  direction: Direction;
  unit?: string;
  /** Qualitative only: scores are numbers on this range. Absent = the book's bipolar scale (words). */
  range?: ScoreRange;
}

export type Matrix = number[][];
export type Vector = number[];

/** "precise" keeps full double precision; "rounded" rounds every intermediate result (book style). */
export type Rounding = { mode: 'precise' } | { mode: 'rounded'; decimals: number };

export interface EngineOptions {
  rounding: Rounding;
  /** Decimals used when numbers are written into LaTeX substitutions in precise mode (default 4). */
  displayDecimals?: number;
}

/** Reference to a row/column label; the UI resolves it to a name in the current language. */
export type LabelRef =
  | { kind: 'alt'; index: number }
  | { kind: 'crit'; index: number }
  | { kind: 'var'; index: number }
  | { kind: 'obj'; index: number }
  | { kind: 'goal'; index: number }
  | { kind: 'key'; key: string };

export type HighlightTag = 'max' | 'min' | 'ideal' | 'antiIdeal' | 'chosen' | 'tie' | 'changed' | 'zero';

export interface Highlight {
  row: number;
  col: number;
  tag: HighlightTag;
}

export interface MatrixView {
  id: string;
  titleKey: string;
  titleParams?: Params;
  rowLabels: LabelRef[];
  colLabels: LabelRef[];
  values: (number | string | null)[][];
  highlights?: Highlight[];
  /** Message key naming what the rows are (the header above the row labels); default: alternatives. */
  cornerKey?: string;
}

export interface Substitution {
  /** What is being computed, e.g. { kind: 'cell', row: 0, col: 2 } or { kind: 'col', col: 1 }. */
  target: { kind: 'cell'; row: number; col: number } | { kind: 'row'; row: number } | { kind: 'col'; col: number } | { kind: 'scalar'; name: string };
  latex: string;
}

export type Params = Record<string, number | string>;

export interface Step {
  id: string;
  titleKey: string;
  /** Generic formula in LaTeX. */
  formula?: string;
  /** The formula with the actual numbers substituted, one per computed element. */
  substitutions?: Substitution[];
  tables?: MatrixView[];
  explanation: { key: string; params: Params };
  notes?: { key: string; params?: Params }[];
  /** Nested trace of a sub-procedure (e.g. TOPSIS embeds its normalization). */
  children?: Step[];
  /** MODM: simplex tableaux of this step (one per iteration). */
  tableaux?: (TableauSnapshot | PrioritySnapshot)[];
  /** MODM: 2-variable region plot. */
  plot?: RegionPlot;
  /** MODM: branch-and-bound tree. */
  tree?: BBNode;
}

export interface Issue {
  code: string;
  severity: 'error' | 'warning' | 'info';
  params?: Params;
}

export type Outcome<T> =
  | { ok: true; value: T; steps: Step[]; issues: Issue[] }
  | { ok: false; steps: Step[]; issues: Issue[] };
