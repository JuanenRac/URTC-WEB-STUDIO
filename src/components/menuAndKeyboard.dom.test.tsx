// =============================================================================
// URTC Web Studio - src/components/menuAndKeyboard.dom.test.tsx
// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
// GPL-3.0-or-later - see LICENSE
//
// The menu of a narrow screen, the tab that is open, and the controls a keyboard must reach.
// =============================================================================
// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { confirmController } from '../lib/confirmController';
import type { HardwareState } from '../types';
import { ConfirmDialog } from './ConfirmDialog';
import { Sidebar } from './Sidebar';
import { ToolCatalog } from './ToolCatalog';

i18n.use(initReactI18next).init({ lng: 'en', resources: {}, interpolation: { escapeValue: false } });
afterEach(() => { cleanup(); confirmController.answer(false); });

describe('the menu', () => {
  it('is there on a narrow screen, names every tab and marks the open one', () => {
    const open = vi.fn();
    const { container } = render(<Sidebar activeTab="can" setActiveTab={open} />);
    expect(container.querySelector('aside')!.className.split(' ')).not.toContain('hidden');
    const tabs = screen.getAllByRole('button');
    expect(tabs).toHaveLength(7);
    for (const tab of tabs) expect(tab.getAttribute('aria-label')).toBeTruthy();
    expect(tabs.filter((tab) => tab.getAttribute('aria-current') === 'page').map((tab) => tab.getAttribute('aria-label'))).toEqual(['CAN Bus Protocol Analyzer']);
    fireEvent.click(screen.getByRole('button', { name: 'Thermal IR Inspection' }));
    expect(open).toHaveBeenCalledWith('thermal');
  });
});

describe('the keyboard', () => {
  it('selects a tool card with Enter and with the space bar', () => {
    const select = vi.fn();
    render(<ToolCatalog selectedToolId={0} onSelectTool={select} setpoint={320} onSetpointChange={() => undefined} liveReading={25}
      hardwareState={{} as HardwareState} onSaveToFram={() => undefined} firmwareVersion="0.1.0" />);
    const cards = screen.getAllByRole('button').filter((b) => b.getAttribute('tabindex') === '0');
    expect(cards.length).toBeGreaterThan(5);
    fireEvent.keyDown(cards[1], { key: 'Enter' });
    fireEvent.keyDown(cards[2], { key: ' ' });
    fireEvent.keyDown(cards[3], { key: 'a' });
    expect(select.mock.calls.map((c) => c[0])).toEqual([1, 2]);
  });

  it('keeps the focus inside a confirmation', async () => {
    render(<><button>behind</button><ConfirmDialog /></>);
    await act(async () => { void confirmController.ask({ title: 'T', message: 'M', confirmLabel: 'Yes', cancelLabel: 'No', risk: 'danger' }); });
    const no = screen.getByRole('button', { name: 'No' });
    const yes = screen.getByRole('button', { name: 'Yes' });
    expect(document.activeElement).toBe(no);
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(yes);
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(document.activeElement).toBe(no);
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(yes);
  });
});
