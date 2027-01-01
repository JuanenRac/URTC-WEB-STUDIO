// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { describe, expect, it } from 'vitest';
import { judgeSilentUpdate } from './silentUpdate';

const v = (major: number, minor: number, patch?: number) => (patch === undefined ? { major, minor } : { major, minor, patch });

describe('judgeSilentUpdate', () => {
  it('says not installed when the answer is not the version of the image', () => {
    expect(judgeSilentUpdate(v(1, 0), v(2, 0), v(1, 0))).toBe('not_installed');
    expect(judgeSilentUpdate(v(1, 0), v(1, 1), v(1, 0))).toBe('not_installed');
    expect(judgeSilentUpdate(v(1, 0, 1), v(1, 0, 2), v(1, 0, 1))).toBe('not_installed');
    expect(judgeSilentUpdate('none', v(1, 2), v(1, 1))).toBe('not_installed');
  });

  it('says installed only when the board changed to the version of the image', () => {
    expect(judgeSilentUpdate(v(1, 0), v(1, 2), v(1, 2))).toBe('installed');
    expect(judgeSilentUpdate(v(1, 2, 1), v(1, 2, 2), v(1, 2, 2))).toBe('installed');
    expect(judgeSilentUpdate('none', v(1, 2), v(1, 2))).toBe('installed');
  });

  it('cannot tell when that version was there already or the previous one was not read', () => {
    expect(judgeSilentUpdate(v(1, 2), v(1, 2), v(1, 2))).toBe('unknown');
    expect(judgeSilentUpdate(v(1, 2), v(1, 2, 3), v(1, 2))).toBe('unknown');
    expect(judgeSilentUpdate(null, v(1, 2), v(1, 2))).toBe('unknown');
  });
});
