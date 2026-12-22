// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>

/**
 * Strict reading of a byte typed in hexadecimal: one or two ASCII hexadecimal digits and nothing else, so 0 to 255.
 * A sign, a space, a "0x" prefix, an underscore, a third digit or any other character gives null: parseInt(text, 16) would stop at the first
 * character it does not know ("1G" is 1) or give NaN ("G1"), and a byte that is NaN is sent as 0.
 */
export function parseHexByte(text: string): number | null {
  if (!/^[0-9a-fA-F]{1,2}$/.test(text)) return null;
  return parseInt(text, 16);
}

/** What the SPI passthrough sends: the typed bytes, at most `max` of them (the rest are not sent), or a refusal when one of them is not valid. */
export function readTxBytes(text: string, max: number): { ok: true; bytes: number[] } | { ok: false } {
  const bytes = parseHexBytes(text);
  return bytes === null ? { ok: false } : { ok: true, bytes: bytes.slice(0, max) };
}

/**
 * Reads bytes typed in hexadecimal and separated by white space. If one of them is not valid the whole text is refused (null): a byte is never
 * dropped, replaced or shifted, so what is sent is always what was typed. An empty text is a valid list with no bytes.
 */
export function parseHexBytes(text: string): number[] | null {
  const out: number[] = [];
  for (const token of text.trim().split(/\s+/).filter(Boolean)) {
    const value = parseHexByte(token);
    if (value === null) return null;
    out.push(value);
  }
  return out;
}
