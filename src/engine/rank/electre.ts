import type { EngineOptions, Matrix, MatrixView, Outcome, Step } from '../core/types';
import { altLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { frac, num } from '../core/latex';
import { best, rankDescending, rankingTable, type Ranking } from '../core/ranking';
import type { RankingInput } from './saw';
import { weightedNormalized, type WeightedMatrixValue } from './topsis';

export interface ElectreValue extends WeightedMatrixValue {
  /** concordanceSets[k][l] = criteria (0-based) where A_k is at least as good as A_l */
  concordanceSets: number[][][];
  discordanceSets: number[][][];
  I: Matrix;
  NI: Matrix;
  Ibar: number;
  NIbar: number;
  H: number[][];
  G: number[][];
  F: number[][];
  /** alternatives not outranked by any other (column of F without a 1) */
  kernel: number[];
  /** wins − losses in F, used to derive a complete ranking */
  ranking: Ranking;
  best: number[];
}

/**
 * ELECTRE as taught in T §1-8-3 (p.30–39), 8 steps.
 * Ties count as concordance (T p.36 note). Final choice: F_kl = 1 means A_k outranks A_l
 * (the reading used by the book's worked example; PLAN E5). A complete ranking is derived from
 * net dominance (row sum − column sum) and labelled as such; the kernel is reported as well.
 */
export function electre(input: RankingInput, opts: EngineOptions): Outcome<ElectreValue> {
  if (input.matrix.length < 2) return fail([err('electre.tooFewAlternatives')]);
  const base = weightedNormalized(input, opts, 'electre');
  if (!base.ok) return base;
  const { V, weights: w, effectiveDirections: dirs } = base.value;
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const m = V.length, n = V[0]!.length;
  const pairs = m * (m - 1);
  const grid = <T>(f: (k: number, l: number) => T, diag: T): T[][] =>
    Array.from({ length: m }, (_, k) => Array.from({ length: m }, (_, l) => (k === l ? diag : f(k, l))));

  const atLeastAsGood = (k: number, l: number, j: number) =>
    dirs[j] === 'positive' ? V[k]![j]! >= V[l]![j]! : V[k]![j]! <= V[l]![j]!;
  const S = grid((k, l) => Array.from({ length: n }, (_, j) => j).filter((j) => atLeastAsGood(k, l, j)), [] as number[]);
  const D = grid((k, l) => Array.from({ length: n }, (_, j) => j).filter((j) => !atLeastAsGood(k, l, j)), [] as number[]);
  const I = grid((k, l) => r(sum(S[k]![l]!.map((j) => w[j]!))), 0);
  const NI = grid((k, l) => {
    const diffs = V[k]!.map((v, j) => Math.abs(v - V[l]![j]!));
    const all = Math.max(...diffs);
    if (all === 0) return 0;
    const disc = D[k]![l]!.length ? Math.max(...D[k]![l]!.map((j) => diffs[j]!)) : 0;
    return r(disc / all);
  }, 0);
  const Ibar = r(sum(I.flat()) / pairs);
  const NIbar = r(sum(NI.flat()) / pairs);
  const H = grid((k, l) => (I[k]![l]! >= Ibar ? 1 : 0), 0);
  const G = grid((k, l) => (NI[k]![l]! < NIbar ? 1 : 0), 0);
  const F = grid((k, l) => H[k]![l]! * G[k]![l]!, 0);
  const wins = F.map((row) => sum(row));
  const losses = Array.from({ length: m }, (_, l) => sum(F.map((row) => row[l]!)));
  const net = wins.map((x, i) => x - losses[i]!);
  const kernel = losses.flatMap((x, i) => (x === 0 ? [i] : []));
  const ranking = rankDescending(net, opts);

  const set = (s: number[]) => (s.length ? `\\{${s.map((j) => j + 1).join(',')}\\}` : '\\varnothing');
  const view = (id: string, titleKey: string, M: (number | null)[][], highlightOnes = false): MatrixView => ({
    id, titleKey, rowLabels: altLabels(m), colLabels: altLabels(m),
    values: M.map((row, k) => row.map((x, l) => (k === l ? null : x))),
    ...(highlightOnes ? { highlights: M.flatMap((row, k) => row.flatMap((x, l) => (k !== l && x === 1 ? [{ row: k, col: l, tag: 'chosen' as const }] : []))) } : {}),
  });
  const offDiag = (f: (k: number, l: number) => string) =>
    Array.from({ length: m }, (_, k) => Array.from({ length: m }, (_, l) => l)
      .filter((l) => l !== k).map((l) => ({ target: { kind: 'cell' as const, row: k, col: l }, latex: f(k, l) }))).flat();

  const steps: Step[] = [
    ...base.steps,
    {
      id: 'electre.sets',
      titleKey: 'electre.sets.title',
      formula: 'S_{kl} = \\{ j \\mid v_{kj} \\ge v_{lj} \\}\\; (j \\in J^{+}),\\;\\; \\{ j \\mid v_{kj} \\le v_{lj} \\}\\; (j \\in J^{-}); \\qquad D_{kl} = \\{1..n\\} \\setminus S_{kl}',
      substitutions: offDiag((k, l) => `S_{${k + 1}${l + 1}} = ${set(S[k]![l]!)}, \\quad D_{${k + 1}${l + 1}} = ${set(D[k]![l]!)}`),
      explanation: { key: 'electre.sets.explain', params: {} },
      notes: [{ key: 'electre.note.tiesConcordant' }],
    },
    {
      id: 'electre.I',
      titleKey: 'electre.I.title',
      formula: 'I_{kl} = \\sum_{j \\in S_{kl}} w_j',
      substitutions: offDiag((k, l) => `I_{${k + 1}${l + 1}} = ${S[k]![l]!.length ? S[k]![l]!.map((j) => num(w[j]!, d)).join(' + ') : '0'} = ${num(I[k]![l]!, d)}`),
      tables: [view('I', 'electre.I.table', I)],
      explanation: { key: 'electre.I.explain', params: {} },
    },
    {
      id: 'electre.NI',
      titleKey: 'electre.NI.title',
      formula: 'NI_{kl} = \\frac{\\max_{j \\in D_{kl}} |v_{kj} - v_{lj}|}{\\max_{j} |v_{kj} - v_{lj}|}',
      substitutions: offDiag((k, l) => {
        const diffs = V[k]!.map((v, j) => num(Math.abs(v - V[l]![j]!), d));
        const top = D[k]![l]!.length ? `\\max\\{${D[k]![l]!.map((j) => diffs[j]).join(', ')}\\}` : '0';
        return `NI_{${k + 1}${l + 1}} = ${frac(top, `\\max\\{${diffs.join(', ')}\\}`)} = ${num(NI[k]![l]!, d)}`;
      }),
      tables: [view('NI', 'electre.NI.table', NI)],
      explanation: { key: 'electre.NI.explain', params: {} },
    },
    {
      id: 'electre.H',
      titleKey: 'electre.H.title',
      formula: '\\bar{I} = \\frac{\\sum_k \\sum_l I_{kl}}{m(m-1)}, \\qquad H_{kl} = \\begin{cases} 1 & I_{kl} \\ge \\bar{I} \\\\ 0 & I_{kl} < \\bar{I} \\end{cases}',
      substitutions: [{ target: { kind: 'scalar', name: 'Ibar' }, latex: `\\bar{I} = ${frac(num(sum(I.flat()), d), `${m}(${m} - 1)`)} = ${num(Ibar, d)}` }],
      tables: [view('H', 'electre.H.table', H, true)],
      explanation: { key: 'electre.H.explain', params: { Ibar } },
    },
    {
      id: 'electre.G',
      titleKey: 'electre.G.title',
      formula: '\\overline{NI} = \\frac{\\sum_k \\sum_l NI_{kl}}{m(m-1)}, \\qquad G_{kl} = \\begin{cases} 1 & NI_{kl} < \\overline{NI} \\\\ 0 & NI_{kl} \\ge \\overline{NI} \\end{cases}',
      substitutions: [{ target: { kind: 'scalar', name: 'NIbar' }, latex: `\\overline{NI} = ${frac(num(sum(NI.flat()), d), `${m}(${m} - 1)`)} = ${num(NIbar, d)}` }],
      tables: [view('G', 'electre.G.table', G, true)],
      explanation: { key: 'electre.G.explain', params: { NIbar } },
    },
    {
      id: 'electre.F',
      titleKey: 'electre.F.title',
      formula: 'F_{kl} = H_{kl} \\times G_{kl}',
      tables: [view('F', 'electre.F.table', F, true)],
      explanation: { key: 'electre.F.explain', params: {} },
      notes: [{ key: 'electre.note.finalRuleReading' }],
    },
    {
      id: 'electre.rank',
      titleKey: 'electre.rank.title',
      // Same names as the book's Table 1-37: ΣC = wins (row), ΣR = losses (column).
      formula: '\\Sigma C_k = \\sum_{l \\ne k} F_{kl}, \\qquad \\Sigma R_k = \\sum_{l \\ne k} F_{lk}',
      substitutions: wins.map((x, k) => {
        const terms = (f: (l: number) => number) => F.flatMap((_, l) => (l === k ? [] : [f(l)])).join(' + ');
        return { target: { kind: 'row' as const, row: k }, latex: `\\begin{aligned} \\Sigma C_{${k + 1}} &= ${terms((l) => F[k]![l]!)} = ${x} \\\\ \\Sigma R_{${k + 1}} &= ${terms((l) => F[l]![k]!)} = ${losses[k]!} \\end{aligned}` };
      }),
      tables: [
        { id: 'dominance', titleKey: 'electre.dominance.table', rowLabels: altLabels(m), colLabels: [keyLabel('electre.wins'), keyLabel('electre.losses'), keyLabel('electre.net')], values: wins.map((x, i) => [x, losses[i]!, net[i]!]) },
        rankingTable(ranking, 'electre.net'),
      ],
      explanation: best(ranking).length > 1
        ? { key: 'electre.rank.explain.tie', params: { kernelSize: kernel.length, tied: best(ranking).join(',') } }
        : { key: 'electre.rank.explain', params: { kernelSize: kernel.length, best: ranking.order[0]! } },
      notes: [{ key: 'electre.note.netRankingDerived' }, { key: 'electre.note.partialOrder' }],
    },
  ];
  return succeed({
    ...base.value, concordanceSets: S, discordanceSets: D, I, NI, Ibar, NIbar, H, G, F, kernel, ranking, best: best(ranking),
  }, steps, base.issues);
}
