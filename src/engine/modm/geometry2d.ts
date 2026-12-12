/** Two-variable geometry: feasible polygon, corner dominance and graphical goal programming (float math). */
import { toNumber } from './rational';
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

/** Unit directions d ≥ 0 along which the region of `hs` is unbounded (its recession cone's extreme rays). */
function recessionRays(hs: Half[]): Pt[] {
  const cand: Pt[] = [[1, 0], [0, 1]];
  for (const h of hs) {
    const len = Math.hypot(h.a, h.b);
    if (len < EPS) continue;
    cand.push([-h.b / len, h.a / len], [h.b / len, -h.a / len]);
  }
  return cand.filter((d) => d[0] >= -EPS && d[1] >= -EPS && hs.every((h) => h.a * d[0] + h.b * d[1] <= EPS * Math.max(1, Math.abs(h.a) + Math.abs(h.b))));
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const cornerName = (i: number) => (i < 26 ? LETTERS[i]! : `${LETTERS[i % 26]}${Math.floor(i / 26)}`);

/** Corners of the system region, named A, B, … counter-clockwise from the largest x₁ (ties: largest x₂). */
export function cornerTable(m: ModmModel): RegionPlot['corners'] {
  const full = feasiblePolygon(m.system);
  const poly = full.filter((p) => !isFar(p));
  if (poly.length === 0) return [];
  const rays = full.some(isFar) ? recessionRays(rowHalves(m.system)) : [];
  const rayGain = rays.map((d) => m.objectives.map((o, i) => (o.sense === 'max' ? 1 : -1) * (toNumber(o.coeffs[0]!) * d[0] + toNumber(o.coeffs[1]!) * d[1])));
  let start = 0;
  poly.forEach((p, i) => {
    const s = poly[start]!;
    if (p[0] > s[0] + EPS || (Math.abs(p[0] - s[0]) <= EPS && p[1] > s[1] + EPS)) start = i;
  });
  const ordered = [...poly.slice(start), ...poly.slice(0, start)];
  // objective values, sign-adjusted so that bigger is always better
  const f = ordered.map((p) => m.objectives.map((o) => toNumber(o.coeffs[0]!) * p[0] + toNumber(o.coeffs[1]!) * p[1]));
  const gain = f.map((v) => v.map((x, i) => (m.objectives[i]!.sense === 'max' ? x : -x)));
  return ordered.map((x, i) => {
    const mine = gain[i]!;
    // an unbounded edge that improves an objective, without hurting any, beats every corner; any improvement rules out `optimal`
    const rayImproves = rayGain.some((g) => g.some((v) => v > EPS));
    const best = mine.length > 0 && !rayImproves && mine.every((v, k) => gain.every((g) => g[k]! <= v + EPS));
    const dominated =
      gain.some((g, j) => j !== i && g.every((v, k) => v >= mine[k]! - EPS) && g.some((v, k) => v > mine[k]! + EPS)) ||
      rayGain.some((g) => g.every((v) => v >= -EPS) && g.some((v) => v > EPS));
    return { name: cornerName(i), x, f: f[i]!, status: best ? 'optimal' : dominated ? 'dominated' : 'nondominated' };
  });
}

/** Half-planes of the goal's satisfied side, from its unwanted deviations. */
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

  // box: far enough to hold every finite vertex, axis intercept and the chosen point
  const xs: number[] = [];
  const ys: number[] = [];
  for (const p of [...system.filter((p) => !isFar(p)), ...(chosen ? [chosen] : [])]) (xs.push(p[0]), ys.push(p[1]));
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
