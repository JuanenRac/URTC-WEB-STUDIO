// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { useCallback, useEffect, useRef, useState } from 'react';
import { CutReason, Heartbeat, startHeartbeat } from '../lib/controlHeartbeat';
import { registerSafeOff } from '../lib/safeOff';
import { confirmedOff } from '../lib/adapterRefusals';

type Send = (id: number, data: number[]) => Promise<unknown>;

export interface HeldFrame { id: number; data: number[]; offData: number[] }

export interface ControlSessionOptions {
  /** A board is connected. */
  connected: boolean;
  /** The Control tab is the one on screen. */
  tabActive: boolean;
  /** Real sending is on (the Control tab always sends for real with a board connected). */
  allowed: boolean;
  send: Send;
  /** Called once when something that was running ends, with why; `offSent` resolves to whether its off frame went out. */
  onEnd: (reason: CutReason, offSent: Promise<boolean>) => void;
}

/**
 * What is switched on from the Control tab: either a setpoint that is refreshed for a bounded time (the heartbeat) or one frame that was sent once. Anything that
 * is on is cut at once, with the frame that switches it off, when the person presses STOP, when the time is up, when the window loses focus or is hidden, when
 * the tab is left, when the connection is lost, when the real-sending switch is turned off and when the page goes away.
 */
export function useControlSession(options: ControlSessionOptions) {
  const latest = useRef(options);
  latest.current = options;
  const heartbeat = useRef<Heartbeat | null>(null);
  const single = useRef<HeldFrame | null>(null);
  const [holding, setHolding] = useState(false);
  const [active, setActive] = useState(false);
  // While something is on, the global switch-off (STOP ALL, disconnecting, closing the page) reaches it through this entry.
  const unregister = useRef<(() => void) | null>(null);

  const disarm = useCallback(() => { unregister.current?.(); unregister.current = null; }, []);

  const cut = useCallback((reason: CutReason) => {
    const running = heartbeat.current;
    const once = single.current;
    if (!running && !once) return;
    disarm();
    single.current = null;
    if (running) {
      heartbeat.current = null;
      running.stop(reason);               // sends the off frame and tells onEnd
    } else if (once) {
      const offSent = confirmedOff(() => latest.current.send(once.id, once.offData)).then(() => true, () => false);
      latest.current.onEnd(reason, offSent);
    }
    setHolding(false);
    setActive(false);
  }, [disarm]);

  /**
   * The global switch-off: ends a running hold (which sends its off frame) or sends the off frame of a single frame and WAITS for it, so a disconnection that
   * follows does not close the port first. If the frame cannot be sent the state is still cleared: nothing is left looking as if it were on.
   */
  const switchOffAll = useCallback(async () => {
    if (heartbeat.current) { cut('stop'); return; }
    const once = single.current;
    if (!once) return;
    disarm();
    single.current = null;
    let sent = true;
    try { await confirmedOff(() => latest.current.send(once.id, once.offData)); } catch { sent = false; /* the port may already be gone */ }
    latest.current.onEnd('stop', Promise.resolve(sent));
    setHolding(false);
    setActive(false);
    return sent;
  }, [cut, disarm]);

  const arm = useCallback(() => { disarm(); unregister.current = registerSafeOff(switchOffAll); }, [disarm, switchOffAll]);

  /** One confirmed frame went out: remember how to switch the tool off. */
  const rememberSingle = useCallback((frame: HeldFrame) => {
    // A new setpoint for the tool that is already on replaces the old one: the off frame of the old one must not follow it onto the bus.
    if (!(single.current && !heartbeat.current && single.current.id === frame.id)) cut('switch');
    single.current = frame;
    arm();
    setActive(true);
  }, [cut, arm]);

  /** A confirmed setpoint to refresh for `seconds`. */
  const startHold = useCallback((frame: HeldFrame, seconds: number) => {
    cut('switch');
    heartbeat.current = startHeartbeat({
      send: () => latest.current.send(frame.id, frame.data),
      off: () => latest.current.send(frame.id, frame.offData),
      durationMs: seconds * 1000,
      onEnd: (reason, offSent) => {
        heartbeat.current = null;
        disarm();
        setHolding(false);
        setActive(false);
        latest.current.onEnd(reason, offSent);
      },
    });
    arm();
    setHolding(true);
    setActive(true);
  }, [cut, arm, disarm]);

  useEffect(() => { if (!options.connected) cut('connection'); }, [options.connected, cut]);
  useEffect(() => { if (!options.tabActive) cut('tab'); }, [options.tabActive, cut]);
  useEffect(() => { if (!options.allowed) cut('stop'); }, [options.allowed, cut]);
  useEffect(() => {
    const onBlur = () => cut('blur');
    const onHidden = () => { if (document.visibilityState === 'hidden') cut('blur'); };
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHidden);
      cut('unmount');
    };
  }, [cut]);

  return { holding, active, startHold, rememberSingle, stop: () => cut('stop') };
}
