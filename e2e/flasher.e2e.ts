// Copyright (C) 2026 JuanenRac (Electro Hobby 3D) <electrohobby3d@gmail.com>
import { expect, test, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { FLASH_PAGE_SIZE, HARDWARE_ID_MAIN } from '../src/lib/generated/urtcCanIds';
import { installFakeBoard } from './support/fakeBoard';
import { connectBoard, openTab } from './support/studio';

// Flasher Studio against the modelled bootloader of the main board (e2e/support/bootloaderModel.ts): the whole CAN-OTA conversation of the
// page - enter the bootloader, START_UPDATE, the signature record (or the HMAC of the earlier generation), the pages with their
// acknowledgements, END_UPDATE - in a real browser. The board rebuilds the image and refuses one that is not the chosen one.

function image(size: number): Buffer {
  // every position has its own value, so that a page sent twice or out of place shows
  const data = Buffer.from(Array.from({ length: size }, (_, i) => (i * 31 + (i >> 8) * 7 + 1) & 0xff));
  data.writeUInt32LE(0x20002000, 0); // stack pointer in SRAM
  data.writeUInt32LE(0x08008101, 4); // reset handler inside the application slot
  return data;
}

const hmacOfTheTestImage = createHash('sha256').update('signature of the test image').digest();
const record = Array.from({ length: 76 }, (_, i) => (0x90 ^ i) & 0xff);

function files(bin: Buffer, version = '9.9.9', hardwareId: number = HARDWARE_ID_MAIN, signed?: number[]) {
  const name = `URTC_MAIN_FIRMWARE_v${version}.bin`;
  const manifest = {
    version,
    sha256: createHash('sha256').update(bin).digest('hex'),
    ...(signed ? {} : { hmac_sha256: hmacOfTheTestImage.toString('hex') }),
    component: 'main_application',
    hardware_id: `0x${hardwareId.toString(16).toUpperCase().padStart(8, '0')}`,
    signing_key_kind: 'development',
  };
  return [
    { name, mimeType: 'application/octet-stream', buffer: bin },
    { name: `${name}.manifest.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(manifest)) },
    ...(signed ? [{ name: `${name}.imgsig`, mimeType: 'text/plain', buffer: Buffer.from(Buffer.from(signed).toString('hex') + '\n') }] : []),
  ];
}

async function openFlasherWith(page: Page, bin: Buffer, version?: string, hardwareId?: number, signed?: number[]) {
  page.on('dialog', (dialog) => { void dialog.accept(); }); // the page asks window.confirm before it flashes
  await page.goto('/');
  await connectBoard(page);
  await openTab(page, 'flasher');
  await page.locator('input[type="file"][accept=".bin,.json,.imgsig,.downgrade"]').setInputFiles(files(bin, version, hardwareId, signed));
}

const start = (page: Page) => page.getByRole('button', { name: /START CAN-OTA UPDATE \(main/ }).click();

test.describe('Flasher Studio', () => {
  test('updates the main board through the modelled bootloader', async ({ page }) => {
    await installFakeBoard(page, { bootloader: true, expect: { hmac: hmacOfTheTestImage } });
    await openFlasherWith(page, image(2 * FLASH_PAGE_SIZE + 100));
    await expect(page.getByText('Manifest selected: URTC_MAIN_FIRMWARE_v9.9.9.bin.manifest.json')).toBeVisible();
    await start(page);
    await expect(page.getByText('Update SUCCESS.')).toBeVisible({ timeout: 45_000 });
  });

  test('updates with the signature record of the image', async ({ page }) => {
    await installFakeBoard(page, { bootloader: true, expect: { record } });
    await openFlasherWith(page, image(2 * FLASH_PAGE_SIZE + 100), undefined, undefined, record);
    await start(page);
    await expect(page.getByText('Update SUCCESS.')).toBeVisible({ timeout: 45_000 });
  });

  test('is refused by the board when the record was altered', async ({ page }) => {
    await installFakeBoard(page, { bootloader: true, expect: { record } });
    const altered = record.map((b, i) => (i === 40 ? b ^ 1 : b));
    await openFlasherWith(page, image(FLASH_PAGE_SIZE + 8), undefined, undefined, altered);
    await start(page);
    await expect(page.getByText(/Update verification FAILED/)).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText('Update SUCCESS.')).toHaveCount(0);
  });

  test('does not call a lost final status a success when the board still runs the previous version', async ({ page }) => {
    test.setTimeout(150_000); // the page waits its whole 60 s for the status
    await installFakeBoard(page, { bootloader: true, expect: { record: record.map((b) => b ^ 0xff), loseFinalStatus: true } });
    await openFlasherWith(page, image(FLASH_PAGE_SIZE + 8), undefined, undefined, record);
    await start(page);
    await expect(page.getByText(/the update was not installed/).first()).toBeVisible({ timeout: 100_000 });
    await expect(page.getByText(/likely succeeded/)).toHaveCount(0);
  });

  test('says why when the bootloader refuses the image at the end', async ({ page }) => {
    await installFakeBoard(page, { bootloader: true, finalStatus: 0x05 });
    await openFlasherWith(page, image(FLASH_PAGE_SIZE + 8));
    await start(page);
    await expect(page.getByText(/Update verification FAILED/)).toBeVisible({ timeout: 45_000 });
  });

  test('refuses an image that is not an application of this board before sending anything', async ({ page }) => {
    await installFakeBoard(page, { bootloader: true });
    const bad = image(2048);
    bad.writeUInt32LE(0x00000000, 0); // no stack pointer
    await openFlasherWith(page, bad);
    await start(page);
    await expect(page.getByText(/not a valid initial stack pointer/)).toBeVisible();
    await expect(page.getByText('Update SUCCESS.')).toHaveCount(0);
  });

  test('refuses a manifest of the other board', async ({ page }) => {
    await installFakeBoard(page, { bootloader: true });
    await openFlasherWith(page, image(2048), '9.9.9', 0x12345678);
    await start(page);
    await expect(page.getByText('Update SUCCESS.')).toHaveCount(0);
    await expect(page.getByText(/it declares 0x12345678/)).toBeVisible();
  });
});
