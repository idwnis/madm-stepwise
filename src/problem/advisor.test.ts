import { describe, it, expect } from 'vitest';
import { advise, applyAdvice, guessAnswers, type Answers } from './advisor';
import { METHODS } from './model';
import { SAMPLES } from '../samples';
import { en } from '../i18n/en';

const sample = (id: string) => SAMPLES.find((s) => s.id === id)!.problem('en');
const all: Answers[] = [];
for (const source of ['data', 'judgment'] as const) for (const compensation of ['full', 'none'] as const)
  for (const dependence of ['no', 'yes'] as const) for (const weights of ['known', 'compare', 'data', 'preferences'] as const)
    all.push({ source, compensation, dependence, weights });

describe('method advisor', () => {
  it('always recommends at least one method, with a reason for each, and every key exists', () => {
    for (const a of all) {
      const x = advise(a);
      expect(x.methods.length).toBeGreaterThan(0);
      expect(x.reasons.length).toBe(x.methods.length);
      for (const k of [...x.reasons, x.weightReason, ...x.notes]) expect(k in en, k).toBe(true);
    }
  });
  it('follows the book', () => {
    expect(advise({ source: 'data', compensation: 'full', dependence: 'no', weights: 'data' }).methods).toEqual(['saw', 'topsis']);
    expect(advise({ source: 'data', compensation: 'none', dependence: 'no', weights: 'known' }).methods[0]).toBe('electre');
    expect(advise({ source: 'judgment', compensation: 'full', dependence: 'no', weights: 'compare' })).toMatchObject({ methods: ['ahp'], weights: 'ahp' });
    expect(advise({ source: 'data', compensation: 'full', dependence: 'yes', weights: 'compare' }).methods).toEqual(['anp', 'ahp']);
  });
  it('reads the textbook examples back as the methods they use', () => {
    const order = METHODS;
    for (const id of ['machine', 'cars-compare', 'goods']) {
      const p = sample(id);
      const x = advise(guessAnswers(p));
      for (const m of x.methods) expect(p.methods.includes(m) || id === 'cars-compare', `${id}: ${m}`).toBe(true);
      expect(applyAdvice(p, x, order).methods.length).toBeGreaterThan(0);
    }
  });
});
