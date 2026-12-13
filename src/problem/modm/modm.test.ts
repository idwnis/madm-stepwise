import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../engine/modm';
import { emptyModm } from './model';
import { addGoal, addObjective, addVariable, removeObjective, removeVariable } from './ops';
import { runModm } from './run';
import { decodeProblem, encodeProblem, fromJSON, isModm, toJSON } from '../share';
import { blankProblem } from '../model';
import type { ModmOptions } from '../../engine/modm/types';
import { q } from '../../engine/modm/rational';

vi.mock('../../engine/modm', async (orig) => {
  const m = await orig<typeof import('../../engine/modm')>();
  return { ...m, solveModm: vi.fn(m.solveModm) };
});

const opts: ModmOptions = { rounding: { mode: 'precise' } as never, artificial: 'bigM' };
beforeEach(() => { vi.mocked(engine.solveModm).mockClear(); });

describe('save and share', () => {
  const p = addGoal(addObjective(emptyModm(), 'f2'), 'g1');
  it('round-trips through JSON', () => {
    const back = fromJSON(toJSON(p));
    expect(back).toEqual(p);
    expect(back && isModm(back)).toBe(true);
  });
  it('round-trips through a share code', async () => {
    expect(await decodeProblem(await encodeProblem(p))).toEqual(p);
  });
  it('an old MADM file without kind still opens as MADM', async () => {
    const madm = blankProblem({ alt: (i) => `A${i}`, crit: (j) => `C${j}` });
    const back = fromJSON(toJSON(madm));
    expect(back).toEqual(madm);
    expect(back && isModm(back)).toBe(false);
    const dec = await decodeProblem(await encodeProblem(madm));
    expect(dec && isModm(dec)).toBe(false);
  });
  it('rejects a malformed MODM file', () => {
    expect(fromJSON(JSON.stringify({ kind: 'modm', version: 1 }))).toBeNull();
  });
});

describe('ops keep arrays in step', () => {
  it('add / remove variable', () => {
    const a = addVariable(addGoal(emptyModm(), 'g'), 'x3');
    expect(a.variables).toHaveLength(3);
    for (const r of [...a.objectives, ...a.system, ...a.goals]) expect(r.coeffs).toHaveLength(3);
    const b = removeVariable(a, 0);
    for (const r of [...b.objectives, ...b.system, ...b.goals]) expect(r.coeffs).toHaveLength(2);
  });
  it('objective count keeps the method weights in step', () => {
    const a = addObjective(emptyModm(), 'f2');
    expect(a.method.id === 'weighting' && a.method.weights).toHaveLength(2);
    const b = removeObjective(a, 1);
    expect(b.method.id === 'weighting' && b.method.weights).toHaveLength(1);
  });
});

describe('runModm cell parsing', () => {
  it('parses 1/2, Persian digits and 0.5', () => {
    const p = emptyModm();
    p.objectives[0]!.coeffs = ['1/2', '۳'];
    p.system[0]!.rhs = '0.5';
    const r = runModm(p, opts);
    expect(r.issues).toEqual([]);
    expect(engine.solveModm).toHaveBeenCalledTimes(1);
    expect(r.outcome?.ok).toBe(true);
  });
  it('reports empty and bad cells with row/col and never calls the engine', () => {
    const p = emptyModm();
    p.objectives[0]!.coeffs = ['', '1'];
    p.system[0]!.coeffs = ['1', 'x'];
    p.system[0]!.rhs = '1e999999';
    const r = runModm(p, opts);
    expect(r.outcome).toBeUndefined();
    expect(engine.solveModm).not.toHaveBeenCalled();
    expect(r.issues.every((i) => i.code === 'modm.cell.notANumber' && i.severity === 'error')).toBe(true);
    expect(r.issues.map((i) => i.params)).toEqual([
      { table: 'objectives', row: 0, field: 'coeff', col: 0 },
      { table: 'system', row: 0, field: 'coeff', col: 1 },
      { table: 'system', row: 0, field: 'rhs' },
    ]);
  });
  it('checks goal and method cells too', () => {
    const p = addGoal(emptyModm(), 'g');
    p.goals[0]!.target = 'abc';
    p.method = { id: 'weighting', weights: ['?'], normalize: false };
    const r = runModm(p, opts);
    expect(engine.solveModm).not.toHaveBeenCalled();
    expect(r.issues.map((i) => i.params)).toEqual([
      { table: 'goals', row: 0, field: 'target' },
      { table: 'method', row: 0, field: 'weight', col: 0 },
    ]);
  });
});

describe('removeObjective keeps method data aligned', () => {
  const three = () => {
    let p = emptyModm();
    p = addObjective(addObjective(p, 'f2'), 'f3');
    return p;
  };
  it.each([0, 1])('weighting: removing objective %i splices its weight', (k) => {
    const p = three();
    p.method = { id: 'weighting', weights: ['a', 'b', 'c'], normalize: false };
    const r = removeObjective(p, k).method;
    expect(r.id === 'weighting' && r.weights).toEqual(k === 0 ? ['b', 'c'] : ['a', 'c']);
  });
  // order [0, 2, 1] on three objectives: each removal gives a different list
  it.each([
    [0, [1, 0]],
    [1, [0, 1]],
    [2, [0, 1]],
  ] as [number, number[]][])('lexicographic: removing objective %i of order [0, 2, 1] gives %j', (k, want) => {
    const p = three();
    p.method = { id: 'lexicographic', order: [0, 2, 1] };
    const r = removeObjective(p, k).method;
    expect(r.id === 'lexicographic' && r.order).toEqual(want);
  });
  it('lexicographic: order [2, 0, 1] loses objective 0 and objective 1 the same way, but not objective 2', () => {
    const run = (k: number) => {
      const p = three();
      p.method = { id: 'lexicographic', order: [2, 0, 1] };
      const r = removeObjective(p, k).method;
      return r.id === 'lexicographic' ? r.order : null;
    };
    expect(run(0)).toEqual([1, 0]);
    expect(run(1)).toEqual([1, 0]);
    expect(run(2)).toEqual([0, 1]);
  });
  it('lexicographic: remove middle keeps relative order', () => {
    const p = three();
    p.method = { id: 'lexicographic', order: [1, 2, 0] };
    const r = removeObjective(p, 0).method;
    expect(r.id === 'lexicographic' && r.order).toEqual([0, 1]);
  });
  it.each([0, 1])('epsConstraint: removing objective %i shifts keep and bounds', (k) => {
    const p = three();
    p.method = { id: 'epsConstraint', keep: 2, bounds: [{ objective: 0, rel: '>=', value: '1' }, { objective: 1, rel: '>=', value: '2' }] };
    const r = removeObjective(p, k).method;
    if (r.id !== 'epsConstraint') throw new Error();
    expect(r.keep).toBe(1);
    expect(r.bounds).toEqual(k === 0 ? [{ objective: 0, rel: '>=', value: '2' }] : [{ objective: 0, rel: '>=', value: '1' }]);
  });
  it('epsConstraint: removing the kept objective falls back to 0', () => {
    const p = three();
    p.method = { id: 'epsConstraint', keep: 1, bounds: [{ objective: 0, rel: '>=', value: '1' }] };
    const r = removeObjective(p, 1).method;
    expect(r.id === 'epsConstraint' && r.keep).toBe(0);
  });
  it('epsConstraint: the fallback kept objective loses its own bound', () => {
    const p = three();
    p.method = { id: 'epsConstraint', keep: 1, bounds: [{ objective: 0, rel: '>=', value: '1' }, { objective: 2, rel: '<=', value: '5' }] };
    const r = removeObjective(p, 1).method;
    if (r.id !== 'epsConstraint') throw new Error();
    expect(r.keep).toBe(0);
    expect(r.bounds).toEqual([{ objective: 1, rel: '<=', value: '5' }]);
  });
});

describe('runModm cross-field validation', () => {
  const inconsistent = (mut: (p: ReturnType<typeof emptyModm>) => void, field: string) => {
    const p = addObjective(emptyModm(), 'f2');
    mut(p);
    const r = runModm(p, opts);
    expect(r.outcome).toBeUndefined();
    expect(engine.solveModm).not.toHaveBeenCalled();
    expect(r.issues[0]).toMatchObject({ code: 'modm.problem.inconsistent', params: { field } });
  };
  it('weights length', () => inconsistent((p) => { p.method = { id: 'weighting', weights: ['1'], normalize: false }; }, 'method.weights'));
  it('lexicographic not a permutation', () => inconsistent((p) => { p.method = { id: 'lexicographic', order: [0, 0] }; }, 'method.order'));
  it('lexicographic out of range', () => inconsistent((p) => { p.method = { id: 'lexicographic', order: [0, 5] }; }, 'method.order'));
  it('eps keep out of range', () => inconsistent((p) => { p.method = { id: 'epsConstraint', keep: 2, bounds: [] }; }, 'method.keep'));
  it('eps bound out of range', () => inconsistent((p) => { p.method = { id: 'epsConstraint', keep: 0, bounds: [{ objective: 9, rel: '>=', value: '1' }] }; }, 'method.bounds'));
  it('eps keep negative', () => inconsistent((p) => { p.method = { id: 'epsConstraint', keep: -1, bounds: [] }; }, 'method.keep'));
  it('eps bound negative', () => inconsistent((p) => { p.method = { id: 'epsConstraint', keep: 0, bounds: [{ objective: -1, rel: '>=', value: '1' }] }; }, 'method.bounds'));
  it('over-long coefficients', () => inconsistent((p) => { p.system[0]!.coeffs.push('1'); }, 'system'));
});

describe('runModm settings', () => {
  it('uses the problem artificial setting over the option', () => {
    const p = emptyModm();
    p.artificial = 'twoPhase';
    runModm(p, { ...opts, artificial: 'bigM' });
    expect(vi.mocked(engine.solveModm).mock.calls[0]![2].artificial).toBe('twoPhase');
  });
  it('ignores a blank weight on a side that is not unwanted', () => {
    const p = addGoal(emptyModm(), 'g');
    p.goals[0]!.weightPlus = '';
    const r = runModm(p, opts);
    expect(r.issues).toEqual([]);
    expect(engine.solveModm).toHaveBeenCalledTimes(1);
  });
  it('still requires the weight of an unwanted side', () => {
    const p = addGoal(emptyModm(), 'g');
    p.goals[0]!.weightMinus = '';
    expect(runModm(p, opts).issues[0]!.params).toMatchObject({ field: 'weightMinus' });
  });
});

describe('what reaches the engine', () => {
  const call = () => {
    const c = vi.mocked(engine.solveModm).mock.calls[0]!;
    return { model: c[0], method: c[1], options: c[2] };
  };
  it('the parsed model: exact rationals, names, integer flags, rows and goals', () => {
    const p = addGoal(addObjective(emptyModm(), 'f2'), 'g1');
    p.variables = [{ name: 'a', integer: true }, { name: 'b', integer: false }];
    p.objectives[0] = { name: 'profit', sense: 'min', coeffs: ['1/2', '۳'] };
    p.objectives[1]!.coeffs = ['-0.25', '0'];
    p.system[0] = { coeffs: ['2', '1/3'], rel: '>=', rhs: '7' };
    p.goals[0] = { ...p.goals[0]!, coeffs: ['4', '5'], rel: '<=', target: '1.5', unwantedMinus: false, unwantedPlus: true, priority: 3, weightMinus: 'zz', weightPlus: '2/5' };
    p.method = { id: 'weighting', weights: ['1', '1'], normalize: true };
    const r = runModm(p, opts);
    expect(r.issues).toEqual([]);
    const { model } = call();
    expect(r.model).toBe(model);
    expect(model.varNames).toEqual(['a', 'b']);
    expect(model.integer).toEqual([true, false]);
    expect(model.objectives).toEqual([
      { name: 'profit', sense: 'min', coeffs: [q(1, 2), q(3)] },
      { name: 'f2', sense: 'max', coeffs: [q(-1, 4), q(0)] },
    ]);
    expect(model.system).toEqual([{ coeffs: [q(2), q(1, 3)], rel: '>=', rhs: q(7) }]);
    expect(model.goals).toEqual([{
      name: 'g1', coeffs: [q(4), q(5)], rel: '<=', target: q(3, 2), unwanted: { minus: false, plus: true }, priority: 3,
      weightMinus: q(1), // the side that is not unwanted: a bad entry is ignored, 1 is used
      weightPlus: q(2, 5),
    }]);
  });
  it('global criterion keeps p (1 and 2 stay distinct)', () => {
    for (const pp of [1, 2] as const) {
      vi.mocked(engine.solveModm).mockClear();
      const p = emptyModm();
      p.method = { id: 'globalCriterion', p: pp };
      runModm(p, opts);
      expect(call().method).toEqual({ id: 'globalCriterion', p: pp });
    }
  });
  it('lexicographic keeps the order as given', () => {
    const p = addObjective(addObjective(emptyModm(), 'f2'), 'f3');
    p.method = { id: 'lexicographic', order: [2, 0, 1] };
    runModm(p, opts);
    expect(call().method).toEqual({ id: 'lexicographic', order: [2, 0, 1] });
  });
  it.each(['priorityTableau', 'sequential', 'both'] as const)('goal mode %s reaches the engine', (mode) => {
    const p = addGoal(emptyModm(), 'g1');
    p.method = { id: 'goal', mode };
    runModm(p, opts);
    expect(call().method).toEqual({ id: 'goal', mode });
  });
  it('weighting and ε-constraint values are parsed to rationals', () => {
    const p = addObjective(emptyModm(), 'f2');
    p.method = { id: 'weighting', weights: ['1/4', '0.75'], normalize: true };
    runModm(p, opts);
    expect(call().method).toEqual({ id: 'weighting', weights: [q(1, 4), q(3, 4)], normalize: true });
    vi.mocked(engine.solveModm).mockClear();
    p.method = { id: 'epsConstraint', keep: 1, bounds: [{ objective: 0, rel: '>=', value: '2.5' }] };
    runModm(p, opts);
    expect(call().method).toEqual({ id: 'epsConstraint', keep: 1, bounds: [{ objective: 0, rel: '>=', value: q(5, 2) }] });
  });
});

describe('engine exceptions', () => {
  it('a throwing solveModm becomes the error issue modm.engineError, not a crash', () => {
    vi.mocked(engine.solveModm).mockImplementationOnce(() => { throw new Error('Active-set QP did not terminate'); });
    const r = runModm(emptyModm(), opts);
    expect(r.outcome).toBeUndefined();
    expect(r.issues).toEqual([{ code: 'modm.engineError', severity: 'error', params: { detail: 'Active-set QP did not terminate' } }]);
  });
});
