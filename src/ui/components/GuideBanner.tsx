import type { ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { BookOpen, Lightbulb, X } from 'lucide-react';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button, IconButton } from './ui';

export interface GuideStep { id: string; icon: ComponentType<{ size?: number }>; label: string; text: string }

/**
 * The quick guide above the first tab of an editor (MADM and MODM): what the page is for, the tabs as
 * numbered steps, and a way into the textbook examples. `prefix` names the translation keys:
 * `${prefix}.eyebrow|title|body|samplesHint|sample|start|hide`.
 */
export function GuideBanner({ prefix, steps, onSamples, onClose: hide }: { prefix: string; steps: GuideStep[]; onSamples: () => void; onClose: () => void }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const id = `${prefix.replace(/\W/g, '-')}-title`;
  return (
    <section aria-labelledby={id} className="relative mb-4 overflow-clip rounded-3xl border border-stone-200/80 bg-surface p-5 shadow-card sm:p-7 print:hidden">
      <div aria-hidden className="pointer-events-none absolute -top-24 end-[-6rem] h-64 w-64 rounded-full bg-primary/10 blur-3xl" />
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-primary">{t(`${prefix}.eyebrow`)}</p>
          <h2 id={id} className="mt-1 text-lg font-bold tracking-tight text-stone-900 sm:text-xl">{t(`${prefix}.title`)}</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-7 text-stone-600">{t(`${prefix}.body`)}</p>
        </div>
        <IconButton label={t(`${prefix}.hide`)} onClick={hide} className="-me-2 -mt-1"><X size={16} /></IconButton>
      </div>
      <ol className="mt-5 grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        {steps.map(({ id: key, icon: Icon, label, text }, k) => (
          <li key={key} className="flex items-start gap-2.5 rounded-2xl border border-stone-200/70 bg-stone-50 p-2.5 sm:gap-3 sm:p-3.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary" aria-hidden><Icon size={16} /></span>
            <span className="min-w-0 text-sm leading-6">
              <span className="font-medium text-stone-900"><span className="tabular-nums text-stone-500">{toLocaleDigits(String(k + 1), lang)}. </span>{label}</span>
              <span className="hidden text-[13px] leading-6 text-stone-600 sm:block">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-200/70 pt-4">
        <Lightbulb size={16} className="shrink-0 text-saffron" aria-hidden />
        <p className="me-auto text-sm text-stone-600">{t(`${prefix}.samplesHint`)}</p>
        <Button size="sm" variant="primary" onClick={onSamples}><BookOpen size={16} />{t(`${prefix}.sample`)}</Button>
        <Button size="sm" variant="ghost" onClick={hide}>{t(`${prefix}.start`)}</Button>
      </div>
    </section>
  );
}
