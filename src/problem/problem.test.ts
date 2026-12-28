import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { blankProblem, parseNumber, type Problem } from './model';
import { addAlternative, addCriterion, duplicateAlternative, moveAlternative, moveCriterion, pasteBlock, removeAlternative, removeCriterion, setPairwise, updateCriterion } from './ops';
import { columnSource, runProblem } from './run';
import { SAMPLES } from '../samples';
import { ex1_5, ex1_6, ex1_8 } from '../engine/__fixtures__/textbook';

const BOOK = { rounding: { mode: 'rounded' as const, decimals: 3 } };
const names = { alt: (i: number) => `A${i + 1}`, crit: (j: number) => `C${j + 1}` };
const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.problem('en');

/** every per-alternative / per-criterion array has the right size */
function consistent(p: Problem) {
  const m = p.alternatives.length, n = p.criteria.length;
  expect(p.values.length).toBe(m);
  p.values.forEach((r) => expect(r.length).toBe(n));
  expect(p.weights.direct.length).toBe(n);
  expect(p.weights.lambda.length).toBe(n);
  expect(p.weights.pairwise.length).toBe(n);
  p.weights.pairwise.forEach((r) => expect(r.length).toBe(n));
  p.weights.experts.forEach((x) => { expect(x.length).toBe(n); x.forEach((r) => expect(r.length).toBe(n)); });
  expect(p.altPairwise.length).toBe(n);
  p.altPairwise.forEach((x) => x && x.forEach((r) => expect(r.length).toBe(m)));
  p.weights.preferences.forEach(([a, b]) => { expect(a).toBeLessThan(m); expect(b).toBeLessThan(m); });
}

describe('parseNumber', () => {
  it.each([
    ['12', 12], ['۱۲', 12], ['٣', 3], ['0.5', 0.5], ['۰٫۵', 0.5], ['1/3', 1 / 3], ['−2', -2], [' 7 ', 7], ['.25', 0.25], ['1e-3', 0.001],
  ])('%s → %d', (s, x) => expect(parseNumber(s)).toBeCloseTo(x, 12));
  it.each(['', 'abc', '1/0', '1..2', '2x'])('rejects %j', (s) => expect(parseNumber(s)).toBeNull());
});

describe('structural edits keep the problem consistent', () => {
  it('random sequences of add / remove / move', () => {
    const op = fc.oneof(
      fc.constant(['addA'] as const), fc.constant(['addC'] as const),
      fc.tuple(fc.constant('remA' as const), fc.nat(5)), fc.tuple(fc.constant('remC' as const), fc.nat(5)),
      fc.tuple(fc.constant('movA' as const), fc.nat(5), fc.boolean()), fc.tuple(fc.constant('movC' as const), fc.nat(5), fc.boolean()),
      fc.tuple(fc.constant('dupA' as const), fc.nat(5), fc.boolean()),
    );
    fc.assert(fc.property(fc.array(op, { maxLength: 25 }), (ops) => {
      let p = sample('machine');
      p = { ...p, weights: { ...p.weights, preferences: [[0, 1], [2, 1]], experts: [p.weights.pairwise.map((r) => [...r])], expertWeights: ['1', '1'] } };
      for (const o of ops) {
        const m = p.alternatives.length, n = p.criteria.length;
        if (o[0] === 'addA') p = addAlternative(p, 'x');
        else if (o[0] === 'addC') p = addCriterion(p, 'y');
        else if (o[0] === 'remA' && m > 1) p = removeAlternative(p, o[1] % m);
        else if (o[0] === 'remC' && n > 1) p = removeCriterion(p, o[1] % n);
        else if (o[0] === 'movA') p = moveAlternative(p, o[1] % m, o[2] ? 1 : -1);
        else if (o[0] === 'movC') p = moveCriterion(p, o[1] % n, o[2] ? 1 : -1);
        else if (o[0] === 'dupA') p = duplicateAlternative(p, o[1] % m, 'z');
        consistent(p);
      }
    }));
  });

  it('moving an alternative carries its row, its pairwise entries and its preferences', () => {
    let p = sample('machine');
    p = { ...p, weights: { ...p.weights, preferences: [[0, 2]] } };
    const q = moveAlternative(p, 0, 1);
    expect(q.alternatives[1]).toBe(p.alternatives[0]);
    expect(q.altPairwise[0]![1]![0]).toBe(p.altPairwise[0]![0]![1]);
    expect(q.weights.preferences).toEqual([[1, 2]]);
  });

  it('removing an alternative drops preferences that mention it and re-indexes the rest', () => {
    let p = addAlternative(sample('cars-topsis'), 'x');
    p = { ...p, weights: { ...p.weights, preferences: [[0, 1], [3, 2], [1, 3]] } };
    expect(removeAlternative(p, 1).weights.preferences).toEqual([[2, 1]]);
  });

  it('pairwise edits are reciprocal', () => {
    const m = setPairwise([[1, 1], [1, 1]], 0, 1, 5);
    expect(m).toEqual([[1, 5], [0.2, 1]]);
  });

  it('changing a criterion kind clears its column', () => {
    const p = updateCriterion(sample('cars-topsis'), 1, { kind: 'qualitative' });
    expect(p.values.map((r) => r[1])).toEqual(['', '', '']);
    expect(p.values[0]![0]).toBe('5');
  });

  it('paste from Excel grows the grid and maps qualitative labels', () => {
    let p = blankProblem(names);
    p = addCriterion(p, 'C4');
    p = updateCriterion(p, 3, { kind: 'qualitative' });
    const toLabel = (s: string) => ({ High: 'H', H: 'H', Low: 'L' } as Record<string, string>)[s] ?? null;
    p = pasteBlock(p, 1, 1, '1\t2\tHigh\t9\n3\t4\tLow\t8\n5\t6\tH\t7\n', toLabel, names);
    expect(p.alternatives.length).toBe(4);
    expect(p.criteria.length).toBe(5);
    expect(p.values[1]).toEqual(['', '1', '2', 'H', '9']);
    expect(p.values[2]).toEqual(['', '3', '4', 'L', '8']);
    expect(p.values[3]).toEqual(['', '5', '6', 'H', '7']);
    consistent(p);
  });
});

describe('runProblem reproduces the textbook through the editor pipeline', () => {
  it('Example 1-5: SAW with entropy weights', () => {
    const r = runProblem(sample('computers'), BOOK);
    expect(r.inputIssues).toEqual([]);
    const s = r.results[0]!.ranking.scores;
    ex1_5.scores.forEach((x, i) => expect(s[i]).toBeCloseTo(x, 2));
    expect(r.results[0]!.ranking.ranks).toEqual([3, 1, 2]);
  });

  it('Example 1-6: TOPSIS', () => {
    const r = runProblem(sample('cars-topsis'), BOOK);
    expect(r.results[0]!.ranking.scores).toEqual(ex1_6.CL);
  });

  it('Example 1-8: AHP with pairwise comparisons only (no decision matrix needed)', () => {
    const r = runProblem(sample('machine'), BOOK);
    expect(r.cellErrors).toEqual([]);
    const s = r.results[0]!.ranking.scores;
    ex1_8.final.forEach((x, i) => expect(s[i]).toBeCloseTo(x, 2));
  });

  it('comparison of three methods', () => {
    const r = runProblem(sample('cars-compare'), BOOK);
    expect(r.results.map((x) => x.method)).toEqual(['saw', 'topsis', 'electre']);
    expect(r.sections.at(-2)!.titleKey).toBe('section.compare');
    expect(r.sections.at(-1)!.titleKey).toBe('section.aggregate');
    expect(r.aggregate?.poset.edges).toEqual([[0, 1], [1, 2]]);
  });

  it('group AHP: two decision makers (Example 1-10) feed the criteria weights', () => {
    const base = sample('cars-compare');
    const e1 = [[1, 1 / 2, 1 / 4, 1], [2, 1, 1 / 5, 1], [4, 5, 1, 1], [1, 1, 1, 1]];
    const e2 = [[1, 1 / 4, 1 / 3, 1], [4, 1, 1 / 5, 1], [3, 5, 1, 1], [1, 1, 1, 1]];
    const r = runProblem({ ...base, methods: ['saw'], weights: { ...base.weights, kind: 'ahp', pairwise: e1, experts: [e2] } }, BOOK);
    expect(r.sections[0]!.titleKey).toBe('section.group');
    expect(r.criteriaPairwise![0]![1]).toBeCloseTo(0.354, 3);
    const bad = runProblem({ ...base, weights: { ...base.weights, kind: 'ahp', pairwise: e1, experts: [e2], expertWeights: ['2', 'x'] } }, BOOK);
    expect(bad.inputIssues.map((i) => i.code)).toEqual(['group.badWeights']);
  });

  it('jobs: entropy with λ and a standalone normalization, no ranking', () => {
    const r = runProblem(sample('jobs'), BOOK);
    expect(r.results).toEqual([]);
    expect(r.sections.map((s) => s.titleKey)).toEqual(['section.quantify', 'section.entropy', 'section.normalization']);
  });

  it('every sample runs without input errors in both rounding modes', () => {
    for (const s of SAMPLES) for (const opts of [BOOK, { rounding: { mode: 'precise' as const } }]) {
      const r = runProblem(s.problem('fa'), opts);
      expect(r.inputIssues, s.id).toEqual([]);
      expect(r.sections.some((x) => x.failed), s.id).toBe(false);
    }
  });

  // expected values from a separate solution in Python (entropy → SAW, TOPSIS, ELECTRE), not from this engine
  it('investment exercise: Novin and Aria lead, the other three keep their places in every method', () => {
    const r = runProblem(sample('company'), { rounding: { mode: 'precise' } });
    [0.3504, 0.2102, 0.0487, 0.1695, 0.0755, 0.1457].forEach((x, j) => expect(r.weights![j]).toBeCloseTo(x, 4));
    const [saw, topsis, electre] = r.results.map((x) => x.ranking);
    [0.8782, 0.7437, 0.6431, 0.8930, 0.5925].forEach((x, i) => expect(saw!.scores[i]).toBeCloseTo(x, 4));
    [0.8379, 0.5997, 0.3577, 0.8228, 0.2514].forEach((x, i) => expect(topsis!.scores[i]).toBeCloseTo(x, 4));
    expect(electre!.scores).toEqual([3, -1, -2, 3, -3]);
    for (const x of [r, runProblem(sample('company'), BOOK)]) expect(x.results.map((y) => y.ranking.ranks)).toEqual([[2, 3, 4, 1, 5], [1, 3, 4, 2, 5], [1, 3, 4, 1, 5]]);
  });

  it('no sample leaves a cell empty that the solver reads', () => {
    for (const s of SAMPLES) {
      const p = s.problem('fa');
      p.criteria.forEach((_, j) => {
        if (columnSource(p, j) !== 'values') return;
        p.alternatives.forEach((_, i) => expect(p.values[i]?.[j]?.trim(), `${s.id} [${i},${j}]`).toBeTruthy());
      });
    }
    // and the columns left blank on purpose are exactly the AHP ones fed by pairwise comparisons or sub-criteria
    const src = (id: string) => { const p = SAMPLES.find((x) => x.id === id)!.problem('fa'); return p.criteria.map((_, j) => columnSource(p, j)); };
    expect(src('machine')).toEqual(['pairwise', 'pairwise', 'pairwise', 'pairwise']);
    expect(src('city')).toEqual(['values', 'values', 'sub', 'pairwise', 'sub']);
    expect(src('cars-compare').every((x) => x === 'values')).toBe(true);
  });

  it('a pairwise column is read again once a non-AHP method needs the matrix', () => {
    const p = SAMPLES.find((x) => x.id === 'city')!.problem('fa');
    expect(columnSource(p, 3)).toBe('pairwise');
    expect(columnSource({ ...p, methods: ['ahp', 'saw'] }, 3)).toBe('values');
  });

  it('flags empty and non-numeric cells instead of computing', () => {
    let p = sample('cars-topsis');
    p = { ...p, values: p.values.map((r, i) => (i === 0 ? ['', 'abc', ...r.slice(2)] : r)) };
    const r = runProblem(p, BOOK);
    expect(r.cellErrors).toEqual([{ row: 0, col: 0, code: 'editor.cell.empty' }, { row: 0, col: 1, code: 'editor.cell.notNumber' }]);
    expect(r.sections).toEqual([]);
  });

  it('direct weights, LINMAP and least squares run', () => {
    const base = sample('cars-compare');
    const direct = runProblem({ ...base, weights: { ...base.weights, kind: 'direct', direct: ['0.305', '0.092', '0.336', '0.267'] } }, BOOK);
    expect(direct.results.length).toBe(3);
    const lin = runProblem({ ...base, methods: ['topsis'], weights: { ...base.weights, kind: 'linmap', preferences: [[0, 1], [1, 2]] } }, BOOK);
    expect(lin.results.map((x) => x.method)).toEqual(['linmap', 'topsis']);
    const ls = runProblem({ ...base, methods: ['saw'], weights: { ...base.weights, kind: 'leastSquares', pairwise: [[1, 2, 3, 4], [1 / 2, 1, 2, 3], [1 / 3, 1 / 2, 1, 2], [1 / 4, 1 / 3, 1 / 2, 1]] } }, BOOK);
    expect(ls.results.length).toBe(1);
  });
});

describe('weight sensitivity', () => {
  it('shiftWeight keeps the sum at 1 and the ratios of the other weights', async () => {
    const { shiftWeight } = await import('./sensitivity');
    const w = shiftWeight([0.5, 0.3, 0.2], 0, 0.8);
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 12);
    expect(w[1]! / w[2]!).toBeCloseTo(1.5, 12);
  });
  it('the stability interval contains the current weight, and outside it the winner changes', async () => {
    const { stability, winnersAt, shiftWeight } = await import('./sensitivity');
    const p = { ...sample('cars-topsis') };
    const w = runProblem(p, { rounding: { mode: 'precise' } }).weights!;
    const P = { rounding: { mode: 'precise' as const } };
    const st = stability(p, w, P);
    const base = winnersAt(p, w, P);
    for (const s of st) {
      expect(s.lo).toBeLessThanOrEqual(s.weight + 1e-12);
      expect(s.hi).toBeGreaterThanOrEqual(s.weight - 1e-12);
      if (s.hi < 0.999) expect(winnersAt(p, shiftWeight(w, s.criterion, Math.min(1, s.hi + 0.02)), P)).not.toEqual(base);
      if (s.lo > 0.001) expect(winnersAt(p, shiftWeight(w, s.criterion, Math.max(0, s.lo - 0.02)), P)).not.toEqual(base);
    }
  });
});

describe('save and share', () => {
  it('JSON round trip, and old files without the newer fields still open', async () => {
    const { toJSON, fromJSON } = await import('./share');
    const p = sample('machine');
    expect(fromJSON(toJSON(p))).toEqual(p);
    const old = JSON.parse(toJSON(p));
    delete old.ahpRevised; delete old.weights.experts; delete old.weights.expertWeights;
    expect(fromJSON(JSON.stringify(old))).toEqual(p);
    expect(fromJSON('{"version":1}')).toBeNull();
    expect(fromJSON('not json')).toBeNull();
  });
  it('link encoding round trip', async () => {
    const { encodeProblem, decodeProblem } = await import('./share');
    const p = sample('jobs');
    const code = await encodeProblem(p);
    expect(code).toMatch(/^[zj]\.[A-Za-z0-9_-]+$/);
    expect(await decodeProblem(code)).toEqual(p);
    expect(await decodeProblem('z.@@@')).toBeNull();
  });
});

describe('hierarchical AHP (Example 1-9) through the editor', () => {
  const city = () => SAMPLES.find((s) => s.id === 'city')!.problem('en');
  const opts = { rounding: { mode: 'precise' as const } };

  it('solves the city sample: A > B > C > D, only distance and cost read from the matrix', () => {
    const r = runProblem(city(), opts);
    expect(r.inputIssues).toEqual([]);
    expect(r.cellErrors).toEqual([]);
    expect(r.results[0]!.ranking.order).toEqual([0, 1, 2, 3]);
    expect(r.results[0]!.ranking.scores[0]).toBeCloseTo(0.338, 2);
  });

  it('a bad sub-criterion importance blocks with an issue on the methods tab', () => {
    const p = city();
    p.altSub[2]!.weights[0] = 'x';
    const r = runProblem(p, opts);
    expect(r.inputIssues.map((i) => i.code)).toEqual(['editor.subWeight']);
  });

  it('structural edits keep the sub-criteria matrices in step', async () => {
    const { addAlternative: add, removeAlternative: rm, moveCriterion: mv, removeCriterion: rmc, addSubCriterion, removeSubCriterion, setAltSub, setAltPairwise, ahpLocalMode } = await import('./ops');
    let p = add(city(), 'City E');
    expect(p.altSub[2]!.pairwise[0]!.length).toBe(5);
    p = rm(p, 0);
    expect(p.altSub[4]!.pairwise[1]!.map((r) => r.length)).toEqual([4, 4, 4, 4]);
    p = mv(p, 2, -1);
    expect(p.altSub[1]?.names).toEqual(['High school', 'University']);
    expect(p.altSub[2]).toBeNull();
    p = rmc(p, 1);
    expect(p.altSub.length).toBe(4);
    p = addSubCriterion(p, 3, 'Safety');
    expect(p.altSub[3]!.names.length).toBe(3);
    p = removeSubCriterion(p, 3, 0);
    expect(p.altSub[3]!.names).toEqual(['Recreation, sport and arts', 'Safety']);
    p = setAltPairwise(p, 3, true);
    expect(ahpLocalMode(p, 3)).toBe('pairwise');
    p = setAltSub(p, 0, ['a', 'b']);
    expect(ahpLocalMode(p, 0)).toBe('sub');
    expect(p.altPairwise[0]).toBeNull();
  });
});

describe('ANP (Examples 1-12 / 1-13) through the editor', () => {
  const goods = () => SAMPLES.find((s) => s.id === 'goods')!.problem('en');
  const opts = { rounding: { mode: 'precise' as const } };

  it('AHP ties, ANP chooses A with .626', () => {
    const r = runProblem(goods(), opts);
    expect(r.inputIssues).toEqual([]);
    const ahp = r.results.find((x) => x.method === 'ahp')!, anp = r.results.find((x) => x.method === 'anp')!;
    expect(ahp.ranking.scores[0]).toBeCloseTo(0.5, 9);
    expect(ahp.ranking.scores[1]).toBeCloseTo(0.5, 9);
    expect(anp.ranking.order).toEqual([0, 1]);
    expect(anp.ranking.scores[0]).toBeCloseTo(0.626, 3);
  });

  it('pairwise criteria comparisons per alternative follow structural edits; sub-criteria are refused', async () => {
    const { setAnpPairwise, addCriterion: addC, removeAlternative: rmA, setAltSub } = await import('./ops');
    let p = setAnpPairwise(goods(), 1, true);
    expect(p.anpPairwise[1]).toEqual([[1, 1], [1, 1]]);
    p = addC(p, 'Risk');
    expect(p.anpPairwise[1]!.length).toBe(3);
    p = rmA(p, 0);
    expect(p.anpPairwise).toHaveLength(1);
    const q = setAltSub(goods(), 0, ['x', 'y']);
    expect(runProblem(q, opts).inputIssues.map((i) => i.code)).toContain('editor.anpSub');
  });
});
