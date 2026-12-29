// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmedOff, noteBells, watchRefusals } from "./adapterRefusals";

describe("an off frame and an adapter that refuses it", () => {
  afterEach(() => { watchRefusals(0); });

  it("sends once when the adapter says nothing", async () => {
    watchRefusals(1);
    const send = vi.fn();
    await confirmedOff(send);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("sends again after a refusal", async () => {
    watchRefusals(1);
    const send = vi.fn(() => { if (send.mock.calls.length === 1) noteBells("\u0007"); });
    await confirmedOff(send);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("fails when every attempt is refused", async () => {
    watchRefusals(1);
    const send = vi.fn(() => { noteBells("\u0007"); });
    await expect(confirmedOff(send)).rejects.toThrow("0x07");
    expect(send).toHaveBeenCalledTimes(3);
  });

  it("counts the bells that arrive between frames", () => {
    expect(noteBells("t1110\r\u0007\u0007t12")).toBe(2);
    expect(noteBells("t1110\r")).toBe(0);
  });
});
