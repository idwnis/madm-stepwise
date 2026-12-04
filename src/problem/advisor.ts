/**
 * Which method fits the problem? A few questions, and rules drawn from Chapter 1 of the book:
 * - judgments given as pairwise comparisons → AHP (T §1-8-4);
 * - criteria whose importance depends on the alternatives (feedback) → ANP (T §1-8-7);
 * - measured data where a strength may make up for a weakness → SAW (T §1-8-1) and TOPSIS (T §1-8-2);
 * - a large weakness must not be bought back by strengths elsewhere → ELECTRE (T §1-8-3), whose
 *   discordance index holds such alternatives back;
 * - two or more methods → their rankings are compared and merged (T §1-9, §1-10).
 */
import type { MethodId, Problem, WeightKind } from './model';

export type Source = 'data' | 'judgment';
export type Compensation = 'full' | 'none';
export type Dependence = 'no' | 'yes';
export type WeightSource = 'known' | 'compare' | 'data' | 'preferences';

export interface Answers { source: Source; compensation: Compensation; dependence: Dependence; weights: WeightSource }

export interface Advice {
  methods: MethodId[];
  /** i18n keys, one per method, in the same order */
  reasons: string[];
  weights: WeightKind;
  weightReason: string;
  /** a remark when the answers pull in different directions */
  notes: string[];
}

/** Answers read from the problem as it stands, as a starting point. */
export function guessAnswers(p: Problem): Answers {
  const judgment = p.altPairwise.some(Boolean) || p.altSub.some(Boolean) || (p.methods.length > 0 && p.methods.every((m) => m === 'ahp' || m === 'anp'));
  const weights: WeightSource = p.weights.kind === 'direct' ? 'known' : p.weights.kind === 'ahp' || p.weights.kind === 'leastSquares' ? 'compare' : p.weights.kind === 'linmap' ? 'preferences' : 'data';
  return {
    source: judgment ? 'judgment' : 'data',
    compensation: p.methods.includes('electre') && !p.methods.includes('saw') ? 'none' : 'full',
    dependence: p.methods.includes('anp') ? 'yes' : 'no',
    weights,
  };
}

export function advise(a: Answers): Advice {
  const methods: MethodId[] = [];
  const reasons: string[] = [];
  const notes: string[] = [];
  const add = (m: MethodId, reason: string) => { if (!methods.includes(m)) { methods.push(m); reasons.push(reason); } };

  if (a.dependence === 'yes') {
    add('anp', 'advisor.why.anp');
    add('ahp', 'advisor.why.ahpVsAnp');
  } else if (a.source === 'judgment') {
    add('ahp', 'advisor.why.ahp');
  }
  if (a.source === 'data' && a.dependence === 'no') {
    if (a.compensation === 'full') {
      add('saw', 'advisor.why.saw');
      add('topsis', 'advisor.why.topsis');
    } else {
      add('electre', 'advisor.why.electre');
      add('topsis', 'advisor.why.topsisCheck');
    }
  }
  if (a.source === 'judgment' && a.compensation === 'none') notes.push('advisor.note.ahpCompensates');
  if (methods.length >= 2) notes.push('advisor.note.merge');

  // weights: what the student has
  let weights: WeightKind;
  let weightReason: string;
  switch (a.weights) {
    case 'known': weights = 'direct'; weightReason = 'advisor.why.w.direct'; break;
    case 'compare': weights = 'ahp'; weightReason = 'advisor.why.w.ahp'; break;
    case 'preferences': weights = 'linmap'; weightReason = 'advisor.why.w.linmap'; break;
    default: weights = 'entropy'; weightReason = 'advisor.why.w.entropy';
  }
  if (a.weights === 'data' && a.source === 'judgment' && a.dependence === 'no') notes.push('advisor.note.entropyNeedsData');
  return { methods, reasons, weights, weightReason, notes };
}

/** The problem with the advice applied (methods in the app's usual order, the weighting method switched). */
export function applyAdvice(p: Problem, advice: Advice, order: readonly MethodId[]): Problem {
  return { ...p, methods: order.filter((m) => advice.methods.includes(m)), weights: { ...p.weights, kind: advice.weights } };
}
