/** The look every Excel sheet shares, in the colours of the brand kit. */
import { INK } from './doc';
import { colName, type Sheet, type Style, type XCell } from './ooxml/xlsx';

/** The face of every output. An .xlsx file cannot carry a font: where it is not installed, Excel puts its own in place. */
export const XL_FONT = 'Vazirmatn';
/** Excel for Mac draws the half-space of «وزن‌ها» as a full space in the regular cut when the variable font is installed too; not in this one. */
export const XL_BODY = 'Vazirmatn Medium';
const TEXT = '2B3345';

export const S = {
  title: { size: 16, bold: true, color: 'FFFFFF', fill: INK.ink, indent: 1 },
  sub: { size: 9, color: 'D9CDB4', fill: INK.ink, indent: 1, wrap: true },
  gold: { fill: INK.gold },
  h1: { size: 13, bold: true, color: INK.ink, bottom: INK.gold },
  h2: { size: 11, bold: true, color: INK.navy },
  text: { size: 10, color: TEXT, wrap: true, v: 'top' },
  muted: { size: 9, color: INK.muted, wrap: true, v: 'top' },
  note: { size: 9, color: TEXT, fill: INK.paper, wrap: true, indent: 1 },
  head: { size: 10, bold: true, color: INK.navy, fill: INK.soft, h: 'center', wrap: true, bottom: `!${INK.navy}` },
  rowName: { size: 10, bold: true, color: INK.ink, bottom: INK.line, wrap: true, indent: 1 },
  cell: { size: 10, color: TEXT, h: 'center', bottom: INK.line },
} satisfies Record<string, Style>;

/** The navy band at the top of a sheet with the gold line under it. */
export function banner(sheet: Sheet, title: string, sub: string, cols: number) {
  const fill = (v: string, s: Style): XCell[] => Array.from({ length: cols }, (_, j) => (j === 0 ? { v, s } : { s }));
  const last = colName(cols - 1);
  const at = sheet.rows.length;
  sheet.rows.push({ h: 36, cells: fill(title, S.title) }, { h: 20, cells: fill(sub, S.sub) }, { h: 3, cells: fill('', S.gold) }, { h: 10, cells: [] });
  (sheet.merges ??= []).push(`A${at + 1}:${last}${at + 1}`, `A${at + 2}:${last}${at + 2}`);
}

/** Height of a wrapped text in a cell `width` characters wide. */
export const textHeight = (text: string, width: number, size = 10) => Math.max(1, text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil((l.length * (size / 10) * 0.95) / width)), 0)) * size * 1.6 + 6;

/** Persian digits come from the number format, so the cell still holds a number. */
export const numberFormat = (fa: boolean, x: number, decimals: number) => `${fa ? '[$-3000429]' : ''}${Number.isInteger(x) ? '0' : `0.${'0'.repeat(Math.max(1, decimals))}`}`;
export const generalFormat = (fa: boolean) => (fa ? '[$-3000429]General' : 'General');
