import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GraduationCap, Monitor, Moon, Settings2, Sun, X } from 'lucide-react';
import { toLocaleDigits } from '../../i18n';
import { useSettings, type Theme } from '../settings';
import { Button, IconButton, Segmented, cx } from './ui';
import { Separator } from '@/components/tailgrids/separator';

/** The brand mark: three bars of a decision, the chosen one capped in saffron. */
function Logo() {
  return (
    <div className="relative grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-gradient-to-b from-primary to-primary-strong text-primary-foreground shadow-[inset_0_1px_0_oklch(1_0_0/0.25),0_6px_18px_-6px_var(--color-primary)]" aria-hidden>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" strokeLinecap="round">
        <path d="M6 19v-6M12 19V7M18 19v-9" stroke="currentColor" strokeWidth="2.6" />
        <circle cx="12" cy="3.6" r="1.7" fill="var(--color-saffron)" />
      </svg>
    </div>
  );
}

const THEME_ICON: Record<Theme, typeof Sun> = { light: Sun, dark: Moon, system: Monitor };

function ThemeSwitch({ compact }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { theme, setTheme } = useSettings();
  if (compact) {
    // one button that steps light → dark → system
    const nextTheme: Theme = theme === 'light' ? 'dark' : theme === 'dark' ? 'system' : 'light';
    const Icon = THEME_ICON[theme];
    return (
      <IconButton label={`${t('app.theme')}: ${t(`app.theme.${theme}`)}`} onClick={() => setTheme(nextTheme)} className="print:hidden">
        <Icon size={18} />
      </IconButton>
    );
  }
  return (
    <Segmented size="sm" label={t('app.theme')} value={theme} onChange={setTheme}
      options={(['light', 'dark', 'system'] as const).map((v) => {
        const Icon = THEME_ICON[v];
        return { value: v, title: t(`app.theme.${v}`), text: <><Icon size={14} aria-hidden /><span>{t(`app.theme.${v}`)}</span></> };
      })} />
  );
}

function Controls({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { lang, setLang, rounded, setRounded, decimals, setDecimals } = useSettings();
  return (
    <div className={cx('flex flex-wrap items-center gap-x-3 gap-y-3', className)}>
      <div className="flex items-center gap-2" title={t('app.rounding.help')}>
        <span className="text-xs font-medium text-stone-500">{t('app.rounding')}</span>
        <Segmented size="sm" label={t('app.rounding')} value={rounded ? 'r' : 'p'} onChange={(v) => setRounded(v === 'r')}
          options={[{ value: 'p', text: t('app.rounding.precise') }, { value: 'r', text: t('app.rounding.rounded') }]} />
        {rounded && (
          <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} aria-label={t('app.rounding.decimals')} title={t('app.rounding.decimals')}
            className="h-8 cursor-pointer rounded-lg border border-stone-200 bg-surface px-2 text-sm text-stone-800 hover:border-stone-300 focus:outline-none focus:ring-4 focus:ring-primary/15">
            {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{toLocaleDigits(String(d), lang)} {t('app.rounding.decimals')}</option>)}
          </select>
        )}
      </div>
      <Separator orientation="vertical" className="hidden h-5 lg:block" />
      <Segmented size="sm" label={t('app.language')} value={lang} onChange={setLang}
        options={[{ value: 'fa', text: 'فارسی' }, { value: 'en', text: 'English' }]} />
    </div>
  );
}

export function Header({ onStudy, studyOpen }: { onStudy: () => void; studyOpen: boolean }) {
  const skipTo = studyOpen ? '#study' : '#main';
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <header className="relative print:border-0">
      <a href={skipTo} className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-3 focus:py-2 focus:shadow-pop">{t('app.skip')}</a>
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-5 pb-2 sm:pt-6">
        <Logo />
        <div className="me-auto min-w-0">
          <h1 className="truncate text-base font-bold leading-tight tracking-tight text-stone-900 sm:text-lg">{t('app.title')}</h1>
          <p className="hidden truncate text-[13px] text-stone-500 sm:block">{t('app.subtitle')}</p>
        </div>
        <Controls className="hidden rounded-2xl border border-stone-200/80 bg-surface/70 px-3 py-1.5 shadow-card backdrop-blur xl:flex print:!hidden" />
        <Button size="sm" variant="ghost" className="print:hidden" aria-current={studyOpen ? 'page' : undefined} onClick={onStudy} title={t('study.title')}>
          <GraduationCap size={18} /><span className="hidden sm:inline">{t('study.title')}</span><span className="sr-only sm:hidden">{t('study.title')}</span>
        </Button>
        <ThemeSwitch compact />
        <IconButton label={t('app.settings')} className="xl:hidden print:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={18} /> : <Settings2 size={18} />}
        </IconButton>
      </div>
      {open && (
        <div className="mx-auto max-w-6xl px-4 xl:hidden">
          <div className="mt-2 space-y-3 rounded-2xl border border-stone-200/80 bg-surface p-4 shadow-pop">
            <Controls />
            <ThemeSwitch />
          </div>
        </div>
      )}
    </header>
  );
}
