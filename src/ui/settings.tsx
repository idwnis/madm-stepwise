import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { EngineOptions } from '../engine/core/types';
import { applyLanguage, dirOf, type Lang } from '../i18n';

export interface Settings {
  lang: Lang;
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

const stored = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
};

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = useState<Lang>(() => stored<Lang>('lang', 'fa'));
  const [rounded, setRounded] = useState(() => stored('rounded', true));
  const [decimals, setDecimals] = useState(() => stored('decimals', 3));

  useEffect(() => { applyLanguage(lang); localStorage.setItem('lang', JSON.stringify(lang)); }, [lang]);
  useEffect(() => { localStorage.setItem('rounded', JSON.stringify(rounded)); }, [rounded]);
  useEffect(() => { localStorage.setItem('decimals', JSON.stringify(decimals)); }, [decimals]);

  const value = useMemo<Settings>(() => {
    const opts: EngineOptions = rounded ? { rounding: { mode: 'rounded', decimals } } : { rounding: { mode: 'precise' }, displayDecimals: 4 };
    return { lang, dir: dirOf(lang), setLang, rounded, setRounded, decimals, setDecimals, opts, shown: rounded ? decimals : 4 };
  }, [lang, rounded, decimals]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSettings(): Settings {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSettings outside SettingsProvider');
  return s;
}
