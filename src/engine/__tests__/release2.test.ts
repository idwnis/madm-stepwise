import { describe, it, expect } from 'vitest';
import { ex1_9, ex1_10, ex1_11, ex1_12, ex1_14 } from '../__fixtures__/textbook';
import { anp } from '../rank/anp';
import { aggregateRankings, poset } from '../aggregate/aggregate';
import { agreementStep, groupAgreement, groupPairwise } from '../weights/group';
import { ahpRank } from '../rank/ahp';
import { BOOK, PRECISE, unwrap, expectClose } from './helpers';

const m = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);
const equalWeights = (n: number) => ({ weights: Array<number>(n).fill(1 / n) });
const valuesAhp = (matrix: number[][], revised: boolean) => ahpRank({
  criteria: equalWeights(matrix[0]!.length),
  alternatives: matrix[0]!.map((_, j) => ({ values: matrix.map((r) => r[j]!), direction: 'positive' as const })),
  method: 'approximate', revised,
}, PRECISE);

describe('Examples 1-14 … 1-16: rank aggregation', () => {
  const list = Object.entries(ex1_14.ranks).map(([method, ranks]) => ({ method, ranks }));
  const v = unwrap(aggregateRankings(list, BOOK));

  it('mean rank (Table 1-36): A2 > A1 > A3 > A4', () => {
    expect(v.meanRank.mean).toEqual(ex1_14.mean);
    expect(v.meanRank.ranking.order).toEqual([1, 0, 2, 3]);
  });
  it('Borda majority matrix and ΣC / ΣR (Table 1-37): A1 = A2 > A3 > A4', () => {
    expect(v.borda.majority).toEqual(ex1_14.majority);
    expect(v.borda.C).toEqual(ex1_14.C);
    expect(v.borda.R).toEqual(ex1_14.R);
    expect(v.borda.ranking.ranks).toEqual([1, 1, 3, 4]);
  });
  it('Copeland ΣC − ΣR (Ex 1-16): 2, 2, −1, −3', () => {
    expect(v.copeland.score).toEqual(ex1_14.copeland);
    expect(v.copeland.ranking.ranks).toEqual([1, 1, 3, 4]);
  });
  it('Poset (p.77): A1, A2 incomparable above A3 above A4', () => {
    expect(v.poset.edges).toEqual(ex1_14.posetEdges);
    expect(v.poset.incomparable).toEqual([[0, 1]]);
    expect(v.poset.level).toEqual([0, 0, 1, 2]);
  });
  it('a single total order gives a chain', () => {
    expect(poset([[1, 2, 3], [1, 2, 3]]).edges).toEqual([[0, 1], [1, 2]]);
  });
  it('needs at least two methods', () => {
    expect(aggregateRankings(list.slice(0, 1), BOOK).ok).toBe(false);
  });
});

describe('Example 1-10: group AHP', () => {
  it('geometric mean of two experts', () => {
    const v = unwrap(groupPairwise({ matrices: [m(ex1_10.expert1), m(ex1_10.expert2)] }, BOOK));
    expectClose(v.combined, ex1_10.combined, 1.5e-3);
  });
  it('weighted: expert 1 twice as important → x′12 = 0.397', () => {
    const v = unwrap(groupPairwise({ matrices: [m(ex1_10.expert1), m(ex1_10.expert2)], expertWeights: [2, 1] }, BOOK));
    expect(v.combined[0]![1]).toBeCloseTo(ex1_10.weightedX12, 3);
  });
  it('the combined matrix stays reciprocal', () => {
    const v = unwrap(groupPairwise({ matrices: [m(ex1_10.expert1), m(ex1_10.expert2)] }, PRECISE));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) expect(v.combined[i]![j]! * v.combined[j]![i]!).toBeCloseTo(1, 12);
  });
  it('agreement: own weights, IR and distance from the group', () => {
    const X = [m(ex1_10.expert1), m(ex1_10.expert2)];
    const g = unwrap(groupPairwise({ matrices: X }, PRECISE));
    const a = groupAgreement({ matrices: X, combined: g.combined, method: 'approximate' }, PRECISE)!;
    expect(a.weights).toHaveLength(2);
    a.weights.forEach((w) => expect(w.reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12));
    a.distance.forEach((d, l) => {
      expect(d).toBeCloseTo(a.weights[l]!.reduce((s, x, j) => s + Math.abs(x - a.group[j]!), 0) / 2, 12);
      expect(d).toBeGreaterThan(0);
      expect(d).toBeLessThan(0.1); // the two experts largely agree: both put C3 far ahead
    });
    // the same matrix twice: no distance at all
    const same = groupAgreement({ matrices: [X[0]!, X[0]!], combined: X[0]!, method: 'approximate' }, PRECISE)!;
    expect(same.distance).toEqual([0, 0]);
    expect(agreementStep(same).explanation.key).toBe('group.agreement.same');
    expect(agreementStep(a).tables![0]!.values).toHaveLength(3);
  });
  it('rejects a non-reciprocal expert matrix', () => {
    expect(groupPairwise({ matrices: [[[1, 2], [2, 1]]] }, BOOK).ok).toBe(false);
  });
});

describe('Example 1-11: rank reversal and revised AHP', () => {
  it('standard AHP: A2 > A1 > A3 with three alternatives', () => {
    const v = unwrap(valuesAhp(m(ex1_11.matrix), false));
    expectClose(v.ranking.scores, ex1_11.ahp3, 5e-3);
    expect(v.ranking.order).toEqual([1, 0, 2]);
  });
  it('adding a copy of A2 reverses A1 and A2 (rank reversal)', () => {
    const v = unwrap(valuesAhp(m(ex1_11.withCopy), false));
    expectClose(v.ranking.scores, ex1_11.ahp4, 5e-3);
    expect(v.ranking.ranks).toEqual([1, 2, 4, 2]);
  });
  it('revised AHP keeps A2 = A4 > A1 > A3 (2/3, 19/27, 1/9, 19/27)', () => {
    const v = unwrap(valuesAhp(m(ex1_11.withCopy), true));
    expectClose(v.ranking.scores, ex1_11.revised4, 1e-12);
    expect(v.ranking.ranks).toEqual([3, 1, 4, 1]);
  });
});

describe('Example 1-9: hierarchical AHP with sub-criteria and quantitative criteria', () => {
  const run = (opts: typeof BOOK) => ahpRank({
    criteria: { pairwise: m(ex1_9.mainCriteria.matrix) },
    alternatives: [
      { values: [...ex1_9.distanceKm], direction: 'negative' },
      { values: [...ex1_9.costPercent], direction: 'negative' },
      { sub: { weights: [...ex1_9.education.weights], items: [{ pairwise: m(ex1_9.highSchool.matrix) }, { pairwise: m(ex1_9.university.matrix) }] } },
      { pairwise: m(ex1_9.climate.matrix) },
      { sub: { weights: [...ex1_9.quality.weights], items: [{ pairwise: m(ex1_9.transport.matrix) }, { pairwise: m(ex1_9.facilities.matrix) }] } },
    ],
    method: 'approximate',
  }, opts);
  const v = unwrap(run(PRECISE));

  it('quantitative criteria (Tables 1-22, 1-23)', () => {
    expectClose(v.local.map((r) => r[0]!), ex1_9.distanceW, 1e-3);
    expectClose(v.local.map((r) => r[1]!), ex1_9.costW, 1e-3);
  });
  it('sub-criteria combined (Table 1-29)', () => {
    expectClose(v.local.map((r) => r[2]!), ex1_9.education.combined, 3e-3);
    expectClose(v.local.map((r) => r[4]!), ex1_9.quality.combined, 1.5e-3);
    expectClose(v.local.map((r) => r[3]!), ex1_9.climate.w, 1.5e-3);
  });
  it('final ranking A > B > C > D (Table 1-31, with the weights of Table 1-30)', () => {
    expectClose(v.ranking.scores, ex1_9.final, 2e-3);
    expect(v.ranking.order).toEqual([0, 1, 2, 3]);
    expect(unwrap(run(BOOK)).ranking.order).toEqual([0, 1, 2, 3]);
  });
  it('the high-school matrix is inconsistent (IR ≈ .18, Table 1-29)', () => {
    const e = v.consistency.find((c) => c.criterion === 2 && c.sub === 0)!;
    expectClose([e.IR!], [ex1_9.highSchool.IR], 2e-3);
    expect(e.acceptable).toBe(false);
  });
  it('rejects mismatched sub-criteria', () => {
    const o = ahpRank({ criteria: { weights: [1] }, alternatives: [{ sub: { weights: [1], items: [] } }], method: 'approximate' }, PRECISE);
    expect(o.ok).toBe(false);
  });
});

describe('Examples 1-12 / 1-13: AHP ties, ANP chooses A', () => {
  const values = (j: number) => ({ values: ex1_12.costs.map((r) => r[j]!), direction: 'negative' as const });
  it('AHP with equal criteria weights gives 0.5 / 0.5 (Ex 1-12)', () => {
    const v = unwrap(ahpRank({ criteria: { pairwise: [[1, 1], [1, 1]] }, alternatives: [values(0), values(1)], method: 'approximate' }, PRECISE));
    expectClose(v.ranking.scores, ex1_12.ahp, 1e-9);
  });
  it('ANP supermatrix and limit (Ex 1-13)', () => {
    const o = anp({
      critByAlt: ex1_12.costs.map((r) => ({ values: [...r], direction: 'positive' as const })),
      altByCrit: [values(0), values(1)],
      method: 'approximate',
    }, PRECISE);
    const v = unwrap(o);
    expectClose(v.supermatrix.map((r) => r.slice(2)).slice(0, 2).flat(), [ex1_12.critByAlt[0]![0]!, ex1_12.critByAlt[1]![0]!, ex1_12.critByAlt[0]![1]!, ex1_12.critByAlt[1]![1]!], 1e-9);
    expectClose(v.criteriaWeights, ex1_12.limit.criteria, 1e-3);
    expectClose(v.alternativeWeights, ex1_12.limit.alternatives, 1e-3);
    expect(v.power % 2).toBe(1);
    expect(v.ranking.order).toEqual([0, 1]);
    // the book prints .88 / .12 / .63 / .37 as W³; these are the limit to 2 decimals (W³ itself still varies by column, PLAN E20)
    const two = (x: number[]) => x.map((y) => Math.round(y * 100) / 100);
    expect(two(v.criteriaWeights)).toEqual(ex1_12.W3.criteria);
    expect(two(v.alternativeWeights)).toEqual(ex1_12.W3.alternatives);
    expect(o.steps.find((s) => s.id === 'anp.limit')!.tables![0]!.id).toBe('W3');
  });
  it('ANP with pairwise comparisons equal to the ratios gives the same result', () => {
    const v = unwrap(anp({
      critByAlt: [{ pairwise: [[1, 5], [1 / 5, 1]] }, { pairwise: [[1, 20], [1 / 20, 1]] }],
      altByCrit: [{ pairwise: [[1, 2], [1 / 2, 1]] }, { pairwise: [[1, 1 / 2], [2, 1]] }],
      method: 'approximate',
    }, PRECISE));
    expectClose(v.alternativeWeights, ex1_12.limit.alternatives, 1e-3);
  });
});
