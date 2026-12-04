import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ahpConsistency, ahpWeights } from '../weights/ahp';
import { irOf, suggestRepair, worstJudgment, SAATY } from '../weights/repair';
import { ex1_8, ex1_9 } from '../__fixtures__/textbook';

const PRECISE = { rounding: { mode: 'precise' as const } };
const irSolution = (a: number[][]) => {
  const w = ahpWeights({ matrix: a, method: 'approximate' }, PRECISE);
  if (!w.ok) throw new Error('weights');
  const c = ahpConsistency({ matrix: a, w: w.value.w }, PRECISE);
  if (!c.ok) throw new Error('consistency');
  return c.value.IR;
};

/** random reciprocal matrix on Saaty's scale */
const reciprocal = (n: number) => fc.array(fc.constantFrom(...SAATY), { minLength: (n * (n - 1)) / 2, maxLength: (n * (n - 1)) / 2 }).map((v) => {
  const a = Array.from({ length: n }, () => Array<number>(n).fill(1));
  let k = 0;
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { a[i]![j] = v[k]!; a[j]![i] = 1 / v[k++]!; }
  return a;
});

describe('AHP repair hint', () => {
  it('irOf matches the IR the solution shows', () => {
    fc.assert(fc.property(fc.integer({ min: 3, max: 7 }).chain(reciprocal), (a) => { expect(irOf(a)).toBeCloseTo(irSolution(a)!, 10); }), { numRuns: 60 });
  });

  it('offers nothing for an acceptable matrix', () => {
    expect(suggestRepair(ex1_8.criteria)).toBeNull();
  });

  it('Ex 1-9 high-school matrix (IR 0.181): one change makes it acceptable', () => {
    const a = ex1_9.highSchool.matrix;
    const r = suggestRepair(a)!;
    expect(r.before).toBeCloseTo(irOf(a), 12);
    expect(r.enough).toBe(true);
    expect(r.IR).toBeLessThanOrEqual(0.1);
    const b = a.map((row) => [...row]); b[r.i]![r.j] = r.to; b[r.j]![r.i] = 1 / r.to;
    expect(irOf(b)).toBeCloseTo(r.IR, 12);
    const worst = worstJudgment(a)!;
    expect(worst.i).toBeLessThan(worst.j);
  });

  it('never makes things worse, and when it says "enough" the matrix is acceptable', () => {
    fc.assert(fc.property(fc.integer({ min: 3, max: 6 }).chain(reciprocal), (a) => {
      const r = suggestRepair(a);
      if (!r) return;
      expect(r.IR).toBeLessThan(r.before);
      expect(r.enough).toBe(r.IR <= 0.1);
      expect(SAATY.some((v) => Math.abs(v - r.to) < 1e-12)).toBe(true);
    }), { numRuns: 80 });
  });
});
