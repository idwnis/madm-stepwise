/** The report on the screen: the document the exports write, without the steps. */
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, FileDown } from 'lucide-react';
import type { Source } from '../../export/build';
import { madmReport, robustness, type Robust } from '../../export/madm';
import { modmReport } from '../../export/modm';
import { useSettings } from '../settings';
import { Button } from '../components/ui';
import { DocView } from './DocView';

export function ReportView({ source, onBack, onExport }: { source: Source; onBack: () => void; onExport: () => void }) {
  const { t } = useTranslation();
  const { lang, shown, rounded, opts } = useSettings();
  const [robust, setRobust] = useState<Robust>();
  const { side, problem, run } = source;
  // robustness takes a moment; let the report paint first
  useEffect(() => {
    if (side !== 'madm') return;
    setRobust(undefined);
    const id = setTimeout(() => setRobust(robustness(problem, run, opts)), 30);
    return () => clearTimeout(id);
  }, [side, problem, run, opts]);
  const doc = useMemo(() => {
    const c = { t, lang, shown, rounded };
    return side === 'modm' ? modmReport(problem, run, c, { detail: 'summary' }) : madmReport(problem, run, c, { detail: 'summary', robust, computing: !robust });
  }, [side, problem, run, robust, t, lang, shown, rounded]);
  if (!doc) return null;
  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Button size="sm" variant="ghost" onClick={onBack}><ArrowLeft size={16} className="rtl:-scale-x-100" />{t('report.back')}</Button>
        <Button size="sm" variant="primary" className="ms-auto" onClick={onExport}><FileDown size={16} />{t('export.open')}</Button>
      </div>
      <div className="mx-auto max-w-3xl rounded-2xl border border-stone-200 bg-surface p-5 shadow-card sm:p-10"><DocView doc={doc} /></div>
    </div>
  );
}
