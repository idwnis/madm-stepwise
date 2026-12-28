/** Small display helpers shared by the MODM solution views. */
import { formatQ, type Q } from '../../engine/modm/rational';
import { formatBM, type BM } from '../../engine/modm/bigm';
import { SUB, toLocaleDigits, type Lang } from '../../i18n';

const SUP: Record<string, string> = { '-': '⁻', '+': '⁺' };

/**
 * An engine column / variable name in display form: `x1` → x₁, `d_1^-` → d₁⁻, `d_{10}^+` → d₁₀⁺.
 * Other names (typed by the user) are kept as they are.
 */
export function colLabel(name: string): string {
  const d = /^([a-zA-Z]+)_\{?(\d+)\}?\^([-+])$/.exec(name);
  if (d) return `${d[1]}${SUB(Number(d[2]))}${SUP[d[3]!]}`;
  const s = /^([a-zA-Z]+)(\d+)$/.exec(name);
  if (s) return `${s[1]}${SUB(Number(s[2]))}`;
  return name;
}

/** Priority label P₀, P₁, … */
export const pLabel = (k: number) => `P${SUB(k)}`;

/** Digits and the decimal point of a formatted number in the current language (tables and prose). */
export const loc = (s: string, lang: Lang) => {
  const t = s.replace(/-/g, '−');
  return lang === 'fa' ? toLocaleDigits(t.replace(/(\d)\.(\d)/g, '$1٫$2'), lang) : t;
};

/** Wraps a formula-like run (numbers, signs, x₁, d₁⁻) in a left-to-right isolate, so RTL prose keeps its order. */
export const ltr = (s: string) => `\u2066${s}\u2069`;

/** Wraps a name in a first-strong isolate: a Persian name reads right-to-left, a Latin one left-to-right, and neither reorders the prose around it. */
export const fsi = (s: string) => `\u2068${s}\u2069`;

/** name = value or name ≤ value: «تلویزیون = ۹» is read from the right, x₁ = 9 from the left. */
export const relation = (name: string, sign: string, value: string) => `${/[\u0621-\u06d3]/.test(name) ? '\u2067' : '\u2066'}${fsi(name)} ${sign} ${ltr(value)}\u2069`;

/** Message params that hold a name (of an objective, a variable or a goal) and are isolated with `fsi` in prose. */
export const NAME_PARAMS = new Set(['objective', 'variable', 'goal']);

export const qText = (x: Q, decimals: number, lang: Lang) => loc(formatQ(x, decimals), lang);
export const bmText = (x: BM, decimals: number, lang: Lang) => loc(formatBM(x, decimals), lang);

/** A float as a short decimal for prose: at most `decimals` places, no trailing zeros, locale digits. */
export function decText(x: number, decimals: number, lang: Lang): string {
  const v = Number(x.toFixed(decimals));
  return new Intl.NumberFormat(lang === 'fa' ? 'fa-IR' : 'en-US', { maximumFractionDigits: decimals }).format(Object.is(v, -0) ? 0 : v).replace(/^-/, '−');
}

/** A vector written as a formula: Latin digits, "(5, −1)". */
export function vecFormula(v: number[], decimals: number): string {
  return `(${v.map((x) => String(Number(x.toFixed(decimals)))).join(', ').replace(/-/g, '−')})`;
}
