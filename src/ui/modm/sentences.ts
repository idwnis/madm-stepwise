/** Plain-language sentences about a MODM result (solution card, reports and exports). */
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { ModmResult } from '../../engine/modm/types';
import { toNumber } from '../../engine/modm/rational';
import type { ModmProblem } from '../../problem/modm/model';
import { toLocaleDigits, type Lang } from '../../i18n';
import { useSettings } from '../settings';
import { goalLabel } from './ModelPanel';
import { decText } from './format';

/** One sentence per goal: how far the solution falls short of or goes over its target. */
export function goalSentences(problem: ModmProblem, r: ModmResult, { t, lang, shown }: { t: TFunction; lang: Lang; shown: number }) {
  return (r.deviations ?? []).map((d, i) => {
    const params = { no: toLocaleDigits(String(i + 1), lang), name: goalLabel(problem, i) };
    const g = problem.goals[i];
    if (d.minus.n !== 0n) return { text: t('modm.result.short', { ...params, value: decText(toNumber(d.minus), shown, lang) }), unwanted: !!g?.unwantedMinus };
    if (d.plus.n !== 0n) return { text: t('modm.result.over', { ...params, value: decText(toNumber(d.plus), shown, lang) }), unwanted: !!g?.unwantedPlus };
    return { text: t('modm.result.met', params), unwanted: false };
  });
}

export function useGoalSentences(problem: ModmProblem) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  return (r: ModmResult) => goalSentences(problem, r, { t, lang, shown });
}
