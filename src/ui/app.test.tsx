// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import '../i18n';
import { App } from './App';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', '/#data');
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('confirm', () => true);
});

const sampleSelect = () => screen.getAllByRole('combobox').find((el) => el.querySelector('option[value="machine"]'))!;
const tab = (name: RegExp) => screen.getAllByRole('button', { name }).find((b) => b.closest('nav'))!;

describe('app', () => {
  it('starts in Persian, right-to-left, with the textbook car example and its result', async () => {
    render(<App />);
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('fa');
    expect(screen.getAllByText(/بهترین گزینه/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('textbox', { name: /پراید/ }).length).toBeGreaterThan(0);
  });

  it('switches to English and left-to-right', async () => {
    render(<App />);
    const en = screen.getAllByRole('radio', { name: 'English' })[0]!;
    await act(async () => { fireEvent.click(en); });
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getAllByText('Decision matrix').length).toBeGreaterThan(0);
  });

  it('flags an invalid cell and blocks the solution until it is fixed', async () => {
    render(<App />);
    const cell = document.querySelector<HTMLInputElement>('[data-r="0"][data-c="1"]')!;
    await act(async () => { fireEvent.change(cell, { target: { value: 'x' } }); });
    expect(cell.getAttribute('aria-invalid')).toBe('true');
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect(await screen.findByText(/برای دیدن راه‌حل/)).toBeTruthy();
    await act(async () => { fireEvent.click(tab(/داده‌ها/)); });
    const again = document.querySelector<HTMLInputElement>('[data-r="0"][data-c="1"]')!;
    await act(async () => { fireEvent.change(again, { target: { value: '۸' } }); });
    expect(again.getAttribute('aria-invalid')).toBe('false');
  });

  it('shows the solution when the input is fixed while the solution tab is open', async () => {
    render(<App />);
    const cell = document.querySelector<HTMLInputElement>('[data-r="0"][data-c="1"]')!;
    await act(async () => { fireEvent.change(cell, { target: { value: '' } }); });
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect(await screen.findByText(/برای دیدن راه‌حل/)).toBeTruthy();
    // loading a sample from the toolbar fixes the input without leaving the tab
    await act(async () => { fireEvent.change(sampleSelect(), { target: { value: 'machine' } }); });
    expect(await screen.findByText(/آلمان \(G\) انتخاب می‌شود/)).toBeTruthy();
  });

  it('loads the AHP example and shows the textbook winner with steps', async () => {
    render(<App />);
    await act(async () => { fireEvent.change(sampleSelect(), { target: { value: 'machine' } }); });
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect(await screen.findByText(/آلمان \(G\) انتخاب می‌شود/)).toBeTruthy();
    expect(screen.getAllByText(/نرخ ناسازگاری|IR/).length).toBeGreaterThan(0);
  });

  it('undo restores the previous problem', async () => {
    render(<App />);
    await act(async () => { fireEvent.change(sampleSelect(), { target: { value: 'machine' } }); });
    expect(screen.queryAllByRole('textbox', { name: /پراید/ }).length).toBe(0);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'بازگشت' })); });
    expect(screen.getAllByRole('textbox', { name: /پراید/ }).length).toBeGreaterThan(0);
  });

  it('has no accessibility violations (axe) on the data and solution tabs', async () => {
    const { container } = render(<App />);
    const check = async () => {
      const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
    };
    expect(await check()).toEqual([]);
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    await screen.findAllByText(/انتخاب می‌شود/);
    expect(await check()).toEqual([]);
    void within;
  });

  it('opens the glossary and the quiz, answers a question and returns to the editor', async () => {
    const { container } = render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    expect(await screen.findByText(/فرایند تحلیل سلسله‌مراتبی/)).toBeTruthy();
    expect(location.hash).toBe('#glossary');
    const r1 = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r1.violations.map((v) => v.id)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'آزمون خودسنجی' })); });
    const q1 = await screen.findByRole('region', { name: /چندمعیاره به دو دسته/ });
    await act(async () => { fireEvent.click(within(q1).getByRole('button', { name: 'درست' })); });
    expect(within(q1).getByText(/MADM برای انتخاب/)).toBeTruthy();
    expect(screen.getByText(/۱ از ۲۵ پاسخ داده شده · ۱ درست/)).toBeTruthy();
    const r2 = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r2.violations.map((v) => v.id)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /بازگشت به مسئله/ })); });
  });

  it('opens the decision report, with robustness and no accessibility violations, and goes back', async () => {
    const { container } = render(<App />);
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    await act(async () => { fireEvent.click(await screen.findByRole('button', { name: /گزارش تصمیم/ })); });
    expect(await screen.findByRole('heading', { name: /صورت مسئله/ })).toBeTruthy();
    expect(await screen.findByText(/حساس‌ترین وزن/, {}, { timeout: 4000 })).toBeTruthy();
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /بازگشت به راه‌حل/ })); });
    expect(await screen.findByRole('heading', { name: 'استواری نتیجه' })).toBeTruthy();
  }, 15000);
});
