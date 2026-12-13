import type { Issue, LabelRef, Outcome, Step } from '../../core/types';
import { err, fail, keyLabel, succeed } from '../../core/outcome';
import { absQ, add, div, isZero, mul, neg, q, type Q } from '../rational';
import { linearLatex, lpLatex, qLatex } from '../latex';
import { solveQPExact } from '../qp';
import type { LP, ModmModel, ModmOptions, ModmResult } from '../types';
import { newBBBudget, type BBBudget } from '../branchAndBound';
import { anyInteger, failLP, finalResult, fmt, modelStep, pushPlot, resultStep, solveStep, transformedStep } from './common';

/**
 * The relative deviation of each objective from its ideal, as an affine form
 * dᵢ(x) = uᵢ·x + kᵢ: (fᵢ* − fᵢ) / |fᵢ*| for Max, (fᵢ − fᵢ*) / |fᵢ*| for Min
 * (the book’s (fᵢ* − fᵢ) / fᵢ* when fᵢ* > 0).
 */
function relativeDeviations(m: ModmModel, ideals: Q[]): { u: Q[]; k: Q; scale: Q }[] {
  return m.objectives.map((f, i) => {
    const fstar = ideals[i]!;
    const scale = absQ(fstar);
    const dir = f.sense === 'max' ? q(-1) : q(1);
    return {
      u: m.varNames.map((_, j) => div(mul(dir, f.coeffs[j] ?? q(0)), scale)),
      k: div(mul(neg(dir), fstar), scale),
      scale,
    };
  });
}

/**
 * Global criterion: find each ideal fᵢ* (one LP each), then Min Σ dᵢᵖ.
 * p = 1 is an LP: it minimises the linear part, and the criterion is that
 * value plus the constant Σ kᵢ. p = 2 is a convex QP (½xᵀHx + cᵀx with
 * H = 2Σuᵢuᵢᵀ, c = 2Σkᵢuᵢ, constant Σkᵢ²), solved by the active-set method;
 * it has no branch-and-bound, so integer variables are refused.
 */
export function globalCriterion(m: ModmModel, p: 1 | 2, o: ModmOptions): Outcome<ModmResult> {
  if (p !== 1 && p !== 2) return fail([err('modm.invalidMethod', { field: 'p' })]);
  if (p === 2 && anyInteger(m.integer)) return fail([err('modm.bb.qpInteger')]);
  const steps: Step[] = [modelStep(m)];
  const issues: Issue[] = [];
  const ideals: Q[] = [];
  const budget = newBBBudget(); // one branch-and-bound budget for the ideals and the final LP
  for (let i = 0; i < m.objectives.length; i++) {
    const f = m.objectives[i]!;
    const lp: LP = { sense: f.sense, c: f.coeffs, varNames: m.varNames, rows: m.system };
    const solved = solveStep(`ideal${i + 1}`, 'modm.step.idealLP', lp, o, { objective: f.name, index: i }, true, m.integer, budget);
    steps.push(solved.step);
    issues.push(...solved.issues);
    if (solved.sol.status !== 'optimal') return failLP(solved.sol, steps, issues);
    if (isZero(solved.sol.value!)) return fail([...issues, err('modm.zeroIdeal', { objective: f.name, index: i })], steps);
    ideals.push(solved.sol.value!);
  }
  const devs = relativeDeviations(m, ideals);
  const idealsText = m.objectives.map((f, i) => `${f.name}* = ${fmt(ideals[i]!, o)}`).join('; ');
  return p === 1 ? linear(m, devs, idealsText, steps, issues, o, budget) : quadratic(m, ideals, devs, idealsText, steps, o);
}

type Devs = ReturnType<typeof relativeDeviations>;

const SUBSCRIPT = '₀₁₂₃₄₅₆₇₈₉';
/** `x1` → `x₁`, `x10` → `x₁₀`; other (typed) names are kept as they are. */
const subscripted = (name: string): string => {
  const m = /^([A-Za-z]+)(\d+)$/.exec(name);
  return m ? m[1]! + [...m[2]!].map((d) => SUBSCRIPT[Number(d)]).join('') : name;
};

function linear(m: ModmModel, devs: Devs, idealsText: string, steps: Step[], issues: Issue[], o: ModmOptions, budget: BBBudget): Outcome<ModmResult> {
  const c = m.varNames.map((_, j) => devs.reduce((s, d) => add(s, d.u[j]!), q(0)));
  const constant = devs.reduce((s, d) => add(s, d.k), q(0));
  const lp: LP = { sense: 'min', c, varNames: m.varNames, rows: m.system };
  steps.push(transformedStep(lp, 'modm.explain.globalCriterion', { p: 1, ideals: idealsText, constant: fmt(constant, o) }));
  const solved = solveStep('lp', 'modm.step.solveLP', lp, o, {}, false, m.integer, budget);
  steps.push(solved.step);
  issues.push(...solved.issues);
  if (solved.sol.status !== 'optimal') return failLP(solved.sol, steps, issues);

  const r = finalResult(m, solved.sol.x!, add(constant, solved.sol.value!));
  pushPlot(steps, m, r.x);
  steps.push(resultStep(m, r, 'modm.explain.globalCriterionResult', o, { p: 1 }));
  return succeed(r, steps, issues);
}

/** `\left(\frac{f* − (c·x)}{|f*|}\right)^2` per objective, summed. */
function criterionLatex(m: ModmModel, ideals: Q[], devs: Devs): string {
  return m.objectives
    .map((f, i) => {
      const lin = `\\left(${linearLatex(f.coeffs, m.varNames)}\\right)`;
      const num = f.sense === 'max' ? `${qLatex(ideals[i]!)} - ${lin}` : `${lin} - \\left(${qLatex(ideals[i]!)}\\right)`;
      return `\\left(\\frac{${num}}{${qLatex(devs[i]!.scale)}}\\right)^2`;
    })
    .join(' + ');
}

function quadratic(m: ModmModel, ideals: Q[], devs: Devs, idealsText: string, steps: Step[], o: ModmOptions): Outcome<ModmResult> {
  const n = m.varNames.length;
  const two = q(2);
  const H = m.varNames.map((_, a) => m.varNames.map((_, b) => devs.reduce((s, d) => add(s, mul(two, mul(d.u[a]!, d.u[b]!))), q(0))));
  const c = m.varNames.map((_, j) => devs.reduce((s, d) => add(s, mul(two, mul(d.k, d.u[j]!))), q(0)));
  const constant = devs.reduce((s, d) => add(s, mul(d.k, d.k)), q(0));
  const lp: LP = { sense: 'min', c, varNames: m.varNames, rows: m.system };
  steps.push({
    ...transformedStep(lp, 'modm.explain.globalCriterion', { p: 2, ideals: idealsText, constant: fmt(constant, o) }),
    formula: lpLatex(lp, 'Z', criterionLatex(m, ideals, devs)),
  });

  const qp = solveQPExact(H, c, m.system, o.artificial);
  steps.push({
    id: 'qpStart',
    titleKey: 'modm.step.qpStart',
    tableaux: qp.start.iterations,
    explanation: qp.start.status === 'optimal' ? { key: 'modm.explain.qpStart', params: { x: qp.start.x!.map((v) => fmt(v, o)).join(', ') } } : { key: 'modm.explain.lpInfeasible', params: {} },
  });
  if (qp.status === 'infeasible') return failLP(qp.start, steps);

  // constraint names: the system rows, then xⱼ ≥ 0 (x1 → x₁, as variable labels are shown elsewhere)
  const conName = (i: number) => (i < m.system.length ? (m.system[i]!.label ?? `(${i + 1})`) : `${subscripted(m.varNames[i - m.system.length]!)} ≥ 0`);
  steps.push({
    id: 'qp',
    titleKey: 'modm.step.qp',
    explanation: { key: 'modm.qp.notSimplex', params: { iterations: qp.steps.length } },
    tables: [
      {
        id: 'activeSet',
        titleKey: 'modm.table.activeSet',
        cornerKey: 'modm.col.iteration',
        rowLabels: qp.steps.map((_, k) => keyLabel(`n.${k + 1}`)),
        colLabels: [...m.varNames.map((_, index): LabelRef => ({ kind: 'var', index })), keyLabel('modm.col.activeSet'), keyLabel('modm.col.multipliers')],
        values: qp.steps.map((s) => [
          ...s.x.map((v) => fmt(v, o)),
          s.active.map(conName).join(', ') || '∅',
          s.multipliers.map((v) => fmt(v, o)).join(', ') || '—',
        ]),
      },
    ],
  });
  if (qp.status === 'unbounded') return fail([err('modm.unbounded')], steps);

  const x = qp.x!.slice(0, n);
  const r = finalResult(m, x, add(qp.value!, constant));
  pushPlot(steps, m, r.x);
  steps.push(resultStep(m, r, 'modm.explain.globalCriterionResult', o, { p: 2 }));
  return succeed(r, steps);
}
