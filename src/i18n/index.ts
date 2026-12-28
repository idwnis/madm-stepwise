import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { en, type MessageKey } from './en';
import { fa } from './fa';
import type { LabelRef, Params } from '../engine/core/types';

export type Lang = 'fa' | 'en';
export const LANGS: Lang[] = ['fa', 'en'];
export const dirOf = (lang: Lang) => (lang === 'fa' ? 'rtl' : 'ltr');

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, fa: { translation: fa } },
  lng: 'fa',
  fallbackLng: 'en',
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export function applyLanguage(lang: Lang) {
  void i18n.changeLanguage(lang);
  document.documentElement.lang = lang;
  document.documentElement.dir = dirOf(lang);
  // document.title depends on the side too (MADM / MODM): the Header sets it
}

export default i18n;

// ── numbers ────────────────────────────────────────────────────────────
const formatters = new Map<string, Intl.NumberFormat>();
/** Locale number: Persian digits and "٫" in fa; integers without decimals, others with `decimals` places. */
export function formatNumber(x: number, lang: Lang, decimals: number): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : '—';
  const d = Number.isInteger(x) ? 0 : decimals;
  const key = `${lang}:${d}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(lang === 'fa' ? 'fa-IR' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    formatters.set(key, f);
  }
  const s = f.format(x);
  return s === f.format(-0) && x !== 0 ? x.toPrecision(2) : s;
}

/** Latin digits → Persian digits (for short strings like "(1, 2)"). */
export const toLocaleDigits = (s: string, lang: Lang) => (lang === 'fa' ? s.replace(/\d/g, (c) => '۰۱۲۳۴۵۶۷۸۹'[Number(c)]!) : s);

// ── labels ────────────────────────────────────────────────────────────
export interface Names { alternatives: string[]; criteria: string[]; /** sub-criteria names per criterion (AHP) */ sub?: string[][] }

type T = (key: string) => string;
export const SUB = (n: number) => String(n).replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]!);

export function labelText(l: LabelRef, names: Names, t: T, lang: Lang): string {
  if (l.kind === 'alt') return names.alternatives[l.index] ?? toLocaleDigits(`A${l.index + 1}`, 'en');
  if (l.kind === 'crit') return names.criteria[l.index] ?? `C${l.index + 1}`;
  if (l.kind === 'var') return `x${SUB(l.index + 1)}`;
  if (l.kind === 'obj') return `f${SUB(l.index + 1)}`;
  if (l.kind === 'goal') return `G${SUB(l.index + 1)}`;
  const pair = /^pair\.(\d+)\.(\d+)$/.exec(l.key);
  if (pair) return toLocaleDigits(`(${pair[1]}, ${pair[2]})`, lang);
  const sub = /^sub\.(\d+)\.(\d+)$/.exec(l.key);
  if (sub) return names.sub?.[Number(sub[1])]?.[Number(sub[2])] || toLocaleDigits(`${Number(sub[2]) + 1}`, lang);
  const dm = /^dm\.(\d+)$/.exec(l.key);
  if (dm) return `${t('group.dm')} ${toLocaleDigits(String(Number(dm[1]) + 1), lang)}`;
  const pr = /^P(\d+)$/.exec(l.key);
  if (pr) return `P${SUB(Number(pr[1]))}`;
  const n = /^n\.(\d+)$/.exec(l.key);
  if (n) return toLocaleDigits(n[1]!, lang);
  return t(l.key);
}

const ALT_PARAMS = new Set(['best', 'row', 'k', 'l']);
const CRIT_PARAMS = new Set(['top', 'crit', 'criterion', 'col']);

/**
 * Turn raw engine params into display params: indices become names (xName) and 1-based numbers (xNo),
 * enum values become translated words, numbers are formatted for the current language.
 */
export function displayParams(params: Params | undefined, names: Names, t: T, lang: Lang, decimals: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(params ?? {})) {
    if (typeof v === 'number' && Number.isInteger(v) && ALT_PARAMS.has(k)) {
      out[`${k}Name`] = names.alternatives[v] ?? `A${v + 1}`;
      out[`${k}No`] = toLocaleDigits(String(v + 1), lang);
      out[k] = out[`${k}No`]!;
    } else if (typeof v === 'number' && Number.isInteger(v) && CRIT_PARAMS.has(k)) {
      out[`${k}Name`] = names.criteria[v] ?? `C${v + 1}`;
      out[`${k}No`] = toLocaleDigits(String(v + 1), lang);
      out[k] = out[`${k}No`]!;
    } else if (k === 'tied') out.tiedNames = String(v).split(',').map((i) => names.alternatives[Number(i)] ?? `A${Number(i) + 1}`).join(t('list.sep'));
    else if (k === 'kind') out.kindName = t(`normalization.${v}`);
    else if (k === 'direction') out.directionName = t(`direction.${v}`);
    else if (k === 'formula') out.formulaName = t(`linear.formula.${v}`);
    else if (k === 'sub' && typeof v === 'number') {
      const c = params?.criterion;
      out.subName = (typeof c === 'number' ? names.sub?.[c]?.[v] : undefined) || toLocaleDigits(String(v + 1), lang);
      out.subNo = toLocaleDigits(String(v + 1), lang);
    } else out[k] = typeof v === 'number' ? formatNumber(v, lang, decimals) : String(v);
  }
  return out;
}

/** True when `k` has a text in both languages. */
export const hasKey = (k: string): k is MessageKey => k in en && k in fa;
