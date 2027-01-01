import { expect, type Page, test } from '@playwright/test';

const room = { id: 42, gameId: 1, host: 10, private: false, createdAt: 0, updatedAt: 0 };
const account = { id: 11, username: 'invite-test', nickname: 'Invite Test', settings: '{"tourIndex":999}' };
const guestAccount = { ...account, username: 'guest_test', nickname: 'Guest-test' };
const token = `mock.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600, nickname: account.nickname, preferred_username: account.username })).toString('base64')}.mock`;
const guestToken = `mock.${Buffer.from(JSON.stringify({ guest: true, exp: Date.now() / 1000 + 30 * 86400, nickname: guestAccount.nickname, preferred_username: guestAccount.username })).toString('base64')}.mock`;
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function mockInvite(page: Page, failure?: 'unavailable' | 'unauthorized') {
  const joins: number[] = [];
  let guestSessions = 0;
  let playing: typeof room | undefined;
  await page.route('**/guestgraphql*', (route) => {
    const operation = new URL(route.request().url()).searchParams.get('operationName');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (operation === 'guestLogin') {
      guestSessions++;
      return route.fulfill({ json: { data: { guestLogin: { token: guestToken, user: guestAccount } } }, headers });
    }
    const data =
      operation === 'login' || operation === 'register'
        ? { [operation]: { token, user: account } }
        : { games: [], topGames: [], rooms: [], comments: [] };
    return route.fulfill({ json: { data }, headers });
  });
  await page.route('**/graphql*', async (route) => {
    const operation = new URL(route.request().url()).searchParams.get('operationName');
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (operation === 'enterPubRoom') {
      const { variables } = route.request().postDataJSON();
      joins.push(variables.input.roomId);
      if (failure === 'unavailable')
        return route.fulfill({ json: { errors: [{ message: 'Room unavailable' }] }, headers });
      if (failure === 'unauthorized' && joins.length === 1) return route.fulfill({ status: 401, headers });
      playing = room;
      return route.fulfill({ json: { data: { enterPubRoom: room } }, headers });
    }
    if (operation === 'renewGuest') {
      return route.fulfill({ json: { data: { renewGuest: guestToken } }, headers });
    }
    if (operation === 'upgradeGuest') {
      return route.fulfill({ json: { data: { upgradeGuest: { token, user: { ...account, playing } } } }, headers });
    }
    const isGuest = route.request().headers().authorization === `Bearer ${guestToken}`;
    const data = {
      account: { ...(isGuest ? guestAccount : account), playing },
      topGames: [],
      favorites: [],
      recentGames: [],
      friends: [],
      invites: [],
    };
    return route.fulfill({ json: { data }, headers });
  });
  // Don't contact a real room server. The application performs its normal
  // navigation after the mocked mutation completes.
  await page.routeWebSocket('**/subscriptions*', (ws) => {
    ws.onMessage((message) => {
      if (typeof message === 'string' && JSON.parse(message).type === 'connection_init') {
        ws.send(JSON.stringify({ type: 'connection_ack' }));
      }
    });
  });
  return { joins, guestSessions: () => guestSessions };
}

async function openAuth(page: Page, mode: 'login' | 'register') {
  await page.locator('m-nav m-avatar').click();
  const label =
    mode === 'register' ? /Create account|创建账号|建立帳號|アカウントを作成/ : /^(Login|登录|登錄|登入|ログイン)$/;
  await page.getByRole('option', { name: label }).click();
  await expect(page.getByTestId('auth-dialog')).toHaveAttribute('open');
}

async function submitAuth(page: Page) {
  await page.locator('input[name=username]').fill(account.username);
  await page.locator('input[name=password]').fill('fixture-password');
  await page.getByTestId('submit').click();
  await expect(page.getByTestId('auth-dialog')).toBeHidden();
}

test('a signed-out user joins a shared room immediately as a guest', async ({ page }) => {
  const { joins, guestSessions } = await mockInvite(page);
  await page.goto('/en/games?join_room=42&source=share', { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  expect(joins).toEqual([42]);
  expect(guestSessions()).toBe(1);
  await page.reload();
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  expect(guestSessions()).toBe(1);
});

test('guest invitation opens the account dialog without leaving the room', async ({ page }) => {
  const { joins } = await mockInvite(page);
  await page.goto('/en/games?join_room=42');
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  const url = page.url();
  await page.locator('p-room m-stage').click({ button: 'right' });
  await expect(page.getByRole('option', { name: /^(Share|分享|シェア)$/ })).toBeVisible();
  await page.getByRole('option', { name: /^(Invite|邀请|邀請|招待)$/ }).click();
  const modal = page.getByTestId('auth-dialog');
  await expect(modal).toBeVisible();
  await expect(modal.getByTestId('auth-title')).toHaveText(/^(Login|登录|登錄|登入|ログイン)$/);
  await expect(page).toHaveURL(url);
  expect(joins).toEqual([42]);
});

test('a guest upgrades in a room without navigation or joining again', async ({ page }) => {
  const { joins, guestSessions } = await mockInvite(page);
  await page.goto('/en/games?join_room=42');
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  const url = page.url();
  await openAuth(page, 'register');
  const modal = page.getByTestId('auth-dialog');
  await expect(modal.locator('.art')).toBeVisible();
  await expect
    .poll(async () => (await modal.getByRole('dialog').boundingBox())?.width)
    .toBeLessThan(page.viewportSize()!.width);
  expect(page.url()).toBe(url);
  await modal.getByTestId('auth-switch').click();
  await expect(modal.getByTestId('auth-title')).toHaveText(/^(Login|登录|登錄|登入|ログイン)$/);
  await modal.getByTestId('auth-switch').click();
  await expect(modal.getByTestId('auth-title')).toHaveText(/Create account|创建账号|建立帳號|アカウントを作成/);
  await expect(page).toHaveURL(url);
  await submitAuth(page);
  await expect(page).toHaveURL(url);
  await page.locator('m-nav m-avatar').click();
  await expect(page.locator('dy-contextmenu [role=option]').filter({ hasText: account.username })).toBeVisible();
  expect(joins).toEqual([42]);
  expect(guestSessions()).toBe(1);
});

test('a signed-in user joins the correct room from a shared link', async ({ page }) => {
  const { joins } = await mockInvite(page);
  await page.goto('/en/games');
  await openAuth(page, 'login');
  await submitAuth(page);
  await expect(page).toHaveURL(/\/games$/);
  await page.goto('/en/games?join_room=42&source=share');
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  expect(joins).toEqual([42]);
});

test('a failed room invitation is consumed once without removing other query parameters', async ({ page }) => {
  const { joins } = await mockInvite(page, 'unavailable');
  await page.goto('/en/games');
  await openAuth(page, 'login');
  await submitAuth(page);
  await expect(page).toHaveURL(/\/games$/);
  // Same mounted app layout, not just initial navigation.
  await page.evaluate(() => history.pushState({}, '', '/games?join_room=42&source=share'));
  await expect(page).toHaveURL(/\/games\?source=share$/);
  expect(joins).toEqual([42]);
});

test('an expired registered session joins a shared room as a guest', async ({ page }) => {
  const { joins, guestSessions } = await mockInvite(page, 'unauthorized');
  await page.goto('/en/games');
  await openAuth(page, 'login');
  await submitAuth(page);
  await page.goto('/en/games?join_room=42&source=share');
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  expect(joins).toEqual([42, 42]);
  expect(guestSessions()).toBe(2);
});

test('guest account dialog opens from the phone sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockInvite(page);
  await page.goto('/en/games');
  await page.locator('m-nav dy-use').first().click();
  await page
    .locator('m-side-nav dy-action-text')
    .filter({
      hasText: /Create account|创建账号|建立帳號|アカウントを作成/,
    })
    .click();
  const modal = page.getByTestId('auth-dialog');
  await expect(modal).toBeVisible();
  await expect(modal.locator('.art')).toBeHidden();
  await expect.poll(async () => (await modal.getByRole('dialog').boundingBox())?.width).toBeLessThan(390);
  await expect(page.locator('m-side-nav')).not.toHaveAttribute('open');
});

test('browsing starts before the guest session request finishes', async ({ page }) => {
  const { guestSessions } = await mockInvite(page);
  let finishGuest = () => {};
  const pending = new Promise<void>((resolve) => {
    finishGuest = resolve;
  });
  await page.route('**/guestgraphql*', async (route) => {
    const operation = new URL(route.request().url()).searchParams.get('operationName');
    if (operation === 'guestLogin' && route.request().method() === 'POST') await pending;
    await route.fallback();
  });
  await page.goto('/en/games', { waitUntil: 'domcontentloaded' });
  try {
    await expect(page.locator('m-nav')).toBeVisible();
    await expect(page.locator('m-game-list[all]')).toBeVisible();
    expect(guestSessions()).toBe(0);
  } finally {
    finishGuest();
  }
  await expect.poll(guestSessions).toBe(1);
});

test('MT gamepad opens the full-screen account dialog and switches modes without navigation', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    Object.defineProperty(window, '__MT__APP__BRIDGE_TEST', {
      value: {
        postMessage(message: string) {
          const { id, type } = JSON.parse(message);
          setTimeout(() => {
            window.dispatchEvent(
              new CustomEvent(`mtappmessage${id}`, {
                detail: type === 'battery' ? { level: 1, charging: false } : undefined,
              }),
            );
          });
        },
      },
    });
  });
  const { guestSessions } = await mockInvite(page);
  await page.goto('/en/games');
  await expect(page.getByTestId('tv-account')).toBeVisible();
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('configure_v6') || '{}').profile?.guest))
    .toBe(true);
  // Age the saved session by two days, then verify the shared renewal lifecycle on MT.
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('configure_v6') || '{}');
    if (saved.profile?.guest) {
      saved.profile.exp = Date.now() / 1000 + 28 * 86400;
      localStorage.setItem('configure_v6', JSON.stringify(saved));
    }
  });
  await page.reload();
  await expect
    .poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('configure_v6') || '{}').profile?.exp))
    .toBeGreaterThan(Date.now() / 1000 + 29 * 86400);
  expect(guestSessions()).toBe(1);
  const url = page.url();
  const press = (detail: number) =>
    page.evaluate((detail) => window.dispatchEvent(new CustomEvent('pressbutton-index', { detail })), detail);
  await press(5); // R1
  const modal = page.getByTestId('auth-dialog');
  await expect(modal).toBeVisible();
  await expect(modal).toHaveClass(/tv/);
  await expect.poll(async () => (await modal.getByRole('dialog').boundingBox())?.width).toBe(1280);
  await press(8); // Select
  await expect(modal.getByTestId('auth-title')).toHaveText(/^(Login|登录|登錄|登入|ログイン)$/);
  await press(0); // A focuses the first empty input
  const username = page.locator('input[name=username]');
  await expect(username).toBeFocused();
  await username.press('a');
  await expect(username).toHaveValue('a');
  await press(2); // B
  await expect(modal).toBeHidden();
  await expect(page).toHaveURL(url);
});
