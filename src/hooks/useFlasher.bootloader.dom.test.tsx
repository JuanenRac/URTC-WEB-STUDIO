// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import '../i18n';
import { useFlasher, type FlashOptions } from './useFlasher';
import { BootloaderModel, type BoardFrame, type BootloaderExpectations } from '../../e2e/support/bootloaderModel';
import { CAN_ID_PAGE_ACK, CAN_ID_START_UPDATE, CAN_ID_STATUS, FLASH_PAGE_SIZE, THIS_HARDWARE_ID } from '../lib/flasher';
import { queryMainVersion, querySlaveVersion } from '../lib/boardVersion';

vi.mock('../lib/boardVersion', async (orig) => ({
  ...(await orig<typeof import('../lib/boardVersion')>()),
  queryMainVersion: vi.fn(),
  querySlaveVersion: vi.fn(),
}));

// Transfers against a model of the bootloaders that rebuilds the image from the frames: the wrong identifier, size, CRC, order,
// signature or version makes the board refuse, so a transfer that sends the wrong bytes cannot pass here.

/** Every position has its own value, over more than two pages. */
const image = new Uint8Array(2 * FLASH_PAGE_SIZE + 100).map((_, i) => (i * 31 + (i >> 8) * 7 + 1) & 0xff);
const signature = new Uint8Array(32).map((_, i) => 0x40 + i);
const record = new Uint8Array(76).map((_, i) => 0x90 ^ i);
const version = { major: 1, minorField: 2 };

const options = (extra: Partial<FlashOptions> = {}): FlashOptions => ({
  triggerBootloader: true, eraseFram: false, allowDowngrade: false, reportMajor: 1, reportMinor: 2, signature, ...extra,
});

function setup(expect_: BootloaderExpectations, stale?: BoardFrame) {
  const board = new BootloaderModel(expect_);
  const queue: BoardFrame[] = [];
  const sent: number[] = [];
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const take = (id: number) => {
    const at = queue.findIndex(f => f.id === id);
    if (at < 0) { now += 1000; return null; }
    const [found] = queue.splice(at, 1);
    return { ...found, dlc: found.data.length };
  };
  const bus = {
    isConnected: true,
    sendFrame: vi.fn(async (id: number, data: number[]) => {
      sent.push(id);
      const answers = board.receive(id, [...data]);
      queue.push(...answers);
      // a status left over from an earlier attempt, behind the one that says the bootloader is listening
      if (stale && answers.some(f => f.id === CAN_ID_STATUS && f.data[0] === 0x01)) queue.push(stale);
    }),
    flushFrames: vi.fn((id: number) => { for (let i = queue.length - 1; i >= 0; i--) if (queue[i].id === id) queue.splice(i, 1); }),
    waitForFrame: vi.fn(async (id: number) => take(id)),
    request: vi.fn(async (id: number, data: number[], answerId: number) => { queue.push(...board.receive(id, data)); return take(answerId); }),
  };
  const hook = renderHook(() => useFlasher(bus as never));
  return { board, bus, hook, sent };
}

async function attempt(fn: () => Promise<unknown>): Promise<string> {
  let failure = '';
  await act(async () => {
    try { await fn(); } catch (e) { failure = (e as Error).message; }
  });
  return failure;
}

const state = (s: ReturnType<typeof setup>) => s.hook.result.current.flasherState;
const appAnswer = (appMajor: number, appMinor: number, appPatch?: number) => ({
  responder: 'application' as const, hardwareId: THIS_HARDWARE_ID, appMajor, appMinor, appPatch, patchAware: appPatch !== undefined, acceptsPatchInEndUpdate: false,
});

beforeEach(() => {
  vi.mocked(queryMainVersion).mockReset().mockResolvedValue(null);
  vi.mocked(querySlaveVersion).mockReset().mockResolvedValue(null);
  // the pacing of the frames is not what is tested here
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((done: () => void) => { queueMicrotask(done); return 0; }) as never);
});
afterEach(() => { vi.restoreAllMocks(); });

describe('the main board takes exactly the image that was chosen', () => {
  it('with its signature record', async () => {
    const s = setup({ record, version });
    expect(await attempt(() => s.hook.result.current.flashMain(image, options({ signature: new Uint8Array(0), record })))).toBe('');
    expect(state(s).log).toContain('Update SUCCESS.');
    expect(Array.from(s.board.installed ?? [])).toEqual(Array.from(image));
  });

  it('with the HMAC of the earlier generation', async () => {
    const s = setup({ hmac: signature, version });
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toBe('');
    expect(Array.from(s.board.installed ?? [])).toEqual(Array.from(image));
  });

  it('and refuses another record, which the page reports', async () => {
    const s = setup({ record: new Uint8Array(76).fill(5), version });
    expect(await attempt(() => s.hook.result.current.flashMain(image, options({ signature: new Uint8Array(0), record })))).toMatch(/verification FAILED/i);
    expect(s.board.installed).toBeNull();
  });

  it('is not misled by a status left over from an earlier attempt', async () => {
    const s = setup({ hmac: signature, version }, { id: CAN_ID_STATUS, data: [0xff] });
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toBe('');
    expect(s.board.installed).not.toBeNull();
  });
});

describe('the expansion slave takes exactly the image that was chosen', () => {
  const slave = { triggerBootloader: true, reportMajor: 1, reportMinor: 2, record };

  it('installs it', async () => {
    const s = setup({ record, version });
    expect(await attempt(() => s.hook.result.current.flashSlave(image, slave))).toBe('');
    expect(Array.from(s.board.installed ?? [])).toEqual(Array.from(image));
  });

  it('and refuses another record', async () => {
    const s = setup({ record: new Uint8Array(76).fill(5), version });
    expect(await attempt(() => s.hook.result.current.flashSlave(image, slave))).toMatch(/verification FAILED/i);
    expect(s.board.installed).toBeNull();
  });
});

describe('a final status that never arrives', () => {
  const lose = (previous: ReturnType<typeof appAnswer> | null, after: ReturnType<typeof appAnswer> | null) => {
    vi.mocked(queryMainVersion).mockResolvedValueOnce(previous).mockResolvedValueOnce(after);
    return setup({ loseFinalStatus: true });
  };

  it('is a success only when the application now states the version sent', async () => {
    const s = lose(appAnswer(1, 1), appAnswer(1, 2));
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toBe('');
    expect(state(s).statusText).toMatch(/likely succeeded/i);
    expect(state(s).progress).toBe(100);
  });

  it('is a failure when the application states another version: the image was refused', async () => {
    const s = lose(appAnswer(1, 1), appAnswer(1, 1));
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toMatch(/1\.1.*1\.2.*not installed/);
    expect(state(s).log.join(' ')).not.toContain('Recovered');
  });

  it('cannot be judged when that version was already installed', async () => {
    const s = lose(appAnswer(1, 2), appAnswer(1, 2));
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toBe('');
    expect(state(s).statusText).toMatch(/cannot tell/i);
    expect(state(s).progress).toBe(95);
    expect(state(s).mode).toBe('idle');
  });

  it('is a failure when nothing answers, or only the bootloader does', async () => {
    const silent = lose(null, null);
    expect(await attempt(() => silent.hook.result.current.flashMain(image, options()))).toMatch(/60s/);
    const stuck = lose(null, { ...appAnswer(1, 2), responder: 'bootloader' } as never);
    expect(await attempt(() => stuck.hook.result.current.flashMain(image, options()))).toMatch(/60s/);
  });
});

describe('one transfer at a time', () => {
  it('refuses a second update or readback while one runs, and sends one START_UPDATE', async () => {
    const s = setup({ hmac: signature });
    const failures: string[] = [];
    await act(async () => {
      const first = s.hook.result.current.flashMain(image, options());
      const second = s.hook.result.current.flashMain(image, options()).catch((e: Error) => { failures.push(e.message); });
      const read = s.hook.result.current.readBack().catch((e: Error) => { failures.push(e.message); });
      await Promise.all([first, second, read]);
    });
    expect(failures).toHaveLength(2);
    expect(failures[0]).toMatch(/already running/i);
    expect(s.sent.filter(id => id === CAN_ID_START_UPDATE)).toHaveLength(1);
    // and the place is free again afterwards
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toBe('');
    expect(s.bus.waitForFrame).toHaveBeenCalledWith(CAN_ID_PAGE_ACK, 3000);
  });

  it('gives the place to one preparation only', () => {
    const s = setup({});
    expect(s.hook.result.current.reserve()).toBe(true);
    expect(s.hook.result.current.reserve()).toBe(false);
    s.hook.result.current.release();
    expect(s.hook.result.current.reserve()).toBe(true);
  });

  it('keeps a cancel pressed while the update was being prepared', async () => {
    const s = setup({ hmac: signature });
    expect(s.hook.result.current.reserve()).toBe(true);
    act(() => s.hook.result.current.cancel());
    expect(await attempt(() => s.hook.result.current.flashMain(image, options()))).toBe('Cancelled by user');
    expect(s.sent).toEqual([]);
  });
});
