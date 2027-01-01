// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import '../i18n';
import { activeSafeOffCount, registerSafeOff } from '../lib/safeOff';
import { ErrorBoundary } from './ErrorBoundary';

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const Broken = (): React.ReactElement => { throw new Error('cannot draw'); };

describe('a part of the page that cannot be drawn', () => {
  it('takes down only itself, and touches no output', async () => {
    const off = vi.fn(async () => true);
    const unregister = registerSafeOff(off);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await act(async () => {
      render(<><button>STOP ALL</button><ErrorBoundary><Broken /></ErrorBoundary></>);
    });
    expect(screen.getByTestId('error-tab').textContent).toMatch(/could not be drawn/i);
    expect(screen.getByRole('button', { name: 'STOP ALL' })).toBeTruthy();
    expect(off).not.toHaveBeenCalled();
    unregister();
  });

  it('switches everything off when it is the whole page, and offers to reload', async () => {
    const off = vi.fn(async () => true);
    const unregister = registerSafeOff(off);
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await act(async () => { render(<ErrorBoundary page><Broken /></ErrorBoundary>); });
    expect(screen.getByTestId('error-page').textContent).toMatch(/stopped working/i);
    expect(off).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button'));
    expect(reload).toHaveBeenCalled();
    unregister();
    expect(activeSafeOffCount()).toBe(0);
  });
});
