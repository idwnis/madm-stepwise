import { describe, it, expect } from 'vitest';
import { ex1_10, ex1_11, ex1_14 } from '../__fixtures__/textbook';
import { aggregateRankings, poset } from '../aggregate/aggregate';
import { groupPairwise } from '../weights/group';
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
