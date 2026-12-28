/**
 * Textbook examples as loadable problems for the editor.
 * Data comes from src/engine/__fixtures__/textbook.ts (the same data the golden tests use).
 */
import { ex1_1, ex1_4, ex1_6, ex1_8, ex1_9, ex1_12 } from '../engine/__fixtures__/textbook';
import type { Direction } from '../engine/core/types';
import { identity, type MethodId, type Problem, type ProblemCriterion } from '../problem/model';
import type { Lang } from '../i18n';

export interface Sample {
  id: string;
  /** i18n key of the title, e.g. "Example 1-6 · TOPSIS" */
  titleKey: string;
  /** page in the textbook; absent for a problem that is not from the book */
  page?: number;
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
    altSub: [],
    anpPairwise: [],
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

// ── Example 1-9: choosing a city (hierarchical AHP) ─────────────────────────────
const cityNames: Names & Record<Lang, { sub: [string[], string[]] }> = {
  fa: { alternatives: ['شهر الف', 'شهر ب', 'شهر ج', 'شهر د'], criteria: ['مسافت تا شهر وطن', 'هزینه‌ی زندگی', 'آموزش', 'آب و هوا', 'کیفیت زندگی'], sub: [['دبیرستان', 'دانشگاه'], ['حمل و نقل شهری', 'امکانات تفریحی، ورزشی و هنری']] },
  en: { alternatives: ['City A', 'City B', 'City C', 'City D'], criteria: ['Distance to home town', 'Cost of living', 'Education', 'Climate', 'Quality of life'], sub: [['High school', 'University'], ['Urban transport', 'Recreation, sport and arts']] },
};

// ── Problem 26 (T p.82): buying a house, practice problem with given weights ─────────
const houseNames: Names = {
  fa: { alternatives: ['خانه‌ی A1', 'خانه‌ی A2', 'خانه‌ی A3'], criteria: ['قیمت (میلیون تومان)', 'مساحت (متر مربع)', 'کیفیت ساخت', 'مسافت تا محل کار (کیلومتر)', 'موقعیت'] },
  en: { alternatives: ['House A1', 'House A2', 'House A3'], criteria: ['Price (million toman)', 'Area (m²)', 'Build quality', 'Distance to work (km)', 'Location'] },
};

// ── Examples 1-12 / 1-13: two goods, AHP vs ANP ────────────────────────────
const goodsNames: Names = {
  fa: { alternatives: ['کالای A', 'کالای B'], criteria: ['هزینه‌ی خرید', 'هزینه‌ی حمل'] },
  en: { alternatives: ['Goods A', 'Goods B'], criteria: ['Purchase cost', 'Transport cost'] },
};

// ── Choosing a company to invest in: a class exercise (not from the book) ───────────────────
// Reputation is worded excellent / good / average / weak in the exercise: VH / H / M / L on the book's scale.
const companyNames: Names = {
  fa: { alternatives: ['شرکت آریا', 'شرکت پارس', 'شرکت سپهر', 'شرکت نوین', 'شرکت توسعه'], criteria: ['اعتبار و شهرت شرکت', 'ریسک مدیریتی', 'نرخ بازده سرمایه‌گذاری', 'سرمایه‌گذاری موردنیاز', 'رشد سالانه‌ی فروش', 'دوره‌ی بازگشت سرمایه'] },
  en: { alternatives: ['Aria', 'Pars', 'Sepehr', 'Novin', 'Tose’e'], criteria: ['Reputation', 'Management risk', 'Return on investment', 'Investment needed', 'Annual sales growth', 'Payback period'] },
};
const companyUnits: Record<Lang, string[]> = {
  fa: ['', '', 'درصد', 'میلیارد تومان', 'درصد', 'سال'],
  en: ['', '', '%', 'billion toman', '%', 'years'],
};
const companyCrit = [
  { kind: 'qualitative', direction: 'positive' },
  { kind: 'qualitative', direction: 'negative' },
  { kind: 'quantitative', direction: 'positive' },
  { kind: 'quantitative', direction: 'negative' },
  { kind: 'quantitative', direction: 'positive' },
  { kind: 'quantitative', direction: 'negative' },
] as const;
const companyRaw = [
  ['VH', 'L', 28, 120, 18, 3],
  ['H', 'M', 24, 90, 15, 4],
  ['M', 'H', 32, 150, 22, 2],
  ['VH', 'L', 26, 100, 20, 3.5],
  ['L', 'M', 35, 180, 25, 2.5],
];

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
  {
    id: 'city', titleKey: 'sample.city', page: 52,
    problem: (lang) => build(cityNames, lang,
      [{ kind: 'quantitative', direction: 'negative' }, { kind: 'quantitative', direction: 'negative' }, ...Array.from({ length: 3 }, () => ({ kind: 'quantitative' as const, direction: 'positive' as const }))],
      ex1_9.distanceKm.map((d, i) => [d, ex1_9.costPercent[i]!, '', '', '']),
      {
        methods: ['ahp'],
        weights: { kind: 'ahp', pairwise: copy(ex1_9.mainCriteria.matrix) },
        altPairwise: [null, null, null, copy(ex1_9.climate.matrix), null],
        altSub: [null, null,
          { names: [...cityNames[lang].sub[0]], weights: ex1_9.education.weights.map(String), pairwise: [copy(ex1_9.highSchool.matrix), copy(ex1_9.university.matrix)] },
          null,
          { names: [...cityNames[lang].sub[1]], weights: ex1_9.quality.weights.map(String), pairwise: [copy(ex1_9.transport.matrix), copy(ex1_9.facilities.matrix)] }],
      }),
  },
  {
    id: 'house', titleKey: 'sample.house', page: 82,
    problem: (lang) => build(houseNames, lang,
      [{ kind: 'quantitative', direction: 'negative' }, { kind: 'quantitative', direction: 'positive' }, { kind: 'qualitative', direction: 'positive' }, { kind: 'quantitative', direction: 'negative' }, { kind: 'qualitative', direction: 'positive' }],
      [[100, 90, 'VH', 25, 'H'], [120, 80, 'H', 30, 'VH'], [115, 100, 'M', 20, 'H']],
      { methods: ['saw', 'topsis', 'electre'], weights: { kind: 'direct', direct: ['0.2', '0.2', '0.3', '0.1', '0.2'] } }),
  },
  {
    id: 'goods', titleKey: 'sample.goods', page: 65,
    problem: (lang) => build(goodsNames, lang, [{ kind: 'quantitative', direction: 'negative' }, { kind: 'quantitative', direction: 'negative' }],
      ex1_12.costs, { methods: ['ahp', 'anp'], weights: { kind: 'ahp', pairwise: [[1, 1], [1, 1]] } }),
  },
  cars('cars-compare', 'sample.carsCompare', 73, ['saw', 'topsis', 'electre']),
  {
    id: 'company', titleKey: 'sample.company',
    problem: (lang) => {
      const p = build(companyNames, lang, companyCrit, companyRaw, { methods: ['saw', 'topsis', 'electre'] });
      return { ...p, criteria: p.criteria.map((c, j) => ({ ...c, unit: companyUnits[lang][j]! })) };
    },
  },
];
