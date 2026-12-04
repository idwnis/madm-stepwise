import { useTranslation } from 'react-i18next';
import type { Issue } from '../../engine/core/types';
import { displayParams, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { rich } from './RichText';

const STYLE = {
  error: 'border-rose-200 bg-rose-50 text-rose-900',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  info: 'border-sky-200 bg-sky-50 text-sky-900',
} as const;

export function IssueList({ issues, names }: { issues: Issue[]; names: Names }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  if (issues.length === 0) return null;
  return (
    <ul className="space-y-2">
      {issues.map((i, k) => (
        <li key={k} role={i.severity === 'error' ? 'alert' : undefined} className={`rounded-lg border px-3 py-2 text-sm leading-6 ${STYLE[i.severity]}`}>
          <strong className="me-1">{t(`issue.${i.severity}`)}:</strong>
          {rich(t(i.code, displayParams(i.params, names, t, lang, shown)))}
        </li>
      ))}
    </ul>
  );
}
