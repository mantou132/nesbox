import { expect, type Page, test } from '@playwright/test';

const room = { id: 42, gameId: 1, host: 10, private: false, createdAt: 0, updatedAt: 0 };
const account = { id: 11, username: 'invite-test', nickname: 'Invite Test', settings: '{}' };
const token = `mock.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600, nickname: account.nickname, preferred_username: account.username })).toString('base64')}.mock`;
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

async function mockInvite(page: Page, failure?: 'unavailable' | 'unauthorized') {
  const joins: number[] = [];
  let playing: typeof room | undefined;
  await page.route('**/guestgraphql*', (route) => {
    const operation = new URL(route.request().url()).searchParams.get('operationName');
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
    const data = {
      account: { ...account, playing },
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
  return joins;
}

async function submitAuth(page: Page) {
  await page.locator('input[name=username]').fill(account.username);
  await page.locator('input[name=password]').fill('fixture-password');
  await page.getByTestId('submit').click();
}

for (const register of [false, true]) {
  test(`a signed-out user joins a shared room after ${register ? 'registering' : 'logging in'}`, async ({ page }) => {
    const joins = await mockInvite(page);
    await page.goto('/en/games?join_room=42&source=share', { waitUntil: 'domcontentloaded' });
    const redirect = () => new URL(page.url()).searchParams.get('redirect_uri');
    await expect(page).toHaveURL(/\/login\?/);
    expect(new URL(redirect()!).searchParams.get('join_room')).toBe('42');
    expect(new URL(redirect()!).searchParams.get('source')).toBe('share');
    expect(joins).toEqual([]);

    if (register) {
      const link = page.locator('p-login .actions dy-action-text');
      await link.click();
      await expect(page).toHaveURL(/\/register\?/);
      expect(new URL(redirect()!).searchParams.get('join_room')).toBe('42');
      // Both directions preserve the same return URL.
      await link.click();
      await expect(page).toHaveURL(/\/login\?/);
      expect(new URL(redirect()!).searchParams.get('join_room')).toBe('42');
      await link.click();
      await expect(page).toHaveURL(/\/register\?/);
    }

    await submitAuth(page);
    await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
    expect(joins).toEqual([42]);
  });
}

test('a signed-in user joins the correct room from a shared link', async ({ page }) => {
  const joins = await mockInvite(page);
  await page.goto('/en/login');
  await submitAuth(page);
  await expect(page).toHaveURL(/\/games$/);
  await page.goto('/en/games?join_room=42&source=share');
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  expect(joins).toEqual([42]);
});

test('a failed room invitation is consumed once without removing other query parameters', async ({ page }) => {
  const joins = await mockInvite(page, 'unavailable');
  await page.goto('/en/login');
  await submitAuth(page);
  await expect(page).toHaveURL(/\/games$/);
  // Same mounted app layout, not just initial navigation.
  await page.evaluate(() => history.pushState({}, '', '/games?join_room=42&source=share'));
  await expect(page).toHaveURL(/\/games\?source=share$/);
  expect(joins).toEqual([42]);
});

test('an expired session returns to the shared room after signing in again', async ({ page }) => {
  const joins = await mockInvite(page, 'unauthorized');
  await page.goto('/en/login');
  await submitAuth(page);
  await expect(page).toHaveURL(/\/games$/);
  await page.goto('/en/games?join_room=42&source=share');
  await expect(page).toHaveURL(/\/login\?/);
  const redirect = new URL(new URL(page.url()).searchParams.get('redirect_uri')!);
  expect(redirect.searchParams.get('join_room')).toBe('42');
  expect(redirect.searchParams.get('source')).toBe('share');
  expect(joins).toEqual([42]);

  await submitAuth(page);
  await expect(page).toHaveURL(/\/room\/42(?:\?|$)/);
  expect(joins).toEqual([42, 42]);
});
