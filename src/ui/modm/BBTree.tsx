/**
 * Branch-and-bound tree as a nested list: each node shows its new bound, the relaxation's
 * result and why it was pruned; its tableaux open on demand. In a large tree only some nodes keep
 * their tableaux (the engine drops the rest to bound memory); those say so instead.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BBNode } from '../../engine/modm/types';
import { toLocaleDigits } from '../../i18n';
import { useSettings } from '../settings';
import { Badge } from '../components/ui';
import { colLabel, decText, ltr } from './format';
import { TableauList } from './TableauTable';

const REL = { '<=': '≤', '>=': '≥' } as const;

function Node({ node, varNames, goal, stopped }: { node: BBNode; varNames: string[]; goal: boolean; stopped: boolean }) {
  const { t } = useTranslation();
  const { lang, shown } = useSettings();
  const [tableaux, setTableaux] = useState(false);
  const n = varNames.length;
  const num = (x: number) => decText(x, shown, lang);
  const vec = (v: number[]) => ltr(`(${v.map(num).join(', ')})`);
  const last = node.bounds.at(-1);
  const r = node.relaxation;
  const unexplored = stopped && node.branchVar !== undefined && node.children.length < 2;
  const no = toLocaleDigits(String(Number(node.id) + 1), lang);

  return (
    <li className="space-y-1.5">
      <div className="rounded-lg border border-stone-200 bg-surface px-3 py-2 text-sm leading-6" {...(node.incumbent ? { 'data-incumbent': '' } : {})}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-stone-900">{t('modm.bb.node', { no })}</span>
          <span className="text-stone-600">{last ? <bdi dir="ltr">{`${colLabel(varNames[last.var] ?? `x${last.var + 1}`)} ${REL[last.rel]} ${last.value}`}</bdi> : t('modm.bb.root')}</span>
          {node.incumbent && <Badge tone="good">{t('modm.bb.incumbent')}</Badge>}
          {node.pruned && !node.incumbent && <Badge tone={node.pruned === 'infeasible' ? 'bad' : node.pruned === 'bound' ? 'warn' : 'neutral'}>{t(`modm.bb.pruned.${node.pruned}`)}</Badge>}
        </div>
        <p className="text-stone-700">
          {r.status === 'optimal' && r.x && r.value
            ? t(goal ? 'modm.bb.relaxGoal' : 'modm.bb.relaxLP', { x: vec(r.x.slice(0, n)), value: goal ? vec(r.value) : ltr(num(r.value[0]!)) })
            : t(`modm.bb.status.${r.status}`)}
          {node.branchVar !== undefined && <> {t('modm.bb.branch', { name: ltr(colLabel(varNames[node.branchVar] ?? `x${node.branchVar + 1}`)) })}</>}
        </p>
        {unexplored && <p className="text-amber-900">{t('modm.bb.unexplored')}</p>}
        {node.iterations.length > 0 && (
          <button type="button" aria-expanded={tableaux} onClick={() => setTableaux(!tableaux)} className="text-xs font-medium text-primary hover:underline print:hidden">
            {t(tableaux ? 'modm.bb.hideTableaux' : 'modm.bb.showTableaux', { count: toLocaleDigits(String(node.iterations.length), lang) })}
          </button>
        )}
        {node.tableauxDropped && <p className="text-xs text-stone-500">{t('modm.bb.tableauxDropped')}</p>}
        {tableaux && <div className="mt-2"><TableauList snaps={node.iterations} /></div>}
      </div>
      {node.children.length > 0 && (
        <ul className="space-y-1.5 border-s-2 border-stone-200 ps-4">
          {node.children.map((c) => <Node key={c.id} node={c} varNames={varNames} goal={goal} stopped={stopped} />)}
        </ul>
      )}
    </li>
  );
}

/** The whole tree. `stopped`: a limit (nodes, depth or size) ended the search, so open branches were never explored (not pruned). */
export function BBTree({ tree, varNames, stopped }: { tree: BBNode; varNames: string[]; stopped: boolean }) {
  const { t } = useTranslation();
  const goal = (tree.relaxation.value?.length ?? 1) > 1 || (tree.iterations[0] !== undefined && 'priorities' in tree.iterations[0]);
  return (
    <div className="my-3 space-y-2">
      <h4 className="text-sm font-medium text-stone-600">{t('modm.bb.title')}</h4>
      {stopped && <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm leading-6 text-amber-900">{t('modm.bb.stopped')}</p>}
      <div className="overflow-x-auto">
        <ul aria-label={t('modm.bb.title')} className="min-w-[16rem] space-y-1.5">
          <Node node={tree} varNames={varNames} goal={goal} stopped={stopped} />
        </ul>
      </div>
    </div>
  );
}
