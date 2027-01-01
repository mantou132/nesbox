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
    const source = `
      const frame = new Uint8ClampedArray(64 * 64 * 4).fill(255);
      nesbox.init({
        width: 64, height: 64,
        getVideoFrame: () => frame,
        getAudioFrame: () => new Float32Array(735),
        getState: () => ({}), setState() {}
      });
    `;
    const file = new File([source], 'input-probe.js', { type: 'text/javascript' });
    dropArea.dispatchEvent(new CustomEvent('change', { detail: [file] }));
  });
  await expect(page).toHaveURL(/\/emulator$/);
  await expect(page.locator('nesbox-canvas')).toHaveAttribute('width', '64');
  await expect(capture).toHaveCount(1);
  await expect(capture).toHaveAttribute('pointer-disabled', '');

  await page.keyboard.down('w');
  await page.keyboard.down('k');
  await page.keyboard.down('2');
  await expect(pressed).toHaveText(['P1 ↑', 'P1 A', 'P2 A']);
  await page.keyboard.up('k');
  await expect(pressed).toHaveText(['P1 ↑', 'P2 A']);
  await expect(capture.locator('kbd').filter({ hasText: /^P1 A$/ })).toBeVisible();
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
