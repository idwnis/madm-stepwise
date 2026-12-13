// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useUndoable } from './useUndoable';

beforeEach(() => { localStorage.clear(); vi.useRealTimers(); });

describe('useUndoable', () => {
  it('starts from load(), saves under its key after a pause, undoes and redoes', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useUndoable('k-test', () => ({ n: 0 })));
    expect(result.current.value).toEqual({ n: 0 });
    act(() => result.current.update((v) => ({ n: v.n + 1 })));
    act(() => result.current.update((v) => ({ n: v.n + 1 })));
    expect(result.current.value).toEqual({ n: 2 });
    act(() => { vi.advanceTimersByTime(300); });
    expect(JSON.parse(localStorage.getItem('k-test')!)).toEqual({ n: 2 });
    act(() => result.current.undo());
    expect(result.current.value).toEqual({ n: 1 });
    expect(result.current.canRedo).toBe(true);
    act(() => result.current.redo());
    expect(result.current.value).toEqual({ n: 2 });
  });

  it('merges edits with the same coalesce key into one undo entry; an unchanged value adds none', () => {
    const { result } = renderHook(() => useUndoable('k-test', () => 'a'));
    act(() => result.current.update(() => 'ab', 'f'));
    act(() => result.current.update(() => 'abc', 'f'));
    act(() => result.current.update((v) => v));
    act(() => result.current.undo());
    expect(result.current.value).toBe('a');
    expect(result.current.canUndo).toBe(false);
  });

  it('keeps at most 100 undo steps', () => {
    const { result } = renderHook(() => useUndoable('k-test', () => 0));
    act(() => { for (let i = 1; i <= 120; i++) result.current.update(() => i); });
    act(() => { for (let i = 0; i < 150; i++) result.current.undo(); });
    expect(result.current.value).toBe(20);
  });

  it('survives a storage that throws on write', () => {
    vi.useFakeTimers();
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    const { result } = renderHook(() => useUndoable('k-test', () => 0));
    act(() => result.current.update(() => 1));
    expect(() => act(() => { vi.advanceTimersByTime(300); })).not.toThrow();
    set.mockRestore();
  });
});
