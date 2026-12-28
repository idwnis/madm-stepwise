/** Engine params of MODM steps and issues made ready for display (solution view, reports and exports). */
import type { Issue, Params, Step } from '../../engine/core/types';
import type { Lang } from '../../i18n';
import { fsi, loc, ltr, NAME_PARAMS, pLabel } from './format';

/** String params holding engine-formatted numbers: shown with locale digits, `P3` as P₃. */
const NUMERIC_TEXT = new Set(['value', 'achievement', 'achievementA', 'achievementB', 'constant', 'scale', 'sum', 'x']);

/**
 * List params the engine writes as plain text (`name ≥ value; …`, `name* = value; …`, `w, …`), with the
 * separator the engine joins them with. Each item gets its own LTR isolate (a name inside it gets its own
 * first-strong isolate, so a Persian name keeps its order) and locale digits; Persian joins with ؛ / ،.
 */
const LIST_TEXT: Record<string, { sep: string; fa: string }> = { bounds: { sep: '; ', fa: '؛ ' }, ideals: { sep: '; ', fa: '؛ ' }, weights: { sep: ', ', fa: '، ' } };
function listItem(item: string, lang: Lang): string {
  const named = /^(.*?)(\*? (?:≤|≥|=) )(\S+)$/.exec(item);
  return ltr(named ? `${fsi(named[1]!)}${named[2]}${loc(named[3]!, lang)}` : loc(item, lang));
}

/**
 * Engine params made ready for display: ideal indices (0-based in the engine) become 1-based
 * and name the objective when it has no name; formatted numbers get locale digits; in Persian, names
 * (objective, variable, goal) get a first-strong isolate; list params (bounds, ideals, weights, order) are isolated item by item.
 */
export function modmParams(p: Params | undefined, lang: Lang): Params | undefined {
  if (!p) return p;
  const out: Params = { ...p };
  if (typeof p.index === 'number') {
    out.index = p.index + 1;
    if (!p.objective) out.objective = `f${p.index + 1}`;
  }
  for (const k of Object.keys(out)) {
    const v = out[k];
    // in RTL prose a name (Latin like f1, or Persian) gets its own first-strong isolate; `order` is names joined by ' > '
    if (lang === 'fa' && typeof v === 'string' && NAME_PARAMS.has(k)) out[k] = fsi(v);
    if (lang === 'fa' && typeof v === 'string' && k === 'order') out[k] = ltr(v.split(' > ').map(fsi).join(' > '));
    if (typeof v === 'string' && NUMERIC_TEXT.has(k)) out[k] = ltr(loc(v.replace(/\bP(\d+)\b/g, (_, d: string) => pLabel(Number(d))), lang));
    const list = LIST_TEXT[k];
    if (typeof v === 'string' && list) out[k] = v.split(list.sep).map((item) => listItem(item, lang)).join(lang === 'fa' ? list.fa : list.sep);
  }
  return out;
}
/** A step with its params (and its notes' and children's) ready for display. */
export const fixStep = (s: Step, lang: Lang): Step => ({
  ...s,
  explanation: { key: s.explanation.key, params: modmParams(s.explanation.params, lang) ?? {} },
  ...(s.notes ? { notes: s.notes.map((n) => ({ key: n.key, ...(n.params ? { params: modmParams(n.params, lang)! } : {}) })) } : {}),
  ...(s.children ? { children: s.children.map((c) => fixStep(c, lang)) } : {}),
});
/**
 * The problem's own notes (book errata of a sample) join the model step (step 1, where the model they
 * describe is shown) and the result step (so the result card and the report show them too). A step that
 * already has a note does not get it twice.
 */
export function withProblemNotes(steps: Step[], keys: readonly string[]): Step[] {
  if (!keys.length) return steps;
  return steps.map((s) => {
    if (s.id !== 'model' && s.id !== 'result') return s;
    const add = keys.filter((key) => !s.notes?.some((n) => n.key === key)).map((key) => ({ key }));
    return add.length ? { ...s, notes: [...(s.notes ?? []), ...add] } : s;
  });
}
export const fixIssue = (i: Issue, lang: Lang): Issue => ({ ...i, ...(i.params ? { params: modmParams(i.params, lang)! } : {}) });
