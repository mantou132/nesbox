import { expect, test } from '@playwright/test';

import { callGameTool, installAgentProbe } from './agent-tools';

test('WebMCP plays bounded P1 inputs and releases them when the user takes over or leaves', async ({ page }) => {
  await installAgentProbe(page);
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
  expect(await page.evaluate(() => [...window.__gameTools.keys()])).not.toContain('play-game');

  await page.locator('dy-drop-area').evaluate((dropArea) => {
    // Original NROM program that loops forever, used as an emulator input probe.
    const rom = new Uint8Array(16 + 0x4000 + 0x2000);
    rom.set([0x4e, 0x45, 0x53, 0x1a, 1, 1]);
    rom.set([0x4c, 0x00, 0x80], 16);
    rom.set([0x00, 0x80, 0x00, 0x80, 0x00, 0x80], 16 + 0x3ffa);
    dropArea.dispatchEvent(
      new CustomEvent('change', { detail: [new File([rom], 'agent-probe.nes', { type: 'application/octet-stream' })] }),
    );
  });

  await expect(page).toHaveURL(/\/emulator$/);
  await expect(page.locator('nesbox-canvas')).toHaveAttribute('width', '256');
  await page.waitForFunction(() => window.__gameTools.has('get-game-info'));
  await page.evaluate(() => {
    window.dispatchEvent(new Event('focus'));
    (document.activeElement as HTMLElement | null)?.blur();
  });
  await expect
    .poll(() => callGameTool(page, 'get-game-info'))
    .toMatchObject({
      game: 'agent-probe.nes',
      width: 256,
      player: 1,
      available: true,
    });
  const schema = await page.evaluate(() => window.__gameTools.get('play-game')!.inputSchema);
  expect(schema).toMatchObject({ properties: { steps: { type: 'array', maxItems: 12 } } });

  const pad = page.locator('nesbox-gamepad-display');
  const right = pad.locator('[data-button=right]');
  const a = pad.locator('[data-button=a]');
  const play = (steps: { buttons: string[]; frames: number }[]) => callGameTool(page, 'play-game', { steps });

  expect(await play([{ buttons: ['reset'], frames: 1 }])).toMatchObject({ completed: false, frames: 0 });
  expect(await play([{ buttons: [], frames: 121 }])).toMatchObject({ completed: false, frames: 0 });

  const input = play([
    { buttons: ['right', 'a'], frames: 60 },
    { buttons: ['right'], frames: 30 },
    { buttons: [], frames: 2 },
  ]);
  await expect(right).toHaveAttribute('data-pressed', '');
  await expect(a).toHaveAttribute('data-pressed', '');
  expect(await play([{ buttons: [], frames: 1 }])).toMatchObject({ completed: false, frames: 0 });
  expect(await input).toEqual({ completed: true, frames: 92 });
  await expect(right).not.toHaveAttribute('data-pressed', '');
  await expect(a).not.toHaveAttribute('data-pressed', '');

  await page.keyboard.down('k');
  expect(await play([{ buttons: ['a'], frames: 1 }])).toMatchObject({ completed: false, frames: 0 });
  await page.keyboard.up('k');

  const takeover = play([{ buttons: ['right'], frames: 120 }]);
  await expect(right).toHaveAttribute('data-pressed', '');
  await page.keyboard.down('k');
  expect(await takeover).toMatchObject({ completed: false, error: 'Manual input took over' });
  await expect(right).not.toHaveAttribute('data-pressed', '');
  await expect(a).toHaveAttribute('data-pressed', '');
  await page.keyboard.up('k');

  const blurred = play([{ buttons: ['right'], frames: 120 }]);
  await expect(right).toHaveAttribute('data-pressed', '');
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  expect(await blurred).toMatchObject({ completed: false, error: 'Game lost focus' });
  await expect(right).not.toHaveAttribute('data-pressed', '');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));

  const leaving = play([{ buttons: ['right'], frames: 120 }]);
  await expect(right).toHaveAttribute('data-pressed', '');
  await page.evaluate(() => history.pushState({}, '', '/login'));
  expect(await leaving).toMatchObject({ completed: false, error: expect.any(String) });
  await expect.poll(() => page.evaluate(() => [...window.__gameTools.keys()])).not.toContain('play-game');
  await expect(pad).toHaveCount(0);
});
