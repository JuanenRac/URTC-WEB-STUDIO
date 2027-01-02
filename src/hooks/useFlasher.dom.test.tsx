// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import '../i18n';
import { useFlasher, type FlashOptions } from './useFlasher';
import {
  CAN_ID_BOOTLOADER_SIGNATURE_CHUNK, CAN_ID_DATA, CAN_ID_END_UPDATE, CAN_ID_AUTHORIZE_DOWNGRADE, CAN_ID_ENTER_BOOTLOADER, CAN_ID_ERROR_COUNTERS_RESPONSE,
  CAN_ID_HMAC_CHUNK, CAN_ID_PAGE_ACK, CAN_ID_QUERY_ERROR_COUNTERS, CAN_ID_READBACK, CAN_ID_READBACK_PAGE_ACK,
  CAN_ID_SLAVE_DATA, CAN_ID_SLAVE_DIGEST_CHUNK, CAN_ID_SLAVE_END_UPDATE, CAN_ID_SLAVE_ENTER_BOOTLOADER, CAN_ID_SLAVE_PROGRESS,
  CAN_ID_SLAVE_RECORD_CHUNK, CAN_ID_SLAVE_START_UPDATE, CAN_ID_SLAVE_STATUS, CAN_ID_SLAVE_VERIFY_FAIL_REASON, CAN_ID_START_UPDATE,
  CAN_ID_STATUS, FLASH_PAGE_SIZE, APP_MAX_SIZE, SLAVE_APP_MAX_SIZE,
} from '../lib/flasher';
import { CAN_ID_ERASE_FRAM } from '../lib/canIds';
import { queryMainVersion, querySlaveVersion, querySlaveApplicationVersion } from '../lib/boardVersion';
import { queryKeyRotation } from '../lib/keyRotation';
import { queryVersionRule, versionRuleQueryEnabled } from '../lib/versionRule';

vi.mock('../lib/boardVersion', async (orig) => ({
  ...(await orig<typeof import('../lib/boardVersion')>()),
  queryMainVersion: vi.fn(),
  querySlaveVersion: vi.fn(),
  querySlaveApplicationVersion: vi.fn(),
}));
vi.mock('../lib/keyRotation', async (orig) => ({
  ...(await orig<typeof import('../lib/keyRotation')>()),
  queryKeyRotation: vi.fn(),
}));
vi.mock('../lib/versionRule', async (orig) => ({
  ...(await orig<typeof import('../lib/versionRule')>()),
  versionRuleQueryEnabled: vi.fn(() => false),
  queryVersionRule: vi.fn(),
}));

type Frame = { id: number; data: number[]; dlc: number };
const frame = (id: number, data: number[]): Frame => ({ id, data, dlc: data.length });

interface Plan {
  connected?: boolean;
  /** What waitForFrame(0x7F?) answers with, in order; null or nothing left = silence. */
  status?: (number[] | null)[];
  ack?: 'ok' | 'none' | 'short' | 'wrong';
  /** Answers by the id of the request. */
  requests?: Record<number, () => Frame | null>;
  /** Chunks served on the readback id. */
  chunks?: (Frame | null)[];
  onSend?: Record<number, () => void>;
  onStatusWait?: () => void;
  onAckWait?: () => void;
  /** Milliseconds the clock moves each time nothing answers. */
  tick?: number;
  /** Milliseconds the clock moves with each readback chunk served. */
  chunkTick?: number;
}

function setup(plan: Plan = {}) {
  const sent: { id: number; data: number[] }[] = [];
  let now = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => now);
  const tick = plan.tick ?? 1000;
  const statuses = [...(plan.status ?? [[0x01], [0x03], [0x04]])];
  const chunks = [...(plan.chunks ?? [])];
  let acked = 0;
  const bus = {
    isConnected: plan.connected ?? true,
    sendFrame: vi.fn(async (id: number, data: number[]) => { sent.push({ id, data: [...data] }); plan.onSend?.[id]?.(); }),
    flushFrames: vi.fn(),
    request: vi.fn(async (id: number) => {
      const answer = plan.requests?.[id]?.() ?? null;
      if (!answer) now += tick;
      return answer;
    }),
    waitForFrame: vi.fn(async (id: number) => {
      if (id === CAN_ID_STATUS) {
        plan.onStatusWait?.();
        const next = statuses.shift();
        if (!next) { now += tick; return null; }
        return frame(id, next);
      }
      if (id === CAN_ID_PAGE_ACK) {
        plan.onAckWait?.();
        switch (plan.ack ?? 'ok') {
          case 'none': return null;
          case 'short': return frame(id, [0, 0]);
          case 'wrong': return frame(id, [0, 0, 0, 99]);
          default: return frame(id, [0, 0, 0, acked++]);
        }
      }
      if (id === CAN_ID_READBACK) {
        const next = chunks.shift();
        if (!next) { now += tick; return null; }
        now += plan.chunkTick ?? 0;
        return next;
      }
      return null;
    }),
  };
  const hook = renderHook(() => useFlasher(bus as never));
  const cancel = () => hook.result.current.cancel();
  return { bus, sent, hook, cancel, plan };
}

async function attempt(fn: () => Promise<unknown>): Promise<string> {
  let failure = '';
  await act(async () => {
    try { await fn(); } catch (e) { failure = (e as Error).message; }
  });
  return failure;
}

const image = (n = 16) => new Uint8Array(n).fill(0xAA);
const record = (head = 0xA1) => new Uint8Array(76).map((_, i) => (i < 8 ? head : i));
const options = (extra: Partial<FlashOptions> = {}): FlashOptions => ({
  triggerBootloader: false, eraseFram: false, allowDowngrade: false, reportMajor: 1, reportMinor: 2, signature: new Uint8Array(32), ...extra,
});
const KEY = 'a1a1a1a1a1a1a1a1';
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const bootloader = (extra: Record<string, unknown> = {}): any => ({ responder: 'bootloader', hardwareId: 1, appMajor: 0, appMinor: 0, patchAware: true, acceptsPatchInEndUpdate: false, ...extra });
const text = (h: ReturnType<typeof setup>['hook']) => h.result.current.flasherState;
const ids = (sent: { id: number }[]) => sent.map(f => f.id);

beforeEach(() => {
  vi.mocked(queryMainVersion).mockReset().mockResolvedValue(null);
  vi.mocked(querySlaveVersion).mockReset().mockResolvedValue(null);
  vi.mocked(querySlaveApplicationVersion).mockReset().mockResolvedValue(null);
  vi.mocked(queryKeyRotation).mockReset().mockResolvedValue(null);
  vi.mocked(queryVersionRule).mockReset().mockResolvedValue(null);
  vi.mocked(versionRuleQueryEnabled).mockReset().mockReturnValue(false);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('flashMain: the transfer', () => {
  it('sends the HMAC, the pages and the end, and ends idle at 100 %', async () => {
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toBe('');
    const sentIds = ids(s.sent);
    expect(sentIds.filter(i => i === CAN_ID_HMAC_CHUNK)).toHaveLength(4);
    expect(sentIds.filter(i => i === CAN_ID_BOOTLOADER_SIGNATURE_CHUNK)).toHaveLength(0);
    expect(sentIds.filter(i => i === CAN_ID_DATA)).toHaveLength(2);
    expect(sentIds[sentIds.length - 1]).toBe(CAN_ID_END_UPDATE);
    expect(text(s.hook).mode).toBe('idle');
    expect(text(s.hook).progress).toBe(100);
    expect(text(s.hook).statusText).toContain('1.2');
    expect(text(s.hook).log.length).toBeGreaterThan(2);
  });

  it('sends the record and no HMAC to a bootloader that verifies the record', async () => {
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options({ signature: new Uint8Array(0), record: record() })))).toBe('');
    expect(ids(s.sent).filter(i => i === CAN_ID_BOOTLOADER_SIGNATURE_CHUNK)).toHaveLength(11);
    expect(ids(s.sent)).not.toContain(CAN_ID_HMAC_CHUNK);
  });

  it('erases the F-RAM first, says whether it was confirmed, and resets into the bootloader', async () => {
    const confirmed = setup({ requests: { [CAN_ID_ERASE_FRAM]: () => frame(1, [1]) } });
    expect(await attempt(() => confirmed.hook.result.current.flashMain(image(), options({ triggerBootloader: true, eraseFram: true })))).toBe('');
    expect(confirmed.bus.request).toHaveBeenCalledWith(CAN_ID_ERASE_FRAM, expect.anything(), expect.anything(), 2000, expect.any(String));
    expect(ids(confirmed.sent)).toContain(CAN_ID_ENTER_BOOTLOADER);
    expect(text(confirmed.hook).log.some(l => /F-RAM/.test(l))).toBe(true);
    const silent = setup();
    expect(await attempt(() => silent.hook.result.current.flashMain(image(), options({ triggerBootloader: true, eraseFram: true })))).toBe('');
    expect(text(silent.hook).log.some(l => /F-RAM/.test(l))).toBe(true);
    expect(text(silent.hook).log.join('|')).not.toBe(text(confirmed.hook).log.join('|'));
  });

  it('resets into the bootloader without erasing the F-RAM when it was not asked for', async () => {
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options({ triggerBootloader: true })))).toBe('');
    expect(s.bus.request).not.toHaveBeenCalled();
    expect(s.bus.flushFrames).toHaveBeenCalledWith(CAN_ID_STATUS);
  });

  it('acknowledges every full page and leaves the last partial page for after END_UPDATE', async () => {
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(FLASH_PAGE_SIZE + 16), options()))).toBe('');
    const waits = s.bus.waitForFrame.mock.calls.filter(c => c[0] === CAN_ID_PAGE_ACK);
    expect(waits).toHaveLength(1);
    expect(text(s.hook).progress).toBe(100);
  });

  it('acknowledges the last page of an image that fills its pages exactly', async () => {
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(FLASH_PAGE_SIZE), options()))).toBe('');
    expect(s.bus.waitForFrame.mock.calls.filter(c => c[0] === CAN_ID_PAGE_ACK)).toHaveLength(1);
  });

  it('declares the patch only to a bootloader that announced the extension', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ acceptsPatchInEndUpdate: true }));
    const yes = setup();
    expect(await attempt(() => yes.hook.result.current.flashMain(image(), options({ reportPatch: 3 })))).toBe('');
    const end = yes.sent.find(f => f.id === CAN_ID_END_UPDATE)!.data;
    expect(end[6] & 0x7F).toBe(3);
    expect(end[6] & 0x80).not.toBe(0);
    expect(text(yes.hook).statusText).toContain('1.2.3');

    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ acceptsPatchInEndUpdate: false }));
    const no = setup();
    expect(await attempt(() => no.hook.result.current.flashMain(image(), options({ reportPatch: 3 })))).toBe('');
    expect(no.sent.find(f => f.id === CAN_ID_END_UPDATE)!.data.slice(6)).toEqual([0, 2]);
    expect(text(no.hook).statusText).not.toContain('1.2.3');

    vi.mocked(queryMainVersion).mockRejectedValue(new Error('bus'));
    const broken = setup();
    expect(await attempt(() => broken.hook.result.current.flashMain(image(), options({ reportPatch: 3 })))).toBe('');
    expect(broken.sent.find(f => f.id === CAN_ID_END_UPDATE)!.data.slice(6)).toEqual([0, 2]);

    vi.mocked(queryMainVersion).mockResolvedValue({ ...bootloader({ acceptsPatchInEndUpdate: true }), responder: 'application' });
    const app = setup();
    expect(await attempt(() => app.hook.result.current.flashMain(image(), options({ reportPatch: 3 })))).toBe('');
    expect(app.sent.find(f => f.id === CAN_ID_END_UPDATE)!.data.slice(6)).toEqual([0, 2]);
  });
});

describe('flashMain: refusals before anything is sent', () => {
  it('refuses an empty image, an image over the slot, and signatures of the wrong size', async () => {
    const s = setup();
    const run = (data: Uint8Array, extra: Partial<FlashOptions> = {}) => attempt(() => s.hook.result.current.flashMain(data, options(extra)));
    expect(await run(new Uint8Array(0))).toMatch(/empty/i);
    expect(await run(new Uint8Array(APP_MAX_SIZE + 1))).toContain(String(APP_MAX_SIZE));
    expect(await run(image(), { record: new Uint8Array(10) })).toContain('76');
    expect(await run(image(), { signature: new Uint8Array(5) })).toContain('32');
    expect(await run(image(), { signature: new Uint8Array(0) })).toContain('32');
    expect(s.sent).toEqual([]);
  });

  it('says that the page must be served over HTTPS when Web Crypto is missing', async () => {
    const s = setup();
    vi.stubGlobal('crypto', { subtle: undefined });
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toMatch(/HTTPS|localhost/);
    vi.stubGlobal('crypto', undefined);
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toMatch(/HTTPS|localhost/);
    const slave = await attempt(() => s.hook.result.current.flashSlave(image(), { triggerBootloader: false, reportMajor: 1, reportMinor: 0, record: record() }));
    expect(slave).toMatch(/HTTPS|localhost/);
    expect(s.sent).toEqual([]);
  });

  it('stops when the bootloader does not say it is listening', async () => {
    const silent = setup({ status: [] });
    expect(await attempt(() => silent.hook.result.current.flashMain(image(), options()))).toMatch(/not responding/i);
    const wrong = setup({ status: [[0x02]] });
    expect(await attempt(() => wrong.hook.result.current.flashMain(image(), options()))).toMatch(/not responding/i);
    expect(ids(wrong.sent)).not.toContain(CAN_ID_START_UPDATE);
  });

  it('stops when the bootloader refuses to start, whatever way it says it', async () => {
    for (const status of [[[0x01], [0x05]], [[0x01], [0xFF]], [[0x01], null], [[0x01], [0x02], [0x02]]] as (number[] | null)[][]) {
      const s = setup({ status });
      expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toMatch(/rejected/i);
      expect(ids(s.sent)).toContain(CAN_ID_START_UPDATE);
      expect(ids(s.sent)).not.toContain(CAN_ID_DATA);
    }
  });

  it('waits through ERASING for RECEIVING', async () => {
    const s = setup({ status: [[0x01], [0x02], [0x03], [0x04]] });
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toBe('');
  });
});

describe('flashMain: the signing key', () => {
  const key = (extra: Partial<FlashOptions> = {}) => options({ signingKeyId: KEY, ...extra });

  it('says nothing is compared when the bootloader publishes no key', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader());
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), key()))).toBe('');
    expect(text(s.hook).log.some(l => /does not publish/.test(l))).toBe(true);
  });

  it('says the key matches, and does not refuse', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ bootKeyId: KEY }));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ refuseKeyMismatch: true })))).toBe('');
    expect(text(s.hook).log.some(l => l.includes(KEY))).toBe(true);
  });

  it('refuses a mismatch before anything is erased when asked to', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ bootKeyId: 'bbbbbbbbbbbbbbbb' }));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ refuseKeyMismatch: true })))).toContain('bbbbbbbbbbbbbbbb');
    expect(ids(s.sent)).not.toContain(CAN_ID_START_UPDATE);
  });

  it('only logs a mismatch when not asked to refuse', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ bootKeyId: 'bbbbbbbbbbbbbbbb' }));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), key()))).toBe('');
    expect(text(s.hook).log.some(l => l.includes('bbbbbbbbbbbbbbbb'))).toBe(true);
  });

  it('takes the key of the record over the manifest', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ bootKeyId: 'c3'.repeat(8) }));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ signature: new Uint8Array(0), record: record(0xC3), refuseKeyMismatch: true })))).toBe('');
  });

  it('survives a version query that fails', async () => {
    vi.mocked(queryMainVersion).mockRejectedValue(new Error('bus'));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ signature: new Uint8Array(0), record: record(0xC3), refuseKeyMismatch: true })))).toBe('');
    expect(text(s.hook).log.some(l => /does not publish|not compared/.test(l))).toBe(false);
  });

  it('reads the rule of the bootloader only when the configuration asks for it', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ bootKeyId: KEY }));
    vi.mocked(versionRuleQueryEnabled).mockReturnValue(true);
    const rules = [
      { status: 0, mode: 'accept_patchless', stored: true, counter: 7 },
      { status: 0, mode: 'strict', stored: false, counter: 0 },
      null,
    ] as const;
    for (const rule of rules) {
      vi.mocked(queryVersionRule).mockResolvedValue(rule as never);
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key()))).toBe('');
      expect(queryVersionRule).toHaveBeenCalled();
    }
    vi.mocked(queryVersionRule).mockRejectedValue(new Error('silent'));
    const failing = setup();
    expect(await attempt(() => failing.hook.result.current.flashMain(image(), key()))).toBe('');
    vi.mocked(queryVersionRule).mockClear();
    vi.mocked(versionRuleQueryEnabled).mockReturnValue(false);
    const off = setup();
    await attempt(() => off.hook.result.current.flashMain(image(), key()));
    expect(queryVersionRule).not.toHaveBeenCalled();
  });

  it('does not read the rule of a board that is not a bootloader', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue({ ...bootloader({ bootKeyId: KEY }), responder: 'application' });
    vi.mocked(versionRuleQueryEnabled).mockReturnValue(true);
    const s = setup();
    await attempt(() => s.hook.result.current.flashMain(image(), key()));
    expect(queryVersionRule).not.toHaveBeenCalled();
    expect(queryKeyRotation).not.toHaveBeenCalled();
  });

  describe('during a rotation of the key', () => {
    beforeEach(() => vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ bootKeyId: 'bbbbbbbbbbbbbbbb' })));

    it('refuses an image whose key neither of the two keys is', async () => {
      vi.mocked(queryKeyRotation).mockResolvedValue({ count: 2, rotating: true, currentRevoked: false, secondsLeft: 600, keys: ['cccccccccccccccc', 'dddddddddddddddd'] });
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ refuseKeyMismatch: true })))).toContain('cccccccccccccccc');
    });

    it('warns that an image of the previous key stops being accepted', async () => {
      vi.mocked(queryKeyRotation).mockResolvedValue({ count: 2, rotating: true, currentRevoked: false, secondsLeft: 600, keys: ['cccccccccccccccc', KEY] });
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ refuseKeyMismatch: true })))).toBe('');
      expect(text(s.hook).log.some(l => l.includes('10'))).toBe(true);
    });

    it('accepts an image of the only key', async () => {
      vi.mocked(queryKeyRotation).mockResolvedValue({ count: 1, rotating: false, currentRevoked: false, keys: [KEY] });
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ refuseKeyMismatch: true })))).toBe('');
    });

    it('says that the current key is revoked', async () => {
      vi.mocked(queryKeyRotation).mockResolvedValue({ count: 1, rotating: false, currentRevoked: true, keys: [] });
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key()))).toBe('');
      expect(text(s.hook).log.some(l => /revoked/.test(l))).toBe(true);
    });

    it('falls back to the plain comparison when the bootloader says nothing of rotation', async () => {
      vi.mocked(queryKeyRotation).mockRejectedValue(new Error('no'));
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key({ refuseKeyMismatch: true })))).toContain('bbbbbbbbbbbbbbbb');
    });

    it('says nothing about keys when the rotation answer has none to show', async () => {
      vi.mocked(queryKeyRotation).mockResolvedValue({ count: 0, rotating: false, currentRevoked: false, keys: [] });
      const s = setup();
      expect(await attempt(() => s.hook.result.current.flashMain(image(), key()))).toBe('');
    });
  });
});

describe('flashMain: a downgrade', () => {
  it('goes ahead with the fixed bytes when the version query fails', async () => {
    vi.mocked(queryMainVersion).mockRejectedValue(new Error('bus'));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options({ allowDowngrade: true })))).toBe('');
    expect(s.sent.filter(f => f.id === CAN_ID_AUTHORIZE_DOWNGRADE)).toHaveLength(1);
  });

  it('names the file of the order that is missing', async () => {
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader({ wantsSignedDowngrade: true }));
    const s = setup();
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options({ allowDowngrade: true, downgradeOrderName: 'fw.bin.downgrade' })))).toContain('fw.bin.downgrade');
  });
});

describe('flashMain: the page acknowledgements', () => {
  it('fails when a page is never acknowledged, after three tries', async () => {
    const s = setup({ ack: 'none' });
    expect(await attempt(() => s.hook.result.current.flashMain(image(FLASH_PAGE_SIZE + 8), options()))).toMatch(/page-ACK/i);
    expect(s.bus.waitForFrame.mock.calls.filter(c => c[0] === CAN_ID_PAGE_ACK)).toHaveLength(3);
  });

  it('fails on an acknowledgement that is too short', async () => {
    const s = setup({ ack: 'short' });
    expect(await attempt(() => s.hook.result.current.flashMain(image(FLASH_PAGE_SIZE + 8), options()))).toMatch(/page-ACK/i);
  });

  it('fails on an acknowledgement of another page and never resends the page', async () => {
    const s = setup({ ack: 'wrong' });
    expect(await attempt(() => s.hook.result.current.flashMain(image(FLASH_PAGE_SIZE + 8), options()))).toMatch(/mismatch/i);
    expect(ids(s.sent).filter(i => i === CAN_ID_DATA)).toHaveLength(FLASH_PAGE_SIZE / 8);
  });
});

describe('flashMain: the end of the update', () => {
  it('names the reason the bootloader gives for a failed verification', async () => {
    const known = setup({ status: [[0x01], [0x03], [0x05, 0x01]] });
    expect(await attempt(() => known.hook.result.current.flashMain(image(), options()))).toContain('incomplete transfer');
    const unknown = setup({ status: [[0x01], [0x03], [0x05, 0x63]] });
    expect(await attempt(() => unknown.hook.result.current.flashMain(image(), options()))).toContain('0x63');
    const none = setup({ status: [[0x01], [0x03], [0x05]] });
    expect(await attempt(() => none.hook.result.current.flashMain(image(), options()))).toMatch(/unknown/i);
  });

  it('reports a generic error of the bootloader', async () => {
    const s = setup({ status: [[0x01], [0x03], [0xFF]] });
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toMatch(/generic/i);
  });

  it('logs the statuses in between and still reaches the end', async () => {
    const s = setup({ status: [[0x01], [0x03], [0x06], [0x04]] });
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toBe('');
    expect(text(s.hook).log.some(l => /0x06/.test(l))).toBe(true);
  });

  it('recovers from a lost confirmation when the application states the version sent', async () => {
    vi.mocked(queryMainVersion)
      .mockResolvedValueOnce({ ...bootloader(), hardwareId: 0 })
      .mockResolvedValueOnce({ ...bootloader({ appMajor: 1, appMinor: 2 }), responder: 'application' });
    const s = setup({ status: [[0x01], [0x03]] });
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toBe('');
    expect(text(s.hook).mode).toBe('idle');
    expect(text(s.hook).progress).toBe(100);
  });

  it('fails when nothing confirms and the board does not answer as the application', async () => {
    const silent = setup({ status: [[0x01], [0x03]] });
    expect(await attempt(() => silent.hook.result.current.flashMain(image(), options()))).toMatch(/60s/);
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader());
    const stuck = setup({ status: [[0x01], [0x03]] });
    expect(await attempt(() => stuck.hook.result.current.flashMain(image(), options()))).toMatch(/60s/);
  });
});

describe('flashMain: cancelling', () => {
  const cancelled = (failure: string) => expect(failure).toBe('Cancelled by user');

  it('stops at every point where the user can ask', async () => {
    const cases: { name: string; extra?: Partial<FlashOptions>; arm: (s: ReturnType<typeof setup>) => void; size?: number }[] = [
      { name: 'after the reset', extra: { triggerBootloader: true }, arm: s => { s.plan.onSend = { [CAN_ID_ENTER_BOOTLOADER]: s.cancel }; } },
      { name: 'when the bootloader listens', arm: s => { s.plan.onStatusWait = s.cancel; } },
      { name: 'after the key check', extra: { signingKeyId: KEY }, arm: s => { vi.mocked(queryMainVersion).mockImplementation(async () => { s.cancel(); return bootloader({ bootKeyId: KEY }); }); } },
      { name: 'after the patch query', extra: { reportPatch: 1 }, arm: s => { vi.mocked(queryMainVersion).mockImplementation(async () => { s.cancel(); return null; }); } },
      { name: 'after the downgrade query', extra: { allowDowngrade: true }, arm: s => { vi.mocked(queryMainVersion).mockImplementation(async () => { s.cancel(); return null; }); } },
      { name: 'between the HMAC chunks', arm: s => { s.plan.onSend = { [CAN_ID_START_UPDATE]: s.cancel }; } },
      { name: 'between the record chunks', extra: { signature: new Uint8Array(0), record: record() }, arm: s => { s.plan.onSend = { [CAN_ID_START_UPDATE]: s.cancel }; } },
      { name: 'between the data frames', arm: s => { s.plan.onSend = { [CAN_ID_DATA]: s.cancel }; } },
      { name: 'between two pages', size: FLASH_PAGE_SIZE + 8, arm: s => { s.plan.onAckWait = s.cancel; } },
      { name: 'between the frames of the downgrade order', extra: { allowDowngrade: true, downgradeOrder: new Uint8Array(76) }, arm: s => { s.plan.onSend = { [CAN_ID_AUTHORIZE_DOWNGRADE]: s.cancel }; } },
      { name: 'while the end is awaited', arm: s => { s.plan.onSend = { [CAN_ID_END_UPDATE]: s.cancel }; } },
    ];
    for (const c of cases) {
      const s = setup();
      c.arm(s);
      cancelled(await attempt(() => s.hook.result.current.flashMain(image(c.size), options(c.extra))));
      vi.mocked(queryMainVersion).mockReset().mockResolvedValue(null);
    }
  });

  it('forgets an earlier cancel when a new update starts', async () => {
    const s = setup();
    act(() => s.hook.result.current.cancel());
    expect(await attempt(() => s.hook.result.current.flashMain(image(), options()))).toBe('');
  });
});

describe('flashSlave', () => {
  const slaveOptions = (extra: Record<string, unknown> = {}) => ({ triggerBootloader: false, reportMajor: 1, reportMinor: 2, record: record(), ...extra });
  const statusQueue = (...answers: (number[] | null)[]) => {
    const queue = [...answers];
    return () => { const next = queue.shift(); return next ? frame(CAN_ID_SLAVE_STATUS, next) : null; };
  };

  it('sends the digest, the record and the data, and ends idle at 100 %', async () => {
    const s = setup({ requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0x03], [0x04]) } });
    expect(await attempt(() => s.hook.result.current.flashSlave(image(20), slaveOptions()))).toBe('');
    const sentIds = ids(s.sent);
    expect(sentIds.filter(i => i === CAN_ID_SLAVE_DIGEST_CHUNK)).toHaveLength(4);
    expect(sentIds.filter(i => i === CAN_ID_SLAVE_RECORD_CHUNK)).toHaveLength(11);
    const data = s.sent.filter(f => f.id === CAN_ID_SLAVE_DATA);
    expect(data).toHaveLength(3);
    expect(data[2].data).toEqual([0xAA, 0xAA, 0xAA, 0xAA, 0, 0, 0, 0]);
    expect(sentIds).toContain(CAN_ID_SLAVE_START_UPDATE);
    expect(sentIds[sentIds.length - 1]).toBe(CAN_ID_SLAVE_END_UPDATE);
    expect(text(s.hook).mode).toBe('idle');
    expect(text(s.hook).progress).toBe(100);
    expect(text(s.hook).statusText).toContain('1.2');
  });

  it('enters the bootloader when asked, and declares the patch only to a slave that announced it', async () => {
    vi.mocked(querySlaveVersion).mockResolvedValue({ hardwareId: 2, appMajor: 0, appMinor: 0, patchAware: true, acceptsPatchInEndUpdate: true });
    const s = setup({ requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0x03], [0x04]) } });
    expect(await attempt(() => s.hook.result.current.flashSlave(image(), slaveOptions({ triggerBootloader: true, reportPatch: 4 })))).toBe('');
    expect(ids(s.sent)).toContain(CAN_ID_SLAVE_ENTER_BOOTLOADER);
    expect(s.sent.find(f => f.id === CAN_ID_SLAVE_END_UPDATE)!.data[6] & 0x7F).toBe(4);
    expect(text(s.hook).statusText).toContain('1.2.4');
  });

  it('reports progress while a long image goes and while the board copies it', async () => {
    const progress = vi.fn();
    const answers = [frame(CAN_ID_SLAVE_PROGRESS, [50]), frame(CAN_ID_SLAVE_PROGRESS, [0xFF])];
    const statuses = statusQueue([0x03], [0x03], [0x03], [0x04]);
    const s = setup({
      requests: {
        [CAN_ID_SLAVE_STATUS]: statuses,
        [CAN_ID_SLAVE_PROGRESS]: () => { const a = answers.shift() ?? null; progress(a?.data[0]); return a; },
      },
    });
    expect(await attempt(() => s.hook.result.current.flashSlave(image(FLASH_PAGE_SIZE + 52), slaveOptions()))).toBe('');
    expect(progress).toHaveBeenCalledWith(50);
    expect(progress).toHaveBeenCalledWith(0xFF);
    expect(text(s.hook).progress).toBe(100);
  });

  it('refuses an empty image, an image over the slot and a record of the wrong size', async () => {
    const s = setup();
    const run = (data: Uint8Array, extra: Record<string, unknown> = {}) => attempt(() => s.hook.result.current.flashSlave(data, slaveOptions(extra)));
    expect(await run(new Uint8Array(0))).toMatch(/empty/i);
    expect(await run(new Uint8Array(SLAVE_APP_MAX_SIZE + 1))).toContain(String(SLAVE_APP_MAX_SIZE));
    expect(await run(image(), { record: new Uint8Array(3) })).toContain('76');
    expect(s.sent).toEqual([]);
  });

  it('stops when the slave bootloader rejects the start or never reports RECEIVING', async () => {
    const rejected = setup({ requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0xFF]) } });
    expect(await attempt(() => rejected.hook.result.current.flashSlave(image(), slaveOptions()))).toMatch(/rejected/i);
    const silent = setup({ tick: 2500 });
    expect(await attempt(() => silent.hook.result.current.flashSlave(image(), slaveOptions()))).toMatch(/RECEIVING/);
  });

  it('names the reason of a failed verification, or says it is unknown', async () => {
    const known = setup({ requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0x03], [0x05]), [CAN_ID_SLAVE_VERIFY_FAIL_REASON]: () => frame(CAN_ID_SLAVE_VERIFY_FAIL_REASON, [0x01]) } });
    expect(await attempt(() => known.hook.result.current.flashSlave(image(), slaveOptions()))).toContain('incomplete transfer');
    const unknown = setup({ requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0x03], [0x05]) } });
    expect(await attempt(() => unknown.hook.result.current.flashSlave(image(), slaveOptions()))).toMatch(/unknown/i);
  });

  it('reports a generic error and a missing end', async () => {
    const generic = setup({ requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0x03], [0xFF]) } });
    expect(await attempt(() => generic.hook.result.current.flashSlave(image(), slaveOptions()))).toMatch(/generic/i);
    const late = setup({ tick: 30000, requests: { [CAN_ID_SLAVE_STATUS]: statusQueue([0x03], [0x03]) } });
    expect(await attempt(() => late.hook.result.current.flashSlave(image(), slaveOptions()))).toMatch(/60s/);
  });

  it('stops at every point where the user can ask', async () => {
    const starts = { [CAN_ID_SLAVE_STATUS]: () => frame(CAN_ID_SLAVE_STATUS, [0x03]) };
    const cases: { extra?: Record<string, unknown>; arm: (s: ReturnType<typeof setup>) => void }[] = [
      { extra: { triggerBootloader: true }, arm: s => { s.plan.onSend = { [CAN_ID_SLAVE_ENTER_BOOTLOADER]: s.cancel }; } },
      { extra: { reportPatch: 1 }, arm: s => { vi.mocked(querySlaveVersion).mockImplementation(async () => { s.cancel(); return null; }); } },
      { arm: s => { s.plan.onSend = { [CAN_ID_SLAVE_START_UPDATE]: s.cancel }; } },
      { arm: s => { s.plan.onSend = { [CAN_ID_SLAVE_DIGEST_CHUNK]: s.cancel }; } },
      { arm: s => { s.plan.onSend = { [CAN_ID_SLAVE_RECORD_CHUNK]: s.cancel }; } },
      { arm: s => { s.plan.onSend = { [CAN_ID_SLAVE_DATA]: s.cancel }; } },
      { arm: s => { s.plan.onSend = { [CAN_ID_SLAVE_END_UPDATE]: s.cancel }; } },
    ];
    for (const c of cases) {
      const s = setup({ requests: starts });
      c.arm(s);
      expect(await attempt(() => s.hook.result.current.flashSlave(image(), slaveOptions(c.extra)))).toBe('Cancelled by user');
      vi.mocked(querySlaveVersion).mockReset().mockResolvedValue(null);
    }
  });
});

describe('readBack', () => {
  const size = (n: number) => frame(CAN_ID_READBACK, [(n >>> 24) & 0xFF, (n >>> 16) & 0xFF, (n >>> 8) & 0xFF, n & 0xFF]);
  const bytes = (n: number, v: number) => frame(CAN_ID_READBACK, new Array(n).fill(v));

  it('collects the image, reports progress and acknowledges the last page', async () => {
    const s = setup({ requests: { [CAN_ID_READBACK]: () => size(20) }, chunks: [bytes(8, 1), bytes(8, 2), bytes(4, 3)], tick: 0 });
    const progress = vi.fn();
    let out: Uint8Array = new Uint8Array(0);
    expect(await attempt(async () => { out = await s.hook.result.current.readBack(progress); })).toBe('');
    expect(Array.from(out)).toEqual([...Array(8).fill(1), ...Array(8).fill(2), ...Array(4).fill(3)]);
    expect(progress).toHaveBeenLastCalledWith(100);
    expect(s.sent.filter(f => f.id === CAN_ID_READBACK_PAGE_ACK)).toEqual([{ id: CAN_ID_READBACK_PAGE_ACK, data: [0, 0, 0, 0] }]);
  });

  it('works without a progress callback and acknowledges each full page', async () => {
    const total = FLASH_PAGE_SIZE + 8;
    const chunks = Array.from({ length: total / 8 }, () => bytes(8, 7));
    const s = setup({ requests: { [CAN_ID_READBACK]: () => size(total) }, chunks });
    let length = 0;
    expect(await attempt(async () => { length = (await s.hook.result.current.readBack()).length; })).toBe('');
    expect(length).toBe(total);
    expect(s.sent.filter(f => f.id === CAN_ID_READBACK_PAGE_ACK).map(f => f.data[3])).toEqual([0, 1]);
  });

  it('fails when there is no size, a wrong size, or no firmware', async () => {
    const none = setup();
    expect(await attempt(() => none.hook.result.current.readBack())).toMatch(/size/i);
    const wrong = setup({ requests: { [CAN_ID_READBACK]: () => frame(CAN_ID_READBACK, [0, 0]) } });
    expect(await attempt(() => wrong.hook.result.current.readBack())).toMatch(/size/i);
    const empty = setup({ requests: { [CAN_ID_READBACK]: () => size(0) } });
    expect(await attempt(() => empty.hook.result.current.readBack())).toMatch(/no valid firmware/i);
  });

  it('fails with the offset when a chunk is missing or empty', async () => {
    const missing = setup({ requests: { [CAN_ID_READBACK]: () => size(16) }, chunks: [bytes(8, 1)] });
    expect(await attempt(() => missing.hook.result.current.readBack())).toContain('8');
    const emptyChunk = setup({ requests: { [CAN_ID_READBACK]: () => size(16) }, chunks: [frame(CAN_ID_READBACK, [])] });
    expect(await attempt(() => emptyChunk.hook.result.current.readBack())).toMatch(/offset/i);
  });

  it('gives up after the overall limit', async () => {
    const s = setup({ requests: { [CAN_ID_READBACK]: () => size(64) }, chunks: [bytes(8, 1), bytes(8, 1)], chunkTick: 100000 });
    expect(await attempt(() => s.hook.result.current.readBack())).toMatch(/180s/);
  });

  it('can be cancelled', async () => {
    const s = setup({ requests: { [CAN_ID_READBACK]: () => size(64) }, chunks: [bytes(8, 1), bytes(8, 1)] });
    const first = s.hook.result.current.readBack();
    s.cancel();
    expect(await attempt(() => first)).toBe('Cancelled by user');
  });
});

describe('the queries and the state', () => {
  it('answers nothing when the bus is not connected', async () => {
    const s = setup({ connected: false });
    expect(await s.hook.result.current.queryErrorCounters()).toBeNull();
    expect(await s.hook.result.current.queryVersion()).toBeNull();
    expect(await s.hook.result.current.queryExpansionVersion()).toBeNull();
    expect(await s.hook.result.current.queryExpansionApplication()).toBeNull();
    expect(queryMainVersion).not.toHaveBeenCalled();
    expect(s.bus.request).not.toHaveBeenCalled();
  });

  it('hands the version queries to the board library', async () => {
    const s = setup();
    vi.mocked(queryMainVersion).mockResolvedValue(bootloader());
    vi.mocked(querySlaveVersion).mockResolvedValue({ hardwareId: 1, appMajor: 1, appMinor: 1, patchAware: false, acceptsPatchInEndUpdate: false });
    vi.mocked(querySlaveApplicationVersion).mockResolvedValue({ responder: 'application', hardwareId: '01', major: 1, minor: 0, minorHigh: 0, patchAware: false });
    expect((await s.hook.result.current.queryVersion())?.responder).toBe('bootloader');
    expect((await s.hook.result.current.queryExpansionVersion())?.appMajor).toBe(1);
    expect((await s.hook.result.current.queryExpansionApplication())?.responder).toBe('application');
  });

  it('keeps the CAN error counters, and clears them when the board does not answer', async () => {
    let answer: Frame | null = frame(CAN_ID_ERROR_COUNTERS_RESPONSE, [3, 9]);
    const s = setup({ requests: { [CAN_ID_QUERY_ERROR_COUNTERS]: () => answer } });
    let counters: unknown;
    await act(async () => { counters = await s.hook.result.current.queryErrorCounters(); });
    expect(counters).toEqual({ tec: 3, rec: 9 });
    expect(s.hook.result.current.errorCounters).toEqual({ tec: 3, rec: 9 });
    answer = null;
    await act(async () => { counters = await s.hook.result.current.queryErrorCounters(); });
    expect(counters).toBeNull();
    expect(s.hook.result.current.errorCounters).toBeNull();
    answer = frame(CAN_ID_ERROR_COUNTERS_RESPONSE, [3]);
    await act(async () => { counters = await s.hook.result.current.queryErrorCounters(); });
    expect(counters).toBeNull();
  });

  it('starts idle and appends to the log', () => {
    const s = setup();
    expect(text(s.hook).mode).toBe('idle');
    expect(text(s.hook).log).toEqual([]);
    act(() => s.hook.result.current.appendLog('one'));
    act(() => s.hook.result.current.appendLog('two'));
    expect(text(s.hook).log).toEqual(['one', 'two']);
    act(() => s.hook.result.current.setFlasherState(prev => ({ ...prev, selectedFile: 'a.bin' })));
    expect(text(s.hook).selectedFile).toBe('a.bin');
    expect(text(s.hook).log).toEqual(['one', 'two']);
  });
});
