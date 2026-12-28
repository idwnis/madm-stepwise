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

/** Opens the textbook-examples menu and picks the item whose name matches. */
const loadSample = async (name: RegExp) => {
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /فهرست مثال‌های چندشاخصه/ })); });
  const item = await screen.findByRole('menuitem', { name });
  await act(async () => { fireEvent.click(item); });
};
const CARS = /خرید خودرو با سه روش/;
const GUIDE = 'چهار گام تا بهترین گزینه';
const MACHINE = /خرید ماشین‌آلات/;
const tab = (name: RegExp) => screen.getAllByRole('button', { name }).find((b) => b.closest('nav'))!;

describe('app', () => {
  it('starts in Persian, right-to-left, on a blank problem with the guide', async () => {
    render(<App />);
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('fa');
    expect(screen.getByRole('heading', { name: GUIDE })).toBeTruthy();
    expect(screen.getAllByRole('textbox', { name: /گزینه ۱/ }).length).toBeGreaterThan(0);
    // an untouched matrix is not flagged as an error
    expect(document.querySelectorAll('[aria-invalid="true"]').length).toBe(0);
  });

  it('shows the guide on every load and again with every new problem', async () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: GUIDE })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'متوجه شدم' })); });
    expect(screen.queryByRole('heading', { name: GUIDE })).toBeNull();
    // a reload brings it back
    cleanup();
    render(<App />);
    expect(screen.getByRole('heading', { name: GUIDE })).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'بستن راهنما' })); });
    expect(screen.queryByRole('heading', { name: GUIDE })).toBeNull();
    // and so does a new problem, from any tab
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'مسئله‌ی جدید' })); });
    expect(location.hash).toBe('#data');
    expect(screen.getByRole('heading', { name: GUIDE })).toBeTruthy();
  });

  it('still starts when the browser refuses to store settings (private mode, full storage)', () => {
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    try {
      render(<App />);
      expect(screen.getByRole('heading', { name: GUIDE })).toBeTruthy();
    } finally { set.mockRestore(); }
  });

  it('loads a textbook example from the menu and shows its result', async () => {
    render(<App />);
    await loadSample(CARS);
    expect(screen.getAllByText(/بهترین گزینه/).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('textbox', { name: /پراید/ }).length).toBeGreaterThan(0);
    // the guide closes once an example is open
    expect(screen.queryByRole('heading', { name: GUIDE })).toBeNull();
  });

  it('names each choice by its own label, not by its tooltip', () => {
    render(<App />);
    // «کیفی» carries a warning tooltip; it is still announced as «کیفی»
    const qual = screen.getAllByRole('radio', { name: 'کیفی' });
    expect(qual.length).toBeGreaterThan(0);
    expect(qual[0]!.getAttribute('title')).toMatch(/خالی می‌کند/);
    // direction is announced in words, not as "+" / "−"
    expect(screen.getAllByRole('radio', { name: 'منفی (هزینه)' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('radio', { name: 'مثبت (سود)' }).length).toBeGreaterThan(0);
    // the MADM | MODM switch too
    expect(screen.getByRole('radio', { name: 'چندهدفه' })).toBeTruthy();
  });

  describe('score ranges of a qualitative criterion', () => {
    const makeQualitative = async () => {
      render(<App />);
      await act(async () => { fireEvent.click(screen.getAllByRole('radio', { name: 'کیفی' })[0]!); });
    };
    const select = () => screen.getByRole<HTMLSelectElement>('combobox', { name: 'رنج امتیاز' });
    const cell = () => document.querySelector<HTMLInputElement>('[data-r="0"][data-c="0"]')!;
    const choose = (value: string) => act(async () => { fireEvent.change(select(), { target: { value } }); });
    const addRange = async (min: string, max: string) => {
      fireEvent.change(screen.getByRole('textbox', { name: 'کمترین امتیاز' }), { target: { value: min } });
      fireEvent.change(screen.getByRole('textbox', { name: 'بیشترین امتیاز' }), { target: { value: max } });
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'افزودن رنج' })); });
    };

    it('starts on the book scale; a ready range takes numbers and flags one outside it', async () => {
      await makeQualitative();
      expect(select().value).toBe('book');
      expect(cell().tagName).toBe('SELECT');
      await choose('1:100');
      expect(cell().tagName).toBe('INPUT');
      expect(cell().placeholder).toBe('۱ تا ۱۰۰');
      await act(async () => { fireEvent.change(cell(), { target: { value: '۱۰۱' } }); });
      expect(cell().getAttribute('aria-invalid')).toBe('true');
      expect(cell().title).toBe('باید بین ۱ و ۱۰۰ باشد');
      await act(async () => { fireEvent.change(cell(), { target: { value: '۷۳' } }); });
      expect(cell().getAttribute('aria-invalid')).toBe('false');
    });

    it('adds a range of one’s own, remembers it, and removes it only when unused', async () => {
      await makeQualitative();
      await choose('manage');
      await addRange('۲۰', '۳');
      expect(screen.getByRole('alert').textContent).toMatch(/بزرگ‌تر/);
      await addRange('۳', '۲۰');
      expect(select().value).toBe('3:20');
      expect(JSON.parse(localStorage.getItem('madm.ranges.v1')!)).toEqual([{ min: 3, max: 20 }]);
      await choose('manage');
      const remove = () => screen.getByRole<HTMLButtonElement>('button', { name: 'حذف «۳ تا ۲۰»' });
      expect(remove().disabled).toBe(true);
      await choose('1:5');
      expect(remove().disabled).toBe(false);
      await act(async () => { fireEvent.click(remove()); });
      expect(within(select()).queryByRole('option', { name: '۳ تا ۲۰' })).toBeNull();
    });

    it('starts with a broken saved list', async () => {
      localStorage.setItem('madm.ranges.v1', '[{"min": 9');
      await makeQualitative();
      expect(within(select()).queryByRole('group', { name: 'رنج‌های شما' })).toBeNull();
    });
  });

  it('names the source in the footer without a chapter', () => {
    render(<App />);
    expect(screen.getByText('منبع: مومنی، «مباحث نوین تحقیق در عملیات»')).toBeTruthy();
  });

  it('shows the weights the chosen method gives, on the weights tab', async () => {
    render(<App />);
    await act(async () => { fireEvent.click(tab(/اوزان/)); });
    expect(screen.getByText(/اوزان پس از تکمیل ورودی‌ها/)).toBeTruthy();
    await loadSample(CARS);
    expect(screen.queryByText(/اوزان پس از تکمیل ورودی‌ها/)).toBeNull();
    const list = screen.getByText(/همین اوزان/).nextElementSibling as HTMLElement;
    expect(within(list).getAllByRole('listitem').length).toBe(4);
    expect(within(list).getByText('خدمات پس از فروش')).toBeTruthy();
  });

  it('switches to English and left-to-right', async () => {
    render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'تنظیمات' })); });
    const en = (await screen.findAllByRole('radio', { name: 'English' }))[0]!;
    await act(async () => { fireEvent.click(en); });
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getAllByText('Decision matrix').length).toBeGreaterThan(0);
  });

  it('flags an invalid cell and blocks the solution until it is fixed', async () => {
    render(<App />);
    await loadSample(CARS);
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
    await loadSample(CARS);
    const cell = document.querySelector<HTMLInputElement>('[data-r="0"][data-c="1"]')!;
    await act(async () => { fireEvent.change(cell, { target: { value: '' } }); });
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect(await screen.findByText(/برای دیدن راه‌حل/)).toBeTruthy();
    // loading a sample from the toolbar fixes the input without leaving the tab
    await loadSample(MACHINE);
    expect(await screen.findByText(/آلمان \(G\) انتخاب می‌شود/)).toBeTruthy();
  });

  it('loads the AHP example and shows the textbook winner with steps', async () => {
    render(<App />);
    await loadSample(MACHINE);
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    expect(await screen.findByText(/آلمان \(G\) انتخاب می‌شود/)).toBeTruthy();
    // the steps start closed: the page opens on the answer
    const toggles = screen.getAllByRole('button', { name: /نمایش مراحل/ });
    expect(toggles.every((b) => b.getAttribute('aria-expanded') === 'false')).toBe(true);
    expect(document.querySelectorAll('[id^="step-"]').length).toBe(0);
    // opening a method shows its steps
    await act(async () => { fireEvent.click(toggles[0]!); });
    expect(toggles[0]!.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getAllByText(/نرخ ناسازگاری|IR/).length).toBeGreaterThan(0);
    // the contents list shows the steps of the open method only, and picking one marks it
    const nav = screen.getByRole('navigation', { name: 'فهرست مراحل' });
    const stepLinks = () => within(nav).queryAllByRole('listitem').map((li) => within(li).getByRole('button'));
    const cards = () => document.querySelectorAll('[id^="step-"]').length;
    expect(cards()).toBeGreaterThan(0);
    expect(stepLinks().length).toBe(cards());
    const last = stepLinks().at(-1)!;
    await act(async () => { fireEvent.click(last); });
    expect(last.getAttribute('aria-current')).toBe('location');
    // closing the method takes its steps out of the list
    await act(async () => { fireEvent.click(toggles[0]!); });
    expect(stepLinks().length).toBe(0);
    // and "Expand all" opens every method, each step listed once
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /باز کردن همه/ })); });
    expect(screen.queryAllByRole('button', { name: /نمایش مراحل/ }).length).toBe(0);
    expect(stepLinks().length).toBe(cards());
  });

  it('AHP examples label the cells fed by pairwise comparisons instead of leaving them empty', async () => {
    render(<App />);
    await loadSample(MACHINE);
    expect(screen.getAllByText('مقایسه‌ی زوجی', { selector: 'td span' }).length).toBe(12);
    expect(screen.queryAllByRole('combobox', { name: /روسیه/ }).length).toBe(0);
    await loadSample(/انتخاب شهر/);
    expect(screen.getAllByText('مقایسه‌ی زوجی', { selector: 'td span' }).length).toBe(4);
    expect(screen.getAllByText('شاخص‌های فرعی', { selector: 'td span' }).length).toBe(8);
    expect(screen.getByText(/ستون‌های «آموزش»، «آب و هوا» و «کیفیت زندگی» به مقدار عددی نیاز ندارند/)).toBeTruthy();
    // the numeric columns stay editable and filled
    const inputs = [...document.querySelectorAll<HTMLInputElement>('input[data-r]')];
    expect(inputs.length).toBe(8);
    expect(inputs.every((x) => x.value.trim() !== '')).toBe(true);
  });

  it('undo restores the previous problem', async () => {
    render(<App />);
    await loadSample(CARS);
    await loadSample(MACHINE);
    expect(screen.queryAllByRole('textbox', { name: /پراید/ }).length).toBe(0);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'بازگشت' })); });
    expect(screen.getAllByRole('textbox', { name: /پراید/ }).length).toBeGreaterThan(0);
  });

  it('has no accessibility violations (axe) on the data and solution tabs', async () => {
    const { container } = render(<App />);
    await loadSample(CARS);
    const check = async () => {
      const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
    };
    expect(await check()).toEqual([]);
    await act(async () => { fireEvent.click(tab(/راه‌حل/)); });
    await screen.findAllByText(/انتخاب می‌شود/);
    expect(await check()).toEqual([]);
    void within;
  }, 15000); // two whole-page axe scans; the hidden MODM editor is scanned too

  it('opens the glossary and the quiz, answers a question and returns to the editor', async () => {
    const { container } = render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    const studyTab = await screen.findByRole('radio', { name: 'واژه‌نامه' }, { timeout: 12000 });
    await act(async () => { fireEvent.click(studyTab); });
    expect(await screen.findByText(/فرایند تحلیل سلسله‌مراتبی/)).toBeTruthy();
    expect(location.hash).toBe('#glossary');
    const r1 = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r1.violations.map((v) => v.id)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'آزمون خودسنجی' })); });
    const q1 = await screen.findByRole('region', { name: /چندمعیاره به دو دسته/ });
    await act(async () => { fireEvent.click(within(q1).getByRole('button', { name: 'درست' })); });
    expect(within(q1).getByText(/MADM برای انتخاب/)).toBeTruthy();
    expect(screen.getByText(/۱ از ۴۳ پاسخ داده شده · ۱ درست/)).toBeTruthy();
    const r2 = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r2.violations.map((v) => v.id)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /بازگشت به مسئله/ })); });
  }, 20000);

  it('filters the study pages by chapter and links a chapter 2 term to the MODM goals tab', async () => {
    const { container } = render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    const studyTab = await screen.findByRole('radio', { name: 'واژه‌نامه' }, { timeout: 4000 });
    await act(async () => { fireEvent.click(studyTab); });
    const group = await screen.findByRole('radiogroup', { name: 'فیلتر فصل' });
    expect(within(group).getByRole('radio', { name: 'همه' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText(/فرایند تحلیل سلسله‌مراتبی/)).toBeTruthy();
    await act(async () => { fireEvent.click(within(group).getByRole('radio', { name: 'فصل ۲' })); });
    expect(screen.queryByText(/فرایند تحلیل سلسله‌مراتبی/)).toBeNull();
    expect(document.querySelectorAll('dt').length).toBe(15);
    expect(screen.getByText('جواب غیرمسلط')).toBeTruthy();
    const r1 = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r1.violations.map((v) => v.id)).toEqual([]);
    // the quiz follows the filter
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'آزمون خودسنجی' })); });
    expect(await screen.findByText(/۰ از ۱۸ پاسخ داده شده/)).toBeTruthy();
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'فصل ۱' })); });
    expect(await screen.findByText(/۰ از ۲۵ پاسخ داده شده/)).toBeTruthy();
    // a MODM term links into the MODM side
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'واژه‌نامه' })); });
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'فصل ۲' })); });
    const link = document.querySelector('#term-goal a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('#modm/goals');
    expect(link.textContent).toContain('آرمان‌ها');
    await act(async () => { fireEvent.click(link); });
    await act(async () => { dispatchEvent(new HashChangeEvent('hashchange')); });
    expect(location.hash).toBe('#modm/goals');
    expect(document.getElementById('study')).toBeNull();
  });

  it('a quiz answer\'s glossary link scrolls to the term once the glossary has rendered it', async () => {
    render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    await screen.findByRole('radiogroup', { name: 'فیلتر فصل' }, { timeout: 4000 });
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'آزمون خودسنجی' })); });
    const first = screen.getAllByRole('group', { name: /گزینه/ })[0]!;
    await act(async () => { fireEvent.click(within(first).getAllByRole('button')[0]!); });
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: 'خواندن توضیح در واژه‌نامه' })[0]!); });
    expect(scroll).toHaveBeenCalledTimes(1);
    expect((scroll.mock.contexts[0] as Element).id).toMatch(/^term-/);
    expect((scroll.mock.contexts[0] as Element).isConnected).toBe(true);
  });

  it('a #modm/goals link from the glossary, opened on the MADM side, lands on the MODM goals tab', async () => {
    render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    const studyTab = await screen.findByRole('radio', { name: 'واژه‌نامه' }, { timeout: 4000 });
    await act(async () => { fireEvent.click(studyTab); });
    const group = await screen.findByRole('radiogroup', { name: 'فیلتر فصل' });
    await act(async () => { fireEvent.click(within(group).getByRole('radio', { name: 'فصل ۲' })); });
    const link = document.querySelector('#term-goal a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('#modm/goals');
    await act(async () => { fireEvent.click(link); });
    await act(async () => { dispatchEvent(new PopStateEvent('popstate')); });
    expect(await screen.findByRole('heading', { name: 'آرمان‌ها' }, { timeout: 4000 })).toBeTruthy();
    expect(location.hash).toBe('#modm/goals');
  });

  it('opens the lessons first, marks a lesson read (kept after a remount), goes to its quiz questions and back', async () => {
    localStorage.removeItem('madm.lessons.v1');
    const { container, unmount } = render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    expect(location.hash).toBe('#lessons');
    expect(await screen.findByRole('heading', { name: 'مفاهیم پایه‌ی تصمیم‌گیری چندمعیاره' }, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByText(/۰ از ۲۱ درس خوانده شده/)).toBeTruthy();
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    // open TOPSIS from the contents, mark it read
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^۹\s*روش TOPSIS/ })); });
    const card = screen.getByRole('article', { name: 'روش TOPSIS' });
    expect(within(card).getByText('دام‌های امتحانی')).toBeTruthy();
    await act(async () => { fireEvent.click(within(card).getByRole('button', { name: 'خواندم' })); });
    expect(screen.getByText(/۱ از ۲۱ درس خوانده شده/)).toBeTruthy();
    // next lesson
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'درس بعدی' })); });
    expect(screen.getByRole('article', { name: 'روش ELECTRE' })).toBeTruthy();
    // the chapter filter applies to the lessons
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'فصل ۲' })); });
    expect(screen.getByText(/۰ از ۷ درس خوانده شده/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /روش TOPSIS/ })).toBeNull();
    // a lesson's quiz button opens the quiz at its question
    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /پرسش آزمون درباره‌ی این درس/ })); });
    expect(location.hash).toBe('#quiz');
    expect((scroll.mock.contexts.at(-1) as Element).id).toBe('question-34');
    unmount();
    // read marks survive
    render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    const studyTab = await screen.findByRole('radio', { name: 'درس‌نامه' }, { timeout: 4000 });
    await act(async () => { fireEvent.click(studyTab); });
    expect(await screen.findByText(/۱ از ۲۱ درس خوانده شده/)).toBeTruthy();
  });

  it('a broken saved lesson state does not break the lessons', async () => {
    localStorage.setItem('madm.lessons.v1', '{"read": 5, "current": 7');
    render(<App />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /واژه‌نامه و آزمون/ })); });
    expect(await screen.findByText(/۰ از ۲۱ درس خوانده شده/, {}, { timeout: 4000 })).toBeTruthy();
    localStorage.removeItem('madm.lessons.v1');
  });

  it('opens the formula sheet from its address, with the method table and no accessibility violations', async () => {
    history.replaceState(null, '', '#formulas');
    const { container } = render(<App />);
    expect(await screen.findByRole('heading', { name: 'مقایسه‌ی روش‌ها' }, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole('rowheader', { name: 'TOPSIS' })).toBeTruthy();
    expect(container.querySelectorAll('.katex').length).toBeGreaterThan(40);
    const r = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    await act(async () => { fireEvent.click(screen.getByRole('radio', { name: 'فصل ۱' })); });
    expect(screen.queryByRole('rowheader', { name: 'برنامه‌ریزی آرمانی' })).toBeNull();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: /بازگشت به مسئله/ })); });
    expect(document.getElementById('study')).toBeNull();
  });

  it('opens the decision report, with robustness and no accessibility violations, and goes back', async () => {
    const { container } = render(<App />);
    await loadSample(CARS);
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
