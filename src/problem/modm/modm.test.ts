import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as engine from '../../engine/modm';
import { emptyModm } from './model';
import { addGoal, addObjective, addVariable, removeObjective, removeVariable } from './ops';
import { runModm } from './run';
import { decodeProblem, encodeProblem, fromJSON, isModm, toJSON } from '../share';
import { blankProblem } from '../model';
import type { ModmOptions } from '../../engine/modm/types';

vi.mock('../../engine/modm', async (orig) => {
  const m = await orig<typeof import('../../engine/modm')>();
  return { ...m, solveModm: vi.fn(m.solveModm) };
});

const opts: ModmOptions = { rounding: { mode: 'precise' } as never, artificial: 'bigM' };
beforeEach(() => { vi.mocked(engine.solveModm).mockClear(); });

describe('save and share', () => {
  const p = addGoal(addObjective(emptyModm('en'), 'f2'), 'g1');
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
