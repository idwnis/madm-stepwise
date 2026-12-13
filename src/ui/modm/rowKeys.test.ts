import { describe, it, expect } from 'vitest';
import { emptyModm, type ModmProblem } from '../../problem/modm/model';
import { addConstraint, addGoal, addObjective, addVariable, removeObjective, removeVariable } from '../../problem/modm/ops';
import { carryRowKeys, rowKeys } from './rowKeys';

/** Applies an edit the way the editor does: the new problem inherits the keys of the old one. */
const step = (p: ModmProblem, f: (p: ModmProblem) => ModmProblem) => { const n = f(p); carryRowKeys(p, n); return n; };

describe('row keys', () => {
  it('a removed objective takes its key with it; the others keep theirs', () => {
    let p = emptyModm();
    p = step(p, (q) => addObjective(q, 'f2'));
    p = step(p, (q) => addObjective(q, 'f3'));
    const before = rowKeys(p).objectives;
    expect(new Set(before).size).toBe(3);
    const after = rowKeys(step(p, (q) => removeObjective(q, 0))).objectives;
    expect(after).toEqual([before[1], before[2]]);
  });

  it('an edited row keeps its key, an added row gets a new one', () => {
    let p = step(emptyModm(), addConstraint);
    const before = rowKeys(p).system;
    p = step(p, (q) => ({ ...q, system: q.system.map((r, i) => (i === 0 ? { ...r, rhs: '7' } : r)) }));
    p = step(p, addConstraint);
    const after = rowKeys(p).system;
    expect(after.slice(0, 2)).toEqual(before);
    expect(before).not.toContain(after[2]);
  });

  it('removing a variable keeps the other variables\' and every row\'s keys', () => {
    let p = step(emptyModm(), (q) => addVariable(q, 'x3'));
    p = step(p, (q) => addGoal(q, 'G1'));
    const before = rowKeys(p);
    const after = rowKeys(step(p, (q) => removeVariable(q, 1)));
    expect(after.variables).toEqual([before.variables[0], before.variables[2]]);
    expect(after.objectives).toEqual(before.objectives);
    expect(after.goals).toEqual(before.goals);
  });

  it('the same problem object (undo, redo) always gives the same keys', () => {
    const p = emptyModm();
    const n = step(p, (q) => addObjective(q, 'f2'));
    expect(rowKeys(p)).toBe(rowKeys(p));
    expect(rowKeys(n).objectives[0]).toBe(rowKeys(p).objectives[0]);
  });
});
