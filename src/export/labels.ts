/** Small texts the report and the Excel sheets share. */
import type { ScoreRange } from '../engine/core/types';
import { toLocaleDigits } from '../i18n';
import type { Ctx } from './doc';

export function rangeText(r: ScoreRange, { t, lang }: Pick<Ctx, 't' | 'lang'>): string {
  const num = (x: number) => (lang === 'fa' ? toLocaleDigits(String(x).replace('.', '٫'), lang) : String(x));
  return t('editor.range.text', { min: num(r.min), max: num(r.max) });
}
