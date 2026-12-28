import { describe, it, expect } from 'vitest';
import { blankProblem, type Problem } from './model';
import { pasteBlock, updateCriterion } from './ops';
import { ownRanges, parseRange, READY_RANGES } from './ranges';
import { runProblem } from './run';
import { decodeProblem, encodeProblem, fromJSON, toJSON } from './share';
import { SAMPLES } from '../samples';

const OPTS = { rounding: { mode: 'precise' as const } };
const names = { alt: (i: number) => `A${i + 1}`, crit: (j: number) => `C${j + 1}` };
const filled = (col: string[], direction: 'positive' | 'negative' = 'positive'): Problem => {
  const p = updateCriterion(blankProblem(names), 0, { kind: 'qualitative', direction, range: { min: 1, max: 100 } });
  return { ...p, methods: ['saw'], values: col.map((v, i) => [v, String(i + 1), '2']), weights: { ...p.weights, kind: 'direct', direct: ['1', '1', '1'] } };
};

describe('parseRange', () => {
  it('reads Persian digits and decimals', () => {
    expect(parseRange('۱', '۲۰')).toEqual({ min: 1, max: 20 });
    expect(parseRange('0', '۱٫۵')).toEqual({ min: 0, max: 1.5 });
  });
  it('explains what is wrong', () => {
    for (const [a, b] of [['', '5'], ['1', 'x'], ['-1', '5']] as const) expect(parseRange(a, b)).toBe('editor.range.invalid');
    for (const [a, b] of [['5', '5'], ['9', '1']] as const) expect(parseRange(a, b)).toBe('editor.range.order');
  });
});

describe('ranges in a problem', () => {
  it('solves with Persian digits, and reports scores outside the range', () => {
    const ok = runProblem(filled(['۷۳', '1', '100']), OPTS);
    expect(ok.inputIssues).toEqual([]);
    expect(ok.results).toHaveLength(1);
    const bad = runProblem(filled(['0', '101', 'x']), OPTS);
    expect(bad.cellErrors).toEqual([
      { row: 0, col: 0, code: 'editor.cell.outOfRange', params: { min: 1, max: 100 } },
      { row: 1, col: 0, code: 'editor.cell.outOfRange', params: { min: 1, max: 100 } },
      { row: 2, col: 0, code: 'editor.cell.notNumber' },
    ]);
  });
  it('a negative criterion prefers the lower score', () => {
    const p = { ...filled(['90', '50', '10'], 'negative') };
    const r = runProblem({ ...p, values: p.values.map((v) => [v[0]!, '1', '1']) }, OPTS);
    expect(r.results[0]!.ranking.ranks).toEqual([3, 2, 1]);
  });
  it('another range keeps the scores; words ↔ numbers and a new kind clear them', () => {
    const col = (p: Problem) => p.values.map((r) => r[0]);
    const p = filled(['3', '4', '50']);
    expect(col(updateCriterion(p, 0, { range: { min: 1, max: 5 } }))).toEqual(['3', '4', '50']);
    expect(col(updateCriterion(p, 0, { range: undefined }))).toEqual(['', '', '']);
    const q = updateCriterion(p, 0, { kind: 'quantitative' });
    expect(col(q)).toEqual(['', '', '']);
    expect(q.criteria[0]!.range).toBeUndefined();
  });
  it('pasting keeps numbers on a range', () => {
    expect(pasteBlock(filled(['', '', '']), 0, 0, '12\n۸۰\n7', () => null, names).values.map((r) => r[0])).toEqual(['12', '۸۰', '7']);
  });
  it('travels with the file and the link; a broken range is refused', async () => {
    const p = filled(['1', '2', '3']);
    expect(fromJSON(toJSON(p))).toEqual(p);
    expect(await decodeProblem(await encodeProblem(p))).toEqual(p);
    expect(fromJSON(toJSON(updateCriterion(p, 0, { range: { min: 9, max: 1 } })))).toBeNull();
  });
  it('existing problems get no range', () => {
    for (const s of SAMPLES) expect((fromJSON(toJSON(s.problem('fa'))) as Problem).criteria.every((c) => !('range' in c))).toBe(true);
  });
  it('lists saved ranges and those a problem brings, without the ready ones or repeats', () => {
    const p = updateCriterion(filled(['1', '2', '3']), 0, { range: { min: 0, max: 20 } });
    expect(ownRanges([{ min: 1, max: 9 }, { min: 0, max: 20 }, READY_RANGES[0]!], p)).toEqual([{ min: 0, max: 20 }, { min: 1, max: 9 }]);
  });
});
