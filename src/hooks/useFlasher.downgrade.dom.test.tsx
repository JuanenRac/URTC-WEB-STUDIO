// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import '../i18n';
import { useFlasher, type FlashOptions } from './useFlasher';
import { DOWNGRADE_SUFFIX, parseDowngradeOrder, RECORD_CHUNK_COUNT } from '../lib/flashFrames';
import { CAN_ID_AUTHORIZE_DOWNGRADE, CAN_ID_END_UPDATE, CAN_ID_START_UPDATE, CAN_ID_STATUS, CAN_ID_VERSION_PATCH_RESPONSE, parsePatchFrame } from '../lib/flasher';

const MAGIC = [0xD0, 0x9E, 0x12, 0xAD];
const order = new Uint8Array(76).map((_, i) => (i * 7 + 3) & 0xFF);

// A bootloader that is listening: it takes the start, the data and the end, and says with the flags of 0x7E9 which authorisation of a downgrade it takes.
function board(flags: number) {
  const sent: { id: number; data: number[] }[] = [];
  const statuses = [0x01, 0x03, 0x04];
  const bus = {
    isConnected: true,
    sendFrame: vi.fn(async (id: number, data: number[]) => { sent.push({ id, data: [...data] }); }),
    flushFrames: vi.fn(),
    request: vi.fn(async () => ({ id: 0x7F9, data: [1, 0, 0, 0, 1, 0, 0, 5], dlc: 8 })),
    waitForFrame: vi.fn(async (id: number) => {
      if (id === CAN_ID_STATUS) { const next = statuses.shift(); return next === undefined ? null : { id, data: [next], dlc: 1 }; }
      if (id === CAN_ID_VERSION_PATCH_RESPONSE) return { id, data: [1, 0xFF, flags], dlc: 3 };
      return null;
    }),
  };
  return { bus, sent };
}

const options = (extra: Partial<FlashOptions>): FlashOptions => ({
  triggerBootloader: false, eraseFram: false, allowDowngrade: true, reportMajor: 0, reportMinor: 4, signature: new Uint8Array(32), ...extra,
});

async function flash(flags: number, extra: Partial<FlashOptions>) {
  const { bus, sent } = board(flags);
  const hook = renderHook(() => useFlasher(bus as never));
  let failure = '';
  await act(async () => {
    try { await hook.result.current.flashMain(new Uint8Array(16).fill(0xAA), options(extra)); } catch (e) { failure = (e as Error).message; }
  });
  return { sent, failure, authorisations: sent.filter(f => f.id === CAN_ID_AUTHORIZE_DOWNGRADE).map(f => f.data) };
}

describe('the signed downgrade order', () => {
  it('reads the flag of the version answer that asks for a signed order', () => {
    expect(parsePatchFrame([1, 0, 0x02])?.wantsSignedDowngrade).toBe(true);
    expect(parsePatchFrame([1, 0, 0x01])?.wantsSignedDowngrade).toBeUndefined();
  });

  it('reads the order file and refuses anything else', () => {
    const hex = Array.from(order, b => b.toString(16).padStart(2, '0')).join('');
    expect(parseDowngradeOrder(`${hex}\n`)).toEqual(order);
    expect(() => parseDowngradeOrder(hex.slice(2))).toThrow();
    expect(() => parseDowngradeOrder(`zz${hex.slice(2)}`)).toThrow();
    expect(DOWNGRADE_SUFFIX).toBe('.downgrade');
  });

  it('sends the order in eleven frames before the end of the update, and not the fixed bytes, to a bootloader that asks for it', async () => {
    const { sent, failure, authorisations } = await flash(0x02, { downgradeOrder: order });
    expect(failure).toBe('');
    expect(authorisations).toHaveLength(RECORD_CHUNK_COUNT);
    expect(authorisations.map(d => d[0])).toEqual([...Array(11).keys()]);
    expect(authorisations.every(d => d.length === 8)).toBe(true);
    expect(authorisations.flatMap(d => d.slice(1)).slice(0, 76)).toEqual(Array.from(order));
    const ids = sent.map(f => f.id);
    expect(ids.indexOf(CAN_ID_AUTHORIZE_DOWNGRADE)).toBeGreaterThan(ids.indexOf(CAN_ID_START_UPDATE));
    expect(ids.lastIndexOf(CAN_ID_AUTHORIZE_DOWNGRADE)).toBeLessThan(ids.indexOf(CAN_ID_END_UPDATE));
  });

  it('stops before the update starts when that bootloader has no order to take', async () => {
    const { sent, failure } = await flash(0x02, {});
    expect(failure).toContain('.downgrade');
    expect(sent.some(f => f.id === CAN_ID_START_UPDATE)).toBe(false);
  });

  it('sends the fixed bytes to an earlier bootloader, after the order when there is one', async () => {
    expect((await flash(0, {})).authorisations).toEqual([MAGIC]);
    const both = (await flash(0, { downgradeOrder: order })).authorisations;
    expect(both).toHaveLength(RECORD_CHUNK_COUNT + 1);
    expect(both[RECORD_CHUNK_COUNT]).toEqual(MAGIC);
  });

  it('sends nothing on 0x7FD when no downgrade was asked for', async () => {
    const { failure, authorisations } = await flash(0x02, { allowDowngrade: false, downgradeOrder: order });
    expect(failure).toBe('');
    expect(authorisations).toEqual([]);
  });

  it('refuses an order of another length before sending anything', async () => {
    const { sent, failure } = await flash(0x02, { downgradeOrder: new Uint8Array(10) });
    expect(failure).toContain('76');
    expect(sent).toEqual([]);
  });
});
