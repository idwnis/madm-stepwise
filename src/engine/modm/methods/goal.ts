import type { Issue, LabelRef, Outcome, Step } from '../../core/types';
import { err, fail, keyLabel, succeed } from '../../core/outcome';
import { cmp, isZero, q, sign, sub, type Q } from '../rational';
import { linearLatex, qLatex, varLatex } from '../latex';
import { solvePriorityLP } from '../priorityTableau';
import type { Goal, LinRow, LP, ModmMethod, ModmModel, ModmOptions, ModmResult, PriorityLP, Rel } from '../types';
import { anyInteger, evalLin, failLP, finalResult, fmt, modelStep, pushPlot, resultStep, solveStep } from './common';
import { BB_NODE_LIMIT, bbFailKey, bbIssues, bbStopNotes, branchAndBound, newBBBudget, type BBBudget, type Relaxation } from '../branchAndBound';

export type GoalMode = Extract<ModmMethod, { id: 'goal' }>['mode'];

const ZERO = q(0);
const REL: Record<Rel, string> = { '<=': '\\le', '>=': '\\ge', '=': '=' };

/** Deviations of an achieved value from a goal's target: d⁻ = under-, d⁺ = over-achievement. */
export function deviations(goal: Pick<Goal, 'target'>, achieved: Q): { minus: Q; plus: Q } {
  const diff = sub(achieved, goal.target);
  return sign(diff) < 0 ? { minus: sub(goal.target, achieved), plus: ZERO } : { minus: ZERO, plus: diff };
}

/** The deviations a goal of this kind should avoid (book table, p.111): ≥ → d⁻, ≤ → d⁺, = → both. */
export function defaultUnwanted(rel: Rel): { minus: boolean; plus: boolean } {
  return { minus: rel !== '<=', plus: rel !== '>=' };
}

const dName = (i: number, s: '-' | '+') => `d_${i < 10 ? i : `{${i}}`}^${s}`;

/** Distinct goal priorities, most important first. */
const priorityList = (m: ModmModel): number[] => [...new Set(m.goals.map((g) => g.priority))].sort((a, b) => a - b);

/**
 * The goal model as a multi-priority LP: columns x…, then dᵢ⁻, dᵢ⁺ per goal;
 * system rows first, then one `=` row per goal (`fᵢ(x) + dᵢ⁻ − dᵢ⁺ = target`);
 * one level per distinct priority, weighting that level's unwanted deviations.
 * `initialBasis` names each goal row's d⁻ (d⁺ for a negative target), so mode A
 * always starts from the book's basis.
 */
export function buildGoalLP(m: ModmModel): PriorityLP {
  const n = m.varNames.length;
  const k = m.goals.length;
  const N = n + 2 * k;
  const pad = (coeffs: Q[]) => Array.from({ length: N }, (_, j) => (j < n ? (coeffs[j] ?? ZERO) : ZERO));
  const varNames = [...m.varNames, ...m.goals.flatMap((_, i) => [dName(i + 1, '-'), dName(i + 1, '+')])];
  const rows: LinRow[] = [
    ...m.system.map((r) => ({ ...r, coeffs: pad(r.coeffs) })),
    ...m.goals.map((g, i): LinRow => {
      const coeffs = pad(g.coeffs);
      coeffs[n + 2 * i] = q(1);
      coeffs[n + 2 * i + 1] = q(-1);
      return { coeffs, rel: '=', rhs: g.target, label: g.name };
    }),
  ];
  const levels = priorityList(m).map((p) => {
    const w: Q[] = new Array<Q>(N).fill(ZERO);
    m.goals.forEach((g, i) => {
      if (g.priority !== p) return;
      if (g.unwanted.minus) w[n + 2 * i] = g.weightMinus;
      if (g.unwanted.plus) w[n + 2 * i + 1] = g.weightPlus;
    });
    return w;
  });
  // Each goal row starts with its own deviation basic, as in the book (all d⁻ basic): d⁻, or d⁺ when a
  // negative target flips the row. Without this, a decision column that is a unit column of the row
  // (x in only that goal, coefficient 1) could be picked first. System rows keep the default (−1).
  const initialBasis = [...m.system.map(() => -1), ...m.goals.map((g, i) => n + 2 * i + (sign(g.target) < 0 ? 1 : 0))];
  return { rows, varNames, levels, initialBasis };
}

/** `same` iff the achievement vectors are equal; when they are but x differs, the altOptima note. */
export function goalAgreement(a: ModmResult, b: ModmResult): { same: boolean; note?: string } {
  const eq = (u: Q[] = [], v: Q[] = []) => u.length === v.length && u.every((x, i) => cmp(x, v[i]!) === 0);
  if (!eq(a.achievement, b.achievement)) return { same: false };
  return eq(a.x, b.x) ? { same: true } : { same: true, note: 'modm.goal.altOptima' };
}

function goalLPLatex(p: PriorityLP, priorities: number[]): string {
  const levels = p.levels.map((w, k) => `P_{${priorities[k]}}\\left(${linearLatex(w, p.varNames)}\\right)`);
  const lines = [`& \\operatorname{lex\\,min} \\left[ ${levels.join(',\\ ')} \\right]`, '& \\text{s.t.}'];
  for (const r of p.rows) lines.push(`& \\quad ${linearLatex(r.coeffs, p.varNames)} ${REL[r.rel]} ${qLatex(r.rhs)}`);
  lines.push(`& ${p.varNames.map(varLatex).join(', ')} \\ge 0`);
  return `\\begin{aligned}\n${lines.join(' \\\\\n')}\n\\end{aligned}`;
}

type Run = { ok: true; x: Q[]; achievement: Q[]; steps: Step[]; issues: Issue[] } | { ok: false; fail: Outcome<ModmResult> };

/**
 * Mode A: one multi-priority tableau (Lee). With integer variables, the
 * tableau is the relaxation of a branch-and-bound on the achievement vector.
 */
function runPriority(p: PriorityLP, priorities: number[], o: ModmOptions, before: Step[], integer: boolean[], budget: BBBudget): Run {
  if (anyInteger(integer)) return runPriorityInteger(p, priorities, o, before, integer, budget);
  const sol = solvePriorityLP(p);
  const optimal = sol.status === 'optimal';
  const step: Step = {
    id: 'priorityTableau',
    titleKey: 'modm.step.goalPriority',
    tableaux: sol.iterations,
    explanation: optimal
      ? { key: 'modm.explain.goalAchievement', params: { achievement: achievementText(sol.achievement!, priorities, o) } }
      : { key: 'modm.explain.lpInfeasible', params: {} },
  };
  // The priority simplex has no unbounded outcome: with non-negative weights (checked in
  // solveGoal) every level is bounded below by 0, so not optimal means infeasible.
  if (!optimal) return { ok: false, fail: fail([err('modm.infeasible')], [...before, step]) };
  return { ok: true, x: sol.x!, achievement: sol.achievement!, steps: [step], issues: [] };
}

function runPriorityInteger(p: PriorityLP, priorities: number[], o: ModmOptions, before: Step[], integer: boolean[], budget: BBBudget): Run {
  const bb = branchAndBound(
    (extra: LinRow[]): Relaxation => {
      const sol = solvePriorityLP(extra.length ? { ...p, rows: [...p.rows, ...extra] } : p);
      return { status: sol.status, ...(sol.x ? { x: sol.x } : {}), ...(sol.achievement ? { value: sol.achievement } : {}), iterations: sol.iterations };
    },
    integer,
    'min',
    BB_NODE_LIMIT,
    {},
    budget,
  );
  const best = bb.best;
  const step: Step = {
    id: 'priorityTableau',
    titleKey: 'modm.step.goalPriority',
    tableaux: bb.tree.iterations,
    tree: bb.tree,
    explanation: best
      ? { key: 'modm.explain.goalBB', params: { nodes: bb.nodes, achievement: achievementText(best.value!, priorities, o) } }
      : { key: bbFailKey(bb), params: { nodes: bb.nodes } },
    ...bbStopNotes(bb),
  };
  // as in runPriority, a relaxation is never unbounded: no incumbent without a stop means infeasible
  if (!best) return { ok: false, fail: fail(bb.stop ? bbIssues(bb) : [err('modm.infeasible')], [...before, step]) };
  return { ok: true, x: best.x!, achievement: best.value!, steps: [step], issues: bbIssues(bb) };
}

/**
 * Mode B: one LP per level, Min of that level's weighted deviations; earlier
 * levels fixed as `≤ achieved`. With integer variables each level's LP is
 * solved by branch-and-bound.
 */
function runSequential(p: PriorityLP, priorities: number[], o: ModmOptions, before: Step[], integer: boolean[], budget: BBBudget): Run {
  const steps: Step[] = [];
  const issues: Issue[] = [];
  const fixed: LinRow[] = [];
  const achievement: Q[] = [];
  let x: Q[] = [];
  for (let k = 0; k < p.levels.length; k++) {
    const lp: LP = { sense: 'min', c: p.levels[k]!, varNames: p.varNames, rows: [...p.rows, ...fixed] };
    const solved = solveStep(`level${k + 1}`, 'modm.step.goalLevel', lp, o, { level: priorities[k]! }, true, integer, budget);
    const { sol } = solved;
    steps.push(solved.step);
    issues.push(...solved.issues);
    // never unbounded (Min of non-negative weights over x, d ≥ 0): not optimal means infeasible
    if (sol.status !== 'optimal') return { ok: false, fail: failLP(sol, [...before, ...steps], issues) };
    achievement.push(sol.value!);
    x = sol.x!;
    // a level that weights nothing (no unwanted deviation) would fix the empty row 0 ≤ 0: skip it
    if (p.levels[k]!.every(isZero)) {
      solved.step.notes = [...(solved.step.notes ?? []), { key: 'modm.note.emptyLevel', params: { level: priorities[k]! } }];
      continue;
    }
    fixed.push({ coeffs: p.levels[k]!, rel: '<=', rhs: sol.value!, label: `P${priorities[k]}` });
  }
  return { ok: true, x, achievement, steps, issues };
}

const achievementText = (a: Q[], priorities: number[], o: ModmOptions) => a.map((v, k) => `P${priorities[k]} = ${fmt(v, o)}`).join(', ');

/** First problem in the goals' data (user input), or null. */
function goalIssue(m: ModmModel): Issue | null {
  const n = m.varNames.length;
  for (const g of m.goals) {
    if (g.coeffs.length !== n) return err('modm.goal.badCoeffs', { goal: g.name, expected: n });
    if (!Number.isInteger(g.priority) || g.priority < 1) return err('modm.goal.badPriority', { goal: g.name });
    if (sign(g.weightMinus) < 0 || sign(g.weightPlus) < 0) return err('modm.goal.badWeight', { goal: g.name });
  }
  return null;
}

/**
 * Goal programming with pre-emptive priorities. Mode 'priorityTableau' (A)
 * solves one multi-priority tableau; 'sequential' (B) one LP per level;
 * 'both' runs A then B, reports A's solution and compares the two.
 * Integer variables go through branch-and-bound in either mode.
 */
export function solveGoal(m: ModmModel, mode: GoalMode, o: ModmOptions): Outcome<ModmResult> {
  if (m.goals.length === 0) return fail([err('modm.noGoals')]);
  const issue = goalIssue(m);
  if (issue) return fail([issue]);
  if (mode !== 'priorityTableau' && mode !== 'sequential' && mode !== 'both') return fail([err('modm.invalidMethod', { field: 'mode' })]);
  const n = m.varNames.length;
  const p = buildGoalLP(m);
  const priorities = priorityList(m);
  const steps: Step[] = [
    modelStep(m),
    { id: 'transformed', titleKey: 'modm.step.goalLP', formula: goalLPLatex(p, priorities), explanation: { key: 'modm.explain.goalLP', params: { levels: p.levels.length } } },
  ];

  const runs: { x: Q[]; achievement: Q[] }[] = [];
  const issues: Issue[] = [];
  const budget = newBBBudget(); // one branch-and-bound budget for every level of both modes
  for (const run of mode === 'both' ? [runPriority, runSequential] : mode === 'priorityTableau' ? [runPriority] : [runSequential]) {
    const out = run(p, priorities, o, steps, m.integer, budget);
    if (!out.ok) return { ...out.fail, issues: [...issues, ...out.fail.issues] };
    steps.push(...out.steps);
    issues.push(...out.issues);
    runs.push({ x: out.x.slice(0, n), achievement: out.achievement });
  }

  const results = runs.map(({ x, achievement }): ModmResult => ({
    ...finalResult(m, x),
    deviations: m.goals.map((g) => deviations(g, evalLin(g.coeffs, x))),
    achievement,
  }));
  const r = results[0]!;
  if (mode === 'both') {
    r.agreement = goalAgreement(results[0]!, results[1]!);
    steps.push({
      id: 'agreement',
      titleKey: 'modm.step.goalAgreement',
      explanation: {
        key: r.agreement.same ? 'modm.explain.goalAgree' : 'modm.explain.goalDisagree',
        params: { achievementA: achievementText(results[0]!.achievement!, priorities, o), achievementB: achievementText(results[1]!.achievement!, priorities, o) },
      },
      tables: [
        {
          id: 'agreement',
          titleKey: 'modm.table.agreement',
          cornerKey: 'modm.col.quantity',
          rowLabels: [
            ...m.varNames.map((_, index): LabelRef => ({ kind: 'var', index })),
            ...priorities.map((pr) => keyLabel(`P${pr}`)),
          ],
          colLabels: [keyLabel('modm.col.modeA'), keyLabel('modm.col.modeB')],
          values: [...m.varNames.map((_, j) => results.map((x) => fmt(x.x[j]!, o))), ...priorities.map((_, k) => results.map((x) => fmt(x.achievement![k]!, o)))],
        },
      ],
      ...(r.agreement.note ? { notes: [{ key: r.agreement.note }] } : {}),
    });
  }

  pushPlot(steps, m, r.x);
  const result = resultStep(m, r, 'modm.explain.goalResult', o, { achievement: achievementText(r.achievement!, priorities, o) });
  result.tables!.push({
    id: 'deviations',
    titleKey: 'modm.table.deviations',
    cornerKey: 'modm.col.goal',
    rowLabels: m.goals.map((_, index): LabelRef => ({ kind: 'goal', index })),
    colLabels: [keyLabel('modm.col.dMinus'), keyLabel('modm.col.dPlus')],
    values: r.deviations!.map((d) => [fmt(d.minus, o), fmt(d.plus, o)]),
  });
  const unreachable = r.achievement!.flatMap((v, k) => (isZero(v) ? [] : [{ key: 'modm.goal.unreachable', params: { level: priorities[k]!, value: fmt(v, o) } }]));
  if (unreachable.length) result.notes = [...(result.notes ?? []), ...unreachable];
  steps.push(result);
  return succeed(r, steps, issues);
}
