/**
 * Chapter 2 textbook data (book pp. 93-131), transcribed in
 * .superpowers/sdd/2026-12-12-modm/ch2-data.md. Each fixture holds the model,
 * the method the book uses, the book's printed result and, where the data
 * deviates from the printed text, message keys for the labelled notes.
 */
import { fromNumber, q } from '../rational';
import type { Q } from '../rational';
import type { Goal, LinRow, ModmMethod, ModmModel, ModmResult, Objective, Rel, Sense } from '../types';

/** The book's printed result: the engine's own fields, plus the extra numbers a section prints. */
export interface Ch2Result extends Partial<ModmResult> {
  /** Ex 2-1: corner name → x. */
  corners?: Record<string, [number, number]>;
  /** Ex 2-1: corner name → objective values. */
  cornerObjectives?: Record<string, number[]>;
  /** Ex 2-1: the corner optimal for every objective, or null when there is none. */
  optimal?: string | null;
  nonDominated?: string[];
  preferred?: { x: number[]; f: number[] };
  satisfying?: { x: number[]; f: number[] };
  /** Ex 2-3: printed Z, rounded weighted coefficients, f1's scale. */
  Z?: number;
  weightedCoeffs?: number[];
  f1Scale?: number;
  /** Ex 2-4: the two lexicographic stages. */
  stage1?: { x: Q[]; f2: number };
  stage2?: { x: Q[]; f1: number };
  /** Ex 2-5: the ideal value of each objective and where it is reached; the p = 2 point. */
  ideals?: { f1: { value: number; x: number[] }; f2: { value: number; x: number[] } };
  p2?: { x: number[]; f1: number; f1Printed: number };
  /** Ex 2-9: the integer points the book lists as alternatives. */
  alternatives?: number[][];
  /** Ex 2-11: best attainable return. */
  bestReturn?: number;
}

export interface Ch2Fixture {
  model: ModmModel;
  /** The method the book applies; null for the concept example (no method run). */
  method: ModmMethod | null;
  /** The book's result; extra printed numbers sit beside the ModmResult fields. */
  result: Ch2Result;
  /** Message key of the erratum note (the printed text disagrees with the data). */
  erratum?: string;
  /** Message keys of further labelled notes. */
  notes?: string[];
}

const d = fromNumber;
const qs = (...xs: number[]): Q[] => xs.map(d);
const obj = (name: string, sense: Sense, ...c: number[]): Objective => ({ name, sense, coeffs: qs(...c) });
const row = (rel: Rel, rhs: number, ...c: number[]): LinRow => ({ coeffs: qs(...c), rel, rhs: d(rhs) });
const goal = (name: string, priority: number, rel: Rel, target: number, coeffs: number[], wMinus = 1, wPlus = 1): Goal => ({
  name,
  coeffs: qs(...coeffs),
  rel,
  target: d(target),
  unwanted: { minus: rel !== '<=', plus: rel !== '>=' },
  priority,
  weightMinus: q(wMinus),
  weightPlus: q(wPlus),
});
const model = (varNames: string[], parts: Partial<ModmModel>): ModmModel => ({
  varNames,
  integer: varNames.map(() => false),
  objectives: [],
  system: [],
  goals: [],
  ...parts,
});
const XY = ['x1', 'x2'];

// ── Ex 2-1 (p.93-95): concepts ───────────────────────────────────────────
export const ex2_1a: Ch2Fixture = {
  model: model(XY, {
    objectives: [obj('f1', 'max', 1, 1), obj('f2', 'max', -1, 1)],
    system: [row('<=', 3, 1, 0), row('<=', 3, 0, 1)],
  }),
  method: null,
  result: {
    corners: { A: [3, 3], B: [0, 3], C: [0, 0], D: [3, 0] },
    cornerObjectives: { A: [6, 0], B: [3, 3], C: [0, 0], D: [3, -3] },
    optimal: null,
    nonDominated: ['A', 'B'],
    preferred: { x: [1, 3], f: [4, 2] },
    satisfying: { x: [3, 2], f: [5, -1] },
  },
};

export const ex2_1b: Ch2Fixture = {
  model: model(XY, {
    objectives: [obj('f1', 'max', 0, 1), obj('f2', 'max', -1, 1)],
    system: [row('<=', 3, 1, 0), row('<=', 3, 0, 1)],
  }),
  method: null,
  result: { x: qs(0, 3), objectives: qs(3, 3), optimal: 'B' },
};

// ── Ex 2-2 (p.96-97): epsilon-constraint ─────────────────────────────────
export const ex2_2: Ch2Fixture = {
  model: model(XY, {
    objectives: [obj('profit', 'max', 3, 2), obj('employment', 'max', 10, 5)],
    system: [row('<=', 10, 1, 1), row('<=', 20, 2, 3), row('<=', 7, 1, 0)],
  }),
  method: { id: 'epsConstraint', keep: 1, bounds: [{ objective: 0, rel: '>=', value: q(18) }] },
  result: { x: qs(7, 2), objectives: qs(25, 80) },
};

// ── Ex 2-3 (p.98-100): weighting ─────────────────────────────────────────
export const ex2_3: Ch2Fixture = {
  model: model(XY, {
    objectives: [obj('profit', 'max', 4000, 3000), obj('unitsA', 'max', 1, 0)],
    system: [row('<=', 500, 3, 1), row('<=', 400, 1, 1)],
  }),
  method: { id: 'weighting', weights: [q(3, 4), q(1, 4)], normalize: true },
  result: { x: qs(50, 350), objectives: qs(1250000, 50), Z: 146.3, weightedCoeffs: [0.679, 0.321], f1Scale: 7000 },
};

// ── Ex 2-4 (p.101-103): absolute priority ────────────────────────────────
export const ex2_4: Ch2Fixture = {
  model: model(XY, {
    objectives: [obj('risk', 'min', 4, 0), obj('profit', 'max', 6, 3)],
    system: [row('<=', 1000, 1, 1), row('<=', 700, 1, 0), row('<=', 700, 0, 1), row('>=', 200, 1, 0), row('>=', 200, 0, 1)],
  }),
  method: { id: 'lexicographic', order: [1, 0] },
  result: { x: qs(700, 300), objectives: qs(2800, 5100), stage1: { x: qs(700, 300), f2: 5100 }, stage2: { x: qs(700, 300), f1: 2800 } },
};

// ── Ex 2-5 (p.104-105): global criterion ─────────────────────────────────
export const ex2_5: Ch2Fixture = {
  model: model(XY, {
    objectives: [obj('profit', 'max', 4000, 3000), obj('unitsA', 'max', 1, 0)],
    system: [row('<=', 500, 2, 1), row('<=', 400, 1, 1)],
  }),
  method: { id: 'globalCriterion', p: 1 },
  result: {
    x: qs(250, 0),
    objectives: qs(1000000, 250),
    ideals: { f1: { value: 1300000, x: [100, 300] }, f2: { value: 250, x: [250, 0] } },
    p2: { x: [230.7, 38.6], f1: 1038600, f1Printed: 1039000 },
  },
  erratum: 'modm.note.ex2_5_constraint',
  notes: ['modm.note.ex2_5_rounding'],
};

// ── Ex 2-6 / 2-7 (p.110-111): deviation arithmetic ───────────────────────
export const ex2_6 = {
  goals: { profit: 10, overtime: 1000, inventory: 20 },
  achieved: { profit: 11, overtime: 1050 },
  deviations: { d1plus: 1, d2plus: 50 },
};
export const ex2_7 = {
  goals: ex2_6.goals,
  achieved: { profit: 8, overtime: 960, inventory: 17 },
  deviations: { d1minus: 2, d2minus: 40, d3minus: 3, d3plus: 0 },
};

// ── Ex 2-8 (p.114-115): goal constraint ──────────────────────────────────
export const ex2_8 = {
  profitGoal: { target: 10, coeffs: { xA: 0.5, xB: 0.2, xC: 0.1 } },
  printedCoeffB: 0.3,
};

// ── Ex 2-9 (p.118-120): advertising, integer ────────────────────────────
export const ex2_9: Ch2Fixture = {
  model: model(XY, {
    integer: [true, true],
    goals: [
      goal('budget', 1, '<=', 40, [3, 1.5]),
      goal('exposed', 2, '>=', 20, [2, 1]),
      goal('influenced', 3, '>=', 5, [0.8, 0.3]),
      goal('tvMin', 4, '>=', 9, [1, 0]),
      goal('magMin', 5, '>=', 5, [0, 1]),
    ],
  }),
  method: { id: 'goal', mode: 'both' },
  result: {
    achievement: qs(0, 0, 0, 0, 0),
    alternatives: [[9, 5], [9, 6], [9, 7], [9, 8], [10, 5], [10, 6]],
  },
};

// ── Ex 2-10 (p.120-123): sports facilities, integer ──────────────────────
const sports = [250, 100, 50, 200];
export const ex2_10: Ch2Fixture = {
  model: model(['x1', 'x2', 'x3', 'x4'], {
    integer: [true, true, true, true],
    system: [row('>=', 14, 1, 1, 1, 1), row('<=', 3000, ...sports)],
    goals: [
      goal('budget', 1, '>=', 3000, sports),
      goal('capacity', 2, '>=', 10000, [600, 1200, 500, 1000]),
      goal('maintenance', 3, '<=', 45, [3, 10, 2, 2]),
      goal('maintenance2', 4, '<=', 55, [3, 10, 2, 2]),
      goal('basketball', 5, '>=', 6, [1, 0, 0, 0], 6),
      goal('football', 5, '>=', 4, [0, 1, 0, 0], 12),
      goal('tennis', 5, '>=', 10, [0, 0, 1, 0], 5),
      goal('pool', 5, '>=', 12, [0, 0, 0, 1], 10),
    ],
  }),
  method: { id: 'goal', mode: 'both' },
  result: { x: qs(1, 0, 7, 12), achievement: qs(0, 0, 0, 0, 93) },
  notes: ['modm.note.ex2_10_p4Form'],
};

// ── Ex 2-11 (p.123-126): investment, 10 continuous variables ─────────────
const ones10 = Array<number>(10).fill(1);
const unit10 = (j: number, v = 1) => ones10.map((_, i) => (i === j ? v : 0));
export const ex2_11: Ch2Fixture = {
  model: model(['x1', 'x2', 'x3', 'x4', 'x5', 'x6', 'x7', 'x8', 'x9', 'x10'], {
    system: [row('<=', 5000, ...ones10)],
    goals: [
      goal('x2min', 1, '>=', 500, unit10(1)),
      goal('x2max', 1, '<=', 1250, unit10(1)),
      goal('x10min', 2, '>=', 150, unit10(9)),
      goal('x10max', 3, '<=', 750, unit10(9)),
      goal('ratio1', 4, '=', 0, [0, 0, 0, 1, 1, -0.6, -0.6, 0, 0, 0]),
      goal('ratio2', 4, '=', 0, [0, 0, 0, 0, 0, -0.2, -0.2, 1, 1, 0]),
      goal('ratio3', 4, '=', 0, [0, 0, 0, 0, 0, -0.2, -0.2, 0, 0, 1]),
      goal('highRisk', 5, '<=', 1000, [1, 1, 1, 0, 0, 0, 0, 0, 0, 0]),
      goal('safe', 6, '>=', 3500, [0, 0, 0, 1, 1, 1, 1, 1, 1, 1]),
      goal('return', 7, '>=', 20000, [0.074, 0.184, 0.24, 0.09, 0.32, 0.12, 0.13, 0.11, 0.08, 0.15]),
      goal('invest', 8, '>=', 5000, ones10),
    ],
  }),
  method: { id: 'goal', mode: 'both' },
  result: { achievement: qs(0, 0, 0, 0, 0, 0, 19040, 0), bestReturn: 960 },
  notes: ['modm.note.ex2_11_goal7'],
};

// ── Ex 2-12 (p.126-130): graphical GP ────────────────────────────────────
const ex2_12Goals = [
  goal('profit', 1, '>=', 420, [30, 70]),
  goal('demand1', 2, '<=', 12, [1, 0]),
  goal('budget', 3, '<=', 6000, [300, 500]),
  goal('demand2', 4, '>=', 16, [0, 1]),
];
export const ex2_12: Ch2Fixture = {
  model: model(XY, { system: [row('>=', 140, 14, 10)], goals: ex2_12Goals }),
  method: { id: 'goal', mode: 'both' },
  result: {
    x: [q(5, 2), q(21, 2)],
    deviations: [
      { minus: q(0), plus: q(390) },
      { minus: q(19, 2), plus: q(0) },
      { minus: q(0), plus: q(0) },
      { minus: q(11, 2), plus: q(0) },
    ],
    achievement: [q(0), q(0), q(0), q(11, 2)],
  },
  erratum: 'modm.note.ex2_12_sign',
};

// ── Ex 2-13 (p.130-131): Ex 2-12 plus P5: x1 - x2 = 0 ────────────────────
export const ex2_13: Ch2Fixture = {
  model: model(XY, { system: [row('>=', 140, 14, 10)], goals: [...ex2_12Goals, goal('equal', 5, '=', 0, [1, -1])] }),
  method: { id: 'goal', mode: 'both' },
  result: {
    x: [q(5, 2), q(21, 2)],
    deviations: [
      { minus: q(0), plus: q(390) },
      { minus: q(19, 2), plus: q(0) },
      { minus: q(0), plus: q(0) },
      { minus: q(11, 2), plus: q(0) },
      { minus: q(8), plus: q(0) },
    ],
    achievement: [q(0), q(0), q(0), q(11, 2), q(8)],
  },
};
