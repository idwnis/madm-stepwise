import { describe, expect, it } from 'vitest';
import { lpLatex, modelLatex } from '../latex';
import { q } from '../rational';
import type { LP } from '../types';
import { ex2_2, ex2_10, ex2_12 } from '../__fixtures__/ch2';

const lp: LP = {
  sense: 'max',
  c: [q(10), q(5)],
  varNames: ['x1', 'x2'],
  rows: [
    { coeffs: [q(1), q(1)], rel: '<=', rhs: q(10) },
    { coeffs: [q(2), q(3)], rel: '<=', rhs: q(20) },
    { coeffs: [q(1), q(0)], rel: '<=', rhs: q(7) },
    { coeffs: [q(3), q(2)], rel: '>=', rhs: q(18) },
  ],
};

describe('lpLatex', () => {
  it('prints the book layout', () => {
    const s = lpLatex(lp, 'f_2');
    expect(s).toContain('\\max f_2 = 10x_1 + 5x_2');
    expect(s).toContain('3x_1 + 2x_2 \\ge 18');
    expect(s).toContain('\\text{s.t.}');
    expect(s).toContain('x_1 \\le 7');
    expect(s).toContain('x_1, x_2 \\ge 0');
  });
  it('coefficient 1, -1, 0 and fractions', () => {
    const s = lpLatex({ sense: 'min', c: [q(1), q(-1), q(0), q(4, 7)], varNames: ['x1', 'x2', 'x3', 'x4'], rows: [] });
    expect(s).toContain('\\min z = x_1 - x_2 + \\frac{4}{7}x_4');
  });
});

describe('modelLatex', () => {
  it('Ex 2-2 shows both objectives and the system', () => {
    const s = modelLatex(ex2_2.model);
    expect(s).toContain('\\max f_1 = 3x_1 + 2x_2');
    expect(s).toContain('\\max f_2 = 10x_1 + 5x_2');
    expect(s).toContain('x_1 + x_2 \\le 10');
  });
  it('Ex 2-12 shows goals with deviations', () => {
    const s = modelLatex(ex2_12.model);
    expect(s).toContain('30x_1 + 70x_2 + d_1^- - d_1^+ = 420');
  });
  it('negative leading coefficient', () => {
    expect(modelLatex({ ...ex2_2.model, objectives: [{ name: 'f', sense: 'max', coeffs: [q(-1), q(1)] }] })).toContain('\\max f_1 = - x_1 + x_2');
  });
  it('Ex 2-10 shows integer marker and a P5 goal row', () => {
    const s = modelLatex(ex2_10.model);
    expect(s).toContain('\\in \\mathbb{Z}');
    expect(s).toContain('P_{5}: x_1 + d_5^- - d_5^+ = 6');
  });
  it('Ex 2-10 shows the achievement function with the P5 weights, as the book does', () => {
    const s = modelLatex(ex2_10.model);
    expect(s).toContain('\\min Z = P_{1}(d_1^-) + P_{2}(d_2^-) + P_{3}(d_3^+) + P_{4}(d_4^+) + P_{5}(6d_5^- + 12d_6^- + 5d_7^- + 10d_8^-)');
  });
  it('a goal-free model has no achievement function', () => {
    expect(modelLatex(ex2_2.model)).not.toContain('Z =');
  });
  it('negative target', () => {
    const m = { ...ex2_12.model, goals: [{ ...ex2_12.model.goals[0]!, target: q(-3) }] };
    expect(modelLatex(m)).toContain('= - 3');
  });
});
