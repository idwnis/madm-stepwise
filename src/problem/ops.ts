/** Structural edits that keep every per-alternative / per-criterion array of a Problem in step. */
import { anps, identity, subs, type Problem, type ProblemCriterion, type SubCriteria } from './model';

const without = <T>(a: T[], k: number) => a.filter((_, i) => i !== k);
const swap = <T>(a: T[], i: number, j: number) => { const b = [...a]; [b[i], b[j]] = [b[j]!, b[i]!]; return b; };
const dropRowCol = (m: number[][], k: number) => without(m, k).map((r) => without(r, k));
const swapRowCol = (m: number[][], i: number, j: number) => swap(m, i, j).map((r) => swap(r, i, j));
const growRowCol = (m: number[][]) => [...m.map((r) => [...r, 1]), Array<number>(m.length + 1).fill(1)];

export function addAlternative(p: Problem, name: string): Problem {
  const n = p.criteria.length;
  return {
    ...p,
    alternatives: [...p.alternatives, name],
    values: [...p.values, Array<string>(n).fill('')],
    altPairwise: p.altPairwise.map((m) => (m ? growRowCol(m) : null)),
    altSub: subs(p).map((s) => (s ? { ...s, pairwise: s.pairwise.map(growRowCol) } : null)),
    anpPairwise: [...anps(p), null],
  };
}

export function removeAlternative(p: Problem, k: number): Problem {
  return {
    ...p,
    alternatives: without(p.alternatives, k),
    values: without(p.values, k),
    altPairwise: p.altPairwise.map((m) => (m ? dropRowCol(m, k) : null)),
    altSub: subs(p).map((s) => (s ? { ...s, pairwise: s.pairwise.map((m) => dropRowCol(m, k)) } : null)),
    anpPairwise: without(anps(p), k),
    weights: {
      ...p.weights,
      preferences: p.weights.preferences.filter(([a, b]) => a !== k && b !== k).map(([a, b]) => [a > k ? a - 1 : a, b > k ? b - 1 : b] as [number, number]),
    },
  };
}

/** Grow a square matrix by one row/column that copies row/column k (the copy is indifferent to k). */
const copyRowCol = (m: number[][], k: number) => [...m.map((r) => [...r, r[k]!]), [...m[k]!, 1]];

/** Append an exact copy of alternative k (used by the rank reversal test, T Ex 1-11). */
export function duplicateAlternative(p: Problem, k: number, name: string): Problem {
  return {
    ...p,
    alternatives: [...p.alternatives, name],
    values: [...p.values, [...(p.values[k] ?? [])]],
    altPairwise: p.altPairwise.map((m) => (m ? copyRowCol(m, k) : null)),
    altSub: subs(p).map((s) => (s ? { ...s, pairwise: s.pairwise.map((m) => copyRowCol(m, k)) } : null)),
    anpPairwise: [...anps(p), anps(p)[k] ?? null],
  };
}

export function moveAlternative(p: Problem, k: number, delta: -1 | 1): Problem {
  const t = k + delta;
  if (t < 0 || t >= p.alternatives.length) return p;
  const map = (x: number) => (x === k ? t : x === t ? k : x);
  return {
    ...p,
    alternatives: swap(p.alternatives, k, t),
    values: swap(p.values, k, t),
    altPairwise: p.altPairwise.map((m) => (m ? swapRowCol(m, k, t) : null)),
    altSub: subs(p).map((s) => (s ? { ...s, pairwise: s.pairwise.map((m) => swapRowCol(m, k, t)) } : null)),
    anpPairwise: swap(anps(p), k, t),
    weights: { ...p.weights, preferences: p.weights.preferences.map(([a, b]) => [map(a), map(b)] as [number, number]) },
  };
}

export function addCriterion(p: Problem, name: string): Problem {
  return {
    ...p,
    criteria: [...p.criteria, { name, kind: 'quantitative', direction: 'positive', unit: '' }],
    values: p.values.map((r) => [...r, '']),
    altPairwise: [...p.altPairwise, null],
    altSub: [...subs(p), null],
    anpPairwise: anps(p).map((m) => (m ? growRowCol(m) : null)),
    weights: { ...p.weights, direct: [...p.weights.direct, ''], lambda: [...p.weights.lambda, ''], pairwise: growRowCol(p.weights.pairwise), experts: p.weights.experts.map(growRowCol) },
  };
}

export function removeCriterion(p: Problem, j: number): Problem {
  return {
    ...p,
    criteria: without(p.criteria, j),
    values: p.values.map((r) => without(r, j)),
    altPairwise: without(p.altPairwise, j),
    altSub: without(subs(p), j),
    anpPairwise: anps(p).map((m) => (m ? dropRowCol(m, j) : null)),
    weights: { ...p.weights, direct: without(p.weights.direct, j), lambda: without(p.weights.lambda, j), pairwise: dropRowCol(p.weights.pairwise, j), experts: p.weights.experts.map((x) => dropRowCol(x, j)) },
  };
}

export function moveCriterion(p: Problem, j: number, delta: -1 | 1): Problem {
  const t = j + delta;
  if (t < 0 || t >= p.criteria.length) return p;
  return {
    ...p,
    criteria: swap(p.criteria, j, t),
    values: p.values.map((r) => swap(r, j, t)),
    altPairwise: swap(p.altPairwise, j, t),
    altSub: swap(subs(p), j, t),
    anpPairwise: anps(p).map((m) => (m ? swapRowCol(m, j, t) : null)),
    weights: { ...p.weights, direct: swap(p.weights.direct, j, t), lambda: swap(p.weights.lambda, j, t), pairwise: swapRowCol(p.weights.pairwise, j, t), experts: p.weights.experts.map((x) => swapRowCol(x, j, t)) },
  };
}

/** Qualitative cells hold words on the book's scale and numbers on a range of their own. */
const holdsWords = (c: ProblemCriterion) => c.kind === 'qualitative' && !c.range;

/**
 * Changing a criterion's kind clears its column, and so does going between the book's words and a number range,
 * because numbers and scale labels do not convert into each other. One range to another keeps the scores.
 */
export function updateCriterion(p: Problem, j: number, patch: Partial<ProblemCriterion>): Problem {
  const old = p.criteria[j]!;
  const next: ProblemCriterion = { ...old, ...patch };
  if (next.kind === 'quantitative') delete next.range;
  const clear = next.kind !== old.kind || holdsWords(next) !== holdsWords(old);
  return {
    ...p,
    criteria: p.criteria.map((c, k) => (k === j ? next : c)),
    values: clear ? p.values.map((r) => r.map((v, k) => (k === j ? '' : v))) : p.values,
  };
}

export function setCell(p: Problem, i: number, j: number, v: string): Problem {
  return { ...p, values: p.values.map((r, k) => (k === i ? r.map((x, l) => (l === j ? v : x)) : r)) };
}

/** Set a_ij = x and a_ji = 1/x (reciprocal enforcement). */
export function setPairwise(m: number[][], i: number, j: number, x: number): number[][] {
  if (i === j) return m;
  return m.map((r, a) => r.map((v, b) => (a === i && b === j ? x : a === j && b === i ? 1 / x : v)));
}

export const setAltPairwise = (p: Problem, j: number, on: boolean): Problem => ({
  ...p,
  altPairwise: p.altPairwise.map((m, k) => (k === j ? (on ? (m ?? identity(p.alternatives.length)) : null) : m)),
  altSub: subs(p).map((s, k) => (k === j ? null : s)),
});

/** ANP: compare the criteria pairwise with respect to alternative i (on), or use the shares of its row values (off). */
export const setAnpPairwise = (p: Problem, i: number, on: boolean): Problem => ({
  ...p,
  anpPairwise: anps(p).map((m, k) => (k === i ? (on ? (m ?? identity(p.criteria.length)) : null) : m)),
});

/** How the AHP local weights of criterion j are given. */
export type AhpLocalMode = 'values' | 'pairwise' | 'sub';
export const ahpLocalMode = (p: Problem, j: number): AhpLocalMode => (p.altSub[j] ? 'sub' : p.altPairwise[j] ? 'pairwise' : 'values');

/** Switch criterion j to sub-criteria (two to start with), keeping existing ones. */
export function setAltSub(p: Problem, j: number, names: [string, string]): Problem {
  const m = p.alternatives.length;
  const fresh: SubCriteria = { names: [...names], weights: ['0.5', '0.5'], pairwise: [identity(m), identity(m)] };
  return { ...p, altPairwise: p.altPairwise.map((x, k) => (k === j ? null : x)), altSub: subs(p).map((s, k) => (k === j ? (s ?? fresh) : s)) };
}

export function updateSub(p: Problem, j: number, f: (s: SubCriteria) => SubCriteria): Problem {
  return { ...p, altSub: subs(p).map((s, k) => (k === j && s ? f(s) : s)) };
}
export const addSubCriterion = (p: Problem, j: number, name: string) => updateSub(p, j, (s) => ({
  names: [...s.names, name], weights: [...s.weights, ''], pairwise: [...s.pairwise, identity(p.alternatives.length)],
}));
export const removeSubCriterion = (p: Problem, j: number, k: number) => updateSub(p, j, (s) => ({
  names: without(s.names, k), weights: without(s.weights, k), pairwise: without(s.pairwise, k),
}));

/**
 * Paste a block of tab/newline separated text starting at cell (i, j), adding alternatives and
 * criteria if the block is larger than the grid. Qualitative cells accept scale codes or their labels.
 */
export function pasteBlock(p: Problem, i: number, j: number, text: string, toLabel: (s: string) => string | null, names: { alt: (i: number) => string; crit: (j: number) => string }): Problem {
  const rows = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map((r) => r.split('\t'));
  let q = p;
  const needRows = i + rows.length, needCols = j + Math.max(...rows.map((r) => r.length));
  while (q.alternatives.length < needRows) q = addAlternative(q, names.alt(q.alternatives.length));
  while (q.criteria.length < needCols) q = addCriterion(q, names.crit(q.criteria.length));
  rows.forEach((r, di) => r.forEach((cell, dj) => {
    const c = q.criteria[j + dj]!;
    const v = holdsWords(c) ? (toLabel(cell.trim()) ?? '') : cell.trim();
    q = setCell(q, i + di, j + dj, v);
  }));
  return q;
}
