import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ex1_5, ex1_6, ex1_7, ex1_8 } from '../__fixtures__/textbook';
import { saw } from '../rank/saw';
import { topsis } from '../rank/topsis';
import { electre } from '../rank/electre';
import { ahpRank } from '../rank/ahp';
import { linmap } from '../weights/linmap';
import { rankDescending } from '../core/ranking';
import { solveLP } from '../core/lp';
import { BOOK, PRECISE, expectClose, unwrap } from './helpers';
import type { Direction } from '../core/types';

const m = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);
const dirs = (d: readonly string[]) => d as Direction[];
const ex16 = { matrix: m(ex1_6.matrix), directions: dirs(ex1_6.directions), weights: [...ex1_6.w] };

describe('ranking helper', () => {
  it('uses competition ranking for ties (1, 2, 2, 4)', () => {
    expect(rankDescending([0.5, 0.7, 0.7, 0.1], PRECISE).ranks).toEqual([3, 1, 1, 4]);
    expect(rankDescending([0.5, 0.7, 0.7, 0.1], PRECISE).ties).toEqual([[1, 2]]);
  });
});

describe('SAW (T p.21–24, Example 1-5)', () => {
  it('reproduces the book in rounded mode', () => {
    const v = unwrap(saw({ matrix: m(ex1_5.quantified), directions: dirs(ex1_5.directions), weights: [...ex1_5.entropyW] }, BOOK));
    expectClose(v.normalized, ex1_5.linear);
    expectClose(v.ranking.scores, [0.538, 0.74, 0.706], 1.5e-3);
    expect(v.ranking.ranks).toEqual([3, 1, 2]);
    expect(v.best).toEqual([1]);
  });
  it('accepts weights that sum to 1 within rounding, renormalises others with a warning', () => {
    const o = saw({ matrix: [[1, 2], [2, 1]], directions: ['positive', 'positive'], weights: [2, 6] }, PRECISE);
    expect(o.issues.some((i) => i.code === 'weights.renormalized')).toBe(true);
    expectClose(unwrap(o).weights, [0.25, 0.75]);
  });
  it('works with min–max and vector normalization (students mix freely)', () => {
    const mm = unwrap(saw({ ...ex16, normalization: 'minmax' }, PRECISE));
    expect(mm.effectiveDirections.every((d) => d === 'positive')).toBe(true);
    const vec = unwrap(saw({ ...ex16, normalization: 'vector' }, PRECISE));
    expect(vec.effectiveDirections).toEqual(ex1_6.directions);
  });
});

describe('TOPSIS (T p.24–30, Example 1-6)', () => {
  it('reproduces every printed intermediate in rounded mode', () => {
    const v = unwrap(topsis(ex16, BOOK));
    expectClose(v.normalized, ex1_6.normalized);
    expectClose(v.V, ex1_6.V);
    expectClose(v.idealPos, ex1_6.idealPos);
    expectClose(v.idealNeg, ex1_6.idealNeg);
    expectClose(v.dPos, ex1_6.dPos);
    expectClose(v.dNeg, ex1_6.dNeg);
    expectClose(v.ranking.scores, ex1_6.CL);
    expect(v.ranking.ranks).toEqual(ex1_6.topsisRanks);
  });
  it('matches the book within rounding in precise mode', () => {
    const v = unwrap(topsis(ex16, PRECISE));
    expectClose(v.ranking.scores, ex1_6.CL, 4e-3);
  });
  it('property: CL ∈ [0,1]; the dominating alternative gets CL = 1', () => {
    fc.assert(fc.property(fc.array(fc.array(fc.integer({ min: 1, max: 50 }), { minLength: 3, maxLength: 3 }), { minLength: 2, maxLength: 5 }), (rows) => {
      const o = topsis({ matrix: rows, directions: ['positive', 'negative', 'positive'], weights: [0.3, 0.3, 0.4] }, PRECISE);
      if (!o.ok) return o.issues[0]?.code === 'topsis.identicalAlternatives';
      return o.value.ranking.scores.every((c) => c >= -1e-12 && c <= 1 + 1e-12);
    }));
    const v = unwrap(topsis({ matrix: [[9, 1], [5, 5], [1, 9]], directions: ['positive', 'negative'], weights: [0.5, 0.5] }, PRECISE));
    expect(v.ranking.scores[0]).toBeCloseTo(1, 12);
    expect(v.ranking.scores[2]).toBeCloseTo(0, 12);
  });
});

describe('ELECTRE (T p.30–39, Example 1-7)', () => {
  it('reproduces sets, I, NI, thresholds, H, G, F and the ranking in rounded mode', () => {
    const v = unwrap(electre(ex16, BOOK));
    for (const [key, set] of Object.entries(ex1_7.S)) {
      const [k, l] = key.split(',').map((x) => Number(x) - 1) as [number, number];
      expect(v.concordanceSets[k]![l]!.map((j) => j + 1)).toEqual(set);
      expect(v.discordanceSets[k]![l]!.map((j) => j + 1)).toEqual(ex1_7.D[key]);
    }
    expectClose(v.I as number[][], ex1_7.I.map((r) => r.map((x) => x ?? 0)));
    expectClose(v.NI as number[][], ex1_7.NI.map((r) => r.map((x) => x ?? 0)));
    expectClose(v.Ibar, ex1_7.Ibar);
    expectClose(v.NIbar, ex1_7.NIbar);
    expect(v.H).toEqual(ex1_7.H.map((r) => r.map((x) => x ?? 0)));
    expect(v.G).toEqual(ex1_7.G.map((r) => r.map((x) => x ?? 0)));
    expect(v.F).toEqual(ex1_7.F.map((r) => r.map((x) => x ?? 0)));
    expect(v.ranking.ranks).toEqual(ex1_7.ranks);
    expect(v.kernel).toEqual([0]);
  });

  it('names every alternative that shares first place, not just the first one', () => {
    const last = (matrix: number[][]) => electre({ matrix, directions: ['positive', 'positive'], weights: [0.5, 0.5] }, PRECISE).steps.at(-1)!.explanation;
    // A and C are the same alternative twice; both beat B
    expect(last([[9, 8], [1, 1], [9, 8]])).toMatchObject({ key: 'electre.rank.explain.tie', params: { tied: '0,2' } });
    expect(last([[9, 8], [1, 1], [5, 4]])).toMatchObject({ key: 'electre.rank.explain', params: { best: 0 } });
  });

  it('shows where each win and loss comes from: row sums and column sums of F', () => {
    const o = electre(ex16, BOOK);
    unwrap(o);
    const step = o.steps.find((x) => x.id === 'electre.rank')!;
    expect(step.formula).toContain('F_{kl}');
    expect(step.formula).toContain('F_{lk}');
    expect(step.substitutions!.map((x) => x.latex)).toEqual([
      '\\begin{aligned} \\Sigma C_{1} &= 1 + 1 = 2 \\\\ \\Sigma R_{1} &= 0 + 0 = 0 \\end{aligned}',
      '\\begin{aligned} \\Sigma C_{2} &= 0 + 1 = 1 \\\\ \\Sigma R_{2} &= 1 + 0 = 1 \\end{aligned}',
      '\\begin{aligned} \\Sigma C_{3} &= 0 + 0 = 0 \\\\ \\Sigma R_{3} &= 1 + 1 = 2 \\end{aligned}',
    ]);
    expect(step.tables![0]!.values).toEqual([[2, 0, 2], [1, 1, 0], [0, 2, -2]]);
  });
});

describe('AHP ranking (T p.45–50, Example 1-8)', () => {
  it('combines criteria and local weights into the book scores (G > R > E)', () => {
    const v = unwrap(ahpRank({
      criteria: { pairwise: m(ex1_8.criteria) },
      alternatives: [ex1_8.capacity, ex1_8.service, ex1_8.price, ex1_8.process].map((x) => ({ pairwise: m(x.matrix) })),
      method: 'approximate',
    }, BOOK));
    expectClose(v.criteriaWeights, [0.477, 0.259, 0.198, 0.067]);
    expectClose(v.ranking.scores, ex1_8.final, 2e-3);
    expect(v.ranking.ranks).toEqual([2, 1, 3]);
    expect(v.consistency.every((c) => c.acceptable !== false)).toBe(true);
  });
  it('handles quantitative criteria by (inverse) normalization to sum 1 (T Ex 1-9 / 1-12)', () => {
    const v = unwrap(ahpRank({
      criteria: { weights: [0.5, 0.5] },
      alternatives: [{ values: [1000, 2000], direction: 'negative' }, { values: [200, 100], direction: 'negative' }],
      method: 'approximate',
    }, PRECISE));
    expectClose(v.local, [[2 / 3, 1 / 3], [1 / 3, 2 / 3]]);
    expectClose(v.ranking.scores, [0.5, 0.5]);
    expect(v.ranking.ranks).toEqual([1, 1]);
  });
});

describe('LP solver', () => {
  it('solves a textbook LP with ≤, ≥ and = constraints', () => {
    // max 3x + 5y  s.t. x ≤ 4, 2y ≤ 12, 3x + 2y ≤ 18  → (2, 6), z = 36
    const r = solveLP({ objective: [-3, -5], constraints: [
      { coeffs: [1, 0], type: '<=', rhs: 4 }, { coeffs: [0, 2], type: '<=', rhs: 12 }, { coeffs: [3, 2], type: '<=', rhs: 18 },
    ] });
    expect(r.status).toBe('optimal');
    expectClose(r.x!, [2, 6], 1e-9);
    const s = solveLP({ objective: [1, 1], constraints: [{ coeffs: [1, 2], type: '>=', rhs: 4 }, { coeffs: [1, -1], type: '=', rhs: 1 }] });
    expectClose(s.x!, [2, 1], 1e-9);
    expect(solveLP({ objective: [1], constraints: [{ coeffs: [1], type: '<=', rhs: -1 }] }).status).toBe('infeasible');
  });
});

describe('LINMAP (named in T p.13; Hwang & Yoon 1981)', () => {
  it('finds weights with zero poorness when preferences are consistent with an ideal point', () => {
    // alternatives on two criteria; the decision maker prefers values near (8, 2)
    const matrix = [[8, 2], [6, 4], [4, 6], [2, 8]];
    const prefs: [number, number][] = [[0, 1], [1, 2], [2, 3], [0, 3]];
    const v = unwrap(linmap({ matrix, preferences: prefs, normalization: 'none' }, PRECISE));
    expect(v.poorness).toBeCloseTo(0, 9);
    expect(v.w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    for (const [k, l] of prefs) {
      expect(v.S[k]!).toBeLessThanOrEqual(v.S[l]! + 1e-9);
      expect(v.ranking.ranks[k]!).toBeLessThanOrEqual(v.ranking.ranks[l]!); // the LP allows ties (S_k = S_l)
    }
  });
  it('reports positive poorness for contradictory preferences, and rejects empty Ω', () => {
    // one criterion with values 1, 2, 3: "1 better than 2" needs x* < 1.5, "3 better than 2" needs x* > 2.5
    const v = unwrap(linmap({ matrix: [[1], [2], [3]], preferences: [[0, 1], [2, 1], [0, 2]], normalization: 'none' }, PRECISE));
    expect(v.poorness).toBeGreaterThan(1e-6);
    // the best compromise is "smaller is always better": weight 0 with the ideal at −∞
    expect(v.ideal[0]).toBe('-inf');
    expect(v.ranking.ranks).toEqual([1, 2, 3]);
    // a pure cycle makes Σ(S_l − S_k) ≡ 0, so the normalisation G − B = 1 cannot hold
    expect(linmap({ matrix: [[1, 2], [2, 1]], preferences: [[0, 1], [1, 0]], normalization: 'none' }, PRECISE).issues[0]?.code).toBe('linmap.infeasible');
    expect(linmap({ matrix: [[1, 2], [2, 1]], preferences: [] }, PRECISE).issues[0]?.code).toBe('linmap.noPreferences');
  });
});

describe('method comparison', () => {
  it('lines up the ranks of Example 1-6/1-7 under TOPSIS, ELECTRE and SAW', async () => {
    const { compareRankings } = await import('../rank/compare');
    const t = unwrap(topsis(ex16, BOOK));
    const e = unwrap(electre(ex16, BOOK));
    const s = unwrap(saw(ex16, BOOK));
    const c = compareRankings([{ method: 'topsis', ranking: t.ranking }, { method: 'electre', ranking: e.ranking }, { method: 'saw', ranking: s.ranking }]);
    expect(c.value.ranks[0]![0]).toBe(1);
    expect(c.value.ranks[0]![1]).toBe(1);
    expect(c.value.winners[0]).toEqual([0]);
    expect(c.step.tables![0]!.values.length).toBe(3);
  });
});
