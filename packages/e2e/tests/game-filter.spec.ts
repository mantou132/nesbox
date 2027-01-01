import { expect, type Page, test } from '@playwright/test';

const games = Array.from({ length: 80 }, (_, index) => ({
  id: index + 1,
  name: `Game ${index + 1}`,
  description: 'Game catalog fixture',
  preview: `game-${index + 1}.png`,
  rom: '',
  screenshots: [],
  createdAt: 0,
  updatedAt: 0,
  platform: 'NES',
  kind: index % 2 ? 'FTG' : 'ACT',
  series: index % 3 ? 'CONTRA' : 'MARIO',
  maxPlayer: index % 2 ? 1 : 2,
}));

async function mockCatalog(page: Page, catalog = games) {
  await page.route('**/guestgraphql*', (route) =>
    route.fulfill({
      json: { data: { games: catalog, topGames: catalog.slice(0, 5).map(({ id }) => id) } },
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': '*',
        'access-control-allow-methods': 'POST, OPTIONS',
      },
    }),
  );
  await page.route('https://files.xianqiao.wang/**', (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="503" height="348"><rect width="100%" height="100%" fill="#444"/></svg>',
    }),
  );
}

async function enableViewTransitions(page: Page) {
  // Guest mode disables the setting. Enable it on the real app outlet and count actual browser transitions.
  await page.locator('app-root gemkit-outlet').evaluate((el) => el.setAttribute('transition', ''));
  await page.evaluate(() => {
    const root = document.documentElement;
    root.dataset.viewTransitions = '0';
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (...args) => {
      root.dataset.viewTransitions = String(Number(root.dataset.viewTransitions) + 1);
      return start(...args);
    };
  });
}

test('keeps the game filter and filtered results in view', async ({ page }) => {
  await mockCatalog(page);
  await page.goto('/en/games', { waitUntil: 'domcontentloaded' });
  const all = page.locator('m-game-list[all]');
  const heading = all.locator('.heading');
  const kind = heading.locator('dy-select').first();
  await expect(all.locator('m-game-item').first()).toBeVisible();
  await enableViewTransitions(page);

  // Start with the filter controls visible, but not at the page top.
  await heading.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const top = () => heading.evaluate((el) => el.getBoundingClientRect().top);
  const initialTop = await top();
  const scroll = page.locator('app-root > .app > .content');
  await expect.poll(() => scroll.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const expectFilterPosition = async () => {
    // Let the route commit and the virtual list finish rendering before checking the scroll anchor.
    await page.evaluate(
      () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
    );
    await expect.poll(async () => Math.abs(initialTop - (await top()))).toBeLessThan(3);
    await expect(page.locator('html')).toHaveAttribute('data-view-transitions', '0');
  };

  await kind.click();
  await page.locator('dy-options').getByText('Action', { exact: true }).click();
  await expect(page).toHaveURL(/game_kind=ACT/);
  await expect(kind).toHaveJSProperty('value', ['ACT']);
  await expectFilterPosition();
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 1');
  await expect(kind).toHaveJSProperty('active', true);
  await expect(page.locator('body > dy-options')).toBeVisible();
  // An earlier sentinel observation may be delivered after filtering shifts the rendered window.
  // It must not remove the first visible row simply because later rows are below the viewport.
  await all
    .locator('dy-list')
    .evaluate((el) => el.shadowRoot!.querySelector('[part=after-outside]')!.dispatchEvent(new CustomEvent('show')));
  await expectFilterPosition();
  await expect.poll(() => all.locator('dy-list').evaluate((el) => (el as any).persistentState.beforeHeight)).toBe(0);
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 1');

  await page.keyboard.press('Escape');

  const players = heading.locator('dy-select').last();
  await players.click();
  await page.locator('dy-options').getByText('2 Player', { exact: true }).click();
  await expect(page).toHaveURL(/game_player=2/);
  await expect(players).toHaveJSProperty('value', '2');
  await expectFilterPosition();

  const series = heading.locator('dy-picker');
  await series.click();
  await page.locator('dy-contextmenu').getByText('Contra', { exact: true }).click();
  await expect(page).toHaveURL(/game_series=CONTRA/);
  await expect(series).toHaveJSProperty('value', 'CONTRA');
  await expectFilterPosition();
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 3');

  // An empty result and clearing a filter must not relocate the controls either.
  await players.click();
  await page.locator('dy-options').getByText('1 Player', { exact: true }).click();
  await expect(players).toHaveJSProperty('value', '1');
  await expectFilterPosition();
  await expect(all.locator('m-game-item')).toHaveCount(0);
  await players.click();
  await page.locator('dy-options').getByText('No Limit', { exact: true }).click();
  await expect(page).not.toHaveURL(/game_player=/);
  await expectFilterPosition();
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 3');
});

test('keeps the mobile filter in view', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockCatalog(page);
  await page.goto('/en/games', { waitUntil: 'domcontentloaded' });
  const all = page.locator('m-game-list[all]');
  const heading = all.locator('.heading');
  await expect(all.locator('m-game-item').first()).toBeVisible();
  await heading.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const top = () => heading.evaluate((el) => el.getBoundingClientRect().top);
  const initialTop = await top();

  await heading.locator('select').selectOption('ACT');
  await expect(page).toHaveURL(/game_kind=ACT/);
  await expect.poll(async () => Math.abs(initialTop - (await top()))).toBeLessThan(3);
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 1');
});

// Direct history navigation also exercises GemKit, independently of the filter controls.
test('preserves query replacements, resets pushed entries, and restores history traversal', async ({ page }) => {
  await mockCatalog(page);
  await page.goto('/en/games', { waitUntil: 'domcontentloaded' });
  const all = page.locator('m-game-list[all]');
  const kind = all.locator('.heading dy-select').first();
  const scroll = page.locator('app-root > .app > .content');
  await expect(all.locator('m-game-item').first()).toBeVisible();
  await enableViewTransitions(page);

  const scrollTo = (top: number) => scroll.evaluate((el, top) => el.scrollTo({ top, behavior: 'instant' }), top);
  const expectScroll = (top: number) =>
    expect.poll(async () => Math.abs((await scroll.evaluate((el) => el.scrollTop)) - top)).toBeLessThan(3);

  await scrollTo(120);
  await expectScroll(120);
  await page.evaluate(() => history.replaceState({}, '', '/games?game_kind=ACT'));
  await expect(kind).toHaveJSProperty('value', ['ACT']);
  await expectScroll(120);

  await page.evaluate(() => history.pushState({}, '', '/games?game_kind=FTG'));
  await expect(kind).toHaveJSProperty('value', ['FTG']);
  await expectScroll(0);

  await scrollTo(240);
  await expectScroll(240);
  await page.goBack();
  await expect(kind).toHaveJSProperty('value', ['ACT']);
  await expectScroll(120);
  await page.goForward();
  await expect(kind).toHaveJSProperty('value', ['FTG']);
  await expectScroll(240);
  await expect(page.locator('html')).toHaveAttribute('data-view-transitions', '0');

  // Replacing a different page should still reset scroll and run its view transition.
  await page.evaluate(() => history.replaceState({}, '', '/game/1'));
  await expect(page.locator('p-game')).toBeVisible();
  await expectScroll(0);
  await expect(page.locator('html')).toHaveAttribute('data-view-transitions', '1');
});

test('rebuilds the visible grid when expanding a non-contiguous category filter', async ({ page }) => {
  const fighting = [1, 43, 71];
  const shooting = [2, 3, 9, 15, 31, 35, 49, 55, 63, 68, 79];
  const catalog = games.map((game) => ({
    ...game,
    name: `Game ${game.id}`,
    kind: fighting.includes(game.id) ? 'FTG' : shooting.includes(game.id) ? 'STG' : 'ACT',
  }));
  await mockCatalog(page, catalog);
  await page.goto('/en/games', { waitUntil: 'domcontentloaded' });

  const all = page.locator('m-game-list[all]');
  const heading = all.locator('.heading');
  const kind = heading.locator('dy-select').first();
  const list = all.locator('dy-list');
  await expect(all.locator('m-game-item').first()).toBeVisible();
  // Keep the grid's first row partly visible, near the bottom of the viewport.
  await heading.evaluate((el) => {
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    document.querySelector('app-root > .app > .content')!.scrollBy({
      top: el.getBoundingClientRect().top - 368,
      behavior: 'instant',
    });
  });
  const initialTop = await heading.evaluate((el) => el.getBoundingClientRect().top);

  await kind.click();
  await page.locator('dy-options').getByText('Fighting', { exact: true }).click();
  await expect(kind).toHaveJSProperty('value', ['FTG']);
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 1');

  await page.locator('dy-options').getByText('Shooting', { exact: true }).click();
  await expect(kind).toHaveJSProperty('value', ['FTG', 'STG']);
  await page.evaluate(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  );
  await expect.poll(() => list.evaluate((el) => (el as any).persistentState.beforeHeight)).toBe(0);
  await expect(all.locator('m-game-item .title').first()).toHaveText('Game 1');
  await expect
    .poll(async () => Math.abs((await heading.evaluate((el) => el.getBoundingClientRect().top)) - initialTop))
    .toBeLessThan(3);
});
