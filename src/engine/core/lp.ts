/**
 * Small dense two-phase simplex (Bland's rule, so it cannot cycle). Minimises cᵀx s.t. constraints, x ≥ 0.
 * Sized for classroom problems (tens of variables); used by LINMAP.
 */
export interface LPConstraint { coeffs: number[]; type: '<=' | '>=' | '='; rhs: number }
export interface LPProblem { objective: number[]; constraints: LPConstraint[] }
export interface LPResult { status: 'optimal' | 'infeasible' | 'unbounded'; x?: number[]; value?: number }

const EPS = 1e-10;

export function solveLP(p: LPProblem): LPResult {
  const n = p.objective.length;
  const cons = p.constraints.map((c) => (c.rhs < 0
    ? { coeffs: c.coeffs.map((x) => -x), rhs: -c.rhs, type: c.type === '<=' ? '>=' : c.type === '>=' ? '<=' : '=' }
    : { ...c, coeffs: [...c.coeffs] })) as LPConstraint[];
  const nSlack = cons.filter((c) => c.type !== '=').length;
  const nArt = cons.filter((c) => c.type !== '<=').length;
  const width = n + nSlack + nArt; // + rhs column
  const T: number[][] = [];
  const basis: number[] = [];
  const isArt: boolean[] = Array(width).fill(false);
  let s = n, a = n + nSlack;
  for (const c of cons) {
    const row = Array(width + 1).fill(0);
    c.coeffs.forEach((x, j) => (row[j] = x));
    row[width] = c.rhs;
    if (c.type === '<=') { row[s] = 1; basis.push(s++); }
    else {
      if (c.type === '>=') row[s++] = -1;
      row[a] = 1; isArt[a] = true; basis.push(a++);
    }
    T.push(row);
  }

  const run = (cost: number[], allowed: (j: number) => boolean): 'optimal' | 'unbounded' => {
    for (let iter = 0; iter < 5000; iter++) {
      let enter = -1;
      for (let j = 0; j < width && enter < 0; j++) {
        if (!allowed(j)) continue;
        let z = cost[j]!;
        for (let i = 0; i < T.length; i++) z -= cost[basis[i]!]! * T[i]![j]!;
        if (z < -EPS) enter = j;
      }
      if (enter < 0) return 'optimal';
      let leave = -1, best = Infinity;
      for (let i = 0; i < T.length; i++) {
        const t = T[i]![enter]!;
        if (t > EPS) {
          const ratio = T[i]![width]! / t;
          if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[i]! < basis[leave]!)) { best = ratio; leave = i; }
        }
      }
      if (leave < 0) return 'unbounded';
      pivot(leave, enter);
    }
    return 'optimal';
  };
  const pivot = (row: number, colj: number) => {
    const pr = T[row]!;
    const pv = pr[colj]!;
    for (let k = 0; k <= width; k++) pr[k]! /= pv;
    for (let i = 0; i < T.length; i++) {
      if (i === row) continue;
      const f = T[i]![colj]!;
      if (f !== 0) for (let k = 0; k <= width; k++) T[i]![k]! -= f * pr[k]!;
    }
    basis[row] = colj;
  };

  if (nArt > 0) {
    const cost1 = Array.from({ length: width }, (_, j) => (isArt[j] ? 1 : 0));
    run(cost1, () => true);
    const infeas = T.reduce((acc, row, i) => acc + (isArt[basis[i]!] ? row[width]! : 0), 0);
    if (infeas > 1e-8) return { status: 'infeasible' };
    // drive remaining (zero-valued) artificials out of the basis; drop redundant rows
    for (let i = T.length - 1; i >= 0; i--) {
      if (!isArt[basis[i]!]) continue;
      const j = T[i]!.findIndex((x, k) => k < width && !isArt[k] && Math.abs(x) > EPS);
      if (j >= 0) pivot(i, j);
      else { T.splice(i, 1); basis.splice(i, 1); }
    }
  }
  const cost2 = Array.from({ length: width }, (_, j) => (j < n ? p.objective[j]! : 0));
  if (run(cost2, (j) => !isArt[j]) === 'unbounded') return { status: 'unbounded' };
  const x = Array(n).fill(0);
  basis.forEach((b, i) => { if (b < n) x[b] = Math.abs(T[i]![width]!) < 1e-12 ? 0 : T[i]![width]!; });
  return { status: 'optimal', x, value: x.reduce((acc, xi, j) => acc + xi * p.objective[j]!, 0) };
}
