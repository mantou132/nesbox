import { expect, test } from '@playwright/test';

const releases = 'https://api.github.com/repos/mantou132/nesbox/releases*';
const repo = 'https://github.com/mantou132/nesbox/releases';

test('links to games by player count and preserves the page language', async ({ page }) => {
  await page.goto('/en');
  await page.locator('main dy-link[href="/platforms"]').click();
  await expect(page).toHaveURL('/en/platforms');
  const url = 'https://nesbox.xianqiao.wang/en/platforms';
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', url);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', url);
  await expect(page.locator('main dy-link[href="/game/51"]')).toContainText('Battle City');
  for (const count of [1, 2, 4]) {
    await expect(page.locator(`main dy-link[href="/games?game_player=${count}"]`)).toBeVisible();
  }
  await page.locator('dy-link[href="/docs#first"]').click();
  await expect(page).toHaveURL('/en/docs#first');
});

test('closes the phone menu and resets scrolling between website pages', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/en');
  await page.locator('nav summary').click();
  await page.locator('nav details dy-link[href="/docs"]').click();
  await expect(page).toHaveURL('/en/docs');
  await expect(page.locator('nav details')).toHaveJSProperty('open', false);
  await page.locator('main dy-link[href="#faq"]').click();
  await expect(page.locator('#faq')).toBeInViewport();
  await page.locator('footer dy-link[href="/privacy"]').click();
  await expect(page).toHaveURL('/en/privacy');
  await expect(page.locator('nav')).toBeInViewport();
});

test('keeps a guide section when switching languages and refreshing', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/zh-CN');
  await expect(page.locator('main dy-link[href="/games"]').first()).toBeVisible();
  await expect(page.locator('main dy-link[href="/download"]').first()).toBeVisible();
  await page.locator('dy-link[href="/docs#join"]').click();
  await expect(page.locator('#join')).toBeInViewport();
  await page.locator('nav dy-select').click();
  await page.getByText('English', { exact: true }).last().click();
  await expect(page).toHaveURL('/en/docs#join');
  await page.reload();
  await expect(page).toHaveURL('/en/docs#join');
  await expect(page.locator('#join')).toHaveText('How to join a room');
  await expect(page.locator('#join')).toBeInViewport();
});

for (const [platform, architecture, expected] of [
  ['Windows', 'x86', 'msi'],
  ['macOS', 'x86', 'dmg'],
  ['Android', 'arm', ''],
  ['Android TV', 'arm', 'apk'],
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
        Object.defineProperty(navigator, 'userAgent', { value: platform });
        Object.defineProperty(navigator, 'userAgentData', {
          value: {
            platform: platform === 'Android TV' ? 'Android' : platform,
            getHighEntropyValues: async () => ({ architecture, bitness: '64' }),
          },
        });
      },
      { platform, architecture },
    );
    await page.goto('/en/download');
    await expect(page.locator('dy-link[href*="/releases/download/"]')).toHaveCount(3);
    const recommended = page.locator('strong').filter({ hasText: 'Recommended' });
    if (expected) {
      await expect(recommended.locator('..').locator(`dy-link[href$=".${expected}"]`)).toBeVisible();
    } else {
      await expect(recommended).toHaveCount(0);
    }
  });
}

test('keeps browser and release links on request failure', async ({ page }) => {
  await page.route(releases, (route) => route.fulfill({ status: 503 }));
  await page.goto('/en/download');
  await expect(page.getByText('Installers unavailable', { exact: false })).toBeVisible();
  await expect(page.locator(`dy-link[href="${repo}"]`).first()).toBeVisible();
  await expect(page.locator('dy-link[href="/games"]').first()).toBeVisible();
});

test('prefers stable installers and hides superseded builds', async ({ page }) => {
  const releasesForWindows = ['v3', 'v2', 'v1'].map((tag) => ({
    tag_name: tag,
    prerelease: tag === 'v3',
    assets: [{ name: 'app_x64.msi', browser_download_url: `${repo}/download/${tag}/app_x64.msi` }],
  }));
  await page.route(releases, (route) => route.fulfill({ json: releasesForWindows }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'userAgentData', { value: undefined });
    Object.defineProperty(navigator, 'userAgent', { value: 'Windows NT 10.0; Win64; x64' });
  });
  await page.goto('/en/download');
  await expect(page.locator('dy-link[href*="/releases/download/"]')).toHaveCount(2);
  await expect(page.locator('.row').filter({ hasText: 'Recommended' })).toContainText('v2');
});
