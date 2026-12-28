import { describe, it, expect } from 'vitest';
import { ex1_1, ex1_2, ex1_3, ex1_5 } from '../__fixtures__/textbook';
import { quantify } from '../preprocess/qualitative';
import { vectorNormalize } from '../preprocess/vector';
import { linearNormalize } from '../preprocess/linear';
import { minMaxNormalize } from '../preprocess/minmax';
import { makeRounder } from '../core/rounding';
import { BOOK, PRECISE, expectClose, unwrap } from './helpers';
import type { Criterion, Direction } from '../core/types';

const crit = ex1_1.criteria as unknown as Criterion[];
const dirs = (d: readonly string[]) => d as Direction[];
const m = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);

describe('rounding', () => {
  it('rounds half away from zero at k decimals, tolerant of float noise', () => {
    const r = makeRounder({ mode: 'rounded', decimals: 3 });
    expect(r(0.0315)).toBe(0.032);
    expect(r(1.0005)).toBe(1.001);
    expect(r(-0.0004)).toBe(0);
    expect(Object.is(r(-0.0004), -0)).toBe(false);
  });
  it('precise mode is identity', () => {
    expect(makeRounder({ mode: 'precise' })(1 / 3)).toBe(1 / 3);
  });
});

describe('qualitative → quantitative (T §1-5, Example 1-1 → Table 1-3)', () => {
  it('reproduces Table 1-3 and flips negative qualitative criteria to positive', () => {
    const v = unwrap(quantify({ criteria: crit, raw: ex1_1.raw as unknown as (number | string)[][] }, PRECISE));
    expect(v.matrix).toEqual(m(ex1_1.quantified));
    expect(v.directions).toEqual(ex1_1.directionsAfter);
  });
  it('rejects unknown labels and numbers in qualitative cells are kept as given scores', () => {
    const o = quantify({ criteria: crit, raw: [[1, 'XX', 'M', 1, 'L'], [2, 'L', 'M', 1, 'L']] }, PRECISE);
    expect(o.ok).toBe(false);
    expect(o.issues[0]?.code).toBe('qualitative.unknownLabel');
  });
  it('rejects text in a quantitative column', () => {
    const o = quantify({ criteria: crit, raw: [['H', 'L', 'M', 1, 'L'], [2, 'L', 'M', 1, 'L']] }, PRECISE);
    expect(o.ok).toBe(false);
    expect(o.issues[0]?.code).toBe('input.notANumber');
  });
});

describe('qualitative criteria on their own range', () => {
  const on = (min: number, max: number, direction: Direction): Criterion => ({ id: 'a', name: 'a', kind: 'qualitative', direction, range: { min, max } });
  it('keeps a positive score and reverses a negative one (min + max − x)', () => {
    const o = quantify({ criteria: [on(1, 100, 'positive'), on(1, 100, 'negative'), on(1, 11, 'negative')], raw: [[73, 30, 1], [5.5, 100, 11]] }, PRECISE);
    const v = unwrap(o);
    expect(v.matrix).toEqual([[73, 71, 11], [5.5, 1, 1]]);
    expect(v.directions).toEqual(['positive', 'positive', 'positive']);
    expect(o.steps.map((s) => s.id)).toEqual(['qualitative.range', 'qualitative.convert']);
    expect(o.steps[0]!.substitutions![0]!.latex).toBe('r_{12} = 1 + 100 - 30 = 71');
  });
  it('has no float noise after reversing', () => {
    expect(unwrap(quantify({ criteria: [on(0, 1, 'negative')], raw: [[0.9], [0.3]] }, PRECISE)).matrix).toEqual([[0.1], [0.7]]);
  });
  it('mixes with the book scale, which keeps its own step', () => {
    const o = quantify({ criteria: [on(1, 5, 'positive'), { id: 'b', name: 'b', kind: 'qualitative', direction: 'negative' }], raw: [[4, 'H'], [2, 'L']] }, PRECISE);
    expect(unwrap(o).matrix).toEqual([[4, 3], [2, 7]]);
    expect(o.steps.map((s) => s.id)).toEqual(['qualitative.scale', 'qualitative.range', 'qualitative.convert']);
  });
  it('rejects a score outside the range and a word', () => {
    expect(quantify({ criteria: [on(1, 5, 'positive')], raw: [[6]] }, PRECISE).issues[0]).toMatchObject({ code: 'qualitative.outsideRange', params: { row: 0, col: 0, min: 1, max: 5 } });
    expect(quantify({ criteria: [on(1, 5, 'positive')], raw: [['H']] }, PRECISE).issues[0]?.code).toBe('input.notANumber');
  });
});

describe('vector normalization (T p.9–10, Example 1-2)', () => {
  it('matches Table 1-4 in rounded mode', () => {
    const v = unwrap(vectorNormalize({ matrix: m(ex1_1.quantified) }, BOOK));
    expectClose(v.norms, ex1_2.norms, 1e-9);
    expectClose(v.normalized, ex1_2.normalized, 1e-9);
  });
  it('matches the book to 3 decimals in precise mode', () => {
    const v = unwrap(vectorNormalize({ matrix: m(ex1_1.quantified) }, PRECISE));
    expectClose(v.normalized, ex1_2.normalized, 6e-4);
  });
  it('errors on an all-zero column', () => {
    const o = vectorNormalize({ matrix: [[0, 1], [0, 2]] }, PRECISE);
    expect(o.ok).toBe(false);
    expect(o.issues[0]).toMatchObject({ code: 'normalize.zeroColumn', params: { col: 0 } });
  });
});

describe('linear normalization (T p.10–12, Example 1-3)', () => {
  it('matches Table 1-5 (mixed directions → min/a for the negative criterion)', () => {
    const v = unwrap(linearNormalize({ matrix: m(ex1_1.quantified), directions: dirs(ex1_1.directionsAfter) }, BOOK));
    expectClose(v.normalized, ex1_3.normalized, 1e-9);
    expect(v.negativeFormula).toBe('minOverA');
  });
  it('matches Example 1-5 step 2 (Table 1-15)', () => {
    const v = unwrap(linearNormalize({ matrix: m(ex1_5.quantified), directions: dirs(ex1_5.directions) }, BOOK));
    expectClose(v.normalized, ex1_5.linear, 1e-9);
  });
  it('uses 1 − a/max when every criterion is negative (book rule), and honours an override', () => {
    const matrix = [[2, 4], [4, 8]];
    const auto = unwrap(linearNormalize({ matrix, directions: ['negative', 'negative'] }, PRECISE));
    expect(auto.negativeFormula).toBe('oneMinusAOverMax');
    expectClose(auto.normalized, [[0.5, 0.5], [0, 0]]);
    const forced = unwrap(linearNormalize({ matrix, directions: ['negative', 'negative'], negativeFormula: 'minOverA' }, PRECISE));
    expectClose(forced.normalized, [[1, 1], [0.5, 0.5]]);
  });
  it('errors on zero in a negative column with min/a, and on negative values', () => {
    expect(linearNormalize({ matrix: [[0, 1], [2, 3]], directions: ['negative', 'positive'] }, PRECISE).issues[0]?.code).toBe('linear.zeroValue');
    expect(linearNormalize({ matrix: [[-1, 1], [2, 3]], directions: ['positive', 'positive'] }, PRECISE).issues[0]?.code).toBe('linear.negativeValue');
  });
});

describe('min–max ("fuzzy") normalization (T p.12–13)', () => {
  it('maps best to 1 and worst to 0 for both directions', () => {
    const v = unwrap(minMaxNormalize({ matrix: [[1, 10], [3, 20], [5, 30]], directions: ['positive', 'negative'] }, PRECISE));
    expectClose(v.normalized, [[0, 1], [0.5, 0.5], [1, 0]]);
  });
  it('warns and returns 0 for a constant column', () => {
    const o = minMaxNormalize({ matrix: [[2, 1], [2, 3]], directions: ['positive', 'positive'] }, PRECISE);
    const v = unwrap(o);
    expectClose(v.normalized.map((r) => r[0]!), [0, 0]);
    expect(o.issues[0]?.code).toBe('minmax.constantColumn');
  });
});
