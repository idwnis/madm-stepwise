import { useMemo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

/** KaTeX formula. Always rendered left-to-right (Latin digits), even inside Persian text. */
export function Formula({ latex, block = false }: { latex: string; block?: boolean }) {
  const html = useMemo(() => katex.renderToString(latex, { displayMode: block, throwOnError: false, strict: false, output: 'html' }), [latex, block]);
  return block
    ? <div className="formula-block py-1" dir="ltr" dangerouslySetInnerHTML={{ __html: html }} />
    : <span dir="ltr" style={{ unicodeBidi: 'isolate' }} dangerouslySetInnerHTML={{ __html: html }} />;
}
