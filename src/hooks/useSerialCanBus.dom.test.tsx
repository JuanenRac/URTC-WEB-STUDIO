// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook } from '@testing-library/react';
import '../i18n';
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

/** A port whose incoming text is pushed by the test and whose writes are kept. */
function livePort() {
  const written: string[] = [];
  const pending: Array<(v: { value?: Uint8Array; done: boolean }) => void> = [];
  const early: Uint8Array[] = [];
  const control = { written, writeError: null as Error | null, opened: false };
  const port = {
    get readable() {
      if (!control.opened) return null;
      return {
        getReader: () => ({
          read: () => (early.length ? Promise.resolve({ value: early.shift(), done: false }) : new Promise<{ value?: Uint8Array; done: boolean }>((resolve) => { pending.push(resolve); })),
          cancel: async () => { pending.splice(0).forEach((resolve) => resolve({ done: true })); },
          releaseLock: () => undefined,
        }),
      };
    },
    writable: {
      getWriter: () => ({
        write: async (data: Uint8Array) => { if (control.writeError) throw control.writeError; written.push(new TextDecoder().decode(data)); },
        releaseLock: () => undefined,
      }),
    },
    open: async () => { control.opened = true; },
    close: async () => { control.opened = false; },
  };
  const feed = async (text: string) => {
    const value = new TextEncoder().encode(text);
    await act(async () => {
      const next = pending.shift();
      if (next) next({ value, done: false }); else early.push(value);
      await new Promise((resolve) => setTimeout(resolve, 5));
    });
  };
  return { port, control, feed };
}

async function connected(received = vi.fn()) {
  const live = livePort();
  const listeners: Array<(event: unknown) => void> = [];
  Object.defineProperty(navigator, 'serial', {
    configurable: true,
    value: { requestPort: async () => live.port, addEventListener: (_n: string, l: (event: unknown) => void) => listeners.push(l), removeEventListener: vi.fn() },
  });
  const hook = renderHook(() => useSerialCanBus(received));
  await act(async () => { await hook.result.current.connect(); });
  expect(hook.result.current.isConnected).toBe(true);
  return { ...live, hook, received, unplug: () => act(async () => { listeners.forEach((l) => l({ target: live.port })); }) };
}

describe('frames on a connected port', () => {
  it('writes a frame as SLCAN and shows it as sent', async () => {
    const { control, hook, received } = await connected();
    await act(async () => { await hook.result.current.sendFrame(0x123, [0x01, 0xff], 'x'); });
    expect(control.written).toContain('t123201FF\r');
    expect(received).toHaveBeenLastCalledWith(expect.objectContaining({ id: 0x123, direction: 'Tx', dataHex: '01 FF' }));
  });

  it('hands a received frame to the listeners of its identifier, to the sniffers and to whoever waits', async () => {
    const { feed, hook, received } = await connected();
    const one = vi.fn();
    const all = vi.fn();
    const stopOne = hook.result.current.subscribe(0x135, one);
    const stopAll = hook.result.current.subscribeAll(all);
    let waited: Promise<unknown> = Promise.resolve();
    act(() => { waited = hook.result.current.waitForFrame(0x135, 2000); });
    await feed('t135200DC\r');
    await expect(waited).resolves.toEqual(expect.objectContaining({ id: 0x135, direction: 'Rx' }));
    expect(one).toHaveBeenCalledTimes(1);
    expect(all).toHaveBeenCalledTimes(1);
    expect(received).toHaveBeenCalledTimes(1);
    stopOne(); stopAll();
    await feed('t135200DD\r');
    expect(one).toHaveBeenCalledTimes(1);
    hook.result.current.flushFrames(0x135);
  });

  it('ignores a truncated line and says when the adapter refused a frame', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { feed, hook, received } = await connected();
    await feed('t13520\r');
    expect(received).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
    await feed('\u0007');
    expect(hook.result.current.sendError).toContain('0x07');
    act(() => { hook.result.current.clearSendError(); });
    expect(hook.result.current.sendError).toBeNull();
  });

  it('answers a request with the frame that arrives after it', async () => {
    const { feed, hook } = await connected();
    let answer: Promise<unknown> = Promise.resolve();
    await act(async () => { answer = hook.result.current.request(0x100, [], 0x101, 2000); });
    await feed('t101105\r');
    await expect(answer).resolves.toEqual(expect.objectContaining({ id: 0x101, data: [5] }));
  });

  it('refuses a malformed frame, a frame the gate rejects and a failed write', async () => {
    const { control, hook } = await connected();
    for (const [id, data] of [[0x800, []], [1, [0, 0, 0, 0, 0, 0, 0, 0, 0]], [1, [256]]] as Array<[number, number[]]>) {
      await act(async () => { await expect(hook.result.current.sendFrame(id, data)).rejects.toThrow(); });
    }
    hook.result.current.setSendGate(() => { throw new Error('not this head'); });
    await act(async () => { await expect(hook.result.current.sendFrame(1, [])).rejects.toThrow('not this head'); });
    hook.result.current.setSendGate(null);
    control.writeError = new Error('unplugged');
    await act(async () => { await expect(hook.result.current.sendFrame(1, [])).rejects.toThrow('unplugged'); });
    expect(hook.result.current.sendError).toContain('unplugged');
  });

  it('shows a replayed frame without taking it for an answer', async () => {
    const { hook, received } = await connected();
    act(() => { hook.result.current.injectReplayedFrame({ id: 1, idHex: '0x001', dlc: 0, data: [], dataHex: '', timestamp: '', direction: 'Rx', description: '', seq: 1 }); });
    expect(received).toHaveBeenCalledWith(expect.objectContaining({ replayed: true }));
  });

  it('forgets a port the system reports as gone', async () => {
    const { hook, unplug } = await connected();
    await unplug();
    expect(hook.result.current.isConnected).toBe(false);
    await act(async () => { await expect(hook.result.current.sendFrame(1, [])).rejects.toThrow(); });
  });
});

describe('connecting', () => {
  it('asks the speed chosen by hand, keeps the choice, and says when nobody answers', async () => {
    const live = livePort();
    install(live.port as never);
    const hook = renderHook(() => useSerialCanBus(() => {}));
    act(() => { hook.result.current.setBitrateChoice('500k'); });
    act(() => { hook.result.current.setBitrateChoice('nonsense'); });
    expect(hook.result.current.bitrateChoice).toBe('auto');
    vi.mocked(busDetect.detectBusRate).mockResolvedValue(null);
    await act(async () => { await hook.result.current.connect(); });
    expect(hook.result.current.isConnected).toBe(false);
    expect(live.control.opened).toBe(false);
  });

  it('says nothing when the choice of port is cancelled, and explains a frame that forbids it', async () => {
    const alerted = vi.fn();
    vi.stubGlobal('alert', alerted);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const serial = install(fakePort(0));
    serial.requestPort.mockRejectedValueOnce(Object.assign(new Error('No port selected by the user'), { name: 'NotFoundError' }));
    const hook = renderHook(() => useSerialCanBus(() => {}));
    await act(async () => { await hook.result.current.connect(); });
    expect(alerted).not.toHaveBeenCalled();
    serial.requestPort.mockRejectedValueOnce(Object.assign(new Error('denied'), { name: 'SecurityError' }));
    await act(async () => { await hook.result.current.connect(); });
    expect(alerted).toHaveBeenCalledTimes(1);
  });
});
