/**
 * The editable problem: what the student types in. Kept as plain data (strings for typed cells)
 * so half-typed input survives; `run.ts` parses and validates it before calling the engine.
 */
import { z } from 'zod';

export const METHODS = ['saw', 'topsis', 'electre', 'ahp', 'anp'] as const;
export type MethodId = (typeof METHODS)[number];
export const WEIGHT_KINDS = ['direct', 'entropy', 'ahp', 'leastSquares', 'linmap'] as const;
export type WeightKind = (typeof WEIGHT_KINDS)[number];
export const NORMALIZATIONS = ['textbook', 'vector', 'linear', 'minmax', 'none'] as const;
export type NormalizationChoice = (typeof NORMALIZATIONS)[number];
export const NEGATIVE_FORMULAS = ['auto', 'minOverA', 'oneMinusAOverMax'] as const;
export const SCALE_LABELS = ['VL', 'VL_L', 'L', 'L_M', 'M', 'M_H', 'H', 'H_VH', 'VH'] as const;

const direction = z.enum(['positive', 'negative']);
const scoreRange = z.object({ min: z.number().min(0), max: z.number() }).refine((r) => r.min < r.max);
const pairwise = z.array(z.array(z.number().positive()));

export const problemSchema = z.object({
  version: z.literal(1),
  alternatives: z.array(z.string()),
  criteria: z.array(z.object({
    name: z.string(),
    kind: z.enum(['quantitative', 'qualitative']),
    direction,
    unit: z.string(),
    /** qualitative only: scores are typed as numbers on this range; absent = the book's scale, chosen in words */
    range: scoreRange.optional(),
  })),
  /** values[i][j]: typed text for a quantitative cell, a scale label (VL … VH) or, on a range, the typed score for a qualitative one, '' = empty */
  values: z.array(z.array(z.string())),
  weights: z.object({
    kind: z.enum(WEIGHT_KINDS),
    direct: z.array(z.string()),
    useLambda: z.boolean(),
    lambda: z.array(z.string()),
    /** criteria pairwise matrix (AHP and least squares) */
    pairwise,
    ahpMethod: z.enum(['approximate', 'eigenvector']),
    /** LINMAP preferences [k, l]: A_k is preferred to A_l */
    preferences: z.array(z.tuple([z.number().int(), z.number().int()])),
    /** group AHP: matrices of decision makers 2…K (decision maker 1 is `pairwise`) */
    experts: z.array(pairwise).default([]),
    /** importance of each decision maker (1…K), as typed */
    expertWeights: z.array(z.string()).default([]),
  }),
  methods: z.array(z.enum(METHODS)),
  normalization: z.enum(NORMALIZATIONS),
  negativeFormula: z.enum(NEGATIVE_FORMULAS),
  /** AHP ranking: per criterion, a pairwise matrix of the alternatives, or null = use the decision-matrix values */
  altPairwise: z.array(pairwise.nullable()),
  /** revised AHP (Belton & Gear): local weights divided by the column maximum */
  ahpRevised: z.boolean().default(false),
  /**
   * AHP ranking: per criterion, optional sub-criteria (T Ex 1-9). Each has a name, a directly given
   * importance and a pairwise matrix of the alternatives. Missing entries mean "no sub-criteria".
   */
  altSub: z.array(z.object({ names: z.array(z.string()), weights: z.array(z.string()), pairwise: z.array(pairwise) }).nullable()).default([]),
  /** ANP: per alternative, a pairwise matrix of the criteria with respect to it, or null = shares of the row values */
  anpPairwise: z.array(pairwise.nullable()).default([]),
});

export type Problem = z.infer<typeof problemSchema>;
export type ProblemCriterion = Problem['criteria'][number];
export type SubCriteria = NonNullable<Problem['altSub'][number]>;

/** Sub-criteria of criterion j, or null. */
export const subOf = (p: Problem, j: number): SubCriteria | null => p.altSub[j] ?? null;
/** ANP comparison of the criteria with respect to alternative i, or null. */
export const anpOf = (p: Problem, i: number): number[][] | null => p.anpPairwise[i] ?? null;
const anps = (p: Problem) => p.alternatives.map((_, i) => anpOf(p, i));
export { anps };
/** altSub padded to one entry per criterion. */
export const subs = (p: Problem): (SubCriteria | null)[] => p.criteria.map((_, j) => subOf(p, j));

export const identity = (n: number) => Array.from({ length: n }, () => Array<number>(n).fill(1));

/** A small empty problem: 3 alternatives × 3 quantitative criteria. */
export function blankProblem(names: { alt: (i: number) => string; crit: (j: number) => string }): Problem {
  const m = 3, n = 3;
  return {
    version: 1,
    alternatives: Array.from({ length: m }, (_, i) => names.alt(i)),
    criteria: Array.from({ length: n }, (_, j) => ({ name: names.crit(j), kind: 'quantitative', direction: 'positive', unit: '' })),
    values: Array.from({ length: m }, () => Array<string>(n).fill('')),
    weights: { kind: 'entropy', direct: Array<string>(n).fill(''), useLambda: false, lambda: Array<string>(n).fill(''), pairwise: identity(n), ahpMethod: 'approximate', preferences: [], experts: [], expertWeights: [] },
    methods: ['saw', 'topsis'],
    normalization: 'textbook',
    negativeFormula: 'auto',
    altPairwise: Array<null>(n).fill(null),
    ahpRevised: false,
    altSub: [],
    anpPairwise: [],
  };
}

/** Accepts Latin, Persian and Arabic digits, "٫" or "." as decimal point, and simple fractions "1/3". */
export function parseNumber(text: string): number | null {
  const s = text.trim()
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[٫,]/g, '.')
    .replace(/[−–]/g, '-');
  if (s === '') return null;
  const frac = /^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(s);
  if (frac) {
    const d = Number(frac[2]);
    return d === 0 ? null : Number(frac[1]) / d;
  }
  if (!/^-?(\d+\.?\d*|\.\d+)(e-?\d+)?$/i.test(s)) return null;
  const x = Number(s);
  return Number.isFinite(x) ? x : null;
}

/** Saaty scale values offered by the pairwise editor: 9 … 2, 1, 1/2 … 1/9. */
export const SAATY_VALUES = [9, 8, 7, 6, 5, 4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8, 1 / 9];
export const saatyText = (x: number) => (x >= 1 ? String(Math.round(x)) : `1/${Math.round(1 / x)}`);
