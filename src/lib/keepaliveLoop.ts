// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { confirmedOff } from "./adapterRefusals";
import { registerSafeOff } from "./safeOff";

export interface KeepaliveLoop {
  send: () => void | Promise<void>;
  onFailure?: () => void;
  off?: () => void | Promise<void>;
  /** Told once, after the "off" action: true when it went out. */
  onOffDone?: (sent: boolean) => void;
  /** Told when the global switch-off or a hidden page ended the loop, so the screen stops showing it as running. */
  onCancelled?: () => void;
}

/**
 * Sends immediately and then every `intervalMs`. The returned function stops
 * the loop and sends the "off" action once, so an actuator is never left
 * running on a command that nobody repeats any more. While it runs, the loop is
 * registered for a global switch-off (page closing, emergency), which stops the
 * repetition BEFORE it sends the "off": nothing switches the actuator on again.
 * A page that is hidden ends it in the same way: a browser slows the timers of a
 * hidden page far below the repetition the board expects.
 */
export function startKeepaliveLoop(intervalMs: number, loop: () => KeepaliveLoop): () => void {
  let stopped = false;
  let offSent: Promise<boolean> | null = null;

  const tick = async () => {
    if (stopped) return;
    try {
      await loop().send();
    } catch (e) {
      console.error("Keepalive send failed:", e);
      if (!stopped) loop().onFailure?.();
    }
  };

  const runOff = (): Promise<boolean> => {
    offSent ??= (async () => {
      let sent = true;
      try {
        if (loop().off) await confirmedOff(() => loop().off?.());
      } catch (e) {
        sent = false;
        console.error("Switching off failed:", e);
      }
      loop().onOffDone?.(sent);
      return sent;
    })();
    return offSent;
  };

  let id: ReturnType<typeof setInterval> | undefined;
  const halt = () => {
    stopped = true;
    clearInterval(id);
    unregister();
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onHidden);
  };
  const cancel = () => {
    halt();
    const done = runOff();
    loop().onCancelled?.();
    return done;
  };
  const onHidden = () => {
    if (document.visibilityState === "hidden") void cancel();
  };
  const unregister: () => void = registerSafeOff(cancel);
  if (typeof document !== "undefined") document.addEventListener("visibilitychange", onHidden);
  void tick();
  if (!stopped) id = setInterval(tick, intervalMs);
  return () => {
    halt();
    void runOff();
  };
}
