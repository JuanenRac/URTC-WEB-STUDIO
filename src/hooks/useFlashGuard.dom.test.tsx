// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useFlashGuard } from './useFlashGuard';

const leaving = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};

function lockSource() {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ release }));
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  return { request, release };
}

afterEach(() => { vi.restoreAllMocks(); Reflect.deleteProperty(navigator, 'wakeLock'); });

describe('useFlashGuard', () => {
  it('asks before the page is left and keeps the screen awake while a transfer runs, and stops afterwards', async () => {
    const { request, release } = lockSource();
    const hook = renderHook(({ busy }) => useFlashGuard(busy), { initialProps: { busy: false } });
    expect(leaving()).toBe(false);
    expect(request).not.toHaveBeenCalled();
    await act(async () => { hook.rerender({ busy: true }); });
    expect(leaving()).toBe(true);
    expect(request).toHaveBeenCalledWith('screen');
    // the browser drops the lock of a hidden page: it is asked again when the page is seen
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(request).toHaveBeenCalledTimes(1);
    visibility.mockReturnValue('visible');
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    expect(request).toHaveBeenCalledTimes(2);
    await act(async () => { hook.rerender({ busy: false }); });
    expect(leaving()).toBe(false);
    expect(release).toHaveBeenCalled();
  });

  it('releases a lock that arrives after the transfer ended, and works in a browser with none', async () => {
    const { release } = lockSource();
    const hook = renderHook(() => useFlashGuard(true));
    hook.unmount();
    await act(async () => {});
    expect(release).toHaveBeenCalled();
    Reflect.deleteProperty(navigator, 'wakeLock');
    const bare = renderHook(() => useFlashGuard(true));
    expect(leaving()).toBe(true);
    bare.unmount();
  });
});
