// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { confirmedOff } from '../lib/adapterRefusals';
import { useSerialCanBus } from './useSerialCanBus';

i18n.use(initReactI18next).init({ lng: 'en', resources: {}, interpolation: { escapeValue: false } });

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

// An adapter that hears a board (so the connection opens) and answers a bell to the frames it is told to refuse.
function fakeAdapter(refuse: (line: string) => boolean) {
  const written: string[] = [];
  const waiting: Array<(r: { value?: Uint8Array; done: boolean }) => void> = [];
  const queue: Uint8Array[] = [];
  const say = (text: string) => {
    const value = new TextEncoder().encode(text);
    const next = waiting.shift();
    if (next) next({ value, done: false }); else queue.push(value);
  };
  const port = {
    open: async () => {},
    close: async () => {},
    writable: { getWriter: () => ({
      write: async (bytes: Uint8Array) => { const line = new TextDecoder().decode(bytes); written.push(line); if (refuse(line)) say('\u0007'); },
      releaseLock: () => {},
    }) },
    readable: { getReader: () => ({
      read: () => new Promise<{ value?: Uint8Array; done: boolean }>((resolve) => {
        const value = queue.shift();
        if (value) resolve({ value, done: false }); else waiting.push(resolve);
      }),
      cancel: async () => { waiting.splice(0).forEach((resolve) => resolve({ done: true })); },
      releaseLock: () => {},
    }) },
  };
  Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => port, addEventListener: () => {}, removeEventListener: () => {} } });
  return { written, say };
}

describe('a frame the adapter refuses', () => {
  it('is shown, and an off frame is sent again until it gives up', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const adapter = fakeAdapter((line) => line.startsWith('t130'));
    const hook = renderHook(() => useSerialCanBus(() => {}));
    const board = setInterval(() => adapter.say('t7F90\r'), 20);
    try {
      await act(async () => { await hook.result.current.connect(); });
    } finally {
      clearInterval(board);
    }
    expect(hook.result.current.isConnected).toBe(true);
    await act(async () => {
      await expect(confirmedOff(() => hook.result.current.sendFrame(0x130, [0, 0]))).rejects.toThrow('0x07');
    });
    expect(adapter.written.filter((line) => line.startsWith('t130')).length).toBe(3);
    expect(hook.result.current.sendError).toContain('0x07');
    await act(async () => { await hook.result.current.disconnect(); });
  }, 30000);
});
