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
 *
 * Three limits keep a runaway tree (an open region with no integer point, where
 * one branch can deepen forever) from exhausting memory or time:
 * - nodes: at most `BB_NODE_LIMIT` relaxations are solved;
 * - depth: a node with `BB_DEPTH_LIMIT` bound rows is not branched further
 *   (it keeps `branchVar` but has no children, so it reads as unexplored);
 * - size: the search stops once the tableaux built across all nodes exceed
 *   `BB_WORK_LIMIT` cells.
 * Any of these gives a warning issue (`modm.bb.nodeLimit | depthLimit | sizeLimit`)
 * and `stop`; the best incumbent so far is kept. A node keeps its own tableaux
 * for display only while the kept total stays under `BB_KEEP_CELLS`; the root
 * and the incumbent always keep theirs, and any other node beyond the budget
 * is marked `tableauxDropped` with no tableaux.
 */
import type { Issue } from '../core/types';
import { err, warn } from '../core/outcome';
import { cmp, q, toNumber, type Q } from './rational';
import { solveLPLogged } from './tableau';
import type { ArtificialMode, BBNode, LinRow, LP, LPSolution, PrioritySnapshot, Sense, TableauSnapshot } from './types';

export const BB_NODE_LIMIT = 500;
/** Most bound rows on one root-to-node path. */
export const BB_DEPTH_LIMIT = 30;
/** Most tableau cells (rows × columns, summed over every snapshot of every node) built in one search. */
export const BB_WORK_LIMIT = 2_000_000;
/** Most tableau cells kept on the tree for display (the root and the incumbent are always kept). */
export const BB_KEEP_CELLS = 250_000;

export type BBStopReason = 'nodes' | 'depth' | 'size';
export interface BBStop { reason: BBStopReason; limit: number }
export interface BBLimits { depth?: number; work?: number; keep?: number }

const STOP_CODE: Record<BBStopReason, string> = { nodes: 'modm.bb.nodeLimit', depth: 'modm.bb.depthLimit', size: 'modm.bb.sizeLimit' };
const STOP_NOTE: Record<BBStopReason, string> = { nodes: 'modm.note.bbNodeLimit', depth: 'modm.note.bbDepthLimit', size: 'modm.note.bbSizeLimit' };
/** Every note key that says the search stopped early (open branches were never explored). */
export const BB_STOP_NOTES: readonly string[] = Object.values(STOP_NOTE);

/** The step note for an early stop. */
export const bbStopNote = (s: BBStop) => ({ key: STOP_NOTE[s.reason], params: { limit: s.limit } });
/** The issue for an early stop: a warning when an incumbent was found, else the error that ends the method. */
export const bbStopIssue = (s: BBStop, severity: 'warning' | 'error'): Issue =>
  (severity === 'error' ? err : warn)(STOP_CODE[s.reason], { limit: s.limit });

/** Cells in a node's snapshots: the measure the size limits count. */
export const snapshotCells = (its: (TableauSnapshot | PrioritySnapshot)[]): number =>
  its.reduce((s, it) => s + it.body.length * (it.body[0]?.length ?? 0), 0);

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
  /** Set when a limit stopped the search early (see the file comment). */
  stop?: BBStop;
  /** One warning (`modm.bb.nodeLimit | depthLimit | sizeLimit`) when `stop` is set. */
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
  limits: BBLimits = {},
): BBOutcome<T> {
  const maxDepth = limits.depth ?? BB_DEPTH_LIMIT;
  const maxWork = limits.work ?? BB_WORK_LIMIT;
  const keepCells = limits.keep ?? BB_KEEP_CELLS;
  let nodes = 0;
  let work = 0;
  let kept = 0;
  let depthHit = false;
  let stop: BBStop | undefined;
  /** `restored`: the incumbent keeps its tableaux only because it is the incumbent. */
  let best: { relax: T; node: BBNode; restored: boolean } | undefined;
  let cols = 0;

  const solveNode = (bounds: Bound[]): { node: BBNode; relax: T } => {
    const relax = solveRelaxed(boundRows(bounds, cols));
    const cells = snapshotCells(relax.iterations);
    work += cells;
    const keep = nodes === 0 || kept + cells <= keepCells;
    if (keep) kept += cells;
    const node: BBNode = {
      id: String(nodes++),
      bounds: bounds.map((b) => ({ var: b.var, rel: b.rel, value: toNumber(b.value) })),
      relaxation: {
        status: relax.status,
        ...(relax.x ? { x: relax.x.map(toNumber) } : {}),
        ...(relax.value ? { value: relax.value.map(toNumber) } : {}),
      },
      children: [],
      iterations: keep ? relax.iterations : [],
      ...(keep ? {} : { tableauxDropped: true }),
    };
    return { node, relax };
  };

  const pending: { parent?: BBNode; bounds: Bound[] }[] = [{ bounds: [] }];
  let root: { node: BBNode; relax: T } | undefined;

  while (pending.length) {
    if (nodes >= maxNodes) {
      stop = { reason: 'nodes', limit: maxNodes };
      break;
    }
    if (work >= maxWork) {
      stop = { reason: 'size', limit: maxWork };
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
      if (best) {
        delete best.node.incumbent;
        if (best.restored) {
          best.node.iterations = [];
          best.node.tableauxDropped = true;
        }
      }
      node.incumbent = true;
      const restored = node.tableauxDropped === true;
      if (restored) {
        node.iterations = relax.iterations;
        delete node.tableauxDropped;
      }
      best = { relax, node, restored };
      continue;
    }
    node.branchVar = j;
    if (bounds.length >= maxDepth) {
      // too deep: left unexplored (each bound row makes every later tableau larger)
      depthHit = true;
      continue;
    }
    const lo = floorQ(relax.x![j]!);
    // pushed in reverse: the ≤ floor child is explored first
    pending.push({ parent: node, bounds: [...bounds, { var: j, rel: '>=', value: q(lo.n + 1n) }] });
    pending.push({ parent: node, bounds: [...bounds, { var: j, rel: '<=', value: lo }] });
  }
  if (!stop && depthHit) stop = { reason: 'depth', limit: maxDepth };

  return {
    ...(best ? { best: best.relax } : {}),
    rootStatus: root!.relax.status,
    tree: root!.node,
    nodes,
    ...(stop ? { stop } : {}),
    issues: stop ? [bbStopIssue(stop, 'warning')] : [],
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
