/**
 * Textbook examples as loadable problems for the editor.
 * Data comes from src/engine/__fixtures__/textbook.ts (the same data the golden tests use).
 */
import { ex1_1, ex1_4, ex1_6, ex1_8 } from '../engine/__fixtures__/textbook';
import type { Direction } from '../engine/core/types';
import { identity, type MethodId, type Problem, type ProblemCriterion } from '../problem/model';
import type { Lang } from '../i18n';

export interface Sample {
  id: string;
  /** i18n key of the title, e.g. "Example 1-6 · TOPSIS" */
  titleKey: string;
  page: number;
  problem: (lang: Lang) => Problem;
}

type Names = Record<Lang, { alternatives: string[]; criteria: string[] }>;

function build(
  names: Names, lang: Lang,
  crit: readonly { kind: ProblemCriterion['kind']; direction: Direction }[],
  raw: readonly (readonly (number | string)[])[],
  patch: Partial<Omit<Problem, 'weights'>> & { weights?: Partial<Problem['weights']> },
): Problem {
  const n = crit.length;
  const { weights, ...rest } = patch;
  return {
    version: 1,
    alternatives: [...names[lang].alternatives],
    criteria: crit.map((c, j) => ({ name: names[lang].criteria[j]!, kind: c.kind, direction: c.direction, unit: '' })),
    values: raw.length ? raw.map((r) => r.map((v) => String(v))) : names[lang].alternatives.map(() => Array<string>(n).fill('')),
    weights: { kind: 'entropy', direct: Array<string>(n).fill(''), useLambda: false, lambda: Array<string>(n).fill(''), pairwise: identity(n), ahpMethod: 'approximate', preferences: [], experts: [], expertWeights: [], ...weights },
    methods: [],
    normalization: 'textbook',
    negativeFormula: 'auto',
    altPairwise: Array<null>(n).fill(null),
    ahpRevised: false,
    ...rest,
  };
}

const copy = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);

// ── Examples 1-1 … 1-4: jobs (conversion, normalization, entropy) ─────────────
const jobsNames: Names = {
  fa: { alternatives: ['شغل ۱', 'شغل ۲', 'شغل ۳', 'شغل ۴'], criteria: ['درآمد', 'وجهه‌ی اجتماعی', 'سختی کار', 'مسافت', 'امنیت'] },
  en: { alternatives: ['Job 1', 'Job 2', 'Job 3', 'Job 4'], criteria: ['Income', 'Social prestige', 'Job difficulty', 'Distance', 'Security'] },
};

// ── Example 1-5: computers (SAW with entropy weights), Table 1-13 (T p.22) ───
const pcNames: Names = {
  fa: { alternatives: ['سیستم ۱', 'سیستم ۲', 'سیستم ۳'], criteria: ['هزینه', 'عمر مفید', 'خدمات پس از فروش', 'کیفیت سخت‌افزار', 'کیفیت نرم‌افزار'] },
  en: { alternatives: ['System 1', 'System 2', 'System 3'], criteria: ['Cost', 'Useful life', 'After-sales service', 'Hardware quality', 'Software quality'] },
};
const pcCrit = [
  { kind: 'quantitative', direction: 'negative' },
  { kind: 'quantitative', direction: 'positive' },
  { kind: 'qualitative', direction: 'positive' },
  { kind: 'qualitative', direction: 'positive' },
  { kind: 'qualitative', direction: 'positive' },
] as const;
const pcRaw = [[30, 20, 'M', 'VH', 'L'], [10, 30, 'H', 'M', 'H'], [20, 50, 'VH', 'L', 'VH']];

// ── Examples 1-6 / 1-7: cars ──────────────────────────────────────────────
const carNames: Names = {
  fa: { alternatives: ['پراید', 'پیکان', 'پژو'], criteria: ['هزینه', 'سرعت', 'خدمات پس از فروش', 'ضمانت'] },
  en: { alternatives: ['Pride', 'Paykan', 'Peugeot'], criteria: ['Cost', 'Speed', 'After-sales service', 'Warranty'] },
};
const carCrit = (ex1_6.directions as readonly Direction[]).map((direction) => ({ kind: 'quantitative' as const, direction }));
const cars = (id: string, titleKey: string, page: number, methods: MethodId[]): Sample => ({
  id, titleKey, page, problem: (lang) => build(carNames, lang, carCrit, ex1_6.matrix, { methods }),
});

// ── Example 1-8: buying a machine (AHP) ──────────────────────────────────────
const machineNames: Names = {
  fa: { alternatives: ['روسیه (R)', 'آلمان (G)', 'انگلیس (E)'], criteria: ['ظرفیت', 'خدمات پس از فروش', 'قیمت', 'فرایند تولید'] },
  en: { alternatives: ['Russia (R)', 'Germany (G)', 'England (E)'], criteria: ['Capacity', 'After-sales service', 'Price', 'Production process'] },
};

export const SAMPLES: Sample[] = [
  {
    id: 'jobs', titleKey: 'sample.jobs', page: 6,
    problem: (lang) => build(jobsNames, lang, ex1_1.criteria, ex1_1.raw, {
      normalization: 'linear',
      weights: { kind: 'entropy', useLambda: true, lambda: ex1_4.lambda.map(String) },
    }),
  },
  { id: 'computers', titleKey: 'sample.computers', page: 21, problem: (lang) => build(pcNames, lang, [...pcCrit], pcRaw, { methods: ['saw'] }) },
  cars('cars-topsis', 'sample.carsTopsis', 26, ['topsis']),
  cars('cars-electre', 'sample.carsElectre', 34, ['electre']),
  {
    id: 'machine', titleKey: 'sample.machine', page: 45,
    problem: (lang) => build(machineNames, lang, Array.from({ length: 4 }, () => ({ kind: 'qualitative' as const, direction: 'positive' as const })), [], {
      methods: ['ahp'],
      weights: { kind: 'ahp', pairwise: copy(ex1_8.criteria) },
      altPairwise: [ex1_8.capacity, ex1_8.service, ex1_8.price, ex1_8.process].map((x) => copy(x.matrix)),
    }),
  },
  cars('cars-compare', 'sample.carsCompare', 73, ['saw', 'topsis', 'electre']),
];
