import { expect, test } from '@playwright/test';

const games = [1, 2, 3, 4, 5].map((id) => ({
  id,
  name: `Game ${id}`,
  description: 'Game catalog fixture',
  preview: `game-${id}.png`,
  rom: '',
  screenshots: [],
  createdAt: 0,
  updatedAt: 0,
  platform: 'NES',
  kind: 'ACT',
  maxPlayer: 1,
}));
const account = { id: 11, username: 'catalog-test', nickname: 'Catalog Test', settings: '{}' };
const token = `mock.${Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 3600, preferred_username: account.username, nickname: account.nickname })).toString('base64')}.mock`;
const headers = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS',
};

test('refreshes the catalog for new game IDs and ignores missing games', async ({ page }) => {
  let catalogRequests = 0;
  let finishIds = () => {};
  const idsReady = new Promise<void>((resolve) => {
    finishIds = resolve;
  });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/guestgraphql*', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const operation = new URL(route.request().url()).searchParams.get('operationName');
    const data =
      operation === 'guestLogin'
        ? { guestLogin: { token, user: account } }
        : {
            games: ++catalogRequests === 1 ? games.slice(0, 1) : games,
            topGames: catalogRequests === 1 ? [1] : [2, 999],
          };
    return route.fulfill({ json: { data }, headers });
  });
  await page.route('**/graphql*', async (route) => {
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const operation = new URL(route.request().url()).searchParams.get('operationName');
    if (operation?.toLowerCase() === 'getgameids') await idsReady;
    return route.fulfill({
      json: {
        data: {
          account,
          favorites: [2, 999],
          topGames: [2, 999],
          recentGames: [2, 3, 4, 5, 999],
          friends: [],
          invites: [],
        },
      },
      headers,
    });
  });
  await page.routeWebSocket('**/subscriptions*', (ws) => {
    ws.onMessage((message) => {
      if (typeof message === 'string' && JSON.parse(message).type === 'connection_init') {
        ws.send(JSON.stringify({ type: 'connection_ack' }));
      }
    });
  });
  await page.route('https://files.xianqiao.wang/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="503" height="348"/>',
    }),
  );
  await page.goto('/en/games', { waitUntil: 'domcontentloaded' });
  try {
    await expect(page.locator('m-game-list[all] m-game-item .title').first()).toHaveText('Game 1');
  } finally {
    finishIds();
  }
  await expect.poll(() => catalogRequests).toBeGreaterThanOrEqual(2);
  await expect(page.locator('m-game-list[recent] dy-list')).toHaveJSProperty('items', [2, 3, 4, 5]);
  await expect
    .poll(() =>
      page
        .locator('dy-carousel.top')
        .evaluate((el) => (el as unknown as { items: { title: string }[] }).items?.map(({ title }) => title)),
    )
    .toEqual(['Game 2', 'Game 1', 'Game 3', 'Game 4', 'Game 5']);
  await page.locator('m-game-list[all] .heading').evaluate((el) => el.scrollIntoView());
  await expect(page.locator('m-game-list[all] m-game-item[favorited] .title')).toHaveText('Game 2');
  expect(errors.filter((message) => /undefined|name/.test(message))).toEqual([]);
});
