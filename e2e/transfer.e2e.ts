// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { expect, test } from '@playwright/test';
import { installFakeBoard } from './support/fakeBoard';
import { connectBoard, openTab } from './support/studio';

// What a change of board, a running transfer and a part of the page that cannot be drawn do to the built Studio.

const disconnect = { name: /USB-CAN Adapter/ };

test.describe('the board on the other end', () => {
  test('is forgotten on disconnect: its version is not shown for the next one', async ({ page }) => {
    await installFakeBoard(page);
    await page.goto('/');
    await connectBoard(page);
    await openTab(page, 'flasher');
    await page.getByRole('button', { name: 'Query Version' }).click();
    await expect(page.getByText('0x55525443')).toBeVisible();
    await page.getByRole('button', disconnect).click();
    await expect(page.getByRole('button', { name: 'Connect Hardware' })).toBeVisible();
    await expect(page.getByText('0x55525443')).toHaveCount(0);
  });

  test('is asked about before a running transfer is cut off by a disconnect', async ({ page }) => {
    // this board never answers the size of the readback: the transfer stays running for a few seconds
    await installFakeBoard(page);
    const asked: string[] = [];
    let accept = false;
    page.on('dialog', (dialog) => { asked.push(dialog.message()); void (accept ? dialog.accept() : dialog.dismiss()); });
    await page.goto('/');
    await connectBoard(page);
    await openTab(page, 'flasher');
    await page.getByRole('button', { name: /Backup Firmware/ }).click();
    await page.getByRole('button', disconnect).click();
    expect(asked.join(' ')).toMatch(/firmware transfer is running/i);
    await expect(page.getByRole('button', disconnect)).toBeVisible();
    accept = true;
    await page.getByRole('button', disconnect).click();
    await expect(page.getByRole('button', { name: 'Connect Hardware' })).toBeVisible();
  });
});

test.describe('a tab that cannot be drawn', () => {
  test.use({ serviceWorkers: 'block' });

  test('leaves the header and STOP ALL in place', async ({ page }) => {
    await installFakeBoard(page);
    await page.goto('/');
    await connectBoard(page);
    await page.route('**/assets/FlasherStudio-*.js', (route) => route.abort());
    await openTab(page, 'flasher');
    await expect(page.getByTestId('error-tab')).toBeVisible();
    await expect(page.getByRole('button', { name: /STOP ALL/ })).toBeVisible();
    await openTab(page, 'control');
    await expect(page.getByTestId('error-tab')).toHaveCount(0);
  });
});
