import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Check, RotateCcw, Search, X } from 'lucide-react';
import { GLOSSARY, type Term } from '../../study/glossary';
import { QUIZ, type Question } from '../../study/quiz';
import { toLocaleDigits, type Lang } from '../../i18n';
import { rich } from '../components/RichText';
import { Badge, Button, Card, Segmented, TextInput, cx } from '../components/ui';
import { FormulaSheet, LessonsView, type ChapterFilter } from './Lessons';

export type StudyView = 'lessons' | 'formulas' | 'glossary' | 'quiz';
export const STUDY_VIEWS: readonly StudyView[] = ['lessons', 'formulas', 'glossary', 'quiz'];
const inFilter = (chapter: 1 | 2, f: ChapterFilter) => f === 'all' || String(chapter) === f;
const QUIZ_KEY = 'madm.quiz.v1';

/** Lessons, formula sheet, glossary and self-check quiz. `onBack` returns to the problem editor. */
export function StudyPage({ view, onView, onBack }: { view: StudyView; onView: (v: StudyView) => void; onBack: () => void }) {
  const { t } = useTranslation();
  const [chapter, setChapter] = useState<ChapterFilter>('all');
  /** A glossary entry to scroll to once the glossary (with a widened filter, if needed) has rendered it. */
  const [pendingTerm, setPendingTerm] = useState<string | null>(null);
  /** Jump from a quiz question to its glossary entry, widening the chapter filter if the entry would be hidden. */
  const toTerm = (id: string) => {
    const term = GLOSSARY.find((x) => x.id === id);
    if (term && !inFilter(term.chapter, chapter)) setChapter('all');
    onView('glossary');
    setPendingTerm(id);
  };
  // runs after the commit that shows the glossary with the new filter, so the entry is in the DOM
  useEffect(() => {
    if (!pendingTerm || view !== 'glossary') return;
    document.getElementById(`term-${pendingTerm}`)?.scrollIntoView({ block: 'center' });
    setPendingTerm(null);
  }, [pendingTerm, view, chapter]);
  /** A quiz question to scroll to once the quiz has rendered it (from a lesson). */
  const [pendingQuestion, setPendingQuestion] = useState<number | null>(null);
  const toQuestion = (id: number) => {
    const q = QUIZ.find((x) => x.id === id);
    if (q && !inFilter(q.chapter, chapter)) setChapter(String(q.chapter) as ChapterFilter);
    onView('quiz');
    setPendingQuestion(id);
  };
  useEffect(() => {
    if (pendingQuestion === null || view !== 'quiz') return;
    document.getElementById(`question-${pendingQuestion}`)?.scrollIntoView({ block: 'center' });
    setPendingQuestion(null);
  }, [pendingQuestion, view, chapter]);
  return (
    <main id="study" className="mx-auto max-w-3xl px-4 pb-16 pt-4 md:pt-6">
      <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
        <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={16} className="rtl:-scale-x-100" />{t('study.back')}</Button>
        <div className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 sm:ms-auto sm:mx-0 sm:w-auto sm:px-0">
          <Segmented className="min-w-full" label={t('study.title')} value={view} onChange={onView}
            options={STUDY_VIEWS.map((v) => ({ value: v, text: t(`study.${v}`) }))} />
        </div>
      </div>
      <Segmented size="sm" className="mb-4 print:hidden" label={t('study.chapter')} value={chapter} onChange={setChapter}
        options={[{ value: 'all', text: t('study.chapter.all') }, { value: '1', text: t('study.chapter.1') }, { value: '2', text: t('study.chapter.2') }]} />
      {view === 'lessons' && <LessonsView chapter={chapter} onTerm={toTerm} onQuestion={toQuestion} />}
      {view === 'formulas' && <FormulaSheet chapter={chapter} />}
      {view === 'glossary' && <Glossary chapter={chapter} onQuiz={() => onView('quiz')} />}
      {view === 'quiz' && <Quiz chapter={chapter} onTerm={toTerm} />}
    </main>
  );
}

// ── glossary ────────────────────────────────────────────────────────────
const fold = (s: string) => s.toLowerCase().replace(/[ً-ْ‌]/g, '').replace(/ي/g, 'ی').replace(/ك/g, 'ک');

function Glossary({ chapter, onQuiz }: { chapter: ChapterFilter; onQuiz: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [q, setQ] = useState('');
  const list = useMemo(() => {
    const f = fold(q.trim());
    const chosen = GLOSSARY.filter((x) => inFilter(x.chapter, chapter));
    const items = f ? chosen.filter((x) => [x.en, x.fa, x.defEn, x.defFa].some((s) => fold(s).includes(f))) : chosen;
    return [...items].sort((a, b) => (lang === 'fa' ? a.fa.localeCompare(b.fa, 'fa') : a.en.localeCompare(b.en, 'en')));
  }, [q, lang, chapter]);
  return (
    <Card title={t('study.glossary')}>
      <p className="mb-3 text-sm leading-6 text-stone-600">{t('study.glossary.help')}</p>
      <label className="relative mb-4 block">
        <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-stone-400" aria-hidden />
        <TextInput type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('study.search')} aria-label={t('study.search')} className="ps-9" />
      </label>
      {list.length === 0 && <p className="py-6 text-center text-sm text-stone-500">{t('study.noMatch')}</p>}
      <dl className="divide-y divide-stone-100">
        {list.map((x) => <TermRow key={x.id} term={x} lang={lang} />)}
      </dl>
      <div className="mt-4 border-t border-stone-100 pt-4">
        <Button size="sm" variant="secondary" onClick={onQuiz}>{t('study.toQuiz')}</Button>
      </div>
    </Card>
  );
}

function TermRow({ term, lang }: { term: Term; lang: Lang }) {
  const { t } = useTranslation();
  const [main, other] = lang === 'fa' ? [term.fa, term.en] : [term.en, term.fa];
  return (
    <div id={`term-${term.id}`} className="scroll-mt-24 py-3 target:bg-primary-soft">
      <dt className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="font-medium text-stone-900">{main}</span>
        <span className="text-sm text-stone-500" dir={lang === 'fa' ? 'ltr' : 'rtl'} lang={lang === 'fa' ? 'en' : 'fa'}>{other}</span>
        {!term.book && <span className="text-xs text-stone-400">{t('study.added')}</span>}
      </dt>
      <dd className="mt-1 text-sm leading-6 text-stone-700">{rich(lang === 'fa' ? term.defFa : term.defEn)}</dd>
      {term.tab && <dd className="mt-1"><a href={`#${term.tab}`} className="text-xs font-medium text-primary-strong underline-offset-2 hover:underline">{t('study.openTab', { tab: term.tab.startsWith('modm/') ? t(`modm.tab.${term.tab.slice(5)}`) : t(`editor.tab.${term.tab}`) })}</a></dd>}
    </div>
  );
}

// ── quiz ──────────────────────────────────────────────────────────────
type Answers = Record<number, number>;
const loadAnswers = (): Answers => { try { return JSON.parse(localStorage.getItem(QUIZ_KEY) ?? '{}') as Answers; } catch { return {}; } };

function Quiz({ chapter, onTerm }: { chapter: ChapterFilter; onTerm: (id: string) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language as Lang;
  const [answers, setAnswers] = useState<Answers>(loadAnswers);
  useEffect(() => { try { localStorage.setItem(QUIZ_KEY, JSON.stringify(answers)); } catch { /* private mode */ } }, [answers]);
  const list = useMemo(() => QUIZ.filter((q) => inFilter(q.chapter, chapter)), [chapter]);
  const done = list.filter((q) => answers[q.id] !== undefined).length;
  const right = list.filter((q) => answers[q.id] === q.answer).length;
  const n = (x: number) => toLocaleDigits(String(x), lang);
  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-20 -mx-4 border-b border-stone-200 bg-stone-50/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">{t('study.progress', { done: n(done), total: n(list.length), right: n(right) })}</p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-stone-200" aria-hidden>
              <div className="h-full bg-primary" style={{ width: `${(done / list.length) * 100}%` }} />
            </div>
          </div>
          <Button size="sm" variant="ghost" disabled={done === 0} onClick={() => setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([id]) => !list.some((q) => q.id === Number(id)))))}><RotateCcw size={16} />{t('study.reset')}</Button>
        </div>
      </div>
      <p className="text-sm leading-6 text-stone-600">{t('study.quiz.help')}</p>
      {list.map((q) => <QuestionCard key={q.id} q={q} lang={lang} chosen={answers[q.id]} onChoose={(k) => setAnswers((a) => ({ ...a, [q.id]: k }))} onTerm={onTerm} />)}
      {done === list.length && (
        <Card><p className="text-center font-medium">{t('study.finished', { right: n(right), total: n(list.length) })}</p></Card>
      )}
    </div>
  );
}

function QuestionCard({ q, lang, chosen, onChoose, onTerm }: { q: Question; lang: Lang; chosen: number | undefined; onChoose: (k: number) => void; onTerm: (id: string) => void }) {
  const { t } = useTranslation();
  const options = q.options?.map((o) => (lang === 'fa' ? o.fa : o.en)) ?? [t('study.true'), t('study.false')];
  const answered = chosen !== undefined;
  const ok = chosen === q.answer;
  return (
    <section id={`question-${q.id}`} className="scroll-mt-24 rounded-2xl border border-stone-200 bg-surface p-4 shadow-card" aria-labelledby={`q-${q.id}`}>
      <div className="flex items-start gap-3">
        <span className="mt-0.5 grid h-6 min-w-6 place-items-center rounded-full bg-stone-100 px-1.5 text-xs font-medium tabular-nums text-stone-600">{toLocaleDigits(String(q.id), lang)}</span>
        <h2 id={`q-${q.id}`} className="flex-1 text-[15px] font-medium leading-7 text-stone-900">{rich(lang === 'fa' ? q.fa : q.en)}</h2>
      </div>
      <div role="group" aria-label={t('study.options')} className={cx('mt-3 grid gap-2', q.options ? 'sm:grid-cols-2' : 'grid-cols-2')}>
        {options.map((o, k) => {
          const isAnswer = k === q.answer;
          return (
            <button key={k} type="button" disabled={answered} onClick={() => onChoose(k)} aria-pressed={chosen === k}
              className={cx('flex min-h-11 items-center gap-2 rounded-xl border px-3 py-2 text-start text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
                !answered && 'border-stone-300 bg-surface hover:border-primary hover:bg-primary-soft',
                answered && isAnswer && 'border-emerald-300 bg-emerald-50 text-emerald-900',
                answered && chosen === k && !isAnswer && 'border-rose-300 bg-rose-50 text-rose-900',
                answered && chosen !== k && !isAnswer && 'border-stone-200 text-stone-400')}>
              {q.options && <span className="text-xs text-stone-500">{t(`study.letter.${k}`)}</span>}
              <span className="flex-1">{o}</span>
              {answered && isAnswer && <Check size={16} aria-label={t('study.correct')} />}
              {answered && chosen === k && !isAnswer && <X size={16} aria-label={t('study.wrong')} />}
            </button>
          );
        })}
      </div>
      {answered && (
        <div className="mt-3 rounded-xl bg-stone-50 p-3 text-sm leading-6" aria-live="polite">
          <Badge tone={ok ? 'good' : 'bad'}>{ok ? t('study.correct') : t('study.wrong')}</Badge>
          <p className="mt-1.5 text-stone-700">{rich(lang === 'fa' ? q.whyFa : q.whyEn)}</p>
          {q.term && <button type="button" onClick={() => onTerm(q.term!)} className="mt-1 text-xs font-medium text-primary-strong underline-offset-2 hover:underline">{t('study.readTerm')}</button>}
        </div>
      )}
    </section>
  );
}
