import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ex1_1, ex1_4, ex1_5, ex1_6, ex1_8, ex1_9 } from '../__fixtures__/textbook';
import { entropyWeights } from '../weights/entropy';
import { ahpWeights, ahpConsistency } from '../weights/ahp';
import { leastSquaresWeights } from '../weights/leastSquares';
import { BOOK, PRECISE, expectClose, unwrap } from './helpers';

const m = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);

describe('entropy (T p.13–20)', () => {
  it('Example 1-4 in rounded mode reproduces every printed intermediate', () => {
    const v = unwrap(entropyWeights({ matrix: m(ex1_1.quantified), lambda: [...ex1_4.lambda] }, BOOK));
    expectClose(v.colSums, ex1_4.colSums);
    expectClose(v.P.map((r) => r[0]!), [ex1_4.p11, ex1_4.p21, ex1_4.p31, ex1_4.p41]);
    expectClose(v.k, ex1_4.k);
    expectClose(v.E, ex1_4.E);
    expectClose(v.d, ex1_4.d);
    expectClose(v.sumD, ex1_4.sumD);
    expectClose(v.w, ex1_4.w);
    expectClose(v.adjusted!.sumLambdaW, ex1_4.sumLambdaW);
    // book's w'_5 is not reproducible exactly (PLAN E10) → 2e-3 tolerance
    expectClose(v.adjusted!.w, ex1_4.wAdjusted, 2e-3);
  });
  it('Example 1-6 in rounded mode gives the printed E, d (corrected) and w', () => {
    const v = unwrap(entropyWeights({ matrix: m(ex1_6.matrix) }, BOOK));
    expectClose(v.P, ex1_6.entropyP);
    expectClose(v.E, ex1_6.E);
    expectClose(v.d, ex1_6.d);
    expectClose(v.w, ex1_6.w);
  });
  it('Example 1-5 weights in precise mode', () => {
    const v = unwrap(entropyWeights({ matrix: m(ex1_5.quantified) }, PRECISE));
    expectClose(v.w, ex1_5.entropyW, 6e-4);
  });
  it('treats 0·ln0 as 0, gives weight 0 to a constant column, and sums to 1', () => {
    const v = unwrap(entropyWeights({ matrix: [[0, 5, 1], [4, 5, 2], [6, 5, 3]] }, PRECISE));
    expect(v.w[1]).toBeCloseTo(0, 12);
    expect(v.w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
  });
  it('rejects negative values, zero columns, m < 2 and all-constant matrices', () => {
    expect(entropyWeights({ matrix: [[-1, 2], [3, 4]] }, PRECISE).issues[0]?.code).toBe('entropy.negativeValue');
    expect(entropyWeights({ matrix: [[0, 2], [0, 4]] }, PRECISE).issues[0]?.code).toBe('entropy.zeroColumn');
    expect(entropyWeights({ matrix: [[1, 2]] }, PRECISE).issues[0]?.code).toBe('entropy.tooFewAlternatives');
    expect(entropyWeights({ matrix: [[1, 2], [1, 2]] }, PRECISE).issues[0]?.code).toBe('entropy.noInformation');
  });
  it('property: weights are non-negative and sum to 1', () => {
    fc.assert(fc.property(
      fc.integer({ min: 2, max: 6 }).chain((rows) => fc.integer({ min: 1, max: 6 }).chain((cols) =>
        fc.array(fc.array(fc.double({ min: 0.01, max: 1000, noNaN: true }), { minLength: cols, maxLength: cols }), { minLength: rows, maxLength: rows }))),
      (matrix) => {
        const o = entropyWeights({ matrix }, PRECISE);
        if (!o.ok) return o.issues[0]?.code === 'entropy.noInformation';
        return o.value.w.every((x) => x >= -1e-12) && Math.abs(o.value.w.reduce((a, b) => a + b, 0) - 1) < 1e-9;
      }));
  });
});

describe('AHP weights and consistency (T p.42–51)', () => {
  it('Example 1-8 criteria, rounded mode', () => {
    const v = unwrap(ahpWeights({ matrix: m(ex1_8.criteria), method: 'approximate' }, BOOK));
    expectClose(v.normalized[0]!, ex1_8.criteriaNormalizedRow1);
    expectClose(v.w, [0.477, 0.259, 0.198, 0.067]); // book: .068 (E12)
    expectClose(v.w, ex1_8.criteriaW, 1.5e-3);
    // continue from the book's own weights, as the book does
    const c = unwrap(ahpConsistency({ matrix: m(ex1_8.criteria), w: [...ex1_8.criteriaW] }, BOOK));
    expectClose(c.WSV!, ex1_8.WSV, 1.5e-3); // E13 rounding tie
    expectClose(c.CV!, ex1_8.CV, 6e-3);
    expectClose(c.lambdaMax!, ex1_8.lambdaMax, 3e-3);
    expectClose(c.II!, ex1_8.II, 1.5e-3);
    expectClose(c.IR!, ex1_8.IR, 1.5e-3);
    expect(c.acceptable).toBe(true);
  });
  it.each(['capacity', 'service', 'price', 'process'] as const)('Example 1-8 alternatives w.r.t. %s', (k) => {
    const v = unwrap(ahpWeights({ matrix: m(ex1_8[k].matrix), method: 'approximate' }, BOOK));
    expectClose(v.w, ex1_8[k].w, 1.5e-3);
  });
  it.each(['highSchool', 'university', 'mainCriteria'] as const)('Example 1-9 %s weights', (k) => {
    const v = unwrap(ahpWeights({ matrix: m(ex1_9[k].matrix), method: 'approximate' }, PRECISE));
    expectClose(v.w, ex1_9[k].w, 1.5e-2);
  });
  it('exact eigenvector is close to the approximation and exact for consistent matrices', () => {
    const v = unwrap(ahpWeights({ matrix: m(ex1_8.criteria), method: 'eigenvector' }, PRECISE));
    expectClose(v.w, [0.4769, 0.262, 0.1957, 0.0653], 5e-4);
    const w = [0.5, 0.3, 0.2];
    const A = w.map((wi) => w.map((wj) => wi / wj));
    expectClose(unwrap(ahpWeights({ matrix: A, method: 'eigenvector' }, PRECISE)).w, w, 1e-10);
    expectClose(unwrap(ahpWeights({ matrix: A, method: 'approximate' }, PRECISE)).w, w, 1e-12);
  });
  it('n ≤ 2 needs no consistency check; n > 10 has no IRI', () => {
    const c = unwrap(ahpConsistency({ matrix: [[1, 3], [1 / 3, 1]], w: [0.75, 0.25] }, PRECISE));
    expect(c.IR).toBe(0);
    expect(c.acceptable).toBe(true);
    const n = 11;
    const A = Array.from({ length: n }, () => Array(n).fill(1));
    const o = ahpConsistency({ matrix: A, w: Array(n).fill(1 / n) }, PRECISE);
    expect(o.issues.some((i) => i.code === 'ahp.noRandomIndex')).toBe(true);
  });
  it('validates the pairwise matrix', () => {
    expect(ahpWeights({ matrix: [[1, 2], [2, 1]], method: 'approximate' }, PRECISE).issues[0]?.code).toBe('pairwise.notReciprocal');
    expect(ahpWeights({ matrix: [[2, 1], [1, 1]], method: 'approximate' }, PRECISE).issues[0]?.code).toBe('pairwise.diagonal');
    expect(ahpWeights({ matrix: [[1, 0], [0, 1]], method: 'approximate' }, PRECISE).issues[0]?.code).toBe('pairwise.nonPositive');
    expect(ahpWeights({ matrix: [[1, 2, 3], [0.5, 1]], method: 'approximate' }, PRECISE).issues[0]?.code).toBe('input.notSquare');
  });
});

describe('weighted least squares (named in T p.13; Hwang & Yoon 1981)', () => {
  it('recovers the exact weights of any consistent matrix', () => {
    fc.assert(fc.property(fc.array(fc.double({ min: 0.05, max: 1, noNaN: true }), { minLength: 2, maxLength: 7 }), (raw) => {
      const s = raw.reduce((a, b) => a + b, 0);
      const w = raw.map((x) => x / s);
      const A = w.map((wi) => w.map((wj) => wi / wj));
      const v = unwrap(leastSquaresWeights({ matrix: A }, PRECISE));
      return v.w.every((x, i) => Math.abs(x - w[i]!) < 1e-9);
    }));
  });
  it('gives sensible weights for Example 1-8 (same order as AHP)', () => {
    const v = unwrap(leastSquaresWeights({ matrix: m(ex1_8.criteria) }, PRECISE));
    expect(v.w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    const order = (x: number[]) => x.map((_, i) => i).sort((a, b) => x[b]! - x[a]!);
    expect(order(v.w)).toEqual([0, 1, 2, 3]);
  });
});
