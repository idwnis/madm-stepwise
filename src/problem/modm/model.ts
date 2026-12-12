/**
 * The editable MODM problem. Numbers are typed text (so half-typed input survives);
 * `run.ts` parses them with `parseQ` before the engine is called.
 */
import { z } from 'zod';

const rel = z.enum(['<=', '>=', '=']);

export const modmProblemSchema = z.object({
  kind: z.literal('modm'),
  version: z.literal(1),
  variables: z.array(z.object({ name: z.string(), integer: z.boolean() })),
  objectives: z.array(z.object({ name: z.string(), sense: z.enum(['max', 'min']), coeffs: z.array(z.string()) })),
  system: z.array(z.object({ coeffs: z.array(z.string()), rel, rhs: z.string() })),
  goals: z.array(z.object({
    name: z.string(),
    coeffs: z.array(z.string()),
    rel,
    target: z.string(),
    unwantedMinus: z.boolean(),
    unwantedPlus: z.boolean(),
    /** 1 = most important */
    priority: z.number().int().min(1),
    weightMinus: z.string(),
    weightPlus: z.string(),
  })),
  method: z.discriminatedUnion('id', [
    z.object({ id: z.literal('epsConstraint'), keep: z.number().int().min(0), bounds: z.array(z.object({ objective: z.number().int().min(0), rel: z.enum(['>=', '<=']), value: z.string() })) }),
    z.object({ id: z.literal('weighting'), weights: z.array(z.string()), normalize: z.boolean() }),
    z.object({ id: z.literal('lexicographic'), order: z.array(z.number().int().min(0)) }),
    z.object({ id: z.literal('globalCriterion'), p: z.union([z.literal(1), z.literal(2)]) }),
    z.object({ id: z.literal('goal'), mode: z.enum(['priorityTableau', 'sequential', 'both']) }),
  ]),
  artificial: z.enum(['bigM', 'twoPhase']),
  /** Message keys of labelled notes (book errata) shown with the solution; set by the chapter 2 samples. */
  notes: z.array(z.string()).optional(),
});

export type ModmProblem = z.infer<typeof modmProblemSchema>;
export type ModmProblemMethod = ModmProblem['method'];
export type ModmProblemGoal = ModmProblem['goals'][number];

/** A small valid starter: x1, x2; max f1 = x1 + x2; x1 + x2 <= 10. Names do not depend on the language. */
export function emptyModm(_lang?: string): ModmProblem {
  return {
    kind: 'modm',
    version: 1,
    variables: [{ name: 'x1', integer: false }, { name: 'x2', integer: false }],
    objectives: [{ name: 'f1', sense: 'max', coeffs: ['1', '1'] }],
    system: [{ coeffs: ['1', '1'], rel: '<=', rhs: '10' }],
    goals: [],
    method: { id: 'weighting', weights: ['1'], normalize: false },
    artificial: 'bigM',
  };
}
