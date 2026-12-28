/**
 * A filled Excel template → a problem. The sheet is found by its labels (either language), so blank rows, moved
 * columns or a renamed sheet do no harm. On any error nothing is returned but the list of cells to fix.
 */
import i18n, { type Lang } from '../i18n';
import { blankProblem, identity, parseNumber, type Problem, type ProblemCriterion } from '../problem/model';
import { emptyModm, type ModmProblem, type ModmProblemGoal } from '../problem/modm/model';
import { parseRange } from '../problem/ranges';
import { parseQ } from '../engine/modm/rational';
import { toScaleLabel } from '../ui/editor/labels';
import { MODEL_COLS } from './template';
import { ref } from './ooxml/xlsx';
import { readXlsx, type ReadCell, type ReadSheet } from './ooxml/readXlsx';

export interface SheetError { /** "D7", or '' for the file as a whole */ cell: string; code: string; params?: Record<string, string> }
export type ImportResult = { ok: true; problem: Problem | ModmProblem; sheet: string } | { ok: false; sheet?: string; errors: SheetError[] };

const LANGS: Lang[] = ['fa', 'en'];
const say = (key: string) => LANGS.map((l) => i18n.getFixedT(l)(key));
/** Labels and words compared without case, half-spaces, vowel marks, Arabic letter forms, or a remark in brackets. */
const norm = (s: string) => s.toLowerCase().replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u064b-\u0652\u200b-\u200f\u2066-\u2069\ufeff]/g, '').replace(/\([^)]*\)/g, '').replace(/[\s:*]+/g, '');
const is = (text: string | undefined, ...keys: string[]) => text !== undefined && keys.some((k) => say(k).some((x) => norm(x) === norm(text)));
const oneOf = <T extends string>(text: string, map: Record<T, string[]>): T | null =>
  (Object.keys(map) as T[]).find((k) => map[k].some((x) => norm(x) === norm(text))) ?? null;

const KIND = () => ({ quantitative: [...say('kind.quantitative'), 'numeric', 'عددی'], qualitative: say('kind.qualitative') });
const DIRECTION = () => ({ positive: [...say('direction.short.positive'), ...say('direction.positive'), 'positive', 'max', '+', 'مثبت', 'سود'], negative: [...say('direction.short.negative'), ...say('direction.negative'), 'negative', 'min', '-', '−', 'منفی', 'هزینه'] });
const REL = { '<=': ['≤', '<=', '=<', '<'], '>=': ['≥', '>=', '=>', '>'], '=': ['='] };
const SENSE = { max: ['max', 'maximize', 'بیشینه', 'حداکثر'], min: ['min', 'minimize', 'کمینه', 'حداقل'] };

class View {
  readonly rows: number[];
  constructor(readonly s: ReadSheet) { this.rows = [...s.cells.keys()].sort((a, b) => a - b); }
  at(i: number, j: number): ReadCell | undefined { return this.s.cells.get(i)?.get(j); }
  text(i: number, j: number) { return this.at(i, j)?.text ?? ''; }
  find(key: string): [number, number] | null {
    for (const i of this.rows) for (const [j, c] of this.s.cells.get(i)!) if (is(c.text, key)) return [i, j];
    return null;
  }
  /** columns with anything in the given rows, from `from` on */
  cols(rows: number[], from: number) { return [...new Set(rows.flatMap((i) => [...(this.s.cells.get(i)?.keys() ?? [])]))].filter((j) => j >= from).sort((a, b) => a - b); }
}

/** A number cell as the editor keeps it (text), or the message key of what is wrong. */
function numberText(c: ReadCell, ok: (s: string) => boolean): { text: string } | { code: string } {
  if (c.kind === 'date') return { code: 'import.err.date' };
  if (c.kind === 'error') return { code: 'import.err.formula' };
  return ok(c.text) ? { text: c.text } : { code: 'import.err.number' };
}

function readMadm(v: View, current: Problem): ImportResult {
  const errors: SheetError[] = [];
  const err = (i: number, j: number, code: string, params?: SheetError['params']) => errors.push({ cell: ref(i, j), code, ...(params ? { params } : {}) });
  const [top, left] = v.find('crit')!;
  const rowOf = (key: string) => v.rows.find((i) => i >= top && is(v.text(i, left), key));
  const R = { kind: rowOf('editor.kind'), direction: rowOf('editor.direction'), range: rowOf('editor.range'), unit: rowOf('editor.unit'), weight: rowOf('sheet.weight'), body: rowOf('sheet.alternatives') };
  const lastHead = Math.max(top, ...Object.values(R).filter((x): x is number => x !== undefined));
  const body = v.rows.filter((i) => i > lastHead);
  const cols = v.cols([...v.rows.filter((i) => i >= top && i <= lastHead && i !== R.body), ...body], left + 1);
  const kinds = KIND(), directions = DIRECTION();

  const criteria = cols.map((j): ProblemCriterion => {
    const name = v.text(top, j);
    if (!name) err(top, j, 'import.err.critName');
    const get = (r: number | undefined) => (r === undefined ? '' : v.text(r, j));
    const rangeWord = get(R.range);
    const numbers = rangeWord && !is(rangeWord, 'sheet.bookScale') ? rangeWord.match(/[\d۰-۹٠-٩]+(?:[.٫][\d۰-۹٠-٩]+)?/g) : null;
    const parsed = numbers?.length === 2 ? parseRange(numbers[0]!, numbers[1]!) : null;
    if (rangeWord && !is(rangeWord, 'sheet.bookScale') && (!parsed || typeof parsed === 'string')) err(R.range!, j, 'import.err.range');
    const kindWord = get(R.kind);
    const kind = kindWord ? oneOf(kindWord, kinds) : rangeWord ? 'qualitative' : 'quantitative';
    if (!kind) err(R.kind!, j, 'import.err.kind');
    const dirWord = get(R.direction);
    const direction = dirWord ? oneOf(dirWord, directions) : null;
    if (!direction) err(R.direction ?? top, j, dirWord ? 'import.err.direction' : 'import.err.noDirection', { name: name || ref(top, j) });
    return { name, kind: kind ?? 'quantitative', direction: direction ?? 'positive', unit: get(R.unit), ...(kind === 'qualitative' && parsed && typeof parsed !== 'string' ? { range: parsed } : {}) };
  });

  const values: string[][] = [], alternatives: string[] = [];
  for (const i of body) {
    const name = v.text(i, left);
    if (!name) err(i, left, 'import.err.altName');
    alternatives.push(name);
    values.push(cols.map((j, k) => {
      const c = v.at(i, j);
      if (!c) return '';
      const crit = criteria[k]!;
      if (crit.kind === 'qualitative' && !crit.range) {
        const label = toScaleLabel(c.text);
        if (!label) err(i, j, 'import.err.word', { value: c.text });
        return label ?? '';
      }
      const x = numberText(c, (s) => parseNumber(s) !== null);
      if ('code' in x) { err(i, j, x.code, { value: c.text }); return ''; }
      const at = parseNumber(x.text)!;
      if (crit.range && (at < crit.range.min || at > crit.range.max)) { err(i, j, 'import.err.outOfRange', { min: String(crit.range.min), max: String(crit.range.max) }); return ''; }
      return x.text;
    }));
  }

  const n = cols.length;
  // AHP and ANP need pairwise comparisons, which a sheet does not carry
  const methods = current.methods.filter((m) => m !== 'ahp' && m !== 'anp');
  let direct: string[] | null = null;
  if (R.weight !== undefined && cols.some((j) => v.at(R.weight!, j))) {
    direct = cols.map((j) => {
      const c = v.at(R.weight!, j);
      if (!c) { err(R.weight!, j, 'import.err.weightMissing'); return ''; }
      const x = numberText(c, (s) => (parseNumber(s) ?? -1) >= 0);
      if ('code' in x) { err(R.weight!, j, x.code, { value: c.text }); return ''; }
      return x.text;
    });
  }
  if (errors.length === 0 && (n === 0 || alternatives.length === 0)) errors.push({ cell: '', code: 'import.err.empty' });
  if (errors.length) return { ok: false, sheet: v.s.name, errors };
  const base = blankProblem({ alt: () => '', crit: () => '' });
  return { ok: true, sheet: v.s.name, problem: {
    ...base, alternatives, criteria, values,
    methods: methods.length ? methods : base.methods, normalization: current.normalization, negativeFormula: current.negativeFormula, ahpRevised: current.ahpRevised,
    weights: { ...base.weights, kind: direct ? 'direct' : 'entropy', direct: direct ?? Array<string>(n).fill(''), lambda: Array<string>(n).fill(''), pairwise: identity(n) },
    altPairwise: Array<null>(n).fill(null),
  } };
}

function readModm(v: View, current: ModmProblem): ImportResult {
  const errors: SheetError[] = [];
  const err = (i: number, j: number, code: string, params?: SheetError['params']) => errors.push({ cell: ref(i, j), code, ...(params ? { params } : {}) });
  const [top, left] = v.find('sheet.col.row')!;
  const head = [...v.s.cells.get(top)!].sort((a, b) => a[0] - b[0]);
  const at = Object.fromEntries(MODEL_COLS.map((k) => [k, head.find(([, c]) => is(c.text, k))?.[0]])) as Record<(typeof MODEL_COLS)[number], number | undefined>;
  const known = new Set(Object.values(at));
  const body = v.rows.filter((i) => i > top);
  const typeRow = body.find((i) => is(v.text(i, left), 'sheet.row.variable'));
  const rows = body.filter((i) => i !== typeRow);
  // a template column whose variable has no number anywhere was simply not used
  const cols = v.cols([top, ...rows], left).filter((j) => !known.has(j) && rows.some((i) => v.at(i, j)));
  const kinds = { objective: say('sheet.row.objective'), constraint: say('sheet.row.constraint'), goal: say('sheet.row.goal') };

  const variables = cols.map((j) => {
    const name = v.text(top, j);
    if (!name) err(top, j, 'import.err.varName');
    return { name, integer: typeRow !== undefined && is(v.text(typeRow, j), 'sheet.var.integer') };
  });
  const num = (i: number, j: number | undefined, blank: string | null): string => {
    const c = j === undefined ? undefined : v.at(i, j);
    if (!c) { if (blank === null) err(i, j ?? left, 'import.err.numberMissing'); return blank ?? '0'; }
    const x = numberText(c, (s) => parseQ(s) !== null);
    if ('code' in x) { err(i, j!, x.code, { value: c.text }); return '0'; }
    return x.text;
  };
  const objectives: ModmProblem['objectives'] = [], system: ModmProblem['system'] = [], goals: ModmProblemGoal[] = [];
  const signCol = at['sheet.col.sign'];
  for (const i of rows) {
    const word = v.text(i, left);
    const kind = word ? oneOf(word, kinds) : null;
    if (!kind) { err(i, left, 'import.err.rowType'); continue; }
    const name = at['sheet.col.name'] === undefined ? '' : v.text(i, at['sheet.col.name']);
    const sign = signCol === undefined ? '' : v.text(i, signCol);
    const coeffs = cols.map((j) => num(i, j, '0'));
    if (kind === 'objective') {
      const sense = oneOf(sign, SENSE);
      if (!sense) err(i, signCol ?? left, 'import.err.sense');
      objectives.push({ name: name || `f${objectives.length + 1}`, sense: sense ?? 'max', coeffs });
      continue;
    }
    const rel = (Object.keys(REL) as (keyof typeof REL)[]).find((k) => REL[k].includes(sign.replace(/\s/g, '')));
    if (!rel) err(i, signCol ?? left, 'import.err.rel');
    const rhs = num(i, at['sheet.col.rhs'], null);
    if (kind === 'constraint') { system.push({ coeffs, rel: rel ?? '<=', rhs }); continue; }
    const wm = at['sheet.col.wMinus'], wp = at['sheet.col.wPlus'];
    const minus = wm !== undefined && !!v.at(i, wm), plus = wp !== undefined && !!v.at(i, wp);
    const priority = parseNumber(num(i, at['sheet.col.priority'], '1')) ?? 1;
    if (!Number.isInteger(priority) || priority < 1) err(i, at['sheet.col.priority'] ?? left, 'import.err.priority');
    goals.push({
      name: name || `G${goals.length + 1}`, coeffs, rel: rel ?? '>=', target: rhs, priority: Math.max(1, Math.round(priority)),
      // no weight given: the side the sign makes unwanted, with weight 1
      unwantedMinus: minus || plus ? minus : rel !== '<=', unwantedPlus: minus || plus ? plus : rel !== '>=',
      weightMinus: num(i, wm, '1'), weightPlus: num(i, wp, '1'),
    });
  }
  if (errors.length === 0 && (cols.length === 0 || objectives.length + goals.length === 0)) errors.push({ cell: '', code: 'import.err.emptyModel' });
  if (errors.length) return { ok: false, sheet: v.s.name, errors };

  const k = objectives.length;
  const m = current.method;
  const fits = m.id === 'goal' ? goals.length > 0
    : k > 0 && (m.id === 'weighting' ? m.weights.length === k : m.id === 'lexicographic' ? m.order.length === k : m.id === 'epsConstraint' ? m.keep < k && m.bounds.every((b) => b.objective < k) : true);
  const method: ModmProblem['method'] = goals.length > 0 && (k === 0 || m.id === 'goal') ? (m.id === 'goal' ? m : { id: 'goal', mode: 'both' })
    : fits ? m : { id: 'weighting', weights: objectives.map(() => '1'), normalize: false };
  return { ok: true, sheet: v.s.name, problem: { ...emptyModm(), variables, objectives, system, goals, method, artificial: current.artificial } };
}

/** `current`: the open problems, whose method settings the file does not carry. */
export function readProblem(bytes: Uint8Array, current: { madm: Problem; modm: ModmProblem }): ImportResult {
  const sheets = readXlsx(bytes);
  if (!sheets) return { ok: false, errors: [{ cell: '', code: 'import.err.file' }] };
  const views = sheets.filter((s) => !s.hidden).map((s) => new View(s));
  const kindOf = (v: View) => (v.find('sheet.col.row') ? 'modm' : v.find('crit') && v.find('editor.direction') ? 'madm' : null);
  const found = views.filter((v) => kindOf(v));
  // the filled example is not the user's data, unless it is the only sheet left
  const own = found.find((v) => !is(v.s.name, 'sheet.example')) ?? found[0];
  if (!own) return { ok: false, errors: [{ cell: '', code: 'import.err.layout' }] };
  return kindOf(own) === 'modm' ? readModm(own, current.modm) : readMadm(own, current.madm);
}
