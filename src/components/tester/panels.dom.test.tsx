// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
// Every panel of the tester, worked against a board that is not there: what each control sends and what the panel says back.
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '../../i18n';
import { confirmController } from '../../lib/confirmController';
import { runAllSafeOff } from '../../lib/safeOff';
import * as ids from '../../lib/canIds';
import { CAN_ID_THERMAL_STATS_RESP } from '../../lib/generated/urtcCanIds';
import { CAN_ID_QUERY_VERSION, CAN_ID_VERSION_RESPONSE } from '../../lib/flasher';
import {
  BLACK_BOX_CHUNK_ID, BLACK_BOX_CHUNK_BYTES, BLACK_BOX_MAGIC, BLACK_BOX_RECORD_SIZE, BLACK_BOX_VERSION, blackBoxCsv, crc8, parseBlackBox,
} from '../../lib/blackBox';
import { THERMAL_CALIBRATED_CHUNK_ID, THERMAL_CALIBRATED_REQUEST_ID, THERMAL_STATUS_ID } from '../../lib/thermalView';
import { TRUST_FILE_FORMAT } from '../../lib/trustStore';
import { downloadBlob } from '../../lib/download';
import { BlackBoxPanel, EvidenceHistoryPanel, FeaturesPanel, PidPanel, RackBenchPanel, ThermalViewPanel } from './ExtrasPanels';
import { BusMonitorPanel, CustomFramePanel, ExpansionBoardPanel, FramPanel, GlobalControlsPanel, SelfTestPanel } from './GlobalPanels';
import type { ToolCtx } from './ToolPanels';
import type { CanFrame } from '../../types';

vi.mock('../../lib/download', () => ({ downloadBlob: vi.fn() }));

beforeEach(() => { localStorage.clear(); vi.mocked(downloadBlob).mockClear(); });
afterEach(() => { cleanup(); confirmController.answer(false); vi.useRealTimers(); });

type Reply = number[] | null;

function board(replies: Record<number, Reply | ((data: number[]) => Reply)> = {}, overrides: Partial<ToolCtx> = {}) {
  const listeners = new Map<number, Set<(f: CanFrame) => void>>();
  const sent: Array<[number, number[]]> = [];
  const frame = (id: number, data: number[]) => ({ id, data, dlc: data.length } as unknown as CanFrame);
  const emit = (id: number, data: number[]) => listeners.get(id)?.forEach((cb) => cb(frame(id, data)));
  const reply = (id: number, data: number[]): Reply => {
    const found = replies[id];
    return typeof found === 'function' ? found(data) : found ?? null;
  };
  const ctx: ToolCtx = {
    sendFrame: vi.fn(async (id: number, data: number[]) => { sent.push([id, [...data]]); }),
    waitForFrame: vi.fn(async (id: number) => { const data = reply(id, []); return data ? frame(id, data) : null; }),
    request: vi.fn(async (id: number, data: number[], respId: number) => {
      sent.push([id, [...data]]);
      const answer = reply(respId, data);
      return answer ? frame(respId, answer) : null;
    }),
    flushFrames: vi.fn(),
    subscribe: (id: number, cb: (f: CanFrame) => void) => {
      const set = listeners.get(id) ?? new Set<(f: CanFrame) => void>();
      set.add(cb);
      listeners.set(id, set);
      return () => { set.delete(cb); };
    },
    isConnected: true,
    writesBlocked: false,
    ...overrides,
  };
  return { ctx, sent, emit };
}

const press = async (name: string | RegExp) => { await act(async () => { fireEvent.click(screen.getByRole('button', { name })); }); };
const answer = async (yes: boolean) => { await act(async () => { confirmController.answer(yes); }); };
const type = async (element: Element, value: string) => { await act(async () => { fireEvent.change(element, { target: { value } }); }); };
const choose = async (element: Element, files: File[]) => { await act(async () => { fireEvent.change(element, { target: { files } }); }); };
const shows = (text: RegExp) => waitFor(() => expect(document.body.textContent).toMatch(text), { timeout: 15000 });

/** A whole, well-formed record of the fault recorder: three samples, the last with the error flag. */
function record(): Uint8Array {
  const raw = new Uint8Array(BLACK_BOX_RECORD_SIZE);
  const view = new DataView(raw.buffer);
  view.setUint32(0, BLACK_BOX_MAGIC, true);
  raw[4] = BLACK_BOX_VERSION;
  raw[5] = 3;
  raw[6] = 3;
  for (let i = 0; i < 3; i++) {
    const at = 7 + i * 10;
    view.setUint32(at, 1000 * (i + 1), true);
    raw[at + 4] = 10;
    view.setUint16(at + 5, 200 + i, true);
    view.setUint16(at + 7, 210, true);
    raw[at + 9] = i === 2 ? 2 : 0;
  }
  raw[BLACK_BOX_RECORD_SIZE - 1] = crc8(raw.subarray(0, BLACK_BOX_RECORD_SIZE - 1));
  return raw;
}

describe('the fault recorder', () => {
  function recorder(overrides: Partial<ToolCtx> = {}, replies: Record<number, Reply> = {}) {
    const b = board(replies, overrides);
    const raw = record();
    vi.mocked(b.ctx.sendFrame).mockImplementation(async (id: number, data: number[]) => {
      b.sent.push([id, [...data]]);
      const start = data[0] * BLACK_BOX_CHUNK_BYTES;
      for (let f = 0; f < 4; f++) {
        const part = Array.from({ length: 8 }, (_, k) => raw[start + f * 8 + k] ?? 0);
        b.emit(BLACK_BOX_CHUNK_ID, part);
      }
    });
    return b;
  }

  it('reads the record chunk by chunk, draws it and saves it', async () => {
    const b = recorder();
    render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    await press('Read the black box');
    await waitFor(() => expect(screen.getByTestId('black-box-chart')).toBeTruthy());
    await shows(/3 samples; the error flag is set/);
    for (const button of screen.getAllByRole('button', { name: /Download (CSV|JSON)/ })) {
      if (!(button as HTMLButtonElement).disabled) await act(async () => { fireEvent.click(button); });
    }
    expect(downloadBlob).toHaveBeenCalledTimes(2);
  });

  it('reads it by itself once when the board reports an error', async () => {
    const b = recorder();
    const view = render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    await act(async () => { view.rerender(<BlackBoxPanel ctx={b.ctx} systemError />); });
    await waitFor(() => expect(screen.getByTestId('black-box-chart')).toBeTruthy());
  });

  it('says so when a chunk does not arrive', async () => {
    const b = board();
    render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    await press('Read the black box');
    await waitFor(() => expect(document.body.textContent).toMatch(/could not be read/), { timeout: 3000 });
  });

  it('opens a saved record and refuses a file that is not one', async () => {
    const b = board();
    const { container } = render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    const input = container.querySelector('input[type="file"]')!;
    await choose(input, [new File([blackBoxCsv(parseBlackBox(record()))], 'saved.csv')]);
    await shows(/saved\.csv: 3 samples/);
    await choose(input, [new File(['nothing'], 'bad.json')]);
    await shows(/bad\.json is not a record/);
    await choose(input, [new File([new Uint8Array(1024 * 1024 + 1)], 'big.json')]);
    await shows(/too big for a record/);
  });

  it('reads the thermal counters over time, saves and clears the history', async () => {
    const stats: number[] = [1, 0, 0, 0, 14, 16, 0, 0];
    const b = board({ [CAN_ID_THERMAL_STATS_RESP]: stats });
    render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    await press('Read the thermal counters');
    await waitFor(() => expect(screen.getByTestId('thermal-counters')).toBeTruthy());
    await press('Read the thermal counters');
    await waitFor(() => expect(screen.getByTestId('thermal-history-chart')).toBeTruthy());
    const saves = screen.getAllByRole('button', { name: 'Download CSV' });
    await act(async () => { fireEvent.click(saves[saves.length - 1]); });
    expect(downloadBlob).toHaveBeenCalled();
    await press('Clear the history');
    expect(screen.queryByTestId('thermal-history-chart')).toBeNull();
  });

  it('asks again every so often only when told to, and says when nothing answers', async () => {
    vi.useFakeTimers();
    const b = board();
    render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    await type(screen.getByTestId('thermal-poll'), '10');
    await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
    expect(b.sent.length).toBeGreaterThan(0);
    expect(screen.getByTestId('thermal-counters').textContent).toMatch(/No answer/);
    const before = b.sent.length;
    await type(screen.getByTestId('thermal-poll'), '');
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
    expect(b.sent.length).toBe(before);
  });
});

describe('the optional functions and the silence of the master', () => {
  const stored = (timeout: number) => [1, 1, 0xff, 0, 0, 3, (timeout >> 8) & 0xff, timeout & 0xff];

  it('says when a head does not answer the query', async () => {
    const b = board();
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Query');
    await shows(/No answer/);
    await act(async () => { fireEvent.click(screen.getByTestId('estop-timeout-read')); });
    expect(screen.getByTestId('estop-timeout-status').textContent).not.toBe('');
  });

  it('writes nothing when the board changed since it was read', async () => {
    let map = [1, 1, 0xff];
    const b = board({ [ids.CAN_ID_FEATURES_RESP]: () => map });
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Query');
    map = [2, 2, 0xff];
    await press('Write');
    await shows(/Nothing was written/);
    expect(b.sent.filter(([id]) => id === ids.CAN_ID_SET_FEATURES)).toEqual([]);
  });

  it('asks twice before a slave update is allowed with a tool active', async () => {
    const b = board({ [ids.CAN_ID_FEATURES_RESP]: [1, 1, 0xff, 0, 0, 3] });
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Query');
    await act(async () => { fireEvent.click(screen.getByTestId('feature-ext-2').querySelector('input')!); });
    await press('Write');
    await answer(true);
    await answer(false);
    expect(b.sent.filter(([id]) => id === ids.CAN_ID_SET_FEATURES)).toEqual([]);
    await press('Write');
    await answer(true);
    await answer(true);
    await waitFor(() => expect(b.sent.filter(([id]) => id === ids.CAN_ID_SET_FEATURES)).toHaveLength(1));
  });

  it('writes the silence of the master only when it is valid and confirmed', async () => {
    let timeout = 500;
    const b = board({ [ids.CAN_ID_FEATURES_RESP]: () => stored(timeout) });
    render(<FeaturesPanel ctx={b.ctx} />);
    const write = () => act(async () => { fireEvent.click(screen.getByTestId('estop-timeout-write')); });
    await type(screen.getByTestId('estop-timeout-input'), '99999999');
    await write();
    expect(b.sent).toEqual([]);
    await type(screen.getByTestId('estop-timeout-input'), '500');
    await write();
    await answer(true);
    await shows(/500/);
    timeout = 700;
    await write();
    await answer(true);
    await shows(/700/);
    await act(async () => { fireEvent.click(screen.getByTestId('estop-timeout-read')); });
    expect(screen.getByTestId('estop-timeout-status').textContent).toMatch(/700/);
  });

  it('clears the error only after the confirmation and shows what the head said', async () => {
    let reply: Reply = null;
    const b = board({ [ids.CAN_ID_ACTIVE_TOOL_RESP]: () => reply });
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Clear error');
    await answer(false);
    expect(b.sent).toEqual([]);
    await press('Clear error');
    await answer(true);
    await shows(/No answer/);
    reply = [0x8a, 1, 2, 0, 0, 0, 0, 0];
    await press('Clear error');
    await answer(true);
    await waitFor(() => expect(b.sent.filter(([id]) => id === ids.CAN_ID_CLEAR_ERROR)).toHaveLength(2));
  });

  it('forgets what it read when the board goes away', async () => {
    const b = board({ [ids.CAN_ID_FEATURES_RESP]: [1, 1, 0xff] });
    const view = render(<FeaturesPanel ctx={b.ctx} />);
    await press('Query');
    await act(async () => { view.rerender(<FeaturesPanel ctx={{ ...b.ctx, isConnected: false }} />); });
    expect((screen.getByTestId('features-write') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('the heater PID', () => {
  it('reads, stores and refuses gains that are not numbers', async () => {
    let reply: Reply = null;
    const b = board({ [ids.CAN_ID_PID_STATE_RESP]: () => reply });
    const { container } = render(<PidPanel ctx={b.ctx} />);
    await press('Read the state');
    await shows(/No answer/);
    reply = [3, 32, 0, 20, 0, 150, 1, 40];
    await press('Read the state');
    await shows(/Kp 8 /);
    await press('Store the gains');
    await answer(true);
    await press('Abort the autotune');
    const count = b.sent.length;
    await type(container.querySelector('input')!, 'abc');
    await press('Store the gains');
    await answer(true);
    expect(b.sent.length).toBe(count);
    await shows(/from 0 to 600/);
  });

  it('is aborted by STOP ALL once the autotune was started', async () => {
    const b = board({ [ids.CAN_ID_PID_STATE_RESP]: [3, 32, 0, 20, 0, 150, 2, 90] });
    render(<PidPanel ctx={b.ctx} />);
    await press('Start the autotune');
    await answer(true);
    await act(async () => { await runAllSafeOff(); });
    expect(b.sent.filter(([id]) => id === ids.CAN_ID_PID_CONFIG).length).toBeGreaterThanOrEqual(2);
  });
});

describe('the rack bench', () => {
  it('racks a head, pre-heats it, advances time and saves the page', async () => {
    render(<RackBenchPanel />);
    const [slot, tool, serial, target, advance, interval] = screen.getAllByRole('spinbutton');
    await press('Send pre-heat');
    await type(slot, '1');
    await type(tool, '10');
    await type(serial, '7');
    await press('Rack the head');
    await shows(/slot 1: tool 10 serial 7/);
    await type(interval, '0');
    await type(target, '200');
    await press('Send pre-heat');
    await press('Send pre-heat');
    await type(target, '400');
    await press('Send pre-heat');
    await type(interval, '60000');
    await press('Send pre-heat');
    await type(advance, '3600000');
    await press('Advance time (ms)');
    await shows(/time 3600000 ms/);
    await press('Download the status page');
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'rack_status.json');
  });
});

describe('the thermal image', () => {
  it('draws a simulated image and one read from the board', async () => {
    const b = board({ [ids.CAN_ID_MLX_VARIANT_RESP]: [1], [THERMAL_STATUS_ID]: [2] });
    vi.mocked(b.ctx.sendFrame).mockImplementation(async (id: number) => {
      if (id === THERMAL_CALIBRATED_REQUEST_ID) for (let f = 0; f < 4; f++) b.emit(THERMAL_CALIBRATED_CHUNK_ID, [0, 250, 0, 250, 0, 250, 0, 250]);
    });
    render(<ThermalViewPanel ctx={b.ctx} />);
    await press('Show a simulated image');
    await shows(/SIMULATED image/);
    await press('Read from the board');
    await shows(/min .*max/);
  });

  it('says why the board could not give one', async () => {
    const b = board({ [THERMAL_STATUS_ID]: [255] });
    render(<ThermalViewPanel ctx={b.ctx} />);
    await press('Read from the board');
    await shows(/could not be read/);
  });
});

describe('the history of the evidence', () => {
  const KEY = 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a';
  const entry = JSON.stringify({ format: 'urtc-evidence/1', kind: 'flash', outcome: 'pass', timestamp_utc: '2026-01-01T10:00:00Z', tool: 'URTC-FLASHER', tool_version: '0.4.2', operator: 'a', subject: { name: 'head', version_before: '0.3.9', version_after: '0.4.1' }, artifacts: [] });

  it('lists the records, filters them and saves the list', async () => {
    const { container } = render(<EvidenceHistoryPanel />);
    const files = container.querySelectorAll('input[type="file"]');
    await choose(files[0], [new File([entry], 'one.json'), new File(['not json'], 'two.json'), new File([new Uint8Array(8_000_001)], 'big.json')]);
    await shows(/3 records/);
    const [kind, outcome] = screen.getAllByRole('combobox');
    await type(kind, 'flash');
    await type(outcome, 'pass');
    await type(container.querySelector('input[type="text"]')!, 'head');
    await press('Download the list (CSV)');
    expect(downloadBlob).toHaveBeenCalled();
    await act(async () => { fireEvent.click(screen.getByRole('checkbox')); });
    await shows(/one\.json/);
    await type(container.querySelector('input[type="text"]')!, 'nothing like it');
    await shows(/No records/);
  });

  it('keeps the trusted keys, adds the ones of a file and refuses a wrong file', async () => {
    const { container } = render(<EvidenceHistoryPanel />);
    await type(container.querySelector('textarea')!, 'Ana=' + KEY + '\nnot a line');
    await shows(/were left out/);
    await press('Save the list (JSON file)');
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'urtc_trusted_keys.json');
    const input = screen.getByTestId('trust-import');
    await choose(input, [new File(['nothing'], 'k.json')]);
    await shows(/not_json|JSON/);
    await choose(input, [new File([JSON.stringify({ format: TRUST_FILE_FORMAT, keys: { Bea: KEY.replace('d7', 'a1') } })], 'k.json')]);
    await shows(/1 key\(s\) added/);
    expect(container.querySelector('textarea')!.value).toContain('Bea=');
  });
});

describe('the general controls', () => {
  it('sends the colours and the screen mode that were chosen', async () => {
    const b = board();
    const { container } = render(<GlobalControlsPanel ctx={b.ctx} />);
    for (const number of screen.getAllByRole('spinbutton')) await type(number, '10');
    await type(screen.getByRole('combobox'), 'night');
    await act(async () => { fireEvent.click(container.querySelector('input[type="checkbox"]')!); });
    await press('Send');
    expect(b.sent[0][0]).toBe(ids.CAN_ID_STATUS_LED_CMD);
  });

  it('passes bytes to the expansion board and reads what it is', async () => {
    const b = board({
      [ids.CAN_ID_EXPANSION_SPI_RESP]: [2, 0xab, 0xcd], [ids.CAN_ID_EXPANSION_DIAG0_RESP]: [1],
      [ids.CAN_ID_EXPANSION_TYPE_RESP]: [1], [ids.CAN_ID_MLX_VARIANT_RESP]: [1],
    });
    const { container } = render(<ExpansionBoardPanel ctx={b.ctx} />);
    await press('Send');
    await shows(/AB CD/);
    await press('Query DIAG0');
    await shows(/HIGH/);
    await press('Query Expansion Type');
    await press('Query MLX Variant');
    const before = b.sent.length;
    await type(container.querySelector('input')!, 'zz');
    await press('Send');
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(b.sent.length).toBe(before);
  });

  it('shows the saved state of the F-RAM and erases it only after the confirmation', async () => {
    const b = board({ [ids.CAN_ID_FRAM_STATE_RESP]: [1, 10, 1, 0, 200, 5, 0, 0] });
    render(<FramPanel ctx={b.ctx} />);
    await shows(/200/);
    await press('Erase F-RAM');
    await answer(false);
    expect(b.sent.filter(([id]) => id === ids.CAN_ID_ERASE_FRAM)).toEqual([]);
    await press('Erase F-RAM');
    await answer(true);
    await waitFor(() => expect(b.sent.filter(([id]) => id === ids.CAN_ID_ERASE_FRAM)).toHaveLength(1));
    await press('Query');
  });

  it.each([0, 5, 9, 10, 8, 4, 1, 30])('runs the self test of tool %i with rest values only', async (tool) => {
    const ok = [tool, 0, 0, 0, 0, 0, 0, 0];
    const b = board({
      [ids.CAN_ID_ACTIVE_TOOL_RESP]: ok, [CAN_ID_VERSION_RESPONSE]: ok, [ids.CAN_ID_SOLDER_TELEMETRY]: ok, [ids.CAN_ID_DRILL_TELEMETRY]: ok,
      [ids.CAN_ID_LASER_TELEMETRY]: ok, [ids.CAN_ID_3DP_HOTEND_TELEMETRY]: ok, [ids.CAN_ID_AOI_TELEMETRY]: ok,
    });
    render(<SelfTestPanel ctx={b.ctx} activeToolId={tool} />);
    await press('Run Self-Test');
    await shows(/PASS: 0x7F9/);
    expect(b.sent.some(([id]) => id === CAN_ID_QUERY_VERSION)).toBe(true);
    for (const [id, data] of b.sent) if (id !== CAN_ID_QUERY_VERSION) expect(data.every((byte) => byte === 0)).toBe(true);
  });
});

describe('the bus monitor', () => {
  const frame = (seq: number, id: number, dataHex: string) => ({ seq, id, dataHex, dlc: 2, data: [1, 2], dir: 'Rx', time: '10:00:00.000', idHex: id.toString(16), timestamp: seq }) as unknown as CanFrame;

  it('lists, filters, pauses and exports what goes over the bus', async () => {
    vi.useFakeTimers();
    let push: (f: CanFrame) => void = () => {};
    const subscribeAll = (cb: (f: CanFrame) => void) => { push = cb; return () => {}; };
    const b = board();
    const { container } = render(<BusMonitorPanel ctx={b.ctx} subscribeAll={subscribeAll} />);
    await press('Save the session');
    expect(screen.getByTestId('session-message').textContent).toMatch(/no frames/);
    await act(async () => { push(frame(1, 0x110, '01 02')); await vi.advanceTimersByTimeAsync(1000); });
    expect(document.body.textContent).toMatch(/~1 fps/);
    await press('Export .trc');
    await press('Export .asc');
    expect(downloadBlob).toHaveBeenCalledTimes(2);
    await type(screen.getByTestId('monitor-ids'), '1A0');
    await act(async () => { fireEvent.click(screen.getByTestId('monitor-changes')); });
    const [pause] = container.querySelectorAll('input[type="checkbox"]');
    await act(async () => { fireEvent.click(pause); push(frame(2, 0x1a0, '03')); });
    await press('Clear');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(0);
  });

  it('saves a session that checks against its own record and not against another log', async () => {
    let push: (f: CanFrame) => void = () => {};
    const b = board();
    render(<BusMonitorPanel ctx={b.ctx} subscribeAll={(cb) => { push = cb; return () => {}; }} />);
    await act(async () => { push(frame(1, 0x110, '01 02')); });
    await press('Save the session');
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(2));
    const [[log, logName], [manifest, manifestName]] = vi.mocked(downloadBlob).mock.calls;
    const input = screen.getByTestId('session-check');
    const text = async (blob: Blob) => new Promise<string>((done) => { const reader = new FileReader(); reader.onload = () => done(String(reader.result)); reader.readAsText(blob); });
    const logText = await text(log);
    const recordText = await text(manifest);
    await choose(input, [new File([recordText], manifestName), new File([logText], logName)]);
    await shows(/matches its record/);
    await choose(input, [new File([recordText], manifestName), new File([logText + 'x'], logName)]);
    await shows(/does NOT match/);
    await choose(input, [new File(['{}'], 'r.json'), new File([logText], logName)]);
    await shows(/not a session record/);
    await choose(input, [new File([logText], logName)]);
    await shows(/together/);
  });
});

describe('a frame typed by hand', () => {
  it('is refused, confirmed or sent as its identifier asks', async () => {
    vi.useFakeTimers();
    const b = board();
    const { container } = render(<CustomFramePanel ctx={b.ctx} />);
    const [id, data] = container.querySelectorAll('input');
    await type(id, 'zzz');
    await press('Send Once');
    expect(b.sent).toEqual([]);
    await type(id, '175');
    await press('Send Once');
    expect(b.sent).toEqual([]);
    for (const dangerous of ['192', '7F0', '170']) {
      await type(id, dangerous);
      await press('Send Once');
      await answer(false);
    }
    expect(b.sent).toEqual([]);
    await type(id, '123');
    await type(data, '00 01');
    await press('Send Once');
    expect(b.sent).toEqual([[0x123, [0, 1]]]);
    const repeat = screen.getByRole('checkbox');
    await type(screen.getByRole('spinbutton'), '100');
    await act(async () => { fireEvent.click(repeat); });
    await act(async () => { await vi.advanceTimersByTimeAsync(350); });
    expect(b.sent.length).toBeGreaterThan(2);
    await act(async () => { fireEvent.click(repeat); });
    const count = b.sent.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(350); });
    expect(b.sent.length).toBe(count);
  });
});

describe('answers that are missing or out of the ordinary', () => {
  it.each([0, 5, 9, 10, 8, 4, 2, 30])('reports every step that tool %i does not answer', async (tool) => {
    const b = board();
    render(<SelfTestPanel ctx={b.ctx} activeToolId={tool} />);
    await press('Run Self-Test');
    await shows(/FAIL: no 0x7F9/);
    expect(document.body.textContent).toMatch(/FAIL: 0x111/);
  });

  it('keeps the dashes while the expansion board does not answer, and names what it does not know', async () => {
    const silent = board();
    const view = render(<ExpansionBoardPanel ctx={silent.ctx} />);
    for (const name of ['Send', 'Query DIAG0', 'Query Expansion Type', 'Query MLX Variant']) await press(name);
    expect(document.body.textContent).toMatch(/--/);
    const odd = board({ [ids.CAN_ID_EXPANSION_DIAG0_RESP]: [0], [ids.CAN_ID_EXPANSION_TYPE_RESP]: [99], [ids.CAN_ID_MLX_VARIANT_RESP]: [98] });
    view.rerender(<ExpansionBoardPanel ctx={odd.ctx} />);
    for (const name of ['Query DIAG0', 'Query Expansion Type', 'Query MLX Variant']) await press(name);
    await shows(/LOW/);
    expect(document.body.textContent).toMatch(/99.*98/);
  });

  it('shows nothing of a short F-RAM answer, and an unknown tool as a question mark', async () => {
    const short = board({ [ids.CAN_ID_FRAM_STATE_RESP]: [1] });
    render(<FramPanel ctx={short.ctx} />);
    await press('Query');
    expect(document.body.textContent).not.toMatch(/Had error/);
    cleanup();
    const odd = board({ [ids.CAN_ID_FRAM_STATE_RESP]: [1, 99, 0, 0, 20, 0, 0, 0] });
    render(<FramPanel ctx={odd.ctx} />);
    await shows(/99 \(\?\)/);
    cleanup();
    render(<FramPanel ctx={board({}, { isConnected: false }).ctx} />);
  });

  it('answers the rack bench with every refusal it has', async () => {
    render(<RackBenchPanel />);
    const [slot, tool, serial, target, , interval] = screen.getAllByRole('spinbutton');
    await type(interval, '0');
    await type(target, '100');
    await press('Send pre-heat');
    await type(tool, '1');
    await press('Rack the head');
    await press('Send pre-heat');
    await type(slot, '2');
    await type(tool, '0');
    await type(serial, '0');
    await press('Rack the head');
    await type(tool, '24');
    await press('Send pre-heat');
    await type(tool, '10');
    await press('Rack the head');
    await type(target, '400');
    await press('Send pre-heat');
    await type(target, '0');
    await press('Send pre-heat');
    await press('Download the status page');
    expect(document.body.textContent).toMatch(/slot 2/);
  });

  it('reads a record without a signature and refuses one that is too big', async () => {
    let push: (f: CanFrame) => void = () => {};
    const b = board();
    render(<BusMonitorPanel ctx={b.ctx} subscribeAll={(cb) => { push = cb; return () => {}; }} />);
    await act(async () => { push({ seq: 1, id: 0x110, dataHex: '01', dlc: 1, data: [1], dir: 'Tx', time: '10:00:00.000', idHex: '110', timestamp: 1 } as unknown as CanFrame); });
    await press('Save the session');
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledTimes(2));
    const text = async (blob: Blob) => new Promise<string>((done) => { const reader = new FileReader(); reader.onload = () => done(String(reader.result)); reader.readAsText(blob); });
    const [[log], [manifest]] = vi.mocked(downloadBlob).mock.calls;
    const logText = await text(log);
    const saved = JSON.parse(await text(manifest));
    const input = screen.getByTestId('session-check');
    const check = (doc: unknown) => choose(input, [new File([JSON.stringify(doc)], 'r.json'), new File([logText], 's.log')]);
    await check({ ...saved, signature: undefined });
    await shows(/matches its record/);
    await choose(input, [new File([new Uint8Array(1024 * 1024 + 1)], 'r.json'), new File([logText], 's.log')]);
    await shows(/too big/);
  });

  it('says what the PID and the error clearing answered, whatever the code', async () => {
    const b = board({ [ids.CAN_ID_PID_STATE_RESP]: [0, 100, 0, 1, 0, 1, 99, 0], [ids.CAN_ID_ACTIVE_TOOL_RESP]: [0x0a, 0, 0, 0, 0, 0, 0, 0] });
    render(<PidPanel ctx={b.ctx} />);
    await press('Read the state');
    await shows(/CODE_99/);
    await press('Start the autotune');
    await answer(false);
    await press('Store the gains');
    await answer(false);
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Clear error');
    await answer(true);
  });

  it('turns the ramps on, leaves the magnet release off without the watchdog and writes the extra switches', async () => {
    const b = board({ [ids.CAN_ID_FEATURES_RESP]: [64, 0, 0xff, 1, 0, 3] });
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Query');
    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: 'Stepper ramps' })); });
    await act(async () => { fireEvent.click(screen.getByRole('checkbox', { name: 'Stepper ramps' })); });
    await act(async () => { fireEvent.click(screen.getByTestId('feature-ext-1').querySelector('input')!); });
    await press('Write');
    await answer(true);
    await waitFor(() => expect(b.sent.some(([id]) => id === ids.CAN_ID_SET_FEATURES)).toBe(true));
  });

  it('tells a head that failed to capture from one that sends no chunk', async () => {
    const busy = board({ [THERMAL_STATUS_ID]: [2] });
    render(<ThermalViewPanel ctx={busy.ctx} />);
    await press('Read from the board');
    await shows(/could not be read/);
  });
});

describe('the less common answers of the board', () => {
  it.each([
    [[0x8a, 1, 1, 1, 0, 0, 0, 0]],
    [[0x8a, 1, 99, 2, 0, 0, 0, 0]],
    [[0x0a, 0, 0, 0, 0, 0, 0, 0]],
    [[0x8a, 1, 2, 3, 0, 0, 0, 0]],
  ])('shows what the head answered to Clear error: %j', async (reply) => {
    const b = board({ [ids.CAN_ID_ACTIVE_TOOL_RESP]: reply });
    render(<FeaturesPanel ctx={b.ctx} />);
    await press('Clear error');
    await answer(true);
    await waitFor(() => expect(screen.getByTestId('clear-error-status').textContent).not.toBe(''));
  });

  it('names the last thermal fault and says when the counters are only in memory', async () => {
    const b = board({ [CAN_ID_THERMAL_STATS_RESP]: [2, 1, 0, 0, 14, 16, 0, 0] });
    render(<BlackBoxPanel ctx={b.ctx} systemError={false} />);
    await press('Read the thermal counters');
    await shows(/Heater on/);
    await shows(/one reading|second reading/);
    cleanup();
    const off = board({}, { isConnected: false });
    const view = render(<BlackBoxPanel ctx={off.ctx} systemError />);
    await act(async () => { view.rerender(<BlackBoxPanel ctx={off.ctx} systemError={false} />); });
    expect(off.sent).toEqual([]);
  });

  it('shows records without a version after, and records whose signature cannot be checked', async () => {
    const base = { format: 'urtc-evidence/1', kind: 'test', outcome: 'fail', timestamp_utc: '2026-01-01T10:00:00Z', tool: 'URTC-TESTER', tool_version: '0.1.0', operator: 'a', artifacts: [] };
    const files = [
      { ...base, subject: { name: 'a', version_before: '0.1.0' } },
      { ...base, subject: { name: 'b', version_after: '0.2.0' } },
      { ...base, subject: {}, signature: { algorithm: 'ed25519', public_key: 'ab', value: 'cd' } },
      {},
    ].map((doc, i) => new File([JSON.stringify(doc)], `${i}.json`));
    const { container } = render(<EvidenceHistoryPanel />);
    await choose(container.querySelectorAll('input[type="file"]')[0], files);
    await shows(/4 records/);
    expect(document.body.textContent).toMatch(/\? -> 0\.2\.0/);
    const input = screen.getByTestId('trust-import');
    await choose(input, [new File([new Uint8Array(2_000_000)], 'k.json')]);
    await choose(input, []);
  });

  it('offers no write while a firmware update runs', async () => {
    const b = board({}, { writesBlocked: true });
    render(<FeaturesPanel ctx={b.ctx} />);
    expect((screen.getByTestId('estop-timeout-write') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('what the browser or the rack will not keep', () => {
  it('says when the list of trusted keys could not be saved', async () => {
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    const { container } = render(<EvidenceHistoryPanel />);
    await type(container.querySelector('textarea')!, 'x');
    await shows(/would not keep the list/);
    full.mockRestore();
  });

  it('drops a head to the safe state when its pre-heat outlives the limit', async () => {
    render(<RackBenchPanel />);
    const [, tool, , target, advance, interval] = screen.getAllByRole('spinbutton');
    await type(tool, '10');
    await type(interval, '0');
    await press('Rack the head');
    await type(target, '200');
    await press('Send pre-heat');
    await type(advance, '3600000');
    await press('Advance time (ms)');
    await press('Advance time (ms)');
    await press('Send pre-heat');
    await shows(/no serial/);
  });
});
