// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import axe from 'axe-core';
import '../../i18n';
import { App } from '../App';
import { emptyModm } from '../../problem/modm/model';
import { toJSON } from '../../problem/share';
import { blankProblem } from '../../problem/model';
import type { ModmProblem } from '../../problem/modm/model';
import { problemOf } from '../../samples/ch2';
import { ex2_1a, ex2_10, ex2_12 } from '../../engine/modm/__fixtures__/ch2';
import { plotFrame } from './RegionPlot';
import { regionPlot } from '../../engine/modm/geometry2d';

beforeEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', '/#data');
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('confirm', () => true);
});

const AXE = { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } };
const violations = async (el: Element) => (await axe.run(el, AXE)).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
const tab = (name: RegExp) => screen.getAllByRole('button', { name }).find((b) => b.closest('nav'))!;
const toModm = async () => {
  await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'چندهدفه' })); });
  await screen.findByRole('heading', { name: 'توابع هدف' }, { timeout: 5000 });
};
const toMadm = async () => { await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'چندشاخصه' })); }); };
/** A share code without compression (jsdom has no Blob streams), as browsers without CompressionStream make. */
const encodeProblem = async (p: object) => `j.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(p)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));

describe('MADM | MODM switch', () => {
  it('the header has a labelled MADM | MODM switch, MADM first', () => {
    render(<App />);
    const group = screen.getByRole('radiogroup', { name: 'نوع مسئله' });
    const radios = [...group.querySelectorAll('[role="radio"]')].map((r) => r.textContent);
    expect(radios).toEqual(['چندشاخصه', 'چندهدفه']);
    expect(screen.getByRole('radio', { name: 'چندشاخصه' }).getAttribute('aria-checked')).toBe('true');
  });

  it('switching to MODM shows the model tab and remembers the side', async () => {
    render(<App />);
    await toModm();
    expect(location.hash).toBe('#modm/model');
    expect(localStorage.getItem('side')).toBe('modm');
    expect(screen.getByRole('textbox', { name: 'ضریب x1 در f1' })).toBeTruthy();
    // a reload stays on the MODM side
    cleanup();
    render(<App />);
    expect(await screen.findByRole('heading', { name: 'توابع هدف' }, { timeout: 5000 })).toBeTruthy();
  });

  it('typing a coefficient updates autosave; half-typed input is flagged in its cell', async () => {
    render(<App />);
    await toModm();
    const cell = screen.getByRole('textbox', { name: 'ضریب x1 در f1' });
    await act(async () => { fireEvent.change(cell, { target: { value: '1/' } }); });
    expect(cell.getAttribute('aria-invalid')).toBe('true');
    await act(async () => { fireEvent.change(cell, { target: { value: '۳/۲' } }); });
    expect(cell.getAttribute('aria-invalid')).toBe('false');
    await wait(350);
    const saved = JSON.parse(localStorage.getItem('modm-problem-v1')!);
    expect(saved.objectives[0].coeffs[0]).toBe('۳/۲');
  });

  it('switching back keeps the MADM matrix and its undo history', async () => {
    render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /فهرست مثال‌های چندشاخصه/ })); });
    await act(async () => { fireEvent.click(await screen.findByRole('menuitem', { name: /خرید خودرو با سه روش/ })); });
    await toModm();
    expect(screen.queryAllByRole('textbox', { name: /پراید/ }).length).toBe(0);
    await toMadm();
    expect(location.hash).toBe('#data');
    expect(screen.getAllByRole('textbox', { name: /پراید/ }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'بازگشت' }).hasAttribute('disabled') || screen.getByRole('button', { name: 'بازگشت' }).getAttribute('aria-disabled') === 'true').toBe(false);
  });

  it('MODM undo history survives a trip to MADM', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.change(screen.getByRole('textbox', { name: 'ضریب x1 در f1' }), { target: { value: '7' } }); });
    await toMadm();
    await toModm();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'بازگشت' })); });
    expect((screen.getByRole('textbox', { name: 'ضریب x1 در f1' }) as HTMLInputElement).value).toBe('1');
  });

  it('goals: the unwanted deviation follows the relation and stays editable; weights show for a shared priority', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.click(tab(/آرمان‌ها/)); });
    expect(location.hash).toBe('#modm/goals');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن آرمان' })); });
    const minus = screen.getByRole('checkbox', { name: /d⁻ در G1/ }) as HTMLInputElement;
    const plus = screen.getByRole('checkbox', { name: /d⁺ در G1/ }) as HTMLInputElement;
    expect([minus.checked, plus.checked]).toEqual([true, false]);
    await act(async () => { fireEvent.change(screen.getByRole('combobox', { name: /رابطه‌ی G1/ }), { target: { value: '<=' } }); });
    expect([minus.checked, plus.checked]).toEqual([false, true]);
    await act(async () => { fireEvent.change(screen.getByRole('combobox', { name: /رابطه‌ی G1/ }), { target: { value: '=' } }); });
    expect([minus.checked, plus.checked]).toEqual([true, true]);
    await act(async () => { fireEvent.click(minus); });
    expect(minus.checked).toBe(false);
    // one goal per priority: no weights until asked for, or until two goals share a priority
    expect(screen.queryByRole('textbox', { name: /وزن.*G1/ })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن آرمان' })); });
    expect(screen.getAllByRole('textbox', { name: /وزن/ }).length).toBeGreaterThan(0);
    // priority is typed text: Persian digits work, and a whole number ≥ 1 applies at once
    const prio = screen.getByRole('textbox', { name: /اولویت G2/ }) as HTMLInputElement;
    await act(async () => { fireEvent.change(prio, { target: { value: '۲' } }); });
    expect(screen.queryAllByRole('textbox', { name: /وزن/ }).length).toBe(0);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'وزن‌ها' })); });
    expect(screen.getAllByRole('textbox', { name: /وزن/ }).length).toBeGreaterThan(0);
    await wait(300);
    expect(JSON.parse(localStorage.getItem('modm-problem-v1')!).goals.map((g: { priority: number }) => g.priority)).toEqual([1, 2]);
  });

  it('priority: clearing does not snap back while typing; leaving the field clamps to a whole number ≥ 1', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.click(tab(/آرمان‌ها/)); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن آرمان' })); });
    const prio = screen.getByRole('textbox', { name: /اولویت G1/ }) as HTMLInputElement;
    expect(prio.value).toBe('۱');
    await act(async () => { fireEvent.change(prio, { target: { value: '' } }); });
    expect(prio.value).toBe('');
    expect(prio.getAttribute('aria-invalid')).toBe('true');
    await act(async () => { fireEvent.change(prio, { target: { value: '۳' } }); });
    await act(async () => { fireEvent.blur(prio); });
    expect(prio.value).toBe('۳');
    await act(async () => { fireEvent.change(prio, { target: { value: '0' } }); });
    await act(async () => { fireEvent.blur(prio); });
    expect(prio.value).toBe('۱');
    await act(async () => { fireEvent.change(prio, { target: { value: '2.7' } }); });
    await act(async () => { fireEvent.blur(prio); });
    expect(prio.value).toBe('۲');
  });

  it('a bad goal weight stays visible even when the weights are closed', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.click(tab(/آرمان‌ها/)); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن آرمان' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'وزن‌ها' })); });
    const w = screen.getByRole('textbox', { name: /وزن d⁻ در G1/ });
    await act(async () => { fireEvent.change(w, { target: { value: 'x' } }); });
    // the toggle is gone while a weight is bad, and the bad weight is still on screen
    expect(screen.queryByRole('button', { name: 'وزن‌ها' })).toBeNull();
    expect(screen.getByRole('textbox', { name: /وزن d⁻ در G1/ }).getAttribute('aria-invalid')).toBe('true');
    await act(async () => { fireEvent.change(screen.getByRole('textbox', { name: /وزن d⁻ در G1/ }), { target: { value: '2' } }); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'وزن‌ها' })); });
    expect(screen.queryByRole('textbox', { name: /وزن d⁻ در G1/ })).toBeNull();
  });

  it('the header title and the document title follow the side', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('تصمیم‌گیری چندشاخصه، گام‌به‌گام');
    await toModm();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('تصمیم‌گیری چندهدفه، گام‌به‌گام');
    expect(document.title).toMatch(/^تصمیم‌گیری چندهدفه/);
    await toMadm();
    expect(document.title).toMatch(/^تصمیم‌گیری چندشاخصه/);
  });

  it('the header title and the document title follow the side in English too', async () => {
    localStorage.setItem('lang', JSON.stringify('en'));
    render(<App />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('MADM Stepwise');
    expect(document.title).toMatch(/^MADM Stepwise \|/);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'MODM' })); });
    await screen.findByRole('heading', { name: 'Objective functions' });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('MODM Stepwise');
    expect(document.title).toMatch(/^MODM Stepwise \|/);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'MADM' })); });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('MADM Stepwise');
    expect(document.title).toMatch(/^MADM Stepwise \|/);
  });

  it('removing a row removes its own inputs: the rows below keep theirs (stable keys)', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن تابع هدف' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن تابع هدف' })); });
    const third = screen.getByRole('textbox', { name: 'ضریب x1 در f3' });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'حذف تابع هدف f1' })); });
    // f3's input is the same DOM element, now in the second row
    expect(screen.getByRole('textbox', { name: 'ضریب x1 در f3' })).toBe(third);
    expect(third.isConnected).toBe(true);
    // undo brings f1 back in front, and f3 still keeps its element
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'بازگشت' })); });
    expect(screen.getByRole('textbox', { name: 'ضریب x1 در f1' })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: 'ضریب x1 در f3' })).toBe(third);
  });

  it('the model tab lists the decision variables first', async () => {
    render(<App />);
    await toModm();
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    // the quick guide comes first (as on the MADM data tab), then the panels
    expect(titles.slice(0, 4)).toEqual(['چهار گام تا جواب چندهدفه', 'متغیرهای تصمیم', 'توابع هدف', 'محدودیت‌ها']);
  });

  it('method: picking a method shows its settings; solution shows steps', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.click(tab(/روش/)); });
    expect(screen.getByRole('textbox', { name: /وزن f1/ })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /معیار جامع/ })); });
    expect(screen.getByRole('radiogroup', { name: /توان p/ })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /برنامه‌ریزی آرمانی/ })); });
    expect(screen.getByRole('radio', { name: /^A:/ }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radiogroup', { name: /متغیرهای مصنوعی/ })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /وزن‌دهی/ })); });
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect(await screen.findByRole('heading', { level: 3, name: 'مدل چندهدفه' })).toBeTruthy();
  });

  it('the model tab opens with a quick guide like the MADM side: steps, examples, close', async () => {
    render(<App />);
    await toModm();
    const guide = screen.getByRole('heading', { level: 2, name: 'چهار گام تا جواب چندهدفه' }).closest('section')!;
    expect(within(guide).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      expect.stringMatching(/مدل/), expect.stringMatching(/آرمان‌ها/), expect.stringMatching(/روش/), expect.stringMatching(/راه‌حل/),
    ]);
    await act(async () => { fireEvent.click(within(guide).getByRole('button', { name: 'مشاهده‌ی مثال‌ها' })); });
    const items = await screen.findAllByRole('menuitem');
    expect(items.length).toBeGreaterThan(5);
    // picking an example closes the menu, loads it and closes the guide (its job is done)
    await act(async () => { fireEvent.click(items[2]!); });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(screen.queryByRole('heading', { name: 'چهار گام تا جواب چندهدفه' })).toBeNull();
    // a new problem brings it back, and its close button hides it
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'مسئله‌ی جدید' }).find((b) => !b.closest('[hidden]'))!); });
    expect(screen.getByRole('heading', { name: 'چهار گام تا جواب چندهدفه' })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'بستن راهنما' })); });
    expect(screen.queryByRole('heading', { name: 'چهار گام تا جواب چندهدفه' })).toBeNull();
    // and a new problem brings it back again
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'مسئله‌ی جدید' }).find((b) => !b.closest('[hidden]'))!); });
    expect(screen.getByRole('heading', { name: 'چهار گام تا جواب چندهدفه' })).toBeTruthy();
  });

  it('the solution has a contents list of its steps that jumps to each card', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    await screen.findByRole('heading', { level: 3, name: 'مدل چندهدفه' });
    const nav = screen.getByRole('navigation', { name: 'فهرست مراحل' });
    const entries = within(nav).getAllByRole('button');
    const cards = document.querySelectorAll('[id^="mstep-"]');
    expect(entries.length).toBe(cards.length);
    expect(entries[0]!.textContent).toContain('مدل چندهدفه');
    const spy = vi.mocked(Element.prototype.scrollIntoView);
    spy.mockClear();
    await act(async () => { fireEvent.click(entries[1]!); });
    expect(spy.mock.contexts[0]).toBe(document.getElementById('mstep-1'));
    // the small-screen jump menu lists the same steps
    expect(within(screen.getByRole('combobox', { name: 'رفتن به…' })).getAllByRole('option').length).toBe(cards.length + 1);
  });

  it('a bad cell is listed on the solution tab and the engine is not run', async () => {
    render(<App />);
    await toModm();
    await act(async () => { fireEvent.change(screen.getByRole('textbox', { name: 'ضریب x2 در f1' }), { target: { value: 'abc' } }); });
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect((await screen.findAllByRole('alert')).length).toBe(1);
    expect(screen.getByRole('alert').textContent).toMatch(/x2 در f1.*عدد نیست/);
    expect(screen.queryByText('مدل چندهدفه')).toBeNull();
  });

  it('has no accessibility violations (axe) on each MODM tab', async () => {
    const { container } = render(<App />);
    await toModm();
    expect(await violations(container)).toEqual([]);
    await act(async () => { fireEvent.click(tab(/آرمان‌ها/)); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن آرمان' })); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن آرمان' })); });
    expect(await violations(container)).toEqual([]);
    await act(async () => { fireEvent.click(tab(/روش/)); });
    expect(await violations(container)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: /محدودیت اپسیلون/ })); });
    expect(await violations(container)).toEqual([]);
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    await screen.findByRole('heading', { level: 3, name: 'مدل چندهدفه' });
    expect(await violations(container)).toEqual([]);
  }, 15000);
});

describe('opening the other side’s problem', () => {
  it('a MODM share link opens on the MODM side', async () => {
    const p = emptyModm();
    p.objectives[0]!.coeffs = ['5', '4'];
    history.replaceState(null, '', `/?p=${await encodeProblem(p)}#data`);
    render(<App />);
    expect(await screen.findByText('مسئله از پیوند بارگذاری شد.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'چندهدفه' }).getAttribute('aria-checked')).toBe('true');
    expect((await screen.findByRole('textbox', { name: 'ضریب x1 در f1' }) as HTMLInputElement).value).toBe('5');
    expect(location.search).toBe('');
    expect(location.hash).toBe('#modm/model');
  });

  it('an old MADM link (no kind) still opens on the MADM side', async () => {
    const q = blankProblem({ alt: (i) => `گزینه ${i}`, crit: (j) => `شاخص ${j}` });
    q.alternatives[0] = 'پیکان';
    history.replaceState(null, '', `/?p=${await encodeProblem(q)}#data`);
    localStorage.setItem('side', 'modm');
    render(<App />);
    expect(await screen.findByText('مسئله از پیوند بارگذاری شد.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'چندشاخصه' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('textbox', { name: /پیکان/ }).length).toBeGreaterThan(0);
  });

  it('a MODM file opened on the MADM side switches to MODM; a MADM file on the MODM side switches back', async () => {
    const { container } = render(<App />);
    const p = emptyModm();
    p.objectives[0]!.coeffs = ['9', '4'];
    const open = async (text: string) => {
      const input = [...container.querySelectorAll<HTMLInputElement>('input[type="file"]')].find((i) => !i.closest('[hidden]'))!;
      await act(async () => { fireEvent.change(input, { target: { files: [new File([text], 'p.json', { type: 'application/json' })] } }); });
      await wait(10);
    };
    await open(toJSON(p));
    expect(screen.getByRole('radio', { name: 'چندهدفه' }).getAttribute('aria-checked')).toBe('true');
    expect((await screen.findByRole('textbox', { name: 'ضریب x1 در f1' }) as HTMLInputElement).value).toBe('9');
    const q = blankProblem({ alt: (i) => `گزینه ${i}`, crit: (j) => `شاخص ${j}` });
    q.alternatives[0] = 'سمند';
    await open(toJSON(q));
    expect(screen.getByRole('radio', { name: 'چندشاخصه' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getAllByRole('textbox', { name: /سمند/ }).length).toBeGreaterThan(0);
  });
});

// ── solution view (Task 11) ──────────────────────────────────────────────
const openSolution = async (p: ModmProblem) => {
  localStorage.setItem('modm-problem-v1', JSON.stringify(p));
  localStorage.setItem('side', 'modm');
  history.replaceState(null, '', '/#modm/solution');
  const r = render(<App />);
  await screen.findByRole('heading', { level: 3, name: 'مدل چندهدفه' });
  return r;
};

describe('MODM solution view', () => {
  it('Ex 2-12: highlighted pivot, P₄ row, the d₄⁻ = 5.5 sentence, region plot, agreement "same"', async () => {
    const { container } = await openSolution(problemOf(ex2_12.model, { id: 'goal', mode: 'both' }));
    const pivot = container.querySelector('table td.hl-chosen');
    expect(pivot).toBeTruthy();
    expect(pivot!.getAttribute('title')).toBe('عنصر محوری');
    expect(screen.getAllByRole('rowheader', { name: 'P₄' }).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/وارد می‌شود.*خارج می‌شود.*عنصر محوری/).length).toBeGreaterThan(0);
    expect(screen.getByText(/آرمان ۴ \(demand2\) به اندازه‌ی ۵٫۵ از مقدار هدف کمتر است/)).toBeTruthy();
    expect(screen.getByRole('img', { name: /ناحیه موجه/ })).toBeTruthy();
    expect(screen.getByRole('slider', { name: /سطح اولویت/ })).toBeTruthy();
    expect(screen.getAllByText(/داوری: یکسان/).length).toBe(2); // agreement card and solution card
    const cellTexts = [...container.querySelectorAll('td, th')].map((c) => c.textContent ?? '');
    expect(cellTexts.filter((x) => x.startsWith('scale.'))).toEqual([]);
    expect(cellTexts).toContain('کمیت');
    expect(cellTexts).toContain('آرمان');
    expect(await violations(container)).toEqual([]);
  }, 20000);

  it('Ex 2-10: the branch-and-bound tree has exactly one incumbent', async () => {
    const { container } = await openSolution(problemOf(ex2_10.model, { id: 'goal', mode: 'priorityTableau' }));
    const trees = screen.getAllByRole('list', { name: 'درخت شاخه و کران' });
    expect(trees.length).toBe(1);
    expect(trees[0]!.querySelectorAll('[data-incumbent]').length).toBe(1);
    expect(trees[0]!.querySelector('[data-incumbent]')!.textContent).toMatch(/بهترین جواب صحیح/);
    expect(await violations(container)).toEqual([]);
  }, 20000);

  it('Ex 2-1(a): clicking F(3, 2) reports f = (5, −1), dominated', async () => {
    await openSolution(problemOf(ex2_1a.model, { id: 'weighting', weights: ['1', '1'], normalize: false }));
    const svg = screen.getByRole('img', { name: /ناحیه موجه/ }).closest('svg') ?? screen.getByRole('img', { name: /ناحیه موجه/ });
    const { box } = regionPlot(ex2_1a.model);
    const f = plotFrame(box);
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: f.width, height: f.height, right: f.width, bottom: f.height, x: 0, y: 0, toJSON: () => ({}) });
    await act(async () => { fireEvent.click(svg, { clientX: f.sx(3), clientY: f.sy(2) }); });
    const out = screen.getByRole('status', { name: /نقطه‌ی انتخاب‌شده/ });
    expect(out.textContent).toMatch(/f = \(5, −1\)/);
    expect(out.textContent).toMatch(/این نقطه مغلوب است/);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'علامت‌گذاری به‌عنوان جواب رضایت‌بخش' })); });
    const marked = screen.getByRole('list', { name: 'نقطه‌های علامت‌گذاری‌شده' });
    expect(marked.textContent).toMatch(/E\(3, 2\)f = \(5, −1\)رضایت‌بخش/);
    expect(svg.querySelector('[data-mark="satisfying"] text')!.textContent).toBe('E');
  }, 20000);
});
