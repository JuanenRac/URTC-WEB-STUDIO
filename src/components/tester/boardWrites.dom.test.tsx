// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '../../i18n';
import { confirmController } from '../../lib/confirmController';
import { runAllSafeOff } from '../../lib/safeOff';
import { CAN_ID_FEATURES_RESP, CAN_ID_MLX_VARIANT_RESP, CAN_ID_SET_FEATURES } from '../../lib/canIds';
import { THERMAL_CALIBRATED_CHUNK_ID, THERMAL_CALIBRATED_REQUEST_ID, THERMAL_STATUS_ID } from '../../lib/thermalView';
import { FEATURES_MAGIC } from '../../lib/toolFrames';
import { FeaturesPanel, ThermalViewPanel } from './ExtrasPanels';
import { CustomFramePanel } from './GlobalPanels';
import type { ToolCtx } from './ToolPanels';

afterEach(() => { cleanup(); confirmController.answer(false); vi.useRealTimers(); });

type Listener = (f: { id: number; data: number[] }) => void;

const answer = (id: number, data: number[]) => ({ id, data, dlc: data.length });

function makeCtx(overrides: Partial<ToolCtx> = {}) {
  const listeners = new Map<number, Set<Listener>>();
  const sent: Array<[number, number[]]> = [];
  const ctx = {
    sendFrame: vi.fn(async (id: number, data: number[]) => { sent.push([id, [...data]]); }),
    waitForFrame: vi.fn(async () => null),
    request: vi.fn(async () => null),
    flushFrames: vi.fn(),
    subscribe: (id: number, cb: Listener) => {
      const set = listeners.get(id) ?? new Set<Listener>();
      set.add(cb);
      listeners.set(id, set);
      return () => { set.delete(cb); };
    },
    isConnected: true,
    writesBlocked: false,
    ...overrides,
  } as unknown as ToolCtx;
  const emit = (id: number, data: number[]) => listeners.get(id)?.forEach((cb) => cb({ id, data }));
  return { ctx, sent, emit };
}

describe('writing the optional functions of a board', () => {
  /** A board that keeps `stored` and answers the query with it; every write is recorded. */
  function board(stored: { value: number }) {
    const writes: number[][] = [];
    const request = vi.fn(async (id: number, data: number[]) => {
      if (id === CAN_ID_SET_FEATURES) { writes.push([...data]); stored.value = data[FEATURES_MAGIC.length]; }
      return answer(CAN_ID_FEATURES_RESP, [stored.value, stored.value, 0xff]);
    });
    return { ...makeCtx({ request: request as never }), writes };
  }
  const write = () => screen.getByTestId('features-write') as HTMLButtonElement;
  const query = async () => { await act(async () => { fireEvent.click(screen.getByText('Query')); }); };

  it('is not offered before the board has been read', async () => {
    const b = board({ value: 0x0b });
    render(<FeaturesPanel ctx={b.ctx} />);
    expect(write().disabled).toBe(true);
    await act(async () => { fireEvent.click(write()); });
    expect(confirmController.getSnapshot()).toBeNull();
    expect(b.writes).toEqual([]);
    await query();
    expect(write().disabled).toBe(false);
  });

  it('says which functions it switches off, and writes only after the confirmation', async () => {
    const b = board({ value: 0x03 });
    render(<FeaturesPanel ctx={b.ctx} />);
    await query();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Stepper ramps' }));
    await act(async () => { fireEvent.click(write()); });
    expect(confirmController.getSnapshot()?.message).toMatch(/Switched off by this write: .*Stepper ramps/);
    await act(async () => { confirmController.answer(false); });
    expect(b.writes).toEqual([]);
    await act(async () => { fireEvent.click(write()); });
    await act(async () => { confirmController.answer(true); });
    await waitFor(() => expect(b.writes).toHaveLength(1));
    expect(b.writes[0]).toEqual([...FEATURES_MAGIC, 0x02]);
  });

  it('writes nothing when the board no longer reports what was read', async () => {
    const stored = { value: 0x03 };
    const b = board(stored);
    render(<FeaturesPanel ctx={b.ctx} />);
    await query();
    stored.value = 0x80; // another head
    await act(async () => { fireEvent.click(write()); });
    expect(confirmController.getSnapshot()).toBeNull();
    expect(b.writes).toEqual([]);
    expect(screen.getByText(/Nothing was written/)).toBeTruthy();
  });

  it('has to read again after the board is disconnected', async () => {
    const b = board({ value: 0x03 });
    const view = render(<FeaturesPanel ctx={b.ctx} />);
    await query();
    view.rerender(<FeaturesPanel ctx={{ ...b.ctx, isConnected: false }} />);
    view.rerender(<FeaturesPanel ctx={{ ...b.ctx }} />);
    expect(write().disabled).toBe(true);
    expect(screen.getAllByRole('checkbox').every((c) => !(c as HTMLInputElement).checked)).toBe(true);
  });
});

describe('the thermal view reads the sensor the head carries', () => {
  async function read(variant: number[] | null) {
    const chunks: number[] = [];
    const b = makeCtx({
      request: vi.fn(async (id: number) => {
        if (id === CAN_ID_MLX_VARIANT_RESP) return variant ? answer(id, variant) : null;
        return id === THERMAL_STATUS_ID ? answer(id, [2]) : null;
      }) as never,
    });
    vi.mocked(b.ctx.sendFrame).mockImplementation(async (id: number, data: number[]) => {
      if (id !== THERMAL_CALIBRATED_REQUEST_ID) return;
      chunks.push(data[0]);
      for (let i = 0; i < 4; i++) b.emit(THERMAL_CALIBRATED_CHUNK_ID, [1, 0x90, 1, 0x90, 1, 0x90, 1, 0x90]);
    });
    render(<ThermalViewPanel ctx={b.ctx} />);
    await act(async () => { fireEvent.click(screen.getByText(/Read from the board/)); });
    await waitFor(() => expect(document.querySelector('canvas')).not.toBeNull(), { timeout: 5000 });
    const canvas = document.querySelector('canvas')!;
    return { chunks: chunks.length, width: canvas.width, height: canvas.height };
  }

  it('12 chunks and a 16 by 12 picture for the MLX90641', async () => {
    expect(await read([2])).toEqual({ chunks: 12, width: 16, height: 12 });
  });

  it('48 chunks and a 32 by 24 picture otherwise, also when the head does not say', async () => {
    expect(await read([1])).toEqual({ chunks: 48, width: 32, height: 24 });
    cleanup();
    expect(await read(null)).toEqual({ chunks: 48, width: 32, height: 24 });
  });
});

describe('STOP ALL and a repeated custom frame', () => {
  it('ends the repetition: nothing is sent afterwards and the box is unchecked', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { ctx, sent } = makeCtx();
    render(<CustomFramePanel ctx={ctx} />);
    const repeat = screen.getByRole('checkbox') as HTMLInputElement;
    await act(async () => { fireEvent.click(repeat); });
    if (confirmController.getSnapshot()) await act(async () => { confirmController.answer(true); });
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(sent.length).toBeGreaterThan(1);
    await act(async () => { await runAllSafeOff(); });
    const after = sent.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(sent.length).toBe(after);
    expect(repeat.checked).toBe(false);
  });
});
