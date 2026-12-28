/**
 * The Excel sheets a problem is typed into: the empty template, its filled example, and the "Data" / "Model" sheet of
 * an exported report. importSheet.ts reads them back by their labels, in either language.
 */
import { SCALE_LABELS, type Problem } from '../problem/model';
import type { ModmProblem } from '../problem/modm/model';
import { READY_RANGES } from '../problem/ranges';
import { parseNumber } from '../problem/model';
import { SAMPLES } from '../samples';
import { MODM_SAMPLES } from '../samples/ch2';
import { goalLabel, objLabel, varLabel } from '../ui/modm/ModelPanel';
import { INK, type Ctx } from './doc';
import { rangeText } from './labels';
import { banner, generalFormat, S, textHeight, XL_BODY, XL_FONT } from './look';
import { colName, writeXlsx, type Sheet, type Style, type Validation, type XCell } from './ooxml/xlsx';

type C = Pick<Ctx, 't' | 'lang'>;

const INPUT: Style = { size: 10, color: '2B3345', h: 'center', bottom: INK.line, right: INK.line, left: INK.line };
const NAME: Style = { ...S.head, color: INK.ink, size: 10, left: INK.line, right: INK.line };
const LABEL: Style = { size: 10, bold: true, color: INK.navy, fill: INK.wash, bottom: INK.line, indent: 1 };
const BAND: Style = { size: 9, bold: true, color: INK.oxblood, fill: INK.paper, indent: 1, top: INK.gold, bottom: INK.gold };
const LISTS = 'lists';

/** What the dropdowns offer; one hidden sheet holds them all. */
function listsSheet({ t, lang }: C): Sheet {
  const cols = [
    ['quantitative', 'qualitative'].map((k) => t(`kind.${k}`)),
    ['positive', 'negative'].map((k) => t(`direction.short.${k}`)),
    [t('sheet.bookScale'), ...READY_RANGES.map((r) => rangeText(r, { t, lang }))],
    SCALE_LABELS.map((k) => t(`scale.${k}`)),
    ['objective', 'constraint', 'goal'].map((k) => t(`sheet.row.${k}`)),
    ['max', 'min'],
    ['≤', '≥', '='],
    ['continuous', 'integer'].map((k) => t(`sheet.var.${k}`)),
  ];
  return { name: LISTS, hidden: true, cols: cols.map(() => 18), rows: Array.from({ length: 9 }, (_, i) => ({ cells: cols.map((c) => (c[i] ? { v: c[i] } : null)) })) };
}
/** Range of a list column, plus column I, which stays empty: "nothing to offer here". */
const LIST = { kind: `${LISTS}!$A$1:$A$2`, direction: `${LISTS}!$B$1:$B$2`, range: `${LISTS}!$C$1:$C$${READY_RANGES.length + 1}`, scale: `${LISTS}!$D$1:$D$${SCALE_LABELS.length}`, row: `${LISTS}!$E$1:$E$3`, sense: `${LISTS}!$F$1:$F$2`, rel: `${LISTS}!$G$1:$G$3`, variable: `${LISTS}!$H$1:$H$2`, none: `${LISTS}!$I$1` };

/** A typed number goes in as a number; "1/3" and half-typed text stay text. */
const typed = (v: string, fa: boolean, base: Style): XCell => {
  const x = v.includes('/') ? null : parseNumber(v);
  return x === null ? { v, s: { ...base, format: '@' } } : { v: x, s: { ...base, format: generalFormat(fa) } };
};

/** MADM: criteria across, alternatives down. `room`: empty columns and rows left to fill. */
export function dataSheet(p: Problem | null, c: C, name: string, title: string, room = { cols: 0, rows: 0 }): Sheet {
  const { t, lang } = c;
  const fa = lang === 'fa';
  const n = (p?.criteria.length ?? 0) + room.cols, m = (p?.alternatives.length ?? 0) + room.rows;
  const crit = (j: number) => p?.criteria[j];
  const sheet: Sheet = { name, cols: [24, ...Array.from({ length: n }, (_, j) => Math.min(26, Math.max(17, (crit(j)?.name.length ?? 0) * 0.9 + 4)))], rows: [], merges: [], landscape: true, tab: INK.gold };
  banner(sheet, title, t('sheet.data.sub'), n + 1);
  const line = (label: string, cell: (j: number) => XCell, h = 21, s: Style = LABEL) => sheet.rows.push({ h, cells: [{ v: label, s }, ...Array.from({ length: n }, (_, j) => cell(j))] });
  const top = sheet.rows.length;
  line(t('crit'), (j) => ({ v: crit(j)?.name ?? '', s: NAME }), 34, { ...LABEL, bottom: `!${INK.navy}`, fill: INK.soft });
  line(t('editor.kind'), (j) => ({ v: crit(j) ? t(`kind.${crit(j)!.kind}`) : '', s: INPUT }));
  line(t('editor.direction'), (j) => ({ v: crit(j) ? t(`direction.short.${crit(j)!.direction}`) : '', s: INPUT }));
  line(t('editor.range'), (j) => { const k = crit(j); return { v: k?.kind === 'qualitative' ? (k.range ? rangeText(k.range, c) : t('sheet.bookScale')) : '', s: INPUT }; });
  line(t('editor.unit'), (j) => ({ v: crit(j)?.unit ?? '', s: INPUT }));
  line(t('sheet.weight'), (j) => typed(p?.weights.kind === 'direct' ? p.weights.direct[j] ?? '' : '', fa, INPUT));
  sheet.rows.push({ h: 20, cells: Array.from({ length: n + 1 }, (_, j) => (j === 0 ? { v: t('sheet.alternatives'), s: BAND } : { s: BAND })) });
  const body = sheet.rows.length;
  for (let i = 0; i < m; i++) {
    sheet.rows.push({ h: 21, cells: [{ v: p?.alternatives[i] ?? '', s: { ...S.rowName, right: INK.line } }, ...Array.from({ length: n }, (_, j): XCell => {
      const v = p?.values[i]?.[j] ?? '';
      const k = crit(j);
      if (k?.kind === 'qualitative' && !k.range) return { v: v ? t(`scale.${v}`) : '', s: INPUT };
      return typed(v, fa, INPUT);
    })] });
  }
  if (n === 0) return sheet;
  // a few more columns and rows than drawn also get their dropdowns
  const lastCol = colName(Math.max(n, 20)), lastRow = Math.max(body + m, 100);
  const across = (k: number) => `B${top + 1 + k}:${lastCol}${top + 1 + k}`;
  const strict = (list: string) => ({ title: t('sheet.pick.title'), text: t('sheet.pick.text', { list }) });
  sheet.validations = [
    { ref: across(1), list: LIST.kind, title: t('editor.kind'), prompt: t('sheet.tip.kind'), strict: strict(`${t('kind.quantitative')} / ${t('kind.qualitative')}`) },
    { ref: across(2), list: LIST.direction, title: t('editor.direction'), prompt: t('sheet.tip.direction'), strict: strict(`${t('direction.short.positive')} / ${t('direction.short.negative')}`) },
    { ref: across(3), list: LIST.range, title: t('editor.range'), prompt: t('sheet.tip.range') },
    { ref: `B${body + 1}:${lastCol}${lastRow}`, list: `IF(AND(B$${top + 2}="${t('kind.qualitative')}",OR(B$${top + 4}="",B$${top + 4}="${t('sheet.bookScale')}")),${LIST.scale},${LIST.none})` },
  ];
  sheet.freeze = { row: body, col: 1 };
  return sheet;
}

/** The columns of the MODM sheet before the variables, by label key. */
export const MODEL_COLS = ['sheet.col.row', 'sheet.col.name', 'sheet.col.sign', 'sheet.col.rhs', 'sheet.col.priority', 'sheet.col.wMinus', 'sheet.col.wPlus'] as const;

/** MODM: a row per objective, constraint and goal; a column per variable. */
export function modelSheet(p: ModmProblem | null, c: C, name: string, title: string, room = { cols: 0, rows: 0 }): Sheet {
  const { t, lang } = c;
  const fa = lang === 'fa';
  const fixed = MODEL_COLS.length;
  const n = (p?.variables.length ?? 0) + room.cols;
  const sheet: Sheet = { name, cols: [18, 26, 15, 16, 11, 11, 11, ...Array.from({ length: n }, () => 11)], rows: [], merges: [], landscape: true, tab: INK.gold };
  banner(sheet, title, t('sheet.model.sub'), fixed + n);
  const top = sheet.rows.length;
  const vars = Array.from({ length: n }, (_, j) => (p?.variables[j] ? varLabel(p, j) : p ? '' : `x${j + 1}`));
  sheet.rows.push({ h: 36, cells: [...MODEL_COLS.map((k): XCell => ({ v: t(k), s: S.head })), ...vars.map((v): XCell => ({ v, s: { ...NAME, dir: 'ltr' } }))] });
  const off: Style = { ...INPUT, fill: INK.wash };
  sheet.rows.push({ h: 22, cells: [{ v: t('sheet.row.variable'), s: LABEL }, ...MODEL_COLS.slice(1).map((): XCell => ({ s: off })), ...vars.map((v, j): XCell => ({ v: v ? t(p?.variables[j]?.integer ? 'sheet.var.integer' : 'sheet.var.continuous') : '', s: { ...INPUT, size: 9 } }))] });
  const body = sheet.rows.length;
  const num = (v: string) => typed(v, fa, INPUT);
  const row = (kind: string, label: string, sign: string, rhs: string | null, goal: [string, string, string] | null, coeffs: string[]) => sheet.rows.push({ h: 21, cells: [
    { v: kind, s: LABEL }, { v: label, s: { ...INPUT, h: undefined, indent: 1 } as Style }, { v: sign, s: { ...INPUT, dir: 'ltr' } }, rhs === null ? { s: off } : num(rhs),
    ...(goal ? goal.map(num) : [{ s: off }, { s: off }, { s: off }]), ...vars.map((_, j) => num(coeffs[j] ?? '')),
  ] });
  const REL = { '<=': '≤', '>=': '≥', '=': '=' } as const;
  p?.objectives.forEach((o, i) => row(t('sheet.row.objective'), objLabel(p, i), o.sense, null, null, o.coeffs));
  p?.system.forEach((r) => row(t('sheet.row.constraint'), '', REL[r.rel], r.rhs, null, r.coeffs));
  p?.goals.forEach((g, i) => row(t('sheet.row.goal'), goalLabel(p, i), REL[g.rel], g.target, [String(g.priority), g.unwantedMinus ? g.weightMinus : '', g.unwantedPlus ? g.weightPlus : ''], g.coeffs));
  for (let i = 0; i < room.rows; i++) sheet.rows.push({ h: 21, cells: [{ s: LABEL }, { s: { ...INPUT, h: undefined, indent: 1 } as Style }, { s: { ...INPUT, dir: 'ltr' } }, ...Array.from({ length: 4 + n }, (): XCell => ({ s: { ...INPUT, format: generalFormat(fa) } }))] });
  const a = body + 1, z = Math.max(sheet.rows.length, 100);
  const list = (col: string, l: string, tip: string, title: string): Validation => ({ ref: `${col}${a}:${col}${z}`, list: l, title, prompt: tip });
  sheet.validations = [
    list('A', LIST.row, t('sheet.tip.row'), t('sheet.col.row')),
    list('C', `IF($A${a}="${t('sheet.row.objective')}",${LIST.sense},${LIST.rel})`, t('sheet.tip.sign'), t('sheet.col.sign')),
    { ref: `${colName(fixed)}${body}:${colName(fixed + Math.max(n, 20) - 1)}${body}`, list: LIST.variable, title: t('sheet.row.variable'), prompt: t('sheet.tip.variable') },
    ...(['E', 'F', 'G'] as const).map((k, i): Validation => ({ ref: `${k}${a}:${k}${z}`, list: LIST.none, title: t(MODEL_COLS[4 + i]!), prompt: t(i === 0 ? 'sheet.tip.priority' : 'sheet.tip.deviation') })),
  ];
  sheet.freeze = { row: body, col: 2 };
  return sheet;
}

function guideSheet(c: C, side: 'madm' | 'modm'): Sheet {
  const { t } = c;
  const sheet: Sheet = { name: t('sheet.guide'), cols: [6, 30, 74], rows: [], merges: [], tab: INK.navy };
  banner(sheet, t(`sheet.guide.${side}.title`), t('sheet.guide.sub'), 3);
  const head = (text: string) => { const r = sheet.rows.length + 1; sheet.rows.push({ h: 28, cells: [{ v: text, s: S.h1 }, { s: S.h1 }, { s: S.h1 }] }, { h: 6, cells: [] }); sheet.merges!.push(`A${r}:C${r}`); };
  const lines = (key: string) => t(key).split('\n');
  head(t('sheet.guide.steps'));
  lines(`sheet.guide.${side}.steps`).forEach((x, k) => {
    const r = sheet.rows.length + 1;
    sheet.rows.push({ h: Math.max(24, textHeight(x, 96)), cells: [{ v: k + 1, s: { size: 11, bold: true, color: INK.gold, h: 'center', format: generalFormat(c.lang === 'fa') } }, { v: x, s: { ...S.text, v: 'center' } }, { s: S.text }] });
    sheet.merges!.push(`B${r}:C${r}`);
  });
  sheet.rows.push({ h: 16, cells: [] });
  head(t('sheet.guide.fields'));
  lines(`sheet.guide.${side}.fields`).forEach((x) => {
    const [a, b] = x.split(' :: ');
    const r = sheet.rows.length + 1;
    sheet.rows.push({ h: Math.max(26, textHeight(b ?? '', 68) + 4), cells: [{ v: a ?? '', s: LABEL }, { s: LABEL }, { v: b ?? '', s: { size: 10, color: '2B3345', wrap: true, bottom: INK.line, indent: 1 } }] });
    sheet.merges!.push(`A${r}:B${r}`);
  });
  sheet.rows.push({ h: 14, cells: [] });
  const r = sheet.rows.length + 1;
  sheet.rows.push({ h: textHeight(t(`sheet.guide.${side}.note`), 96) + 12, cells: [{ v: t(`sheet.guide.${side}.note`), s: S.note }, { s: S.note }, { s: S.note }] });
  sheet.merges!.push(`A${r}:C${r}`);
  return sheet;
}

/** The example inside the template: qualitative and quantitative criteria / goals with priorities. */
const EXAMPLE = { madm: 'company', modm: 'ex2-9' };

export function templateBook(side: 'madm' | 'modm', c: C): Uint8Array {
  const { t, lang } = c;
  const sheets = side === 'madm'
    ? [dataSheet(null, c, t('sheet.data'), t('sheet.data.title'), { cols: 8, rows: 15 }), dataSheet(SAMPLES.find((s) => s.id === EXAMPLE.madm)!.problem(lang), c, t('sheet.example'), t('sheet.example.title'))]
    : [modelSheet(null, c, t('sheet.model'), t('sheet.model.title'), { cols: 6, rows: 18 }), modelSheet(MODM_SAMPLES.find((s) => s.id === EXAMPLE.modm)!.problem(lang), c, t('sheet.example'), t('sheet.example.title'))];
  return writeXlsx({ rtl: lang === 'fa', font: XL_FONT, body: XL_BODY, title: t(`sheet.guide.${side}.title`), author: '', sheets: [guideSheet(c, side), ...sheets.map((s, i) => (i === 1 ? { ...s, tab: INK.grey } : s)), listsSheet(c)] });
}

/** The problem as sheets for a report: the same layout, so the exported file can be opened in the app again. */
export const inputSheets = (p: Problem | ModmProblem, c: C): Sheet[] => [
  'kind' in p ? modelSheet(p, c, c.t('sheet.model'), c.t('sheet.model.title')) : dataSheet(p, c, c.t('sheet.data'), c.t('sheet.data.title')),
  listsSheet(c),
];
