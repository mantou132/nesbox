import { expect, test } from '@playwright/test';

test('shows live gamepad state only in game routes, then restores the keyboard sequence', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('configure_v6', JSON.stringify({ screencastMode: true }));
  });
  await page.route('**/guestgraphql*', (route) =>
    route.fulfill({
      json: { data: { games: [], topGames: [] } },
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
    }),
  );
  await page.goto('/en/games');
  const capture = page.locator('dy-input-capture');
  const keys = capture.locator('kbd');
  await expect(capture).toHaveCount(1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('x');
  await expect(keys).toHaveText(['X']);
  await page.keyboard.up('x');

  // Open a self-contained original game probe using the real app's file-drop
  // entry point. No commercial ROM, server account, or online room is needed.
  await page.locator('dy-drop-area').evaluate((dropArea) => {
    // A tiny iNES/NROM program that loops without copyrighted game content.
    // The reset, NMI and IRQ vectors all point to the same infinite loop.
    const rom = new Uint8Array(16 + 0x4000 + 0x2000);
    rom.set([0x4e, 0x45, 0x53, 0x1a, 1, 1]);
    rom.set([0x4c, 0x00, 0x80], 16); // JMP $8000
    rom.set([0x00, 0x80, 0x00, 0x80, 0x00, 0x80], 16 + 0x3ffa);
    const file = new File([rom], 'input-probe.nes', { type: 'application/octet-stream' });
    dropArea.dispatchEvent(new CustomEvent('change', { detail: [file] }));
  });
  await expect(page).toHaveURL(/\/emulator$/);
  await expect(page.locator('nesbox-canvas')).toHaveAttribute('width', '256');
  await expect(capture).toHaveCount(0);
  const pads = page.locator('nesbox-gamepad-display');
  // Only P1 has a fixed schematic, even when P2 is pressing A.
  await expect(pads).toHaveCount(1);
  const pad = pads.first();
  const up = pad.locator('[data-button=up]');
  const a = pad.locator('[data-button=a]');
  const turboA = pad.locator('[data-button=turbo-a]');
  await expect(a).not.toHaveAttribute('data-pressed', '');
  await page.keyboard.down('2');
  await expect(pads).toHaveCount(1);
  await expect(a).not.toHaveAttribute('data-pressed', '');

  await page.keyboard.down('w');
  await page.keyboard.down('k');
  await expect(up).toHaveAttribute('data-pressed', '');
  await expect(a).toHaveAttribute('data-pressed', '');
  await expect(a).toHaveCSS('background-color', 'rgb(255, 212, 102)');
  await pad.evaluate((el) => el.setAttribute('data-pad-instance', 'stable'));

  await page.keyboard.up('k');
  await expect(a).not.toHaveAttribute('data-pressed', '', { timeout: 1000 });
  await expect(up).toHaveAttribute('data-pressed', '');
  await expect(a).toHaveCSS('background-color', 'rgb(173, 65, 62)');
  await page.keyboard.up('w');
  await page.keyboard.up('2');
  await expect(up).not.toHaveAttribute('data-pressed', '', { timeout: 1000 });
  await expect(pads).toHaveCount(1);
  await expect(pad).toHaveAttribute('data-pad-instance', 'stable');
  const box = (await pad.boundingBox())!;
  const viewport = page.viewportSize()!;
  expect(box.width).toBeLessThan(190);
  expect(viewport.width - box.x - box.width).toBeLessThanOrEqual(20);
  expect(viewport.height - box.y - box.height).toBeGreaterThan(48);

  await page.keyboard.down('i');
  await expect(turboA).toHaveAttribute('data-pressed', '');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(turboA).not.toHaveAttribute('data-pressed', '');
  await page.keyboard.up('i');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  // Same-page navigation keeps the app layout alive but disposes the local game.
  await page.evaluate(() => history.pushState({}, '', '/games'));
  await expect(pads).toHaveCount(0);
  await expect(capture).toHaveCount(1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('x');
  await expect(keys).toHaveText(['X']);
  await page.keyboard.up('x');
});
