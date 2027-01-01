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
  await page.goto('/en/login');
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
  // Pad one is visible even when no key is active; controls are not a history
  // sequence and the same SVG stays mounted when its buttons are released.
  await expect(pads).toHaveCount(1);
  const firstPad = page.locator('nesbox-gamepad-display[data-player="1"]');
  const firstImage = firstPad.locator('dy-use');
  await expect(firstImage).not.toHaveClass(/\bup\b/);
  await expect(firstImage).not.toHaveClass(/\ba\b/);

  await page.keyboard.down('w');
  await page.keyboard.down('k');
  await page.keyboard.down('2');
  await expect(pads).toHaveCount(2);
  const secondImage = page.locator('nesbox-gamepad-display[data-player="2"] dy-use');
  await expect(firstImage).toHaveClass(/\bup\b/);
  await expect(firstImage).toHaveClass(/\ba\b/);
  await expect(secondImage).toHaveClass(/\ba\b/);
  await expect
    .poll(() => firstImage.locator('[part=a]').evaluate((el) => getComputedStyle(el).fill))
    .toBe('rgb(255, 246, 188)');
  await firstPad.evaluate((el) => el.setAttribute('data-pad-instance', 'stable'));

  await page.keyboard.up('k');
  await expect(firstImage).not.toHaveClass(/\ba\b/, { timeout: 1000 });
  await expect(firstImage).toHaveClass(/\bup\b/);
  await expect(secondImage).toHaveClass(/\ba\b/);
  await expect
    .poll(() => firstImage.locator('[part=a]').evaluate((el) => getComputedStyle(el).fill))
    .toBe('rgb(255, 100, 100)');
  await page.keyboard.up('w');
  await page.keyboard.up('2');
  await expect(firstImage).not.toHaveClass(/\bup\b/, { timeout: 1000 });
  await expect(secondImage).not.toHaveClass(/\ba\b/, { timeout: 1000 });
  await expect(pads).toHaveCount(2);
  await expect(firstPad).toHaveAttribute('data-pad-instance', 'stable');

  await page.keyboard.down('i');
  await expect(firstImage).toHaveClass(/\bturbo-a\b/);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(firstImage).not.toHaveClass(/\bturbo-a\b/);
  await page.keyboard.up('i');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  // Same-page navigation keeps the app layout alive but disposes the local game.
  await page.evaluate(() => history.pushState({}, '', '/login'));
  await expect(pads).toHaveCount(0);
  await expect(capture).toHaveCount(1);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('x');
  await expect(keys).toHaveText(['X']);
  await page.keyboard.up('x');
});
