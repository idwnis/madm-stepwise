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
    expect(modmParams({ achievement: 'P1 = 0, P4 = 11/2' }, 'fa')).toEqual({ achievement: 'P₁ = ۰, P₄ = ۱۱/۲' });
  });
});
