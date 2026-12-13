// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import '../../i18n';
import { App } from '../App';
import { runModm } from '../../problem/modm/run';
import { problemOf } from '../../samples/ch2';
import { ex2_12 } from '../../engine/modm/__fixtures__/ch2';
import { ModmErrorBoundary } from './ModmErrorBoundary';

vi.mock('../../problem/modm/run', async (orig) => {
  const m = await orig<typeof import('../../problem/modm/run')>();
  return { ...m, runModm: vi.fn(m.runModm) };
});

beforeEach(() => {
  cleanup();
  localStorage.clear();
  vi.mocked(runModm).mockClear();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

describe('MODM solution robustness', () => {
  it('a cold load on #modm/solution paints the page before it solves', async () => {
    localStorage.setItem('modm-problem-v1', JSON.stringify(problemOf(ex2_12.model, { id: 'goal', mode: 'priorityTableau' })));
    localStorage.setItem('side', 'modm');
    history.replaceState(null, '', '/#modm/solution');
    const { container } = render(<App />);
    // first paint: the editor with a busy placeholder, no solve yet (the solve waits for a later task)
    // generous waits: under a full parallel run the lazy chunks and the solve can take well over the 1 s default
    await waitFor(() => expect(container.querySelector('main [aria-busy="true"]')).toBeTruthy(), { timeout: 10000 });
    expect(screen.getAllByRole('button', { name: 'مسئله‌ی جدید' }).length).toBeGreaterThan(0);
    expect(vi.mocked(runModm)).not.toHaveBeenCalled();
    await screen.findByRole('heading', { level: 3, name: 'مدل چندهدفه' }, { timeout: 15000 });
    expect(vi.mocked(runModm)).toHaveBeenCalled();
  }, 20000);

  it('the error boundary shows its fallback instead of unmounting', () => {
    const Boom = () => { throw new Error('render failed'); };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<div><p>outside</p><ModmErrorBoundary resetKey={1} fallback={<p role="alert">fallback</p>}><Boom /></ModmErrorBoundary></div>);
    expect(screen.getByRole('alert').textContent).toBe('fallback');
    expect(screen.getByText('outside')).toBeTruthy();
  });
});
