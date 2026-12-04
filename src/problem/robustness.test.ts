import { describe, it, expect } from 'vitest';
import { SAMPLES } from '../samples';
import { ex1_11 } from '../engine/__fixtures__/textbook';
import { runProblem } from './run';
import { bySensitivity, monteCarlo, perturb, rankReversal, ranksAt, rng } from './robustness';

const OPTS = { rounding: { mode: 'precise' as const } };
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.problem('en');

describe('perturb', () => {
  it('keeps the sum at 1 and stays within ±s before rescaling', () => {
    const rand = rng(7);
    const w = [0.5, 0.3, 0.2];
    for (let k = 0; k < 200; k++) {
      const v = perturb(w, 0.25, rand);
      expect(v.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
      v.forEach((x, j) => { expect(x).toBeGreaterThan(w[j]! * 0.75 / 1.25 - 1e-12); expect(x).toBeLessThan(w[j]! * 1.25 / 0.75 + 1e-12); });
    }
  });
  it('is repeatable with the same seed', () => {
    const a = rng(3), b = rng(3);
    expect(perturb([0.2, 0.8], 0.5, a)).toEqual(perturb([0.2, 0.8], 0.5, b));
  });
});

describe('Monte Carlo rank acceptability', () => {
  const p = sample('cars-compare');
  const w = runProblem(p, OPTS).weights!;
  const mc = monteCarlo(p, w, OPTS, { samples: 300, spread: 0.25, seed: 1 });

  it('gives a probability distribution over the ranks for every alternative', () => {
    for (const a of Object.values(mc.acceptability)) {
      a!.forEach((row) => expect(row.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 9));
    }
    expect(mc.samples).toBe(300);
  });
  it('with no spread the base result is kept every time', () => {
    const z = monteCarlo(p, w, OPTS, { samples: 20, spread: 0 });
    expect(z.allKeep).toBe(1);
    const base = ranksAt(p, w, OPTS);
    for (const [k, a] of Object.entries(z.acceptability)) base[k as 'saw']!.forEach((r, i) => expect(a![i]![r - 1]).toBe(1));
  });
  it('the textbook winner (Ex 1-14) stays first in most runs', () => {
    for (const k of ['saw', 'topsis'] as const) expect(mc.acceptability[k]![mc.base[k]![0]!]![0]!).toBeGreaterThan(0.6);
    expect(mc.allKeep).toBeGreaterThan(0);
    expect(mc.allKeep).toBeLessThanOrEqual(1);
  });
});

describe('rank reversal test', () => {
  it('with two alternatives only the copy test runs', () => {
    const r = rankReversal(sample('goods'), OPTS);
    expect(r.tested).toBe(2);
    expect(r.reversals.every((x) => x.kind === 'copy')).toBe(true);
  });
  it('Example 1-11: a copy of B makes AHP prefer A to B; revised AHP does not reverse', () => {
    const h = sample('house');
    const p = { ...h, alternatives: ['A', 'B', 'C'], values: ex1_11.matrix.map((r) => r.map(String)),
      criteria: h.criteria.slice(0, 3).map((c) => ({ ...c, kind: 'quantitative' as const, direction: 'positive' as const })),
      methods: ['ahp' as const], weights: { ...h.weights, kind: 'direct' as const, direct: ['1', '1', '1'] }, altPairwise: [null, null, null], altSub: [] };
    const r = rankReversal(p, OPTS);
    expect(r.reversals).toContainEqual({ method: 'ahp', kind: 'copy', alt: 1, pairs: [[1, 0]] });
    expect(rankReversal({ ...p, ahpRevised: true }, OPTS).reversals.filter((x) => x.kind === 'copy')).toEqual([]);
  });
  it('house example: SAW with linear normalization keeps the order when an alternative is removed', () => {
    const p = { ...sample('house'), methods: ['saw' as const], normalization: 'linear' as const };
    expect(rankReversal(p, OPTS).reversals.filter((x) => x.kind === 'remove')).toEqual([]);
  });
  it('finds rank reversal in AHP with distributive (x / Σx) local weights', () => {
    // A = (2, 5), B = (4, 1), C = (1, 9), equal weights: C ≻ A, but without B, A ≻ C
    const h = sample('house');
    const p = { ...h, alternatives: ['A', 'B', 'C'], values: [['2', '5'], ['4', '1'], ['1', '9']],
      criteria: h.criteria.slice(0, 2).map((c) => ({ ...c, kind: 'quantitative' as const, direction: 'positive' as const })),
      methods: ['ahp' as const], weights: { ...h.weights, kind: 'direct' as const, direct: ['1', '1'] }, altPairwise: [null, null], altSub: [] };
    const r = rankReversal(p, OPTS);
    expect(r.tested).toBe(3);
    expect(r.reversals).toContainEqual({ method: 'ahp', kind: 'remove', alt: 1, pairs: [[2, 0]] });
  });
});

describe('bySensitivity', () => {
  it('puts the weight with the smallest margin first and treats an open end as no limit', () => {
    const rows = bySensitivity([
      { criterion: 0, weight: 0.4, lo: 0, hi: 1 },
      { criterion: 1, weight: 0.3, lo: 0.25, hi: 1 },
      { criterion: 2, weight: 0.3, lo: 0, hi: 0.5 },
    ]);
    expect(rows.map((r) => r.criterion)).toEqual([1, 2, 0]);
    expect(rows[2]!.margin).toBe(Infinity);
  });
});
