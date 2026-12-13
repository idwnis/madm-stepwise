import type { Q } from './rational';
import type { LP, LinRow, ModmModel, Rel } from './types';

const REL: Record<Rel, string> = { '<=': '\\le', '>=': '\\ge', '=': '=' };

/** `x1` → `x_1`, `x10` → `x_{10}`; other names are kept as they are. */
export function varLatex(name: string): string {
  const m = /^([A-Za-z]+)(\d+)$/.exec(name);
  if (!m) return name;
  return m[2]!.length === 1 ? `${m[1]}_${m[2]}` : `${m[1]}_{${m[2]}}`;
}

/** Exact magnitude of a rational as LaTeX: `5`, `\frac{4}{7}`. */
function magnitude(a: Q): string {
  const n = a.n < 0n ? -a.n : a.n;
  return a.d === 1n ? n.toString() : `\\frac{${n}}{${a.d}}`;
}

export function qLatex(a: Q): string {
  return (a.n < 0n ? '- ' : '') + magnitude(a);
}

/** A linear form `3x_1 - x_2 + \frac{4}{7}x_3`; 1 prints bare, 0 is omitted. */
export function linearLatex(coeffs: Q[], names: string[]): string {
  let out = '';
  coeffs.forEach((c, j) => {
    if (c.n === 0n) return;
    const neg = c.n < 0n;
    const mag = c.d === 1n && (c.n === 1n || c.n === -1n) ? '' : magnitude(c);
    const term = `${mag}${varLatex(names[j] ?? `x${j + 1}`)}`;
    out += out === '' ? (neg ? `- ${term}` : term) : ` ${neg ? '-' : '+'} ${term}`;
  });
  return out === '' ? '0' : out;
}

const dLatex = (k: number) => (k < 10 ? `d_${k}` : `d_{${k}}`);

const rowLatex = (r: LinRow, names: string[]) => `${linearLatex(r.coeffs, names)} ${REL[r.rel]} ${qLatex(r.rhs)}`;

const block = (lines: string[]) => `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}`;

function nonNeg(names: string[], integer?: boolean[]): string[] {
  const out = [`& ${names.map(varLatex).join(', ')} \\ge 0`];
  const ints = names.filter((_, j) => integer?.[j]);
  if (ints.length) out.push(`& ${ints.map(varLatex).join(', ')} \\in \\mathbb{Z}`);
  return out;
}

/**
 * A single-objective LP in the book layout. `objective` is the objective's
 * LaTeX name (default `z`); `body` replaces the linear form `c·x` (e.g. a quadratic criterion).
 */
export function lpLatex(lp: LP, objective = 'z', body?: string): string {
  const lines = [`& \\${lp.sense === 'max' ? 'max' : 'min'} ${objective} = ${body ?? linearLatex(lp.c, lp.varNames)}`];
  if (lp.rows.length) {
    lines.push('& \\text{s.t.}');
    for (const r of lp.rows) lines.push(`& \\quad ${rowLatex(r, lp.varNames)}`);
  }
  lines.push(...nonNeg(lp.varNames));
  return block(lines);
}

/**
 * The goals' achievement function as the book prints it:
 * `\min Z = P_{1}(d_1^-) + … + P_{5}(6d_5^- + 12d_6^-)`, each level's unwanted
 * deviations with their weights (1 printed bare); null when no goal has one.
 */
function achievementLatex(m: ModmModel): string | null {
  const priorities = [...new Set(m.goals.map((g) => g.priority))].sort((a, b) => a - b);
  const levels = priorities.flatMap((p) => {
    const coeffs: Q[] = [];
    const names: string[] = [];
    m.goals.forEach((g, i) => {
      if (g.priority !== p) return;
      if (g.unwanted.minus) (coeffs.push(g.weightMinus), names.push(`${dLatex(i + 1)}^-`));
      if (g.unwanted.plus) (coeffs.push(g.weightPlus), names.push(`${dLatex(i + 1)}^+`));
    });
    const body = linearLatex(coeffs, names);
    return body === '0' ? [] : [`P_{${p}}(${body})`];
  });
  return levels.length ? `& \\min Z = ${levels.join(' + ')}` : null;
}

/** The whole multi-objective / goal model in the book layout. */
export function modelLatex(m: ModmModel): string {
  const lines: string[] = [];
  m.objectives.forEach((o, i) => {
    lines.push(`& \\${o.sense === 'max' ? 'max' : 'min'} f_${i + 1} = ${linearLatex(o.coeffs, m.varNames)}`);
  });
  const achievement = achievementLatex(m);
  if (achievement) lines.push(achievement);
  if (m.system.length || m.goals.length) lines.push('& \\text{s.t.}');
  for (const r of m.system) lines.push(`& \\quad ${rowLatex(r, m.varNames)}`);
  m.goals.forEach((g, i) => {
    const k = i + 1;
    const lhs = linearLatex(g.coeffs, m.varNames);
    lines.push(`& \\quad P_{${g.priority}}: ${lhs} + ${dLatex(k)}^- - ${dLatex(k)}^+ = ${qLatex(g.target)}`);
  });
  lines.push(...nonNeg(m.varNames, m.integer));
  return block(lines);
}
