import { describe, expect, it } from 'vitest';
import katex from 'katex';
import { LESSONS, METHOD_TABLE } from './lessons';
import { EX1 } from './lessons.ch1';
import { GLOSSARY } from './glossary';
import { QUIZ } from './quiz';
import { normalize } from '../engine/preprocess/normalize';
import { entropyWeights } from '../engine/weights/entropy';
import { ahpConsistency, ahpWeights } from '../engine/weights/ahp';
import { leastSquaresWeights } from '../engine/weights/leastSquares';
import { saw } from '../engine/rank/saw';
import { topsis } from '../engine/rank/topsis';
import { electre } from '../engine/rank/electre';
import { aggregateRankings } from '../engine/aggregate/aggregate';
import { solveModm } from '../engine/modm';
import { fromNumber, q, toNumber } from '../engine/modm/rational';
import type { Goal, ModmMethod, ModmModel } from '../engine/modm/types';
import type { Outcome } from '../engine/core/types';

const P = { rounding: { mode: 'precise' as const } };
const ok = <T,>(o: Outcome<T>): T => { if (!o.ok) throw new Error(JSON.stringify(o.issues)); return o.value; };
const close = (a: readonly number[], b: readonly number[], digits = 3) => {
  expect(a).toHaveLength(b.length);
  a.forEach((x, i) => expect(x, `#${i}`).toBeCloseTo(b[i]!, digits));
};
const tex = (s: string) => katex.renderToString(s, { throwOnError: true, strict: false });

describe('lesson content', () => {
  it('ids are unique, every chapter has lessons, and every text is filled in both languages', () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
    expect(LESSONS.filter((l) => l.chapter === 1).length).toBe(14);
    expect(LESSONS.filter((l) => l.chapter === 2).length).toBe(7);
    for (const l of LESSONS) {
      for (const s of [l.titleFa, l.titleEn, ...l.ideaFa, ...l.ideaEn, ...l.trapsFa, ...l.trapsEn]) expect(s.trim(), l.id).not.toBe('');
      expect(l.ideaFa.length, l.id).toBe(l.ideaEn.length);
      expect(l.trapsFa.length, l.id).toBe(l.trapsEn.length);
      expect(l.formulas.length, l.id).toBeGreaterThan(0);
      for (const f of l.formulas) for (const s of [f.nameFa, f.nameEn, f.symbolsFa, f.symbolsEn, f.useFa, f.useEn]) expect(s.trim(), l.id).not.toBe('');
      if (l.example) expect(l.example.fa.length, l.id).toBe(l.example.en.length);
    }
  });
  it('every formula compiles with KaTeX', () => {
    for (const l of LESSONS) for (const s of [...l.formulas.map((f) => f.latex), ...(l.example?.latex ?? [])]) expect(() => tex(s), `${l.id}: ${s}`).not.toThrow();
  });
  it('terms and quiz links exist, and every quiz question is linked from a lesson of its chapter', () => {
    const terms = new Set(GLOSSARY.map((g) => g.id));
    for (const l of LESSONS) {
      for (const t of l.terms) expect(terms.has(t), `${l.id} → ${t}`).toBe(true);
      for (const id of l.quiz) expect(QUIZ.find((x) => x.id === id)?.chapter, `${l.id} → quiz ${id}`).toBe(l.chapter);
    }
    const linked = new Set(LESSONS.flatMap((l) => l.quiz));
    expect(QUIZ.filter((x) => !linked.has(x.id)).map((x) => x.id)).toEqual([]);
  });
  it('the method table is filled in both languages', () => {
    for (const r of METHOD_TABLE) for (const s of [r.fa, r.en, r.kindFa, r.kindEn, r.inputFa, r.inputEn, r.noteFa, r.noteEn]) expect(s.trim(), r.id).not.toBe('');
  });
});

describe('chapter 1 worked examples agree with the engine', () => {
  const A = EX1.matrix, dir = [...EX1.directions], w = EX1.weights;
  it('normalization', () => {
    const v = ok(normalize({ matrix: A, directions: dir, kind: 'vector' }, P)).normalized;
    close(v.map((r) => r[0]!), [0.503, 0.574, 0.646]);
    expect(Math.sqrt(194)).toBeCloseTo(13.928, 3);
    const lin = ok(normalize({ matrix: A, directions: dir, kind: 'linear' }, P)).normalized;
    close(lin.map((r) => r[0]!), [0.778, 0.889, 1]);
    close(lin.map((r) => r[2]!), [0.778, 0.875, 1]);
    close(ok(normalize({ matrix: A, directions: dir, kind: 'minmax' }, P)).normalized.map((r) => r[0]!), [0, 0.5, 1]);
  });
  it('entropy', () => {
    const e = ok(entropyWeights({ matrix: A }, P));
    close(e.P.map((r) => r[0]!), [0.292, 0.333, 0.375]);
    expect(e.k).toBeCloseTo(0.910, 3);
    close(e.E, [0.995, 0.987, 0.995]);
    close(e.d, [0.0048, 0.013, 0.0048], 4);
    expect(e.sumD).toBeCloseTo(0.0225, 4);
    close(e.w, [0.211, 0.577, 0.211]);
  });
  it('AHP weights, consistency and least squares', () => {
    const a = ok(ahpWeights({ matrix: EX1.ahp, method: 'approximate' }, P));
    close(a.colSums, [1.533, 4.5, 8]);
    close(a.w, [0.648, 0.230, 0.122]);
    const c = ok(ahpConsistency({ matrix: EX1.ahp, w: a.w }, P));
    close(c.WSV!, [1.948, 0.690, 0.367]);
    close(c.CV!, [3.007, 3.003, 3.001]);
    expect(c.lambdaMax!).toBeCloseTo(3.004, 3);
    expect(c.II!).toBeCloseTo(0.0018, 4);
    expect(c.IR!).toBeCloseTo(0.003, 3);
    const ls = ok(leastSquaresWeights({ matrix: EX1.ahp }, P));
    close([ls.B[0]![0]!, ls.B[0]![1]!, ls.B[0]![2]!], [2.151, -3.333, -5.2]);
    close(ls.w, [0.651, 0.221, 0.127]);
  });
  it('SAW, TOPSIS and ELECTRE', () => {
    const s = ok(saw({ matrix: A, directions: dir, weights: w, normalization: 'linear' }, P));
    close(s.ranking.scores, [0.844, 0.853, 0.900]);
    const t = ok(topsis({ matrix: A, directions: dir, weights: w, normalization: 'vector' }, P));
    close(t.V[0]!, [0.251, 0.210, 0.129]);
    close(t.V[1]!, [0.287, 0.163, 0.115]);
    close(t.V[2]!, [0.323, 0.140, 0.101]);
    close(t.idealPos, [0.323, 0.210, 0.101]);
    close(t.idealNeg, [0.251, 0.140, 0.129]);
    close(t.dPos, [0.077, 0.061, 0.070]);
    close(t.dNeg, [0.070, 0.045, 0.077]);
    close(t.ranking.scores, [0.475, 0.427, 0.525]);
    const e = ok(electre({ matrix: A, directions: dir, weights: w, normalization: 'vector' }, P));
    expect(e.I[1]![0]).toBeCloseTo(0.7, 6);
    expect(e.I[0]![1]).toBeCloseTo(0.3, 6);
    expect(e.Ibar).toBeCloseTo(0.5, 6);
    expect(e.NIbar).toBeCloseTo(0.899, 3);
    expect(e.NI[2]![1]).toBeCloseTo(0.649, 3);
    expect(e.F).toEqual([[0, 0, 0], [0, 0, 0], [0, 1, 0]]);
    expect(e.kernel).toEqual([0, 2]);
    // combining the three rankings
    const g = ok(aggregateRankings([{ method: 'saw', ranks: s.ranking.ranks }, { method: 'topsis', ranks: t.ranking.ranks }, { method: 'electre', ranks: e.ranking.ranks }], P));
    expect(s.ranking.ranks).toEqual([3, 2, 1]);
    expect(t.ranking.ranks).toEqual([2, 3, 1]);
    expect(e.ranking.ranks).toEqual([2, 3, 1]);
    close(g.meanRank.mean, [2.333, 2.667, 1]);
    expect(g.borda.C).toEqual([1, 0, 2]);
    expect(g.borda.R).toEqual([1, 2, 0]);
    expect(g.copeland.score).toEqual([0, -2, 2]);
  });
  it('AHP synthesis and group AHP', () => {
    expect(0.6 * 0.7 + 0.4 * 0.4).toBeCloseTo(0.58, 6);
    expect(0.6 * 0.3 + 0.4 * 0.6).toBeCloseTo(0.42, 6);
    expect(Math.cbrt(36)).toBeCloseTo(3.30, 2);
    expect((2 * 9 * 6) ** 0.25).toBeCloseTo(3.22, 2);
  });
});

describe('chapter 2 worked examples agree with the engine', () => {
  const d = fromNumber;
  const m: ModmModel = {
    varNames: ['x1', 'x2'], integer: [false, false],
    objectives: [{ name: 'f1', sense: 'max', coeffs: [d(3), d(1)] }, { name: 'f2', sense: 'max', coeffs: [d(1), d(2)] }],
    system: [{ coeffs: [d(1), d(1)], rel: '<=', rhs: d(4) }, { coeffs: [d(1), d(0)], rel: '<=', rhs: d(3) }, { coeffs: [d(0), d(1)], rel: '<=', rhs: d(3) }],
    goals: [],
  };
  const o = { rounding: { mode: 'precise' as const }, artificial: 'bigM' as const };
  const run = (method: ModmMethod, model = m) => {
    const r = ok(solveModm(model, method, o));
    return { x: r.x.map(toNumber), f: r.objectives.map(toNumber), v: r.value === undefined ? undefined : toNumber(r.value), r };
  };
  it('ideals (each objective alone)', () => {
    expect(run({ id: 'epsConstraint', keep: 0, bounds: [] }).f[0]).toBe(10);
    expect(run({ id: 'epsConstraint', keep: 1, bounds: [] }).f[1]).toBe(7);
  });
  it('ε-constraint', () => {
    const eps = (e: number) => run({ id: 'epsConstraint', keep: 0, bounds: [{ objective: 1, rel: '>=', value: d(e) }] });
    expect(eps(6)).toMatchObject({ x: [2, 2], f: [8, 6] });
    expect(eps(5).x).toEqual([3, 1]);
    expect(eps(7).x).toEqual([1, 3]);
  });
  it('weighting', () => {
    expect(run({ id: 'weighting', weights: [q(1, 2), q(1, 2)], normalize: false })).toMatchObject({ x: [3, 1], v: 7.5 });
    const n = run({ id: 'weighting', weights: [q(1, 2), q(1, 2)], normalize: true });
    expect(n.x).toEqual([3, 1]);
    expect(n.v!).toBeCloseTo(2.083, 3);
  });
  it('lexicographic', () => {
    expect(run({ id: 'lexicographic', order: [1, 0] })).toMatchObject({ x: [1, 3], f: [6, 7] });
  });
  it('global criterion, p = 1 and p = 2', () => {
    const g1 = run({ id: 'globalCriterion', p: 1 });
    expect(g1.x).toEqual([3, 1]);
    expect(g1.v!).toBeCloseTo(2 / 7, 6);
    const g2 = run({ id: 'globalCriterion', p: 2 });
    close(g2.x, [2.324, 1.676]);
    close(g2.f, [8.65, 5.68], 2);
    expect(g2.v!).toBeCloseTo(2 / 37, 6);
  });
  it('goal programming', () => {
    const goal = (coeffs: number[], target: number, priority: number): Goal =>
      ({ name: `G${priority}`, coeffs: coeffs.map(d), rel: '>=', target: d(target), unwanted: { minus: true, plus: false }, priority, weightMinus: q(1), weightPlus: q(1) });
    const g = run({ id: 'goal', mode: 'priorityTableau' }, { ...m, objectives: [], goals: [goal([3, 1], 9, 1), goal([1, 2], 7, 2)] });
    expect(g.x).toEqual([2.5, 1.5]);
    expect(g.r.achievement!.map(toNumber)).toEqual([0, 1.5]);
  });
});
