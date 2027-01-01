// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// While a firmware transfer runs, leaving the page asks first and the screen is kept awake: a closed, reloaded or sleeping
// page leaves the board waiting in update mode.
import { useEffect } from 'react';

interface WakeLockSentinelLike { release(): Promise<void> }
type WakeLockNavigator = Navigator & { wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> } };

export function useFlashGuard(busy: boolean): void {
  useEffect(() => {
    if (!busy) return;
    const ask = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    let lock: WakeLockSentinelLike | null = null;
    let ended = false;
    const keepAwake = () => {
      if (document.visibilityState !== 'visible') return; // the browser drops the lock of a hidden page: asked again when it is seen
      void (navigator as WakeLockNavigator).wakeLock?.request('screen').then((sentinel) => {
        if (ended) void sentinel.release().catch(() => undefined);
        else lock = sentinel;
      }).catch(() => undefined); // a browser or a battery saver that refuses changes nothing in the transfer
    };
    keepAwake();
    window.addEventListener('beforeunload', ask);
    document.addEventListener('visibilitychange', keepAwake);
    return () => {
      ended = true;
      window.removeEventListener('beforeunload', ask);
      document.removeEventListener('visibilitychange', keepAwake);
      void lock?.release().catch(() => undefined);
    };
  }, [busy]);
}
