import type { Direction, EngineOptions, Matrix, Outcome, Step } from '../core/types';
import { fail, succeed } from '../core/outcome';
import { vectorNormalize } from './vector';
import { linearNormalize, type NegativeFormula } from './linear';
import { minMaxNormalize } from './minmax';

export type NormalizationKind = 'vector' | 'linear' | 'minmax' | 'none';

export interface NormalizeValue {
  kind: NormalizationKind;
  normalized: Matrix;
  /**
   * Linear and min–max already turn every criterion into "larger is better", so afterwards all
   * directions are positive. Vector normalization (and 'none') keep the original directions;
   * the ranking method must then treat negative criteria itself (T p.24–25, 31).
   */
  effectiveDirections: Direction[];
}

/** Dispatch to one of the book's normalizations so ranking methods can mix them freely (PLAN Q9). */
export function normalize(
  input: { matrix: Matrix; directions: Direction[]; kind: NormalizationKind; negativeFormula?: NegativeFormula | 'auto' },
  opts: EngineOptions,
): Outcome<NormalizeValue> {
  const { matrix, directions, kind } = input;
  const allPositive = directions.map(() => 'positive' as const);
  switch (kind) {
    case 'vector': {
      const o = vectorNormalize({ matrix }, opts);
      return o.ok ? succeed({ kind, normalized: o.value.normalized, effectiveDirections: [...directions] }, o.steps, o.issues) : fail(o.issues);
    }
    case 'linear': {
      const o = linearNormalize({ matrix, directions, ...(input.negativeFormula ? { negativeFormula: input.negativeFormula } : {}) }, opts);
      return o.ok ? succeed({ kind, normalized: o.value.normalized, effectiveDirections: allPositive }, o.steps, o.issues) : fail(o.issues);
    }
    case 'minmax': {
      const o = minMaxNormalize({ matrix, directions }, opts);
      return o.ok ? succeed({ kind, normalized: o.value.normalized, effectiveDirections: allPositive }, o.steps, o.issues) : fail(o.issues);
    }
    case 'none': {
      const step: Step = { id: 'normalize.none', titleKey: 'normalize.none.title', explanation: { key: 'normalize.none.explain', params: {} } };
      return succeed({ kind, normalized: matrix.map((r) => [...r]), effectiveDirections: [...directions] }, [step]);
    }
  }
}

/** The book's pairing, preselected in the UI and marked "textbook default". */
export const TEXTBOOK_NORMALIZATION = { saw: 'linear', topsis: 'vector', electre: 'vector', linmap: 'vector' } as const;

/** Wrap a sub-procedure's steps as one parent step (shown collapsed in the UI). */
export function groupStep(id: string, titleKey: string, children: Step[], params: Record<string, string | number> = {}): Step {
  return { id, titleKey, explanation: { key: `${titleKey}.explain`, params }, children };
}
