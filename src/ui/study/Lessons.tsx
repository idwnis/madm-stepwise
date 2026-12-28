import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, BookMarked, Check, ChevronLeft, ChevronRight, ExternalLink, ListChecks, Printer } from 'lucide-react';
import { LESSONS, METHOD_TABLE, type Lesson } from '../../study/lessons';
import { GLOSSARY } from '../../study/glossary';
import { toLocaleDigits, type Lang } from '../../i18n';
import { rich } from '../components/RichText';
import { Formula } from '../components/Formula';
import { Badge, Button, Card, cx } from '../components/ui';
import { loadFormulaFonts, usePageStyle } from '../io/page';

export type ChapterFilter = 'all' | '1' | '2';
const inFilter = (chapter: 1 | 2, f: ChapterFilter) => f === 'all' || String(chapter) === f;
const KEY = 'madm.lessons.v1';

const RTL = /[؀-ۿ]/;
/** A left-to-right run inside Persian text: starts and ends with a Latin letter, digit or bracket (math such as "d⁻ = (0.070, 0.045)"). */
const LTR_RUN = /[A-Za-z0-9(√∛λαεθ][A-Za-z0-9()[\]√∛λαεθ−\-+×÷=*.,:;/<>≤≥≫⁺⁻₀-₉²³'’^|_ ]*[A-Za-z0-9)\]⁺⁻₀-₉²³*’]|[A-Za-z0-9]/g;

/** In Persian text, isolate each math/number run so the bidi algorithm cannot reorder its parts. */
function isolate(text: string): ReactNode {
  if (!RTL.test(text)) return rich(text);
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(LTR_RUN)) {
    if (m.index > last) out.push(rich(text.slice(last, m.index)));
    out.push(<bdi key={m.index} dir="ltr" className={m[0].length <= 40 ? 'whitespace-nowrap' : undefined}>{rich(m[0])}</bdi>);
    last = m.index + m[0].length;
  }
  out.push(rich(text.slice(last)));
  return out.map((x, i) => <Fragment key={i}>{x}</Fragment>);
}

/** Text with **bold** spans, p_ij-style subscripts and, in Persian, isolated math runs. */
export function md(text: string): ReactNode {
  if (!text.includes('**')) return isolate(text);
  return text.split('**').map((part, i) => <Fragment key={i}>{i % 2 ? <strong className="font-semibold text-stone-900">{isolate(part)}</strong> : isolate(part)}</Fragment>);
}

interface Saved { read: string[]; current?: string }
function load(): Saved {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Saved>;
    const read = Array.isArray(x.read) ? x.read.filter((s): s is string => typeof s === 'string') : [];
    return { read, current: typeof x.current === 'string' ? x.current : undefined };
  } catch { return { read: [] }; }
}

const pick = (lang: Lang, fa: string, en: string) => (lang === 'fa' ? fa : en);

/** Lessons: a list with read marks, and one lesson at a time with previous / next. */
export function LessonsView({ chapter, onTerm, onQuestion }: { chapter: ChapterFilter; onTerm: (id: string) => void; onQuestion: (id: number) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [saved, setSaved] = useState<Saved>(load);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* private mode */ } }, [saved]);
  const list = useMemo(() => LESSONS.filter((l) => inFilter(l.chapter, chapter)), [chapter]);
  const current = list.find((l) => l.id === saved.current) ?? list[0]!;
  const at = list.indexOf(current);
  const read = new Set(saved.read);
  const done = list.filter((l) => read.has(l.id)).length;
  const n = (x: number) => toLocaleDigits(String(x), lang);
  const top = useRef<HTMLDivElement>(null);
  const open = (id: string) => {
    setSaved((s) => ({ ...s, current: id }));
    top.current?.scrollIntoView({ block: 'start' });
  };
  const toggleRead = (id: string) => setSaved((s) => ({ ...s, read: s.read.includes(id) ? s.read.filter((x) => x !== id) : [...s.read, id] }));
  return (
    <div className="space-y-4">
      <p className="text-sm leading-6 text-stone-600">{t('study.lessons.help')}</p>
      <Card title={t('study.lessons.contents')}>
        <div className="mb-3">
          <p className="text-sm font-medium">{t('study.lessons.progress', { done: n(done), total: n(list.length) })}</p>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-200" aria-hidden>
            <div className="h-full bg-primary" style={{ width: `${(done / list.length) * 100}%` }} />
          </div>
        </div>
        <ol className="grid gap-1 sm:grid-cols-2">
          {list.map((l, k) => (
            <li key={l.id}>
              <button type="button" onClick={() => open(l.id)} aria-current={l.id === current.id ? 'true' : undefined}
                className={cx('flex min-h-10 w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-start text-sm transition-colors focus-visible:outline-2 focus-visible:outline-primary',
                  l.id === current.id ? 'bg-primary-soft font-medium text-primary-strong' : 'hover:bg-stone-100')}>
                <span className="grid h-6 min-w-6 place-items-center rounded-full bg-stone-100 px-1.5 text-xs tabular-nums text-stone-600">{n(k + 1)}</span>
                <span className="flex-1">{pick(lang, l.titleFa, l.titleEn)}</span>
                {read.has(l.id) && <Check size={16} className="text-emerald-600" aria-label={t('study.lesson.read')} />}
              </button>
            </li>
          ))}
        </ol>
      </Card>
      <div ref={top} className="scroll-mt-4" />
      <LessonCard lesson={current} lang={lang} read={read.has(current.id)} onRead={() => toggleRead(current.id)} onTerm={onTerm} onQuestion={onQuestion} />
      <nav className="flex items-center justify-between gap-2" aria-label={t('study.lessons.contents')}>
        <Button size="sm" variant="ghost" disabled={at <= 0} onClick={() => open(list[at - 1]!.id)}>
          <ChevronRight size={16} className="ltr:-scale-x-100" />{t('study.lesson.prev')}
        </Button>
        <Button size="sm" variant="ghost" disabled={at >= list.length - 1} onClick={() => open(list[at + 1]!.id)}>
          {t('study.lesson.next')}<ChevronLeft size={16} className="ltr:-scale-x-100" />
        </Button>
      </nav>
    </div>
  );
}

function Section({ icon, title, children }: { icon?: ReactNode; title: string; children: ReactNode }) {
  return (
    <section className="border-t border-stone-100 pt-4">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-stone-900">{icon}{title}</h3>
      {children}
    </section>
  );
}

function LessonCard({ lesson: l, lang, read, onRead, onTerm, onQuestion }: {
  lesson: Lesson; lang: Lang; read: boolean; onRead: () => void; onTerm: (id: string) => void; onQuestion: (id: number) => void;
}) {
  const { t } = useTranslation();
  const tabName = l.tab ? (l.tab.startsWith('modm/') ? t(`modm.tab.${l.tab.slice(5)}`) : t(`editor.tab.${l.tab}`)) : '';
  return (
    <article className="space-y-4 rounded-2xl border border-stone-200 bg-surface p-4 shadow-card md:p-6" aria-labelledby={`lesson-${l.id}`}>
      <header className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1">
          <Badge tone="accent">{t(`study.chapter.${l.chapter}`)}</Badge>
          <h2 id={`lesson-${l.id}`} className="mt-2 text-lg font-semibold leading-8 text-stone-900">{pick(lang, l.titleFa, l.titleEn)}</h2>
        </div>
        <Button size="sm" variant={read ? 'secondary' : 'primary'} onClick={onRead} aria-pressed={read}>
          <Check size={16} />{read ? t('study.lesson.read') : t('study.lesson.markRead')}
        </Button>
      </header>

      <Section title={t('study.lesson.idea')}>
        <div className="space-y-2 text-[15px] leading-8 text-stone-700">
          {(lang === 'fa' ? l.ideaFa : l.ideaEn).map((p, i) => <p key={i}>{md(p)}</p>)}
        </div>
      </Section>

      <Section icon={<span className="font-latin text-primary" aria-hidden>ƒ</span>} title={t('study.lesson.formulas')}>
        <ol className="space-y-3">
          {l.formulas.map((f, i) => (
            <li key={i} className="rounded-xl bg-stone-50 p-3">
              <h4 className="text-sm font-medium text-stone-900">{rich(pick(lang, f.nameFa, f.nameEn))}</h4>
              <div className="my-2 overflow-x-auto rounded-lg bg-surface px-2 ring-1 ring-stone-200"><Formula latex={f.latex} block /></div>
              <dl className="space-y-1 text-sm leading-7 text-stone-700">
                <div><dt className="inline font-medium text-stone-900">{t('study.lesson.symbols')}: </dt><dd className="inline">{md(pick(lang, f.symbolsFa, f.symbolsEn))}</dd></div>
                <div><dt className="inline font-medium text-stone-900">{t('study.lesson.use')}: </dt><dd className="inline">{md(pick(lang, f.useFa, f.useEn))}</dd></div>
              </dl>
            </li>
          ))}
        </ol>
      </Section>

      {l.example && (
        <Section icon={<ListChecks size={16} className="text-primary" aria-hidden />} title={t('study.lesson.example')}>
          {l.example.latex?.map((x, i) => <div key={i} className="mb-2 overflow-x-auto"><Formula latex={x} block /></div>)}
          <ol className="list-inside list-decimal space-y-1.5 text-sm leading-7 text-stone-700 marker:text-stone-400">
            {(lang === 'fa' ? l.example.fa : l.example.en).map((s, i) => <li key={i}>{md(s)}</li>)}
          </ol>
        </Section>
      )}

      <Section icon={<AlertTriangle size={16} className="text-amber-600" aria-hidden />} title={t('study.lesson.traps')}>
        <ul className="space-y-1.5 text-sm leading-7 text-stone-700">
          {(lang === 'fa' ? l.trapsFa : l.trapsEn).map((s, i) => (
            <li key={i} className="flex gap-2 rounded-lg bg-amber-50 px-3 py-1.5 text-amber-950"><span aria-hidden>•</span><span>{md(s)}</span></li>
          ))}
        </ul>
      </Section>

      {(l.terms.length > 0 || l.quiz.length > 0 || l.tab) && (
        <Section icon={<BookMarked size={16} className="text-primary" aria-hidden />} title={t('study.lesson.more')}>
          {l.terms.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-stone-500">{t('study.lesson.terms')}:</span>
              {l.terms.map((id) => {
                const g = GLOSSARY.find((x) => x.id === id)!;
                return (
                  <button key={id} type="button" onClick={() => onTerm(id)}
                    className="rounded-full border border-stone-200 px-2.5 py-0.5 text-xs text-stone-700 hover:border-primary hover:text-primary-strong focus-visible:outline-2 focus-visible:outline-primary">
                    {pick(lang, g.fa, g.en)}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {l.quiz.length > 0 && (
              <Button size="sm" variant="secondary" onClick={() => onQuestion(l.quiz[0]!)}>
                {t('study.lesson.quiz', { count: l.quiz.length, n: toLocaleDigits(String(l.quiz.length), lang) })}
              </Button>
            )}
            {l.tab && (
              <a href={`#${l.tab}`} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-primary-strong underline-offset-2 hover:underline">
                <ExternalLink size={14} aria-hidden />{t('study.lesson.try', { tab: tabName })}
              </a>
            )}
          </div>
        </Section>
      )}
    </article>
  );
}

/** On paper a card is part of the page: a frame would be cut where the page ends. */
const PAPER = 'print:border-0 print:bg-transparent print:shadow-none print:[--card-spacing:0px]';

/** Every formula on one page, then the comparison of methods; made to be printed. */
export function FormulaSheet({ chapter }: { chapter: ChapterFilter }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const chapters = ([1, 2] as const).filter((c) => inFilter(c, chapter));
  const rows = METHOD_TABLE.filter((r) => inFilter(r.chapter, chapter));
  usePageStyle(t('study.formulas'), lang);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <p className="min-w-0 flex-1 text-sm leading-6 text-stone-600">{t('study.formulas.help')}</p>
        <Button size="sm" variant="secondary" onClick={() => { void loadFormulaFonts().then(() => window.print()); }}><Printer size={16} />{t('study.formulas.print')}</Button>
      </div>
      {chapters.map((c, i) => (
        <Card key={c} className={cx(PAPER, i > 0 && 'print:break-before-page')} title={`${t(`study.chapter.${c}`)} · ${t(c === 1 ? 'study.formulas.ch1' : 'study.formulas.ch2')}`}>
          <div className="space-y-4">
            {LESSONS.filter((l) => l.chapter === c).map((l) => (
              <section key={l.id} className="break-inside-avoid border-b border-stone-100 pb-3 last:border-0" aria-labelledby={`sheet-${l.id}`}>
                <h3 id={`sheet-${l.id}`} className="mb-1 text-sm font-semibold text-stone-900">{pick(lang, l.titleFa, l.titleEn)}</h3>
                <ul className="space-y-1">
                  {l.formulas.map((f, i) => (
                    <li key={i} className="grid gap-x-3 sm:grid-cols-[10rem_1fr] sm:items-center">
                      <span className="text-xs text-stone-500">{rich(pick(lang, f.nameFa, f.nameEn))}</span>
                      <div className="overflow-x-auto"><Formula latex={f.latex} block /></div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Card>
      ))}
      <Card className={cx(PAPER, 'print:break-before-page')} title={t('study.compare.title')}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-start text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-xs text-stone-500">
                {(['method', 'kind', 'input', 'note'] as const).map((k) => <th key={k} scope="col" className="px-2 py-2 text-start font-medium">{t(`study.compare.${k}`)}</th>)}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="break-inside-avoid border-b border-stone-100 align-top last:border-0">
                  <th scope="row" className="px-2 py-2 text-start font-medium text-stone-900">{pick(lang, r.fa, r.en)}</th>
                  <td className="px-2 py-2 print:py-1.5 text-stone-700">{pick(lang, r.kindFa, r.kindEn)}</td>
                  <td className="px-2 py-2 print:py-1.5 text-stone-700">{pick(lang, r.inputFa, r.inputEn)}</td>
                  <td className="px-2 py-2 leading-6 text-stone-700 print:py-1.5 print:leading-5">{md(pick(lang, r.noteFa, r.noteEn))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
