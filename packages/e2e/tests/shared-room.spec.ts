import { expect, type Page, test } from '@playwright/test';

const room = { id: 42, gameId: 1, host: 10, private: false, createdAt: 0, updatedAt: 0 };
const account = { id: 11, username: 'invite-test', nickname: 'Invite Test', settings: '{}' };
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

test('a guest upgrades in a room without navigation or joining again', async ({ page }) => {
  const { joins, guestSessions } = await mockInvite(page);
  await page.goto('/en/games?join_room=42');
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  const url = page.url();
  await openAuth(page, 'register');
  expect(page.url()).toBe(url);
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
  await expect(page.getByTestId('auth-dialog')).toBeVisible();
  await expect(page.locator('m-side-nav')).not.toHaveAttribute('open');
});
