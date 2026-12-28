import type { EngineOptions, MatrixView, Params, Vector } from './types';
import { altLabels, keyLabel } from './outcome';

export interface Ranking {
  scores: Vector;
  /** 1-based competition ranks (1, 2, 2, 4); index = alternative */
  ranks: number[];
  /** alternatives best → worst (stable by index on ties) */
  order: number[];
  /** groups of alternatives sharing a rank (only groups of size ≥ 2) */
  ties: number[][];
}

/**
 * Rank by score. `better` decides the direction. In rounded mode scores are compared exactly
 * as shown; in precise mode differences below 1e-12 (relative) count as ties.
 */
export function rank(scores: Vector, opts: EngineOptions, better: 'higher' | 'lower'): Ranking {
  const eq = (a: number, b: number) =>
    opts.rounding.mode === 'rounded' ? a === b : Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
  const order = scores.map((_, i) => i).sort((a, b) => {
    if (eq(scores[a]!, scores[b]!)) return a - b;
    return better === 'higher' ? scores[b]! - scores[a]! : scores[a]! - scores[b]!;
  });
  const ranks: number[] = Array(scores.length).fill(0);
  const ties: number[][] = [];
  let group: number[] = [];
  order.forEach((alt, pos) => {
    const prev = order[pos - 1];
    if (pos > 0 && eq(scores[alt]!, scores[prev!]!)) {
      ranks[alt] = ranks[prev!]!;
      group.push(alt);
    } else {
      if (group.length > 1) ties.push(group);
      group = [alt];
      ranks[alt] = pos + 1;
    }
  });
  if (group.length > 1) ties.push(group);
  return { scores, ranks, order, ties: ties.map((g) => [...g].sort((a, b) => a - b)) };
}

export const rankDescending = (scores: Vector, opts: EngineOptions) => rank(scores, opts, 'higher');

/** Standard table: one row per alternative with score and rank; winners highlighted. */
export function rankingTable(r: Ranking, scoreKey: string): MatrixView {
  return {
    id: 'ranking',
    titleKey: 'ranking.table',
    rowLabels: altLabels(r.scores.length),
    colLabels: [keyLabel(scoreKey), keyLabel('ranking.rank')],
    values: r.scores.map((s, i) => [s, r.ranks[i]!]),
    highlights: r.ranks.flatMap((k, i) => (k === 1 ? [{ row: i, col: 1, tag: 'chosen' as const }] : [])),
  };
}

export const best = (r: Ranking) => r.ranks.flatMap((k, i) => (k === 1 ? [i] : []));

/** The sentence that names the winner; when several share first place, its “.tie” form that names them all. */
export function winnerText(key: string, r: Ranking, params: Params): { key: string; params: Params } {
  const first = best(r);
  return first.length > 1 ? { key: `${key}.tie`, params: { ...params, tied: first.join(',') } } : { key, params: { ...params, best: first[0]! } };
}
