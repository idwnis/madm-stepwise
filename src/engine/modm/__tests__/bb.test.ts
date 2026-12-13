import { describe, expect, it } from 'vitest'
import { cmp, fromNumber, q, toNumber, type Q } from '../rational'
import { solveModm } from '../index'
import { branchAndBound, lpRelaxation } from '../branchAndBound'
import { ex2_9, ex2_10, ex2_5 } from '../__fixtures__/ch2'
import type { BBNode, LP, ModmMethod, ModmModel, ModmOptions, ModmResult } from '../types'
import type { Outcome, Step } from '../../core/types'

const precise: ModmOptions = { rounding: { mode: 'precise' }, artificial: 'bigM' }
const nums = (xs: Q[] | undefined) => xs?.map(toNumber)
const qs = (...xs: number[]) => xs.map(fromNumber)

function value(o: Outcome<ModmResult>): ModmResult {
  if (!o.ok) throw new Error(`expected ok, got ${JSON.stringify(o.issues)}`)
  return o.value
}

const allNodes = (n: BBNode): BBNode[] => [n, ...n.children.flatMap(allNodes)]
const trees = (steps: Step[]) => steps.flatMap((s) => (s.tree ? [s.tree] : []))

/** Every leaf is pruned and exactly one node is the incumbent. */
function checkTree(t: BBNode) {
  const nodes = allNodes(t)
  for (const n of nodes) if (n.children.length === 0) expect(n.pruned, `leaf ${n.id}`).toBeDefined()
  expect(nodes.filter((n) => n.incumbent)).toHaveLength(1)
  expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length)
  for (const n of nodes) expect(n.iterations.length).toBeGreaterThan(0)
}

// Max 5x1 + 8x2, x1 + x2 ≤ 6, 5x1 + 9x2 ≤ 45: LP (2.25, 3.75) → integer (0, 5), z = 40
const classic: LP = {
  sense: 'max',
  c: qs(5, 8),
  varNames: ['x1', 'x2'],
  rows: [
    { coeffs: qs(1, 1), rel: '<=', rhs: q(6) },
    { coeffs: qs(5, 9), rel: '<=', rhs: q(45) },
  ],
}

describe('branchAndBound (LP relaxations)', () => {
  it('classic example → x = (0, 5), z = 40; depth-first, floor branch first', () => {
    const r = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max')
    expect(nums(r.best!.x)).toEqual([0, 5])
    expect(cmp(r.best!.value![0]!, q(40))).toBe(0)
    expect(r.issues).toEqual([])
    checkTree(r.tree)
    expect(r.tree.relaxation.x).toEqual([2.25, 3.75])
    expect(r.tree.branchVar).toBe(0)
    expect(r.tree.children[0]!.bounds).toEqual([{ var: 0, rel: '<=', value: 2 }])
    expect(r.tree.children[1]!.bounds).toEqual([{ var: 0, rel: '>=', value: 3 }])
  })
  it('an integral relaxation is the only node', () => {
    const lp: LP = { ...classic, rows: [{ coeffs: qs(1, 1), rel: '<=', rhs: q(6) }] }
    const r = branchAndBound(lpRelaxation(lp, 'bigM'), [true, true], 'max')
    expect(r.tree.children).toEqual([])
    expect(r.tree.pruned).toBe('integer')
    expect(r.tree.incumbent).toBe(true)
  })
  it('integrality is exact: x = 1 + 1e-12 is fractional', () => {
    const lp: LP = { sense: 'max', c: qs(1), varNames: ['x1'], rows: [{ coeffs: qs(1), rel: '<=', rhs: q(1_000_000_000_001n, 1_000_000_000_000n) }] }
    const r = branchAndBound(lpRelaxation(lp, 'bigM'), [true], 'max')
    expect(r.tree.branchVar).toBe(0)
    expect(nums(r.best!.x)).toEqual([1])
  })
  it('node cap → modm.bb.nodeLimit warning, keeps the best incumbent', () => {
    const r = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', 3)
    expect(allNodes(r.tree)).toHaveLength(3)
    expect(r.issues).toContainEqual(expect.objectContaining({ code: 'modm.bb.nodeLimit', severity: 'warning' }))
  })
  it('no integer point → no incumbent, every leaf infeasible', () => {
    const lp: LP = { sense: 'max', c: qs(1), varNames: ['x1'], rows: [{ coeffs: qs(1), rel: '>=', rhs: q(1, 5) }, { coeffs: qs(1), rel: '<=', rhs: q(4, 5) }] }
    const r = branchAndBound(lpRelaxation(lp, 'bigM'), [true], 'max')
    expect(r.best).toBeUndefined()
    for (const n of allNodes(r.tree)) if (!n.children.length) expect(n.pruned).toBe('infeasible')
  })
})

const intModel = (system = classic.rows): ModmModel => ({
  varNames: ['x1', 'x2'],
  integer: [true, true],
  objectives: [
    { name: 'f1', sense: 'max', coeffs: qs(5, 8) },
    { name: 'f2', sense: 'max', coeffs: qs(1, 0) },
  ],
  system,
  goals: [],
})

describe('integer models through every method', () => {
  const methods: ModmMethod[] = [
    { id: 'epsConstraint', keep: 0, bounds: [{ objective: 1, rel: '>=', value: q(0) }] },
    { id: 'weighting', weights: [q(1), q(0)], normalize: false },
    { id: 'lexicographic', order: [0, 1] },
  ]
  for (const method of methods) {
    it(`${method.id}: integer optimum (0, 5) with a tree`, () => {
      const o = solveModm(intModel(), method, precise)
      const r = value(o)
      expect(nums(r.x)).toEqual([0, 5])
      const ts = trees(o.steps)
      expect(ts.length).toBeGreaterThan(0)
      ts.forEach(checkTree)
    })
  }
  it('global criterion p = 1: integer ideals and solution', () => {
    const o = solveModm(intModel(), { id: 'globalCriterion', p: 1 }, precise)
    const r = value(o)
    for (const x of r.x) expect(x.d).toBe(1n)
    expect(trees(o.steps).length).toBe(3)
  })
  it('global criterion p = 2 with integers → modm.bb.qpInteger', () => {
    const o = solveModm(intModel(), { id: 'globalCriterion', p: 2 }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.bb.qpInteger', severity: 'error' }))
  })
  it('no integer point → modm.infeasible', () => {
    const m = intModel([{ coeffs: qs(1, 0), rel: '>=', rhs: q(1, 5) }, { coeffs: qs(1, 0), rel: '<=', rhs: q(4, 5) }, { coeffs: qs(0, 1), rel: '<=', rhs: q(3) }])
    const o = solveModm(m, { id: 'weighting', weights: [q(1), q(0)], normalize: false }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues).toContainEqual(expect.objectContaining({ code: 'modm.infeasible' }))
    expect(trees(o.steps).length).toBe(1)
  })
  it('a continuous model has no tree', () => {
    const o = solveModm(ex2_5.model, ex2_5.method!, precise)
    expect(trees(o.steps)).toEqual([])
  })
})

const MODES = ['priorityTableau', 'sequential', 'both'] as const

describe('Ex 2-9 (integer GP, p.119-120)', () => {
  for (const mode of MODES) {
    it(`${mode}: achievement all zero, x among the book's alternatives`, () => {
      const o = solveModm(ex2_9.model, { id: 'goal', mode }, precise)
      const r = value(o)
      expect(nums(r.achievement)).toEqual([0, 0, 0, 0, 0])
      expect(ex2_9.result.alternatives).toContainEqual(nums(r.x))
      const ts = trees(o.steps)
      expect(ts.length).toBeGreaterThan(0)
      ts.forEach(checkTree)
    })
  }
})

describe('Ex 2-10 (integer GP, p.120-123)', () => {
  for (const mode of MODES) {
    it(`${mode}: x = (1, 0, 7, 12), achievement [0, 0, 0, 0, 93]`, () => {
      const o = solveModm(ex2_10.model, { id: 'goal', mode }, precise)
      const r = value(o)
      expect(nums(r.x)).toEqual([1, 0, 7, 12])
      expect(nums(r.achievement)).toEqual([0, 0, 0, 0, 93])
      trees(o.steps).forEach(checkTree)
      if (mode === 'both') expect(r.agreement?.same).toBe(true)
    })
  }
})

// 6x1 − 3x2 = 7 has no integer point and an open region: depth-first keeps taking the ≥ ceil branch forever
const runaway = (goals: ModmModel['goals'] = []): ModmModel => ({
  varNames: ['x1', 'x2'],
  integer: [true, true],
  objectives: [{ name: 'f', sense: 'min', coeffs: qs(1, 1) }],
  system: [{ coeffs: qs(6, -3), rel: '=', rhs: q(7) }],
  goals,
})
const cellsOf = (t: BBNode) => allNodes(t).reduce((s, n) => s + n.iterations.reduce((c, it) => c + it.body.length * (it.body[0]?.length ?? 0), 0), 0)

describe('runaway trees stop early (depth / size limits)', () => {
  const limitCodes = ['modm.bb.nodeLimit', 'modm.bb.depthLimit', 'modm.bb.sizeLimit']
  for (const method of [
    { id: 'weighting', weights: [q(1)], normalize: false },
    { id: 'lexicographic', order: [0] },
    { id: 'globalCriterion', p: 1 },
  ] as ModmMethod[]) {
    it(`${method.id}: 6x1 − 3x2 = 7 stops fast with a limit error`, () => {
      const t0 = performance.now()
      const o = solveModm(runaway(), method, precise)
      expect(performance.now() - t0).toBeLessThan(2000)
      expect(o.ok).toBe(false)
      expect(o.issues.some((i) => limitCodes.includes(i.code) && i.severity === 'error')).toBe(true)
      for (const t of trees(o.steps)) {
        expect(allNodes(t).length).toBeLessThanOrEqual(500)
        expect(cellsOf(t)).toBeLessThan(400_000)
      }
    }, 30_000)
  }
  for (const mode of MODES_RUNAWAY()) {
    it(`goal ${mode}: no integer point stops fast with a limit error`, () => {
      const goal = { name: 'g', coeffs: qs(1, 1), rel: '<=' as const, target: q(1), unwanted: { minus: false, plus: true }, priority: 1, weightMinus: q(1), weightPlus: q(1) }
      const t0 = performance.now()
      const o = solveModm(runaway([goal]), { id: 'goal', mode }, precise)
      expect(performance.now() - t0).toBeLessThan(2000)
      expect(o.ok).toBe(false)
      expect(o.issues.some((i) => limitCodes.includes(i.code) && i.severity === 'error')).toBe(true)
      for (const t of trees(o.steps)) expect(cellsOf(t)).toBeLessThan(400_000)
    }, 30_000)
  }
  it('the depth cap leaves the capped node unexplored and says so', () => {
    const r = branchAndBound(lpRelaxation({ sense: 'min', c: qs(1, 1), varNames: ['x1', 'x2'], rows: [{ coeffs: qs(6, -3), rel: '=', rhs: q(7) }] }, 'bigM'), [true, true], 'min')
    expect(r.best).toBeUndefined()
    expect(r.issues).toContainEqual(expect.objectContaining({ code: 'modm.bb.depthLimit', severity: 'warning' }))
    const capped = allNodes(r.tree).filter((n) => n.branchVar !== undefined && n.children.length === 0)
    expect(capped.length).toBeGreaterThan(0)
  }, 30_000)
})
describe('size limits', () => {
  it('work budget → modm.bb.sizeLimit warning, keeps the incumbent so far', () => {
    const r = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', 500, { work: 1 })
    expect(allNodes(r.tree)).toHaveLength(1)
    expect(r.stop).toEqual({ reason: 'size', limit: 1 })
    expect(r.issues).toContainEqual(expect.objectContaining({ code: 'modm.bb.sizeLimit', severity: 'warning' }))
  })
  it('display budget: only the root and the incumbent keep their tableaux', () => {
    const r = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', 500, { keep: 0 })
    expect(nums(r.best!.x)).toEqual([0, 5])
    for (const n of allNodes(r.tree)) {
      const keeps = n.id === '0' || n.incumbent === true
      expect(n.iterations.length > 0, n.id).toBe(keeps)
      expect(n.tableauxDropped === true, n.id).toBe(!keeps)
    }
  })
})
function MODES_RUNAWAY() { return ['priorityTableau', 'sequential', 'both'] as const }

describe('plot step with integer variables', () => {
  it('notes that the region is the LP relaxation; a continuous model has no such note', () => {
    const plotNotes = (o: Outcome<ModmResult>) => o.steps.find((s) => s.id === 'plot')?.notes ?? []
    const w: ModmMethod = { id: 'weighting', weights: [q(1), q(0)], normalize: false }
    expect(plotNotes(solveModm(intModel(), w, precise))).toEqual([{ key: 'modm.note.plotRelaxation' }])
    expect(plotNotes(solveModm({ ...intModel(), integer: [false, false] }, w, precise))).toEqual([])
  })
})
