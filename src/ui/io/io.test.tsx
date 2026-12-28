// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import axe from 'axe-core';
import i18n from '../../i18n';
import { inputSheets, templateBook } from '../../export/template';
import { writeXlsx } from '../../export/ooxml/xlsx';
import { SAMPLES } from '../../samples';
import { App } from '../App';

const c = { t: i18n.getFixedT('fa'), lang: 'fa' as const };
const company = SAMPLES.find((s) => s.id === 'company')!.problem('fa');

beforeEach(() => {
  cleanup();
  localStorage.clear();
  history.replaceState(null, '', '/#data');
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('confirm', () => true);
});

const upload = async (bytes: Uint8Array) => {
  const file = new File([bytes as BlobPart], 'x.xlsx');
  // jsdom's File has no arrayBuffer
  file.arrayBuffer = () => Promise.resolve(bytes.slice().buffer);
  await act(async () => { fireEvent.change(screen.getAllByTestId('excel-input')[0]!, { target: { files: [file] } }); });
};

describe('Excel in, report out', () => {
  it('a filled sheet replaces the problem', async () => {
    render(<App />);
    await upload(writeXlsx({ rtl: true, font: 'Vazirmatn', title: '', author: '', sheets: inputSheets(company, c) }));
    expect((await screen.findAllByDisplayValue('شرکت آریا', undefined, { timeout: 5000 })).length).toBeGreaterThan(0);
  });

  it('a sheet with mistakes changes nothing and says what to do', async () => {
    render(<App />);
    await upload(templateBook('madm', c));
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    expect(dialog.textContent).toContain(i18n.t('import.failed.title'));
    expect(screen.queryByDisplayValue('شرکت آریا')).toBeNull();
  });

  it('the export dialog offers three formats and has no accessibility faults', async () => {
    localStorage.setItem('madm.problem.v1', JSON.stringify(company));
    history.replaceState(null, '', '/#solution');
    render(<App />);
    await act(async () => { fireEvent.click((await screen.findAllByRole('button', { name: i18n.t('export.open') }))[0]!); });
    const dialog = await screen.findByRole('dialog', undefined, { timeout: 5000 });
    const formats = within(dialog).getAllByRole('radio').filter((x) => /PDF|Word|Excel/.test(x.textContent ?? ''));
    expect(formats.map((x) => x.getAttribute('aria-checked'))).toEqual(['true', 'false', 'false']);
    const r = await axe.run(dialog, { rules: { 'color-contrast': { enabled: false } } });
    expect(r.violations.map((v) => v.id)).toEqual([]);
  });
});
