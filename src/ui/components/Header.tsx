import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog } from 'react-aria-components';
import { GraduationCap, Languages, Monitor, Moon, Settings2, Sigma, Sun } from 'lucide-react';
import { Popover, PopoverTrigger } from '@/components/tailgrids/popover';
import { toLocaleDigits } from '../../i18n';
import { useSettings, type Theme } from '../settings';
import type { Side } from '../side';
import { Button, IconButton, Segmented } from './ui';

/** The brand mark: Σ, the sum every method builds on, with a gold diamond for the chosen answer (brand/kit). */
function Logo() {
  return (
    <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-[#14213D] dark:ring-1 dark:ring-white/15" aria-hidden>
      <svg viewBox="36 36 216 184" width="24" height="21">
        <path fill="#F4EFE6" d="M52 44H197L202 94H194Q189 62 170 56H98L150 128L78 200H174Q192 194 196 164H204L200 212H52V200L124 128L52 56Z" />
        <path fill="#B08D57" d="M228 56L244 72L228 88L212 72Z" />
      </svg>
    </div>
  );
}

const THEME_ICON: Record<Theme, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

/** One labelled row of the settings panel. */
function Row({ icon: Icon, label, hint, children }: { icon: typeof Sun; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex items-center gap-2 text-sm font-medium text-title"><Icon size={15} className="text-muted-foreground" aria-hidden />{label}</div>
      {children}
      {hint && <p className="text-xs leading-5 text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Language, theme and calculation precision: set once, so they live behind the gear instead of in the header. */
function SettingsPanel() {
  const { t } = useTranslation();
  const { lang, setLang, theme, setTheme, rounded, setRounded, decimals, setDecimals } = useSettings();
  return (
    <div className="divide-y divide-border">
      <Row icon={Languages} label={t('app.language')}>
        <Segmented size="sm" className="w-full" label={t('app.language')} value={lang} onChange={setLang}
          options={[{ value: 'fa', text: 'فارسی' }, { value: 'en', text: 'English' }]} />
      </Row>
      <Row icon={Sun} label={t('app.theme')}>
        <Segmented size="sm" className="w-full" label={t('app.theme')} value={theme} onChange={setTheme}
          options={(['light', 'dark', 'system'] as const).map((v) => {
            const Icon = THEME_ICON[v];
            return { value: v, text: <><Icon size={13} aria-hidden /><span>{t(`app.theme.${v}`)}</span></> };
          })} />
      </Row>
      <Row icon={Sigma} label={t('app.rounding')} hint={t('app.rounding.help')}>
        <div className="flex items-center gap-2">
          <Segmented size="sm" className="flex-1" label={t('app.rounding')} value={rounded ? 'r' : 'p'} onChange={(v) => setRounded(v === 'r')}
            options={[{ value: 'r', text: t('app.rounding.rounded') }, { value: 'p', text: t('app.rounding.precise') }]} />
          {rounded && (
            <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} aria-label={t('app.rounding.decimals')}
              className="h-8 cursor-pointer rounded-lg border border-input bg-background px-2 text-xs text-title outline-none focus-visible:ring-4 focus-visible:ring-ring/20">
              {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{t('app.rounding.decimalsN', { n: toLocaleDigits(String(d), lang) })}</option>)}
            </select>
          )}
        </div>
      </Row>
    </div>
  );
}

export function Header({ onStudy, studyOpen, side, onSide }: { onStudy: () => void; studyOpen: boolean; side: Side; onSide: (s: Side) => void }) {
  const skipTo = studyOpen ? '#study' : '#main';
  const { t, i18n } = useTranslation();
  const { lang } = useSettings();
  const modm = side === 'modm';
  // the document title names the side shown, in the chosen language (`lng`: this runs before the language switch is applied)
  useEffect(() => { document.title = i18n.t(modm ? 'app.docTitle.modm' : 'app.docTitle', { lng: lang }); }, [modm, lang, i18n]);
  return (
    <header className="relative print:border-0">
      <a href={skipTo} className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">{t('app.skip')}</a>
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2 px-4 pt-5 pb-2 sm:flex-nowrap sm:gap-3 sm:pt-6">
        <Logo />
        {/* the title shrinks (and wraps to two lines on phones) so the buttons beside it never drop to a row of their own */}
        <div className="me-auto min-w-0 flex-1 basis-0">
          <h1 className="line-clamp-2 text-[15px] font-bold leading-snug tracking-tight text-stone-900 sm:truncate sm:text-lg sm:leading-tight">{t(modm ? 'app.title.modm' : 'app.title')}</h1>
          <p className="hidden truncate text-[13px] text-stone-600 sm:block">{t(modm ? 'app.subtitle.modm' : 'app.subtitle')}</p>
        </div>
        {/* MADM | MODM: its own full-width row on phones, beside the title from sm up */}
        <Segmented size="sm" label={t('side.label')} value={side} onChange={onSide} className="order-last w-full shrink-0 sm:order-none sm:w-auto print:hidden"
          options={(['madm', 'modm'] as const).map((v) => ({ value: v, text: t(`side.${v}`), title: t(`side.${v}.title`) }))} />
        <Button size="sm" variant="ghost" className="print:hidden" aria-current={studyOpen ? 'page' : undefined} onClick={onStudy}>
          <GraduationCap size={18} /><span className="hidden sm:inline">{t('study.title')}</span><span className="sr-only sm:hidden">{t('study.title')}</span>
        </Button>
        <PopoverTrigger>
          <IconButton label={t('app.settings')} variant="secondary" className="print:hidden"><Settings2 size={18} /></IconButton>
          <Popover placement="bottom end" className="w-[min(20rem,calc(100vw-2rem))] p-4 shadow-pop">
            <Dialog aria-label={t('app.settings')} className="outline-none">
              <SettingsPanel />
            </Dialog>
          </Popover>
        </PopoverTrigger>
      </div>
    </header>
  );
}
