/** A small Excel writer: styles, right-to-left sheets, dropdowns, data bars, pictures and print setup. */
import { esc, HEAD, NS_R, relsXml, zipFiles } from './xml';

export interface Style {
  size?: number; bold?: boolean; italic?: boolean; color?: string;
  fill?: string;
  /** colour of a side's line; "!" in front makes it a thicker one */
  top?: string; bottom?: string; left?: string; right?: string;
  h?: 'left' | 'center' | 'right'; v?: 'top' | 'center'; wrap?: boolean; indent?: number;
  /** reading order of the cell; default: from its text */
  dir?: 'ltr' | 'rtl';
  format?: string;
}
export interface XCell { v?: string | number; s?: Style }
export interface Validation { ref: string; list: string; title?: string; prompt?: string; /** a value outside the list is refused */ strict?: { title: string; text: string } }
export interface Picture { png: Uint8Array; col: number; row: number; width: number; height: number; alt: string }
export interface Sheet {
  name: string;
  cols: number[];
  rows: { h?: number; cells: (XCell | null)[] }[];
  merges?: string[];
  freeze?: { row: number; col: number };
  validations?: Validation[];
  /** cells drawn with a bar behind the number */
  bars?: { ref: string; color: string }[];
  pictures?: Picture[];
  landscape?: boolean;
  /** first and last row repeated on every printed page (1-based) */
  repeat?: [number, number];
  hidden?: boolean;
  tab?: string;
}
export interface Book { rtl: boolean; /** faces of bold and of other text */ font: string; body?: string; title: string; author: string; sheets: Sheet[] }

export const colName = (j: number): string => (j >= 26 ? colName(Math.floor(j / 26) - 1) : '') + String.fromCharCode(65 + (j % 26));
export const ref = (row: number, col: number) => `${colName(col)}${row + 1}`;

/** Sheet names Excel accepts: at most 31 characters, none of []:*?/\, no repeats, no apostrophe at the ends. */
export function sheetNames(names: string[]): string[] {
  const seen = new Set<string>();
  return names.map((raw) => {
    const base = raw.replace(/[[\]:*?/\\\u0000-\u001f\u200e\u200f\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').replace(/^['\s]+|['\s]+$/g, '').slice(0, 31).trim() || 'Sheet';
    let name = base;
    for (let k = 2; seen.has(name.toLowerCase()); k++) name = `${base.slice(0, 31 - String(k).length - 1)} ${k}`;
    seen.add(name.toLowerCase());
    return name;
  });
}

/** Collects the distinct fonts, fills, borders and formats the cells use. */
class Styles {
  private fonts: string[]; private fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  private borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>']; private formats: string[] = [];
  private xfs: string[]; private keys = new Map<string, number>();
  constructor(private face: string, private body: string, private rtl: boolean) {
    this.fonts = [this.font({})];
    this.xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  }
  private font(s: Style) {
    return `<font>${s.bold ? '<b/>' : ''}${s.italic ? '<i/>' : ''}<sz val="${s.size ?? 10}"/><color rgb="FF${s.color ?? '2B3345'}"/><name val="${s.bold ? this.face : this.body}"/><family val="2"/></font>`;
  }
  private static add(list: string[], x: string) { const i = list.indexOf(x); return i >= 0 ? i : list.push(x) - 1; }
  id(s: Style | undefined): number {
    if (!s) return 0;
    const key = JSON.stringify(s);
    const old = this.keys.get(key);
    if (old !== undefined) return old;
    const side = (n: string, c?: string) => (c ? `<${n} style="${c[0] === '!' ? 'medium' : 'thin'}"><color rgb="FF${c.replace('!', '')}"/></${n}>` : `<${n}/>`);
    const font = Styles.add(this.fonts, this.font(s));
    const fill = s.fill ? Styles.add(this.fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const border = Styles.add(this.borders, `<border>${side('left', s.left)}${side('right', s.right)}${side('top', s.top)}${side('bottom', s.bottom)}<diagonal/></border>`);
    const fmt = s.format ? 164 + Styles.add(this.formats, s.format) : 0;
    // text starts at the sheet's own side, also when its first letter is Latin
    const align = `<alignment horizontal="${s.h ?? (this.rtl ? 'right' : 'left')}" vertical="${s.v ?? 'center'}"${s.wrap ? ' wrapText="1"' : ''}${s.indent ? ` indent="${s.indent}"` : ''} readingOrder="${(s.dir ?? (this.rtl ? 'rtl' : 'ltr')) === 'ltr' ? 1 : 2}"/>`;
    const id = this.xfs.push(`<xf numFmtId="${fmt}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0"${fmt ? ' applyNumberFormat="1"' : ''} applyFont="1"${fill ? ' applyFill="1"' : ''}${border ? ' applyBorder="1"' : ''} applyAlignment="1">${align}</xf>`) - 1;
    this.keys.set(key, id);
    return id;
  }
  xml() {
    const list = (tag: string, items: string[]) => `<${tag} count="${items.length}">${items.join('')}</${tag}>`;
    return `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${this.formats.length ? list('numFmts', this.formats.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`)) : ''}${list('fonts', this.fonts)}${list('fills', this.fills)}${list('borders', this.borders)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', this.xfs)}<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  }
}

const quoted = (name: string) => `'${name.replace(/'/g, "''")}'`;
const CT = 'application/vnd.openxmlformats-officedocument';

function sheetXml(s: Sheet, book: Book, st: Styles, first: boolean): string {
  const cell = (c: XCell | null, i: number, j: number) => {
    if (!c) return '';
    const at = `r="${ref(i, j)}" s="${st.id(c.s)}"`;
    if (c.v === undefined || c.v === '') return `<c ${at}/>`;
    if (typeof c.v === 'number') return Number.isFinite(c.v) ? `<c ${at}><v>${c.v}</v></c>` : `<c ${at}/>`;
    return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${esc(c.v)}</t></is></c>`;
  };
  const f = s.freeze;
  const pane = f && (f.row || f.col)
    ? `<pane${f.col ? ` xSplit="${f.col}"` : ''}${f.row ? ` ySplit="${f.row}"` : ''} topLeftCell="${ref(f.row, f.col)}" activePane="${f.row && f.col ? 'bottomRight' : f.row ? 'bottomLeft' : 'topRight'}" state="frozen"/>`
    : '';
  const used = Math.max(1, ...s.rows.map((r) => r.cells.length));
  const width = Math.max(used, s.cols.length);
  return `${HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${NS_R}">`
    + `<sheetPr>${s.tab ? `<tabColor rgb="FF${s.tab}"/>` : ''}<pageSetUpPr fitToPage="1"/></sheetPr><dimension ref="A1:${ref(Math.max(0, s.rows.length - 1), width - 1)}"/>`
    + `<sheetViews><sheetView showGridLines="0"${book.rtl ? ' rightToLeft="1"' : ''}${first ? ' tabSelected="1"' : ''} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18" customHeight="1"/>`
    + `<cols>${s.cols.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
    + `<sheetData>${s.rows.map((r, i) => `<row r="${i + 1}"${r.h ? ` ht="${r.h}" customHeight="1"` : ''}>${r.cells.map((c, j) => cell(c, i, j)).join('')}</row>`).join('')}</sheetData>`
    + (s.merges?.length ? `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : '')
    + (s.bars ?? []).map((b, k) => `<conditionalFormatting sqref="${b.ref}"><cfRule type="dataBar" priority="${k + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="max"/><color rgb="FF${b.color}"/></dataBar></cfRule></conditionalFormatting>`).join('')
    + (s.validations?.length ? `<dataValidations count="${s.validations.length}">${s.validations.map((v) => `<dataValidation type="list" allowBlank="1"${v.prompt ? ' showInputMessage="1"' : ''}${v.strict ? ' showErrorMessage="1"' : ''}${v.strict ? ` errorTitle="${esc(v.strict.title.slice(0, 32))}" error="${esc(v.strict.text.slice(0, 220))}"` : ''}${v.prompt ? ` promptTitle="${esc((v.title ?? '').slice(0, 32))}" prompt="${esc(v.prompt.slice(0, 250))}"` : ''} sqref="${v.ref}"><formula1>${esc(v.list)}</formula1></dataValidation>`).join('')}</dataValidations>` : '')
    + '<printOptions horizontalCentered="1"/><pageMargins left="0.5" right="0.5" top="0.6" bottom="0.7" header="0.3" footer="0.35"/>'
    + `<pageSetup paperSize="9" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>&amp;C&amp;8&amp;P / &amp;N</oddFooter></headerFooter>`
    + (s.pictures?.length ? '<drawing r:id="rId1"/>' : '') + '</worksheet>';
}

const EMU = 9525;
const drawingXml = (pics: Picture[]) => `${HEAD}<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">${pics.map((p, k) => `<xdr:oneCellAnchor><xdr:from><xdr:col>${p.col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${p.row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round(p.width * EMU)}" cy="${Math.round(p.height * EMU)}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${k + 2}" name="Picture ${k + 1}" descr="${esc(p.alt)}"/><xdr:cNvPicPr><a:picLocks noChangeAspect="1"/></xdr:cNvPicPr></xdr:nvPicPr><xdr:blipFill><a:blip xmlns:r="${NS_R}" r:embed="rId${k + 1}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${Math.round(p.width * EMU)}" cy="${Math.round(p.height * EMU)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`).join('')}</xdr:wsDr>`;

export const coreXml = (title: string, author: string, now = new Date()) => {
  const at = now.toISOString().replace(/\.\d+Z$/, 'Z');
  return `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(title)}</dc:title><dc:creator>${esc(author)}</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${at}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${at}</dcterms:modified></cp:coreProperties>`;
};
export const CORE_REL = { type: 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties', target: 'docProps/core.xml' };

export function writeXlsx(book: Book): Uint8Array {
  const st = new Styles(book.font, book.body ?? book.font, book.rtl);
  const names = sheetNames(book.sheets.map((s) => s.name));
  const files: Record<string, string | Uint8Array> = {};
  const types = ['<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>', '<Default Extension="xml" ContentType="application/xml"/>', '<Default Extension="png" ContentType="image/png"/>'];
  const part = (path: string, type: string) => types.push(`<Override PartName="/${path}" ContentType="${type}"/>`);
  let media = 0, drawings = 0;
  const firstShown = book.sheets.findIndex((s) => !s.hidden);
  book.sheets.forEach((s, i) => {
    const path = `xl/worksheets/sheet${i + 1}.xml`;
    files[path] = sheetXml(s, book, st, i === firstShown);
    part(path, `${CT}.spreadsheetml.worksheet+xml`);
    if (!s.pictures?.length) return;
    const d = ++drawings;
    files[`xl/worksheets/_rels/sheet${i + 1}.xml.rels`] = relsXml([{ id: 'rId1', type: 'drawing', target: `../drawings/drawing${d}.xml` }]);
    files[`xl/drawings/drawing${d}.xml`] = drawingXml(s.pictures);
    part(`xl/drawings/drawing${d}.xml`, `${CT}.drawing+xml`);
    files[`xl/drawings/_rels/drawing${d}.xml.rels`] = relsXml(s.pictures.map((p, k) => { const m = `image${++media}.png`; files[`xl/media/${m}`] = p.png; return { id: `rId${k + 1}`, type: 'image', target: `../media/${m}` }; }));
  });
  const n = book.sheets.length;
  const titles = book.sheets.flatMap((s, i) => (s.repeat ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${esc(quoted(names[i]!))}!$${s.repeat[0]}:$${s.repeat[1]}</definedName>`] : []));
  files['xl/workbook.xml'] = `${HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${NS_R}"><bookViews><workbookView activeTab="${Math.max(0, firstShown)}"/></bookViews><sheets>${book.sheets.map((s, i) => `<sheet name="${esc(names[i]!)}" sheetId="${i + 1}"${s.hidden ? ' state="hidden"' : ''} r:id="rId${i + 1}"/>`).join('')}</sheets>${titles.length ? `<definedNames>${titles.join('')}</definedNames>` : ''}</workbook>`;
  files['xl/_rels/workbook.xml.rels'] = relsXml([...book.sheets.map((_, i) => ({ id: `rId${i + 1}`, type: 'worksheet', target: `worksheets/sheet${i + 1}.xml` })), { id: `rId${n + 1}`, type: 'styles', target: 'styles.xml' }]);
  files['xl/styles.xml'] = st.xml();
  files['docProps/core.xml'] = coreXml(book.title, book.author);
  files['_rels/.rels'] = relsXml([{ id: 'rId1', type: 'officeDocument', target: 'xl/workbook.xml' }, { id: 'rId2', ...CORE_REL }]);
  part('xl/workbook.xml', `${CT}.spreadsheetml.sheet.main+xml`);
  part('xl/styles.xml', `${CT}.spreadsheetml.styles+xml`);
  part('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml');
  return zipFiles({ '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${types.join('')}</Types>`, ...files });
}
