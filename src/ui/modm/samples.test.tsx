// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../../i18n';
import { App } from '../App';
import { MODM_SAMPLES } from '../../samples/ch2';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  localStorage.setItem('side', 'modm');
  history.replaceState(null, '', '/#modm/model');
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('confirm', () => true);
});

const openMenu = async () => {
  const button = await screen.findByRole('button', { name: /فهرست مثال‌های فصل دوم/ }, { timeout: 5000 });
  await act(async () => { fireEvent.click(button); });
};
const pick = async (name: RegExp) => {
  await openMenu();
  await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name })); });
};

describe('chapter 2 samples menu', () => {
  it('lists the eleven examples with titles and Persian page numbers', async () => {
    render(<App />);
    await openMenu();
    const items = await screen.findAllByRole('menuitem');
    expect(items.length).toBe(MODM_SAMPLES.length);
    expect(items[5]!.textContent).toMatch(/مثال ۲-۵/);
    expect(items[5]!.textContent).toMatch(/ص ۱۰۴/);
    expect(items[10]!.textContent).toMatch(/ص ۱۳۰/);
  });

  it('loading Ex 2-3 fills the model with localised names and the book method', async () => {
    render(<App />);
    await pick(/مثال ۲-۳/);
    expect(await screen.findByRole('textbox', { name: 'ضریب اسباب‌بازی A در سود' })).toBeTruthy();
    const saved = () => JSON.parse(localStorage.getItem('modm-problem-v1')!);
    await act(async () => { await new Promise((r) => setTimeout(r, 350)); });
    expect(saved().method).toEqual({ id: 'weighting', weights: ['0.75', '0.25'], normalize: true });
  });

  it('Ex 2-5 erratum note is present after loading and solving', async () => {
    render(<App />);
    await pick(/مثال ۲-۵/);
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /راه‌حل/ }).find((b) => b.closest('nav'))!); });
    const hits = await screen.findAllByText(/مثال ۲-۳ را دوباره/);
    expect(hits.length).toBeGreaterThanOrEqual(2); // on the result step and in the result card
    expect(screen.getAllByText(/۱٬?۰۳۹٬?۰۰۰/).length).toBeGreaterThan(0); // the p = 2 printed value note
  }, 20000);

  it('an old saved problem without notes still loads', async () => {
    const p = MODM_SAMPLES[2]!.problem('fa');
    delete (p as { notes?: string[] }).notes;
    localStorage.setItem('modm-problem-v1', JSON.stringify(p));
    render(<App />);
    expect(await screen.findByRole('textbox', { name: /ضریب x1 در سود/ })).toBeTruthy();
  });
});

describe('book notes follow the sample, not the edited problem', () => {
  const saved = () => JSON.parse(localStorage.getItem('modm-problem-v1')!);
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 350)); });
  const solve = async () => { await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /راه‌حل/ }).find((b) => b.closest('nav'))!); }); };
  const toTab = async (name: RegExp) => { await act(async () => { fireEvent.click(screen.getAllByRole('button', { name }).find((b) => b.closest('nav'))!); }); };

  it('Ex 2-11: editing a coefficient drops the goal-7 note; loading the sample again brings it back', async () => {
    render(<App />);
    await pick(/مثال ۲-۱۱/);
    await settle();
    expect(saved().notes).toEqual(['modm.note.ex2_11_goal7']);
    await solve();
    expect((await screen.findAllByText(/آرمان ۷ بازده/)).length).toBeGreaterThan(0);

    await toTab(/مدل/);
    const cell = screen.getAllByRole('textbox', { name: /^ضریب / })[0]! as HTMLInputElement;
    await act(async () => { fireEvent.change(cell, { target: { value: `${cell.value}1` } }); });
    await settle();
    expect(saved().notes).toBeUndefined();
    await solve();
    await screen.findByRole('heading', { level: 3, name: 'مدل چندهدفه' });
    expect(screen.queryByText(/آرمان ۷ بازده/)).toBeNull();

    await pick(/مثال ۲-۱۱/);
    await settle();
    expect(saved().notes).toEqual(['modm.note.ex2_11_goal7']);
  }, 30000);
});
