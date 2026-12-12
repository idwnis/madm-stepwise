import { describe, expect, it } from 'vitest'
import { fromNumber, q } from '../rational'
import { cornerTable, feasiblePolygon, goalRegions, regionPlot } from '../geometry2d'
import { solveModm } from '../index'
import { ex2_1a, ex2_1b, ex2_12 } from '../__fixtures__/ch2'
import type { ModmModel, ModmOptions } from '../types'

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
