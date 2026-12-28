/** Engine steps as report blocks: the same content the step cards show. */
import type { MatrixView, Step } from '../engine/core/types';
import type { BBNode, PrioritySnapshot, RegionPlot, TableauSnapshot } from '../engine/modm/types';
import { addBM, bm, mulBMQ, type BM } from '../engine/modm/bigm';
import { isZero, q, toNumber, type Q } from '../engine/modm/rational';
import { displayParams, formatNumber, hasKey, labelText, toLocaleDigits, type Names } from '../i18n';
import { parseNumber } from '../problem/model';
import { bmText, colLabel, decText, fsi, ltr, NAME_PARAMS, pLabel, qText, relation } from '../ui/modm/format';
import { levelSumText, type Snapshot } from '../ui/modm/TableauTable';
import type { Block, Cell, Ctx, Tag } from './doc';
import { regionSvg } from './svg';

const isPriority = (s: Snapshot): s is PrioritySnapshot => 'priorities' in s;

/** One matrix cell, worded as MatrixTable words it. */
export function matrixCell(v: number | string | null, c: Ctx): Cell {
  if (v === null) return { text: '—' };
  if (typeof v === 'number') return { text: formatNumber(v, c.lang, c.shown), ...(Number.isFinite(v) ? { value: v } : {}) };
  if (v === '+inf') return { text: '+∞' };
  if (v === '-inf') return { text: '−∞' };
  if (hasKey(`scale.${v}`)) return { text: c.t(`scale.${v}`) };
  if (hasKey(v)) return { text: c.t(v) };
  const num = /^[\d\s.\/()+\-−,]+$/.test(v);
  const x = num ? parseNumber(v) : null;
  const text = num && c.lang === 'fa' ? toLocaleDigits(v.replace(/(\d)\.(\d)/g, '$1٫$2'), c.lang) : v;
  return { text: ltr(num ? text.replace(/-/g, '−') : text), ...(x !== null ? { value: x } : {}) };
}

export function matrixBlock(view: MatrixView, names: Names, c: Ctx): Block {
  const label = (l: MatrixView['rowLabels'][number]) => labelText(l, names, c.t, c.lang);
  const tags = (i: number, j: number): Tag[] => (view.highlights ?? []).filter((h) => h.row === i && h.col === j).map((h) => h.tag);
  const used = [...new Set((view.highlights ?? []).map((h) => h.tag))];
  return {
    type: 'table',
    caption: c.t(view.titleKey, displayParams(view.titleParams, names, c.t, c.lang, c.shown)),
    first: 1,
    head: [{ text: view.cornerKey ? c.t(view.cornerKey) : view.rowLabels.some((l) => l.kind === 'alt') ? c.t('alt') : '' }, ...view.colLabels.map((l) => ({ text: label(l) }))],
    rows: view.values.map((row, i) => [{ text: label(view.rowLabels[i]!) }, ...row.map((v, j) => {
      const own = tags(i, j);
      return { ...matrixCell(v, c), ...(own.length ? { tags: own, strong: own.includes('chosen') } : {}) };
    })]),
    ...(used.length ? { legend: used.map((tag) => ({ tag, text: c.t(`tag.${tag}`) })) } : {}),
  };
}

/** One simplex tableau with its caption and remarks. */
export function tableauBlocks(snap: Snapshot, index: number, c: Ctx): Block[] {
  const { t, lang, shown } = c;
  const qc = (x: Q): Cell => ({ text: ltr(qText(x, shown, lang)), value: toNumber(x) });
  const bc = (x: BM): Cell => ({ text: ltr(bmText(x, shown, lang)), ...(isZero(x.m) ? { value: toNumber(x.a) } : {}) });
  const col = (j: number) => ltr(colLabel(snap.colNames[j]!));
  const pr = isPriority(snap);
  const { entering: e, leaving: l } = snap;
  const pivot = e !== undefined && l !== undefined;
  const sum = (ws: Q[]): Cell => ({ text: ltr(levelSumText(ws, pr ? snap.priorities : [], (x) => qText(x, shown, lang), toLocaleDigits('0', lang))) });
  const mark = (cell: Cell, i: number | null, j: number | null): Cell => {
    if (pivot && i === l && j === e) return { ...cell, tags: ['pivot'], strong: true };
    return (e !== undefined && j === e) || (l !== undefined && i === l) ? { ...cell, tags: ['changed'] } : cell;
  };
  const none: Cell = { text: '' };
  const tail = (cell: Cell = none) => (snap.ratios ? [cell] : []);
  const zb = pr ? null : snap.b.reduce<BM>((s, b, i) => addBM(s, mulBMQ(snap.cb[i]!, b)), bm(q(0)));
  const bold = (text: string): Cell => ({ text: text && ltr(text), strong: true });

  const rows: Cell[][] = [
    [none, bold('Cj'), none, ...snap.colNames.map((_, j) => (pr ? sum(snap.cj.map((r) => r[j]!)) : bc(snap.cj[j]!))), ...tail()],
    ...snap.body.map((row, i) => [
      mark(pr ? sum(snap.cb.map((r) => r[i]!)) : bc(snap.cb[i]!), i, null),
      mark({ text: col(snap.basis[i]!), strong: true }, i, null),
      mark(qc(snap.b[i]!), i, null),
      ...row.map((v, j) => mark(qc(v), i, j)),
      ...tail(mark(snap.ratios?.[i] ? qc(snap.ratios[i]!) : { text: '—' }, i, null)),
    ]),
  ];
  const rules = [1, rows.length];
  if (pr) {
    snap.zj.forEach((r, k) => rows.push([bold(pLabel(snap.priorities[k]!)), bold('Zj'), qc(snap.zb[k]!), ...r.map(qc), ...tail()]));
    rules.push(rows.length);
    snap.cjMinusZj.forEach((r, k) => rows.push([bold(pLabel(snap.priorities[k]!)), bold('Cj − Zj'), none, ...r.map((v, j): Cell => (j === e && k === snap.enteringLevel ? { ...qc(v), tags: ['changed'], strong: true } : qc(v))), ...tail()]));
  } else {
    const s = snap as TableauSnapshot;
    rows.push([none, bold('Zj'), bc(zb!), ...s.zj.map(bc), ...tail()]);
    rows.push([none, bold('Cj − Zj'), none, ...s.cjMinusZj.map((v, j): Cell => (j === e ? { ...bc(v), tags: ['changed'], strong: true } : bc(v))), ...tail()]);
  }

  const title = t('modm.tableau.iteration', { n: toLocaleDigits(String(index + 1), lang) }) + (snap.phase ? ` · ${t('modm.tableau.phase', { n: toLocaleDigits(String(snap.phase), lang) })}` : '');
  const caption = pivot
    ? t('modm.tableau.caption', { enter: col(e), leave: col(snap.basis[l]!), pivot: ltr(qText(snap.body[l]![e]!, shown, lang)) })
    : t('modm.tableau.final');
  const byLevel = pr && pivot && snap.enteringLevel !== undefined ? ` ${t('modm.tableau.byLevel', { level: ltr(pLabel(snap.priorities[snap.enteringLevel]!)) })}` : '';
  return [
    ...(snap.rule ? [{ type: 'p', tone: 'note', text: `${t(`modm.tableau.rule.${snap.rule}.title`)}: ${t(`modm.tableau.rule.${snap.rule}`)}` } as const] : []),
    ...(snap.notes ?? []).map((n): Block => ({
      type: 'p', tone: 'note',
      text: t(n.key, Object.fromEntries(Object.entries(n.params ?? {}).map(([k, v]) => [k, typeof v === 'number' ? toLocaleDigits(String(v), lang) : NAME_PARAMS.has(k) ? fsi(v) : ltr(v)]))),
    })),
    {
      type: 'table', caption: `${title}. ${caption}${byLevel}`, first: 2, ltr: true, rules,
      head: [{ text: 'CB' }, { text: t('modm.tableau.basis') }, { text: 'b' }, ...snap.colNames.map((_, j) => mark({ text: col(j) }, null, j)), ...tail({ text: t('modm.tableau.ratio') })],
      rows,
      ...(pivot ? { legend: [{ tag: 'pivot' as const, text: t('modm.tableau.pivot') }, { tag: 'changed' as const, text: t('modm.tableau.enteringLeaving') }] } : {}),
    },
  ];
}

/** The branch-and-bound tree as a table: a node per row, its parent named (each node's own tableaux are left out). */
function treeBlocks(tree: BBNode, varNames: string[], stopped: boolean, c: Ctx): Block[] {
  const { t, lang, shown } = c;
  const no = (id: string) => toLocaleDigits(String(Number(id) + 1), lang);
  const vec = (v: number[]) => ltr(`(${v.map((x) => decText(x, shown, lang)).join(', ')})`);
  const name = (k: number) => colLabel(varNames[k] ?? `x${k + 1}`);
  const rows: Cell[][] = [];
  const walk = (n: BBNode, parent: BBNode | null) => {
    const last = n.bounds.at(-1);
    const r = n.relaxation;
    const solved = r.status === 'optimal' && r.x && r.value;
    const open = stopped && n.branchVar !== undefined && n.children.length < 2;
    const fate = n.incumbent ? t('modm.bb.incumbent') : n.pruned ? t(`modm.bb.pruned.${n.pruned}`) : open ? t('modm.bb.unexplored') : n.branchVar !== undefined ? t('modm.bb.branch', { name: ltr(name(n.branchVar)) }) : '';
    rows.push([
      { text: no(n.id) }, { text: parent ? no(parent.id) : '—' },
      { text: last ? relation(name(last.var), last.rel === '<=' ? '≤' : '≥', toLocaleDigits(String(last.value), lang)) : t('export.bb.root') },
      { text: solved ? vec(r.x!.slice(0, varNames.length)) : t(`modm.bb.status.${r.status}`) },
      { text: solved ? (r.value!.length > 1 ? vec(r.value!) : ltr(decText(r.value![0]!, shown, lang))) : '—', ...(solved && r.value!.length === 1 ? { value: r.value![0]! } : {}) },
      { text: fate, ...(n.incumbent ? { strong: true } : {}) },
    ].map((x: Cell): Cell => (n.incumbent ? { ...x, tags: ['chosen'] } : x)));
    n.children.forEach((k) => walk(k, n));
  };
  walk(tree, null);
  return [
    ...(stopped ? [{ type: 'p', tone: 'note', text: t('modm.bb.stopped') } as const] : []),
    { type: 'table', caption: t('modm.bb.title'), first: 1, head: ['node', 'parent', 'bound', 'x', 'value', 'fate'].map((k) => ({ text: t(`export.bb.${k}`) })), rows },
  ];
}

export function plotBlock(plot: RegionPlot, varNames: string[], c: Ctx): Block {
  const { t } = c;
  const goal = plot.lines.some((l) => l.kind === 'goal');
  const top = Math.max(0, ...plot.polygons.map((p) => p.level));
  return {
    type: 'image', ...regionSvg(plot, varNames.map(colLabel), (x) => decText(x, c.shown, c.lang)),
    alt: t('modm.plot.label', { x: ltr(colLabel(varNames[0] ?? 'x1')), y: ltr(colLabel(varNames[1] ?? 'x2')) }),
    notes: [
      ...(goal && top > 0 ? [t('modm.plot.levelAfter', { level: ltr(pLabel(top)) })] : []),
      ...(plot.clipped ? [t('modm.plot.clipped')] : []),
    ],
  };
}

export interface StepExtras { varNames: string[]; stopNotes: string[] }

/** A step and its nested steps. `no` is its number, such as "3" or "3.1". */
export function stepBlocks(step: Step, no: string, names: Names, c: Ctx, extras?: StepExtras, depth: 0 | 1 = 0): Block[] {
  const { t, lang, shown } = c;
  const params = displayParams(step.explanation.params, names, t, lang, shown);
  const out: Block[] = [
    { type: 'h', level: depth === 0 ? 2 : 3, no: toLocaleDigits(no, lang), text: t(step.titleKey, params) },
    { type: 'p', text: t(step.explanation.key, params) },
  ];
  if (step.formula) out.push({ type: 'formula', latex: [step.formula], label: t('step.formula') });
  if (step.substitutions?.length) out.push({ type: 'formula', latex: step.substitutions.map((s) => s.latex), label: t('step.substitution') });
  for (const tb of step.tables ?? []) out.push(matrixBlock(tb, names, c));
  if (step.tree) out.push(...treeBlocks(step.tree, extras?.varNames ?? [], !!step.notes?.some((n) => extras?.stopNotes.includes(n.key)), c));
  else step.tableaux?.forEach((s, k) => out.push(...tableauBlocks(s, k, c)));
  if (step.plot) out.push(plotBlock(step.plot, extras?.varNames ?? ['x1', 'x2'], c));
  for (const n of step.notes ?? []) out.push({ type: 'p', tone: 'note', text: t(n.key, displayParams(n.params, names, t, lang, shown)) });
  step.children?.forEach((k, i) => out.push(...stepBlocks(k, `${no}.${i + 1}`, names, c, extras, 1)));
  return out;
}
