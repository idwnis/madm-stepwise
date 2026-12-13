import { describe, expect, it } from 'vitest'
import { cmp, fromNumber, q, toNumber, type Q } from '../rational'
import { solveModm } from '../index'
import { ex2_2, ex2_3, ex2_4, ex2_5 } from '../__fixtures__/ch2'
import type { ModmMethod, ModmModel, ModmOptions, ModmResult } from '../types'
import type { Outcome, Step } from '../../core/types'

const precise: ModmOptions = { rounding: { mode: 'precise' }, artificial: 'bigM' }
const book: ModmOptions = { rounding: { mode: 'rounded', decimals: 3 }, artificial: 'bigM' }
const nums = (xs: Q[] | undefined) => xs?.map(toNumber)
const eqQ = (a: Q | undefined, b: Q) => a !== undefined && cmp(a, b) === 0

function value(o: Outcome<ModmResult>): ModmResult {
  if (!o.ok) throw new Error(`expected ok, got ${JSON.stringify(o.issues)}`)
  return o.value
}
const byTitle = (steps: Step[], key: string) => steps.filter((s) => s.titleKey === key)
const noteKeys = (steps: Step[]) => steps.flatMap((s) => (s.notes ?? []).map((n) => n.key))

/** Model → transformed LP (formula) → LP step(s) with tableaux → result. */
function checkShape(o: Outcome<ModmResult>) {
  expect(o.steps[0]!.titleKey).toBe('modm.step.model')
  expect(o.steps[0]!.formula).toBeTruthy()
  expect(o.steps.some((s) => (s.titleKey === 'modm.step.transformedLP' || s.titleKey === 'modm.step.lexStage') && s.formula?.includes('\\begin{aligned}'))).toBe(true)
  expect(o.steps.some((s) => (s.tableaux?.length ?? 0) > 0)).toBe(true)
  const last = o.steps[o.steps.length - 1]!
  expect(last.titleKey).toBe('modm.step.result')
  expect(last.explanation.key).toMatch(/^modm\.explain\./)
}

const both = (sense: 'max' | 'min', c: number[]) => ({ name: 'f', sense, coeffs: c.map(fromNumber) })
const infeasibleModel: ModmModel = {
  varNames: ['x1', 'x2'],
  integer: [false, false],
  objectives: [both('max', [1, 1]), both('max', [1, 0])],
  system: [
    { coeffs: [q(1), q(0)], rel: '>=', rhs: q(5) },
    { coeffs: [q(1), q(0)], rel: '<=', rhs: q(3) },
  ],
  goals: [],
}

describe('ε-constraint (Ex 2-2)', () => {
  it('keeps f2, f1 ≥ 18 → x = [7, 2], f2 = 80', () => {
    const o = solveModm(ex2_2.model, ex2_2.method!, precise)
    const r = value(o)
    expect(nums(r.x)).toEqual([7, 2])
    expect(nums(r.objectives)).toEqual([25, 80])
    checkShape(o)
    const lp = byTitle(o.steps, 'modm.step.transformedLP')[0]!
    expect(lp.formula).toContain('3x_1 + 2x_2 \\ge 18')
  })
  it('works with two-phase too', () => {
    expect(nums(value(solveModm(ex2_2.model, ex2_2.method!, { ...precise, artificial: 'twoPhase' })).x)).toEqual([7, 2])
  })
})

describe('weighting (Ex 2-3)', () => {
  it('book rounding: coeffs [0.679, 0.321], x = [50, 350], Z = 146.3', () => {
    const o = solveModm(ex2_3.model, ex2_3.method!, book)
    const r = value(o)
    expect(nums(r.x)).toEqual([50, 350])
    expect(nums(r.objectives)).toEqual([1250000, 50])
    expect(eqQ(r.value, fromNumber(146.3))).toBe(true)
    const lp = byTitle(o.steps, 'modm.step.transformedLP')[0]!
    expect(lp.formula).toContain('\\frac{679}{1000}x_1 + \\frac{321}{1000}x_2')
    expect(noteKeys(o.steps)).toContain('modm.note.weightsRounded')
    checkShape(o)
  })
  it('precise: same x, Z = 1025/7', () => {
    const r = value(solveModm(ex2_3.model, ex2_3.method!, precise))
    expect(nums(r.x)).toEqual([50, 350])
    expect(eqQ(r.value, q(1025, 7))).toBe(true)
  })
  it('turns a Min objective into Max(−f) with a note', () => {
    const m: ModmModel = { ...ex2_3.model, objectives: [ex2_3.model.objectives[0]!, { ...both('min', [-1, 0]), name: 'negA' }] }
    const o = solveModm(m, ex2_3.method!, precise)
    const r = value(o)
    expect(nums(r.x)).toEqual([50, 350])
    expect(eqQ(r.value, q(1025, 7))).toBe(true)
    expect(nums(r.objectives)).toEqual([1250000, -50])
    expect(noteKeys(o.steps)).toContain('modm.note.minToMax')
  })
  it('weights not summing to 1: warning and rescaled', () => {
    const method: ModmMethod = { id: 'weighting', weights: [q(3), q(1)], normalize: true }
    const o = solveModm(ex2_3.model, method, precise)
    expect(eqQ(value(o).value, q(1025, 7))).toBe(true)
    expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.weightsSum', severity: 'warning' }))
  })
})

describe('weighting notes', () => {
  const sys = ex2_3.model.system
  const model = (objectives: ModmModel['objectives']): ModmModel => ({ ...ex2_3.model, objectives, system: sys })
  const notesOf = (o: Outcome<ModmResult>) => o.steps.flatMap((s) => s.notes ?? [])
  it('rounded mode: a combined coefficient rounded to 0 (exact one is not) is named', () => {
    const m = model([{ name: 'f1', sense: 'max', coeffs: [q(1), q(1, 10000)] }])
    const o = solveModm(m, { id: 'weighting', weights: [q(1)], normalize: false }, book)
    expect(notesOf(o)).toContainEqual({ key: 'modm.note.roundedToZero', params: { variable: ex2_3.model.varNames[1]!, decimals: 3 } })
    // precise mode rounds nothing
    expect(notesOf(solveModm(m, { id: 'weighting', weights: [q(1)], normalize: false }, precise)).map((n) => n.key)).not.toContain('modm.note.roundedToZero')
  })
  it('normalize: an all-zero objective is not scaled and gets its own note', () => {
    const m = model([ex2_3.model.objectives[0]!, { name: 'f0', sense: 'max', coeffs: [q(0), q(0)] }])
    const o = solveModm(m, { id: 'weighting', weights: [q(1, 2), q(1, 2)], normalize: true }, precise)
    const ns = notesOf(o)
    expect(ns).toContainEqual({ key: 'modm.note.zeroObjective', params: { objective: 'f0' } })
    expect(ns.filter((n) => n.key === 'modm.note.normalized').map((n) => n.params!.objective)).toEqual([ex2_3.model.objectives[0]!.name])
  })
})

describe('very long exact fractions', () => {
  it('a result whose denominator exceeds 10¹² gets a note (values stay exact)', () => {
    const big = 10_000_000_000_037n
    const m: ModmModel = { varNames: ['x1'], integer: [false], objectives: [{ name: 'f', sense: 'max', coeffs: [q(1)] }], system: [{ coeffs: [q(big)], rel: '<=', rhs: q(1) }], goals: [] }
    const o = solveModm(m, { id: 'weighting', weights: [q(1)], normalize: false }, precise)
    expect(eqQ(value(o).x[0], q(1n, big))).toBe(true)
    const result = o.steps[o.steps.length - 1]!
    expect(result.notes).toContainEqual({ key: 'modm.note.longFractions' })
    expect(noteKeys(solveModm(ex2_3.model, ex2_3.method!, precise).steps)).not.toContain('modm.note.longFractions')
  })
})

describe('absolute priority (Ex 2-4)', () => {
  it('order [1, 0]: stage 1 f2 = 5100, stage 2 adds 6x1 + 3x2 = 5100, f1 = 2800', () => {
    const o = solveModm(ex2_4.model, ex2_4.method!, precise)
    const r = value(o)
    expect(nums(r.x)).toEqual([700, 300])
    expect(nums(r.objectives)).toEqual([2800, 5100])
    checkShape(o)
    const stages = byTitle(o.steps, 'modm.step.lexStage')
    expect(stages).toHaveLength(2)
    expect(stages[0]!.explanation.params).toMatchObject({ stage: 1, objective: 'profit', value: '5100' })
    expect(stages[1]!.formula).toContain('6x_1 + 3x_2 = 5100')
    expect(stages[1]!.explanation.params).toMatchObject({ stage: 2, objective: 'risk', value: '2800' })
    for (const s of stages) expect(s.tableaux!.length).toBeGreaterThan(0)
  })
})

describe('global criterion p = 1 (Ex 2-5)', () => {
  it('ideals 1300000 and 250 (one LP step each), then x = [250, 0]', () => {
    const o = solveModm(ex2_5.model, ex2_5.method!, precise)
    const r = value(o)
    const ideals = byTitle(o.steps, 'modm.step.idealLP')
    expect(ideals).toHaveLength(2)
    expect(ideals.map((s) => s.explanation.params.value)).toEqual(['1300000', '250'])
    for (const s of ideals) expect(s.tableaux!.length).toBeGreaterThan(0)
    expect(nums(r.x)).toEqual([250, 0])
    expect(nums(r.objectives)).toEqual([1000000, 250])
    checkShape(o)
  })
  it('criterion value at (250, 0) is exactly 3/13', () => {
    const r = value(solveModm(ex2_5.model, ex2_5.method!, precise))
    expect(eqQ(r.value, q(3, 13))).toBe(true)
  })
  it('Review Focus 5: f* = 0 → modm.zeroIdeal naming the objective', () => {
    const m: ModmModel = { ...ex2_5.model, objectives: [ex2_5.model.objectives[0]!, { ...both('min', [1, 0]), name: 'low' }] }
    const o = solveModm(m, { id: 'globalCriterion', p: 1 }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.zeroIdeal', severity: 'error', params: expect.objectContaining({ objective: 'low', index: 1 }) }))
    expect(JSON.stringify(o, (_, v: unknown) => (typeof v === 'bigint' ? v.toString() : v))).not.toMatch(/Infinity|NaN/)
  })
})

describe('Review Focus 1: infeasible system', () => {
  const methods: ModmMethod[] = [
    { id: 'epsConstraint', keep: 0, bounds: [{ objective: 1, rel: '>=', value: q(0) }] },
    { id: 'weighting', weights: [q(1, 2), q(1, 2)], normalize: false },
    { id: 'lexicographic', order: [0, 1] },
    { id: 'globalCriterion', p: 1 },
  ]
  for (const method of methods) {
    for (const artificial of ['bigM', 'twoPhase'] as const) {
      it(`${method.id} (${artificial}) stops with modm.infeasible and keeps the tableaux`, () => {
        const o = solveModm(infeasibleModel, method, { ...precise, artificial })
        expect(o.ok).toBe(false)
        expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.infeasible', severity: 'error' }))
        expect(o.steps.some((s) => (s.tableaux?.length ?? 0) > 0)).toBe(true)
      })
    }
  }
})

describe('other issues', () => {
  it('unbounded objective → modm.unbounded', () => {
    const m: ModmModel = { ...infeasibleModel, system: [{ coeffs: [q(1), q(0)], rel: '<=', rhs: q(3) }] }
    const o = solveModm(m, { id: 'lexicographic', order: [0, 1] }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.unbounded' }))
  })
  it('no objectives → modm.noObjectives', () => {
    const o = solveModm({ ...infeasibleModel, objectives: [] }, { id: 'globalCriterion', p: 1 }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues[0]!.code).toBe('modm.noObjectives')
  })
  it('invalid method parameters → modm.invalidMethod', () => {
    expect(solveModm(ex2_3.model, { id: 'weighting', weights: [q(1)], normalize: false }, precise).issues[0]!.code).toBe('modm.invalidMethod')
    expect(solveModm(ex2_4.model, { id: 'lexicographic', order: [0, 0] }, precise).issues[0]!.code).toBe('modm.invalidMethod')
    expect(solveModm(ex2_2.model, { id: 'epsConstraint', keep: 5, bounds: [] }, precise).issues[0]!.code).toBe('modm.invalidMethod')
    expect(solveModm(ex2_3.model, { id: 'weighting', weights: [q(-1), q(2)], normalize: false }, precise).issues[0]!.code).toBe('modm.invalidMethod')
  })
})
