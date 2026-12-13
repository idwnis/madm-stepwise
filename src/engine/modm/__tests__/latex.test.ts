import { describe, expect, it } from 'vitest';
import { lpLatex, modelLatex } from '../latex';
import { q } from '../rational';
import type { LP } from '../types';
import { ex2_2, ex2_10, ex2_11, ex2_12, ex2_13 } from '../__fixtures__/ch2';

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
  it('Ex 2-10 lists all four integer variables on one line, after the non-negativity line', () => {
    const s = modelLatex(ex2_10.model);
    expect(s).toContain('& x_1, x_2, x_3, x_4 \\ge 0 \\\\\n& x_1, x_2, x_3, x_4 \\in \\mathbb{Z}');
  });
  it('only the integer variables of a mixed model are in the Z line; a continuous model has none', () => {
    const mixed = modelLatex({ ...ex2_2.model, integer: [false, true] });
    expect(mixed).toContain('& x_2 \\in \\mathbb{Z}');
    expect(mixed).not.toContain('x_1 \\in');
    expect(mixed).not.toContain('x_1, x_2 \\in');
    expect(modelLatex(ex2_2.model)).not.toContain('mathbb{Z}');
  });
  it('Ex 2-11: decimal coefficients print as exact fractions, d_{10} / d_{11} take braces', () => {
    const s = modelLatex(ex2_11.model);
    expect(s).toContain('P_{4}: x_4 + x_5 - \\frac{3}{5}x_6 - \\frac{3}{5}x_7 + d_5^- - d_5^+ = 0');
    expect(s).toContain('P_{7}: \\frac{37}{500}x_1 + \\frac{23}{125}x_2 + \\frac{6}{25}x_3 + \\frac{9}{100}x_4 + \\frac{8}{25}x_5 + \\frac{3}{25}x_6 + \\frac{13}{100}x_7 + \\frac{11}{100}x_8 + \\frac{2}{25}x_9 + \\frac{3}{20}x_{10} + d_{10}^- - d_{10}^+ = 20000');
    expect(s).toContain('P_{8}: x_1 + x_2 + x_3 + x_4 + x_5 + x_6 + x_7 + x_8 + x_9 + x_{10} + d_{11}^- - d_{11}^+ = 5000');
    expect(s).toContain('x_1, x_2, x_3, x_4, x_5, x_6, x_7, x_8, x_9, x_{10} \\ge 0');
    expect(s).not.toContain('mathbb{Z}');
  });
  it('Ex 2-11 achievement function: two-sided goals penalise both deviations, one level each', () => {
    expect(modelLatex(ex2_11.model)).toContain(
      '\\min Z = P_{1}(d_1^- + d_2^+) + P_{2}(d_3^-) + P_{3}(d_4^+) + P_{4}(d_5^- + d_5^+ + d_6^- + d_6^+ + d_7^- + d_7^+) + P_{5}(d_8^+) + P_{6}(d_9^-) + P_{7}(d_{10}^-) + P_{8}(d_{11}^-)',
    );
  });
  it('Ex 2-12 and 2-13 achievement functions; 2-13 adds the P5 equality row', () => {
    const base = '\\min Z = P_{1}(d_1^-) + P_{2}(d_2^+) + P_{3}(d_3^+) + P_{4}(d_4^-)';
    expect(modelLatex(ex2_12.model)).toContain(base + ' \\\\\n& \\text{s.t.}');
    expect(modelLatex(ex2_12.model)).not.toContain('P_{5}');
    const s = modelLatex(ex2_13.model);
    expect(s).toContain(base + ' + P_{5}(d_5^- + d_5^+)');
    expect(s).toContain('P_{5}: x_1 - x_2 + d_5^- - d_5^+ = 0');
  });
});
