import { describe, expect, it } from 'vitest'
import { cmp, fromNumber, q, toNumber, type Q } from '../rational'
import { solveModm } from '../index'
import { bbIssues, branchAndBound, lpRelaxation, newBBBudget, snapshotCells } from '../branchAndBound'
import { solvePriorityLP } from '../priorityTableau'
import { buildGoalLP } from '../methods/goal'
import { ex2_9, ex2_10, ex2_12, ex2_5 } from '../__fixtures__/ch2'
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
    // the incumbent found before the cap is kept: it is an integer point, it is flagged in the tree,
    // and it is the best of the integer nodes explored (not the unexplored (0, 5) optimum)
    expect(r.best).toBeDefined()
    expect(r.best!.x!.every((v) => v.d === 1n)).toBe(true)
    const flagged = allNodes(r.tree).filter((n) => n.incumbent)
    expect(flagged).toHaveLength(1)
    expect(flagged[0]!.pruned).toBe('integer')
    expect(flagged[0]!.relaxation.x).toEqual(nums(r.best!.x))
    const z = (x: Q[]) => 5 * toNumber(x[0]!) + 8 * toNumber(x[1]!)
    expect(z(r.best!.x!)).toBeLessThan(40)
    expect(cmp(r.best!.value![0]!, fromNumber(z(r.best!.x!)))).toBe(0)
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
    // (both also carry the corner-dominance note of every corner plot)
    expect(plotNotes(solveModm(intModel(), w, precise))).toEqual([{ key: 'modm.note.cornerDominance' }, { key: 'modm.note.plotRelaxation' }])
    expect(plotNotes(solveModm({ ...intModel(), integer: [false, false] }, w, precise))).toEqual([{ key: 'modm.note.cornerDominance' }])
  })
})

describe('search accounting', () => {
  it('cells of a goal tableau include its per-level rows (Cj, CB, Zj, Cj − Zj)', () => {
    const snap = solvePriorityLP(buildGoalLP(ex2_12.model)).iterations[0]!
    const rows = snap.body.length
    const cols = snap.colNames.length
    const levels = snap.priorities.length
    expect(levels).toBeGreaterThan(1)
    expect(snapshotCells([snap])).toBe(rows * cols + levels * (3 * cols + rows))
  })

  it('one budget across searches: a later search stops once the solve spent the node limit, after its root', () => {
    const budget = newBBBudget()
    const first = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', 500, {}, budget)
    expect(first.stop).toBeUndefined()
    expect(budget.nodes).toBe(first.nodes)
    const second = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', first.nodes + 1, {}, budget)
    expect(second.nodes).toBe(1) // only its root: the budget was spent by the first search
    expect(second.stop).toEqual({ reason: 'nodes', limit: first.nodes + 1 })
    // a fresh budget would have let it run
    expect(branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', first.nodes + 1).stop).toBeUndefined()
  })

  it('depth cap: no warning when every capped node is bound-pruned by the final incumbent', () => {
    // root (6.54…, 3.69…); x2 ≤ 3 is integral at (9, 3) = 48 after the capped x2 ≤ … branch
    const lp: LP = { sense: 'max', c: qs(4, 4), varNames: ['x1', 'x2'], rows: [{ coeffs: qs(1, 5), rel: '<=', rhs: q(25) }, { coeffs: qs(3, 2), rel: '<=', rhs: q(33) }] }
    const r = branchAndBound(lpRelaxation(lp, 'bigM'), [true, true], 'max', 500, { depth: 1 })
    expect(nums(r.best!.x)).toEqual([9, 3])
    expect(r.stop).toBeUndefined()
    expect(r.issues).toEqual([])
    const capped = allNodes(r.tree).filter((n) => n.bounds.length === 1 && n.relaxation.x!.some((v) => !Number.isInteger(v)))
    expect(capped.length).toBeGreaterThan(0)
    for (const n of capped) {
      expect(n.pruned).toBe('bound')
      expect(n.branchVar).toBeUndefined()
    }
    checkTree(r.tree)
  })

  it('node cap with no incumbent: the error has its own text (nothing found to show)', () => {
    const r = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', 1)
    expect(r.best).toBeUndefined()
    expect(bbIssues(r)).toEqual([expect.objectContaining({ code: 'modm.bb.nodeLimitNone', severity: 'error' })])
    // with an incumbent it stays the warning that says the best found is shown
    const withBest = branchAndBound(lpRelaxation(classic, 'bigM'), [true, true], 'max', 3)
    expect(withBest.best).toBeDefined()
    expect(bbIssues(withBest)).toEqual([expect.objectContaining({ code: 'modm.bb.nodeLimit', severity: 'warning' })])
  })
})

describe('integer model whose LP relaxation is infeasible', () => {
  const infeasible = intModel([{ coeffs: qs(1, 0), rel: '>=', rhs: q(5) }, { coeffs: qs(1, 0), rel: '<=', rhs: q(3) }])
  it('reports the LP as infeasible, not "explored N nodes, no integer solution"', () => {
    const o = solveModm(infeasible, { id: 'weighting', weights: [q(1), q(0)], normalize: false }, precise)
    expect(o.ok).toBe(false)
    expect(o.issues).toEqual([expect.objectContaining({ code: 'modm.infeasible' })])
    const step = o.steps.find((s) => s.tree)!
    expect(step.explanation.key).toBe('modm.explain.lpInfeasible')
  })
  for (const mode of ['priorityTableau', 'sequential'] as const) {
    it(`goal ${mode}: the same`, () => {
      const goal = { name: 'g', coeffs: qs(1, 1), rel: '>=' as const, target: q(1), unwanted: { minus: true, plus: false }, priority: 1, weightMinus: q(1), weightPlus: q(1) }
      const o = solveModm({ ...infeasible, objectives: [], goals: [goal] }, { id: 'goal', mode }, precise)
      expect(o.ok).toBe(false)
      expect(o.issues).toEqual([expect.objectContaining({ code: 'modm.infeasible' })])
      expect(o.steps.find((s) => s.tree)!.explanation.key).toBe('modm.explain.lpInfeasible')
    })
  }
  it('a feasible relaxation with no integer point keeps the branch-and-bound wording', () => {
    const m = intModel([{ coeffs: qs(1, 0), rel: '>=', rhs: q(1, 5) }, { coeffs: qs(1, 0), rel: '<=', rhs: q(4, 5) }, { coeffs: qs(0, 1), rel: '<=', rhs: q(3) }])
    const o = solveModm(m, { id: 'weighting', weights: [q(1), q(0)], normalize: false }, precise)
    expect(o.steps.find((s) => s.tree)!.explanation.key).toBe('modm.explain.bbInfeasible')
  })
})

describe('alternative optima with integer variables', () => {
  // Max x1 + x2, x1 + x2 ≤ 4: every point of the edge is optimal
  const m: ModmModel = { varNames: ['x1', 'x2'], integer: [true, true], objectives: [{ name: 'f', sense: 'max', coeffs: qs(1, 1) }], system: [{ coeffs: qs(1, 1), rel: '<=', rhs: q(4) }], goals: [] }
  const w: ModmMethod = { id: 'weighting', weights: [q(1)], normalize: false }
  const notes = (o: Outcome<ModmResult>) => o.steps.flatMap((s) => (s.notes ?? []).map((n) => n.key))
  it('the continuous LP notes them; the branch-and-bound result does not (an LP property, not an integer one)', () => {
    expect(notes(solveModm({ ...m, integer: [false, false] }, w, precise))).toContain('modm.note.alternativeOptima')
    expect(notes(solveModm(m, w, precise))).not.toContain('modm.note.alternativeOptima')
  })
})
