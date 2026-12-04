import type { MatrixView, Step } from '../core/types';
import { altLabels, keyLabel } from '../core/outcome';
import type { Ranking } from '../core/ranking';

export interface MethodRanking { method: string; ranking: Ranking }

export interface ComparisonValue {
  /** ranks[i][k] = rank of alternative i under method k */
  ranks: number[][];
  /** winners (rank 1) per method */
  winners: number[][];
  /** true when every method has the same set of winners */
  sameWinner: boolean;
  /** true when every method gives an identical ranking */
  identical: boolean;
}

/**
 * Side-by-side comparison of rankings from different methods (T §1-9 motivation, p.73).
 * Aggregating them (mean rank, Borda, Copeland, Poset) is Release 2.
 */
export function compareRankings(list: MethodRanking[]): { value: ComparisonValue; step: Step } {
  const m = list[0]?.ranking.ranks.length ?? 0;
  const ranks = Array.from({ length: m }, (_, i) => list.map((x) => x.ranking.ranks[i]!));
  const winners = list.map((x) => x.ranking.ranks.flatMap((k, i) => (k === 1 ? [i] : [])));
  const key = (a: number[]) => a.join(',');
  const sameWinner = winners.every((w) => key(w) === key(winners[0] ?? []));
  const identical = list.every((x) => key(x.ranking.ranks) === key(list[0]!.ranking.ranks));
  const table: MatrixView = {
    id: 'compare',
    titleKey: 'compare.table',
    rowLabels: altLabels(m),
    colLabels: list.map((x) => keyLabel(`method.${x.method}`)),
    values: ranks,
    highlights: ranks.flatMap((row, i) => row.flatMap((k, c) => (k === 1 ? [{ row: i, col: c, tag: 'chosen' as const }] : []))),
  };
  return {
    value: { ranks, winners, sameWinner, identical },
    step: {
      id: 'compare',
      titleKey: 'compare.title',
      tables: [table],
      explanation: { key: identical ? 'compare.identical' : sameWinner ? 'compare.sameWinner' : 'compare.disagree', params: { methods: list.length } },
    },
  };
}
