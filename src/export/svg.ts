/** Stand-alone SVG drawings for the exports: every colour and font is written in, so they also draw outside the page. */
import type { PosetValue } from '../engine/aggregate/aggregate';
import type { RegionPlot } from '../engine/modm/types';
import { plotFrame, segment, ticks } from '../ui/modm/RegionPlot';
import { INK } from './doc';

export interface Drawing { svg: string; width: number; height: number }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const SVG_FONT = 'Vazirmatn';
const open = (w: number, h: number) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" direction="ltr" font-family="${SVG_FONT}, 'Vazirmatn Variable', 'Inter Variable', sans-serif">`;
const n = (x: number) => String(Number(x.toFixed(2)));
/** x₁ and d⁺ with a real subscript or superscript: the font has no small signs of its own. */
const lowered = (s: string, size: number) => s.replace(/[₀-₉]+|[⁺⁻]+/g, (d) => {
  const at = d[0]! >= '₀' ? 0.2 : -0.35, f = `<tspan font-size="${n(size * 0.7)}"`;
  return `${f} dy="${n(size * at)}">${[...d].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '−' : '₀₁₂₃₄₅₆₇₈₉'.indexOf(c))).join('')}</tspan>${f} dy="${n(-size * at)}">\u200b</tspan>`;
});
const text = (x: number, y: number, s: string, o: { size?: number; fill?: string; anchor?: string; bold?: boolean; halo?: boolean } = {}) =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${o.size ?? 10}" fill="#${o.fill ?? INK.muted}" text-anchor="${o.anchor ?? 'start'}"${o.halo ? ' stroke="#ffffff" stroke-width="3" stroke-linejoin="round" paint-order="stroke"' : ''}${o.bold ? ' font-weight="700"' : ''}>${lowered(esc(s), o.size ?? 10)}</text>`;
const line = (a: [number, number], b: [number, number], stroke: string, w: number, dash = '') =>
  `<line x1="${n(a[0])}" y1="${n(a[1])}" x2="${n(b[0])}" y2="${n(b[1])}" stroke="#${stroke}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;

const CORNER = { optimal: '2E8B63', nondominated: INK.navy, dominated: INK.grey } as const;
const GOAL = 'B4691F';

/** The feasible region (after the last priority level that can be met), the lines, corners and the chosen point. */
export function regionSvg(plot: RegionPlot, names: string[], num: (x: number) => string): Drawing {
  const f = plotFrame(plot.box);
  const pts = (p: [number, number][]) => p.map((v) => `${n(f.sx(v[0]))},${n(f.sy(v[1]))}`).join(' ');
  const at = (p: [number, number]): [number, number] => [f.sx(p[0]), f.sy(p[1])];
  const out = [open(f.width, f.height), `<rect width="${f.width}" height="${f.height}" fill="#ffffff"/>`, `<defs><clipPath id="box"><rect x="${f.left}" y="${f.top}" width="${f.w}" height="${f.h}"/></clipPath></defs>`];
  const xs = ticks(plot.box.xMax), ys = ticks(plot.box.yMax);
  for (const v of xs) out.push(line([f.sx(v), f.top], [f.sx(v), f.top + f.h], INK.line, 0.5), text(f.sx(v), f.top + f.h + 14, num(v), { anchor: 'middle' }));
  for (const v of ys) out.push(line([f.left, f.sy(v)], [f.left + f.w, f.sy(v)], INK.line, 0.5), text(f.left - 5, f.sy(v) + 3, num(v), { anchor: 'end' }));
  out.push(line([f.left, f.sy(0)], [f.left + f.w, f.sy(0)], INK.muted, 1), line([f.left, f.top], [f.left, f.top + f.h], INK.muted, 1));
  out.push(text(f.left + f.w, f.height - 4, names[0] ?? 'x₁', { size: 11, fill: INK.ink, anchor: 'end' }), text(f.left, f.top - 5, names[1] ?? 'x₂', { size: 11, fill: INK.ink, anchor: 'middle' }));
  out.push('<g clip-path="url(#box)">');
  const base = plot.polygons.find((p) => p.level === 0)?.points ?? [];
  const best = [...plot.polygons].filter((p) => p.points.length > 0).sort((a, b) => b.level - a.level)[0];
  const levels = !!best && best.level > 0;
  if (base.length > 2) out.push(`<polygon points="${pts(base)}" fill="#${INK.navy}" fill-opacity="${levels ? 0.1 : 0.18}" stroke="#${INK.navy}" stroke-opacity="${levels ? 0.4 : 1}"/>`);
  if (levels) {
    if (best.points.length > 2) out.push(`<polygon points="${pts(best.points)}" fill="#${INK.navy}" fill-opacity="0.35" stroke="#${INK.ink}" stroke-width="1.5"/>`);
    else if (best.points.length === 2) out.push(line(at(best.points[0]!), at(best.points[1]!), INK.ink, 5));
    else out.push(`<circle cx="${n(f.sx(best.points[0]![0]))}" cy="${n(f.sy(best.points[0]![1]))}" r="5" fill="#${INK.ink}"/>`);
  }
  for (const l of plot.lines) {
    const s = segment(l.a, l.b, l.c, plot.box.xMax, plot.box.yMax);
    if (!s) continue;
    const goal = l.kind === 'goal';
    out.push(line(at(s[0]), at(s[1]), goal ? GOAL : INK.muted, goal ? 1.5 : 1.25, goal ? '5 3' : ''));
    const end = s[0][0] > s[1][0] ? s[0] : s[1];
    out.push(text(Math.min(f.sx(end[0]) - 2, f.left + f.w - 2), Math.max(f.sy(end[1]) - 4, f.top + 10), l.label, { anchor: 'end', fill: goal ? GOAL : INK.muted, halo: true }));
    if (l.arrows) {
      const mid = at([(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2]);
      out.push(text(mid[0] + l.arrows.minus[0] * 14, mid[1] - l.arrows.minus[1] * 14 + 3, 'd⁻', { anchor: 'middle', fill: GOAL }), text(mid[0] + l.arrows.plus[0] * 14, mid[1] - l.arrows.plus[1] * 14 + 3, 'd⁺', { anchor: 'middle', fill: GOAL }));
    }
  }
  for (const c of plot.corners) {
    const [x, y] = at(c.x);
    out.push(`<circle cx="${n(x)}" cy="${n(y)}" r="4" fill="#${CORNER[c.status]}" stroke="#ffffff" stroke-width="1.5"/>`, text(x + 6, y - 6, c.name, { size: 11, fill: INK.ink, bold: true }));
  }
  if (plot.chosen) out.push(`<circle cx="${n(f.sx(plot.chosen[0]))}" cy="${n(f.sy(plot.chosen[1]))}" r="7" fill="none" stroke="#${INK.gold}" stroke-width="2.5"/>`);
  out.push('</g></svg>');
  return { svg: out.join(''), width: f.width, height: f.height };
}

/** Hasse diagram of the merged ranking, laid out as on the solution page. */
export function hasseSvg(poset: PosetValue, names: string[], rtl: boolean): Drawing {
  const W = 560, rowH = 76, nodeH = 34, top = 8;
  const levels = Math.max(...poset.level) + 1;
  const pos = new Map<number, { x: number; y: number }>();
  for (let l = 0; l < levels; l++) {
    const row = poset.level.flatMap((v, i) => (v === l ? [i] : []));
    row.forEach((alt, k) => { const at = (k + 1) / (row.length + 1); pos.set(alt, { x: W * (rtl ? 1 - at : at), y: top + l * rowH + nodeH / 2 }); });
  }
  const H = top * 2 + (levels - 1) * rowH + nodeH;
  const out = [open(W, H)];
  for (const [a, b] of poset.edges) { const p = pos.get(a)!, q = pos.get(b)!; out.push(line([p.x, p.y + nodeH / 2], [q.x, q.y - nodeH / 2], INK.grey, 1.5)); }
  for (const [alt, p] of pos) {
    const name = names[alt] ?? `A${alt + 1}`;
    const w = Math.min(190, Math.max(70, name.length * 9 + 28));
    const first = poset.level[alt] === 0;
    out.push(`<rect x="${n(p.x - w / 2)}" y="${n(p.y - nodeH / 2)}" width="${w}" height="${nodeH}" rx="8" fill="#${first ? INK.navy : 'FFFFFF'}" stroke="#${first ? INK.navy : INK.line}" stroke-width="1.5"/>`,
      text(p.x, p.y + 5, name, { size: 14, fill: first ? 'FFFFFF' : INK.ink, anchor: 'middle', bold: true }));
  }
  out.push('</svg>');
  return { svg: out.join(''), width: W, height: H };
}
