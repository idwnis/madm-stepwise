import type { Direction, EngineOptions, Matrix, Outcome, Step, Vector } from '../core/types';
import { altLabels, checkMatrix, critLabels, err, fail, keyLabel, succeed } from '../core/outcome';
import { sum } from '../core/matrix';
import { displayDecimals, makeRounder } from '../core/rounding';
import { num, pnum } from '../core/latex';
import { rank, rankingTable, type Ranking } from '../core/ranking';
import { solveLP } from '../core/lp';
import { groupStep, normalize, type NormalizationKind } from '../preprocess/normalize';

export interface LinmapInput {
  matrix: Matrix;
  /** Only needed by normalizations that use direction (linear, min–max). Default: all positive. */
  directions?: Direction[];
  /** Ω: ordered pairs [k, l] (0-based) meaning "the decision maker prefers A_k to A_l". */
  preferences: [number, number][];
  normalization?: NormalizationKind;
}

export interface LinmapValue {
  normalized: Matrix;
  /** weights normalised to Σ = 1 */
  w: Vector;
  /**
   * ideal point x*. When w_j = 0 but v_j ≠ 0 the ideal lies at infinity ('+inf' / '-inf'): the criterion
   * then acts linearly (more / less is always better). null when w_j = v_j = 0 (criterion irrelevant).
   */
  ideal: (number | '+inf' | '-inf' | null)[];
  /** weighted squared distance of each alternative to x* (smaller is better) */
  S: Vector;
  /** B = Σ z_kl: total violation of the stated preferences (0 = fully consistent) */
  poorness: number;
  /** G = B + h, with h = 1 */
  goodness: number;
  ranking: Ranking;
}

/**
 * LINMAP (Srinivasan & Shocker 1973), named in T p.13; procedure from Hwang & Yoon (1981).
 * S_i = Σ_j w_j (r_ij − x*_j)². With v_j = w_j x*_j, S_l − S_k is linear in (w, v):
 *   S_l − S_k = Σ_j w_j (r_lj² − r_kj²) − 2 Σ_j v_j (r_lj − r_kj)
 * LP:  min Σ z_kl  s.t.  S_l − S_k + z_kl ≥ 0  ∀(k,l)∈Ω,   Σ_Ω (S_l − S_k) = h = 1,   w, z ≥ 0, v free.
 */
export function linmap(input: LinmapInput, opts: EngineOptions): Outcome<LinmapValue> {
  const shape = checkMatrix(input.matrix, 2);
  if (shape.length) return fail(shape);
  const m = input.matrix.length, n = input.matrix[0]!.length;
  const prefs = input.preferences;
  if (!prefs.length) return fail([err('linmap.noPreferences')]);
  for (const [k, l] of prefs) {
    if (![k, l].every((x) => Number.isInteger(x) && x >= 0 && x < m) || k === l) return fail([err('linmap.badPair', { k, l })]);
  }
  const directions = input.directions ?? Array<Direction>(n).fill('positive');
  const kind = input.normalization ?? 'vector';
  const norm = normalize({ matrix: input.matrix, directions, kind }, opts);
  if (!norm.ok) return fail(norm.issues);
  const R = norm.value.normalized;
  const r = makeRounder(opts.rounding);
  const d = displayDecimals(opts);
  const P = prefs.length;

  // coefficient rows of S_l − S_k over the variables [w (n), v⁺ (n), v⁻ (n)]
  const diffRow = ([k, l]: [number, number]) => {
    const cw = Array.from({ length: n }, (_, j) => R[l]![j]! ** 2 - R[k]![j]! ** 2);
    const cv = Array.from({ length: n }, (_, j) => -2 * (R[l]![j]! - R[k]![j]!));
    return [...cw, ...cv, ...cv.map((x) => -x)];
  };
  const rowsOmega = prefs.map(diffRow);
  const nv = 3 * n + P;
  const constraints = [
    ...rowsOmega.map((row, p) => ({ coeffs: [...row, ...Array.from({ length: P }, (_, q) => (q === p ? 1 : 0))], type: '>=' as const, rhs: 0 })),
    { coeffs: [...rowsOmega.reduce((acc, row) => acc.map((x, i) => x + row[i]!), Array(3 * n).fill(0)), ...Array(P).fill(0)], type: '=' as const, rhs: 1 },
  ];
  const objective = Array.from({ length: nv }, (_, i) => (i >= 3 * n ? 1 : 0));
  const lp = solveLP({ objective, constraints });
  if (lp.status !== 'optimal') return fail([err(`linmap.${lp.status}`)], [groupStep('linmap.normalize', 'linmap.normalize', norm.steps, { kind })]);
  const x = lp.x!;
  const wRaw = x.slice(0, n);
  const vRaw = wRaw.map((_, j) => x[n + j]! - x[2 * n + j]!);
  const z = x.slice(3 * n);
  // scale so that Σw = 1 (or Σ|v| = 1 if every weight is 0, i.e. every ideal is at infinity)
  const sw = sum(wRaw);
  const scale = sw > 1e-12 ? sw : sum(vRaw.map(Math.abs));
  const poorness = r(sum(z));
  const goodness = r(sum(z) + 1);
  const w = wRaw.map((v) => r(v / scale));
  const vs = vRaw.map((v) => v / scale);
  const ideal: LinmapValue['ideal'] = wRaw.map((wj, j) => {
    if (wj > 1e-12) return r(vRaw[j]! / wj);
    if (Math.abs(vRaw[j]!) > 1e-12) return vRaw[j]! > 0 ? '+inf' : '-inf';
    return null;
  });
  // S_i = Σ_j [w_j r_ij² − 2 v_j r_ij + v_j²/w_j] = Σ_j w_j (r_ij − x*_j)² for finite x*; linear term otherwise
  const term = (v: number, j: number) => {
    const x = ideal[j];
    if (typeof x === 'number') return w[j]! * (v - x) ** 2;
    return x === null ? 0 : -2 * vs[j]! * v;
  };
  const S = R.map((row) => r(sum(row.map(term))));
  const atInfinity = ideal.some((x) => x === '+inf' || x === '-inf');
  const ranking = rank(S, opts, 'lower');

  const coefTex = (row: number[]) => {
    const parts: string[] = [];
    for (let j = 0; j < n; j++) parts.push(`${pnum(row[j]!, d)}\\,w_{${j + 1}}`);
    for (let j = 0; j < n; j++) parts.push(`${pnum(row[n + j]!, d)}\\,v_{${j + 1}}`);
    return parts.join(' + ');
  };
  const steps: Step[] = [
    groupStep('linmap.normalize', 'linmap.normalize', norm.steps, { kind }),
    {
      id: 'linmap.preferences',
      titleKey: 'linmap.preferences.title',
      substitutions: prefs.map(([k, l], p) => ({ target: { kind: 'row', row: p }, latex: `(${k + 1}, ${l + 1}) \\in \\Omega: \\; A_{${k + 1}} \\succ A_{${l + 1}}` })),
      explanation: { key: 'linmap.preferences.explain', params: { pairs: P } },
      notes: [{ key: 'source.hwangYoon' }],
    },
    {
      id: 'linmap.model',
      titleKey: 'linmap.model.title',
      formula: 'S_i = \\sum_{j} w_j (r_{ij} - x_j^{*})^2, \\;\\; v_j = w_j x_j^{*}: \\quad \\min \\sum_{(k,l)\\in\\Omega} z_{kl} \\;\\; \\text{s.t.} \\;\\; \\sum_j w_j (r_{lj}^2 - r_{kj}^2) - 2\\sum_j v_j (r_{lj} - r_{kj}) + z_{kl} \\ge 0, \\;\\; \\sum_{\\Omega} (S_l - S_k) = 1, \\;\\; w, z \\ge 0',
      substitutions: [
        ...rowsOmega.map((row, p) => ({ target: { kind: 'row' as const, row: p }, latex: `${coefTex(row)} + z_{${prefs[p]![0] + 1}${prefs[p]![1] + 1}} \\ge 0` })),
        { target: { kind: 'scalar', name: 'h' }, latex: `${coefTex(constraints[P]!.coeffs)} = 1` },
      ],
      explanation: { key: 'linmap.model.explain', params: { variables: 2 * n + P, constraints: P + 1 } },
    },
    {
      id: 'linmap.solution',
      titleKey: 'linmap.solution.title',
      tables: [
        { id: 'wv', titleKey: 'linmap.solution.table', rowLabels: [keyLabel('linmap.wRaw'), keyLabel('linmap.v'), keyLabel('weights.w'), keyLabel('linmap.ideal')], colLabels: critLabels(n), values: [wRaw.map(r), vRaw.map(r), w, ideal] },
        { id: 'z', titleKey: 'linmap.z.table', rowLabels: prefs.map(([k, l]) => keyLabel(`pair.${k + 1}.${l + 1}`)), colLabels: [keyLabel('linmap.z')], values: z.map((v) => [r(v)]) },
      ],
      explanation: { key: poorness === 0 ? 'linmap.solution.consistent' : 'linmap.solution.violations', params: { poorness, goodness } },
      notes: [
        { key: 'linmap.note.normalisedWeights' },
        ...(atInfinity ? [{ key: 'linmap.note.idealAtInfinity' }] : []),
        ...(ideal.some((x) => x === null) ? [{ key: 'linmap.note.idealUndetermined' }] : []),
      ],
    },
    {
      id: 'linmap.rank',
      titleKey: 'linmap.rank.title',
      formula: atInfinity ? 'S_i = \\sum_{j:\\,x_j^{*} \\text{ finite}} w_j (r_{ij} - x_j^{*})^2 - 2\\sum_{j:\\,x_j^{*} = \\pm\\infty} v_j\\, r_{ij}' : 'S_i = \\sum_{j=1}^{n} w_j (r_{ij} - x_j^{*})^2',
      substitutions: S.map((s, i) => ({
        target: { kind: 'row', row: i },
        latex: `S_{${i + 1}} = ${R[i]!.map((v, j) => {
          const x = ideal[j];
          if (x === null) return null;
          return typeof x === 'number' ? `${num(w[j]!, d)}(${num(v, d)} - ${pnum(x, d)})^2` : `-2(${num(vs[j]!, d)})(${num(v, d)})`;
        }).filter(Boolean).join(' + ') || '0'} = ${num(s, d)}`,
      })),
      tables: [{ ...rankingTable(ranking, 'linmap.S'), rowLabels: altLabels(m) }],
      explanation: { key: 'linmap.rank.explain', params: { best: ranking.order[0]! } },
    },
  ];
  return succeed({ normalized: R, w, ideal, S, poorness, goodness, ranking }, steps, norm.issues);
}
