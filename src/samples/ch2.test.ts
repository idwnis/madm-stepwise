import { describe, expect, it } from 'vitest';
import { cmp, type Q } from '../engine/modm/rational';
import * as fx from '../engine/modm/__fixtures__/ch2';
import type { Ch2Fixture } from '../engine/modm/__fixtures__/ch2';
import { modmProblemSchema } from '../problem/modm/model';
import { runModm } from '../problem/modm/run';
import { en } from '../i18n/en';
import { fa } from '../i18n/fa';
import { MODM_SAMPLES, cellText } from './ch2';
import { fromNumber, q } from '../engine/modm/rational';

const FIX: Record<string, Ch2Fixture> = {
  'ex2-1a': fx.ex2_1a, 'ex2-1b': fx.ex2_1b, 'ex2-2': fx.ex2_2, 'ex2-3': fx.ex2_3, 'ex2-4': fx.ex2_4, 'ex2-5': fx.ex2_5,
  'ex2-9': fx.ex2_9, 'ex2-10': fx.ex2_10, 'ex2-11': fx.ex2_11, 'ex2-12': fx.ex2_12, 'ex2-13': fx.ex2_13,
};
const PAGES = [93, 93, 96, 98, 101, 104, 118, 120, 123, 126, 130];
const precise = { rounding: { mode: 'precise' as const }, artificial: 'bigM' as const };
const asQ = (v: Q | number): Q => (typeof v === 'number' ? fromNumber(v) : v);
const same = (a: Q[] | undefined, b: (Q | number)[]) => a !== undefined && a.length === b.length && a.every((x, i) => cmp(x, asQ(b[i]!)) === 0);
const dict = (m: unknown) => m as Record<string, string>;

describe('chapter 2 samples', () => {
  it('has the eleven ids and pages of the brief', () => {
    expect(MODM_SAMPLES.map((s) => s.id)).toEqual(Object.keys(FIX));
    expect(MODM_SAMPLES.map((s) => s.page)).toEqual(PAGES);
  });

  it('cell text: integers, exact decimals, fractions', () => {
    expect(cellText(q(7))).toBe('7');
    expect(cellText(fromNumber(0.8))).toBe('0.8');
    expect(cellText(fromNumber(-0.6))).toBe('-0.6');
    expect(cellText(fromNumber(1.5))).toBe('1.5');
    expect(cellText(q(1, 3))).toBe('1/3');
    expect(cellText(q(3, 4))).toBe('0.75');
  });

  for (const lang of ['fa', 'en'] as const) {
    for (const s of MODM_SAMPLES) {
      it(`${s.id} (${lang}) validates, runs without error and reproduces the book`, () => {
        const f = FIX[s.id]!;
        const p = s.problem(lang);
        const parsed = modmProblemSchema.safeParse(p);
        expect(parsed.success).toBe(true);
        expect(parsed.success && parsed.data.notes).toEqual(p.notes); // notes survive saving and sharing
        expect(p.method.id).toBe(f.method?.id ?? 'weighting');
        const run = runModm(p, precise);
        expect(run.issues).toEqual([]);
        expect(run.outcome?.ok).toBe(true);
        if (!run.outcome?.ok) return;
        expect(run.outcome.issues.filter((i) => i.severity === 'error')).toEqual([]);
        const r = run.outcome.value;
        const want = f.result;
        if (want.x && f.method) expect(same(r.x, want.x as Q[])).toBe(true);
        if (want.objectives && f.method) expect(same(r.objectives, want.objectives as Q[])).toBe(true);
        if (want.achievement) expect(same(r.achievement, want.achievement as Q[])).toBe(true);
        if (want.deviations) {
          const d = want.deviations as { minus: Q; plus: Q }[];
          d.forEach((e, i) => { expect(cmp(r.deviations![i]!.minus, e.minus)).toBe(0); expect(cmp(r.deviations![i]!.plus, e.plus)).toBe(0); });
        }
        if (s.id === 'ex2-1b') expect(same(r.x, [0, 3])).toBe(true);
        // the fixture's erratum and notes travel with the problem
        expect(p.notes ?? []).toEqual([...(f.erratum ? [f.erratum] : []), ...(f.notes ?? [])]);
      });
    }
  }

  it('Ex 2-3 names the variables per language', () => {
    const s = MODM_SAMPLES.find((x) => x.id === 'ex2-3')!;
    expect(s.problem('fa').variables.map((v) => v.name)).toEqual(['اسباب‌بازی A', 'اسباب‌بازی B']);
    expect(s.problem('en').variables.map((v) => v.name)).toEqual(['Toy A', 'Toy B']);
  });

  it('every title, topic and note key exists in both languages', () => {
    for (const s of MODM_SAMPLES) for (const k of [s.titleKey, `${s.titleKey}.topic`]) {
      expect(dict(en)[k], `en ${k}`).toBeTruthy();
      expect(dict(fa)[k], `fa ${k}`).toBeTruthy();
    }
    const keys = Object.values(FIX).flatMap((f) => [...(f.erratum ? [f.erratum] : []), ...(f.notes ?? [])]);
    keys.push(fx.ex2_8.erratum);
    for (const k of keys) { expect(dict(en)[k], `en ${k}`).toBeTruthy(); expect(dict(fa)[k], `fa ${k}`).toBeTruthy(); }
  });

  it('the Ex 2-10 goal 4 note does not claim the book uses the first form', () => {
    expect(dict(en)['modm.note.ex2_10_p4Form']).not.toContain('as the book does');
    expect(dict(en)['modm.note.ex2_10_p4Form']).toContain('book solves with the second');
  });
});
