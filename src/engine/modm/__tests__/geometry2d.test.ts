import { describe, expect, it } from 'vitest'
import { fromNumber, q } from '../rational'
import { cornerName, cornerTable, exactCorner, feasiblePolygon, goalRegions, pointStatus, regionPlot } from '../geometry2d'
import * as ch2 from '../__fixtures__/ch2'
import { solveModm } from '../index'
import { ex2_1a, ex2_1b, ex2_12 } from '../__fixtures__/ch2'
import type { Goal, ModmModel, ModmOptions } from '../types'

const precise: ModmOptions = { rounding: { mode: 'precise' }, artificial: 'bigM' }
const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9))

describe('feasiblePolygon', () => {
  it('is empty for an infeasible system', () => {
    const rows = [
      { coeffs: [q(1), q(0)], rel: '>=' as const, rhs: q(5) },
      { coeffs: [q(1), q(0)], rel: '<=' as const, rhs: q(3) },
    ]
    expect(feasiblePolygon(rows)).toEqual([])
  })
})

describe('cornerTable', () => {
  it('Ex 2-1(a): A(3,3) B(0,3) C(0,0) D(3,0) with dominance', () => {
    const c = cornerTable(ex2_1a.model)
    expect(c.map((k) => k.name)).toEqual(['A', 'B', 'C', 'D'])
    close(c[0]!.x, [3, 3])
    close(c[1]!.x, [0, 3])
    close(c[2]!.x, [0, 0])
    close(c[3]!.x, [3, 0])
    close(c[0]!.f, [6, 0])
    close(c[1]!.f, [3, 3])
    close(c[2]!.f, [0, 0])
    close(c[3]!.f, [3, -3])
    expect(c.map((k) => k.status)).toEqual(['nondominated', 'nondominated', 'dominated', 'dominated'])
  })

  it('Ex 2-1(b): B(0,3) is optimal', () => {
    const c = cornerTable(ex2_1b.model)
    const b = c.find((k) => k.name === 'B')!
    close(b.x, [0, 3])
    expect(b.status).toBe('optimal')
    expect(c.filter((k) => k.status === 'optimal')).toHaveLength(1)
  })
})

describe('goalRegions (Ex 2-12, Fig 2-3)', () => {
  const regions = goalRegions(ex2_12.model)
  it('has level 0 (system) to level 4', () => {
    expect(regions.map((r) => r.level)).toEqual([0, 1, 2, 3, 4])
  })
  it('level 3 is a quadrilateral with A(2.5, 10.5) that meets goals 1-3', () => {
    const p = regions.find((r) => r.level === 3)!.points
    expect(p).toHaveLength(4)
    expect(p.some(([x, y]) => Math.abs(x - 2.5) < 1e-9 && Math.abs(y - 10.5) < 1e-9)).toBe(true)
    for (const [x, y] of p) {
      expect(30 * x + 70 * y).toBeGreaterThanOrEqual(420 - 1e-9)
      expect(x).toBeLessThanOrEqual(12 + 1e-9)
      expect(300 * x + 500 * y).toBeLessThanOrEqual(6000 + 1e-9)
    }
  })
  it('level 4 is empty', () => {
    expect(regions.find((r) => r.level === 4)!.points).toEqual([])
  })
})

describe('equality rows with large coefficients', () => {
  const base: ModmModel = { varNames: ['x1', 'x2'], integer: [false, false], objectives: [], system: [], goals: [] }
  it('an = system row gives a non-empty segment with the right endpoints', () => {
    const rows = [
      { coeffs: [q(300), q(500)], rel: '=' as const, rhs: q(6000) },
      { coeffs: [q(1), q(0)], rel: '<=' as const, rhs: q(12) },
    ]
    const p = feasiblePolygon(rows)
    expect(p).toHaveLength(2)
    const has = (x: number, y: number) => p.some(([a, b]) => Math.abs(a - x) < 1e-6 && Math.abs(b - y) < 1e-6)
    expect(has(0, 12)).toBe(true)
    expect(has(12, 4.8)).toBe(true)
  })
  it('an = goal keeps a non-empty region', () => {
    const m: ModmModel = {
      ...base,
      system: [{ coeffs: [q(1), q(0)], rel: '<=', rhs: q(12) }],
      goals: [{ name: 'g', coeffs: [q(300), q(500)], rel: '=', target: q(6000), unwanted: { minus: true, plus: true }, priority: 1, weightMinus: q(1), weightPlus: q(1) }],
    }
    const r = goalRegions(m)
    expect(r[1]!.points.length).toBeGreaterThanOrEqual(2)
  })
})

describe('corners of an unbounded region', () => {
  it('labels none optimal when a Max objective improves without limit', () => {
    const m: ModmModel = {
      varNames: ['x1', 'x2'],
      integer: [false, false],
      objectives: [{ name: 'f', sense: 'max', coeffs: [q(1), q(1)] }],
      system: [{ coeffs: [q(1), q(1)], rel: '>=', rhs: q(2) }],
      goals: [],
    }
    const c = cornerTable(m)
    expect(c.length).toBeGreaterThan(0)
    expect(c.some((k) => k.status === 'optimal')).toBe(false)
  })
  it('marks every corner dominated when a combination of rays dominates (conflicting objectives)', () => {
    const m: ModmModel = {
      varNames: ['x1', 'x2'],
      integer: [false, false],
      objectives: [
        { name: 'f1', sense: 'max', coeffs: [q(2), q(-1)] },
        { name: 'f2', sense: 'max', coeffs: [q(-1), q(2)] },
      ],
      system: [{ coeffs: [q(1), q(1)], rel: '>=', rhs: q(2) }],
      goals: [],
    }
    const c = cornerTable(m)
    expect(c.length).toBeGreaterThan(0)
    expect(c.every((k) => k.status === 'dominated')).toBe(true)
  })
  it('marks a corner dominated by another corner plus a ray', () => {
    // x1 + x2 >= 2, x1 <= 3 ; max x2 (up to infinity along x2) and max -x1:
    // corner (3,0) is dominated by (2,0)+ray, corner (0,2) is nondominated
    const m: ModmModel = {
      varNames: ['x1', 'x2'],
      integer: [false, false],
      objectives: [
        { name: 'f1', sense: 'max', coeffs: [q(0), q(1)] },
        { name: 'f2', sense: 'max', coeffs: [q(-1), q(0)] },
      ],
      system: [{ coeffs: [q(1), q(1)], rel: '>=', rhs: q(2) }, { coeffs: [q(1), q(0)], rel: '<=', rhs: q(3) }],
      goals: [],
    }
    const byX = (x: number, y: number) => cornerTable(m).find((k) => Math.abs(k.x[0] - x) < 1e-6 && Math.abs(k.x[1] - y) < 1e-6)!
    expect(byX(3, 0).status).toBe('dominated')
    expect(byX(2, 0).status).toBe('dominated')
    expect(byX(0, 2).status).toBe('dominated')
  })
  it('still finds the optimum when no ray improves', () => {
    const m: ModmModel = {
      varNames: ['x1', 'x2'],
      integer: [false, false],
      objectives: [{ name: 'f', sense: 'min', coeffs: [q(1), q(1)] }],
      system: [{ coeffs: [q(1), q(1)], rel: '>=', rhs: q(2) }],
      goals: [],
    }
    expect(cornerTable(m).some((k) => k.status === 'optimal')).toBe(true)
  })
})

describe('regionPlot', () => {
  it('clips an unbounded region to the box and flags it', () => {
    const m: ModmModel = {
      varNames: ['x1', 'x2'],
      integer: [false, false],
      objectives: [{ name: 'f', sense: 'min', coeffs: [fromNumber(1), fromNumber(1)] }],
      system: [{ coeffs: [q(1), q(1)], rel: '>=', rhs: q(2) }],
      goals: [],
    }
    const p = regionPlot(m)
    expect(p.clipped).toBe(true)
    for (const [x, y] of p.polygons[0]!.points) {
      expect(x).toBeLessThanOrEqual(p.box.xMax + 1e-9)
      expect(y).toBeLessThanOrEqual(p.box.yMax + 1e-9)
    }
    expect(regionPlot(ex2_1a.model).clipped).toBeUndefined()
  })

  it('goal plot carries goal lines with arrows and chosen = (2.5, 10.5)', () => {
    const out = solveModm(ex2_12.model, { id: 'goal', mode: 'priorityTableau' }, precise)
    expect(out.ok).toBe(true)
    const plot = out.steps.find((s) => s.plot)!.plot!
    expect(plot.lines.filter((l) => l.kind === 'goal')).toHaveLength(4)
    expect(plot.lines.find((l) => l.label === 'profit')!.arrows).toBeTruthy()
    close(plot.chosen!, [2.5, 10.5])
    expect(plot.polygons.map((p) => p.level)).toEqual([0, 1, 2, 3, 4])
    expect(out.steps[out.steps.length - 1]!.titleKey).toBe('modm.step.result')
  })

  it('sequential goal mode (B) and mode both plot the same regions and chosen point as mode A', () => {
    const plotOf = (mode: 'priorityTableau' | 'sequential' | 'both') => {
      const out = solveModm(ex2_12.model, { id: 'goal', mode }, precise)
      expect(out.ok).toBe(true)
      const steps = out.steps.filter((s) => s.plot)
      expect(steps, mode).toHaveLength(1)
      return steps[0]!.plot!
    }
    const a = plotOf('priorityTableau')
    for (const mode of ['sequential', 'both'] as const) {
      const p = plotOf(mode)
      close(p.chosen!, [2.5, 10.5])
      expect(p.polygons.map((r) => r.level), mode).toEqual([0, 1, 2, 3, 4])
      expect(p.polygons.map((r) => r.points.length), mode).toEqual(a.polygons.map((r) => r.points.length))
      expect(p.lines.filter((l) => l.kind === 'goal'), mode).toHaveLength(4)
      expect(p.box).toEqual(a.box)
    }
  })

  it('a line with a = b = 0 (zero-coefficient goal or row) gives finite data and cuts nothing it should not', () => {
    const m: ModmModel = {
      varNames: ['x1', 'x2'],
      integer: [false, false],
      objectives: [],
      system: [{ coeffs: [q(1), q(1)], rel: '<=', rhs: q(8) }, { coeffs: [q(0), q(0)], rel: '<=', rhs: q(5), label: 'void' }],
      goals: [
        // 0 ≥ 5 is never true: this level keeps no region
        { name: 'never', coeffs: [q(0), q(0)], rel: '>=', target: q(5), unwanted: { minus: true, plus: false }, priority: 1, weightMinus: q(1), weightPlus: q(1) },
        // 0 ≤ 3 is always true: this level keeps the region of the one before
        { name: 'always', coeffs: [q(0), q(0)], rel: '<=', target: q(3), unwanted: { minus: false, plus: true }, priority: 2, weightMinus: q(1), weightPlus: q(1) },
      ],
    }
    const plot = regionPlot(m)
    for (const l of plot.lines) expect([l.a, l.b, l.c].every(Number.isFinite), l.label).toBe(true)
    for (const l of plot.lines.filter((x) => x.kind === 'goal')) {
      expect(l.arrows!.minus.every(Number.isFinite)).toBe(true)
      expect(l.arrows!.plus.every(Number.isFinite)).toBe(true)
    }
    expect(Number.isFinite(plot.box.xMax) && Number.isFinite(plot.box.yMax)).toBe(true)
    const [sys, never, always] = plot.polygons
    expect(sys!.points.length).toBe(3) // the triangle x1 + x2 ≤ 8, the 0 ≤ 5 row does not cut it
    expect(never!.points).toEqual([])
    expect(always!.points.length).toBe(3)
    // the engine still solves it: goal 1 can never be met, d1⁻ = 5
    const out = solveModm(m, { id: 'goal', mode: 'both' }, precise)
    expect(out.ok).toBe(true)
  })

  it('classic methods emit a plot step with chosen = x', () => {
    const out = solveModm(ex2_1b.model, { id: 'weighting', weights: [fromNumber(0.5), fromNumber(0.5)], normalize: false }, precise)
    expect(out.ok).toBe(true)
    const plot = out.steps.find((s) => s.plot)!.plot!
    close(plot.chosen!, [0, 3])
    expect(plot.corners).toHaveLength(4)
  })

  it('no plot step for three variables', () => {
    const m: ModmModel = {
      varNames: ['x1', 'x2', 'x3'],
      integer: [false, false, false],
      objectives: [{ name: 'f', sense: 'max', coeffs: [q(1), q(1), q(1)] }],
      system: [{ coeffs: [q(1), q(1), q(1)], rel: '<=', rhs: q(3) }],
      goals: [],
    }
    const out = solveModm(m, { id: 'weighting', weights: [q(1)], normalize: false }, precise)
    expect(out.steps.some((s) => s.plot)).toBe(false)
  })
})

describe('pointStatus (a clicked point, Ex 2-1)', () => {
  const m = ex2_1a.model
  it('F(3, 2) is feasible but dominated: f = (5, −1)', () => {
    expect(pointStatus(m, [3, 2])).toEqual({ f: [5, -1], status: 'dominated' })
  })
  it('E(1, 3) lies on the non-dominated edge: f = (4, 2)', () => {
    expect(pointStatus(m, [1, 3])).toEqual({ f: [4, 2], status: 'nondominated' })
  })
  it('a point outside the region', () => {
    expect(pointStatus(m, [4, 1]).status).toBe('outside')
  })
  it('Ex 2-1(b): B(0, 3) attains both optima', () => {
    expect(pointStatus(ex2_1b.model, [0, 3])).toEqual({ f: [3, 3], status: 'optimal' })
  })
})

describe('pointStatus at every corner of every 2-variable fixture', () => {
  const models = Object.entries(ch2).flatMap(([name, f]) => {
    const m = (f as { model?: ModmModel }).model
    return m && m.varNames.length === 2 && m.objectives.length > 0 ? [[name, m] as const] : []
  })
  it('there are fixtures to check', () => expect(models.length).toBeGreaterThan(3))
  for (const [name, m] of models) {
    it(`${name}: the exact corner gets the plot's status`, () => {
      for (const c of cornerTable(m)) expect(pointStatus(m, exactCorner(m, c.x)).status, `${name} ${c.name}`).toBe(c.status)
    })
  }
})

describe('plot details', () => {
  const two = (system: ModmModel['system'], goals: Goal[] = []): ModmModel => ({ varNames: ['x1', 'x2'], integer: [false, false], objectives: [{ name: 'f', sense: 'max', coeffs: [q(1), q(1)] }], system, goals })
  const goal = (coeffs: number[], rel: Goal['rel'], target: number, unwanted: Goal['unwanted']): Goal => ({ name: 'g', coeffs: coeffs.map(fromNumber), rel, target: fromNumber(target), unwanted, priority: 1, weightMinus: q(1), weightPlus: q(1) })

  it('the plot step notes that dominance is judged at the corner points (not in goal plots)', () => {
    const w = solveModm(ex2_1b.model, { id: 'weighting', weights: [fromNumber(0.5), fromNumber(0.5)], normalize: false }, precise)
    expect(w.steps.find((s) => s.plot)!.notes).toContainEqual({ key: 'modm.note.cornerDominance' })
    const g = solveModm(ex2_12.model, { id: 'goal', mode: 'priorityTableau' }, precise)
    expect(g.steps.find((s) => s.plot)!.notes ?? []).not.toContainEqual({ key: 'modm.note.cornerDominance' })
  })

  it('exactCorner: the active-row tolerance scales with the row (large coefficients, rhs 0)', () => {
    // a·x1 − b·x2 ≤ 0 and x1 + x2 ≤ 1 meet at (b, a) / (a + b); the float residual on the first row is ~6e-5
    const a = 1_000_000_007_919n
    const b = 10n ** 12n
    const m = two([{ coeffs: [q(a), q(-b)], rel: '<=', rhs: q(0) }, { coeffs: [q(1), q(1)], rel: '<=', rhs: q(1) }])
    const [x, y] = exactCorner(m, [Number(b) / Number(a + b), Number(a) / Number(a + b)])
    expect(x).toEqual(q(b, a + b))
    expect(y).toEqual(q(a, a + b))
  })

  it('the box holds the bounded corners of goal regions', () => {
    // system x2 − x1 ≤ 1 (open), goal x2 ≥ 10: the goal region starts at (9, 10), far beyond every intercept
    const m = two([{ coeffs: [q(-1), q(1)], rel: '<=', rhs: q(1) }], [goal([0, 1], '>=', 10, { minus: true, plus: false })])
    const p = regionPlot(m)
    expect(p.box.xMax).toBeGreaterThanOrEqual(9)
    expect(p.box.yMax).toBeGreaterThanOrEqual(10)
    expect(p.polygons.find((x) => x.level === 1)!.points.length).toBeGreaterThan(2)
  })

  it('a goal with no unwanted deviation does not cut the region (both sides are acceptable)', () => {
    const m = two([{ coeffs: [q(1), q(1)], rel: '<=', rhs: q(4) }], [goal([1, 0], '=', 1, { minus: false, plus: false })])
    const [level0, level1] = goalRegions(m)
    expect(level1!.points).toEqual(level0!.points)
  })

  it('corner names go A … Z, then AA, AB, …', () => {
    expect([0, 25, 26, 27, 51, 52, 701, 702].map(cornerName)).toEqual(['A', 'Z', 'AA', 'AB', 'AZ', 'BA', 'ZZ', 'AAA'])
  })
})
