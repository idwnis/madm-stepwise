// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import i18n, { type Lang } from '../../i18n';
import { SAMPLES } from '../../samples';
import { MODM_SAMPLES } from '../../samples/ch2';
import { blankProblem, type Problem } from '../../problem/model';
import { emptyModm } from '../../problem/modm/model';
import { runProblem } from '../../problem/run';
import { runModm } from '../../problem/modm/run';
import type { Ctx, ReportDoc } from '../doc';
import { isWide } from '../doc';
import { madmReport, robustness } from '../madm';
import { modmReport } from '../modm';
import { obfuscate, reportDocx } from '../docx';
import { inputSheets, templateBook } from '../template';
import { reportWorkbook } from '../workbook';
import { readProblem } from '../importSheet';
import { omml } from '../ooxml/omml';
import { segments } from '../ooxml/xml';
import { readXlsx } from '../ooxml/readXlsx';
import { sheetNames, writeXlsx, type Sheet, type XCell } from '../ooxml/xlsx';

const LANGS: Lang[] = ['fa', 'en'];
const ctx = (lang: Lang): Ctx => ({ t: i18n.getFixedT(lang), lang, shown: 3, rounded: true });
const OPTS = { rounding: { mode: 'rounded' as const, decimals: 3 } };
const current = { madm: blankProblem({ alt: () => 'a', crit: () => 'c' }), modm: emptyModm() };
const labels = { summary: 'Summary', formulas: '' };

const madm = (id: string, lang: Lang, detail: 'summary' | 'full' = 'full', patch: Partial<Problem> = {}) => {
  const p = { ...SAMPLES.find((s) => s.id === id)!.problem(lang), ...patch };
  const run = runProblem(p, OPTS);
  return { p, doc: madmReport(p, run, ctx(lang), { detail, title: 'T', author: 'A' }), run };
};
const modm = (id: string, lang: Lang, detail: 'summary' | 'full' = 'full') => {
  const p = MODM_SAMPLES.find((s) => s.id === id)!.problem(lang);
  return { p, doc: modmReport(p, runModm(p, OPTS), ctx(lang), { detail })! };
};
let built: ReportDoc[] | undefined;
/** every sample in both languages, built once */
const docs = (): ReportDoc[] => built ??= LANGS.flatMap((l) => [...SAMPLES.map((s) => madm(s.id, l).doc), ...MODM_SAMPLES.map((s) => modm(s.id, l).doc)]);
const texts = (d: ReportDoc): string[] => [d.title, ...Object.values(d.verdict), d.stepsTitle, d.footer, ...d.sections.flatMap((s) => [s.title, ...s.blocks.flatMap((b) => (
  b.type === 'table' ? [b.caption ?? '', ...b.head.map((c) => c.text), ...b.rows.flat().map((c) => c.text), ...(b.legend ?? []).map((x) => x.text)]
    : b.type === 'list' ? b.items : b.type === 'bars' ? b.items.flatMap((i) => [i.label, i.text]) : b.type === 'image' ? [b.alt, ...b.notes] : b.type === 'formula' ? [b.label ?? ''] : [b.text]))])];
const wellFormed = (xml: string) => new DOMParser().parseFromString(xml, 'text/xml').getElementsByTagName('parsererror').length === 0;
const font = { regular: new Uint8Array(readFileSync('src/assets/fonts/Vazirmatn-Regular.ttf')), bold: new Uint8Array(readFileSync('src/assets/fonts/Vazirmatn-Bold.ttf')) };
const PNG = new Uint8Array([137, 80, 78, 71]);
const pngs = (d: ReportDoc) => new Map(d.sections.flatMap((s) => s.blocks).flatMap((b) => (b.type === 'image' ? [[b.svg, PNG] as const] : [])));

describe('report document', { timeout: 30_000 }, () => {
  it('every sample, both languages: no raw keys, no holes, every row as wide as its head', () => {
    for (const d of docs()) {
      for (const x of texts(d)) expect(x, x).not.toMatch(/undefined|\{\{|NaN|^(modm|export|report|editor|step|sheet)\.[\w.]+$/);
      for (const b of d.sections.flatMap((s) => s.blocks)) if (b.type === 'table') for (const r of b.rows) expect(r.length).toBe(b.head.length);
    }
  });
  it('the investment exercise: ranks and winners as solved', () => {
    const { doc, p } = madm('company', 'en', 'summary');
    const t = doc.sections.find((s) => s.id === 'ranking')!.blocks.find((b) => b.type === 'table')!;
    const row = (i: number) => t.rows.find((r) => r[0]!.text === p.alternatives[i])!.filter((_, j) => j % 2 === 1).map((c) => c.value);
    expect(row(0)).toEqual([2, 1, 1, expect.closeTo(4 / 3, 2)]);
    expect(row(3)).toEqual([1, 2, 1, expect.closeTo(4 / 3, 2)]);
    expect(doc.verdict.title).toContain(p.alternatives[0]);
    expect(doc.sections.every((s) => s.part === 'main')).toBe(true);
  });
  it('ELECTRE, mean rank, Borda and Copeland name both companies that share first place', () => {
    for (const [lang, ends] of [
      ['fa', ['هم‌رتبه‌ی اول‌اند', 'مشترکاً بهترین میانگین', 'مشترکاً بیشترین بُرد', 'مشترکاً بیشترین امتیاز']],
      ['en', ['share first place', 'share the best mean', 'share the most wins', 'share the highest score']],
    ] as const) {
      const { doc, p } = madm('company', lang);
      const names = [0, 3].map((i) => p.alternatives[i]).join(i18n.getFixedT(lang)('list.sep'));
      for (const end of ends) expect(texts(doc).some((x) => x.includes(`${names} ${end}`)), end).toBe(true);
    }
  });
  it('robustness joins the report once computed', () => {
    const { p, run } = madm('cars-topsis', 'en', 'summary');
    const d = madmReport(p, run, ctx('en'), { detail: 'summary', robust: robustness(p, run, OPTS) });
    expect(d.sections.map((s) => s.id)).toContain('robustness');
  });
});

describe('text runs', () => {
  it('isolates become runs of their own direction, symbols real subscripts', () => {
    expect(segments('وزن \u2066x₁ ≥ ۳\u2069 است', true)).toEqual([
      { text: 'وزن ', rtl: true }, { text: 'x', rtl: false }, { text: '1', rtl: false, pos: 'sub' }, { text: ' ≥ ۳', rtl: false }, { text: ' است', rtl: true },
    ]);
    expect(segments('E_j', false)).toEqual([{ text: 'E', rtl: false, italic: true }, { text: 'j', rtl: false, pos: 'sub' }]);
    expect(segments('\u2066\u2068سود\u2069 = ۵\u2069', true)).toEqual([{ text: 'سود', rtl: true }, { text: ' = ۵', rtl: false }]);
  });
});

describe('Word equations', { timeout: 30_000 }, () => {
  it('every formula of every sample converts and keeps its digits', () => {
    const seen = new Set(docs().flatMap((d) => d.sections.flatMap((s) => s.blocks.flatMap((b) => (b.type === 'formula' ? b.latex : [])))));
    expect(seen.size).toBeGreaterThan(500);
    const ns = 'xmlns:m="m" xmlns:w="w"';
    for (const l of seen) {
      const x = omml(l, 'en');
      expect(wellFormed(x.replace('<m:oMath>', `<m:oMath ${ns}>`)), l).toBe(true);
      const digits = (s: string) => (s.match(/\d/g) ?? []).sort().join('');
      expect(digits([...x.matchAll(/<m:t[^>]*>([^<]*)<\/m:t>/g)].map((m) => m[1]).join('')), l).toBe(digits(l));
    }
  });
  it('a sum holds its terms; Persian output has Persian digits', () => {
    expect(omml('S_i = \\sum_{j=1}^{n} w_j r_{ij} + 1', 'en')).toMatch(/<m:nary>.*<m:sub>.*<m:sup>.*<m:e>.+<\/m:e><\/m:nary>/);
    expect(omml('\\frac{1.5}{2}', 'fa')).toContain('۱٫۵');
  });
});

describe('Word file', { timeout: 30_000 }, () => {
  const parts = (d: ReportDoc) => unzipSync(reportDocx(d, { fonts: font, png: pngs(d) }));
  it('parts are well-formed, relationships resolve, the font is whole', () => {
    for (const d of [madm('company', 'fa').doc, modm('ex2-9', 'fa').doc, modm('ex2-1a', 'en').doc]) {
      const z = parts(d);
      for (const [k, v] of Object.entries(z)) if (/\.(xml|rels)$/.test(k)) expect(wellFormed(strFromU8(v)), k).toBe(true);
      const doc = strFromU8(z['word/document.xml']!);
      const rels = strFromU8(z['word/_rels/document.xml.rels']!);
      for (const m of doc.matchAll(/r:(?:embed|id)="([^"]+)"/g)) expect(rels).toContain(`Id="${m[1]}"`);
      for (const m of rels.matchAll(/Target="([^"]+)"/g)) expect(z[`word/${m[1]}`], m[1]).toBeTruthy();
      expect(doc.includes('<w:bidiVisual/>')).toBe(d.lang === 'fa');
      expect(doc.includes('w:orient="landscape"')).toBe(isWide(d.sections.filter((s) => s.part === 'steps')));
    }
    const key = '{5C0A7D11-3B52-4E8E-9A64-2F1D7C6B8E01}';
    expect(obfuscate(obfuscate(font.regular, key), key)).toEqual(font.regular);
  });
  it('names with special characters stay readable', () => {
    const { doc } = madm('cars-topsis', 'en', 'full', { alternatives: ['A & B <1>', '"q"\u0007', "it's", 'd'] });
    const x = strFromU8(parts(doc)['word/document.xml']!);
    expect(wellFormed(x)).toBe(true);
    expect(x).toContain('A &amp; B &lt;1&gt;');
  });
});

describe('Excel files', () => {
  it('sheet names are legal and unique', () => {
    expect(sheetNames(['a/b:c', 'a b c', "'x'", '', 'y'.repeat(40), 'y'.repeat(40)])).toEqual(['a b c', 'a b c 2', 'x', 'Sheet', 'y'.repeat(31), `${'y'.repeat(29)} 2`]);
  });
  it('the exported report keeps numbers as numbers and opens again as the same problem', () => {
    for (const lang of LANGS) {
      const { p, doc } = madm('company', lang);
      const bytes = reportWorkbook(doc, inputSheets(p, ctx(lang)), pngs(doc), 3, labels);
      for (const [k, v] of Object.entries(unzipSync(bytes))) if (/\.(xml|rels)$/.test(k)) expect(wellFormed(strFromU8(v)), k).toBe(true);
      const sheets = readXlsx(bytes)!;
      expect(new Set(sheets.map((s) => s.name)).size).toBe(sheets.length);
      const ranking = sheets.find((s) => s.name === doc.sections.find((x) => x.id === 'ranking')!.title)!;
      expect([...ranking.cells.values()].flatMap((r) => [...r.values()]).filter((c) => c.kind === 'number').length).toBe(5 * 7);
      const back = readProblem(bytes, current);
      expect(back.ok && 'values' in back.problem && back.problem.values).toEqual(p.values);
    }
  });
});

describe('reading a filled template', () => {
  const book = (sheets: Sheet[], rtl = false) => writeXlsx({ rtl, font: 'Tahoma', title: '', author: '', sheets });
  it('every sheet is in Vazirmatn; Persian sheets run from the right, English ones from the left', () => {
    for (const lang of LANGS) for (const side of ['madm', 'modm'] as const) {
      const z = unzipSync(templateBook(side, ctx(lang)));
      const faces = [...strFromU8(z['xl/styles.xml']!).matchAll(/<name val="([^"]*)"/g)].map((m) => m[1]);
      expect(new Set(faces)).toEqual(new Set(['Vazirmatn', 'Vazirmatn Medium']));
      for (const [k, v] of Object.entries(z)) if (k.startsWith('xl/worksheets/sheet')) expect(strFromU8(v).includes('rightToLeft="1"'), k).toBe(lang === 'fa');
    }
  });
  it('every sample goes out and comes back the same', () => {
    for (const lang of LANGS) {
      for (const s of SAMPLES) {
        const p = s.problem(lang);
        const r = readProblem(book(inputSheets(p, ctx(lang))), current);
        if (!r.ok || !('values' in r.problem)) throw new Error(`${s.id} ${JSON.stringify(r)}`);
        expect({ a: r.problem.alternatives, c: r.problem.criteria, v: r.problem.values }).toEqual({ a: p.alternatives, c: p.criteria, v: p.values });
      }
      for (const s of MODM_SAMPLES) {
        const p = s.problem(lang);
        const r = readProblem(book(inputSheets(p, ctx(lang))), { ...current, modm: p });
        if (!r.ok || !('system' in r.problem)) throw new Error(`${s.id} ${JSON.stringify(r)}`);
        const { variables, objectives, system, goals, method } = r.problem;
        const g = (x: typeof goals) => x.map((y) => ({ ...y, weightMinus: y.unwantedMinus ? y.weightMinus : '', weightPlus: y.unwantedPlus ? y.weightPlus : '' }));
        expect({ variables, objectives, system, goals: g(goals), method }, s.id).toEqual({ variables: p.variables, objectives: p.objectives, system: p.system, goals: g(p.goals), method: p.method });
      }
    }
  });
  it('the empty template asks for data; its example is not taken for it', () => {
    for (const lang of LANGS) {
      expect(readProblem(templateBook('madm', ctx(lang)), current)).toMatchObject({ ok: false, errors: [{ code: 'import.err.empty' }] });
      expect(readProblem(templateBook('modm', ctx(lang)), current)).toMatchObject({ ok: false, errors: [{ code: 'import.err.emptyModel' }] });
    }
  });

  const cells = (rows: (string | number | XCell | null)[][]): Sheet => ({ name: 'Anything', cols: [], rows: rows.map((r) => ({ cells: r.map((v) => (v === null || typeof v === 'object' ? v : { v })) })) });
  const madmRows = (body: (string | number | XCell | null)[][], weight: (string | number)[] = ['', '']) => cells([
    [], ['شاخص', 'قیمت', 'کیفیت'], ['نوع', 'كمی', 'کیفی'], ['جهت', 'هزینه', 'سود'], ['رنج امتیاز', '', '۱ تا ۲۰'], ['وزن', ...weight], ['گزینه‌ها و مقدارها'], [], ...body,
  ]);
  it('Persian and Arabic digits, blank rows, own ranges, weights', () => {
    const r = readProblem(book([madmRows([['الف', '۱۲٫۵', '٧'], [], ['ب', 0.28000000000000003, 20]], [0.4, '۰٫۶'])]), current);
    if (!r.ok || !('values' in r.problem)) throw new Error(JSON.stringify(r));
    expect(r.problem.criteria).toMatchObject([{ kind: 'quantitative', direction: 'negative' }, { kind: 'qualitative', direction: 'positive', range: { min: 1, max: 20 } }]);
    expect(r.problem.alternatives).toEqual(['الف', 'ب']);
    expect(r.problem.weights.kind).toBe('direct');
    const solved = runProblem(r.problem, OPTS);
    expect(solved.cellErrors).toEqual([]);
    expect(solved.results.length).toBe(2);
  });
  it('names the cell of each mistake', () => {
    const date: XCell = { v: 45000, s: { format: 'd/m/yyyy' } };
    const r = readProblem(book([madmRows([['الف', date, 25], [null, 'abc', 3]], [1, ''])]), current);
    expect(r).toMatchObject({ ok: false, sheet: 'Anything' });
    expect(!r.ok && r.errors.map((e) => `${e.cell} ${e.code.split('.').pop()}`).sort()).toEqual(['A10 altName', 'B10 number', 'B9 date', 'C6 weightMissing', 'C9 outOfRange']);
  });
  it('a file that is not a workbook, and one without the labels', () => {
    expect(readProblem(new Uint8Array([1, 2, 3]), current)).toMatchObject({ ok: false, errors: [{ code: 'import.err.file' }] });
    expect(readProblem(book([cells([['a', 1]])]), current)).toMatchObject({ ok: false, errors: [{ code: 'import.err.layout' }] });
  });
  it('MODM: signs, blanks as zero, unwanted sides from the sign, unused columns left out', () => {
    const r = readProblem(book([cells([
      ['Row type', 'Name', 'max/min or sign', 'Right-hand side or target', 'Priority', 'Weight d−', 'Weight d+', 'x1', 'x2', 'x3'],
      ['Variable type', '', '', '', '', '', '', 'Integer', 'Continuous', 'Continuous'],
      ['Constraint', '', '<=', 10, '', '', '', 1, 1], ['Goal', 'Profit', '≥', '۱۲', 2, '', '', 3, ''], ['Goal', '', '=', 4, 1, '', 5, '', 1],
    ])]), current);
    if (!r.ok || !('system' in r.problem)) throw new Error(JSON.stringify(r));
    expect(r.problem.variables).toEqual([{ name: 'x1', integer: true }, { name: 'x2', integer: false }]);
    expect(r.problem.goals).toMatchObject([{ name: 'Profit', coeffs: ['3', '0'], unwantedMinus: true, unwantedPlus: false, priority: 2 }, { name: 'G2', unwantedMinus: false, unwantedPlus: true, weightPlus: '5' }]);
    expect(r.problem.method.id).toBe('goal');
    expect(runModm(r.problem, OPTS).outcome?.ok).toBe(true);
  });
});
