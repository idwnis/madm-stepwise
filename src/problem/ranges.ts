/** Score ranges a qualitative criterion can use instead of the book's scale. */
import type { ScoreRange } from '../engine/core/types';
import { parseNumber, type Problem } from './model';

export const READY_RANGES: ScoreRange[] = [5, 7, 10, 11, 100].map((max) => ({ min: 1, max }));

export const rangeKey = (r: ScoreRange) => `${r.min}:${r.max}`;
const isReady = (r: ScoreRange) => READY_RANGES.some((x) => rangeKey(x) === rangeKey(r));

/** The range typed by the user, or the message key of what is wrong with it. */
export function parseRange(minText: string, maxText: string): ScoreRange | 'editor.range.invalid' | 'editor.range.order' {
  const min = parseNumber(minText), max = parseNumber(maxText);
  if (min === null || max === null || min < 0 || max < 0) return 'editor.range.invalid';
  return min < max ? { min, max } : 'editor.range.order';
}

export const usedRanges = (p: Problem): ScoreRange[] => p.criteria.flatMap((c) => (c.range ? [c.range] : []));

/** Non-ready ranges without repeats, in order: the saved ones plus those a problem brings along (a file or a shared link). */
export function ownRanges(saved: ScoreRange[], p: Problem): ScoreRange[] {
  const byKey = new Map([...saved, ...usedRanges(p)].filter((r) => !isReady(r)).map((r) => [rangeKey(r), r]));
  return [...byKey.values()].sort((a, b) => a.min - b.min || a.max - b.max);
}
