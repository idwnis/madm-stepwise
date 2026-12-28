/**
 * The 2-variable plot: feasible region (per priority level for goal programming), constraint
 * and goal lines, corners and the chosen point. Clicking the plot or a corner reports that
 * point's objective values and whether it is non-dominated (exact, via `pointStatus`).
 */
import { useId, useState, type MouseEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ModmModel, RegionPlot as Plot } from '../../engine/modm/types';
import { pointStatus } from '../../engine/modm/geometry2d';
import { useSettings } from '../settings';
import { colLabel, decText, pLabel, vecFormula } from './format';

/** SVG frame of a region plot: data ↔ viewBox coordinates (y grows upward in data, downward on screen). */
export function plotFrame(box: { xMax: number; yMax: number }) {
  const width = 400, height = 320, left = 44, right = 16, top = 16, bottom = 36;
  const w = width - left - right, h = height - top - bottom;
  return {
    width, height, left, right, top, bottom, w, h,
    sx: (x: number) => left + (x / box.xMax) * w,
    sy: (y: number) => top + h - (y / box.yMax) * h,
    dx: (px: number) => ((px - left) / w) * box.xMax,
    dy: (py: number) => ((top + h - py) / h) * box.yMax,
  };
}

/** Largest 1·10ᵏ, 2·10ᵏ or 5·10ᵏ not above `x`. */
function niceStep(x: number): number {
  const p = 10 ** Math.floor(Math.log10(x));
  return [5, 2, 1].map((k) => k * p).find((s) => s <= x) ?? p;
}
export const ticks = (max: number) => {
  const s = niceStep(max / 5) * (max / niceStep(max / 5) > 8 ? 2 : 1);
  return Array.from({ length: Math.floor(max / s + 1e-9) + 1 }, (_, i) => Number((i * s).toFixed(10)));
};

/** Segment of a·x + b·y = c inside [0, xMax] × [0, yMax], or null. */
export function segment(a: number, b: number, c: number, xMax: number, yMax: number): [[number, number], [number, number]] | null {
  const pts: [number, number][] = [];
  const add = (x: number, y: number) => {
    if (x >= -1e-9 && x <= xMax + 1e-9 && y >= -1e-9 && y <= yMax + 1e-9 && !pts.some((p) => Math.hypot(p[0] - x, p[1] - y) < 1e-9)) pts.push([x, y]);
  };
  if (Math.abs(b) > 1e-12) { add(0, c / b); add(xMax, (c - a * xMax) / b); }
  if (Math.abs(a) > 1e-12) { add(c / a, 0); add((c - b * yMax) / a, yMax); }
  return pts.length >= 2 ? [pts[0]!, pts[1]!] : null;
}

const STATUS_FILL = { optimal: 'fill-success', nondominated: 'fill-primary', dominated: 'fill-stone-400' } as const;
type Picked = { name?: string; x: [number, number]; f: number[]; status: 'optimal' | 'nondominated' | 'dominated' | 'outside' };
type Mark = { name: string; kind: 'preferred' | 'satisfying'; x: [number, number]; f: number[] };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function RegionPlot({ plot, model }: { plot: Plot; model?: ModmModel | undefined }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const fr = plotFrame(plot.box);
  const levels = plot.polygons.map((p) => p.level);
  const maxLevel = Math.max(0, ...levels);
  const goalMode = plot.lines.some((l) => l.kind === 'goal');
  const [level, setLevel] = useState(maxLevel);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const clipId = `plot-${useId().replace(/:/g, '')}`;
  const names = (model?.varNames ?? ['x1', 'x2']).map(colLabel);
  const num = (x: number) => decText(x, shown, lang);
  const path = (pts: [number, number][]) => pts.map((p) => `${fr.sx(p[0]).toFixed(2)},${fr.sy(p[1]).toFixed(2)}`).join(' ');
  const base = plot.polygons.find((p) => p.level === 0)?.points ?? [];
  // a level whose goals cannot all be met keeps the region of the last level that could
  const shown_ = plot.polygons.find((p) => p.level === level);
  const region = [...plot.polygons].filter((p) => p.level <= level && p.points.length > 0).sort((a, b) => b.level - a.level)[0];
  const objectives = model?.objectives.length ?? 0;

  const pick = (x: [number, number]) => {
    if (!model) return;
    const r = pointStatus(model, x);
    setPicked({ x, f: r.f, status: r.status });
  };
  // a corner keeps the plot's own (exact) values: its float coordinates are only for drawing
  const pickCorner = (c: Plot['corners'][number]) => setPicked({ name: c.name, x: c.x, f: c.f, status: c.status });
  const used = new Set([...plot.corners.map((c) => c.name), ...marks.map((m) => m.name)]);
  const mark = (kind: Mark['kind']) => {
    if (!picked || picked.status === 'outside') return;
    const name = picked.name ?? [...LETTERS].find((l) => !used.has(l)) ?? `P${marks.length + 1}`;
    setMarks((ms) => [...ms.filter((m) => m.name !== name), { name, kind, x: picked.x, f: picked.f }]);
    setPicked({ ...picked, name });
  };
  const onClick = (ev: MouseEvent<SVGSVGElement>) => {
    const rect = ev.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = ((ev.clientX - rect.left) / rect.width) * fr.width;
    const py = ((ev.clientY - rect.top) / rect.height) * fr.height;
    const step = niceStep(Math.max(plot.box.xMax, plot.box.yMax) / 40);
    // no clamping: a click left of or below the axes is reported as outside
    const snap = (v: number) => Number((Math.round(v / step) * step).toFixed(10)) || 0;
    pick([snap(fr.dx(px)), snap(fr.dy(py))]);
  };

  const xt = ticks(plot.box.xMax);
  const yt = ticks(plot.box.yMax);
  const verdict = (s: Picked['status']) => (objectives === 0 && s !== 'outside' ? t('modm.plot.inside') : t(`modm.plot.status.${s}`));

  return (
    <figure className="my-3 space-y-2">
      {goalMode && maxLevel > 0 && (
        <label className="flex flex-wrap items-center gap-3 text-sm text-stone-700">
          <span>{t('modm.plot.level')}</span>
          <input type="range" min={0} max={maxLevel} step={1} value={level} onChange={(e) => setLevel(Number(e.target.value))}
            aria-valuetext={level === 0 ? t('modm.plot.levelSystem') : t('modm.plot.levelAfter', { level: pLabel(level) })} className="w-40 accent-[var(--color-primary)]" />
          <span className="font-medium">{level === 0 ? t('modm.plot.levelSystem') : t('modm.plot.levelAfter', { level: pLabel(level) })}</span>
        </label>
      )}
      <div className="overflow-x-auto" dir="ltr">
        <svg viewBox={`0 0 ${fr.width} ${fr.height}`} direction="ltr" role="img" aria-label={t('modm.plot.label', { x: names[0], y: names[1] })}
          className="mx-auto block w-full min-w-[18rem] max-w-xl cursor-crosshair select-none" onClick={onClick}>
          <defs><clipPath id={clipId}><rect x={fr.left} y={fr.top} width={fr.w} height={fr.h} /></clipPath></defs>
          {/* grid and axes */}
          {xt.map((v) => <line key={`gx${v}`} x1={fr.sx(v)} x2={fr.sx(v)} y1={fr.top} y2={fr.top + fr.h} className="stroke-stone-200" strokeWidth={0.5} />)}
          {yt.map((v) => <line key={`gy${v}`} y1={fr.sy(v)} y2={fr.sy(v)} x1={fr.left} x2={fr.left + fr.w} className="stroke-stone-200" strokeWidth={0.5} />)}
          <line x1={fr.left} x2={fr.left + fr.w} y1={fr.sy(0)} y2={fr.sy(0)} className="stroke-stone-500" />
          <line x1={fr.left} x2={fr.left} y1={fr.top} y2={fr.top + fr.h} className="stroke-stone-500" />
          {xt.map((v) => <text key={`tx${v}`} x={fr.sx(v)} y={fr.top + fr.h + 14} textAnchor="middle" className="fill-stone-500 text-[10px]">{num(v)}</text>)}
          {yt.map((v) => <text key={`ty${v}`} x={fr.left - 5} y={fr.sy(v) + 3} textAnchor="end" className="fill-stone-500 text-[10px]">{num(v)}</text>)}
          <text x={fr.left + fr.w} y={fr.height - 4} textAnchor="end" className="fill-stone-700 text-[11px]">{names[0]}</text>
          <text x={4} y={fr.top + 4} className="fill-stone-700 text-[11px]">{names[1]}</text>

          <g clipPath={`url(#${clipId})`}>
            {base.length > 2 && <polygon points={path(base)} className={goalMode && level > 0 ? 'fill-primary/10 stroke-primary/40' : 'fill-primary/20 stroke-primary'} strokeWidth={1} />}
            {goalMode && level > 0 && region && region.level > 0 && (
              region.points.length > 2
                ? <polygon data-level={region.level} points={path(region.points)} className="fill-primary/35 stroke-primary-strong" strokeWidth={1.5} />
                : region.points.length === 2
                  // an equality goal cuts the region to a segment
                  ? <line data-level={region.level} x1={fr.sx(region.points[0]![0])} y1={fr.sy(region.points[0]![1])} x2={fr.sx(region.points[1]![0])} y2={fr.sy(region.points[1]![1])}
                      className="stroke-primary-strong" strokeWidth={5} strokeLinecap="round" />
                  : <circle data-level={region.level} cx={fr.sx(region.points[0]![0])} cy={fr.sy(region.points[0]![1])} r={5} className="fill-primary-strong" />
            )}
            {plot.lines.map((l, k) => {
              const s = segment(l.a, l.b, l.c, plot.box.xMax, plot.box.yMax);
              if (!s) return null;
              const goal = l.kind === 'goal';
              const mid: [number, number] = [(s[0][0] + s[1][0]) / 2, (s[0][1] + s[1][1]) / 2];
              const end = s[0][0] > s[1][0] ? s[0] : s[1];
              return (
                <g key={k}>
                  <line x1={fr.sx(s[0][0])} y1={fr.sy(s[0][1])} x2={fr.sx(s[1][0])} y2={fr.sy(s[1][1])}
                    className={goal ? 'stroke-warning' : 'stroke-stone-500'} strokeWidth={goal ? 1.5 : 1.25} strokeDasharray={goal ? '5 3' : undefined} />
                  <text x={Math.min(fr.sx(end[0]) - 2, fr.left + fr.w - 2)} y={Math.max(fr.sy(end[1]) - 4, fr.top + 10)} textAnchor="end"
                    className={goal ? 'fill-warning text-[10px]' : 'fill-stone-600 text-[10px]'}>{l.label}</text>
                  {l.arrows && (['minus', 'plus'] as const).map((side) => (
                    <text key={side} x={fr.sx(mid[0]) + l.arrows![side][0] * 14} y={fr.sy(mid[1]) - l.arrows![side][1] * 14 + 3} textAnchor="middle" className="fill-warning text-[10px]">
                      {side === 'minus' ? 'd⁻' : 'd⁺'}
                    </text>
                  ))}
                </g>
              );
            })}
            {plot.corners.map((c) => (
              <g key={c.name}>
                <circle cx={fr.sx(c.x[0])} cy={fr.sy(c.x[1])} r={4} className={`${STATUS_FILL[c.status]} stroke-surface`} strokeWidth={1.5} />
                <text x={fr.sx(c.x[0]) + 6} y={fr.sy(c.x[1]) - 6} className="fill-stone-800 text-[11px] font-semibold">{c.name}</text>
              </g>
            ))}
            {plot.chosen && <circle cx={fr.sx(plot.chosen[0])} cy={fr.sy(plot.chosen[1])} r={7} className="fill-none stroke-saffron" strokeWidth={2.5} />}
            {marks.map((m) => (
              <g key={m.name} data-mark={m.kind}>
                <rect x={fr.sx(m.x[0]) - 4} y={fr.sy(m.x[1]) - 4} width={8} height={8} transform={`rotate(45 ${fr.sx(m.x[0])} ${fr.sy(m.x[1])})`}
                  className={m.kind === 'preferred' ? 'fill-success stroke-surface' : 'fill-warning stroke-surface'} strokeWidth={1.5} />
                <text x={fr.sx(m.x[0]) + 7} y={fr.sy(m.x[1]) - 7} className="fill-stone-900 text-[11px] font-semibold">{m.name}</text>
              </g>
            ))}
            {picked && (
              <g className="stroke-stone-900" strokeWidth={1.5}>
                <line x1={fr.sx(picked.x[0]) - 5} x2={fr.sx(picked.x[0]) + 5} y1={fr.sy(picked.x[1])} y2={fr.sy(picked.x[1])} />
                <line y1={fr.sy(picked.x[1]) - 5} y2={fr.sy(picked.x[1]) + 5} x1={fr.sx(picked.x[0])} x2={fr.sx(picked.x[0])} />
              </g>
            )}
          </g>
        </svg>
      </div>

      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
        {plot.chosen && <span className="inline-flex items-center gap-1"><span className="inline-block h-3 w-3 rounded-full border-2 border-saffron" />{t('modm.plot.chosen')}</span>}
        {plot.corners.length > 0 && (['optimal', 'nondominated', 'dominated'] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1"><svg width="10" height="10" aria-hidden><circle cx="5" cy="5" r="4" className={STATUS_FILL[s]} /></svg>{t(`modm.plot.legend.${s}`)}</span>
        ))}
        {goalMode && <span className="inline-flex items-center gap-1"><span className="inline-block w-4 border-t-2 border-dashed border-warning" />{t('modm.plot.goalLine')}</span>}
      </figcaption>
      {plot.clipped && <p className="text-xs text-stone-500">{t('modm.plot.clipped')}</p>}
      {goalMode && level > 0 && shown_ && shown_.points.length === 0 && <p className="text-sm text-stone-600">{t('modm.plot.levelEmpty', { level: pLabel(level) })}</p>}

      {model && (
        <div className="space-y-2 print:hidden">
          <p className="text-xs text-stone-500">{t('modm.plot.clickHelp')}</p>
          {plot.corners.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {plot.corners.map((c) => (
                <button key={c.name} type="button" onClick={() => pickCorner(c)}
                  className="rounded-lg border border-stone-200 bg-surface px-2 py-1 text-xs text-stone-700 hover:border-primary hover:text-primary">
                  {c.name} <bdi dir="ltr">{vecFormula(c.x, shown)}</bdi>
                </button>
              ))}
            </div>
          )}
          <p role="status" aria-label={t('modm.plot.picked')} className="min-h-6 text-sm leading-6 text-stone-800">
            {picked && <>
              {picked.name && <strong className="me-1">{picked.name}</strong>}
              <bdi dir="ltr">{vecFormula(picked.x, shown)}</bdi>
              {picked.status !== 'outside' && objectives > 0 && <>{': '}<bdi dir="ltr">f = {vecFormula(picked.f, shown)}</bdi></>}
              {'. '}{verdict(picked.status)}
            </>}
          </p>
          {picked && picked.status !== 'outside' && (
            <div className="flex flex-wrap gap-1.5">
              <button type="button" onClick={() => mark('preferred')} className="rounded-lg border border-stone-200 bg-surface px-2 py-1 text-xs text-stone-700 hover:border-primary hover:text-primary">{t('modm.plot.markPreferred')}</button>
              <button type="button" onClick={() => mark('satisfying')} className="rounded-lg border border-stone-200 bg-surface px-2 py-1 text-xs text-stone-700 hover:border-primary hover:text-primary">{t('modm.plot.markSatisfying')}</button>
            </div>
          )}
          {marks.length > 0 && (
            <div>
              <h4 className="text-xs font-medium text-stone-500">{t('modm.plot.marked')}</h4>
              <ul aria-label={t('modm.plot.marked')} className="mt-1 space-y-1 text-sm text-stone-800">
                {marks.map((m) => (
                  <li key={m.name} className="flex flex-wrap items-center gap-2">
                    <strong>{m.name}</strong>
                    <bdi dir="ltr">{vecFormula(m.x, shown)}</bdi>
                    {objectives > 0 && <bdi dir="ltr">f = {vecFormula(m.f, shown)}</bdi>}
                    <span className={m.kind === 'preferred' ? 'text-success' : 'text-warning'}>{t(`modm.plot.kind.${m.kind}`)}</span>
                    <button type="button" aria-label={t('modm.plot.unmark', { name: m.name })} onClick={() => setMarks((ms) => ms.filter((x) => x.name !== m.name))}
                      className="text-xs text-stone-500 hover:text-rose-600">×</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
