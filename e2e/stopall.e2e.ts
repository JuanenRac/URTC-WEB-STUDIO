// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { expect, test, type Page } from '@playwright/test';
import { installFakeBoard } from './support/fakeBoard';
import { connectBoard, openTab } from './support/studio';

// STOP ALL against a board that carries a drill (tool 5), in a real browser: a repeated command really stops, and an adapter that
// refuses the frames is said on screen instead of being taken as done.

const sent = (page: Page) => page.evaluate(() => (window as unknown as { __sent: string[] }).__sent.filter((line) => line.startsWith('t')));

async function runTheDrill(page: Page): Promise<string> {
  await installFakeBoard(page, { toolId: 5 });
  await page.goto('/');
  await connectBoard(page);
  await openTab(page, 'tester');
  const before = (await sent(page)).length;
  // the box is ticked only once the question is answered
  await page.getByRole('checkbox', { name: /Active/ }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('checkbox', { name: /Active/ })).toBeChecked();
  await expect.poll(async () => (await sent(page)).length, { timeout: 5_000 }).toBeGreaterThan(before + 3);
  const lines = await sent(page);
  return lines[lines.length - 1].slice(0, 4); // 't' and the identifier of the repeated command
}

test.describe('STOP ALL', () => {
  test('ends a repeated command: nothing more is sent and Active is unchecked', async ({ page }) => {
    const command = await runTheDrill(page);
    await page.getByRole('button', { name: /STOP ALL/ }).click();
    await expect(page.getByRole('checkbox', { name: /Active/ })).not.toBeChecked();
    const count = async () => (await sent(page)).filter((line) => line.startsWith(command)).length;
    const after = await count();
    await page.waitForTimeout(1_500);
    expect(await count()).toBe(after);
    const last = (await sent(page)).filter((line) => line.startsWith(command)).pop()!;
    expect(last.slice(5)).toMatch(/^0+$/); // the last thing the board heard is "off"
    await expect(page.getByTestId('stop-all-failed')).toHaveCount(0);
  });

  test('says so when the adapter refuses the frame that switches off', async ({ page }) => {
    await runTheDrill(page);
    await page.evaluate(() => { (window as unknown as { __refuse: boolean }).__refuse = true; });
    await page.getByRole('button', { name: /STOP ALL/ }).click();
    await expect(page.getByTestId('stop-all-failed')).toBeVisible();
  });
});
