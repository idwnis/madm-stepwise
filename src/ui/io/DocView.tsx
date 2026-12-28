/** A report document as a page: the report on the screen and the PDF are this same view. */
import { TAG_FILL, isWide, type Block, type Cell, type DocSection, type ReportDoc } from '../../export/doc';
import { formatNumber } from '../../i18n';
import { Formula } from '../components/Formula';
import { Fragment, type ReactNode } from 'react';
import { rich as symbols } from '../components/RichText';
import { cx } from '../components/ui';
import './doc.css';

const cellClass = (c: Cell) => cx(c.strong && 'strong', c.muted && 'muted', c.tags?.map((x) => (TAG_FILL[x] ? `t-${x}` : x)).join(' '));

const SMALL = '₀₁₂₃₄₅₆₇₈₉⁰¹²³⁴⁵⁶⁷⁸⁹';
/** Text with real subscripts and superscripts: Vazirmatn has no small digits, so x₁ would be drawn in another face. */
const rich = (raw: string): ReactNode => marks(raw.replace(/ ([=≤≥]) /g, '\u00a0$1\u00a0'));
const marks = (text: string): ReactNode => (/[₀-₉⁰¹²³⁴-⁹⁺⁻]/.test(text)
  ? text.split(/([₀-₉]+|[⁰¹²³⁴-⁹⁺⁻]+)/).map((x, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{symbols(x)}</Fragment>;
    const plain = [...x].map((c) => (c === '⁺' ? '+' : c === '⁻' ? '−' : String(SMALL.indexOf(c) % 10))).join('');
    // the mark keeps a closing + or − on the letter's side in Persian text
    return x[0]! >= '₀' ? <sub key={i}>{plain}{'\u200e'}</sub> : <sup key={i}>{plain}{'\u200e'}</sup>;
  })
  : symbols(text));


function BlockView({ b, shift }: { b: Block; shift: number }) {
  switch (b.type) {
    case 'h': {
      const H = `h${Math.min(4, b.level + 1 + shift)}` as 'h3';
      return <H>{b.no && <span className="doc-no">{b.no}</span>}{rich(b.text)}</H>;
    }
    case 'p': return <p className={b.tone}>{rich(b.text)}</p>;
    case 'list': return <ul>{b.items.map((x, i) => <li key={i}>{rich(x)}</li>)}</ul>;
    case 'formula': return (
      <div className={cx('doc-block', b.latex.length <= 12 && 'short')}>
        {b.label && <div className="doc-label">{rich(b.label)}</div>}
        <div className="doc-formulas">{b.latex.map((x, i) => <div key={i} className="doc-formula"><Formula latex={x} block /></div>)}</div>
      </div>
    );
    case 'bars': return (
      <div className={cx('doc-block', b.items.length <= 12 && 'short')}>
        {b.items.map((it, i) => <div key={i} className="doc-bar"><span>{rich(it.label)}</span><span><b style={{ width: `${Math.max(1, it.share * 100)}%` }} /></span><strong>{it.text}</strong></div>)}
      </div>
    );
    // the drawing is built by src/export/svg.ts, which escapes every name in it
    case 'image': return <figure className="doc-figure"><div role="img" aria-label={b.alt} dangerouslySetInnerHTML={{ __html: b.svg }} />{b.notes.map((x, i) => <p key={i}>{rich(x)}</p>)}</figure>;
    case 'table': return (
      <div className={cx('doc-block', b.rows.length <= 14 && 'short')}>
        {b.caption && <div className="doc-caption">{rich(b.caption)}</div>}
        <div className="doc-scroll">
          <table dir={b.ltr ? 'ltr' : undefined} className={cx(b.head.length <= 3 && 'few', b.head.length > 11 && 'dense')}>
            <thead><tr>{b.head.map((c, j) => <th key={j} scope="col" className={cx(j < b.first && !b.ltr && 'start')}>{rich(c.text)}</th>)}</tr></thead>
            <tbody>
              {b.rows.map((r, i) => (
                <tr key={i} className={b.rules?.includes(i) ? 'rule' : undefined}>
                  {r.map((c, j) => (j < b.first
                    ? <th key={j} scope="row" className={cx(!b.ltr && 'start', cellClass(c))}>{rich(c.text)}</th>
                    : <td key={j} className={cellClass(c)}>{rich(c.text)}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {b.legend && b.legend.length > 0 && <div className="doc-legend">{b.legend.map((l) => <span key={l.tag}><i className={`t-${l.tag}`} />{rich(l.text)}</span>)}</div>}
      </div>
    );
  }
}

const Blocks = ({ s, shift }: { s: DocSection; shift: number }) => s.blocks.map((b, i) => <BlockView key={i} b={b} shift={shift} />);

export function DocView({ doc }: { doc: ReportDoc }) {
  const main = doc.sections.filter((s) => s.part === 'main'), steps = doc.sections.filter((s) => s.part === 'steps');
  const v = doc.verdict;
  return (
    <article className="doc" lang={doc.lang} dir={doc.lang === 'fa' ? 'rtl' : 'ltr'}>
      <div className="doc-kicker">{doc.date}{doc.author && ` · ${doc.author}`}</div>
      <h1 className="doc-title">{doc.title}</h1>
      <div className="doc-verdict">
        <div className="doc-verdict-label">{v.label}</div>
        <div className={cx('doc-verdict-title', v.title.length > 60 && 'long')}>{v.title}</div>
        <div className="doc-verdict-facts">{v.facts}</div>
        {v.text && <div className="doc-verdict-text">{v.text}</div>}
      </div>
      {main.map((s, k) => <section key={s.id}><h2><span className="doc-no">{formatNumber(k + 1, doc.lang, 0)}</span>{s.title}</h2><Blocks s={s} shift={0} /></section>)}
      {steps.length > 0 && (
        <div className={cx('doc-steps', isWide(steps) && 'wide')}>
          <h1 className="doc-title">{doc.stepsTitle}</h1>
          {steps.map((s) => <section key={s.id}><h2>{rich(s.title)}</h2><Blocks s={s} shift={1} /></section>)}
        </div>
      )}
      <p className="doc-foot">{doc.footer}</p>
    </article>
  );
}
