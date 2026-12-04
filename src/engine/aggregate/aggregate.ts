/**
 * Combining the rankings of several MADM methods when they disagree (T §1-9, p.73–77):
 * mean rank (Ex 1-14), Borda majority rule (Ex 1-15), Copeland (Ex 1-16) and the
 * partial-order merge "Poset" (T §1-10, p.77).
 */
import type { EngineOptions, MatrixView, Outcome, Step } from '../core/types';
import { altLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';
import { rank, rankingTable, type Ranking } from '../core/ranking';

export interface MethodRanks { method: string; ranks: number[] }

export interface AggregateValue {
  meanRank: { mean: number[]; ranking: Ranking };
  borda: { majority: ('M' | 'X' | null)[][]; C: number[]; R: number[]; ranking: Ranking };
  copeland: { score: number[]; ranking: Ranking };
  poset: PosetValue;
}

export interface PosetValue {
  /** above[x][y] = true when x is ranked strictly above y by every strategy */
  above: boolean[][];
  /** covering pairs [x, y] of the Hasse diagram (x directly above y) */
  edges: [number, number][];
  /** level of each alternative, 0 = top */
  level: number[];
  /** pairs that the strategies order differently (incomparable) */
  incomparable: [number, number][];
}

const MCELL = { M: 'agg.cell.M', X: 'agg.cell.X' } as const;

/** Partial order: x ≻ y iff every ranking puts x strictly above y (T §1-10). */
export function poset(rankings: number[][]): PosetValue {
  const m = rankings[0]?.length ?? 0;
  const above = Array.from({ length: m }, (_, x) => Array.from({ length: m }, (_, y) => x !== y && rankings.every((r) => r[x]! < r[y]!)));
  const edges: [number, number][] = [];
  for (let x = 0; x < m; x++) for (let y = 0; y < m; y++) {
    if (!above[x]![y]) continue;
    let covered = false;
    for (let z = 0; z < m && !covered; z++) if (above[x]![z] && above[z]![y]) covered = true;
    if (!covered) edges.push([x, y]);
  }
  const level = Array<number>(m).fill(0);
  // longest chain from the top (m is small; relax m times)
  for (let pass = 0; pass < m; pass++) for (const [x, y] of edges) level[y] = Math.max(level[y]!, level[x]! + 1);
  const incomparable: [number, number][] = [];
  for (let x = 0; x < m; x++) for (let y = x + 1; y < m; y++) if (!above[x]![y] && !above[y]![x]) incomparable.push([x, y]);
  return { above, edges, level, incomparable };
}

export function aggregateRankings(list: MethodRanks[], opts: EngineOptions): Outcome<AggregateValue> {
  if (list.length < 2) return fail([err('agg.tooFewMethods', { min: 2 })]);
  const m = list[0]!.ranks.length;
  if (m < 2 || list.some((x) => x.ranks.length !== m)) return fail([err('agg.sizeMismatch')]);
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const k = list.length;
  const steps: Step[] = [];

  const ranksTable: MatrixView = {
    id: 'ranks', titleKey: 'compare.table', rowLabels: altLabels(m),
    colLabels: list.map((x) => keyLabel(`method.${x.method}`)),
    values: Array.from({ length: m }, (_, i) => list.map((x) => x.ranks[i]!)),
  };

  // ── 1. mean rank (Ex 1-14) ───────────────────────────────
  const mean = Array.from({ length: m }, (_, i) => r(list.reduce((s, x) => s + x.ranks[i]!, 0) / k));
  const meanRanking = rank(mean, opts, 'lower');
  steps.push({
    id: 'agg.mean',
    titleKey: 'agg.mean.title',
    formula: '\\bar{r}_i = \\frac{1}{K}\\sum_{k=1}^{K} r_{ik}',
    substitutions: mean.map((x, i) => ({ target: { kind: 'row', row: i }, latex: `\\bar{r}_{${i + 1}} = ${frac(list.map((l) => l.ranks[i]).join(' + '), String(k))} = ${num(x, d)}` })),
    tables: [
      { ...ranksTable, colLabels: [...ranksTable.colLabels, keyLabel('agg.meanRank')], values: ranksTable.values.map((row, i) => [...row, mean[i]!]),
        highlights: meanRanking.ranks.flatMap((q, i) => (q === 1 ? [{ row: i, col: k, tag: 'chosen' as const }] : [])) },
      rankingTable(meanRanking, 'agg.meanRank'),
    ],
    explanation: { key: 'agg.mean.explain', params: { best: meanRanking.order[0]!, methods: k } },
  });

  // ── 2. Borda: majority rule (Ex 1-15) ───────────────────────
  const majority: ('M' | 'X' | null)[][] = Array.from({ length: m }, (_, a) => Array.from({ length: m }, (_, b) => {
    if (a === b) return null;
    const wins = list.filter((x) => x.ranks[a]! < x.ranks[b]!).length;
    const losses = list.filter((x) => x.ranks[b]! < x.ranks[a]!).length;
    return wins > losses ? 'M' : 'X';
  }));
  const C = majority.map((row) => row.filter((c) => c === 'M').length);
  const R = Array.from({ length: m }, (_, b) => majority.filter((row) => row[b] === 'M').length);
  const bordaRanking = rank(C, opts, 'higher');
  steps.push({
    id: 'agg.borda',
    titleKey: 'agg.borda.title',
    tables: [
      {
        id: 'majority', titleKey: 'agg.borda.table',
        rowLabels: [...altLabels(m), keyLabel('agg.sumR')],
        colLabels: [...altLabels(m).map((l) => l), keyLabel('agg.sumC')],
        values: [
          ...majority.map((row, a) => [...row.map((c) => (c === null ? null : MCELL[c])), C[a]!]),
          [...R, null],
        ],
        highlights: majority.flatMap((row, a) => row.flatMap((c, b) => (c === 'M' ? [{ row: a, col: b, tag: 'chosen' as const }] : []))),
      },
      rankingTable(bordaRanking, 'agg.sumC'),
    ],
    explanation: { key: 'agg.borda.explain', params: { best: bordaRanking.order[0]!, comparisons: (m * (m - 1)) / 2 } },
    notes: [{ key: 'agg.borda.note' }],
  });

  // ── 3. Copeland (Ex 1-16) ───────────────────────────────
  const score = C.map((c, i) => c - R[i]!);
  const copelandRanking = rank(score, opts, 'higher');
  steps.push({
    id: 'agg.copeland',
    titleKey: 'agg.copeland.title',
    formula: '\\text{score}_i = \\Sigma C_i - \\Sigma R_i',
    substitutions: score.map((s, i) => ({ target: { kind: 'row', row: i }, latex: `\\text{score}_{${i + 1}} = ${C[i]} - ${R[i]} = ${s}` })),
    tables: [rankingTable(copelandRanking, 'agg.copelandScore')],
    explanation: { key: 'agg.copeland.explain', params: { best: copelandRanking.order[0]!, score: score[copelandRanking.order[0]!]! } },
  });

  // ── 4. Poset merge (T §1-10) ─────────────────────────────
  const strategies = [meanRanking.ranks, bordaRanking.ranks, copelandRanking.ranks];
  const P = poset(strategies);
  steps.push({
    id: 'agg.poset',
    titleKey: 'agg.poset.title',
    tables: [{
      id: 'strategies', titleKey: 'agg.poset.table', rowLabels: altLabels(m),
      colLabels: [keyLabel('agg.meanRank'), keyLabel('agg.borda'), keyLabel('agg.copeland'), keyLabel('agg.level')],
      values: Array.from({ length: m }, (_, i) => [...strategies.map((s) => s[i]!), P.level[i]! + 1]),
    }],
    explanation: { key: P.incomparable.length ? 'agg.poset.partial' : 'agg.poset.total', params: { pairs: P.incomparable.length } },
    notes: [{ key: 'agg.poset.note' }],
  });

  return succeed({
    meanRank: { mean, ranking: meanRanking },
    borda: { majority, C, R, ranking: bordaRanking },
    copeland: { score, ranking: copelandRanking },
    poset: P,
  }, steps);
}
