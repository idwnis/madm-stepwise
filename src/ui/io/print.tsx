/** The report on A4: printed, or saved as a PDF. */
import { useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { fileName, isWide, type ReportDoc } from '../../export/doc';
import { DocView } from './DocView';
import { loadFormulaFonts, pageCss } from './page';

const MM = 96 / 25.4;
/** Paper cannot scroll: a table or formula wider than the page is drawn smaller until it fits. */
function fit(root: HTMLElement) {
  // formulas of one group stand in columns
  root.querySelectorAll<HTMLElement>('.doc-formulas').forEach((g) => {
    const items = [...g.children] as HTMLElement[];
    const widest = Math.max(...items.map((x) => x.offsetWidth));
    if (items.length > 2 && widest < g.clientWidth / 2) items.forEach((x) => { x.style.minWidth = `${widest}px`; });
  });
  root.querySelectorAll<HTMLElement>('.doc-scroll, .doc-formula').forEach((el) => {
    const inner = el.firstElementChild as HTMLElement | null;
    if (!inner) return;
    const over = Math.max(el.scrollWidth, inner.scrollWidth) / el.clientWidth;
    if (el.clientWidth > 0 && over > 1.002) inner.style.fontSize = `${(parseFloat(getComputedStyle(inner).fontSize) / over) * 0.985}px`;
  });
}

/** Puts the report on the page for the printer only; returns the clean-up. */
function mount(doc: ReportDoc): () => void {
  document.getElementById('print-root')?.remove();
  const host = document.createElement('div');
  host.id = 'print-root';
  const steps = doc.sections.filter((s) => s.part === 'steps');
  host.style.width = `${178 * MM}px`;
  document.body.append(host);
  const root = createRoot(host);
  flushSync(() => root.render(<DocView doc={doc} />));
  const article = host.querySelector<HTMLElement>('.doc')!;
  article.style.fontSize = '9.6pt';
  if (isWide(steps)) host.querySelector<HTMLElement>('.doc-steps')!.style.width = `${265 * MM}px`;
  fit(host);
  host.querySelector<HTMLElement>('.doc-steps')?.style.removeProperty('width');
  article.style.removeProperty('font-size');
  host.style.removeProperty('width');
  const style = document.createElement('style');
  style.textContent = pageCss(doc.title, doc.lang);
  document.head.append(style);
  const title = document.title;
  // browsers offer the page title as the name of the PDF
  document.title = fileName(doc.title, '').slice(0, -1);
  document.documentElement.classList.add('printing-doc');
  return () => {
    document.documentElement.classList.remove('printing-doc');
    document.title = title;
    style.remove();
    host.remove();
    setTimeout(() => root.unmount(), 0);
  };
}

let own = false;
export async function printDoc(doc: ReportDoc): Promise<void> {
  await loadFormulaFonts();
  const clean = mount(doc);
  own = true;
  const done = () => { removeEventListener('afterprint', done); own = false; clean(); };
  addEventListener('afterprint', done);
  window.print();
}

/** Ctrl/Cmd+P where a solution is on screen prints the report, not the screen. `make` returns null when there is none. */
export function usePrintReport(make: () => ReportDoc | null) {
  const get = useRef(make);
  get.current = make;
  useEffect(() => {
    void loadFormulaFonts();
    let clean: (() => void) | undefined;
    const before = () => { if (own || clean) return; const doc = get.current(); if (doc) clean = mount(doc); };
    const after = () => { clean?.(); clean = undefined; };
    addEventListener('beforeprint', before);
    addEventListener('afterprint', after);
    return () => { removeEventListener('beforeprint', before); removeEventListener('afterprint', after); after(); };
  }, []);
}
