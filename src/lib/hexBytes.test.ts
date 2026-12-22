// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { describe, expect, it } from "vitest";
import { parseHexByte, parseHexBytes, readTxBytes, txBytesErrorText } from "./hexBytes";

describe("the bytes of the SPI passthrough", () => {
  it("are the typed bytes, up to seven", () => {
    expect(readTxBytes("01 02 03", 7)).toEqual({ ok: true, bytes: [1, 2, 3] });
    expect(readTxBytes("01 02 03 04 05 06 07", 7)).toEqual({ ok: true, bytes: [1, 2, 3, 4, 5, 6, 7] });
    expect(readTxBytes("", 7)).toEqual({ ok: true, bytes: [] });
  });
  it("are refused, with nothing to send, when one byte is not valid", () => {
    for (const bad of ["G1", "1FF", "01 zz 03", "0x10", "-1", "1_0", "01 02 03 04 05 06 07 G8"]) {
      expect(readTxBytes(bad, 7), bad).toEqual({ ok: false, error: "bad_byte" });
    }
  });
  it("are refused, never cut, when there are more than seven", () => {
    for (const long of ["01 02 03 04 05 06 07 08", "01 02 03 04 05 06 07 08 09"]) {
      expect(readTxBytes(long, 7), long).toEqual({ ok: false, error: "too_many_bytes" });
    }
  });
});

describe("the message of a refused SPI transfer", () => {
  const english = (_key: string, text: string) => text;
  const key = (k: string) => k;
  it("says that there are too many bytes and that nothing was sent", () => {
    expect(txBytesErrorText(english, "too_many_bytes")).toBe("An SPI transfer carries at most 7 bytes. Nothing was sent.");
    expect(txBytesErrorText(key, "too_many_bytes")).toBe("testerglobal.spi_too_many_bytes");
  });
  it("says that a byte is not valid with the text of the custom frame", () => {
    expect(txBytesErrorText(key, "bad_byte")).toBe("testerglobal.custom_frame_bad_byte");
  });
});

describe("a byte typed in hexadecimal", () => {
  it("is read as one or two digits, 0 to 255", () => {
    expect(parseHexByte("0")).toBe(0);
    expect(parseHexByte("f")).toBe(15);
    expect(parseHexByte("00")).toBe(0);
    expect(parseHexByte("7F")).toBe(0x7f);
    expect(parseHexByte("ff")).toBe(255);
    expect(parseHexByte("Aa")).toBe(0xaa);
  });
  it("is refused when it is not only one or two hexadecimal digits", () => {
    // "G1" is NaN and "1G" is 1 for parseInt(text, 16); "1FF" is 511 and would be cut to 255.
    for (const bad of ["G1", "1G", "1FF", "100", "", " ", "0x1F", "0X1", "-1", "+1", "1_0", "1 0", " 1", "1 ", "1.5", "1g"]) {
      expect(parseHexByte(bad), JSON.stringify(bad)).toBeNull();
    }
  });
});

describe("a list of bytes typed in hexadecimal", () => {
  it("is read as typed", () => {
    expect(parseHexBytes("01 02 03")).toEqual([1, 2, 3]);
    expect(parseHexBytes("  ff \t 0a\n00 ")).toEqual([255, 10, 0]);
    expect(parseHexBytes("")).toEqual([]);
    expect(parseHexBytes("   ")).toEqual([]);
  });
  it("is refused as a whole when one byte is not valid, never dropped or turned into 0", () => {
    expect(parseHexBytes("01 G1 03")).toBeNull();
    expect(parseHexBytes("1FF")).toBeNull();
    expect(parseHexBytes("01 0x02")).toBeNull();
    expect(parseHexBytes("01 -2")).toBeNull();
    expect(parseHexBytes("01,02")).toBeNull();
  });
});
