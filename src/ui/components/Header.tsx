import { useTranslation } from 'react-i18next';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';

function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; text: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-md px-3 py-1 text-sm transition-colors ${value === o.value ? 'bg-accent text-white' : 'text-stone-700 hover:bg-stone-100'}`}>
          {o.text}
        </button>
      ))}
    </div>
  );
}

export function Header() {
  const { t } = useTranslation();
  const { lang, setLang, rounded, setRounded, decimals, setDecimals } = useSettings();
  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-4">
        <div className="me-auto">
          <h1 className="text-lg font-bold">{t('app.title')}</h1>
          <p className="text-sm text-stone-600">{t('app.subtitle')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2" title={t('app.rounding.help')}>
          <span className="text-sm text-stone-600">{t('app.rounding')}</span>
          <Segmented label={t('app.rounding')} value={rounded ? 'r' : 'p'} onChange={(v) => setRounded(v === 'r')}
            options={[{ value: 'p', text: t('app.rounding.precise') }, { value: 'r', text: t('app.rounding.rounded') }]} />
          {rounded && (
            <label className="flex items-center gap-1 text-sm text-stone-600">
              <span className="sr-only">{t('app.rounding.decimals')}</span>
              <select value={decimals} onChange={(e) => setDecimals(Number(e.target.value))} aria-label={t('app.rounding.decimals')}
                className="rounded-md border border-stone-300 bg-white px-2 py-1 text-sm">
                {[2, 3, 4, 5, 6].map((d) => <option key={d} value={d}>{toLocaleDigits(String(d), lang)}</option>)}
              </select>
              <span aria-hidden>{t('app.rounding.decimals')}</span>
            </label>
          )}
        </div>
        <Segmented label={t('app.language')} value={lang} onChange={setLang}
          options={[{ value: 'fa', text: 'فارسی' }, { value: 'en', text: 'English' }]} />
      </div>
    </header>
  );
}
