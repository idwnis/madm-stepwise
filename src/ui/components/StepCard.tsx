import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Step } from '../../engine/core/types';
import { displayParams, toLocaleDigits, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { Formula } from './Formula';
import { MatrixTable } from './MatrixTable';
import { rich } from './RichText';

const PREVIEW_SUBS = 4;

/**
 * Renders a step's extra payloads (MODM: simplex tableaux, region plot, branch-and-bound tree).
 * Given by the caller so that this shared card does not pull those views into every bundle.
 */
export type StepPayload = (step: Step, initialOpen: boolean | undefined) => ReactNode;

/** One solution step: title, explanation, generic formula, the formula with numbers, tables, payloads, notes, nested steps. */
export function StepCard({ step, number, names, depth = 0, initialOpen, payload }: { step: Step; number: string; names: Names; depth?: number; initialOpen?: boolean; payload?: StepPayload }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const [open, setOpen] = useState(initialOpen ?? depth === 0);
  const [allSubs, setAllSubs] = useState(false);
  const params = displayParams(step.explanation.params, names, t, lang, shown);
  const subs = step.substitutions ?? [];

  return (
    <section className={depth === 0 ? 'step-card rounded-2xl border border-stone-200/80 bg-surface p-4 shadow-card sm:p-6 print:shadow-none' : 'border-s-2 border-stone-200 ps-4'}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-baseline gap-3 text-start">
        <span className={depth === 0 ? 'grid h-7 min-w-7 shrink-0 place-items-center self-center rounded-lg bg-primary-soft px-1.5 text-xs font-semibold tabular-nums text-primary' : 'min-w-8 shrink-0 text-xs tabular-nums text-stone-500'}>{toLocaleDigits(number, lang)}</span>
        <h3 className={depth === 0 ? 'text-base font-medium text-stone-900' : 'text-sm font-medium text-stone-800'}>{rich(t(step.titleKey, params))}</h3>
        <span className="ms-auto shrink-0 text-xs text-stone-500 print:hidden">{open ? t('step.collapse') : t('step.expand')}</span>
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          <p className="leading-7 text-stone-700">{rich(t(step.explanation.key, params))}</p>

          {step.formula && (
            <div>
              <div className="text-xs font-medium text-stone-500">{t('step.formula')}</div>
              <Formula latex={step.formula} block />
            </div>
          )}

          {subs.length > 0 && (
            <div>
              <div className="text-xs font-medium text-stone-500">{t('step.substitution')}</div>
              <div className="subs mt-1 rounded-lg bg-stone-50 px-3 py-2" dir="ltr">
                {subs.map((s, i) => <div key={i} className={!allSubs && i >= PREVIEW_SUBS ? 'hidden print:block' : undefined}><Formula latex={s.latex} block /></div>)}
              </div>
              {subs.length > PREVIEW_SUBS && (
                <button type="button" onClick={() => setAllSubs(!allSubs)} className="mt-1 text-sm font-medium text-primary hover:underline print:hidden">
                  {allSubs ? t('step.showFewer') : t('step.showAll', { count: toLocaleDigits(String(subs.length), lang) as unknown as number })}
                </button>
              )}
            </div>
          )}

          {step.tables?.map((tb) => <MatrixTable key={tb.id} view={tb} names={names} />)}

          {payload?.(step, initialOpen)}

          {step.notes?.map((n, i) => (
            <p key={i} className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">
              {rich(t(n.key, displayParams(n.params, names, t, lang, shown)))}
            </p>
          ))}

          {step.children && step.children.length > 0 && (
            <div className="space-y-3">
              {step.children.map((c, i) => <StepCard key={c.id} step={c} number={`${number}.${i + 1}`} names={names} depth={depth + 1} {...(initialOpen !== undefined ? { initialOpen } : {})} {...(payload ? { payload } : {})} />)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
