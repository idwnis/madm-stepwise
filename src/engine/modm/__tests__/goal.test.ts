import { describe, expect, it } from 'vitest'
import { cmp, fromNumber, q, toNumber, type Q } from '../rational'
import { solveModm } from '../index'
import { buildGoalLP, defaultUnwanted, deviations, goalAgreement, solveGoal } from '../methods/goal'
import { ex2_6, ex2_7, ex2_11, ex2_12, ex2_13 } from '../__fixtures__/ch2'
import type { Goal, ModmModel, ModmOptions, ModmResult } from '../types'
import type { Outcome, Step } from '../../core/types'

const precise: ModmOptions = { rounding: { mode: 'precise' }, artificial: 'bigM' }
const nums = (xs: Q[] | undefined) => xs?.map(toNumber)
const eqQs = (a: Q[] | undefined, b: Q[]) => a !== undefined && a.length === b.length && a.every((x, i) => cmp(x, b[i]!) === 0)
const MODES = ['priorityTableau', 'sequential', 'both'] as const

function value(o: Outcome<ModmResult>): ModmResult {
  if (!o.ok) throw new Error(`expected ok, got ${JSON.stringify(o.issues)}`)
  return o.value
}
const notes = (steps: Step[]) => steps.flatMap((s) => s.notes ?? [])

const g = (target: number, rel: Goal['rel'] = '>='): Goal => ({
  name: 'g',
  coeffs: [q(1)],
  rel,
  target: fromNumber(target),
  unwanted: defaultUnwanted(rel),
  priority: 1,
  weightMinus: q(1),
  weightPlus: q(1),
})

describe('deviation arithmetic (Ex 2-6 / 2-7)', () => {
  const dev = (target: number, achieved: number) => {
    const d = deviations(g(target), fromNumber(achieved))
    return [toNumber(d.minus), toNumber(d.plus)]
  }
  it('Ex 2-6: over-achievement goes to d⁺', () => {
    expect(dev(ex2_6.goals.profit, ex2_6.achieved.profit)).toEqual([0, ex2_6.deviations.d1plus])
    expect(dev(ex2_6.goals.overtime, ex2_6.achieved.overtime)).toEqual([0, ex2_6.deviations.d2plus])
  })
  it('Ex 2-7: under-achievement goes to d⁻', () => {
    expect(dev(ex2_7.goals.profit, ex2_7.achieved.profit)).toEqual([ex2_7.deviations.d1minus, 0])
    expect(dev(ex2_7.goals.overtime, ex2_7.achieved.overtime)).toEqual([ex2_7.deviations.d2minus, 0])
    expect(dev(ex2_7.goals.inventory, ex2_7.achieved.inventory)).toEqual([ex2_7.deviations.d3minus, ex2_7.deviations.d3plus])
  })
  it('default unwanted set from rel (p.111)', () => {
    expect(defaultUnwanted('>=')).toEqual({ minus: true, plus: false })
    expect(defaultUnwanted('<=')).toEqual({ minus: false, plus: true })
    expect(defaultUnwanted('=')).toEqual({ minus: true, plus: true })
  })
})

describe('buildGoalLP', () => {
  it('adds d_i^- / d_i^+ columns and one level per distinct priority', () => {
    const p = buildGoalLP(ex2_13.model)
    expect(p.varNames).toEqual(['x1', 'x2', 'd_1^-', 'd_1^+', 'd_2^-', 'd_2^+', 'd_3^-', 'd_3^+', 'd_4^-', 'd_4^+', 'd_5^-', 'd_5^+'])
    expect(p.rows).toHaveLength(6)
    expect(p.rows[0]!.rel).toBe('>=')
    const g1 = p.rows[1]!
    expect(g1.rel).toBe('=')
    expect(nums(g1.coeffs)).toEqual([30, 70, 1, -1, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(toNumber(g1.rhs)).toBe(420)
    expect(p.levels).toHaveLength(5)
    for (const l of p.levels) expect(l).toHaveLength(12)
    expect(nums(p.levels[0])).toEqual([0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]) // P1: d1⁻
    expect(nums(p.levels[1])).toEqual([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]) // P2: d2⁺
    expect(nums(p.levels[4])).toEqual([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1]) // P5: both
  })
  it('names deviations of goal 10+ with braces and groups goals of one priority', () => {
    const p = buildGoalLP(ex2_11.model)
    expect(p.varNames).toContain('d_{11}^+')
    expect(p.levels).toHaveLength(8)
  })
})

describe('Ex 2-12 (p.126-130)', () => {
  for (const mode of MODES) {
    it(`mode ${mode}: x = [5/2, 21/2], achievement [0, 0, 0, 11/2]`, () => {
      const o = solveModm(ex2_12.model, { id: 'goal', mode }, precise)
      const r = value(o)
      expect(eqQs(r.x, ex2_12.result.x!)).toBe(true)
      expect(eqQs(r.achievement, ex2_12.result.achievement!)).toBe(true)
      expect(r.deviations!.map((d) => [toNumber(d.minus), toNumber(d.plus)])).toEqual(ex2_12.result.deviations!.map((d) => [toNumber(d.minus), toNumber(d.plus)]))
      expect(o.steps[0]!.titleKey).toBe('modm.step.model')
      expect(o.steps.at(-1)!.titleKey).toBe('modm.step.result')
      expect(o.steps.some((s) => (s.tableaux?.length ?? 0) > 0)).toBe(true)
      if (mode === 'both') expect(r.agreement).toEqual({ same: true })
      else expect(r.agreement).toBeUndefined()
    })
  }
  it('mode A logs multi-priority snapshots; mode B one LP step per level', () => {
    const a = solveGoal(ex2_12.model, 'priorityTableau', precise)
    const pt = a.steps.find((s) => s.titleKey === 'modm.step.goalPriority')!
    expect('priorities' in pt.tableaux![0]!).toBe(true)
    const b = solveGoal(ex2_12.model, 'sequential', precise)
    expect(b.steps.filter((s) => s.titleKey === 'modm.step.goalLevel')).toHaveLength(4)
  })
})

describe('Ex 2-13 (p.130-131)', () => {
  for (const mode of MODES) {
    it(`mode ${mode}: d₅⁻ = 8, x unchanged`, () => {
      const r = value(solveModm(ex2_13.model, { id: 'goal', mode }, precise))
      expect(eqQs(r.x, ex2_13.result.x!)).toBe(true)
      expect(toNumber(r.deviations![4]!.minus)).toBe(8)
      expect(eqQs(r.achievement, ex2_13.result.achievement!)).toBe(true)
      // pinned to the book's printed vector, not just the fixture
      expect(nums(r.achievement)).toEqual([0, 0, 0, 5.5, 8])
    })
  }
})

describe('Ex 2-11 (p.123-126)', () => {
  for (const mode of MODES) {
    it(`mode ${mode}: achievement [0,0,0,0,0,0,19040,0], goal 7 unreachable`, () => {
      const o = solveModm(ex2_11.model, { id: 'goal', mode }, precise)
      const r = value(o)
      expect(nums(r.achievement)).toEqual([0, 0, 0, 0, 0, 0, 19040, 0])
      expect(r.x).toHaveLength(10)
      const un = notes(o.steps).filter((n) => n.key === 'modm.goal.unreachable')
      expect(un.map((n) => n.params?.level)).toEqual([7])
      if (mode === 'both') expect(r.agreement?.same).toBe(true)
    })
  }
})

describe('goal programming errors and agreement', () => {
  const base: ModmModel = { varNames: ['x1'], integer: [false], objectives: [], system: [], goals: [] }
  it('no goals → error', () => {
    const o = solveModm(base, { id: 'goal', mode: 'both' }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues[0]!.code).toBe('modm.noGoals')
  })
  it('infeasible system → modm.infeasible in every mode, steps kept', () => {
    const m: ModmModel = {
      ...base,
      system: [
        { coeffs: [q(1)], rel: '>=', rhs: q(5) },
        { coeffs: [q(1)], rel: '<=', rhs: q(3) },
      ],
      goals: [g(4)],
    }
    for (const mode of MODES) {
      const o = solveModm(m, { id: 'goal', mode }, precise)
      expect(o.ok).toBe(false)
      expect(o.issues.map((i) => i.code)).toContain('modm.infeasible')
      expect(o.steps.some((s) => (s.tableaux?.length ?? 0) > 0)).toBe(true)
    }
  })
  const bad = (patch: Partial<Goal>): ModmModel => ({ ...ex2_12.model, goals: ex2_12.model.goals.map((x, i) => (i === 1 ? { ...x, ...patch } : x)) })
  const cases: [string, Partial<Goal>, string][] = [
    ['negative weight d⁻', { weightMinus: q(-1) }, 'modm.goal.badWeight'],
    ['negative weight d⁺', { weightPlus: q(-2) }, 'modm.goal.badWeight'],
    ['priority 0', { priority: 0 }, 'modm.goal.badPriority'],
    ['fractional priority', { priority: 1.5 }, 'modm.goal.badPriority'],
    ['short coefficients', { coeffs: [q(1)] }, 'modm.goal.badCoeffs'],
    ['long coefficients', { coeffs: [q(1), q(0), q(2)] }, 'modm.goal.badCoeffs'],
  ]
  for (const [label, patch, code] of cases) {
    it(`${label} → ${code} in every mode, no throw`, () => {
      for (const mode of MODES) {
        const o = solveModm(bad(patch), { id: 'goal', mode }, precise)
        expect(o.ok).toBe(false)
        expect(o.issues).toEqual([expect.objectContaining({ code, severity: 'error', params: expect.objectContaining({ goal: 'demand1' }) })])
      }
    })
  }
  it('mode both: the agreement step tables A and B side by side', () => {
    const o = solveGoal(ex2_12.model, 'both', precise)
    const st = o.steps.find((s) => s.id === 'agreement')!
    const t = st.tables![0]!
    expect(t.colLabels).toEqual([{ kind: 'key', key: 'modm.col.modeA' }, { kind: 'key', key: 'modm.col.modeB' }])
    expect(t.rowLabels).toHaveLength(2 + 4)
    expect(t.values[0]).toEqual(['5/2', '5/2'])
    expect(t.values[5]).toEqual(['11/2', '11/2'])
  })
  it('agreement: same iff achievement vectors are equal; altOptima note when x differs', () => {
    const r = (x: number[], ach: number[]): ModmResult => ({ x: x.map(fromNumber), objectives: [], achievement: ach.map(fromNumber) })
    expect(goalAgreement(r([1, 2], [0, 3]), r([1, 2], [0, 3]))).toEqual({ same: true })
    expect(goalAgreement(r([1, 2], [0, 3]), r([2, 1], [0, 3]))).toEqual({ same: true, note: 'modm.goal.altOptima' })
    expect(goalAgreement(r([1, 2], [0, 3]), r([1, 2], [0, 4]))).toEqual({ same: false })
  })
})

describe('mode A starting basis', () => {
  // x2 appears only in goal 1, with coefficient 1: its column is a unit column of that row, like d1⁻
  const m: ModmModel = {
    varNames: ['x1', 'x2'],
    integer: [false, false],
    objectives: [],
    system: [{ coeffs: [q(1), q(0)], rel: '<=', rhs: q(10) }],
    goals: [
      { ...g(5), coeffs: [q(1), q(1)] },
      { ...g(3), coeffs: [q(1), q(0)], priority: 2 },
      { ...g(-2), coeffs: [q(1), q(0)], priority: 2 },
    ],
  }
  it("every goal row starts with its own d⁻ basic (d⁺ when the target is negative), not a decision variable", () => {
    const o = solveGoal(m, 'priorityTableau', precise)
    const t0 = o.steps.find((s) => s.id === 'priorityTableau')!.tableaux![0]!
    expect(t0.basis.map((j) => t0.colNames[j])).toEqual(['s1', 'd_1^-', 'd_2^-', 'd_3^+'])
    expect(buildGoalLP(m).initialBasis).toEqual([-1, 2, 4, 7])
  })
})

describe('a priority level with no unwanted deviation', () => {
  const goal = (name: string, coeffs: number[], rel: Goal['rel'], target: number, priority: number, unwanted = defaultUnwanted(rel)): Goal => ({
    name, coeffs: coeffs.map(fromNumber), rel, target: fromNumber(target), unwanted, priority, weightMinus: q(1), weightPlus: q(1),
  })
  const m: ModmModel = {
    varNames: ['x1', 'x2'],
    integer: [false, false],
    objectives: [],
    system: [{ coeffs: [q(1), q(1)], rel: '<=', rhs: q(10) }],
    goals: [goal('g1', [1, 0], '>=', 2, 1), goal('g2', [0, 1], '=', 3, 2, { minus: false, plus: false }), goal('g3', [1, 1], '<=', 4, 3)],
  }
  it('sequential: the empty level adds no 0 ≤ 0 row, keeps achievement 0 and says so', () => {
    const o = solveGoal(m, 'sequential', precise)
    const r = value(o)
    expect(nums(r.achievement)).toEqual([0, 0, 0])
    const level2 = o.steps.find((s) => s.id === 'level2')!
    expect(level2.notes).toContainEqual({ key: 'modm.note.emptyLevel', params: { level: 2 } })
    const level3 = o.steps.find((s) => s.id === 'level3')!
    expect(level3.formula).not.toMatch(/\\quad 0 \\le 0/)
  })
  it('mode both agrees', () => {
    expect(value(solveGoal(m, 'both', precise)).agreement?.same).toBe(true)
  })
})
