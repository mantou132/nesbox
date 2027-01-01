import { expect, test } from '@playwright/test';

test('shows game buttons in screencast mode, then restores keyboard capture outside the game', async ({ page }) => {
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
  const pressed = capture.locator('kbd[data-pressed]');
  await expect(capture).toHaveCount(1);
  await expect(capture).not.toHaveAttribute('pointer-disabled');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('x');
  await expect(pressed).toHaveText(['X']);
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
  await expect(capture).toHaveCount(1);
  await expect(capture).toHaveAttribute('pointer-disabled', '');
  await expect(capture).toHaveJSProperty('releaseDelay', 2000);

  await page.keyboard.down('w');
  await page.keyboard.down('k');
  await page.keyboard.down('2');
  await expect(pressed).toHaveText(['P1 ↑', 'P1 A', 'P2 A']);
  // Observe the browser's own clock, rather than measuring around separate
  // Playwright commands, which can be slow while the emulator is rendering.
  await capture.evaluate((element) => {
    const root = element.shadowRoot!;
    let releasedAt = 0;
    const observer = new MutationObserver(() => {
      const key = Array.from(root.querySelectorAll('kbd')).find((kbd) => kbd.textContent === 'P1 A');
      if (key && !key.hasAttribute('data-pressed') && !releasedAt) releasedAt = performance.now();
      if (!key && releasedAt) {
        element.setAttribute('data-observed-linger', String(performance.now() - releasedAt));
        observer.disconnect();
      }
    });
    observer.observe(root, { attributes: true, childList: true, subtree: true });
  });
  await page.keyboard.up('k');
  await expect(pressed).toHaveText(['P1 ↑', 'P2 A']);
  await expect.poll(async () => Number(await capture.getAttribute('data-observed-linger'))).toBeGreaterThan(1800);
  await page.keyboard.up('w');
  await page.keyboard.up('2');
  await expect(pressed).toHaveCount(0);

  await page.keyboard.down('i');
  await expect(pressed).toHaveText(['P1 Turbo A']);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(pressed).toHaveCount(0);
  await page.keyboard.up('i');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  // Same-page navigation keeps the app layout alive but disposes the local game.
  await page.evaluate(() => history.pushState({}, '', '/login'));
  await expect(capture).not.toHaveAttribute('pointer-disabled');
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.down('x');
  await expect(pressed).toHaveText(['X']);
  await page.keyboard.up('x');
});
