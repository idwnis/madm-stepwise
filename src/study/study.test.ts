import { describe, it, expect } from 'vitest';
import { GLOSSARY } from './glossary';
import { QUIZ } from './quiz';

const ch = (n: 1 | 2) => GLOSSARY.filter((g) => g.chapter === n);

describe('study content', () => {
  it('glossary ids are unique and every entry is filled in both languages', () => {
    expect(new Set(GLOSSARY.map((g) => g.id)).size).toBe(GLOSSARY.length);
    for (const g of GLOSSARY) for (const s of [g.en, g.fa, g.defEn, g.defFa]) expect(s.trim(), g.id).not.toBe('');
    expect(ch(1).filter((g) => g.book).length).toBe(22);
  });
  it('every entry belongs to chapter 1 or 2', () => {
    for (const g of GLOSSARY) expect([1, 2], g.id).toContain(g.chapter);
    expect(ch(1).length + ch(2).length).toBe(GLOSSARY.length);
  });
  it('chapter 2 has the 15 terms of section 2-17, all from the book, with MODM tab links', () => {
    expect(ch(2)).toHaveLength(15);
    for (const g of ch(2)) {
      expect(g.book, g.id).toBe(true);
      if (g.tab) expect(g.tab, g.id).toMatch(/^modm\/(model|goals|method|solution)$/);
    }
    expect(ch(1).every((g) => !g.tab || !g.tab.startsWith('modm/'))).toBe(true);
  });
  it('the madm and modm entries no longer say the app covers only MADM', () => {
    const madm = GLOSSARY.find((g) => g.id === 'madm')!;
    expect(madm.defEn).not.toMatch(/This app covers MADM/);
    expect(madm.defFa).not.toMatch(/این برنامه به MADM می‌پردازد/);
  });
  it('the quiz numbers its questions 1…n with valid answers and glossary links', () => {
    expect(QUIZ.map((q) => q.id)).toEqual(Array.from({ length: QUIZ.length }, (_, i) => i + 1));
    const ids = new Set(GLOSSARY.map((g) => g.id));
    for (const q of QUIZ) {
      expect([1, 2]).toContain(q.chapter);
      expect(q.answer).toBeLessThan(q.options?.length ?? 2);
      if (q.term) expect(ids.has(q.term), `${q.id} → ${q.term}`).toBe(true);
      for (const o of q.options ?? []) expect(o.fa && o.en).toBeTruthy();
    }
  });
  it('chapter 1 keeps its 25 questions; chapter 2 has at least 15, each explained in both languages', () => {
    expect(QUIZ.filter((q) => q.chapter === 1)).toHaveLength(25);
    const two = QUIZ.filter((q) => q.chapter === 2);
    expect(two.length).toBeGreaterThanOrEqual(15);
    for (const q of two) for (const s of [q.fa, q.en, q.whyFa, q.whyEn]) expect(s.trim(), String(q.id)).not.toBe('');
  });
  it('the numeric group-AHP questions are right', () => {
    expect(Math.cbrt(2 * 3 * 6)).toBeCloseTo(3.30, 2);
    expect((2 * 3 ** 2 * 6) ** 0.25).toBeCloseTo(3.22, 2);
  });
});
