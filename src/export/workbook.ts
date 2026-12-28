/** The report as an Excel workbook: a summary, the input again (it can be reopened), then a sheet per part of the solution. */
import { INK, TAG_FILL, type Block, type Cell, type DocSection, type ReportDoc } from './doc';
import { banner, numberFormat, S, textHeight, XL_BODY, XL_FONT } from './look';
import { colName, writeXlsx, type Sheet, type Style, type XCell } from './ooxml/xlsx';
import { flat } from './ooxml/xml';

export interface BookLabels { summary: string; formulas: string }

const hasTable = (s: DocSection) => s.blocks.some((b) => b.type === 'table' || b.type === 'image' || b.type === 'bars');

class SheetWriter {
  readonly sheet: Sheet;
  constructor(name: string, private doc: ReportDoc, private decimals: number, private png: Map<string, Uint8Array>, blocks: Block[], tab: string) {
    const widest = Math.max(6, ...blocks.map((b) => (b.type === 'table' ? b.head.length : 0)));
    const tableau = blocks.some((b) => b.type === 'table' && b.ltr);
    const plain = blocks.flatMap((b) => (b.type === 'table' && !b.ltr ? [b] : []));
    // each column is as wide as its longest word needs, within reason
    const need = (j: number) => Math.max(tableau ? 11 : 13, ...plain.map((b) => Math.min(24, Math.max(...[b.head[j], ...b.rows.map((r) => r[j])].map((c) => Math.max(...flat(c?.text ?? '').split(' ').map((x) => x.length)) + 4)))));
    const name0 = Math.max(tableau ? 13 : 22, ...blocks.map((b) => (b.type === 'bars' ? Math.min(38, Math.max(...b.items.map((x) => flat(x.label).length + 6))) : 0)), ...plain.map((b) => Math.min(38, Math.max(...b.rows.map((r) => flat(r[0]!.text).length + 5)))));
    this.sheet = { name, cols: [name0, ...Array.from({ length: widest - 1 }, (_, j) => need(j + 1))], rows: [], merges: [], bars: [], pictures: [], landscape: widest > 7, tab };
  }
  private get width() { return this.sheet.cols.reduce((a, b) => a + b, 0); }
  private get n() { return this.sheet.cols.length; }

  title(title: string, sub: string) { banner(this.sheet, flat(title), flat(sub), this.n); }
  private nameHeight(text: string) { return textHeight(flat(text), this.sheet.cols[0]! - 4); }
  gap(h = 10) { this.sheet.rows.push({ h, cells: [] }); }

  /** Text across the whole sheet. */
  line(text: string, s: Style, minHeight = 0) {
    const t = flat(text);
    const cells: XCell[] = Array.from({ length: this.n }, (_, j) => (j === 0 ? { v: t, s } : { s }));
    this.sheet.merges!.push(`A${this.sheet.rows.length + 1}:${colName(this.n - 1)}${this.sheet.rows.length + 1}`);
    this.sheet.rows.push({ h: Math.max(minHeight, textHeight(t, this.width, s.size)), cells });
  }

  private cell(c: Cell, base: Style): XCell {
    const fill = c.tags?.map((x) => TAG_FILL[x]).find(Boolean);
    const color = c.tags?.includes('tie') ? INK.oxblood : c.muted || c.tags?.includes('zero') ? INK.muted : base.color;
    const s: Style = { ...base, ...(fill ? { fill } : {}), ...(color ? { color } : {}), ...(c.strong ? { bold: true } : {}), ...(c.muted ? { size: 9, bold: false } : {}) };
    const text = flat(c.text);
    if (c.value !== undefined && !text.includes('/')) return { v: c.value, s: { ...s, format: numberFormat(this.doc.lang === 'fa', c.value, this.decimals), dir: 'ltr' } };
    // text without a Persian letter (a formula, a tableau entry) reads left to right
    return { v: text, s: /[\u0621-\u064a\u067e-\u06cc]/.test(text) ? s : { ...s, dir: 'ltr' } };
  }

  block(b: Block) {
    switch (b.type) {
      case 'h': this.gap(8); this.line(`${b.no ? `${b.no}.  ` : ''}${b.text}`, S.h2, 22); return;
      case 'p': this.line(b.text, b.tone === 'note' ? S.note : b.tone === 'muted' ? S.muted : S.text); return;
      case 'list': b.items.forEach((x) => this.line(`•  ${x}`, S.text)); return;
      case 'formula': return;
      case 'bars': {
        const at = this.sheet.rows.length;
        this.sheet.rows.push({ h: 24, cells: [{ v: b.head[0], s: { ...S.head, h: undefined, indent: 1 } as Style }, { v: b.head[1], s: S.head }, { s: S.head }] });
        this.sheet.merges!.push(`B${at + 1}:C${at + 1}`);
        b.items.forEach((it) => {
          const i = this.sheet.rows.length;
          const s: Style = { ...S.cell, bold: true, color: INK.ink, format: numberFormat(this.doc.lang === 'fa', it.value === 1 ? 1 : it.value, this.decimals) };
          this.sheet.rows.push({ h: Math.max(22, this.nameHeight(it.label)), cells: [{ v: flat(it.label), s: S.rowName }, { v: it.value, s }, { s }] });
          this.sheet.merges!.push(`B${i + 1}:C${i + 1}`);
        });
        this.sheet.bars!.push({ ref: `B${at + 2}:B${at + 1 + b.items.length}`, color: 'A9B8DC' });
        this.gap();
        return;
      }
      case 'table': {
        if (b.caption) this.line(b.caption, S.muted, 20);
        const longest = Math.max(...b.head.map((h, j) => textHeight(flat(h.text), Math.max(4, (this.sheet.cols[j] ?? 12) - 2))));
        this.sheet.rows.push({ h: Math.max(24, longest + 4), cells: b.head.map((c, j) => this.cell({ ...c, strong: true }, j < b.first && !b.ltr ? { ...S.head, h: undefined, indent: 1 } as Style : S.head)) });
        b.rows.forEach((r, i) => this.sheet.rows.push({ h: b.ltr ? 21 : Math.max(21, this.nameHeight(r[0]!.text)), cells: r.map((c, j) => {
          const base: Style = j < b.first ? (b.ltr ? { ...S.cell, bold: true, color: INK.ink } : S.rowName) : S.cell;
          return this.cell(c, { ...base, ...(b.rules?.includes(i) ? { top: `!${INK.grey}` } : {}), ...(i === b.rows.length - 1 ? { bottom: `!${INK.navy}` } : {}) });
        }) }));
        if (b.legend?.length) this.sheet.rows.push({ h: 18, cells: b.legend.slice(0, this.n).map(({ tag, text }) => ({ v: flat(text), s: { size: 8, color: INK.muted, h: 'center', ...(TAG_FILL[tag] ? { fill: TAG_FILL[tag]! } : {}) } })) });
        this.gap();
        return;
      }
      case 'image': {
        const png = this.png.get(b.svg);
        if (!png) return;
        const w = 420, h = (w * b.height) / b.width;
        this.sheet.pictures!.push({ png, col: 0, row: this.sheet.rows.length, width: w, height: h, alt: flat(b.alt) });
        for (let left = h * 0.75 + 6; left > 0; left -= 20) this.gap(20);
        b.notes.forEach((x) => this.line(x, S.muted));
      }
    }
  }
}

/** `input`: sheets that hold the problem in the template's layout; `lists` is their hidden companion. */
export function reportWorkbook(doc: ReportDoc, input: Sheet[], png: Map<string, Uint8Array>, decimals: number, labels: BookLabels): Uint8Array {
  const sheets: Sheet[] = [];
  const own = new Set(['weights', 'ranking']);
  const sub = [doc.date, doc.author].filter(Boolean).join('  ·  ');
  const inSummary = doc.sections.filter((s) => s.part === 'main' && !own.has(s.id) && s.id !== 'problem');

  const first = new SheetWriter(labels.summary, doc, decimals, png, inSummary.flatMap((s) => s.blocks), INK.gold);
  first.title(doc.title, sub);
  const card: Style = { fill: INK.paper, indent: 1, wrap: true };
  first.line(doc.verdict.label, { ...card, size: 9, bold: true, color: INK.oxblood }, 24);
  first.line(doc.verdict.title, { ...card, size: flat(doc.verdict.title).length > 50 ? 13 : 18, bold: true, color: INK.ink }, 36);
  first.line(doc.verdict.facts, { ...card, size: 9, color: INK.muted }, 20);
  if (doc.verdict.text) first.line(doc.verdict.text, { ...card, size: 10, color: '2B3345', bottom: INK.gold }, 30);
  for (const s of inSummary) { first.gap(14); first.line(s.title, S.h1, 26); first.gap(4); s.blocks.forEach((b) => first.block(b)); }
  first.gap(14);
  first.line(`${labels.formulas} ${doc.footer}`, S.muted);
  sheets.push(first.sheet, ...input.filter((s) => !s.hidden));

  const page = (s: DocSection, tab: string) => {
    const w = new SheetWriter(flat(s.title), doc, decimals, png, s.blocks, tab);
    w.title(s.title, sub);
    s.blocks.forEach((b) => w.block(b));
    w.sheet.freeze = { row: 3, col: 0 };
    sheets.push(w.sheet);
  };
  doc.sections.filter((s) => s.part === 'main' && own.has(s.id)).forEach((s) => page(s, INK.navy));
  doc.sections.filter((s) => s.part === 'steps' && hasTable(s)).forEach((s) => page(s, INK.grey));
  sheets.push(...input.filter((s) => s.hidden));
  return writeXlsx({ rtl: doc.lang === 'fa', font: XL_FONT, body: XL_BODY, title: flat(doc.title), author: doc.author, sheets });
}
