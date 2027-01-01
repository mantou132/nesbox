import { expect, type Page } from '@playwright/test';

import { guardLocalGuest, openAuth, register, signIn, test } from './player';

test('opens login and registration separately without navigating', async ({ page }) => {
  await guardLocalGuest(page);
  await page.goto('/games', { waitUntil: 'domcontentloaded' });
  await openAuth(page, 'login');
  await expect(page.getByTestId('submit')).toContainText(/Login|登录|登錄|登入|ログイン/);
  await expect(page).toHaveURL(/\/games$/);
  await page.getByTestId('auth-close').click();
  await expect(page.getByTestId('auth-dialog')).toBeHidden();
  await openAuth(page, 'register');
  await expect(page.getByTestId('submit')).toContainText(/Create account|创建账号|建立帳號|アカウントを作成/);
  await expect(page).toHaveURL(/\/games$/);
});

test('registers, logs out and signs back in', async ({ page }) => {
  const player = await register(page);
  const avatar = page.locator('m-nav m-avatar');
  const logout = page.locator('dy-contextmenu [role=option]').filter({ hasText: player.username });
  await avatar.click();
  await logout.click();
  await expect(page).toHaveURL(/\/games$/);
  await signIn(page, player);
  await avatar.click();
  await expect(logout).toBeVisible();
});

test('adds and removes a favorite', async ({ player }) => {
  const game = player.locator('m-game-item:visible').first();
  await game.getByTestId('favorite').click();
  await expect(game).toHaveAttribute('favorited');
  await game.getByTestId('favorite').click();
  await expect(game).not.toHaveAttribute('favorited');
});

test('finds a game by title', async ({ player }) => {
  const title = await player.locator('m-game-item .title').first().innerText();
  await player.getByTestId('search').click();
  await player.locator('m-search input').fill(title);
  await expect(player.locator('m-search [role=option]').filter({ hasText: title }).first()).toBeVisible();
});

test('searches help with the ? command', async ({ player }) => {
  await player.getByTestId('search').click();
  const input = player.locator('m-search input');
  await input.fill('?');
  await expect(input).toHaveValue('');
  await input.fill('ping');
  await expect(player.locator('m-search dy-alert').first()).toBeVisible();
});

async function settings(page: Page) {
  await page.locator('m-nav m-avatar').click();
  await page.locator('dy-contextmenu [role=option]').filter({ hasText: 'Settings' }).click();
  await expect(page.locator('nesbox-gamepad')).toHaveCount(2);
}

test('persists a joypad binding and hint volume after reload', async ({ player }) => {
  await settings(player);
  const up = player.locator('nesbox-gamepad .up').first();
  const sound = player.locator('m-settings [role=tab]').filter({ hasText: 'Sound' });
  const volume = player.locator('m-sound-settings dy-slider').first();
  const saved = () => player.waitForResponse('**/graphql?operationName=updateAccount');
  await Promise.all([saved(), up.press('z')]);
  await sound.click();
  await expect(volume).toHaveJSProperty('value', 10);
  const mark = volume.locator('.mark');
  await mark.hover();
  await player.mouse.down();
  const rect = await mark.boundingBox();
  await player.mouse.move(rect!.x + 55, rect!.y + 5, { steps: 6 });
  await Promise.all([saved(), player.mouse.up()]);
  const value = await volume.evaluate((el) => (el as HTMLElement & { value: number }).value);
  expect(value).toBeGreaterThan(10);
  await player.locator('dy-modal tap-button').filter({ hasText: 'Close' }).click();
  await expect(player.locator('m-settings')).not.toBeVisible();
  await player.reload({ waitUntil: 'domcontentloaded' });
  await settings(player);
  await expect(up).toHaveJSProperty('value', ['z']);
  await sound.click();
  await expect(volume).toHaveJSProperty('value', value);
});
