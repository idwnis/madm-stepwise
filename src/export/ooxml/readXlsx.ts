/** Reads the cells of an .xlsx file (Excel, LibreOffice, Google Sheets, Numbers): shown values only, no formulas or styles. */
import { strFromU8, unzipSync } from 'fflate';

export interface ReadCell {
  /** the value as text; a number in plain form ("0.28") */
  text: string;
  kind: 'number' | 'text' | 'date' | 'error';
}
export interface ReadSheet { name: string; hidden: boolean; /** row → column → cell, 0-based; empty cells are absent */ cells: Map<number, Map<number, ReadCell>> }

const MAX_BYTES = 10e6, MAX_UNZIPPED = 80e6;
const all = (n: Document | Element, tag: string) => [...n.getElementsByTagNameNS('*', tag)];
const attr = (e: Element, name: string) => [...e.attributes].find((a) => a.localName === name)?.value;
/** The visible text of a string item: its runs, without the phonetic guides Excel may store beside them. */
const textOf = (e: Element) => all(e, 't').filter((t) => t.parentElement?.localName !== 'rPh').map((t) => t.textContent ?? '').join('');

function position(ref: string): [number, number] | null {
  const m = /^([A-Z]{1,3})(\d+)$/.exec(ref);
  if (!m) return null;
  return [Number(m[2]) - 1, [...m[1]!].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1];
}

/** Built-in date formats, and custom ones that spell out a day, a month or a year outside quotes and brackets. */
function isDateFormat(id: number, code: string | undefined): boolean {
  if (code === undefined) return (id >= 14 && id <= 22) || (id >= 27 && id <= 36) || (id >= 45 && id <= 47) || (id >= 50 && id <= 58);
  return /[dmyhs]/i.test(code.replace(/"[^"]*"|\[[^\]]*\]|\\.|_.|\*./g, '').replace(/general/gi, ''));
}

/** Null when the bytes are not a readable workbook. */
export function readXlsx(bytes: Uint8Array): ReadSheet[] | null {
  if (bytes.length > MAX_BYTES) return null;
  try {
    let total = 0;
    const zip = unzipSync(bytes, { filter: (f) => { if (!/\.(xml|rels)$/i.test(f.name)) return false; total += f.originalSize; if (total > MAX_UNZIPPED) throw new Error('too large'); return true; } });
    const files = new Map(Object.entries(zip).map(([k, v]) => [k.replace(/^\//, '').toLowerCase(), v]));
    const xml = (path: string) => {
      const b = files.get(path.toLowerCase());
      if (!b) return null;
      const d = new DOMParser().parseFromString(strFromU8(b), 'text/xml');
      return d.getElementsByTagName('parsererror').length ? null : d;
    };
    const book = xml('xl/workbook.xml');
    const rels = xml('xl/_rels/workbook.xml.rels');
    if (!book || !rels) return null;
    const target = new Map(all(rels, 'Relationship').map((r) => [attr(r, 'Id'), attr(r, 'Target') ?? '']));
    const shared = all(xml('xl/sharedStrings.xml') ?? book, 'si').map(textOf);
    const styles = xml('xl/styles.xml');
    const codes = new Map(styles ? all(styles, 'numFmt').map((f) => [Number(attr(f, 'numFmtId')), attr(f, 'formatCode')]) : []);
    const xfs = styles ? all(styles, 'cellXfs').flatMap((x) => all(x, 'xf')) : [];
    const dated = xfs.map((x) => { const id = Number(attr(x, 'numFmtId') ?? 0); return isDateFormat(id, codes.get(id)); });

    return all(book, 'sheet').map((s) => {
      const path = target.get([...s.attributes].find((a) => a.localName === 'id' && a.name !== 'id')?.value) ?? '';
      const doc = xml(path.startsWith('/') ? path.slice(1) : `xl/${path}`);
      const cells: ReadSheet['cells'] = new Map();
      let row = -1;
      for (const r of doc ? all(doc, 'row') : []) {
        row = attr(r, 'r') ? Number(attr(r, 'r')) - 1 : row + 1;
        let col = -1;
        for (const c of all(r, 'c')) {
          col = position(attr(c, 'r') ?? '')?.[1] ?? col + 1;
          const type = attr(c, 't') ?? 'n';
          const v = all(c, 'v')[0]?.textContent ?? '';
          const cell = ((): ReadCell | null => {
            if (type === 'inlineStr') return { text: textOf(c), kind: 'text' };
            if (type === 's') return { text: shared[Number(v)] ?? '', kind: 'text' };
            if (type === 'str') return { text: v, kind: 'text' };
            if (type === 'e') return { text: v, kind: 'error' };
            if (type === 'd') return { text: v, kind: 'date' };
            if (v === '') return null;
            if (type === 'b') return { text: v === '1' ? 'TRUE' : 'FALSE', kind: 'text' };
            return { text: String(Number(v)), kind: dated[Number(attr(c, 's') ?? 0)] ? 'date' : 'number' };
          })();
          if (!cell || cell.text.trim() === '') continue;
          if (!cells.has(row)) cells.set(row, new Map());
          cells.get(row)!.set(col, { ...cell, text: cell.text.trim() });
        }
      }
      return { name: attr(s, 'name') ?? '', hidden: (attr(s, 'state') ?? 'visible') !== 'visible', cells };
    });
  } catch {
    return null;
  }
}
