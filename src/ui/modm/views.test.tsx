// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import '../../i18n';
import i18n, { labelText } from '../../i18n';
import { SettingsProvider } from '../settings';
import { solveModm } from '../../engine/modm';
import { ex2_12 } from '../../engine/modm/__fixtures__/ch2';
import type { BBNode, PrioritySnapshot } from '../../engine/modm/types';
import { TableauTable } from './TableauTable';
import { BBTree } from './BBTree';
import { modmParams } from './ModmSolutionView';
import { RegionPlot, plotFrame } from './RegionPlot';
import { loc } from './format';
import { cornerTable, regionPlot } from '../../engine/modm/geometry2d';
import { ex2_1a, ex2_2, ex2_3, ex2_13 } from '../../engine/modm/__fixtures__/ch2';
import { act, fireEvent } from '@testing-library/react';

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
  it('ineligible rows show — in the ratio column; P₀ … P₄ label the Cj − Zj rows', () => {
    wrap(<TableauTable snap={snap} index={0} />);
    expect(screen.getAllByRole('rowheader', { name: 'P₀' }).length).toBe(2);
    expect(screen.getAllByRole('rowheader', { name: 'P₄' }).length).toBe(2);
    if (snap.ratios?.some((r) => r === null)) expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });
});

describe('branch-and-bound tree at the node cap', () => {
  const node = (id: string, extra: Partial<BBNode> = {}): BBNode => ({ id, bounds: [], relaxation: { status: 'optimal', x: [0.5, 1], value: [3] }, children: [], iterations: [], ...extra });
  const tree = node('0', { branchVar: 0, children: [node('1', { bounds: [{ var: 0, rel: '<=', value: 0 }], relaxation: { status: 'optimal', x: [0, 1], value: [2] }, pruned: 'integer', incumbent: true })] });
  it('says the search stopped early and marks the node whose branches were not all explored', () => {
    wrap(<BBTree tree={tree} varNames={['x1', 'x2']} stopped />);
    expect(screen.getByText(/سقف تعداد گره‌ها/).textContent).toMatch(/حذف نشده‌اند/);
    expect(screen.getAllByText(/همه‌ی شاخه‌های این گره بررسی نشدند/).length).toBe(1);
  });
  it('without the cap there is no such note', () => {
    wrap(<BBTree tree={tree} varNames={['x1', 'x2']} stopped={false} />);
    expect(screen.queryByText(/سقف تعداد گره‌ها/)).toBeNull();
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
