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
