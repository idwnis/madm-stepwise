import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nProvider } from 'react-aria-components';
import type { EngineOptions } from '../engine/core/types';
import { applyLanguage, dirOf, type Lang } from '../i18n';

export type Theme = 'light' | 'dark' | 'system';

export interface Settings {
  lang: Lang;
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** The theme actually shown, after resolving 'system'. */
  dark: boolean;
  dir: 'rtl' | 'ltr';
  setLang: (l: Lang) => void;
  rounded: boolean;
  setRounded: (r: boolean) => void;
  decimals: number;
  setDecimals: (d: number) => void;
  /** Engine options derived from the rounding choice. */
  opts: EngineOptions;
  /** Decimals used to display numbers in tables and prose. */
  shown: number;
}

const Ctx = createContext<Settings | null>(null);

/** Saves a setting; a browser that refuses (private mode, full storage) just does not remember it. */
const save = (k: string, v: unknown) => {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* not remembered */ }
};

const stored = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
};

const prefersDark = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => stored<Lang>('lang', 'fa'));
  const [rounded, setRounded] = useState(() => stored('rounded', true));
  const [decimals, setDecimals] = useState(() => stored('decimals', 3));
  const [theme, setTheme] = useState<Theme>(() => stored<Theme>('theme', 'system'));
  const [systemDark, setSystemDark] = useState(prefersDark);

  useEffect(() => {
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    if (!mq) return;
    const on = () => setSystemDark(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  const dark = theme === 'dark' || (theme === 'system' && systemDark);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', dark);
    save('theme', theme);
    // print on paper colours whatever the screen theme
    const before = () => root.classList.remove('dark');
    const after = () => root.classList.toggle('dark', dark);
    addEventListener('beforeprint', before);
    addEventListener('afterprint', after);
    return () => { removeEventListener('beforeprint', before); removeEventListener('afterprint', after); };
  }, [dark, theme]);

  useEffect(() => {
    applyLanguage(lang);
    save('lang', lang);
    // the page has just flipped sides: open overlays (the settings panel) measure again, as on a resize
    dispatchEvent(new Event('resize'));
  }, [lang]);
  useEffect(() => { save('rounded', rounded); }, [rounded]);
  useEffect(() => { save('decimals', decimals); }, [decimals]);

  const value = useMemo<Settings>(() => {
    const opts: EngineOptions = rounded ? { rounding: { mode: 'rounded', decimals } } : { rounding: { mode: 'precise' }, displayDecimals: 4 };
    return { lang, theme, setTheme, dark, dir: dirOf(lang), setLang, rounded, setRounded, decimals, setDecimals, opts, shown: rounded ? decimals : 4 };
  }, [lang, theme, dark, rounded, decimals]);

  // React Aria reads direction and number formats from its locale, not from <html dir>: keep it in step
  return <I18nProvider locale={lang === 'fa' ? 'fa-IR' : 'en-US'}><Ctx.Provider value={value}>{children}</Ctx.Provider></I18nProvider>;
}

export function useSettings(): Settings {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
