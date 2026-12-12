/** Goal programming solved both ways: mode A (multi-priority tableau) beside mode B (level by level), and the verdict. */
import { useTranslation } from 'react-i18next';
import type { MatrixView } from '../../engine/core/types';
import { labelText, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { Badge } from '../components/ui';
import { loc } from './format';

const NAMES: Names = { alternatives: [], criteria: [] };

/**
 * `view` is the engine's agreement table: one row per variable, then one per priority
 * (labels `P<k>`), columns A and B. `varNames` are the model's variable names.
 */
export function AgreementCard({ view, same, varNames }: { view: MatrixView; same: boolean; varNames: string[] }) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  const n = varNames.length;
  const cell = (v: unknown) => loc(String(v ?? '—'), lang);
  const label = (i: number) => labelText(view.rowLabels[i]!, NAMES, t, lang);
  return (
    <div className="my-3 space-y-3">
      <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-stone-900">
        {t('modm.agree.verdict', { verdict: t(same ? 'modm.agree.same' : 'modm.agree.different') })}
        <Badge tone={same ? 'good' : 'warn'}>{t(same ? 'modm.agree.sameBadge' : 'modm.agree.differentBadge')}</Badge>
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((c) => (
          <section key={c} aria-label={labelText(view.colLabels[c]!, NAMES, t, lang)} className="rounded-xl border border-stone-200 bg-stone-50/60 p-3">
            <h4 className="mb-2 text-sm font-medium text-stone-800">{c === 0 ? 'A' : 'B'} · {labelText(view.colLabels[c]!, NAMES, t, lang)}</h4>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm tabular-nums">
              {view.values.map((row, i) => (
                <div key={i} className="contents">
                  <dt className={i < n ? 'text-stone-600' : 'font-medium text-stone-700'}><bdi>{i < n ? varNames[i] : label(i)}</bdi></dt>
                  <dd className="text-stone-900"><bdi dir="ltr">{cell(row[c])}</bdi></dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
