import { expect, test } from '@playwright/test';

const releases = 'https://api.github.com/repos/mantou132/nesbox/releases*';
const repo = 'https://github.com/mantou132/nesbox/releases';

test('keeps a guide section when switching languages and refreshing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/zh-CN');
  await expect(page.locator('main a[href="/games"]').first()).toBeVisible();
  await expect(page.locator('main a[href="/zh-CN/download"]').first()).toBeVisible();
  await page.locator('a[href="/zh-CN/docs#join"]').click();
  await expect(page.locator('#join')).toBeVisible();
  await page.locator('nav select').selectOption('en');
  await expect(page).toHaveURL('/en/docs#join');
  await page.reload();
  await expect(page).toHaveURL('/en/docs#join');
  await expect(page.locator('#join')).toHaveText('How to join a room');
});

for (const [platform, architecture, expected] of [
  ['Windows', 'x86', 'msi'],
  ['macOS', 'x86', 'dmg'],
  ['Android', 'arm', 'apk'],
  ['macOS', 'arm', ''],
  ['Unknown', 'x86', ''],
]) {
  test(`checks installers for ${platform} ${architecture}-64`, async ({ page }) => {
    const assets = ['app_x64.msi', 'app_x64.dmg', 'app_arm64.apk', 'app_x64.msi.zip', 'app.tar.gz.sig'].map((name) => ({
      name,
      browser_download_url: `${repo}/download/v2/${name}`,
    }));
    await page.route(releases, (route) =>
      route.fulfill({
        json: [
          { tag_name: 'v3', assets: [] },
          { tag_name: 'v2', assets },
        ],
      }),
    );
    await page.addInitScript(
      ({ platform, architecture }) => {
        Object.defineProperty(navigator, 'userAgentData', {
          value: { platform, getHighEntropyValues: async () => ({ architecture, bitness: '64' }) },
        });
      },
      { platform, architecture },
    );
    await page.goto('/en/download');
    await expect(page.locator('a[href*="/releases/download/"]')).toHaveCount(3);
    const recommended = page.locator('strong').filter({ hasText: 'Recommended' });
    if (expected) {
      await expect(recommended.locator('..').locator(`a[href$=".${expected}"]`)).toBeVisible();
    } else {
      await expect(recommended).toHaveCount(0);
    }
  });
}

test('keeps browser and release links on request failure', async ({ page }) => {
  await page.route(releases, (route) => route.fulfill({ status: 503 }));
  await page.goto('/en/download');
  await expect(page.getByText('Installers unavailable', { exact: false })).toBeVisible();
  await expect(page.locator(`a[href="${repo}"]`).first()).toBeVisible();
  await expect(page.locator('a[href="/games"]').first()).toBeVisible();
});
