import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { GraduationCap, Settings2, X } from 'lucide-react';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Button, IconButton, Segmented, cx } from './ui';

function Controls({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { lang, setLang, rounded, setRounded, decimals, setDecimals } = useSettings();
  return (
    <div className={cx('flex flex-wrap items-center gap-x-4 gap-y-3', className)}>
      <div className="flex items-center gap-2" title={t('app.rounding.help')}>
        <span className="text-sm text-stone-600">{t('app.rounding')}</span>
        <Segmented size="sm" label={t('app.rounding')} value={rounded ? 'r' : 'p'} onChange={(v) => setRounded(v === 'r')}
          options={[{ value: 'p', text: t('app.rounding.precise') }, { value: 'r', text: t('app.rounding.rounded') }]} />
        {rounded && (
          <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} aria-label={t('app.rounding.decimals')} title={t('app.rounding.decimals')}
            className="h-8 cursor-pointer rounded-lg border border-stone-300 bg-white px-2 text-sm">
            {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{toLocaleDigits(String(d), lang)} {t('app.rounding.decimals')}</option>)}
          </select>
        )}
      </div>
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
    <header className="border-b border-stone-200 bg-white print:border-0">
      <a href={skipTo} className="sr-only focus:not-sr-only focus:absolute focus:start-2 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">{t('app.skip')}</a>
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-white" aria-hidden>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2" /></svg>
        </div>
        <div className="me-auto min-w-0">
          <h1 className="truncate text-base font-semibold leading-tight sm:text-lg">{t('app.title')}</h1>
          <p className="hidden truncate text-xs text-stone-500 sm:block">{t('app.subtitle')}</p>
        </div>
        <Button size="sm" variant="ghost" className="print:hidden" aria-current={studyOpen ? 'page' : undefined} onClick={onStudy} title={t('study.title')}>
          <GraduationCap size={18} /><span className="hidden sm:inline">{t('study.title')}</span><span className="sr-only sm:hidden">{t('study.title')}</span>
        </Button>
        <Controls className="hidden lg:flex print:!hidden" />
        <IconButton label={t('app.settings')} className="lg:hidden print:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X size={18} /> : <Settings2 size={18} />}
        </IconButton>
      </div>
      {open && <div className="border-t border-stone-100 px-4 py-3 lg:hidden"><Controls /></div>}
    </header>
  );
}
