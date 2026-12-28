/**
 * LaTeX → a Word equation (OMML), by way of KaTeX's MathML. The engine writes a small part of LaTeX, so only the
 * elements KaTeX uses for it are handled; an unknown one falls back to its content.
 */
import katex from 'katex';
import type { Lang } from '../../i18n';
import { esc } from './xml';

const FA = '۰۱۲۳۴۵۶۷۸۹';
const NARY = new Set(['∑', '∏', '∫']);
/** Operators that end what a sum runs over. */
const ENDS = new Set(['+', '−', '-', '=', '≤', '≥', '<', '>', ',', '∈', '→']);

interface Style { fa: boolean }
const el = (name: string, body: string, props = '') => `<m:${name}>${props ? `<m:${name}Pr>${props}</m:${name}Pr>` : ''}${body}</m:${name}>`;
const kids = (e: Element) => [...e.children];
const name = (e: Element | undefined) => e?.localName ?? '';
const arg = (tag: string, e: Element | undefined, s: Style) => `<m:${tag}>${e ? node(e, s) : ''}</m:${tag}>`;

function run(text: string, s: Style, upright: boolean, scr = ''): string {
  const shown = s.fa ? text.replace(/(\d)\.(\d)/g, '$1٫$2').replace(/\d/g, (c) => FA[Number(c)]!) : text;
  // Persian letters and digits are not in the maths font, so those runs name the text font
  const persian = /[\u0600-\u06ff]/.test(shown);
  const font = persian ? 'Vazirmatn' : 'Cambria Math';
  return `<m:r><m:rPr>${scr ? `<m:scr m:val="${scr}"/>` : ''}<m:sty m:val="${upright ? 'p' : 'i'}"/></m:rPr><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/></w:rPr><m:t xml:space="preserve">${esc(shown)}</m:t></m:r>`;
}

const isNary = (e: Element) => ['munderover', 'munder', 'msubsup', 'msub'].includes(name(e)) && NARY.has(kids(e)[0]?.textContent ?? '');
const isFence = (e: Element | undefined) => name(e) === 'mo' && e!.getAttribute('fence') === 'true';

function list(nodes: Element[], s: Style): string {
  let out = '';
  for (let i = 0; i < nodes.length; i++) {
    const e = nodes[i]!;
    if (!isNary(e)) { out += node(e, s); continue; }
    // a sum holds its own terms in Word: take what follows, up to the next sign or relation
    let j = i + 1;
    while (j < nodes.length && !(name(nodes[j]) === 'mo' && ENDS.has(nodes[j]!.textContent ?? ''))) j++;
    const [base, a, b] = kids(e);
    const both = name(e) === 'munderover' || name(e) === 'msubsup';
    out += el('nary', `${arg('sub', a, s)}${arg('sup', both ? b : undefined, s)}<m:e>${list(nodes.slice(i + 1, j), s)}</m:e>`,
      `<m:chr m:val="${esc(base!.textContent ?? '')}"/><m:limLoc m:val="undOvr"/>${both ? '' : '<m:supHide m:val="1"/>'}`);
    i = j - 1;
  }
  return out;
}

function table(e: Element, s: Style): string {
  const rows = kids(e).map(kids);
  // "aligned" (right, left, no gap): an equation array, lined up at the marks
  if (e.getAttribute('columnspacing') === '0em') {
    const mark = '<m:r><m:t>&amp;</m:t></m:r>';
    return el('eqArr', rows.map((r) => `<m:e>${r.map((c) => list(kids(c), s)).join(mark)}</m:e>`).join(''), '<m:rSpRule m:val="1"/>');
  }
  const align = (e.getAttribute('columnalign') ?? '').split(' ');
  const cols = Math.max(...rows.map((r) => r.length));
  const mcs = Array.from({ length: cols }, (_, k) => `<m:mc><m:mcPr><m:count m:val="1"/><m:mcJc m:val="${align[k] === 'left' || align[k] === 'right' ? align[k] : 'center'}"/></m:mcPr></m:mc>`).join('');
  return el('m', rows.map((r) => `<m:mr>${Array.from({ length: cols }, (_, k) => `<m:e>${r[k] ? list(kids(r[k]!), s) : ''}</m:e>`).join('')}</m:mr>`).join(''), `<m:mcs>${mcs}</m:mcs>`);
}

function node(e: Element, s: Style): string {
  const k = kids(e);
  const text = e.textContent ?? '';
  switch (name(e)) {
    case 'mi': {
      const v = e.getAttribute('mathvariant');
      return run(text, s, v === 'normal' || [...text].length > 1, v === 'double-struck' ? 'double-struck' : '');
    }
    case 'mn': return run(text, s, true);
    case 'mtext': return run(text.replace(/\u00a0/g, ' '), s, true);
    case 'mo': return /^[\u2061-\u2064]?$/.test(text) ? '' : run(text, s, true);
    case 'mspace': {
      const w = parseFloat(e.getAttribute('width') ?? '0');
      return w >= 1 ? run('\u2003'.repeat(Math.round(w)), s, true) : w > 0.1 ? run('\u2009', s, true) : '';
    }
    case 'mfrac': return el('f', arg('num', k[0], s) + arg('den', k[1], s));
    case 'msub': return el('sSub', arg('e', k[0], s) + arg('sub', k[1], s));
    case 'msup': return el('sSup', arg('e', k[0], s) + arg('sup', k[1], s));
    case 'msubsup': return el('sSubSup', arg('e', k[0], s) + arg('sub', k[1], s) + arg('sup', k[2], s));
    case 'munder': return el('limLow', arg('e', k[0], s) + arg('lim', k[1], s));
    case 'mover': return el('bar', arg('e', k[0], s), '<m:pos m:val="top"/>');
    case 'munderover': return el('limUpp', `<m:e>${el('limLow', arg('e', k[0], s) + arg('lim', k[1], s))}</m:e>${arg('lim', k[2], s)}`);
    case 'msqrt': return el('rad', `<m:deg/><m:e>${list(k, s)}</m:e>`, '<m:degHide m:val="1"/>');
    case 'mtable': return table(e, s);
    case 'annotation': return '';
    case 'mrow':
      if (k.length > 2 && isFence(k[0]) && isFence(k.at(-1))) {
        return el('d', `<m:e>${list(k.slice(1, -1), s)}</m:e>`, `<m:begChr m:val="${esc(k[0]!.textContent ?? '')}"/><m:endChr m:val="${esc(k.at(-1)!.textContent ?? '')}"/>`);
      }
      return list(k, s);
    default: return k.length ? list(k, s) : text ? run(text, s, true) : '';
  }
}

/** One formula as `<m:oMath>`; Persian output has Persian digits, as on the page. */
export function omml(latex: string, lang: Lang): string {
  const html = katex.renderToString(latex, { output: 'mathml', displayMode: true, throwOnError: false, strict: false });
  const math = new DOMParser().parseFromString(html, 'text/xml').getElementsByTagName('math')[0];
  const s: Style = { fa: lang === 'fa' };
  // a formula KaTeX cannot read is kept as its source, never lost
  return `<m:oMath>${math ? node(math, s) : run(latex, s, true)}</m:oMath>`;
}
