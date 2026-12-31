// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startKeepaliveLoop } from "./keepaliveLoop";
import { activeSafeOffCount, runAllSafeOff } from "./safeOff";

describe("the repeated command of an actuator", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it("sends at once and then at every interval", async () => {
    const send = vi.fn();
    const stop = startKeepaliveLoop(150, () => ({ send }));
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(450);
    expect(send).toHaveBeenCalledTimes(4);
    stop();
  });

  it("sends the off command when the panel goes away, and stops repeating", async () => {
    const send = vi.fn();
    const off = vi.fn();
    const stop = startKeepaliveLoop(150, () => ({ send, off }));
    stop();
    await vi.advanceTimersByTimeAsync(1000);
    expect(off).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends the off command once even if it is asked for twice", async () => {
    const off = vi.fn();
    const stop = startKeepaliveLoop(150, () => ({ send: () => {}, off }));
    await runAllSafeOff(); // the page is closing
    stop(); // and the panel unmounts right after
    await vi.advanceTimersByTimeAsync(2000); // nothing comes back on afterwards
    expect(off).toHaveBeenCalledTimes(1);
    expect(activeSafeOffCount()).toBe(0);
  });

  it("after a global switch-off nothing is sent again, however long it is waited", async () => {
    const send = vi.fn();
    const off = vi.fn();
    const stop = startKeepaliveLoop(150, () => ({ send, off }));
    await vi.advanceTimersByTimeAsync(300);
    await runAllSafeOff();
    const sent = send.mock.calls.length;
    await vi.advanceTimersByTimeAsync(2000);
    expect(send).toHaveBeenCalledTimes(sent);
    stop();
  });

  it("a global switch-off reaches a loop that was started from any panel", async () => {
    const offA = vi.fn();
    const offB = vi.fn();
    const stopA = startKeepaliveLoop(150, () => ({ send: () => {}, off: offA }));
    const stopB = startKeepaliveLoop(150, () => ({ send: () => {}, off: offB }));
    await runAllSafeOff();
    expect(offA).toHaveBeenCalledTimes(1);
    expect(offB).toHaveBeenCalledTimes(1);
    stopA(); stopB();
  });

  it("calls onFailure when a send throws, and does not throw out of the timer", async () => {
    const onFailure = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const stop = startKeepaliveLoop(150, () => ({ send: () => { throw new Error("not connected"); }, onFailure }));
    await vi.advanceTimersByTimeAsync(10);
    expect(onFailure).toHaveBeenCalled();
    stop();
  });

  it("an off that fails does not break stopping", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const stop = startKeepaliveLoop(150, () => ({ send: () => {}, off: () => { throw new Error("gone"); } }));
    expect(() => stop()).not.toThrow();
  });

  it("a global switch-off ends the repetition: nothing switches the actuator on again", async () => {
    const order: string[] = [];
    const onCancelled = vi.fn();
    const stop = startKeepaliveLoop(150, () => ({ send: () => { order.push("on"); }, off: () => { order.push("off"); }, onCancelled }));
    await runAllSafeOff();
    await vi.advanceTimersByTimeAsync(1000);
    expect(order).toEqual(["on", "off"]);
    expect(onCancelled).toHaveBeenCalledTimes(1);
    stop();
    expect(order).toEqual(["on", "off"]);
  });

  it("a global switch-off also ends a repetition that has no off frame", async () => {
    const send = vi.fn();
    const stop = startKeepaliveLoop(150, () => ({ send }));
    await runAllSafeOff();
    await vi.advanceTimersByTimeAsync(1000);
    expect(send).toHaveBeenCalledTimes(1);
    expect(activeSafeOffCount()).toBe(0);
    stop();
  });

  it("says that an off frame did not go out", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const stop = startKeepaliveLoop(150, () => ({ send: () => {}, off: () => { throw new Error("gone"); } }));
    expect((await runAllSafeOff()).failed).toBe(1);
    stop();
  });
});
