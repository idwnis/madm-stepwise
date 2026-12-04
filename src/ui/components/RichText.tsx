import { Fragment, type ReactNode } from 'react';

/** Symbols such as p_ij, E_j, w′_j, λ_j, S_i in translated text → proper subscripts (kept left-to-right). */
const SYMBOL = /([A-Za-zλα-ω][′*⁺⁻+-]?)_\{?([A-Za-z0-9]{1,3})\}?/g;

export function rich(text: string): ReactNode {
  if (!text.includes('_')) return text;
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(SYMBOL)) {
    out.push(text.slice(last, m.index));
    out.push(<bdi key={m.index} dir="ltr" className="font-latin italic">{m[1]}<sub className="not-italic">{m[2]}</sub></bdi>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out.map((x, i) => <Fragment key={i}>{x}</Fragment>);
}
