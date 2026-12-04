/**
 * How firm is the result? Two checks beyond the one-weight sensitivity explorer:
 *
 * 1. Monte Carlo on the weights: every weight is shaken at once, w'_j = w_j (1 + ε_j) / Σ, with
 *    ε_j uniform in [−s, s], and the problem is solved again many times. The share of runs in which
 *    an alternative takes each rank is its rank acceptability (Lahdelma et al., SMAA).
 * 2. Rank reversal: drop one alternative, or add an exact copy of one, and solve again. If the order of
 *    the others changes, the method shows rank reversal for this problem (T Ex 1-11; the reason
 *    Belton & Gear revised AHP).
 */
import type { EngineOptions, Vector } from '../engine/core/types';
import type { MethodId, Problem } from './model';
import { duplicateAlternative, removeAlternative } from './ops';
import { runProblem } from './run';
import { withWeights } from './sensitivity';

type Method = MethodId | 'linmap';
export type RanksByMethod = Partial<Record<Method, number[]>>;

/** Ranks (1 = best) of every alternative for every ranking method (LINMAP left out: its ranking does not use the weights). */
export function ranksAt(p: Problem, w: Vector | null, opts: EngineOptions): RanksByMethod {
  const r = runProblem(w ? withWeights(p, w) : p, opts);
  return Object.fromEntries(r.results.filter((x) => x.method !== 'linmap').map((x) => [x.method, x.ranking.ranks]));
}

/** Small, fast, seedable generator (mulberry32), so a run can be repeated exactly. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** w shaken by up to ±s (relative) per weight, then rescaled to sum 1. */
export function perturb(w: Vector, s: number, rand: () => number): Vector {
  const x = w.map((v) => v * (1 + s * (2 * rand() - 1)));
  const t = x.reduce((a, b) => a + b, 0);
  return t > 0 ? x.map((v) => v / t) : [...w];
}

export interface MonteCarlo {
  samples: number;
  spread: number;
  /** acceptability[method][i][r]: share of runs in which alternative i took rank r + 1 */
  acceptability: Partial<Record<Method, number[][]>>;
  /** share of runs in which every method kept its winners from the base weights */
  allKeep: number;
  /** winners of each method with the base weights */
  base: Partial<Record<Method, number[]>>;
}

const winnersOf = (ranks: number[]) => ranks.flatMap((r, i) => (r === 1 ? [i] : []));

/**
 * Runs `samples` perturbed solves. `onChunk` lets the UI yield between chunks; without it the work
 * is done synchronously.
 */
export function monteCarlo(p: Problem, w: Vector, opts: EngineOptions, cfg: { samples: number; spread: number; seed?: number }): MonteCarlo {
  const it = monteCarloSteps(p, w, opts, cfg);
  let r = it.next();
  while (!r.done) r = it.next();
  return r.value;
}

/** The same as `monteCarlo`, as a generator that yields after every 50 solves (progress 0…1). */
export function* monteCarloSteps(p: Problem, w: Vector, opts: EngineOptions, cfg: { samples: number; spread: number; seed?: number }): Generator<number, MonteCarlo> {
  const rand = rng(cfg.seed ?? 1);
  const m = p.alternatives.length;
  const base0 = ranksAt(p, w, opts);
  const methods = Object.keys(base0) as Method[];
  const base = Object.fromEntries(methods.map((k) => [k, winnersOf(base0[k]!)])) as MonteCarlo['base'];
  const counts = Object.fromEntries(methods.map((k) => [k, Array.from({ length: m }, () => Array<number>(m).fill(0))])) as Record<Method, number[][]>;
  let keep = 0, done = 0;
  for (let s = 0; s < cfg.samples; s++) {
    const ranks = ranksAt(p, perturb(w, cfg.spread, rand), opts);
    let all = true;
    for (const k of methods) {
      const rk = ranks[k];
      if (!rk) { all = false; continue; }
      rk.forEach((r, i) => { counts[k][i]![r - 1]! += 1; });
      if (winnersOf(rk).join() !== base[k]!.join()) all = false;
    }
    if (all) keep++;
    done++;
    if (done % 50 === 0) yield done / cfg.samples;
  }
  const acceptability = Object.fromEntries(methods.map((k) => [k, counts[k].map((row) => row.map((c) => c / done))]));
  return { samples: done, spread: cfg.spread, acceptability, allKeep: done ? keep / done : 0, base };
}

export interface Reversal {
  method: Method;
  /** 'remove': alternative `alt` was taken out; 'copy': an exact copy of `alt` was added (T Ex 1-11) */
  kind: 'remove' | 'copy';
  alt: number;
  /** pairs [a, b] (original indices): a was ahead of b before, b is ahead of a after */
  pairs: [number, number][];
}

/**
 * Two classic tests, each alternative in turn: take it out, or add an exact copy of it (T Ex 1-11).
 * Neither should change the order of the other alternatives; when it does, the method shows rank reversal.
 */
export function rankReversal(p: Problem, opts: EngineOptions): { tested: number; reversals: Reversal[] } {
  const m = p.alternatives.length;
  if (m < 2) return { tested: 0, reversals: [] };
  const before = ranksAt(p, null, opts);
  const reversals: Reversal[] = [];
  const compare = (kind: Reversal['kind'], k: number, after: RanksByMethod, idx: (i: number) => number, skip: (i: number) => boolean) => {
    for (const method of Object.keys(before) as Method[]) {
      const b = before[method]!, a = after[method];
      if (!a) continue;
      const pairs: [number, number][] = [];
      for (let x = 0; x < m; x++) for (let y = 0; y < m; y++) {
        if (skip(x) || skip(y)) continue;
        if (b[x]! < b[y]! && a[idx(x)]! > a[idx(y)]!) pairs.push([x, y]);
      }
      if (pairs.length) reversals.push({ method, kind, alt: k, pairs });
    }
  };
  for (let k = 0; k < m; k++) {
    if (m >= 3) compare('remove', k, ranksAt(removeAlternative(p, k), null, opts), (i) => (i < k ? i : i - 1), (i) => i === k);
    compare('copy', k, ranksAt(duplicateAlternative(p, k, `${p.alternatives[k]} ′`), null, opts), (i) => i, () => false);
  }
  return { tested: m, reversals };
}

/**
 * The stability ranges as a list sorted from the most to the least sensitive weight:
 * margin = the smallest change (up or down) that changes some winner.
 */
export function bySensitivity<T extends { weight: number; lo: number; hi: number }>(rows: T[]): (T & { margin: number })[] {
  return rows.map((r) => {
    const down = r.lo > 1e-9 ? r.weight - r.lo : Infinity;
    const up = r.hi < 1 - 1e-9 ? r.hi - r.weight : Infinity;
    return { ...r, margin: Math.min(down, up) };
  })
    .sort((a, b) => a.margin - b.margin);
}
