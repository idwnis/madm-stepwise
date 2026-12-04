import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Compass } from 'lucide-react';
import { METHODS, type Problem } from '../../problem/model';
import { advise, applyAdvice, guessAnswers, type Answers } from '../../problem/advisor';
import { Button, cx } from '../components/ui';

type Update = (f: (p: Problem) => Problem, coalesce?: string) => void;

const QUESTIONS: { key: keyof Answers; options: string[] }[] = [
  { key: 'source', options: ['data', 'judgment'] },
  { key: 'compensation', options: ['full', 'none'] },
  { key: 'dependence', options: ['no', 'yes'] },
  { key: 'weights', options: ['known', 'compare', 'data', 'preferences'] },
];

/** "Which method fits?": four questions → methods and a weighting method, with the reasons. */
export function Advisor({ p, update }: { p: Problem; update: Update }) {
  const { t } = useTranslation();
  const [answers, setAnswers] = useState<Answers>(() => guessAnswers(p));
  const advice = useMemo(() => advise(answers), [answers]);
  const applied = p.weights.kind === advice.weights && p.methods.length === advice.methods.length && advice.methods.every((m) => p.methods.includes(m));

  return (
    <details className="group rounded-2xl border border-stone-200 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04)]" open={p.methods.length === 0 || undefined}>
      <summary className="flex cursor-pointer list-none items-center gap-2 p-4 sm:px-5">
        <Compass size={18} className="text-stone-500" aria-hidden />
        <h2 className="text-base font-medium text-stone-900">{t('advisor.title')}</h2>
        <ChevronDown size={18} className="ms-auto text-stone-400 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="border-t border-stone-100 p-4 sm:px-5">
        <p className="mb-4 text-sm leading-6 text-stone-600">{t('advisor.help')}</p>
        <div className="grid gap-x-6 gap-y-4 lg:grid-cols-2">
          {QUESTIONS.map((q) => (
            <fieldset key={q.key}>
              <legend className="mb-2 text-sm font-medium text-stone-800">{t(`advisor.q.${q.key}`)}</legend>
              <div role="radiogroup" aria-label={t(`advisor.q.${q.key}`)} className="flex flex-wrap gap-1.5">
                {q.options.map((o) => {
                  const on = answers[q.key] === o;
                  return (
                    <button key={o} type="button" role="radio" aria-checked={on} onClick={() => setAnswers((a) => ({ ...a, [q.key]: o }))}
                      className={cx('min-h-9 rounded-lg border px-3 py-1.5 text-start text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
                        on ? 'border-accent bg-accent-soft font-medium text-accent-strong' : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50')}>
                      {t(`advisor.q.${q.key}.${o}`)}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
        </div>

        <div className="mt-5 rounded-xl bg-stone-50 p-4">
          <h3 className="mb-3 text-sm font-medium text-stone-500">{t('advisor.result')}</h3>
          <ul className="space-y-2.5">
            {advice.methods.map((m, k) => (
              <li key={m} className="grid grid-cols-[5.5rem_1fr] gap-3 text-sm leading-6">
                <span className="font-medium text-stone-900">{t(`method.${m}`)}</span>
                <span className="text-stone-700">{t(advice.reasons[k]!)}</span>
              </li>
            ))}
            <li className="grid grid-cols-[5.5rem_1fr] gap-3 border-t border-stone-200 pt-2.5 text-sm leading-6">
              <span className="font-medium text-stone-900">{t('advisor.weights')}</span>
              <span className="text-stone-700">{t(advice.weightReason)}</span>
            </li>
          </ul>
          {advice.notes.map((n) => <p key={n} className="mt-3 text-xs leading-5 text-stone-600">{t(n)}</p>)}
          <div className="mt-4">
            {applied
              ? <span className="inline-flex h-8 items-center gap-1.5 text-sm font-medium text-emerald-700"><Check size={16} aria-hidden />{t('advisor.applied')}</span>
              : <Button size="sm" variant="primary" onClick={() => update((q) => applyAdvice(q, advice, METHODS))}>{t('advisor.apply')}</Button>}
          </div>
        </div>
      </div>
    </details>
  );
}
