import { DEFAULT_SCALE } from '../../engine/preprocess/qualitative';
import { SCALE_LABELS } from '../../problem/model';
import i18n from '../../i18n';

/** Map pasted text to a scale code: accepts codes (H, M_H), labels in either language, or the scale value 1–9. */
export function toScaleLabel(text: string): string | null {
  const s = text.trim().toLowerCase().replace(/[\s‌]+/g, ' ');
  if (!s) return null;
  for (const code of SCALE_LABELS) {
    if (code.toLowerCase() === s) return code;
    for (const lng of ['fa', 'en']) if (i18n.getFixedT(lng)(`scale.${code}`).toLowerCase().replace(/[\s‌]+/g, ' ') === s) return code;
  }
  const digits = s.replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));
  const hit = Object.entries(DEFAULT_SCALE).find(([, v]) => String(v) === digits);
  return hit ? hit[0] : null;
}
