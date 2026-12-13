import { describe, expect, it } from 'vitest'
import { cmp, fromNumber, q, toNumber, type Q } from '../rational'
import { solveModm } from '../index'
import { solveQP } from '../qp'
import { ex2_5 } from '../__fixtures__/ch2'
import type { LinRow, ModmOptions, ModmResult } from '../types'
import type { Outcome } from '../../core/types'

const precise: ModmOptions = { rounding: { mode: 'precise' }, artificial: 'bigM' }
const eqQ = (a: Q, b: Q) => cmp(a, b) === 0
const qs = (...xs: number[]) => xs.map(fromNumber)
function value(o: Outcome<ModmResult>): ModmResult {
  if (!o.ok) throw new Error(`expected ok, got ${JSON.stringify(o.issues)}`)
  return o.value
}

// min (x − 1)² + (y − 2)² = ½ xᵀ(2I)x − 2x − 4y + 5
const H = [
  [2, 0],
  [0, 2],
]
const c = [-2, -4]

describe('solveQP (active set)', () => {
  it('constraint active: x + y ≤ 2 → (0.5, 1.5)', () => {
    const rows: LinRow[] = [{ coeffs: qs(1, 1), rel: '<=', rhs: q(2) }]
    const r = solveQP(H, c, rows)
    expect(r.x).toEqual([0.5, 1.5])
    expect(r.value).toBeCloseTo(-4.5, 12)
    expect(r.steps.length).toBeGreaterThan(0)
    const last = r.steps[r.steps.length - 1]!
    expect(last.active).toEqual([0])
    expect(last.multipliers[0]).toBeCloseTo(1, 12)
  })
  it('interior optimum: x + y ≤ 10 → (1, 2)', () => {
    const r = solveQP(H, c, [{ coeffs: qs(1, 1), rel: '<=', rhs: q(10) }])
    expect(r.x).toEqual([1, 2])
    expect(r.steps[r.steps.length - 1]!.active).toEqual([])
  })
  it('bounds x ≥ 0 are respected: min (x + 1)² + (y − 2)² → (0, 2)', () => {
    const r = solveQP(H, [2, -4], [{ coeffs: qs(1, 1), rel: '<=', rhs: q(10) }])
    expect(r.x).toEqual([0, 2])
  })
  it('equality row: x + y = 1 → (0, 1)', () => {
    const r = solveQP(H, c, [{ coeffs: qs(1, 1), rel: '=', rhs: q(1) }])
    expect(r.x).toEqual([0, 1])
  })
  it('singular H (linear direction) is handled: min (x + y − 3)², x ≤ 1, y ≤ 1 → x + y = 2', () => {
    const r = solveQP([[2, 2], [2, 2]], [-6, -6], [{ coeffs: qs(1, 0), rel: '<=', rhs: q(1) }, { coeffs: qs(0, 1), rel: '<=', rhs: q(1) }])
    expect(r.x[0]! + r.x[1]!).toBeCloseTo(2, 12)
  })
})

describe('unbounded QP', () => {
  const rows = (rs: [number[], LinRow['rel'], number][]): LinRow[] => rs.map(([co, rel, rhs]) => ({ coeffs: qs(...co), rel, rhs: fromNumber(rhs) }))
  it('a linear objective that improves along x₁ without limit', () => {
    const r = solveQP([[0, 0], [0, 0]], [-1, 0], [])
    expect(r.status).toBe('unbounded')
    expect(r.x).toEqual([])
    expect(r.steps.length).toBeGreaterThan(0)
  })
  it('convex in x₂ but still unbounded along x₁ (x₂ ≤ 3 does not stop it)', () => {
    // min (x₂ − 1)² − x₁ = ½·2·x₂² − 2x₂ − x₁ + 1
    const r = solveQP([[0, 0], [0, 2]], [-1, -2], rows([[[0, 1], '<=', 3]]))
    expect(r.status).toBe('unbounded')
  })
  it('the same objective with x₁ ≤ 4 is bounded: (4, 1)', () => {
    const r = solveQP([[0, 0], [0, 2]], [-1, -2], rows([[[1, 0], '<=', 4], [[0, 1], '<=', 3]]))
    expect(r.status).toBe('optimal')
    expect(r.x).toEqual([4, 1])
  })
})

describe('global criterion p = 2 (Ex 2-5)', () => {
  it('x ≈ (230.7, 38.6), f1 ≈ 1038600, active-set step is not a simplex table', () => {
    const o = solveModm(ex2_5.model, { id: 'globalCriterion', p: 2 }, precise)
    const r = value(o)
    const p2 = ex2_5.result.p2 as { x: number[]; f1: number }
    expect(Math.abs(toNumber(r.x[0]!) - p2.x[0]!)).toBeLessThan(0.05)
    // exact optimum: x1 = 111875000/485000 ≈ 230.670, x2 = 500 − 2x1 ≈ 38.660; the book
    // rounds x1 to 230.7 first and prints x2 = 500 − 461.4 = 38.6, hence the wider tolerance
    expect(Math.abs(toNumber(r.x[1]!) - p2.x[1]!)).toBeLessThan(0.1)
    expect(eqQ(r.x[0]!, q(111875000, 485000))).toBe(true)
    expect(Math.abs(toNumber(r.objectives[0]!) - p2.f1)).toBeLessThan(300)
    const qp = o.steps.find((s) => s.explanation.key === 'modm.qp.notSimplex')
    expect(qp).toBeDefined()
    expect(qp!.tables?.[0]?.values.length).toBeGreaterThan(0)
    // bound constraints are named with subscripts, like every other variable label
    const sets = qp!.tables![0]!.values.map((row) => String(row[row.length - 2]))
    expect(sets.some((t) => /x[₁₂] ≥ 0/.test(t))).toBe(true)
    expect(sets.some((t) => /x\d ≥ 0/.test(t))).toBe(false)
    expect(o.steps[o.steps.length - 1]!.titleKey).toBe('modm.step.result')
    expect(o.steps.some((s) => s.plot)).toBe(true)
  })
  it('f* = 0 → modm.zeroIdeal', () => {
    const m = { ...ex2_5.model, objectives: [ex2_5.model.objectives[0]!, { name: 'low', sense: 'min' as const, coeffs: qs(1, 0) }] }
    const o = solveModm(m, { id: 'globalCriterion', p: 2 }, precise)
    expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.zeroIdeal' }))
  })
})

describe('active set at degenerate points', () => {
  const rows = (rs: [number[], LinRow['rel'], number][]): LinRow[] => rs.map(([co, rel, rhs]) => ({ coeffs: qs(...co), rel, rhs: fromNumber(rhs) }))
  it('many constraints active at the optimum: min (x − 1)² + (y − 1)² → (1, 1)', () => {
    const r = solveQP([[2, 0], [0, 2]], [-2, -2], rows([[[1, 1], '<=', 2], [[1, 0], '<=', 1], [[0, 1], '<=', 1], [[2, 1], '<=', 3], [[1, 2], '<=', 3]]))
    expect(r.status).toBe('optimal')
    expect(r.x).toEqual([1, 1])
  })
  it('a degenerate start vertex with a linear objective (H = 0) does not loop', () => {
    // vertex (0, 0) has x ≥ 0, y ≥ 0 and two rows through it active
    const r = solveQP([[0, 0], [0, 0]], [-1, -1], rows([[[1, -1], '<=', 0], [[-1, 1], '<=', 0], [[1, 1], '<=', 4], [[1, 0], '<=', 3]]))
    expect(r.status).toBe('optimal')
    expect(r.value).toBe(-4)
  })
})
