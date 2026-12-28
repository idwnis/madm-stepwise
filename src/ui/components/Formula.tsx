import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import katex from 'katex';
import 'katex/dist/katex.min.css';

const FA = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Persian digits inside rendered KaTeX, so a formula's numbers match the tables around it (۰٫۸۳۸, not 0.838).
 * Only the text between tags changes (never attributes or character entities); each number is wrapped
 * in `.fa-num` so it is drawn in the Persian font, which KaTeX's own fonts lack. Letters stay Latin.
 */
export function persianDigits(html: string): string {
  return html.replace(/>([^<]+)</g, (_, text: string) => '>' + text.split(/(&[#\w]+;)/).map((part) => (part.startsWith('&') && part.endsWith(';')
    ? part
    : part.replace(/\d+(?:\.\d+)?/g, (n) => `<span class="fa-num">${n.replace(/\d/g, (c) => FA[Number(c)]!).replace('.', '٫')}</span>`))).join('') + '<');
}

/** A Persian (or Arabic, Hebrew) name in a formula as one isolated word: otherwise the terms around it are drawn right to left. */
const NAME = /[\u0590-\u05ff\u0620-\u064a\u066e-\u06d3](?:[^<+=]*[\u0590-\u05ff\u0620-\u064a\u066e-\u06d3])?(?:[\s\u00a0]*[\d۰-۹]+)?/g;
export const isolateNames = (html: string) => html.replace(/>([^<]+)</g, (_, text: string) => `>${text.replace(NAME, '<bdi>$&</bdi>')}<`);

/** KaTeX formula. Always laid out left-to-right, even inside Persian text; in Persian its digits are Persian. */
export function Formula({ latex, block = false }: { latex: string; block?: boolean }) {
  const { i18n } = useTranslation();
  const fa = i18n.language === 'fa';
  const html = useMemo(() => {
    const out = isolateNames(katex.renderToString(latex, { displayMode: block, throwOnError: false, strict: false, output: 'html' }));
    return fa ? persianDigits(out) : out;
  }, [latex, block, fa]);
  return block
    ? <div className="formula-block py-1" dir="ltr" dangerouslySetInnerHTML={{ __html: html }} />
    : <span dir="ltr" style={{ unicodeBidi: 'isolate' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
