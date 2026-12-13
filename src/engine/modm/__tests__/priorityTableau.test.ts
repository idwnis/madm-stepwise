import { describe, expect, it } from 'vitest'
import { add, cmp, div, fromNumber, mul, q, sign, sub, type Q } from '../rational'
import { solvePriorityLP } from '../priorityTableau'
import type { PriorityLP, PrioritySnapshot, PrioritySolution, Rel } from '../types'

const Qs = (xs: number[]): Q[] => xs.map((x) => fromNumber(x))
const eqQ = (a: Q, b: Q) => cmp(a, b) === 0
const nums = (xs: Q[] | undefined) => xs?.map((x) => Number(x.n) / Number(x.d))
function at<T>(xs: readonly T[], i: number): T {
  const v = xs[i]
  if (v === undefined) throw new Error(`index ${i} out of range`)
  return v
}

/** Lexicographically negative: the first non-zero Cj − Zj (from the top level) is negative; returns that level or −1. */
function lexLevel(t: PrioritySnapshot, j: number): number {
  for (let k = 0; k < t.cjMinusZj.length; k++) {
    const s = sign(at(at(t.cjMinusZj, k), j))
    if (s !== 0) return s < 0 ? k : -1
  }
  return -1
}

/** Every snapshot is internally consistent, pivots chain, and entering follows the priority rule. */
function checkLog(sol: PrioritySolution): PrioritySnapshot {
  const its = sol.iterations
  expect(its.length).toBeGreaterThan(0)
  for (const t of its) {
    const m = t.basis.length
    const n = t.colNames.length
    const L = t.priorities.length
    for (const arr of [t.cj, t.cb, t.zj, t.cjMinusZj, t.zb]) expect(arr).toHaveLength(L)
    expect(t.b).toHaveLength(m)
    expect(t.body).toHaveLength(m)
    for (let k = 0; k < L; k++) {
      expect(at(t.cj, k)).toHaveLength(n)
      expect(at(t.cb, k)).toHaveLength(m)
      for (let i = 0; i < m; i++) expect(eqQ(at(at(t.cb, k), i), at(at(t.cj, k), at(t.basis, i)))).toBe(true)
      for (let j = 0; j < n; j++) {
        let z = q(0)
        for (let i = 0; i < m; i++) z = add(z, mul(at(at(t.cb, k), i), at(at(t.body, i), j)))
        expect(eqQ(at(at(t.zj, k), j), z)).toBe(true)
        expect(eqQ(at(at(t.cjMinusZj, k), j), sub(at(at(t.cj, k), j), z))).toBe(true)
      }
      let zb = q(0)
      for (let i = 0; i < m; i++) zb = add(zb, mul(at(at(t.cb, k), i), at(t.b, i)))
      expect(eqQ(at(t.zb, k), zb)).toBe(true)
    }
    for (let i = 0; i < m; i++) {
      const bi = at(t.basis, i)
      expect(at(t.body, i)).toHaveLength(n)
      expect(sign(at(t.b, i))).toBeGreaterThanOrEqual(0)
      for (let r = 0; r < m; r++) expect(eqQ(at(at(t.body, r), bi), q(r === i ? 1 : 0))).toBe(true)
    }
    if (t.entering === undefined) {
      expect(t.enteringLevel).toBeUndefined()
      expect(t.rule).toBeUndefined()
      // optimal: no column is lexicographically negative
      for (let j = 0; j < n; j++) expect(lexLevel(t, j)).toBe(-1)
      continue
    }
    const e = t.entering
    const k = t.enteringLevel!
    expect(k).toBeDefined()
    // entries above the entering level are zero; at that level it is negative
    for (let l = 0; l < k; l++) expect(sign(at(at(t.cjMinusZj, l), e))).toBe(0)
    expect(sign(at(at(t.cjMinusZj, k), e))).toBe(-1)
    expect(t.ratios).toHaveLength(m)
    t.ratios!.forEach((r, i) => {
      if (sign(at(at(t.body, i), e)) > 0) expect(eqQ(r!, div(at(t.b, i), at(at(t.body, i), e)))).toBe(true)
      else expect(r).toBeNull()
    })
    // leaving: smallest ratio, ties to the lowest basic column index
    const l = t.leaving!
    expect(t.ratios![l]).not.toBeNull()
    t.ratios!.forEach((r, i) => {
      if (r === null) return
      const c = cmp(r, t.ratios![l]!)
      expect(c >= 0).toBe(true)
      if (c === 0) expect(at(t.basis, i) >= at(t.basis, l)).toBe(true)
    })
    if (t.rule === 'bland') {
      // Bland: the lowest lexicographically negative column
      let lowest = -1
      for (let j = 0; j < n && lowest < 0; j++) if (lexLevel(t, j) >= 0) lowest = j
      expect(e).toBe(lowest)
      expect(k).toBe(lexLevel(t, e))
    } else {
      expect(t.rule).toBeUndefined()
      // the book's rule: the highest level with an eligible column, most negative there, ties to the lowest
      let level = -1
      for (let j = 0; j < n; j++) {
        const lj = lexLevel(t, j)
        if (lj >= 0 && (level < 0 || lj < level)) level = lj
      }
      expect(k).toBe(level)
      let best = -1
      for (let j = 0; j < n; j++) {
        if (lexLevel(t, j) !== k) continue
        if (best < 0 || cmp(at(at(t.cjMinusZj, k), j), at(at(t.cjMinusZj, k), best)) < 0) best = j
      }
      expect(e).toBe(best)
    }
  }
  for (let s = 1; s < its.length; s++) {
    const prev = at(its, s - 1)
    const cur = at(its, s)
    expect(prev.entering).toBeDefined()
    expect(cur.colNames).toEqual(prev.colNames)
    expect(cur.priorities).toEqual(prev.priorities)
    expect(cur.cj).toEqual(prev.cj)
    const expected = [...prev.basis]
    expected[prev.leaving!] = prev.entering!
    expect(cur.basis).toEqual(expected)
  }
  return at(its, its.length - 1)
}

/**
 * Builds a GP: `system` rows on x only, then goal rows `coeffs·x + d⁻ − d⁺ = rhs`.
 * Columns: x1…xn, then d1⁻, d1⁺, d2⁻, d2⁺, … `unwanted[g]` = which deviations
 * of goal g are penalised, at priority `level[g]` (1-based), weight 1.
 */
function gp(
  nx: number,
  system: [number[], Rel, number][],
  goals: { coeffs: number[]; rhs: number; level: number; unwanted: ('-' | '+')[] }[],
): PriorityLP {
  const ncol = nx + 2 * goals.length
  const pad = (xs: number[]) => Qs([...xs, ...new Array<number>(ncol - xs.length).fill(0)])
  const rows = [
    ...system.map(([c, rel, rhs]) => ({ coeffs: pad(c), rel, rhs: fromNumber(rhs) })),
    ...goals.map((g, i) => {
      const c = pad(g.coeffs)
      c[nx + 2 * i] = q(1)
      c[nx + 2 * i + 1] = q(-1)
      return { coeffs: c, rel: '=' as const, rhs: fromNumber(g.rhs) }
    }),
  ]
  const varNames = [
    ...Array.from({ length: nx }, (_, j) => `x${j + 1}`),
    ...goals.flatMap((_, i) => [`d${i + 1}-`, `d${i + 1}+`]),
  ]
  const nLevels = Math.max(...goals.map((g) => g.level))
  const levels = Array.from({ length: nLevels }, (_, k) => {
    const w = new Array<number>(ncol).fill(0)
    goals.forEach((g, i) => {
      if (g.level !== k + 1) return
      if (g.unwanted.includes('-')) w[nx + 2 * i] = 1
      if (g.unwanted.includes('+')) w[nx + 2 * i + 1] = 1
    })
    return Qs(w)
  })
  return { rows, varNames, levels }
}

const ex212Goals = [
  { coeffs: [30, 70], rhs: 420, level: 1, unwanted: ['-' as const] },
  { coeffs: [1, 0], rhs: 12, level: 2, unwanted: ['+' as const] },
  { coeffs: [300, 500], rhs: 6000, level: 3, unwanted: ['+' as const] },
  { coeffs: [0, 1], rhs: 16, level: 4, unwanted: ['-' as const] },
]
const ex212System: [number[], Rel, number][] = [[[14, 10], '>=', 140]]
const ex212 = gp(2, ex212System, ex212Goals)
const ex213 = gp(2, ex212System, [...ex212Goals, { coeffs: [1, -1], rhs: 0, level: 5, unwanted: ['-', '+'] }])

describe('solvePriorityLP', () => {
  it('Ex 2-12 (p.127)', () => {
    const sol = solvePriorityLP(ex212)
    expect(sol.status).toBe('optimal')
    const last = checkLog(sol)
    // entering sequence: x1 at P0, x2 at P1, d1⁺ at P4; leaving a1, d1⁻, d3⁻
    const pivots = sol.iterations.filter((t) => t.entering !== undefined)
    expect(pivots.map((t) => [at(t.colNames, t.entering!), at(t.priorities, t.enteringLevel!), at(t.colNames, at(t.basis, t.leaving!))])).toEqual([
      ['x1', 0, 'a1'],
      ['x2', 1, 'd1-'],
      ['d1+', 4, 'd3-'],
    ])
    const x = sol.x!
    expect(nums(x.slice(0, 2))).toEqual([5 / 2, 21 / 2])
    expect(sol.achievement).toEqual([q(0), q(0), q(0), q(11, 2)])
    const v = (name: string) => at(x, ex212.varNames.indexOf(name))
    expect(eqQ(v('d1+'), q(390))).toBe(true)
    expect(eqQ(v('d2-'), q(19, 2))).toBe(true)
    expect(eqQ(v('d4-'), q(11, 2))).toBe(true)
    expect(eqQ(v('d1-'), q(0))).toBe(true)
    expect(eqQ(v('d3+'), q(0))).toBe(true)
    // the ≥ system row needs an artificial, so P0 comes first
    expect(last.priorities).toEqual([0, 1, 2, 3, 4])
    expect(sign(at(last.zb, 0))).toBe(0)
  })

  it('Ex 2-12 first tableau: d⁻ of goal rows and the artificial of the system row are basic', () => {
    const t0 = at(solvePriorityLP(ex212).iterations, 0)
    expect(t0.colNames).toEqual(['x1', 'x2', 'd1-', 'd1+', 'd2-', 'd2+', 'd3-', 'd3+', 'd4-', 'd4+', 'e1', 'a1'])
    expect(t0.basis.map((j) => at(t0.colNames, j))).toEqual(['a1', 'd1-', 'd2-', 'd3-', 'd4-'])
    expect(nums(at(t0.cj, 0))).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1])
    expect(nums(t0.zb)).toEqual([140, 420, 0, 0, 16])
  })

  it('Ex 2-13 adds P5 x1 − x2 = 0 (both deviations unwanted)', () => {
    const sol = solvePriorityLP(ex213)
    expect(sol.status).toBe('optimal')
    checkLog(sol)
    const x = sol.x!
    expect(nums(x.slice(0, 2))).toEqual([5 / 2, 21 / 2])
    expect(eqQ(at(x, ex213.varNames.indexOf('d5-')), q(8))).toBe(true)
    expect(eqQ(at(x, ex213.varNames.indexOf('d5+')), q(0))).toBe(true)
    expect(sol.achievement).toEqual([q(0), q(0), q(0), q(11, 2), q(8)])
  })

  it('no artificial → no P0 level', () => {
    const sol = solvePriorityLP(gp(2, [[[1, 1], '<=', 10]], [{ coeffs: [1, 0], rhs: 4, level: 1, unwanted: ['-'] }]))
    expect(sol.status).toBe('optimal')
    const last = checkLog(sol)
    expect(last.priorities).toEqual([1])
    expect(at(sol.x!, 0)).toEqual(q(4))
    expect(sol.achievement).toEqual([q(0)])
  })

  it('infeasible system constraints: the P0 row stays positive', () => {
    const sol = solvePriorityLP(
      gp(1, [[[1], '>=', 5], [[1], '<=', 3]], [{ coeffs: [1], rhs: 10, level: 1, unwanted: ['-'] }]),
    )
    expect(sol.status).toBe('infeasible')
    expect(sol.x).toBeUndefined()
    expect(sol.achievement).toBeUndefined()
    const last = checkLog(sol)
    expect(sol.iterations.length).toBeGreaterThan(1) // phase 1 pivoted before giving up
    expect(at(last.priorities, 0)).toBe(0)
    expect(sign(at(last.zb, 0))).toBe(1)
  })

  it('an explicit initial basis on a ≤ row keeps the row an inequality (its slack is still added)', () => {
    // x3 ≤ 10 with x3 as the starting basic variable; P1 minimises x3 → x3 = 0
    const sol = solvePriorityLP({ rows: [{ coeffs: [q(1)], rel: '<=', rhs: q(10) }], varNames: ['x3'], levels: [[q(1)]], initialBasis: [0] })
    const t0 = at(sol.iterations, 0)
    expect(t0.colNames).toEqual(['x3', 's1'])
    expect(t0.basis).toEqual([0])
    expect(sol.status).toBe('optimal')
    checkLog(sol)
    expect(sol.x).toEqual([q(0)])
    expect(sol.achievement).toEqual([q(0)])
  })

  it('an explicit initial basis on a ≥ row keeps its surplus column', () => {
    const sol = solvePriorityLP({ rows: [{ coeffs: [q(1)], rel: '>=', rhs: q(4) }], varNames: ['x3'], levels: [[q(1)]], initialBasis: [0] })
    expect(at(sol.iterations, 0).colNames).toEqual(['x3', 'e1'])
    expect(sol.x).toEqual([q(4)])
    checkLog(sol)
  })

  it('rejects a level whose length differs from varNames', () => {
    expect(() => solvePriorityLP({ ...ex212, levels: [Qs([0, 0, 1])] })).toThrow(RangeError)
    // longer than varNames is not cut silently either
    const long = [...ex212.levels[0]!, q(1)]
    expect(() => solvePriorityLP({ ...ex212, levels: [long] })).toThrow(/level 1 has \d+ weights/)
  })

  it('rejects a row whose length differs from varNames', () => {
    const rows = [{ ...ex212.rows[0]!, coeffs: [...ex212.rows[0]!.coeffs, q(1)] }, ...ex212.rows.slice(1)]
    expect(() => solvePriorityLP({ ...ex212, rows })).toThrow(/row 1 has/)
  })

  it('honours an explicit initial basis', () => {
    const p = { ...ex212, initialBasis: [-1, 2, 4, 6, 8] }
    const t0 = at(solvePriorityLP(p).iterations, 0)
    expect(t0.basis.map((j) => at(t0.colNames, j))).toEqual(['a1', 'd1-', 'd2-', 'd3-', 'd4-'])
  })

  it('a goal row with a negative rhs is flipped, so its d⁺ starts in the basis', () => {
    const sol = solvePriorityLP(gp(1, [], [{ coeffs: [1], rhs: -2, level: 1, unwanted: ['+'] }]))
    const t0 = at(sol.iterations, 0)
    expect(t0.basis.map((j) => at(t0.colNames, j))).toEqual(['d1+'])
    expect(t0.priorities).toEqual([1])
    expect(sol.status).toBe('optimal')
    checkLog(sol)
    expect(sol.achievement).toEqual([q(2)])
  })

  it("Chvátal's cycling LP as a one-level goal model: Bland's rule takes over, labelled, and it terminates", () => {
    // min -10x1 + 57x2 + 9x3 + 24x4 over Chvátal's rows. The weights stay non-negative by a constant shift:
    // row 3 is x1 + t = 1 with t basic at weight 10, so the reduced costs of x1..x4 are the original (-10, 57, 9, 24).
    const sol = solvePriorityLP({
      rows: [
        { coeffs: Qs([0.5, -5.5, -2.5, 9, 0]), rel: '<=', rhs: q(0) },
        { coeffs: Qs([0.5, -1.5, -0.5, 1, 0]), rel: '<=', rhs: q(0) },
        { coeffs: Qs([1, 0, 0, 0, 1]), rel: '=', rhs: q(1) },
      ],
      varNames: ['x1', 'x2', 'x3', 'x4', 't'],
      levels: [Qs([0, 57, 9, 24, 10])],
      initialBasis: [-1, -1, 4],
    })
    expect(sol.status).toBe('optimal')
    const bland = sol.iterations.filter((t) => t.rule === 'bland')
    expect(bland.length).toBeGreaterThan(0)
    // labelled pivots only come after a basis has repeated; the first pivots are the plain rule
    expect(at(sol.iterations, 0).rule).toBeUndefined()
    const lastBland = sol.iterations.lastIndexOf(bland[bland.length - 1]!)
    for (const t of sol.iterations.slice(sol.iterations.indexOf(bland[0]!), lastBland + 1)) {
      if (t.entering !== undefined) expect(t.rule).toBe('bland')
    }
    checkLog(sol)
    // optimum x = (1, 0, 1, 0): level value = 57x2 + 9x3 + 24x4 + 10t = 9 (t = 1 - x1 = 0)
    expect(nums(sol.x!.slice(0, 4))).toEqual([1, 0, 1, 0])
    expect(sol.achievement).toEqual([q(9)])
  })
})
