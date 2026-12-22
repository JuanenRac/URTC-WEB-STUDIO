// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>

import { customFrameErrorText } from './customFrame';
import type { Translate } from './customFrame';

/**
 * Strict reading of a byte typed in hexadecimal: one or two ASCII hexadecimal digits and nothing else, so 0 to 255.
 * A sign, a space, a "0x" prefix, an underscore, a third digit or any other character gives null: parseInt(text, 16) would stop at the first
 * character it does not know ("1G" is 1) or give NaN ("G1"), and a byte that is NaN is sent as 0.
 */
export function parseHexByte(text: string): number | null {
  if (!/^[0-9a-fA-F]{1,2}$/.test(text)) return null;
  return parseInt(text, 16);
}

export type TxBytesError = 'bad_byte' | 'too_many_bytes';
export type TxBytes = { ok: true; bytes: number[] } | { ok: false; error: TxBytesError };

/** The words for a refused SPI transfer. A byte that is not valid is said as in the custom frame panel; the SPI limit (7) is not the one of a frame. */
export function txBytesErrorText(t: Translate, error: TxBytesError): string {
  return error === 'bad_byte'
    ? customFrameErrorText(t, 'bad_byte')
    : t('testerglobal.spi_too_many_bytes', 'An SPI transfer carries at most 7 bytes. Nothing was sent.');
}

/**
 * What the SPI passthrough sends: the typed bytes, or a refusal when one of them is not valid or there are more than `max` of them. The text is
 * never cut: a transfer with bytes missing is not the one that was typed.
 */
export function readTxBytes(text: string, max: number): TxBytes {
  const bytes = parseHexBytes(text);
  if (bytes === null) return { ok: false, error: 'bad_byte' };
  return bytes.length > max ? { ok: false, error: 'too_many_bytes' } : { ok: true, bytes };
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
