import { describe, it, expect } from 'vitest';
import { QUIZ, type Question } from './quiz';
import { solveModm } from '../engine/modm';
import { toNumber } from '../engine/modm/rational';
import { ex2_4, ex2_5, ex2_12, ex2_13 } from '../engine/modm/__fixtures__/ch2';
import type { ModmMethod, ModmModel, ModmResult } from '../engine/modm/types';

const O = { rounding: { mode: 'precise' as const }, artificial: 'bigM' as const };
const solve = (m: ModmModel, method: ModmMethod): ModmResult => {
  const o = solveModm(m, method, O);
  if (!o.ok) throw new Error(JSON.stringify(o.issues));
  return o.value;
};
const q = (id: number): Question => QUIZ.find((x) => x.id === id)!;
const rightEn = (id: number) => q(id).options![q(id).answer]!.en;
const nums = (r: ModmResult) => r.x.map(toNumber);

// Numeric chapter-2 questions are built on the app's own samples; each right answer is checked against the engine.
describe('chapter 2 numeric quiz questions agree with the engine', () => {
  it('Ex 2-12: the first priority level that is not fully achieved is P4', () => {
    const r = solve(ex2_12.model, ex2_12.method!);
    const idx = r.achievement!.findIndex((a) => toNumber(a) !== 0);
    expect(rightEn(40)).toBe(`P${idx + 1}`);
    expect(toNumber(r.achievement![idx]!)).toBe(5.5);
    expect(q(40).whyEn).toContain('5.5');
  });
  it('Ex 2-13: adding P5 (x1 = x2) leaves x unchanged and the new goal misses by 8', () => {
    const a = solve(ex2_12.model, ex2_12.method!), b = solve(ex2_13.model, ex2_13.method!);
    expect(nums(b)).toEqual(nums(a));
    const last = b.deviations![4]!;
    expect(toNumber(last.minus) + toNumber(last.plus)).toBe(8);
    expect(q(41).answer).toBe(0); // true
    expect(q(41).whyEn).toContain('8');
  });
  it('Ex 2-4: risk first instead of profit first moves the plan from (700, 300) to (200, 700)', () => {
    const base = solve(ex2_4.model, { id: 'lexicographic', order: [1, 0] });
    const flip = solve(ex2_4.model, { id: 'lexicographic', order: [0, 1] });
    expect(nums(base)).toEqual([700, 300]);
    expect(nums(flip)).toEqual([200, 700]);
    expect(rightEn(42)).toBe('(200, 700)');
  });
  it('Ex 2-5: p = 2 gives more profit than p = 1', () => {
    const p1 = solve(ex2_5.model, { id: 'globalCriterion', p: 1 });
    const p2 = solve(ex2_5.model, { id: 'globalCriterion', p: 2 });
    expect(toNumber(p2.objectives[0]!)).toBeGreaterThan(toNumber(p1.objectives[0]!));
    expect(q(43).answer).toBe(0); // true
  });
});
