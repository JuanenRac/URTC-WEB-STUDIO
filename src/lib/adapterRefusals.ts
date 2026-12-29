// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// An SLCAN adapter answers a frame it cannot transmit with a bell (0x07). It does not say which frame, so a frame that switches something off is only
// taken as sent when no bell arrives shortly after it; otherwise it is sent again, and after the last attempt it fails.

let refusals = 0;
let watchMs = 0;

/** Counts the bells of what arrived from the adapter, keeps the total and returns how many there were. */
export function noteBells(chunk: string): number {
  const bells = chunk.split('\u0007').length - 1;
  refusals += bells;
  return bells;
}

/** How long to wait for a bell after an off frame; 0 (nothing is being read) does not wait. */
export function watchRefusals(ms: number): void { watchMs = ms; }

export const REFUSAL_WATCH_MS = 60;

/** Sends a frame that switches something off, again if the adapter refuses; throws when it kept refusing. */
export async function confirmedOff(send: () => unknown, attempts = 3): Promise<void> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    const before = refusals;
    await send();
    if (watchMs <= 0) return;
    await new Promise<void>((resolve) => setTimeout(resolve, watchMs));
    if (refusals === before) return;
  }
  throw new Error('the USB-CAN adapter refused the frame (0x07)');
}
