// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// What a version answer says about an update whose final status never arrived. A board that refused the image starts the
// application it already had, and that one answers too: only the version it states tells the two apart.
import { FirmwareVersion } from './flasher';

export type SilentOutcome = 'installed' | 'not_installed' | 'unknown';

/** True when the two cannot be the same version; a patch that one of them does not carry is not compared. */
function differs(a: FirmwareVersion, b: FirmwareVersion): boolean {
  return a.major !== b.major || a.minor !== b.minor || (a.patch !== undefined && b.patch !== undefined && a.patch !== b.patch);
}

/**
 * `previous` is what was installed before the transfer ('none' for an empty board, null when it was not read), `image` the
 * version of the image sent and `answer` the version the application states now.
 */
export function judgeSilentUpdate(previous: FirmwareVersion | 'none' | null, image: FirmwareVersion, answer: FirmwareVersion): SilentOutcome {
  if (differs(answer, image)) return 'not_installed';
  if (previous === 'none') return 'installed';
  if (previous === null) return 'unknown';
  return differs(previous, answer) ? 'installed' : 'unknown';
}
