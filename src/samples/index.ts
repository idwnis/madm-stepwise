/**
 * Textbook examples as runnable pipelines for the preview page.
 * Data comes from src/engine/__fixtures__/textbook.ts (the same data the golden tests use).
 */
import type { Criterion, Direction, EngineOptions, Issue, Outcome, Step } from '../engine/core/types';
import type { Ranking } from '../engine/core/ranking';
import { ex1_1, ex1_4, ex1_6, ex1_8 } from '../engine/__fixtures__/textbook';
import { quantify } from '../engine/preprocess/qualitative';
import { vectorNormalize } from '../engine/preprocess/vector';
import { linearNormalize } from '../engine/preprocess/linear';
import { entropyWeights } from '../engine/weights/entropy';
import { saw } from '../engine/rank/saw';
import { topsis } from '../engine/rank/topsis';
import { electre } from '../engine/rank/electre';
import { ahpRank } from '../engine/rank/ahp';
import { compareRankings } from '../engine/rank/compare';
import type { Lang } from '../i18n';

export interface Section { titleKey: string; steps: Step[]; issues: Issue[]; failed?: boolean }
export interface SampleRun {
  sections: Section[];
  ranking?: { ranking: Ranking; scoreKey: string; better: 'higher' | 'lower' };
}

export interface ProblemView {
  criteria: { name: string; kind: Criterion['kind']; direction: Direction }[];
  alternatives: string[];
  raw: (number | string)[][];
}

export interface Sample {
  id: string;
  /** i18n key of the title, e.g. "Example 1-6 · TOPSIS" */
  titleKey: string;
  page: number;
  names: Record<Lang, { alternatives: string[]; criteria: string[] }>;
  problem: (lang: Lang) => ProblemView;
  run: (opts: EngineOptions) => SampleRun;
}

const mm = (x: readonly (readonly (number | string)[])[]) => x.map((r) => [...r]);
const num = (x: readonly (readonly number[])[]) => x.map((r) => [...r]);

function section<T>(titleKey: string, o: Outcome<T>): Section {
  return { titleKey, steps: o.steps, issues: o.issues, ...(o.ok ? {} : { failed: true }) };
}

function makeView(names: { alternatives: string[]; criteria: string[] }, kinds: Criterion['kind'][], dirs: Direction[], raw: (number | string)[][]): ProblemView {
  return { alternatives: names.alternatives, criteria: names.criteria.map((name, j) => ({ name, kind: kinds[j]!, direction: dirs[j]! })), raw };
}

// ── Example 1-1 … 1-4: jobs (conversion, normalization, entropy) ─────────────
const jobsNames = {
  fa: { alternatives: ['شغل ۱', 'شغل ۲', 'شغل ۳', 'شغل ۴'], criteria: ['درآمد', 'وجهه‌ی اجتماعی', 'سختی کار', 'مسافت', 'امنیت'] },
  en: { alternatives: ['Job 1', 'Job 2', 'Job 3', 'Job 4'], criteria: ['Income', 'Social prestige', 'Job difficulty', 'Distance', 'Security'] },
};
const jobsCriteria = ex1_1.criteria as unknown as Criterion[];

const jobs: Sample = {
  id: 'jobs',
  titleKey: 'sample.jobs',
  page: 6,
  names: jobsNames,
  problem: (lang) => makeView(jobsNames[lang], jobsCriteria.map((c) => c.kind), jobsCriteria.map((c) => c.direction), mm(ex1_1.raw)),
  run: (opts) => {
    const q = quantify({ criteria: jobsCriteria, raw: mm(ex1_1.raw) }, opts);
    const sections = [section('section.quantify', q)];
    if (!q.ok) return { sections };
    sections.push(section('section.vector', vectorNormalize({ matrix: q.value.matrix }, opts)));
    sections.push(section('section.linear', linearNormalize({ matrix: q.value.matrix, directions: q.value.directions }, opts)));
    sections.push(section('section.entropy', entropyWeights({ matrix: q.value.matrix, lambda: [...ex1_4.lambda] }, opts)));
    return { sections };
  },
};

// ── Example 1-5: computers (SAW with entropy weights) ─────────────────────────
const pcNames = {
  fa: { alternatives: ['سیستم ۱', 'سیستم ۲', 'سیستم ۳'], criteria: ['هزینه', 'عمر مفید', 'خدمات پس از فروش', 'کیفیت سخت‌افزار', 'کیفیت نرم‌افزار'] },
  en: { alternatives: ['System 1', 'System 2', 'System 3'], criteria: ['Cost', 'Useful life', 'After-sales service', 'Hardware quality', 'Software quality'] },
};
const pcCriteria: Criterion[] = [
  { id: 'C1', name: 'Cost', kind: 'quantitative', direction: 'negative' },
  { id: 'C2', name: 'Useful life', kind: 'quantitative', direction: 'positive' },
  { id: 'C3', name: 'After-sales', kind: 'qualitative', direction: 'positive' },
  { id: 'C4', name: 'Hardware', kind: 'qualitative', direction: 'positive' },
  { id: 'C5', name: 'Software', kind: 'qualitative', direction: 'positive' },
];
// Table 1-13 (T p.22)
const pcRaw = [[30, 20, 'M', 'VH', 'L'], [10, 30, 'H', 'M', 'H'], [20, 50, 'VH', 'L', 'VH']];

const computers: Sample = {
  id: 'computers',
  titleKey: 'sample.computers',
  page: 21,
  names: pcNames,
  problem: (lang) => makeView(pcNames[lang], pcCriteria.map((c) => c.kind), pcCriteria.map((c) => c.direction), mm(pcRaw)),
  run: (opts) => {
    const q = quantify({ criteria: pcCriteria, raw: mm(pcRaw) }, opts);
    const sections = [section('section.quantify', q)];
    if (!q.ok) return { sections };
    const e = entropyWeights({ matrix: q.value.matrix }, opts);
    sections.push(section('section.entropy', e));
    if (!e.ok) return { sections };
    const s = saw({ matrix: q.value.matrix, directions: q.value.directions, weights: e.value.w }, opts);
    sections.push(section('section.saw', s));
    return { sections, ...(s.ok ? { ranking: { ranking: s.value.ranking, scoreKey: 'saw.score', better: 'higher' as const } } : {}) };
  },
};

// ── Examples 1-6 / 1-7: cars (TOPSIS, ELECTRE, comparison) ───────────────────
const carNames = {
  fa: { alternatives: ['پراید', 'پیکان', 'پژو'], criteria: ['هزینه', 'سرعت', 'خدمات پس از فروش', 'ضمانت'] },
  en: { alternatives: ['Pride', 'Paykan', 'Peugeot'], criteria: ['Cost', 'Speed', 'After-sales service', 'Warranty'] },
};
const carDirs = ex1_6.directions as unknown as Direction[];
const carKinds: Criterion['kind'][] = ['quantitative', 'quantitative', 'quantitative', 'quantitative'];

function carRun(method: 'topsis' | 'electre' | 'compare') {
  return (opts: EngineOptions): SampleRun => {
    const matrix = num(ex1_6.matrix);
    const e = entropyWeights({ matrix }, opts);
    const sections = [section('section.entropy', e)];
    if (!e.ok) return { sections };
    const input = { matrix, directions: carDirs, weights: e.value.w };
    if (method === 'topsis') {
      const t = topsis(input, opts);
      sections.push(section('section.topsis', t));
      return { sections, ...(t.ok ? { ranking: { ranking: t.value.ranking, scoreKey: 'topsis.CL', better: 'higher' as const } } : {}) };
    }
    if (method === 'electre') {
      const x = electre(input, opts);
      sections.push(section('section.electre', x));
      return { sections, ...(x.ok ? { ranking: { ranking: x.value.ranking, scoreKey: 'electre.net', better: 'higher' as const } } : {}) };
    }
    const s = saw(input, opts), t = topsis(input, opts), x = electre(input, opts);
    sections.push(section('section.saw', s), section('section.topsis', t), section('section.electre', x));
    if (s.ok && t.ok && x.ok) {
      const c = compareRankings([{ method: 'saw', ranking: s.value.ranking }, { method: 'topsis', ranking: t.value.ranking }, { method: 'electre', ranking: x.value.ranking }]);
      sections.push({ titleKey: 'section.compare', steps: [c.step], issues: [] });
    }
    return { sections };
  };
}

const carSample = (id: string, titleKey: string, page: number, method: 'topsis' | 'electre' | 'compare'): Sample => ({
  id, titleKey, page, names: carNames,
  problem: (lang) => makeView(carNames[lang], carKinds, carDirs, num(ex1_6.matrix)),
  run: carRun(method),
});

// ── Example 1-8: buying a machine (AHP) ──────────────────────────────────────
const machineNames = {
  fa: { alternatives: ['روسیه (R)', 'آلمان (G)', 'انگلیس (E)'], criteria: ['ظرفیت', 'خدمات پس از فروش', 'قیمت', 'فرایند تولید'] },
  en: { alternatives: ['Russia (R)', 'Germany (G)', 'England (E)'], criteria: ['Capacity', 'After-sales service', 'Price', 'Production process'] },
};
const machine: Sample = {
  id: 'machine',
  titleKey: 'sample.machine',
  page: 45,
  names: machineNames,
  problem: (lang) => ({ alternatives: machineNames[lang].alternatives, criteria: machineNames[lang].criteria.map((name) => ({ name, kind: 'qualitative', direction: 'positive' })), raw: [] }),
  run: (opts) => {
    const o = ahpRank({
      criteria: { pairwise: num(ex1_8.criteria) },
      alternatives: [ex1_8.capacity, ex1_8.service, ex1_8.price, ex1_8.process].map((x) => ({ pairwise: num(x.matrix) })),
      method: 'approximate',
    }, opts);
    return { sections: [section('section.ahp', o)], ...(o.ok ? { ranking: { ranking: o.value.ranking, scoreKey: 'ahp.score', better: 'higher' as const } } : {}) };
  },
};

export const SAMPLES: Sample[] = [
  jobs,
  computers,
  carSample('cars-topsis', 'sample.carsTopsis', 26, 'topsis'),
  carSample('cars-electre', 'sample.carsElectre', 34, 'electre'),
  machine,
  carSample('cars-compare', 'sample.carsCompare', 73, 'compare'),
];
