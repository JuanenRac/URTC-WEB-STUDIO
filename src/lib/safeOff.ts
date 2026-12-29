// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// Every actuator that is kept alive by a repeated command registers here how
// to switch itself off. The registry lets one call (closing the page, losing
// the connection, an emergency stop) turn all of them off, whichever panel
// they were started from.

type Off = () => unknown;

const entries = new Set<Off>();

/** Registers an "off" action; returns the function that removes it again. */
export function registerSafeOff(off: Off): () => void {
  entries.add(off);
  return () => { entries.delete(off); };
}

/** Number of registered switch-offs (something may be on). */
export function activeSafeOffCount(): number {
  return entries.size;
}

/**
 * Runs every registered "off". A failing one never stops the others. Resolves when all have finished, with how many there were and how many could not
 * switch off (they threw, or they resolved to `false`).
 */
export async function runAllSafeOff(): Promise<{ total: number; failed: number }> {
  const all = [...entries];
  const results = await Promise.allSettled(all.map(async (off) => off()));
  return { total: all.length, failed: results.filter((r) => r.status === "rejected" || r.value === false).length };
}
