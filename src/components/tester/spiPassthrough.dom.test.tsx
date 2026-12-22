// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { ExpansionBoardPanel } from './GlobalPanels';
import type { ToolCtx } from './ToolPanels';

i18n.use(initReactI18next).init({ lng: 'en', resources: {}, interpolation: { escapeValue: false } });

afterEach(cleanup);

function makeCtx() {
  const request = vi.fn(async () => null);
  const ctx = {
    sendFrame: vi.fn(async () => undefined),
    waitForFrame: vi.fn(async () => null),
    request,
    flushFrames: vi.fn(),
    subscribe: () => () => undefined,
    isConnected: true,
  } as unknown as ToolCtx;
  return { ctx, request };
}

function typeAndSend(text: string) {
  fireEvent.change(screen.getByDisplayValue('01 02 03'), { target: { value: text } });
  fireEvent.click(screen.getAllByRole('button', { name: 'Send' })[0]);
}

// The bytes of the SPI passthrough are typed by hand: what is not a hexadecimal byte must stop with a message, with nothing on the bus.
describe('the SPI passthrough of the expansion board', () => {
  it('sends the bytes that were typed', async () => {
    const { ctx, request } = makeCtx();
    render(<ExpansionBoardPanel ctx={ctx} />);
    fireEvent.click(screen.getAllByRole('button', { name: 'Send' })[0]);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect((request.mock.calls[0] as unknown[])[1]).toEqual([3, 1, 2, 3]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each(['G1', '1FF', '01 zz 03', '0x10', '-1', '1_0'])('refuses "%s" with a message and sends nothing', (text) => {
    const { ctx, request } = makeCtx();
    render(<ExpansionBoardPanel ctx={ctx} />);
    typeAndSend(text);
    expect(request).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toBe('Every data byte must be 1 or 2 hexadecimal digits.');
  });

  it('clears the message when the next send is valid', async () => {
    const { ctx, request } = makeCtx();
    render(<ExpansionBoardPanel ctx={ctx} />);
    typeAndSend('G1');
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.change(screen.getByDisplayValue('G1'), { target: { value: 'FF 00' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Send' })[0]);
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
