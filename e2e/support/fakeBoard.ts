// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import type { Page } from '@playwright/test';
import {
  CAN_ID_ACTIVE_TOOL_RESP, CAN_ID_END_UPDATE, CAN_ID_QUERY_ACTIVE_TOOL, CAN_ID_QUERY_VERSION,
  CAN_ID_STATUS, CAN_ID_THERMAL_STATS_QUERY, CAN_ID_THERMAL_STATS_RESP, CAN_ID_VERSION_RESPONSE,
  encodeThermalStatsResp,
} from '../../src/lib/generated/urtcCanIds';
import { BootloaderModel, type BootloaderExpectations, type BoardFrame } from './bootloaderModel';

// A USB-CAN adapter with a board behind it, as far as the Studio can tell: the page asks `navigator.serial` for a port, opens it, speaks
// SLCAN lines to it and reads lines back. The model sends a health frame when the channel is opened listen-only (so the automatic speed search hears a head) and answers the version query, the active tool query and
// the thermal counters query, with the readings the test hands it one after the other, and it can play the bootloader of the main board
// for a CAN-OTA update (e2e/support/bootloaderModel.ts rebuilds the image and refuses one that is not right). The page keeps in
// `window.__sent` every line it wrote, and answers the bell of a refusing adapter while `window.__refuse` is true. Nothing here
// touches a real device.

export interface ThermalReading {
  faults: number;
  heaterOnSeconds: number;
  lastFault: number;
  persisted: boolean;
}

export interface FakeBoardOptions {
  readings?: ThermalReading[];
  /** Play the bootloader of the main board: the flasher can run an update against it. */
  bootloader?: boolean;
  /** 0x05 makes the board refuse at the end whatever it was sent; by default it judges what it was sent. */
  finalStatus?: number;
  /** What the bootloader accepts, and whether its final status gets lost. */
  expect?: BootloaderExpectations;
  /** The tool the board says it carries. */
  toolId?: number;
}

interface BoardScript {
  versionQuery: number;
  versionResponse: number;
  toolQuery: number;
  toolResponse: number;
  toolId: number;
  thermalQuery: number;
  thermalResponse: number;
  /** 8-byte payloads of 0x1AB, one per question, the last one repeated. */
  thermalPayloads: number[][];
  /** Hardware id the version answer carries (bytes 1 to 4). */
  hardwareId: number;
  bootloader: boolean;
  status: number;
}

interface FakeWindow {
  __sent: string[];
  __refuse: boolean;
  __bootloader(id: number, data: number[]): Promise<{ frames: BoardFrame[]; version: number[] }>;
}

export async function installFakeBoard(page: Page, options: FakeBoardOptions | ThermalReading[] = {}): Promise<void> {
  const settings: FakeBoardOptions = Array.isArray(options) ? { readings: options } : options;
  const script: BoardScript = {
    versionQuery: CAN_ID_QUERY_VERSION,
    versionResponse: CAN_ID_VERSION_RESPONSE,
    toolQuery: CAN_ID_QUERY_ACTIVE_TOOL,
    toolResponse: CAN_ID_ACTIVE_TOOL_RESP,
    toolId: settings.toolId ?? 1,
    thermalQuery: CAN_ID_THERMAL_STATS_QUERY,
    thermalResponse: CAN_ID_THERMAL_STATS_RESP,
    thermalPayloads: (settings.readings ?? []).map((r) => encodeThermalStatsResp(r.faults, r.heaterOnSeconds, r.lastFault, r.persisted ? 1 : 0).data),
    hardwareId: 0x55525443, // "URTC"
    bootloader: settings.bootloader ?? false,
    status: CAN_ID_STATUS,
  };
  if (script.bootloader) {
    const model = new BootloaderModel(settings.expect);
    // major (two bytes) and minor of the application the board starts: the installed image changes it
    let version = [0, 1, 0];
    await page.exposeFunction('__bootloader', (id: number, data: number[]) => {
      let frames = model.receive(id, data);
      if (id === CAN_ID_END_UPDATE) {
        if (settings.finalStatus === 0x05) frames = [{ id: CAN_ID_STATUS, data: [0x05, 0x01] }];
        else if (model.installed) version = [data[4], data[5], data[7]];
      }
      return { frames, version };
    });
  }
  await page.addInitScript((board: BoardScript) => {
    const fake = window as unknown as FakeWindow;
    fake.__sent = [];
    fake.__refuse = false;
    const hex = (n: number, width: number) => n.toString(16).toUpperCase().padStart(width, '0');
    const line = (id: number, data: number[]) => `t${hex(id, 3)}${data.length}${data.map((b) => hex(b, 2)).join('')}\r`;
    let answered = 0;
    let version = [0, 1, 0];
    let turn: Promise<void> = Promise.resolve();
    let push: (text: string) => void = () => {};
    const encoder = new TextEncoder();
    const readable = new ReadableStream<Uint8Array>({ start(controller) { push = (text) => { try { controller.enqueue(encoder.encode(text)); } catch { /* the reader is gone */ } }; } });
    const answer = (command: string) => {
      fake.__sent.push(command);
      // a head broadcasts its health about once a second: when the channel is opened listen-only (the automatic speed search) it is heard
      if (command === 'L') { setTimeout(() => push(line(0x1B8, [0, 0, 0, 0, 0, 0, 0, 0])), 20); return; }
      const match = /^t([0-9A-F]{3})([0-8])([0-9A-F]*)$/i.exec(command);
      if (!match) return;
      if (fake.__refuse) { push('\x07'); return; }
      const id = parseInt(match[1], 16);
      const bytes = (match[3].match(/../g) ?? []).map((h) => parseInt(h, 16));
      if (id === board.versionQuery) {
        const h = board.hardwareId;
        void turn.then(() => push(line(board.versionResponse, [0, (h >>> 24) & 0xff, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff, ...version])));
      } else if (id === board.toolQuery) {
        push(line(board.toolResponse, [board.toolId, 0, 0, 0]));
      } else if (id === board.thermalQuery && board.thermalPayloads.length > 0) {
        push(line(board.thermalResponse, board.thermalPayloads[Math.min(answered, board.thermalPayloads.length - 1)]));
        answered++;
      } else if (board.bootloader) {
        // one frame at a time, in the order they were written
        turn = turn.then(async () => {
          const result = await fake.__bootloader(id, bytes);
          version = result.version;
          for (const frame of result.frames) {
            // the erase takes a moment: RECEIVING comes after ERASING
            if (frame.id === board.status && frame.data[0] === 0x03) setTimeout(() => push(line(frame.id, frame.data)), 50);
            else push(line(frame.id, frame.data));
          }
        });
      }
    };
    let pending = '';
    const writable = new WritableStream<Uint8Array>({
      write(chunk) {
        pending += new TextDecoder().decode(chunk);
        const parts = pending.split('\r');
        pending = parts.pop() ?? '';
        for (const command of parts) answer(command);
      },
    });
    const port = { readable, writable, open: async () => {}, close: async () => {}, getInfo: () => ({}) };
    const serial = { requestPort: async () => port, addEventListener: () => {}, removeEventListener: () => {} };
    Object.defineProperty(navigator, 'serial', { value: serial, configurable: true });
  }, script);
}
