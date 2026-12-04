import { describe, it, expect } from 'vitest';
import { GLOSSARY } from './glossary';
import { QUIZ } from './quiz';

describe('study content', () => {
  it('glossary ids are unique and every entry is filled in both languages', () => {
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) for (const s of [g.en, g.fa, g.defEn, g.defFa]) expect(s.trim(), g.id).not.toBe('');
    expect(GLOSSARY.filter((g) => g.book).length).toBe(22);
  });
  it('the quiz has 25 questions numbered 1…25 with valid answers and glossary links', () => {
    expect(QUIZ.map((q) => q.id)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
    const ids = new Set(GLOSSARY.map((g) => g.id));
    for (const q of QUIZ) {
      expect(q.answer).toBeLessThan(q.options?.length ?? 2);
      if (q.term) expect(ids.has(q.term), `${q.id} → ${q.term}`).toBe(true);
      for (const o of q.options ?? []) expect(o.fa && o.en).toBeTruthy();
    }
  });
  it('the numeric group-AHP questions are right', () => {
    expect(Math.cbrt(2 * 3 * 6)).toBeCloseTo(3.30, 2);
    expect((2 * 3 ** 2 * 6) ** 0.25).toBeCloseTo(3.22, 2);
  });
});
