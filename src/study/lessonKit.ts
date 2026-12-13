/** Types shared by the lesson files (kept apart so lessons.ch*.ts and lessons.ts do not import each other). */
import type { Term } from './glossary';

export interface LessonFormula {
  latex: string;
  nameFa: string;
  nameEn: string;
  /** what each symbol means */
  symbolsFa: string;
  symbolsEn: string;
  /** when and how to use it */
  useFa: string;
  useEn: string;
}

export interface Lesson {
  id: string;
  chapter: 1 | 2;
  titleFa: string;
  titleEn: string;
  /** paragraphs */
  ideaFa: string[];
  ideaEn: string[];
  formulas: LessonFormula[];
  /** a worked example: text steps, with optional display formulas after them */
  example?: { fa: string[]; en: string[]; latex?: string[] };
  trapsFa: string[];
  trapsEn: string[];
  /** glossary ids */
  terms: string[];
  /** quiz question ids */
  quiz: number[];
  /** the editor tab where the method is used */
  tab?: Term['tab'];
}

export type LessonBody = Omit<Lesson, 'chapter'>;

/** A formula with its explanations: F(latex, [nameFa, nameEn], [symbolsFa, symbolsEn], [useFa, useEn]). */
export const F = (latex: string, name: [string, string], symbols: [string, string], use: [string, string]): LessonFormula =>
  ({ latex, nameFa: name[0], nameEn: name[1], symbolsFa: symbols[0], symbolsEn: symbols[1], useFa: use[0], useEn: use[1] });

