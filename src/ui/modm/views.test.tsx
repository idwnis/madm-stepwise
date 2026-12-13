// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '../../i18n';
import i18n, { labelText } from '../../i18n';
import { SettingsProvider } from '../settings';
import { solveModm } from '../../engine/modm';
import { ex2_12 } from '../../engine/modm/__fixtures__/ch2';
import type { BBNode, PrioritySnapshot } from '../../engine/modm/types';
import { TableauTable, levelSumText } from './TableauTable';
import { BBTree } from './BBTree';
import { modmParams, withProblemNotes } from './ModmSolutionView';
import { RegionPlot, plotFrame } from './RegionPlot';
import { loc } from './format';
import { formatQ, q, type Q } from '../../engine/modm/rational';
import { cornerTable, regionPlot } from '../../engine/modm/geometry2d';
import { ex2_1a, ex2_2, ex2_3, ex2_13 } from '../../engine/modm/__fixtures__/ch2';
import { act, fireEvent } from '@testing-library/react';
import { MODM_SAMPLES } from '../../samples/ch2';
import { runModm } from '../../problem/modm/run';

beforeEach(() => { cleanup(); localStorage.clear(); });
const wrap = (el: React.ReactNode) => render(<SettingsProvider>{el}</SettingsProvider>);
const t = (k: string) => i18n.t(k);

describe('tableau rule labels', () => {
  const snap = solveModm(ex2_12.model, { id: 'goal', mode: 'priorityTableau' }, { rounding: { mode: 'precise' }, artificial: 'bigM' })
    .steps.find((s) => s.tableaux)!.tableaux![0] as PrioritySnapshot;
  it("Bland's rule is labelled with the reason", () => {
    wrap(<TableauTable snap={{ ...snap, rule: 'bland' }} index={0} />);
    expect(screen.getByText(/قاعده‌ی بلند/).closest('p')!.textContent).toMatch(/برای جلوگیری از دور/);
  });
  it('the drive-out pivot is labelled with the reason', () => {
    wrap(<TableauTable snap={{ ...snap, rule: 'driveOut' }} index={0} />);
    expect(screen.getByText(/خارج کردن متغیر مصنوعی/).closest('p')!.textContent).toMatch(/فاز ۱/);
  });
  it('a snapshot note is shown with locale digits', () => {
    wrap(<TableauTable snap={{ ...snap, notes: [{ key: 'modm.note.redundantRow', params: { row: 2 } }] }} index={0} />);
    expect(screen.getByText(/سطر ۲ فقط قیدهای دیگر را تکرار/)).toBeTruthy();
  });
  it('ineligible rows show — in the ratio column; P₀ … P₄ label the Cj − Zj rows', () => {
    wrap(<TableauTable snap={snap} index={0} />);
    expect(screen.getAllByRole('rowheader', { name: 'P₀' }).length).toBe(2);
    expect(screen.getAllByRole('rowheader', { name: 'P₄' }).length).toBe(2);
    // the first Ex 2-12 pivot (x1) has ineligible rows: they must show up, and each shows —
    const ineligible = snap.ratios!.filter((r) => r === null).length;
    expect(ineligible).toBeGreaterThan(0);
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(ineligible);
  });
});

describe('branch-and-bound tree at the node cap', () => {
  const node = (id: string, extra: Partial<BBNode> = {}): BBNode => ({ id, bounds: [], relaxation: { status: 'optimal', x: [0.5, 1], value: [3] }, children: [], iterations: [], ...extra });
  const tree = node('0', { branchVar: 0, children: [node('1', { bounds: [{ var: 0, rel: '<=', value: 0 }], relaxation: { status: 'optimal', x: [0, 1], value: [2] }, pruned: 'integer', incumbent: true })] });
  it('says the search stopped early and marks the node whose branches were not all explored', () => {
    wrap(<BBTree tree={tree} varNames={['x1', 'x2']} stopped />);
    expect(screen.getByText(/در یکی از سقف‌هایش متوقف شد/).textContent).toMatch(/حذف نشده‌اند/);
    expect(screen.getAllByText(/همه‌ی شاخه‌های این گره بررسی نشدند/).length).toBe(1);
  });
  it('without the cap there is no such note', () => {
    wrap(<BBTree tree={tree} varNames={['x1', 'x2']} stopped={false} />);
    expect(screen.queryByText(/در یکی از سقف‌هایش متوقف شد/)).toBeNull();
  });
  it('a node whose tableaux were dropped says so instead of offering them', () => {
    wrap(<BBTree tree={node('0', { tableauxDropped: true })} varNames={['x1', 'x2']} stopped={false} />);
    expect(screen.getByText(/برای صرفه‌جویی در حافظه/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /جدول/ })).toBeNull();
  });
});

describe('display fixes', () => {
  it('priority keys P<k> are labelled P₁ …; QP iteration labels are plain numbers', () => {
    expect(labelText({ kind: 'key', key: 'P4' }, { alternatives: [], criteria: [] }, t, 'fa')).toBe('P₄');
    expect(labelText({ kind: 'key', key: 'n.3' }, { alternatives: [], criteria: [] }, t, 'fa')).toBe('۳');
  });
  it('ideal indices are shown 1-based and name an unnamed objective', () => {
    expect(modmParams({ objective: 'low', index: 1 }, 'en')).toEqual({ objective: 'low', index: 2 });
    expect(modmParams({ objective: '', index: 0 }, 'en')).toEqual({ objective: 'f1', index: 1 });
    expect(modmParams({ achievement: 'P1 = 0, P4 = 11/2' }, 'fa')).toEqual({ achievement: '\u2066P₁ = ۰, P₄ = ۱۱/۲\u2069' });
  });
});

describe('format', () => {
  it('loc: Persian digits, Persian decimal separator, true minus', () => {
    expect(loc('0.333', 'fa')).toBe('۰٫۳۳۳');
    expect(loc('-14', 'fa')).toBe('−۱۴');
    expect(loc('-1.5', 'en')).toBe('−1.5');
    expect(loc('11/2', 'fa')).toBe('۱۱/۲');
  });
});

describe('RegionPlot', () => {
  const status = () => screen.getByRole('status', { name: /نقطه‌ی انتخاب‌شده/ }).textContent ?? '';
  for (const [name, m] of [['Ex 2-2', ex2_2.model], ['Ex 2-3', ex2_3.model]] as const) {
    it(`${name}: every corner button reports the plot's own status`, async () => {
      const plot = regionPlot(m);
      wrap(<RegionPlot plot={plot} model={m} />);
      for (const c of cornerTable(m)) {
        const btn = screen.getAllByRole('button').find((b) => b.textContent?.startsWith(`${c.name} `))!;
        await act(async () => { fireEvent.click(btn); });
        expect(status(), `${name} ${c.name}`).toContain(i18n.t(`modm.plot.status.${c.status}`));
      }
    });
  }

  it('Ex 2-12: at an unmeetable level the last non-empty region stays shown', async () => {
    const plot = regionPlot(ex2_12.model);
    expect(plot.polygons.find((p) => p.level === 4)!.points).toEqual([]);
    const { container } = wrap(<RegionPlot plot={plot} model={ex2_12.model} />);
    expect(container.querySelector('polygon[data-level="3"]')).toBeTruthy();
    await act(async () => { fireEvent.change(screen.getByRole('slider'), { target: { value: '2' } }); });
    expect(container.querySelector('polygon[data-level="2"]')).toBeTruthy();
    expect(container.querySelector('polygon[data-level="3"]')).toBeNull();
  });

  it('Ex 2-13: the top level is a segment (equality goal) and is drawn as one', () => {
    const plot = regionPlot(ex2_13.model);
    expect(plot.polygons.map((p) => p.points.length)).toEqual([5, 6, 5, 4, 0, 2]);
    const { container } = wrap(<RegionPlot plot={plot} model={ex2_13.model} />);
    const seg = container.querySelector('[data-level="5"]');
    expect(seg?.tagName).toBe('line');
    expect(screen.queryByText(/ناحیه‌ی سطح قبل باقی می‌ماند/)).toBeNull();
  });

  it('Ex 2-13: the empty level 4 falls back to level 3 with the note', async () => {
    const { container } = wrap(<RegionPlot plot={regionPlot(ex2_13.model)} model={ex2_13.model} />);
    await act(async () => { fireEvent.change(screen.getByRole('slider'), { target: { value: '4' } }); });
    expect(container.querySelector('polygon[data-level="3"]')).toBeTruthy();
    expect(screen.getByText(/ناحیه‌ی سطح قبل باقی می‌ماند/)).toBeTruthy();
  });

  describe('an empty top level falls back onto a segment or a point', () => {
    const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const synthetic = (level1: [number, number][]) => ({
      lines: [{ label: 'g1', a: 0, b: 1, c: 3, kind: 'goal' as const }],
      polygons: [{ level: 0, points: square }, { level: 1, points: level1 }, { level: 2, points: [] as [number, number][] }],
      corners: [],
      box: { xMax: 12, yMax: 12 },
    });
    it('level 1 is a segment: drawn as a line, with the note', () => {
      const { container } = wrap(<RegionPlot plot={synthetic([[2, 3], [8, 3]])} />);
      const seg = container.querySelector('[data-level="1"]');
      expect(seg?.tagName).toBe('line');
      expect(container.querySelector('[data-level="2"]')).toBeNull();
      expect(screen.getByText(/ناحیه‌ی سطح قبل باقی می‌ماند/)).toBeTruthy();
    });
    it('level 1 is a single point: drawn as a dot, with the note', () => {
      const { container } = wrap(<RegionPlot plot={synthetic([[4, 5]])} />);
      expect(container.querySelector('[data-level="1"]')?.tagName).toBe('circle');
      expect(container.querySelector('[data-level="2"]')).toBeNull();
      expect(screen.getByText(/ناحیه‌ی سطح قبل باقی می‌ماند/)).toBeTruthy();
    });
  });

  it('a line with a = b = 0 draws nothing and does not break the plot', () => {
    const plot = {
      lines: [{ label: 'void', a: 0, b: 0, c: 5, kind: 'system' as const }, { label: 'ok', a: 1, b: 1, c: 8, kind: 'system' as const }],
      polygons: [{ level: 0, points: [[0, 0], [8, 0], [0, 8]] as [number, number][] }],
      corners: [],
      box: { xMax: 10, yMax: 10 },
    };
    const { container } = wrap(<RegionPlot plot={plot} />);
    const labels = [...container.querySelectorAll('text')].map((x) => x.textContent);
    expect(labels).toContain('ok');
    expect(labels).not.toContain('void');
    expect(container.innerHTML).not.toContain('NaN');
  });

  it('a click left of the x₂ axis is outside, not clamped onto it', async () => {
    const plot = regionPlot(ex2_1a.model);
    wrap(<RegionPlot plot={plot} model={ex2_1a.model} />);
    const svg = screen.getByRole('img');
    const f = plotFrame(plot.box);
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: f.width, height: f.height, right: f.width, bottom: f.height, x: 0, y: 0, toJSON: () => ({}) });
    await act(async () => { fireEvent.click(svg, { clientX: f.sx(-0.5), clientY: f.sy(1) }); });
    expect(status()).toContain(i18n.t('modm.plot.status.outside'));
  });
});

describe('list params in Persian prose (bounds, weights, ideals)', () => {
  const LRI = '⁦', FSI = '⁨', PDI = '⁩';
  const explain = (id: string) => {
    const s = MODM_SAMPLES.find((x) => x.id === id)!;
    const r = runModm(s.problem('fa'), { rounding: { mode: 'precise' }, artificial: 'bigM' });
    const steps = r.outcome!.steps;
    return modmParams(steps.find((x) => ['bounds', 'weights', 'ideals'].some((k) => x.explanation.params[k] !== undefined))!.explanation.params, 'fa')!;
  };
  it('Ex 2-2 bound: ≥ symbol, Persian digits, the item in its own LTR isolate with the name isolated', () => {
    expect(explain('ex2-2').bounds).toBe(`${LRI}${FSI}سود${PDI} ≥ ۱۸${PDI}`);
  });
  it('Ex 2-3 weights: each weight in its own isolate, Persian comma between them', () => {
    expect(explain('ex2-3').weights).toBe(`${LRI}۳/۴${PDI}، ${LRI}۱/۴${PDI}`);
  });
  it('Ex 2-5 ideals: one isolate per item, Persian digits, Persian semicolon', () => {
    expect(explain('ex2-5').ideals).toBe(`${LRI}${FSI}سود${PDI}* = ۱۳۰۰۰۰۰${PDI}؛ ${LRI}${FSI}تعداد A${PDI}* = ۲۵۰${PDI}`);
  });
  it('English keeps Latin digits and plain separators, still one isolate per item', () => {
    const s = MODM_SAMPLES.find((x) => x.id === 'ex2-2')!;
    const r = runModm(s.problem('en'), { rounding: { mode: 'precise' }, artificial: 'bigM' });
    const p = r.outcome!.steps.find((x) => x.explanation.params.bounds !== undefined)!.explanation.params;
    expect(modmParams(p, 'en')!.bounds).toBe(`${LRI}${FSI}Profit${PDI} ≥ 18${PDI}`);
  });
});

describe('a sample\'s book notes', () => {
  const s = MODM_SAMPLES.find((x) => x.id === 'ex2-12')!;
  const p = s.problem('fa');
  const steps = runModm(p, { rounding: { mode: 'precise' } }).outcome!.steps;
  const count = (st: typeof steps, id: string, key: string) => st.find((x) => x.id === id)!.notes?.filter((n) => n.key === key).length ?? 0;
  it('are shown on the model step (step 1) and the result step, once each', () => {
    const key = p.notes![0]!;
    const out = withProblemNotes(steps, p.notes!);
    expect(out[0]!.id).toBe('model');
    expect(count(out, 'model', key)).toBe(1);
    expect(count(out, 'result', key)).toBe(1);
  });
  it('a note a step already has is not added again', () => {
    const key = p.notes![0]!;
    const once = withProblemNotes(steps, p.notes!);
    expect(count(withProblemNotes(once, p.notes!), 'model', key)).toBe(1);
    expect(withProblemNotes(steps, [])).toBe(steps);
  });
});

describe('note and step params in prose', () => {
  const LRI = '\u2066', FSI = '\u2068', PDI = '\u2069';
  it('in Persian, names (objective, variable, goal) get a first-strong isolate; English keeps them plain', () => {
    expect(modmParams({ objective: 'سود' }, 'fa')!.objective).toBe(`${FSI}سود${PDI}`);
    expect(modmParams({ variable: 'x1', decimals: 2 }, 'fa')).toEqual({ variable: `${FSI}x1${PDI}`, decimals: 2 });
    expect(modmParams({ goal: 'G2' }, 'fa')!.goal).toBe(`${FSI}G2${PDI}`);
    expect(modmParams({ goal: 'G2', order: 'f1 > f2' }, 'en')).toEqual({ goal: 'G2', order: 'f1 > f2' });
  });
  it('an unnamed ideal objective (index only) is isolated too', () => {
    expect(modmParams({ index: 0 }, 'fa')).toEqual({ index: 1, objective: `${FSI}f1${PDI}` });
  });
  it('the lexicographic order is one LTR run with each name isolated', () => {
    expect(modmParams({ order: 'سود > هزینه' }, 'fa')!.order).toBe(`${LRI}${FSI}سود${PDI} > ${FSI}هزینه${PDI}${PDI}`);
  });
  it('the QP starting vertex gets Persian digits in an LTR isolate', () => {
    expect(modmParams({ x: '1.5, -2' }, 'fa')!.x).toBe(`${LRI}۱٫۵, −۲${PDI}`);
  });
  it('a snapshot note names its variable in a first-strong isolate', () => {
    const snap = solveModm(ex2_12.model, { id: 'goal', mode: 'priorityTableau' }, { rounding: { mode: 'precise' }, artificial: 'bigM' })
      .steps.find((s) => s.tableaux)!.tableaux![0]!;
    wrap(<TableauTable snap={{ ...snap, notes: [{ key: 'modm.note.roundedToZero', params: { variable: 'سود', decimals: 2 } }] }} index={0} />);
    expect(screen.getByText(/با گرد کردن تا ۲ رقم اعشار/).textContent).toContain(`${FSI}سود${PDI}`);
  });
});

describe('levelSumText (Cj / CB of a goal tableau)', () => {
  const f = (x: Q) => loc(formatQ(x, 4), 'en');
  const P = [1, 2, 3, 4];
  it('signs go between the terms, a weight of ±1 prints bare', () => {
    expect(levelSumText([q(1), q(-1), q(3), q(-6)], P, f, '0')).toBe('P₁ − P₂ + 3P₃ − 6P₄');
  });
  it('a leading negative weight has a minus and no plus', () => {
    expect(levelSumText([q(0), q(-1), q(0), q(2)], P, f, '0')).toBe('−P₂ + 2P₄');
    expect(levelSumText([q(-5, 2)], P, f, '0')).toBe('−5/2P₁');
  });
  it('all zero gives the zero text', () => {
    expect(levelSumText([q(0), q(0)], P, f, '۰')).toBe('۰');
  });
});
