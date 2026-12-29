import { test as base, expect, type Page } from '@playwright/test';

const account = () => ({
  username: `test-${crypto.randomUUID().slice(0, 10)}`,
  password: crypto.randomUUID(),
});

export async function signIn(page: Page, player: ReturnType<typeof account>) {
  await page.locator('input[name=username]').fill(player.username);
  await page.locator('input[name=password]').fill(player.password);
  await page.getByTestId('submit').click();
  await expect(page).toHaveURL(/\/games$/);
  await expect(page.locator('m-nav m-avatar')).toBeVisible();
}

export async function register(page: Page) {
  const player = account();
  // A local dev server may point at the production API.
  await page.route('**/guestgraphql*', async (route) => {
    const url = new URL(route.request().url());
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      await route.abort();
      throw new Error('Set API_BASE to a local server before registering test users');
    }
    await route.continue();
  });
  await page.goto('/register', { waitUntil: 'domcontentloaded' });
  await signIn(page, player);
  return player;
}

export const test = base.extend<{ player: Page }>({
  player: async ({ page }, use) => {
    await register(page);
    await use(page);
  },
});

export async function confirmUsername(page: Page, username: string) {
  await page.locator('dy-modal input').fill(username);
  await page.locator('dy-modal tap-button').last().click();
}
