// =============================================================================
// URTC: the identifiers a host confirms before it sends them, or never sends.
// GENERATED from spec/can_protocol.json by tools/generate_constants.py - do not edit by hand.
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// GPL-3.0-or-later - see LICENSE
// =============================================================================

/** Only the board transmits these: one sent by a host collides with the board and feeds false data to every listener. */
export const BOARD_TO_HOST_ONLY_IDS: ReadonlySet<number> = new Set([
  0x095, 0x111, 0x135, 0x145, 0x147, 0x155, 0x165, 0x175, 0x177, 0x179,
  0x181, 0x183, 0x191, 0x1A9, 0x1AB, 0x1B8, 0x1BB, 0x1BD, 0x218, 0x222,
  0x243, 0x253, 0x255, 0x7E9, 0x7EB, 0x7ED, 0x7EF, 0x7F3, 0x7F5, 0x7F6,
  0x7F9, 0x7FA, 0x7FC,
]);

/** They put a board in its bootloader or take part in an update. */
export const BOOTLOADER_CONTROL_IDS: ReadonlySet<number> = new Set([
  0x210, 0x211, 0x212, 0x213, 0x214, 0x215, 0x216, 0x217, 0x219, 0x21A,
  0x220, 0x221, 0x7EA, 0x7EC, 0x7EE, 0x7F0, 0x7F1, 0x7F2, 0x7F4, 0x7F7,
  0x7FD, 0x7FE, 0x7FF,
]);

/** They erase, reset or rewrite something that is kept after a restart. */
export const PERSISTENT_WRITE_IDS: ReadonlySet<number> = new Set([
  0x131, 0x192, 0x1A0, 0x1A2, 0x1A4, 0x1A6, 0x1AC, 0x1AE, 0x1B2, 0x1B9,
]);
