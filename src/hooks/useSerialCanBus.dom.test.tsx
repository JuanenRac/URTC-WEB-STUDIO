// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useSerialCanBus } from './useSerialCanBus';
import * as busDetect from '../lib/busDetect';

/** A serial port that behaves as Web Serial does: a read error leaves the port open and offers a new stream; open() refuses an open port. */
function fakePort(errors: number, fatal = false) {
  let left = errors;
  const port = {
    opened: false,
    closed: 0,
    readers: 0,
    get readable(): unknown {
      if (!port.opened) return null;
      if (fatal && left === 0 && port.readers > 0) return null;
      return {
        getReader: () => {
          port.readers += 1;
          let release: (v: { value?: Uint8Array; done: boolean }) => void = () => undefined;
          return {
            read: () => {
              if (left > 0) { left -= 1; return Promise.reject(new Error('BufferOverrunError')); }
              return new Promise<{ value?: Uint8Array; done: boolean }>((resolve) => { release = resolve; });
            },
            cancel: async () => { release({ done: true }); },
            releaseLock: () => undefined,
          };
        },
      };
    },
    writable: { getWriter: () => ({ write: async () => undefined, releaseLock: () => undefined }) },
    open: vi.fn(async () => {
      if (port.opened) throw new Error('The port is already open.');
      port.opened = true;
    }),
    close: async () => { port.opened = false; port.closed += 1; },
  };
  return port;
}

function install(port: ReturnType<typeof fakePort>) {
  const serial = { requestPort: vi.fn(async () => port), addEventListener: vi.fn(), removeEventListener: vi.fn() };
  Object.defineProperty(navigator, 'serial', { configurable: true, value: serial });
  return serial;
}

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  vi.stubGlobal('alert', vi.fn());
  vi.spyOn(busDetect, 'detectBusRate').mockResolvedValue({ label: '1 Mbit/s' } as never);
  vi.spyOn(busDetect, 'openAtBusRate').mockResolvedValue(true as never);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });

describe('the serial port', () => {
  it('stays connected after a passing read error, with a new reader, and says data was lost', async () => {
    const port = fakePort(1);
    install(port);
    const hook = renderHook(() => useSerialCanBus(() => {}));
    await act(async () => { await hook.result.current.connect(); });
    await settle();
    expect(hook.result.current.isConnected).toBe(true);
    expect(port.readers).toBe(2);
    expect(hook.result.current.sendError).toBeTruthy();
    await act(async () => { await hook.result.current.disconnect(); });
    expect(port.opened).toBe(false);
  });

  it('is closed when it is lost for good, so that connecting again works', async () => {
    const port = fakePort(1, true);
    install(port);
    const hook = renderHook(() => useSerialCanBus(() => {}));
    await act(async () => { await hook.result.current.connect(); });
    await settle();
    expect(hook.result.current.isConnected).toBe(false);
    expect(port.closed).toBe(1);
    await act(async () => { await hook.result.current.connect(); });
    expect(port.open).toHaveBeenCalledTimes(2);
    expect(port.opened).toBe(true);
  });

  it('takes a second click while connecting as nothing: one connection stays', async () => {
    const port = fakePort(0);
    const serial = install(port);
    const hook = renderHook(() => useSerialCanBus(() => {}));
    await act(async () => {
      const first = hook.result.current.connect();
      const second = hook.result.current.connect();
      await Promise.all([first, second]);
    });
    expect(serial.requestPort).toHaveBeenCalledTimes(1);
    expect(port.closed).toBe(0);
    expect(hook.result.current.isConnected).toBe(true);
    await act(async () => { await hook.result.current.disconnect(); });
  });
});
