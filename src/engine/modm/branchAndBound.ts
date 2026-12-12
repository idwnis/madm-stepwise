/**
 * Branch-and-bound for integer variables, over any relaxation that accepts
 * extra rows (a plain LP or the multi-priority goal tableau).
 *
 * Depth-first; branches on the first integer variable whose relaxed value is
 * fractional, the `≤ floor` child first, then `≥ ceil`. Nodes are compared by
 * their value vector, lexicographically (one entry for an LP, the achievement
 * per priority for goal programming): a node whose relaxation is not strictly
 * better than the incumbent is pruned by bound. Integrality is tested exactly
 * on the rational relaxation; the tree stores numbers for display only.
 */
import type { Issue } from '../core/types';
import { warn } from '../core/outcome';
import { cmp, q, toNumber, type Q } from './rational';
import { solveLPLogged } from './tableau';
import type { ArtificialMode, BBNode, LinRow, LP, LPSolution, PrioritySnapshot, Sense, TableauSnapshot } from './types';

export const BB_NODE_LIMIT = 500;

export interface Relaxation {
  status: 'optimal' | 'infeasible' | 'unbounded';
  /** Value of every column the relaxation solves for (integer flags cover a prefix). */
  x?: Q[];
  /** Compared lexicographically; better = larger for Max, smaller for Min. */
  value?: Q[];
  iterations: (TableauSnapshot | PrioritySnapshot)[];
}

export interface BBOutcome<T extends Relaxation> {
  /** The best integer relaxation found (the incumbent), if any. */
  best?: T;
  /** Status of the root relaxation. */
  rootStatus: Relaxation['status'];
  tree: BBNode;
  nodes: number;
  /** `modm.bb.nodeLimit` (warning) when the node cap stopped the search. */
  issues: Issue[];
}

type Bound = { var: number; rel: '<=' | '>='; value: Q };

const floorQ = (x: Q): Q => {
  const f = x.n / x.d; // truncates toward zero
  return q(x.n < 0n && f * x.d !== x.n ? f - 1n : f);
};
const isInt = (x: Q): boolean => x.d === 1n;

/** −1 when `a` is lexicographically better than `b` for `sense`, 1 when worse, 0 when equal. */
function compareVec(a: Q[], b: Q[], sense: Sense): -1 | 0 | 1 {
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const c = cmp(a[i]!, b[i]!);
    if (c !== 0) return (sense === 'max' ? -c : c) as -1 | 1;
  }
  return 0;
}

function boundRows(bounds: Bound[], cols: number): LinRow[] {
  return bounds.map((b) => ({
    coeffs: Array.from({ length: cols }, (_, j) => (j === b.var ? q(1) : q(0))),
    rel: b.rel,
    rhs: b.value,
    label: 'B&B',
  }));
}

export function branchAndBound<T extends Relaxation>(
  solveRelaxed: (extra: LinRow[]) => T,
  integer: boolean[],
  sense: Sense,
  maxNodes = BB_NODE_LIMIT,
): BBOutcome<T> {
  let nodes = 0;
  let best: { relax: T; node: BBNode } | undefined;
  const issues: Issue[] = [];
  let cols = 0;

  const solveNode = (bounds: Bound[]): { node: BBNode; relax: T } => {
    const relax = solveRelaxed(boundRows(bounds, cols));
    const node: BBNode = {
      id: String(nodes++),
      bounds: bounds.map((b) => ({ var: b.var, rel: b.rel, value: toNumber(b.value) })),
      relaxation: {
        status: relax.status,
        ...(relax.x ? { x: relax.x.map(toNumber) } : {}),
        ...(relax.value ? { value: relax.value.map(toNumber) } : {}),
      },
      children: [],
      iterations: relax.iterations,
    };
    return { node, relax };
  };

  const pending: { parent?: BBNode; bounds: Bound[] }[] = [{ bounds: [] }];
  let root: { node: BBNode; relax: T } | undefined;

  while (pending.length) {
    if (nodes >= maxNodes) {
      issues.push(warn('modm.bb.nodeLimit', { limit: maxNodes }));
      break;
    }
    const { parent, bounds } = pending.pop()!;
    const { node, relax } = solveNode(bounds);
    if (parent) parent.children.push(node);
    else {
      root = { node, relax };
      // the root has no bound rows; later rows cover every column it solved for
      cols = relax.x?.length ?? integer.length;
    }

    if (relax.status === 'infeasible') {
      node.pruned = 'infeasible';
      continue;
    }
    if (relax.status !== 'optimal') continue; // unbounded: only at the root (children are subsets)
    if (best && compareVec(relax.value!, best.relax.value!, sense) >= 0) {
      node.pruned = 'bound';
      continue;
    }
    const j = integer.findIndex((isI, k) => isI && !isInt(relax.x![k]!));
    if (j < 0) {
      node.pruned = 'integer';
      if (best) delete best.node.incumbent;
      node.incumbent = true;
      best = { relax, node };
      continue;
    }
    node.branchVar = j;
    const lo = floorQ(relax.x![j]!);
    // pushed in reverse: the ≤ floor child is explored first
    pending.push({ parent: node, bounds: [...bounds, { var: j, rel: '>=', value: q(lo.n + 1n) }] });
    pending.push({ parent: node, bounds: [...bounds, { var: j, rel: '<=', value: lo }] });
  }

  return {
    ...(best ? { best: best.relax } : {}),
    rootStatus: root!.relax.status,
    tree: root!.node,
    nodes,
    issues,
  };
}

/** A relaxation that solves `lp` plus the branching rows with the logging simplex. */
export function lpRelaxation(lp: LP, mode: ArtificialMode): (extra: LinRow[]) => Relaxation & { sol: LPSolution } {
  return (extra) => {
    const sol = solveLPLogged(extra.length ? { ...lp, rows: [...lp.rows, ...extra] } : lp, mode);
    return {
      status: sol.status,
      ...(sol.x ? { x: sol.x } : {}),
      ...(sol.value ? { value: [sol.value] } : {}),
      iterations: sol.iterations,
      sol,
    };
  };
}
