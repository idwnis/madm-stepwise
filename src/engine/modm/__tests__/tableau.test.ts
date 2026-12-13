import { describe, expect, it } from 'vitest'
import { add, cmp, fromNumber, mul, q, sign, type Q } from '../rational'
import { addBM, bm, cmpBM, mulBMQ, subBM, type BM } from '../bigm'
import { solveLPLogged } from '../tableau'
import type { ArtificialMode, LP, LPSolution, Rel, Sense } from '../types'

const Qs = (xs: number[]): Q[] => xs.map((x) => fromNumber(x))
const lp = (sense: Sense, c: number[], rows: [number[], Rel, number][]): LP => ({
  sense,
  c: Qs(c),
  rows: rows.map(([coeffs, rel, rhs]) => ({ coeffs: Qs(coeffs), rel, rhs: fromNumber(rhs) })),
  varNames: c.map((_, i) => `x${i + 1}`),
})
const nums = (xs: Q[] | undefined) => xs?.map((x) => Number(x.n) / Number(x.d))
const eqQ = (a: Q, b: Q) => cmp(a, b) === 0
const eqBM = (a: BM, b: BM) => cmpBM(a, b) === 0
const modes: ArtificialMode[] = ['bigM', 'twoPhase']
/** Indexed access under noUncheckedIndexedAccess; fails loudly on a bad index. */
function at<T>(xs: readonly T[], i: number): T {
  const v = xs[i]
  if (v === undefined) throw new Error(`index ${i} out of range`)
  return v
}
const first = (sol: LPSolution) => at(sol.iterations, 0)

const senseOf = new WeakMap<LPSolution, Sense>()
/** Solves and remembers the sense, so `checkLog` can check the entering rule. */
function solve(model: LP, mode: ArtificialMode): LPSolution {
  const sol = solveLPLogged(model, mode)
  senseOf.set(sol, model.sense)
  return sol
}

/** Every snapshot is internally consistent, and the pivots chain from one to the next. */
function checkLog(sol: LPSolution) {
  const its = sol.iterations
  expect(its.length).toBeGreaterThan(0)
  for (const t of its) {
    const m = t.basis.length
    expect(t.b).toHaveLength(m)
    expect(t.body).toHaveLength(m)
    expect(t.cb).toHaveLength(m)
    for (let i = 0; i < m; i++) {
      const bi = at(t.basis, i)
      expect(at(t.body, i)).toHaveLength(t.colNames.length)
      expect(eqBM(at(t.cb, i), at(t.cj, bi))).toBe(true)
      expect(sign(at(t.b, i))).toBeGreaterThanOrEqual(0)
      // basic columns are unit vectors
      for (let k = 0; k < m; k++) expect(eqQ(at(at(t.body, k), bi), q(k === i ? 1 : 0))).toBe(true)
    }
    for (let j = 0; j < t.colNames.length; j++) {
      let z = bm(q(0))
      for (let i = 0; i < m; i++) z = addBM(z, mulBMQ(at(t.cb, i), at(at(t.body, i), j)))
      expect(eqBM(at(t.zj, j), z)).toBe(true)
      expect(eqBM(at(t.cjMinusZj, j), subBM(at(t.cj, j), z))).toBe(true)
    }
  }
  for (const t of its) {
    if (t.entering === undefined) {
      expect(t.rule).toBeUndefined()
      continue
    }
    // every pivot snapshot carries ratios, one per row
    expect(t.ratios).toHaveLength(t.basis.length)
    if (t.rule === 'driveOut') {
      expect(t.phase).toBe(1)
      // only the pivot row may carry a ratio, and only when its entry is positive (b / entry = 0)
      const positive = sign(at(at(t.body, t.leaving!), t.entering)) > 0
      t.ratios!.forEach((r, i) => (i === t.leaving && positive ? expect(r).not.toBeNull() : expect(r).toBeNull()))
    } else if (t.rule === 'bland') {
      // Bland: the lowest-index improving column, not the most improving one
      const sense = t.phase === 1 ? 'min' : senseOf.get(sol)
      const lowest = t.cjMinusZj.findIndex((d) => cmpBM(d, bm(q(0))) === (sense === 'max' ? 1 : -1))
      expect(lowest).toBeGreaterThanOrEqual(0)
      expect(t.entering).toBe(lowest)
    } else if (t.rule === undefined) {
      // unlabelled pivots follow the convention: most improving Cj − Zj, ties to the lowest column
      const sense = t.phase === 1 ? 'min' : senseOf.get(sol)
      let best = -1
      t.cjMinusZj.forEach((d, j) => {
        const better = cmpBM(d, best < 0 ? bm(q(0)) : at(t.cjMinusZj, best))
        if (better === (sense === 'max' ? 1 : -1)) best = j
      })
      expect(t.entering).toBe(best)
    }
  }
  for (let k = 1; k < its.length; k++) {
    const prev = at(its, k - 1)
    const cur = at(its, k)
    if (prev.entering !== undefined) {
      expect(prev.leaving).toBeDefined()
      expect(cur.phase).toBe(prev.phase)
      expect(cur.colNames).toEqual(prev.colNames)
      const expected = [...prev.basis]
      expected[prev.leaving!] = prev.entering
      expect(cur.basis).toEqual(expected)
    } else {
      // only the end of phase 1 has no pivot and a successor
      expect(prev.phase).toBe(1)
      expect(cur.phase).toBe(2)
      const prevNames = prev.basis.map((j) => at(prev.colNames, j))
      for (const j of cur.basis) expect(prevNames).toContain(at(cur.colNames, j))
    }
  }
  return at(its, its.length - 1)
}

const ex22 = lp('max', [10, 5], [
  [[3, 2], '>=', 18],
  [[1, 1], '<=', 10],
  [[2, 3], '<=', 20],
  [[1, 0], '<=', 7],
])

describe('solveLPLogged', () => {
  for (const mode of modes) {
    it(`Ex 2-2 reduced LP (${mode})`, () => {
      const sol = solve(ex22, mode)
      expect(sol.status).toBe('optimal')
      expect(nums(sol.x)).toEqual([7, 2])
      expect(eqQ(sol.value!, q(80))).toBe(true)
      const last = checkLog(sol)
      expect(last.entering).toBeUndefined()
      if (mode === 'twoPhase') {
        expect(first(sol).phase).toBe(1)
        expect(last.phase).toBe(2)
        expect(last.colNames.some((n) => n.startsWith('a'))).toBe(false)
      }
    })
  }

  it('Big-M first tableau has an artificial in the basis with Cj = −M', () => {
    const t0 = first(solve(ex22, 'bigM'))
    expect(t0.phase).toBeUndefined()
    expect(t0.colNames).toEqual(['x1', 'x2', 'e1', 's2', 's3', 's4', 'a1'])
    const art = t0.basis.find((j) => at(t0.colNames, j).startsWith('a'))
    expect(art).toBeDefined()
    expect(eqBM(at(t0.cj, art!), bm(q(0), q(-1)))).toBe(true)
    // max: most positive Cj − Zj enters (x1: 10 + 3M)
    expect(t0.entering).toBe(0)
  })

  for (const mode of modes) {
    it(`Ex 2-4 first stage (${mode})`, () => {
      const sol = solve(
        lp('max', [6, 3], [
          [[1, 1], '<=', 1000],
          [[1, 0], '<=', 700],
          [[0, 1], '<=', 700],
          [[1, 0], '>=', 200],
          [[0, 1], '>=', 200],
        ]),
        mode,
      )
      expect(sol.status).toBe('optimal')
      expect(nums(sol.x)).toEqual([700, 300])
      expect(eqQ(sol.value!, q(5100))).toBe(true)
      checkLog(sol)
    })
  }

  it('infeasible system (Big-M): artificial stays basic at a positive level', () => {
    const sol = solve(lp('max', [1], [[[1], '>=', 5], [[1], '<=', 3]]), 'bigM')
    expect(sol.status).toBe('infeasible')
    expect(sol.x).toBeUndefined()
    const last = checkLog(sol)
    expect(last.entering).toBeUndefined()
    expect(last.basis.some((j, i) => at(last.colNames, j).startsWith('a') && sign(at(last.b, i)) > 0)).toBe(true)
  })

  it('infeasible system (two-phase): phase-1 optimum is positive', () => {
    const sol = solve(lp('max', [1], [[[1], '>=', 5], [[1], '<=', 3]]), 'twoPhase')
    expect(sol.status).toBe('infeasible')
    const last = checkLog(sol)
    expect(last.phase).toBe(1)
    expect(last.entering).toBeUndefined()
    let w = q(0)
    for (let i = 0; i < last.basis.length; i++) w = add(w, mul(at(last.cb, i).a, at(last.b, i)))
    expect(sign(w)).toBe(1)
  })

  for (const mode of modes) {
    it(`infeasible system with an unbounded direction is infeasible, not unbounded (${mode})`, () => {
      const sol = solve(lp('max', [1, 1], [[[1, 0], '>=', 5], [[1, 0], '<=', 3]]), mode)
      expect(sol.status).toBe('infeasible')
      checkLog(sol)
    })
  }

  for (const mode of modes) {
    it(`unbounded objective (${mode})`, () => {
      const sol = solve(lp('max', [1, 0], [[[1, -1], '<=', 1]]), mode)
      expect(sol.status).toBe('unbounded')
      expect(sol.x).toBeUndefined()
      const last = checkLog(sol)
      expect(last.entering).toBe(1)
      expect(last.leaving).toBeUndefined()
      expect(last.ratios).toBeDefined()
      expect(last.ratios!.every((r) => r === null)).toBe(true)
    })
  }

  it("Chvátal's cycling example terminates", () => {
    const sol = solve(
      lp('max', [10, -57, -9, -24], [
        [[0.5, -5.5, -2.5, 9], '<=', 0],
        [[0.5, -1.5, -0.5, 1], '<=', 0],
        [[1, 0, 0, 0], '<=', 1],
      ]),
      'bigM',
    )
    expect(sol.status).toBe('optimal')
    expect(eqQ(sol.value!, q(1))).toBe(true)
    expect(nums(sol.x)).toEqual([1, 0, 1, 0])
    checkLog(sol)
    // it cycles under the convention, so Bland's rule takes over, labelled
    expect(sol.iterations.some((t) => t.rule === 'bland')).toBe(true)
  })

  it('non-cycling problems keep the convention (no labelled rule)', () => {
    for (const mode of modes) expect(solve(ex22, mode).iterations.every((t) => t.rule === undefined)).toBe(true)
  })

  it('two-phase drives a zero-level artificial out, labelled', () => {
    const sol = solve(lp('max', [1, 2, 0], [[[1, 1, 0], '=', 1], [[1, 1, -1], '=', 1]]), 'twoPhase')
    expect(sol.status).toBe('optimal')
    expect(nums(sol.x)).toEqual([0, 1, 0])
    expect(eqQ(sol.value!, q(2))).toBe(true)
    checkLog(sol)
    const drive = sol.iterations.filter((t) => t.rule === 'driveOut')
    expect(drive).toHaveLength(1)
    const t = at(drive, 0)
    expect(at(t.colNames, t.basis[t.leaving!]!)).toMatch(/^a/)
    expect(at(t.colNames, t.entering!)).toBe('x3')
  })

  it('reports alternative optima', () => {
    const sol = solve(lp('max', [1, 1], [[[1, 1], '<=', 4]]), 'bigM')
    expect(sol.status).toBe('optimal')
    expect(eqQ(sol.value!, q(4))).toBe(true)
    expect(sol.alternativeOptima).toBe(true)
    expect(solve(ex22, 'bigM').alternativeOptima).toBe(false)
  })

  for (const mode of modes) {
    it(`flips a row with negative rhs before the first tableau (${mode})`, () => {
      const sol = solve(lp('min', [1, 1], [[[-1, -1], '<=', -2]]), mode)
      const t0 = first(sol)
      expect(t0.colNames).toEqual(['x1', 'x2', 'e1', 'a1'])
      expect(nums(at(t0.body, 0))).toEqual([1, 1, -1, 1])
      expect(eqQ(at(t0.b, 0), q(2))).toBe(true)
      expect(sol.status).toBe('optimal')
      expect(eqQ(sol.value!, q(2))).toBe(true)
      checkLog(sol)
      if (mode === 'bigM') expect(eqBM(at(t0.cj, 3), bm(q(0), q(1)))).toBe(true) // min: +M
    })
  }

  it('equality rows and a redundant row in two-phase', () => {
    // x1 + x2 = 4 twice (second redundant); min x1 + 2x2 → x = (4, 0), value 4
    for (const mode of modes) {
      const sol = solve(lp('min', [1, 2], [[[1, 1], '=', 4], [[2, 2], '=', 8]]), mode)
      expect(sol.status).toBe('optimal')
      expect(nums(sol.x)).toEqual([4, 0])
      expect(eqQ(sol.value!, q(4))).toBe(true)
      const last = checkLog(sol)
      if (mode === 'twoPhase') {
        expect(last.basis).toHaveLength(1) // redundant row dropped after phase 1
        expect(last.colNames.some((n) => n.startsWith('a'))).toBe(false)
      }
    }
  })
})

describe('tableau notes and edge cases', () => {
  const noteKeys = (t: { notes?: { key: string }[] }) => (t.notes ?? []).map((n) => n.key)

  it('two-phase names a dropped redundant row in a note on that snapshot', () => {
    const sol = solve(lp('min', [1, 2], [[[1, 1], '=', 4], [[2, 2], '=', 8]]), 'twoPhase')
    const noted = sol.iterations.filter((t) => noteKeys(t).includes('modm.note.redundantRow'))
    expect(noted).toHaveLength(1)
    expect(at(noted, 0).notes).toContainEqual({ key: 'modm.note.redundantRow', params: { row: 2 } })
    expect(at(noted, 0).phase).toBe(1)
  })

  it('Big-M infeasible with a ray: the last snapshot says why it is not unbounded', () => {
    const sol = solve(lp('max', [1, 1], [[[1, 0], '>=', 5], [[1, 0], '<=', 3]]), 'bigM')
    expect(sol.status).toBe('infeasible')
    const last = at(sol.iterations, sol.iterations.length - 1)
    expect(last.entering).toBeDefined()
    expect(noteKeys(last)).toContain('modm.note.infeasibleNotUnbounded')
    // a plain unbounded LP has no such note
    const unb = solve(lp('max', [1, 0], [[[1, -1], '<=', 1]]), 'bigM')
    expect(unb.iterations.every((t) => !noteKeys(t).includes('modm.note.infeasibleNotUnbounded'))).toBe(true)
  })

  it('drive-out on a negative entry records no ratio', () => {
    const sol = solve(lp('max', [1, 2, 0], [[[1, 1, 0], '=', 1], [[1, 1, -1], '=', 1]]), 'twoPhase')
    const t = at(sol.iterations.filter((s) => s.rule === 'driveOut'), 0)
    expect(sign(at(at(t.body, t.leaving!), t.entering!))).toBe(-1)
    expect(t.ratios!.every((r) => r === null)).toBe(true)
  })

  it('a row with the wrong number of coefficients throws a clear error', () => {
    expect(() => solveLPLogged(lp('max', [1, 1], [[[1, 1, 1], '<=', 4]]), 'bigM')).toThrow(/row 1/)
  })

  it('alternative optima: not for a degenerate zero reduced cost, yes along a ray', () => {
    // x2 ≤ 0: x2 has Cj − Zj = 0 but entering it is a zero step (same point)
    expect(solve(lp('max', [1, 0], [[[1, 0], '<=', 1], [[0, 1], '<=', 0]]), 'bigM').alternativeOptima).toBe(false)
    // x2 has no row: every (1, t) is optimal
    expect(solve(lp('max', [1, 0], [[[1, 0], '<=', 1]]), 'bigM').alternativeOptima).toBe(true)
  })
})
