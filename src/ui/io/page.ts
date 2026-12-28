/** The page of every printout: A4, running header, page numbers. */
import { useEffect } from 'react';
import type { Lang } from '../../i18n';

const quote = (s: string) => `"${s.replace(/[\\"]/g, '\\$&').replace(/[\u0000-\u001f]/g, ' ').replace(/</g, '\\3c ')}"`;

/** CSS of the page box. `title` runs along the top from the second page on. */
export function pageCss(title: string, lang: Lang): string {
  const fa = lang === 'fa';
  const n = (c: string) => `counter(${c}${fa ? ', persian' : ''})`;
  const box = `font: 7.5pt "Vazirmatn", "Inter Variable", sans-serif; color: #5E6675;`;
  return `@page { size: A4 portrait; margin: 19mm 16mm 17mm;
    @top-${fa ? 'right' : 'left'} { content: ${quote(title)}; ${box} direction: ${fa ? 'rtl' : 'ltr'}; white-space: nowrap; vertical-align: bottom; padding-bottom: 5mm; }
    @bottom-center { content: ${n('page')} " / " ${n('pages')}; ${box} direction: ${fa ? 'rtl' : 'ltr'}; } }
  @page :first { margin-top: 15mm; @top-right { content: none; } @top-left { content: none; } }
  @page wide { size: A4 landscape; }`;
}

/** While mounted, printouts carry this header. */
export function usePageStyle(title: string, lang: Lang) {
  useEffect(() => {
    const el = document.createElement('style');
    el.textContent = pageCss(title, lang);
    document.head.append(el);
    return () => el.remove();
  }, [title, lang]);
}

/** KaTeX draws with its own fonts; asked for here so a first printout does not miss them. */
export const loadFormulaFonts = () => {
  if (!document.fonts) return Promise.resolve();
  const faces = ['1em KaTeX_Main', 'bold 1em KaTeX_Main', 'italic 1em KaTeX_Math', '1em KaTeX_Size1', '1em KaTeX_Size2', '1em KaTeX_Size3', '1em KaTeX_Size4', '1em KaTeX_AMS', '400 1em "Vazirmatn"', '700 1em "Vazirmatn"'];
  return Promise.all(faces.map((f) => document.fonts.load(f, 'aA۱1∑').catch(() => []))).then(() => undefined);
};
