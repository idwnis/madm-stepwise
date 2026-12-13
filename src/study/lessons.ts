/**
 * Exam-revision lessons for Chapter 1 (MADM) and Chapter 2 (MODM), in the book's order. Written for this app
 * (not copied from the book). Formulas use the same notation as the step-by-step solution cards; the worked
 * examples use small numbers that lessons.test.ts recomputes with the engine.
 */
import type { Lesson } from './lessonKit';
import { CH1_LESSONS } from './lessons.ch1';
import { CH2_LESSONS } from './lessons.ch2';

export type { Lesson, LessonFormula } from './lessonKit';

export const LESSONS: Lesson[] = [
  ...CH1_LESSONS.map((l): Lesson => ({ ...l, chapter: 1 })),
  ...CH2_LESSONS.map((l): Lesson => ({ ...l, chapter: 2 })),
];

export interface MethodRow {
  id: string;
  chapter: 1 | 2;
  fa: string;
  en: string;
  /** what it gives */
  kindFa: string;
  kindEn: string;
  /** what it needs */
  inputFa: string;
  inputEn: string;
  /** strength / weakness worth remembering */
  noteFa: string;
  noteEn: string;
}

/** The comparison table printed with the formula sheet. */
export const METHOD_TABLE: MethodRow[] = [
  { id: 'entropy', chapter: 1, fa: 'آنتروپی شانون', en: 'Shannon entropy', kindFa: 'وزن شاخص‌ها', kindEn: 'Criteria weights',
    inputFa: 'ماتریس تصمیم (کمّی)', inputEn: 'Decision matrix (numeric)',
    noteFa: 'عینی است و نظر تصمیم‌گیرنده را نمی‌خواهد؛ با λ می‌توان نظر ذهنی را هم وارد کرد.', noteEn: 'Objective, needs no judgement; λ can add a subjective view.' },
  { id: 'ahp-w', chapter: 1, fa: 'AHP (وزن‌دهی)', en: 'AHP (weighting)', kindFa: 'وزن شاخص‌ها یا گزینه‌ها', kindEn: 'Weights of criteria or alternatives',
    inputFa: 'مقایسه‌های زوجی ۱ تا ۹', inputEn: 'Pairwise comparisons, 1–9',
    noteFa: 'نرخ ناسازگاری باید IR ≤ 0.1 باشد.', noteEn: 'Inconsistency rate must be IR ≤ 0.1.' },
  { id: 'ls', chapter: 1, fa: 'کمترین مجذورات وزنی', en: 'Weighted least squares', kindFa: 'وزن شاخص‌ها', kindEn: 'Criteria weights',
    inputFa: 'مقایسه‌های زوجی', inputEn: 'Pairwise comparisons',
    noteFa: 'به جای میانگین‌گیری، خطای a_ij w_j − w_i را کمینه می‌کند؛ با یک دستگاه معادلات خطی حل می‌شود.', noteEn: 'Minimizes the error a_ij w_j − w_i instead of averaging; solved as a linear system.' },
  { id: 'linmap', chapter: 1, fa: 'LINMAP', en: 'LINMAP', kindFa: 'وزن شاخص‌ها و نقطه‌ی ایده‌آل', kindEn: 'Weights and ideal point',
    inputFa: 'ماتریس تصمیم + ترجیح‌های زوجی گزینه‌ها', inputEn: 'Matrix + pairwise preferences between alternatives',
    noteFa: 'از ترجیح‌های تصمیم‌گیرنده بین گزینه‌ها، با برنامه‌ریزی خطی، وزن‌ها را برآورد می‌کند.', noteEn: 'Estimates the weights from preferences between alternatives with an LP.' },
  { id: 'saw', chapter: 1, fa: 'SAW', en: 'SAW', kindFa: 'رتبه‌بندی کامل', kindEn: 'Complete ranking',
    inputFa: 'ماتریس + وزن‌ها', inputEn: 'Matrix + weights',
    noteFa: 'ساده و جبرانی؛ فرض می‌کند شاخص‌ها مستقل‌اند.', noteEn: 'Simple and compensatory; assumes independent criteria.' },
  { id: 'topsis', chapter: 1, fa: 'TOPSIS', en: 'TOPSIS', kindFa: 'رتبه‌بندی کامل', kindEn: 'Complete ranking',
    inputFa: 'ماتریس + وزن‌ها', inputEn: 'Matrix + weights',
    noteFa: 'هم‌زمان فاصله از ایده‌آل مثبت و منفی را می‌بیند؛ 0 ≤ CL ≤ 1.', noteEn: 'Looks at the distance to both ideals; 0 ≤ CL ≤ 1.' },
  { id: 'electre', chapter: 1, fa: 'ELECTRE', en: 'ELECTRE', kindFa: 'رابطه‌ی برتری (ممکن است ناقص)', kindEn: 'Outranking (may be partial)',
    inputFa: 'ماتریس + وزن‌ها', inputEn: 'Matrix + weights',
    noteFa: 'غیرجبرانی؛ ممکن است بعضی گزینه‌ها مقایسه‌ناپذیر بمانند.', noteEn: 'Non-compensatory; some alternatives may stay incomparable.' },
  { id: 'ahp-r', chapter: 1, fa: 'AHP (رتبه‌بندی)', en: 'AHP (ranking)', kindFa: 'رتبه‌بندی کامل', kindEn: 'Complete ranking',
    inputFa: 'سلسله‌مراتب + مقایسه‌های زوجی', inputEn: 'Hierarchy + pairwise comparisons',
    noteFa: 'ممکن است با افزودن گزینه برگشت رتبه رخ دهد؛ AHP اصلاح‌شده آن را رفع می‌کند.', noteEn: 'Adding an alternative may reverse ranks; revised AHP prevents it.' },
  { id: 'anp', chapter: 1, fa: 'ANP', en: 'ANP', kindFa: 'رتبه‌بندی با وابستگی متقابل', kindEn: 'Ranking with interdependence',
    inputFa: 'شبکه + مقایسه‌های زوجی', inputEn: 'Network + pairwise comparisons',
    noteFa: 'وقتی شاخص‌ها و گزینه‌ها بر هم اثر دارند؛ از ابرماتریس حدی.', noteEn: 'When criteria and alternatives influence each other; uses the limit supermatrix.' },
  { id: 'eps', chapter: 2, fa: 'تبدیل هدف به محدودیت (ε)', en: 'ε-constraint', kindFa: 'یک جواب کارا', kindEn: 'One efficient solution',
    inputFa: 'یک هدف اصلی + کران برای بقیه', inputEn: 'One main objective + bounds on the others',
    noteFa: 'با تغییر ε می‌توان جواب‌های کارای مختلف را پیدا کرد.', noteEn: 'Changing ε traces different efficient solutions.' },
  { id: 'weighting', chapter: 2, fa: 'وزن‌دهی', en: 'Weighting', kindFa: 'یک جواب کارا', kindEn: 'One efficient solution',
    inputFa: 'وزن اهداف', inputEn: 'Objective weights',
    noteFa: 'اهداف با واحد متفاوت باید پیش از جمع بی‌مقیاس شوند.', noteEn: 'Objectives with different units must be scaled first.' },
  { id: 'lex', chapter: 2, fa: 'اولویت مطلق', en: 'Lexicographic', kindFa: 'یک جواب کارا', kindEn: 'One efficient solution',
    inputFa: 'ترتیب اهمیت اهداف', inputEn: 'Order of importance',
    noteFa: 'هدف پایین‌تر هیچ‌وقت به قیمت هدف بالاتر بهتر نمی‌شود.', noteEn: 'A lower objective is never improved at the cost of a higher one.' },
  { id: 'global', chapter: 2, fa: 'معیار جامع', en: 'Global criterion', kindFa: 'نزدیک‌ترین جواب به ایده‌آل', kindEn: 'Closest solution to the ideal',
    inputFa: 'فقط مدل (مقدار p)', inputEn: 'Only the model (value of p)',
    noteFa: 'وزن یا اولویت نمی‌خواهد؛ p = 1 خطی، p = 2 درجه‌دوم.', noteEn: 'Needs no weights or priorities; p = 1 is linear, p = 2 quadratic.' },
  { id: 'gp', chapter: 2, fa: 'برنامه‌ریزی آرمانی', en: 'Goal programming', kindFa: 'جواب با کمترین انحراف از آرمان‌ها', kindEn: 'Solution with least deviation from the goals',
    inputFa: 'آرمان‌ها + اولویت‌ها (و وزن‌ها)', inputEn: 'Goals + priorities (and weights)',
    noteFa: 'فقط انحراف‌های نامطلوب در تابع هدف می‌آیند.', noteEn: 'Only the unwanted deviations enter the objective.' },
];
