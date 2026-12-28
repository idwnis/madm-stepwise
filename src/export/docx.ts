/** The report as a Word file: headings, real tables, Word equations, and the Persian font inside the file. */
import { INK, isWide, TAG_FILL, type Block, type Cell, type DocSection, type ReportDoc } from './doc';
import { omml } from './ooxml/omml';
import { coreXml, CORE_REL } from './ooxml/xlsx';
import { esc, flat, HEAD, NS_R, relsXml, segments, zipFiles } from './ooxml/xml';

export interface DocxAssets {
  /** Vazirmatn regular and bold (TrueType) */
  fonts: { regular: Uint8Array; bold: Uint8Array };
  /** each drawing of the report as a picture */
  png: Map<string, Uint8Array>;
}

const FONT = 'Vazirmatn';
const NS = `xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${NS_R}" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"`;
/** twips: A4, margins, and the text width of each orientation */
const PAGE = { w: 11906, h: 16838, side: 1134, top: 1247, bottom: 1134 };
const TEXT_W = { portrait: PAGE.w - 2 * PAGE.side, landscape: PAGE.h - 2 * 850 };

/** 1 × 1 navy pixel: a weight bar is this picture, stretched. */
const PIXEL = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNQs8wGAAFTAMusGKeBAAAAAElFTkSuQmCC'), (c) => c.charCodeAt(0));

interface RunStyle { size?: number; bold?: boolean; color?: string }
interface ParaStyle extends RunStyle {
  style?: string; align?: 'start' | 'center' | 'end'; before?: number; after?: number; line?: number; keepNext?: boolean; fill?: string; bar?: string; ltr?: boolean;
}

/** Bytes of an embedded font: the first 32 are mixed with its key, as Word expects. */
export function obfuscate(font: Uint8Array, guid: string): Uint8Array {
  const key = guid.replace(/[{}-]/g, '').match(/../g)!.map((h) => parseInt(h, 16)).reverse();
  const out = font.slice();
  for (let i = 0; i < 32; i++) out[i] = out[i]! ^ key[i % 16]!;
  return out;
}
const KEYS = { regular: '{5C0A7D11-3B52-4E8E-9A64-2F1D7C6B8E01}', bold: '{5C0A7D11-3B52-4E8E-9A64-2F1D7C6B8E02}' };

class Writer {
  private pics = 0;
  readonly media = new Map<string, Uint8Array>();
  readonly rels: { id: string; type: string; target: string }[] = [];
  readonly rtl: boolean;
  constructor(readonly doc: ReportDoc, private assets: DocxAssets, private width: number) { this.rtl = doc.lang === 'fa'; }
  setWidth(w: number) { this.width = w; }

  runs(text: string, s: RunStyle = {}, ltr = false): string {
    return segments(text, this.rtl && !ltr).map((r) => `<w:r><w:rPr>${s.bold ? '<w:b/><w:bCs/>' : ''}${r.italic ? '<w:i/><w:iCs/>' : ''}${s.color ? `<w:color w:val="${s.color}"/>` : ''}${s.size ? `<w:sz w:val="${Math.round(s.size * 2)}"/><w:szCs w:val="${Math.round(s.size * 2)}"/>` : ''}${r.pos ? `<w:vertAlign w:val="${r.pos === 'sub' ? 'subscript' : 'superscript'}"/>` : ''}${r.rtl ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`).join('');
  }

  /** `body`: ready-made runs instead of text. */
  p(text: string, s: ParaStyle = {}, body?: string): string {
    const bidi = this.rtl && !s.ltr;
    const side = bidi ? 'right' : 'left';
    const spacing = s.before !== undefined || s.after !== undefined || s.line ? `<w:spacing${s.before !== undefined ? ` w:before="${s.before}"` : ''}${s.after !== undefined ? ` w:after="${s.after}"` : ''}${s.line ? ` w:line="${s.line}" w:lineRule="auto"` : ''}/>` : '';
    const ppr = `${s.style ? `<w:pStyle w:val="${s.style}"/>` : ''}${s.keepNext ? '<w:keepNext/>' : ''}${s.bar ? `<w:pBdr><w:${side} w:val="single" w:sz="18" w:space="8" w:color="${s.bar}"/></w:pBdr>` : ''}${s.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${s.fill}"/>` : ''}<w:bidi w:val="${bidi ? 1 : 0}"/>${spacing}${s.bar ? '<w:ind w:left="170" w:right="170"/>' : ''}${s.align ? `<w:jc w:val="${s.align === 'center' ? 'center' : s.align === 'end' ? 'right' : 'left'}"/>` : ''}`;
    return `<w:p><w:pPr>${ppr}</w:pPr>${body ?? this.runs(text, s, s.ltr)}</w:p>`;
  }

  /** An inline picture; sizes in points. */
  picture(bytes: Uint8Array, name: string, w: number, h: number, alt: string): string {
    let rel = this.rels.find((r) => r.target === `media/${name}`);
    if (!rel) { rel = { id: `rIdM${this.rels.length + 1}`, type: 'image', target: `media/${name}` }; this.rels.push(rel); this.media.set(name, bytes); }
    const id = ++this.pics, cx = Math.max(1, Math.round(w * 12700)), cy = Math.round(h * 12700);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${esc(flat(alt))}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rel.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }

  private cell(width: number, content: string, o: { fill?: string | undefined; top?: string; bottom?: string; pad?: number } = {}): string {
    const line = (side: string, c?: string) => (c ? `<w:${side} w:val="single" w:sz="${c[0] === '!' ? 10 : 4}" w:space="0" w:color="${c.replace('!', '')}"/>` : '');
    return `<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${o.top || o.bottom ? `<w:tcBorders>${line('top', o.top)}${line('bottom', o.bottom)}</w:tcBorders>` : ''}${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${content}</w:tc>`;
  }

  private grid(widths: number[], rows: string, o: { ltr?: boolean | undefined; padX?: number; padY?: number } = {}): string {
    const total = widths.reduce((a, b) => a + b, 0);
    const x = o.padX ?? 80, y = o.padY ?? 40;
    return `<w:tbl><w:tblPr>${this.rtl && !o.ltr ? '<w:bidiVisual/>' : ''}<w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${y}" w:type="dxa"/><w:left w:w="${x}" w:type="dxa"/><w:bottom w:w="${y}" w:type="dxa"/><w:right w:w="${x}" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`;
  }

  /** Column widths from the longest text of each column. A narrow table stays narrow. */
  private widths(b: Extract<Block, { type: 'table' }>): number[] {
    const len = b.head.map((h, j) => {
      const longest = (s: string, j0: number) => (j0 < b.first && !b.ltr ? Math.min(s.length, 24) : Math.max(...s.split(' ').map((x) => x.length), Math.min(s.length, 12)));
      return (Math.max(longest(flat(h.text), j), ...b.rows.map((r) => longest(flat(r[j]?.text ?? ''), j)), 4) + 2) * (j < b.first && !b.ltr ? 1.25 : 1);
    });
    const sum = len.reduce((a, x) => a + x, 0);
    const natural = sum * 135;
    const total = Math.min(this.width, Math.max(natural, this.width * (b.head.length <= 3 ? 0.55 : 1)));
    return len.map((x) => Math.floor((x / sum) * total));
  }

  table(b: Extract<Block, { type: 'table' }>): string {
    const w = this.widths(b);
    const n = b.head.length;
    const size = n <= 7 ? 9.5 : n <= 11 ? 8.5 : n <= 15 ? 7.5 : n <= 20 ? 6.5 : 5.5;
    const pad = n <= 9 ? { padX: 80, padY: 45 } : { padX: 25, padY: 25 };
    const start = (j: number) => j < b.first && !b.ltr;
    // a short table stays on one page; a longer one may break between rows and repeats its head
    const whole = b.rows.length <= 14;
    const cell = (c: Cell, j: number, o: { top?: string; bottom?: string; fill?: string; color: string; bold?: boolean; keep?: boolean }) => {
      const tag = c.tags?.map((x) => TAG_FILL[x]).find(Boolean);
      const extra = c.tags?.includes('tie') ? INK.oxblood : c.tags?.includes('zero') || c.muted ? INK.muted : o.color;
      return this.cell(w[j]!, this.p(c.text, { size, color: extra, bold: !!(o.bold || c.strong), align: start(j) ? 'start' : 'center', after: 0, before: 0, line: 252, ltr: !!b.ltr, keepNext: !!o.keep }), { fill: tag ?? o.fill, ...(o.top ? { top: o.top } : {}), ...(o.bottom ? { bottom: o.bottom } : {}) });
    };
    const head = `<w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${b.head.map((c, j) => cell(c, j, { fill: INK.soft, color: INK.navy, bold: true, keep: true, bottom: `!${INK.navy}` })).join('')}</w:tr>`;
    const rows = b.rows.map((r, i) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((c, j) => cell(c, j, { color: j < b.first ? INK.ink : '2B3345', bold: j < b.first && !c.muted, keep: whole && i < b.rows.length - 1, bottom: i === b.rows.length - 1 ? `!${INK.navy}` : INK.line, ...(b.rules?.includes(i) ? { top: `!${INK.grey}` } : {}) })).join('')}</w:tr>`).join('');
    const legend = b.legend?.length ? this.p('', { size: 8, color: INK.muted, before: 60, after: 160 }, b.legend.map(({ tag, text }) => `<w:r><w:rPr><w:color w:val="${TAG_FILL[tag] ?? (tag === 'tie' ? INK.oxblood : INK.grey)}"/><w:sz w:val="20"/><w:szCs w:val="20"/>${this.rtl ? '<w:rtl/>' : ''}</w:rPr><w:t xml:space="preserve">■ </w:t></w:r>${this.runs(`${text}    `, { size: 8, color: INK.muted })}`).join('')) : this.p('', { after: 80, line: 160, size: 4 });
    return `${b.caption ? this.p(b.caption, { style: 'TableTitle', keepNext: true }) : ''}${this.grid(w, head + rows, { ltr: b.ltr, ...pad })}${legend}`;
  }

  private bars(b: Extract<Block, { type: 'bars' }>): string {
    const w = [Math.round(this.width * 0.32), Math.round(this.width * 0.54), Math.round(this.width * 0.14)];
    const max = (w[1]! - 160) / 20;
    const rows = b.items.map((it, i) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${[
      this.p(it.label, { size: 9.5, color: INK.ink, after: 0, keepNext: b.items.length <= 14 && i < b.items.length - 1 }),
      this.p('', { after: 0 }, this.picture(PIXEL, 'bar.png', Math.max(1.5, max * it.share), 7, `${it.label}: ${it.text}`)),
      this.p(it.text, { size: 9.5, bold: true, color: INK.navy, align: 'end', after: 0 }),
    ].map((x, j) => this.cell(w[j]!, x, { bottom: INK.line, ...(i === 0 ? { top: INK.line } : {}) })).join('')}</w:tr>`).join('');
    return this.grid(w, rows, { padY: 55 }) + this.p('', { after: 80, line: 160, size: 4 });
  }

  /** Short substitutions stand side by side; the rest take a line each. */
  private formulas(latex: string[]): string {
    const one = (x: string, gap: number) => `<w:p><w:pPr><w:bidi w:val="0"/><w:spacing w:before="${gap}" w:after="${gap}"/></w:pPr><m:oMathPara><m:oMathParaPr><m:jc m:val="left"/></m:oMathParaPr>${omml(x, this.doc.lang)}</m:oMathPara></w:p>`;
    const longest = Math.max(...latex.map((x) => x.replace(/\\[a-zA-Z]+|[{}_^\s\\]/g, '').length));
    const cols = latex.length < 4 ? 1 : longest <= 16 ? 4 : longest <= 24 ? 3 : longest <= 34 ? 2 : 1;
    if (cols === 1) return latex.map((x) => one(x, 60)).join('');
    const w = Math.floor(this.width / cols);
    const rows = Array.from({ length: Math.ceil(latex.length / cols) }, (_, i) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${Array.from({ length: cols }, (_, k) => this.cell(w, latex[i * cols + k] ? one(latex[i * cols + k]!, 20) : '<w:p/>')).join('')}</w:tr>`);
    return this.grid(Array<number>(cols).fill(w), rows.join(''), { ltr: true, padX: 0, padY: 30 }) + this.p('', { after: 60, line: 160, size: 4 });
  }

  block(b: Block, shift: number): string {
    switch (b.type) {
      case 'h': return this.p('', { style: `Heading${b.level + shift}`, keepNext: true }, `${b.no ? this.runs(`${b.no}  `, { color: INK.gold }) : ''}${this.runs(b.text)}`);
      case 'p': return b.tone === 'note' ? this.p(b.text, { fill: INK.paper, bar: INK.gold, size: 9.5, before: 100, after: 140 }) : this.p(b.text, b.tone === 'muted' ? { color: INK.muted, size: 9, keepNext: true } : b.tone === 'lead' ? { size: 11.5 } : {});
      case 'list': return b.items.map((x) => this.p('', { after: 60 }, `${this.runs('•  ', { color: INK.gold, bold: true })}${this.runs(x)}`)).join('');
      case 'table': return this.table(b);
      case 'bars': return this.bars(b);
      case 'formula': return `${b.label ? this.p(b.label, { style: 'Label', keepNext: true }) : ''}${this.formulas(b.latex)}`;
      case 'image': {
        const png = this.assets.png.get(b.svg);
        const w = Math.min(330, this.width / 20), h = (w * b.height) / b.width;
        return (png ? this.p('', { align: 'center', before: 120, after: 60, keepNext: b.notes.length > 0 }, this.picture(png, `figure${this.media.size + 1}.png`, w, h, b.alt)) : '')
          + b.notes.map((x) => this.p(x, { align: 'center', size: 8.5, color: INK.muted })).join('');
      }
    }
  }

  verdict(): string {
    const v = this.doc.verdict;
    const body = this.p(v.label, { size: 9, bold: true, color: INK.oxblood, before: 60, after: 20 })
      + this.p(v.title, { size: v.title.length > 60 ? 13 : 19, bold: true, color: INK.ink, after: 40, line: 288 })
      + this.p(v.facts, { size: 9, color: INK.muted, after: v.text ? 100 : 60 })
      + (v.text ? this.p(v.text, { size: 10.5, color: '2B3345', after: 80, line: 324 }) : '');
    return this.grid([this.width], `<w:tr>${this.cell(this.width, body, { fill: INK.paper, top: `!${INK.gold}` })}</w:tr>`, { padX: 260, padY: 120 }) + this.p('', { after: 60, line: 200, size: 5 });
  }

  section(s: DocSection, no: string, level: number): string {
    return this.p('', { style: `Heading${level}`, keepNext: true }, `${no ? this.runs(`${no}  `, { color: INK.gold }) : ''}${this.runs(s.title)}`) + s.blocks.map((b) => this.block(b, level - 1)).join('');
  }
}

function stylesXml(rtl: boolean): string {
  const bidi = `<w:bidi w:val="${rtl ? 1 : 0}"/>`;
  const para = (id: string, name: string, ppr: string, rpr: string, more = '') => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/>${more}<w:qFormat/><w:pPr>${ppr}</w:pPr><w:rPr>${rpr}</w:rPr></w:style>`;
  const head = (k: number, size: number, before: number, after: number, line = '') => para(`Heading${k}`, `heading ${k}`, `<w:keepNext/><w:keepLines/>${line}${bidi}<w:spacing w:before="${before}" w:after="${after}"/><w:outlineLvl w:val="${k - 1}"/>`, `<w:b/><w:bCs/><w:color w:val="${k === 1 ? INK.ink : INK.navy}"/><w:sz w:val="${size * 2}"/><w:szCs w:val="${size * 2}"/>`);
  return `${HEAD}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${FONT}" w:eastAsia="${FONT}" w:hAnsi="${FONT}" w:cs="${FONT}"/><w:color w:val="2B3345"/><w:sz w:val="20"/><w:szCs w:val="20"/><w:lang w:val="en-US" w:eastAsia="en-US" w:bidi="fa-IR"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>`
    + `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr>${bidi}</w:pPr></w:style>`
    + head(1, 14, 360, 140, `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${INK.line}"/></w:pBdr>`) + head(2, 12.5, 320, 100) + head(3, 11, 260, 80) + head(4, 10, 200, 60)
    + para('Title', 'Title', `${bidi}<w:spacing w:before="0" w:after="60"/>`, `<w:b/><w:bCs/><w:color w:val="${INK.ink}"/><w:sz w:val="44"/><w:szCs w:val="44"/>`)
    + para('TableTitle', 'Table Title', `<w:keepNext/>${bidi}<w:spacing w:before="160" w:after="80"/>`, `<w:color w:val="${INK.muted}"/><w:sz w:val="18"/><w:szCs w:val="18"/>`)
    + para('Label', 'Label', `<w:keepNext/>${bidi}<w:spacing w:before="100" w:after="20"/>`, `<w:color w:val="${INK.muted}"/><w:sz w:val="17"/><w:szCs w:val="17"/>`)
    + '</w:styles>';
}

export function reportDocx(doc: ReportDoc, assets: DocxAssets): Uint8Array {
  const rtl = doc.lang === 'fa';
  const main = doc.sections.filter((s) => s.part === 'main'), steps = doc.sections.filter((s) => s.part === 'steps');
  const wide = isWide(steps);
  const w = new Writer(doc, assets, TEXT_W.portrait);
  const digits = (n: number) => new Intl.NumberFormat(rtl ? 'fa-IR' : 'en-US').format(n);

  const refs = (first: boolean) => `<w:headerReference w:type="default" r:id="rIdH"/>${first ? '<w:headerReference w:type="first" r:id="rIdE"/>' : ''}<w:footerReference w:type="default" r:id="rIdF"/>${first ? '<w:footerReference w:type="first" r:id="rIdF"/>' : ''}`;
  const sect = (landscape: boolean, first: boolean) => {
    const [pw, ph, side] = landscape ? [PAGE.h, PAGE.w, 850] : [PAGE.w, PAGE.h, PAGE.side];
    return `<w:sectPr>${refs(first)}<w:type w:val="nextPage"/><w:pgSz w:w="${pw}" w:h="${ph}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${PAGE.top}" w:right="${side}" w:bottom="${PAGE.bottom}" w:left="${side}" w:header="567" w:footer="510" w:gutter="0"/>${first ? '<w:titlePg/>' : ''}${rtl ? '<w:bidi/>' : ''}</w:sectPr>`;
  };

  let body = w.p(`${doc.date}${doc.author ? `  ·  ${doc.author}` : ''}`, { size: 9, color: INK.gold, bold: true, after: 40 })
    + w.p(doc.title, { style: 'Title' }) + w.verdict()
    + main.map((s, k) => w.section(s, digits(k + 1), 1)).join('');
  if (steps.length) {
    body += `<w:p><w:pPr>${sect(false, true)}</w:pPr></w:p>`;
    w.setWidth(wide ? TEXT_W.landscape : TEXT_W.portrait);
    body += w.p(doc.stepsTitle, { style: 'Title' }) + steps.map((s) => w.section(s, '', 2)).join('');
  }
  body += w.p(doc.footer, { size: 8, color: INK.muted, before: 240 }) + sect(steps.length > 0 && wide, steps.length === 0);

  const field = (code: string) => `<w:r><w:rPr><w:color w:val="${INK.muted}"/><w:sz w:val="16"/><w:szCs w:val="16"/>${rtl ? '<w:rtl/>' : ''}</w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/><w:szCs w:val="16"/>${rtl ? '<w:rtl/>' : ''}</w:rPr><w:instrText xml:space="preserve"> ${code} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:rPr><w:color w:val="${INK.muted}"/><w:sz w:val="16"/><w:szCs w:val="16"/>${rtl ? '<w:rtl/>' : ''}</w:rPr><w:t>${digits(1)}</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  const header = `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="6" w:color="${INK.line}"/></w:pBdr><w:bidi w:val="${rtl ? 1 : 0}"/></w:pPr>${w.runs(doc.title, { size: 8, color: INK.muted })}</w:p>`;
  const footer = `<w:p><w:pPr><w:bidi w:val="${rtl ? 1 : 0}"/><w:spacing w:after="0"/><w:jc w:val="center"/></w:pPr>${field('PAGE')}${w.runs(' / ', { size: 8, color: INK.muted })}${field('NUMPAGES')}</w:p>`;

  const CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
  const over = (path: string, type: string) => `<Override PartName="/${path}" ContentType="${type}"/>`;
  const media = Object.fromEntries([...w.media].map(([k, v]) => [`word/media/${k}`, v]));
  return zipFiles({
    '[Content_Types].xml': `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/>${over('word/document.xml', `${CT}.document.main+xml`)}${over('word/styles.xml', `${CT}.styles+xml`)}${over('word/settings.xml', `${CT}.settings+xml`)}${over('word/fontTable.xml', `${CT}.fontTable+xml`)}${over('word/header1.xml', `${CT}.header+xml`)}${over('word/header2.xml', `${CT}.header+xml`)}${over('word/footer1.xml', `${CT}.footer+xml`)}${over('docProps/core.xml', 'application/vnd.openxmlformats-package.core-properties+xml')}</Types>`,
    '_rels/.rels': relsXml([{ id: 'rId1', type: 'officeDocument', target: 'word/document.xml' }, { id: 'rId2', ...CORE_REL }]),
    'docProps/core.xml': coreXml(flat(doc.title), doc.author),
    'word/document.xml': `${HEAD}<w:document ${NS}><w:body>${body}</w:body></w:document>`,
    'word/_rels/document.xml.rels': relsXml([
      { id: 'rIdS', type: 'styles', target: 'styles.xml' }, { id: 'rIdT', type: 'settings', target: 'settings.xml' }, { id: 'rIdO', type: 'fontTable', target: 'fontTable.xml' },
      { id: 'rIdH', type: 'header', target: 'header1.xml' }, { id: 'rIdE', type: 'header', target: 'header2.xml' }, { id: 'rIdF', type: 'footer', target: 'footer1.xml' }, ...w.rels,
    ]),
    'word/styles.xml': stylesXml(rtl),
    'word/settings.xml': `${HEAD}<w:settings ${NS}><w:embedTrueTypeFonts/><w:hideSpellingErrors/><w:hideGrammaticalErrors/><w:defaultTabStop w:val="720"/><w:characterSpacingControl w:val="doNotCompress"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat><m:mathPr><m:mathFont m:val="Cambria Math"/><m:defJc m:val="left"/></m:mathPr><w:themeFontLang w:val="en-US" w:bidi="fa-IR"/></w:settings>`,
    'word/fontTable.xml': `${HEAD}<w:fonts ${NS}><w:font w:name="${FONT}"><w:charset w:val="00"/><w:family w:val="auto"/><w:pitch w:val="variable"/><w:embedRegular r:id="rId1" w:fontKey="${KEYS.regular}"/><w:embedBold r:id="rId2" w:fontKey="${KEYS.bold}"/></w:font></w:fonts>`,
    'word/_rels/fontTable.xml.rels': relsXml([{ id: 'rId1', type: 'font', target: 'fonts/font1.odttf' }, { id: 'rId2', type: 'font', target: 'fonts/font2.odttf' }]),
    'word/fonts/font1.odttf': obfuscate(assets.fonts.regular, KEYS.regular),
    'word/fonts/font2.odttf': obfuscate(assets.fonts.bold, KEYS.bold),
    'word/header1.xml': `${HEAD}<w:hdr ${NS}>${header}</w:hdr>`,
    'word/header2.xml': `${HEAD}<w:hdr ${NS}><w:p/></w:hdr>`,
    'word/footer1.xml': `${HEAD}<w:ftr ${NS}>${footer}</w:ftr>`,
    ...media,
  });
}
