/**
 * Chapter 2 textbook examples as loadable MODM problems. The data comes from
 * src/engine/modm/__fixtures__/ch2.ts (the same data the engine tests use); this file
 * adds the editor's text form, localised names and the book's page numbers.
 */
import {
  ex2_1a, ex2_1b, ex2_2, ex2_3, ex2_4, ex2_5, ex2_9, ex2_10, ex2_11, ex2_12, ex2_13, type Ch2Fixture,
} from '../engine/modm/__fixtures__/ch2';
import type { Q } from '../engine/modm/rational';
import type { ModmModel } from '../engine/modm/types';
import type { ModmProblem } from '../problem/modm/model';
import type { Lang } from '../i18n';

export interface ModmSample {
  id: string;
  /** i18n key of the title; `${titleKey}.topic` is the method line */
  titleKey: string;
  page: number;
  problem: (lang: Lang) => ModmProblem;
}

/** A rational as the editor's cell text: an integer, an exact decimal when it has one, else "a/b". */
export function cellText(x: Q): string {
  const neg = x.n < 0n;
  const n = neg ? -x.n : x.n;
  const sgn = neg ? '-' : '';
  if (x.d === 1n) return sgn + n;
  let d = x.d, k = 0;
  while (d % 10n === 0n) { d /= 10n; k++; }
  let twos = 0, fives = 0;
  while (d % 2n === 0n) { d /= 2n; twos++; }
  while (d % 5n === 0n) { d /= 5n; fives++; }
  if (d !== 1n) return `${sgn}${n}/${x.d}`;
  const digits = k + Math.max(twos, fives);
  const scaled = (n * 10n ** BigInt(digits)) / x.d;
  const s = scaled.toString().padStart(digits + 1, '0');
  return `${sgn}${s.slice(0, s.length - digits)}.${s.slice(s.length - digits)}`;
}

export interface Names { variables?: string[]; objectives?: string[]; goals?: string[] }

/** A textbook ModmModel as the editor's ModmProblem. */
export function problemOf(m: ModmModel, method: ModmProblem['method'], names: Names = {}, notes: string[] = []): ModmProblem {
  return {
    kind: 'modm',
    version: 1,
    variables: m.varNames.map((name, j) => ({ name: names.variables?.[j] ?? name, integer: m.integer[j] ?? false })),
    objectives: m.objectives.map((o, i) => ({ name: names.objectives?.[i] ?? o.name, sense: o.sense, coeffs: o.coeffs.map(cellText) })),
    system: m.system.map((r) => ({ coeffs: r.coeffs.map(cellText), rel: r.rel, rhs: cellText(r.rhs) })),
    goals: m.goals.map((g, i) => ({
      name: names.goals?.[i] ?? g.name, coeffs: g.coeffs.map(cellText), rel: g.rel, target: cellText(g.target),
      unwantedMinus: g.unwanted.minus, unwantedPlus: g.unwanted.plus, priority: g.priority,
      weightMinus: cellText(g.weightMinus), weightPlus: cellText(g.weightPlus),
    })),
    method,
    artificial: 'bigM',
    ...(notes.length ? { notes } : {}),
  };
}

/** The method the app selects: the book's, or (concept examples) a plain weighting that shows the graph. */
function methodOf(f: Ch2Fixture): ModmProblem['method'] {
  const m = f.method;
  if (!m) return { id: 'weighting', weights: f.model.objectives.map(() => '1'), normalize: false };
  switch (m.id) {
    case 'epsConstraint': return { id: 'epsConstraint', keep: m.keep, bounds: m.bounds.map((b) => ({ objective: b.objective, rel: b.rel, value: cellText(b.value) })) };
    case 'weighting': return { id: 'weighting', weights: m.weights.map(cellText), normalize: m.normalize };
    default: return m;
  }
}

type Loc = Record<Lang, Names>;
function sample(id: string, page: number, f: Ch2Fixture, names: Loc): ModmSample {
  const notes = [...(f.erratum ? [f.erratum] : []), ...(f.notes ?? [])];
  return {
    id,
    titleKey: `modm.sample.${id}`,
    page,
    problem: (lang) => problemOf(f.model, methodOf(f), names[lang], notes),
  };
}

const fa = (variables: string[], objectives: string[] = [], goals: string[] = []): Names => ({ variables, objectives, goals });
const same = (n: Names): Loc => ({ fa: n, en: n });
const concept: Loc = same({ objectives: ['f1', 'f2'] });

export const MODM_SAMPLES: ModmSample[] = [
  sample('ex2-1a', 93, ex2_1a, concept),
  sample('ex2-1b', 93, ex2_1b, concept),
  sample('ex2-2', 96, ex2_2, { fa: fa(['x1', 'x2'], ['سود', 'اشتغال']), en: fa(['x1', 'x2'], ['Profit', 'Jobs']) }),
  sample('ex2-3', 98, ex2_3, {
    fa: fa(['اسباب‌بازی A', 'اسباب‌بازی B'], ['سود', 'تعداد A']),
    en: fa(['Toy A', 'Toy B'], ['Profit', 'Units of A']),
  }),
  sample('ex2-4', 101, ex2_4, { fa: fa(['x1', 'x2'], ['ریسک', 'سود']), en: fa(['x1', 'x2'], ['Risk', 'Profit']) }),
  sample('ex2-5', 104, ex2_5, {
    fa: fa(['اسباب‌بازی A', 'اسباب‌بازی B'], ['سود', 'تعداد A']),
    en: fa(['Toy A', 'Toy B'], ['Profit', 'Units of A']),
  }),
  sample('ex2-9', 118, ex2_9, {
    fa: fa(['تلویزیون', 'مجله'], [], ['بودجه', 'مواجهه', 'تأثیر', 'حداقل تلویزیون', 'حداقل مجله']),
    en: fa(['TV', 'Magazine'], [], ['Budget', 'Exposure', 'Influence', 'Min TV', 'Min magazine']),
  }),
  sample('ex2-10', 120, ex2_10, {
    fa: fa(['بسکتبال', 'فوتبال', 'تنیس', 'استخر'], [], ['بودجه', 'ظرفیت', 'نگهداری ۱', 'نگهداری ۲', 'حداقل بسکتبال', 'حداقل فوتبال', 'حداقل تنیس', 'حداقل استخر']),
    en: fa(['Basketball', 'Football', 'Tennis', 'Pool'], [], ['Budget', 'Capacity', 'Upkeep 1', 'Upkeep 2', 'Min basketball', 'Min football', 'Min tennis', 'Min pool']),
  }),
  sample('ex2-11', 123, ex2_11, {
    fa: fa(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], [], ['حداقل B', 'حداکثر B', 'حداقل J', 'حداکثر J', 'نسبت ۱', 'نسبت ۲', 'نسبت ۳', 'پرخطر', 'کم‌خطر', 'بازده', 'کل سرمایه']),
    en: fa(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'], [], ['Min B', 'Max B', 'Min J', 'Max J', 'Ratio 1', 'Ratio 2', 'Ratio 3', 'High risk', 'Low risk', 'Return', 'Total invested']),
  }),
  sample('ex2-12', 126, ex2_12, {
    fa: fa(['x1', 'x2'], [], ['سود', 'تقاضای ۱', 'بودجه', 'تقاضای ۲']),
    en: fa(['x1', 'x2'], [], ['Profit', 'Demand 1', 'Budget', 'Demand 2']),
  }),
  sample('ex2-13', 130, ex2_13, {
    fa: fa(['x1', 'x2'], [], ['سود', 'تقاضای ۱', 'بودجه', 'تقاضای ۲', 'برابری']),
    en: fa(['x1', 'x2'], [], ['Profit', 'Demand 1', 'Budget', 'Demand 2', 'Equal']),
  }),
];
