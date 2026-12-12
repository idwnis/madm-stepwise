/**
 * The MODM solution tab: input problems first (each bad cell named, with a way back to its tab),
 * then the engine's issues and steps. Tableaux, plots, trees and the agreement card come later (Task 11).
 */
import { useTranslation } from 'react-i18next';
import type { Issue } from '../../engine/core/types';
import type { ModmProblem } from '../../problem/modm/model';
import type { ModmRun } from '../../problem/modm/run';
import { toLocaleDigits, type Names } from '../../i18n';
import { useSettings } from '../settings';
import { IssueList } from '../components/IssueList';
import { StepCard } from '../components/StepCard';
import { Button, Card } from '../components/ui';
import type { ModmTab } from './cells';
import { goalLabel, objLabel, varLabel } from './ModelPanel';

const NAMES: Names = { alternatives: [], criteria: [] };
const TAB_OF: Record<string, ModmTab> = { objectives: 'model', system: 'model', goals: 'goals', method: 'method' };

/** Where a bad cell is, in the words of its input's label ("Coefficient of x2 in f1"). */
function useWhere(p: ModmProblem) {
  const { t } = useTranslation();
  const { lang } = useSettings();
  return (i: Issue): string => {
    const { table, row, field, col } = (i.params ?? {}) as { table?: string; row?: number; field?: string; col?: number };
    const r = row ?? 0;
    const rowName = table === 'objectives' ? objLabel(p, r) : table === 'goals' ? goalLabel(p, r)
      : t('modm.ui.constraint', { no: toLocaleDigits(String(r + 1), lang) });
    switch (field) {
      case 'coeff': return t('modm.ui.coeff', { var: varLabel(p, col ?? 0), row: rowName });
      case 'rhs': return t('modm.ui.rhs', { row: rowName });
      case 'target': return t('modm.ui.target', { row: rowName });
      case 'weightMinus': return t('modm.ui.weightMinus', { row: rowName });
      case 'weightPlus': return t('modm.ui.weightPlus', { row: rowName });
      case 'weight': return t('modm.ui.weightOf', { name: objLabel(p, col ?? 0) });
      case 'bound': {
        const m = p.method;
        return t('modm.ui.boundValue', { name: objLabel(p, m.id === 'epsConstraint' ? (m.bounds[r]?.objective ?? 0) : 0) });
      }
      default: return rowName;
    }
  };
}

export function ModmSolutionView({ problem, run, onGoTo }: { problem: ModmProblem; run: ModmRun; onGoTo: (tab: ModmTab) => void }) {
  const { t } = useTranslation();
  const where = useWhere(problem);
  const cells = run.issues.filter((i) => i.code === 'modm.cell.notANumber');
  const other = run.issues.filter((i) => i.code !== 'modm.cell.notANumber');
  const o = run.outcome;

  return (
    <div className="space-y-4">
      {cells.length > 0 && (
        <Card title={t('modm.ui.fixCells')}>
          <ul className="space-y-2">
            {cells.map((i, k) => {
              const tab = TAB_OF[String(i.params?.table)] ?? 'model';
              return (
                <li key={k} role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-900">
                  <span className="me-auto">{t('modm.ui.badCell', { where: where(i) })}</span>
                  <Button size="sm" variant="ghost" onClick={() => onGoTo(tab)}>{t('modm.ui.goTo', { tab: t(`modm.tab.${tab}`) })}</Button>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      <IssueList issues={other} names={NAMES} />
      {o && <IssueList issues={o.issues} names={NAMES} />}
      {o && o.steps.length > 0 && <h2 className="pt-2 text-base font-semibold tracking-tight text-stone-900">{t('modm.ui.steps')}</h2>}
      {o?.steps.map((s, k) => <StepCard key={s.id + k} step={s} number={String(k + 1)} names={NAMES} />)}
    </div>
  );
}
