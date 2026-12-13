/** Two-variable geometry: feasible polygon, corner dominance and graphical goal programming (float math). */
import { add, cmp, div, fromNumber, isZero, mul, q, sub, toNumber, type Q } from './rational';
import { solveLPLogged } from './tableau';
import type { Goal, LinRow, ModmModel, RegionPlot } from './types';

type Pt = [number, number];
/** Half-plane a·x + b·y ≤ c. */
type Half = { a: number; b: number; c: number };

const EPS = 1e-9;
/** Start square for regions; a vertex at this coordinate marks an unbounded direction. */
const BIG = 1e6;

const num = (r: LinRow | Goal, j: number) => toNumber(r.coeffs[j]!);

/** Half-planes of a row (`=` gives two), written as a·x + b·y ≤ c. */
function halves(a: number, b: number, c: number, rel: LinRow['rel']): Half[] {
  const le = { a, b, c };
  const ge = { a: -a, b: -b, c: -c };
  return rel === '<=' ? [le] : rel === '>=' ? [ge] : [le, ge];
}

function dedupe(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const q of p) if (!out.some((r) => Math.hypot(r[0] - q[0], r[1] - q[1]) < 1e-7)) out.push(q);
  return out;
}

/** Sutherland–Hodgman clip of a convex polygon by one half-plane. */
function clip(poly: Pt[], h: Half): Pt[] {
  const val = (p: Pt) => h.a * p[0] + h.b * p[1] - h.c;
  // tolerance scales with the row, so large coefficients do not turn rounding error into a violation
  const tol = EPS * Math.max(1, Math.abs(h.a) + Math.abs(h.b) + Math.abs(h.c));
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!;
    const n = poly[(i + 1) % poly.length]!;
    const vp = val(p);
    const vn = val(n);
    if (vp <= tol) out.push(p);
    if ((vp < -tol && vn > tol) || (vp > tol && vn < -tol)) {
      const t = vp / (vp - vn);
      out.push([p[0] + t * (n[0] - p[0]), p[1] + t * (n[1] - p[1])]);
    }
  }
  return dedupe(out);
}

const square = (xMax: number, yMax: number): Pt[] => [[xMax, yMax], [0, yMax], [0, 0], [xMax, 0]];

function clipAll(start: Pt[], hs: Half[]): Pt[] {
  let p = start;
  for (const h of hs) {
    p = clip(p, h);
    if (p.length === 0) return [];
  }
  return p;
}

const rowHalves = (rows: LinRow[]): Half[] => rows.flatMap((r) => halves(num(r, 0), num(r, 1), toNumber(r.rhs), r.rel));

/** The feasible region of two-variable rows with x ≥ 0, counter-clockwise; empty if infeasible. An unbounded region reaches 10⁶. */
export function feasiblePolygon(rows: LinRow[]): Pt[] {
  return clipAll(square(BIG, BIG), rowHalves(rows));
}

const isFar = (p: Pt) => p[0] >= BIG * 0.999 || p[1] >= BIG * 0.999;

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
/** Corner name of the i-th corner (0-based): A … Z, then AA, AB, …, ZZ, AAA (spreadsheet columns). */
export function cornerName(i: number): string {
  let s = '';
  for (let n = i; n >= 0; n = Math.floor(n / 26) - 1) s = LETTERS[n % 26]! + s;
  return s;
}

/**
 * Exact coordinates of a corner: the intersection (Cramer) of two boundary lines through the float point.
 * A line counts as through the point when its residual is within a tolerance scaled by the row
 * (|a| + |b| + |c|, as in the clipping), so large coefficients do not hide an active row.
 */
export function exactCorner(m: ModmModel, p: Pt): [Q, Q] {
  const through = (l: { a: Q; b: Q; c: Q }) => {
    const [a, b, c] = [toNumber(l.a), toNumber(l.b), toNumber(l.c)];
    return Math.abs(a * p[0] + b * p[1] - c) <= 1e-6 * Math.max(1, Math.abs(a) + Math.abs(b) + Math.abs(c));
  };
  const lines = [
    ...m.system.map((r) => ({ a: r.coeffs[0]!, b: r.coeffs[1]!, c: r.rhs })),
    { a: q(1), b: q(0), c: q(0) },
    { a: q(0), b: q(1), c: q(0) },
  ].filter(through);
  for (let i = 0; i < lines.length; i++)
    for (let j = i + 1; j < lines.length; j++) {
      const u = lines[i]!;
      const v = lines[j]!;
      const det = sub(mul(u.a, v.b), mul(u.b, v.a));
      if (isZero(det)) continue;
      return [div(sub(mul(u.c, v.b), mul(u.b, v.c)), det), div(sub(mul(u.a, v.c), mul(u.c, v.a)), det)];
    }
  return [fromNumber(p[0]), fromNumber(p[1])];
}

type Status = RegionPlot['corners'][number]['status'];

/**
 * Exact status of each feasible point. A point v is dominated iff
 * max Σ sₖfₖ(x) over the system with sₖfₖ(x) ≥ sₖfₖ(v) is unbounded or beats Σ sₖfₖ(v);
 * `optimal` = nondominated and attaining every objective's LP optimum.
 */
function exactStatuses(m: ModmModel, points: [Q, Q][]): Status[] {
  const K = m.objectives.length;
  if (K === 0) return points.map(() => 'nondominated');
  const sg = (k: number) => (m.objectives[k]!.sense === 'max' ? q(1) : q(-1));
  const g = m.objectives.map((o, k) => o.coeffs.map((c) => mul(sg(k), c)));
  const varNames = m.varNames;
  const solve = (c: Q[], extra: LinRow[]) => solveLPLogged({ sense: 'max', c, rows: [...m.system, ...extra], varNames }, 'bigM');
  const sum = g.reduce((acc, row) => acc.map((x, j) => add(x, row[j]!)), [q(0), q(0)]);
  const optima = g.map((c) => solve(c, []));
  const noOptimal = optima.some((s) => s.status !== 'optimal');
  return points.map((v) => {
    const at = g.map((c) => add(mul(c[0]!, v[0]), mul(c[1]!, v[1])));
    const sol = solve(sum, g.map((c, k) => ({ coeffs: c, rel: '>=' as const, rhs: at[k]! })));
    const base = at.reduce(add, q(0));
    if (sol.status === 'unbounded' || (sol.status === 'optimal' && cmp(sol.value!, base) > 0)) return 'dominated';
    return !noOptimal && at.every((a, k) => cmp(a, optima[k]!.value!) === 0) ? 'optimal' : 'nondominated';
  });
}

const cornerStatuses = (m: ModmModel, corners: Pt[]): Status[] => exactStatuses(m, corners.map((p) => exactCorner(m, p)));

/**
 * Objective values and status of any point of a two-variable model (a point
 * clicked on the plot): `outside` when it breaks a constraint or x ≥ 0,
 * otherwise dominated / nondominated / optimal, decided exactly as for corners.
 * A float point is taken as its exact decimal value: pass a corner as `exactCorner(m, x)`,
 * since its float coordinates (6.666…) lie next to the corner, not on it.
 */
export function pointStatus(m: ModmModel, p: Pt | [Q, Q]): { f: number[]; status: Status | 'outside' } {
  const v: [Q, Q] = typeof p[0] === 'number' ? [fromNumber(p[0]), fromNumber(p[1] as number)] : (p as [Q, Q]);
  const at = (coeffs: Q[]) => add(mul(coeffs[0] ?? q(0), v[0]), mul(coeffs[1] ?? q(0), v[1]));
  const f = m.objectives.map((o) => toNumber(at(o.coeffs)));
  const inside = v.every((x) => cmp(x, q(0)) >= 0) && m.system.every((r) => {
    const c = cmp(at(r.coeffs), r.rhs);
    return r.rel === '<=' ? c <= 0 : r.rel === '>=' ? c >= 0 : c === 0;
  });
  return { f, status: inside ? exactStatuses(m, [v])[0]! : 'outside' };
}

/** Corners of the system region, named A, B, … counter-clockwise from the largest x₁ (ties: largest x₂). */
export function cornerTable(m: ModmModel): RegionPlot['corners'] {
  const poly = feasiblePolygon(m.system).filter((p) => !isFar(p));
  if (poly.length === 0) return [];
  let start = 0;
  poly.forEach((p, i) => {
    const s = poly[start]!;
    if (p[0] > s[0] + EPS || (Math.abs(p[0] - s[0]) <= EPS && p[1] > s[1] + EPS)) start = i;
  });
  const ordered = [...poly.slice(start), ...poly.slice(0, start)];
  const f = ordered.map((p) => m.objectives.map((o) => toNumber(o.coeffs[0]!) * p[0] + toNumber(o.coeffs[1]!) * p[1]));
  const status = cornerStatuses(m, ordered);
  return ordered.map((x, i) => ({ name: cornerName(i), x, f: f[i]!, status: status[i]! }));
}

/**
 * Half-planes of the goal's satisfied side, from its unwanted deviations. A goal
 * with neither deviation unwanted accepts every point (both sides are fine), so
 * it does not cut the region: that is correct, not a missing case.
 */
function goalHalves(g: Goal): Half[] {
  const a = num(g, 0);
  const b = num(g, 1);
  const c = toNumber(g.target);
  if (g.unwanted.minus && g.unwanted.plus) return halves(a, b, c, '=');
  if (g.unwanted.minus) return halves(a, b, c, '>=');
  if (g.unwanted.plus) return halves(a, b, c, '<=');
  return [];
}

/**
 * Region left after each priority: level 0 = the system region, level k = it
 * cut by the goals of the k-th most important priority and all before. A level
 * whose goals cannot all be met keeps points `[]`, and the next level goes on
 * from the last non-empty region.
 */
export function goalRegions(m: ModmModel, box = { xMax: BIG, yMax: BIG }): RegionPlot['polygons'] {
  let region = clipAll(square(box.xMax, box.yMax), rowHalves(m.system));
  const out: RegionPlot['polygons'] = [{ level: 0, points: region }];
  const priorities = [...new Set(m.goals.map((g) => g.priority))].sort((a, b) => a - b);
  priorities.forEach((p, k) => {
    const cut = clipAll(region, m.goals.filter((g) => g.priority === p).flatMap(goalHalves));
    out.push({ level: k + 1, points: cut });
    if (cut.length > 0) region = cut;
  });
  return out;
}

const nice = (v: number) => Math.max(1, v) * 1.15;

/**
 * The plot of a two-variable model. With goals: goal lines with d⁻/d⁺ arrows
 * and the region per priority; otherwise the corner table. `clipped` is set
 * when the system region is unbounded and was cut by the box.
 */
export function regionPlot(m: ModmModel, chosen?: Pt): RegionPlot {
  const goalMode = m.goals.length > 0;
  const system = feasiblePolygon(m.system);
  const clipped = system.some(isFar);

  const lines: RegionPlot['lines'] = [
    ...m.system.map((r, i) => ({ label: r.label ?? `c${i + 1}`, a: num(r, 0), b: num(r, 1), c: toNumber(r.rhs), kind: 'system' as const })),
    ...m.goals.map((g) => {
      const a = num(g, 0);
      const b = num(g, 1);
      const len = Math.hypot(a, b) || 1;
      return { label: g.name, a, b, c: toNumber(g.target), kind: 'goal' as const, arrows: { minus: [-a / len, -b / len] as Pt, plus: [a / len, b / len] as Pt } };
    }),
  ];

  // box: far enough to hold every finite vertex (of the system region and of each goal region),
  // axis intercept and the chosen point; a vertex at the far edge only marks an open direction
  const goalVertices = goalMode ? goalRegions(m).flatMap((r) => r.points) : [];
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of [...system, ...goalVertices].filter((p) => !isFar(p)).concat(chosen ? [chosen] : [])) (xs.push(p[0]), ys.push(p[1]));
  for (const l of lines) {
    if (Math.abs(l.a) > EPS && l.c / l.a > 0) xs.push(l.c / l.a);
    if (Math.abs(l.b) > EPS && l.c / l.b > 0) ys.push(l.c / l.b);
  }
  const box = { xMax: nice(Math.max(0, ...xs)), yMax: nice(Math.max(0, ...ys)) };

  const polygons = goalMode ? goalRegions(m, box) : [{ level: 0, points: clipAll(square(box.xMax, box.yMax), rowHalves(m.system)) }];
  return {
    lines,
    polygons,
    corners: goalMode ? [] : cornerTable(m),
    ...(chosen ? { chosen } : {}),
    box,
    ...(clipped ? { clipped: true } : {}),
  };
}
