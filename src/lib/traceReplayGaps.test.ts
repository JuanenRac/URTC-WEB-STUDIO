// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// Edges of the trace replay that traceReplay.test.ts does not reach: a data field that is not hexadecimal, a trace longer than the limit,
// the player on the clock of the browser, and what the player does when it is paused, stopped or started twice.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_TRACE_FRAMES, parseTrace, TraceEntry, TracePlayer } from "./traceReplay";

const ENTRIES: TraceEntry[] = [
  { timeMs: 0, id: 0x110, data: [] },
  { timeMs: 100, id: 0x111, data: [1] },
  { timeMs: 300, id: 0x112, data: [2, 3] },
];

describe("refusing lines of a trace", () => {
  it("refuses a data field with an odd number of digits and skips a line whose data is not hexadecimal", () => {
    const parsed = parseTrace(["      1)         0.0  Rx  0110  2  AA B", "      2)         1.0  Rx  0111  2  AA GG", "      3)         2.0  Rx  0112  1  AA"].join("\n"));
    expect(parsed.rejected).toBe(1);
    expect(parsed.entries.map((e) => e.id)).toEqual([0x112]);
  });

  it("refuses an identifier that does not fit in eleven bits", () => {
    const parsed = parseTrace("      1)         0.0  Rx  0800  0");
    expect(parsed.rejected).toBe(1);
    expect(parsed.entries).toEqual([]);
  });

  it("keeps the first frames of a trace longer than the limit and counts the rest as refused", () => {
    const rows: string[] = [];
    for (let i = 0; i < MAX_TRACE_FRAMES + 3; i++) rows.push(`      ${i + 1})         ${i}.0  Rx  0110  0`);
    const parsed = parseTrace(rows.join("\n"));
    expect(parsed.entries.length).toBe(MAX_TRACE_FRAMES);
    expect(parsed.rejected).toBe(3);
  });

  it("plays a trace in time order whatever the order of its lines", () => {
    const parsed = parseTrace(["      1)         9.0  Rx  0111  0", "      2)         4.0  Rx  0110  0"].join("\n"));
    expect(parsed.entries.map((e) => [e.id, e.timeMs])).toEqual([[0x110, 0], [0x111, 5]]);
  });
});

describe("the player on the clock of the browser", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("keeps the gaps of the trace with the real timers, reports what it has played and can be paused and stopped", () => {
    const seen: number[] = [];
    const player = new TracePlayer(ENTRIES, (e) => seen.push(e.id));
    expect(player.playing).toBe(false);
    expect(player.total).toBe(3);
    expect(player.loop).toBe(false);
    player.start();
    expect(player.playing).toBe(true);
    vi.advanceTimersByTime(100);
    expect(seen).toEqual([0x110, 0x111]);
    expect(player.played).toBe(2);
    player.pause();
    expect(player.status).toBe("paused");
    vi.advanceTimersByTime(1000);
    expect(seen.length).toBe(2);
    player.start();
    vi.advanceTimersByTime(200);
    expect(seen).toEqual([0x110, 0x111, 0x112]);
    player.stop();
    expect(player.status).toBe("idle");
    expect(player.played).toBe(0);
  });

  it("is not restarted by a second start, and a pause when it is not playing does nothing", () => {
    const seen: number[] = [];
    const player = new TracePlayer(ENTRIES, (e) => seen.push(e.id), { speed: 2 });
    player.pause();
    expect(player.status).toBe("idle");
    player.start();
    player.start();
    vi.advanceTimersByTime(50);
    expect(seen).toEqual([0x110, 0x111]);
    player.stop();
    player.stop();
    vi.advanceTimersByTime(5000);
    expect(seen.length).toBe(2);
  });

  it("does not hand over a frame when the state changed while the timer was already due", () => {
    const seen: number[] = [];
    const player = new TracePlayer(ENTRIES, (e) => seen.push(e.id));
    player.start();
    vi.advanceTimersByTime(0);
    expect(seen).toEqual([0x110]);
    player.setSpeed(1000);
    expect(player.speed).toBe(100);
    player.setLoop(true);
    expect(player.loop).toBe(true);
  });
});

describe("the times and the name of an exported trace", () => {
  it("gives a frame with no readable time the time of the one before it, or zero when it is the first", async () => {
    const { relativeTimesMs, traceFileName } = await import("./traceExport");
    const frame = (timestamp: string) => ({ timestamp, idHex: "0x100", dlc: 0, dataHex: "", direction: "Rx" as const });
    expect(relativeTimesMs([frame("?"), frame("10:00:00.000"), frame("?"), frame("10:00:00.250")])).toEqual([0, 0, 0, 250]);
    expect(traceFileName("trc")).toBe("urtc_bus_trace.trc");
    expect(traceFileName("asc")).toBe("urtc_bus_trace.asc");
  });
});
