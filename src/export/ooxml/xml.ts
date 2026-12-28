/** Shared by the Word and Excel writers: escaping, zipping, and splitting text into one-direction runs. */
import { strToU8, zipSync, type Zippable } from 'fflate';

export const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
export const NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const REL = 'http://schemas.openxmlformats.org/package/2006/relationships';

/** XML text: special characters escaped, and the control characters XML forbids dropped. */
export const esc = (s: string) => s
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function zipFiles(files: Record<string, string | Uint8Array>): Uint8Array {
  const out: Zippable = {};
  for (const [k, v] of Object.entries(files)) out[k] = typeof v === 'string' ? strToU8(v) : [v, { level: /\.png$/.test(k) ? 0 : 6 }];
  return zipSync(out, { level: 6 });
}

export const relsXml = (rels: { id: string; type: string; target: string }[]) =>
  `${HEAD}<Relationships xmlns="${REL}">${rels.map((r) => `<Relationship Id="${r.id}" Type="${r.type.startsWith('http') ? r.type : `${NS_R}/${r.type}`}" Target="${esc(r.target)}"/>`).join('')}</Relationships>`;

export interface Run { text: string; rtl: boolean; pos?: 'sub' | 'sup'; italic?: boolean }

const RTL_CHAR = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const STRONG = /[A-Za-z\u00c0-\u02af\u0370-\u03ff\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const LRI = '\u2066', RLI = '\u2067', FSI = '\u2068', PDI = '\u2069';
/** Persian digits are weak: only letters decide a direction. */
const firstStrongRtl = (s: string, fallback: boolean) => {
  for (const ch of s) if (STRONG.test(ch) && !/[\u0660-\u0669\u06f0-\u06f9]/.test(ch)) return RTL_CHAR.test(ch);
  return fallback;
};
const SUBS = '₀₁₂₃₄₅₆₇₈₉', SUPS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const SYMBOL = /([A-Za-zλα-ω][′*⁺⁻+-]?)_\{?([A-Za-z0-9]{1,3})\}?|[₀-₉]+|[⁰¹²³⁴-⁹⁺⁻]+/g;

/**
 * Text split into runs of one direction. Direction isolates (LRI, FSI … PDI), which office apps draw badly or
 * ignore, become separate runs; symbols such as S_i and x₁ become a letter and a real subscript.
 */
export function segments(text: string, rtl: boolean): Run[] {
  const out: Run[] = [];
  const push = (r: Run) => {
    const last = out.at(-1);
    if (!r.text) return;
    if (last && last.rtl === r.rtl && last.pos === r.pos && !last.italic === !r.italic) last.text += r.text; else out.push(r);
  };
  const plain = (s: string, dir: boolean) => {
    let at = 0;
    for (const m of s.matchAll(SYMBOL)) {
      push({ text: s.slice(at, m.index), rtl: dir });
      if (m[1]) { push({ text: m[1], rtl: false, italic: true }); push({ text: m[2]!, rtl: false, pos: 'sub' }); }
      else if (SUBS.includes(m[0][0]!)) push({ text: [...m[0]].map((c) => SUBS.indexOf(c)).join(''), rtl: false, pos: 'sub' });
      else push({ text: [...m[0]].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '−' : String(SUPS.indexOf(c)))).join(''), rtl: false, pos: 'sup' });
      at = m.index + m[0].length;
    }
    push({ text: s.slice(at), rtl: dir });
  };
  const stack: boolean[] = [rtl];
  let buf = '';
  const flush = () => { plain(buf, stack.at(-1)!); buf = ''; };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === LRI || ch === RLI || ch === FSI) {
      flush();
      stack.push(ch === FSI ? firstStrongRtl(text.slice(i + 1), stack.at(-1)!) : ch === RLI);
    } else if (ch === PDI) { flush(); if (stack.length > 1) stack.pop(); }
    else buf += ch;
  }
  flush();
  return out;
}

/** Text for a place that takes one string only (a cell, a sheet name): isolates out, symbols flattened. */
export const flat = (text: string) => text.replace(/[\u2066-\u2069]/g, '').replace(/([A-Za-zλα-ω][′*⁺⁻+-]?)_\{?([A-Za-z0-9]{1,3})\}?/g, '$1$2');
