// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { CAN_ID_EXPANSION_SPI_REQ } from '../../lib/canIds';
import { ExpansionBoardPanel } from './GlobalPanels';
import type { ToolCtx } from './ToolPanels';

// An instance with no texts: every label shows the English default written in the panel.
i18n.use(initReactI18next).init({ lng: 'en', resources: {}, interpolation: { escapeValue: false } });

afterEach(cleanup);

function draw() {
  const request = vi.fn(async (_id: number, _data: number[]) => null);
  render(<ExpansionBoardPanel ctx={{ request, isConnected: true } as unknown as ToolCtx} />);
  const send = (text: string) => {
    fireEvent.change(screen.getByRole('textbox'), { target: { value: text } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  };
  return { request, send };
}

describe('the SPI passthrough of the expansion board', () => {
  it('refuses more than seven bytes with a message and sends nothing', () => {
    const { request, send } = draw();
    send('01 02 03 04 05 06 07 08');
    expect(screen.getByRole('alert').textContent).toBe('An SPI transfer carries at most 7 bytes. Nothing was sent.');
    expect(request).not.toHaveBeenCalled();
  });

  it('sends seven bytes as typed and takes the message away', async () => {
    const { request, send } = draw();
    send('01 02 03 04 05 06 07 08');
    send('01 02 03 04 05 06 07');
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));
    expect(request.mock.calls[0].slice(0, 2)).toEqual([CAN_ID_EXPANSION_SPI_REQ, [7, 1, 2, 3, 4, 5, 6, 7]]);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
