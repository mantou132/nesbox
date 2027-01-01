import { expect, test } from '@playwright/test';

// Run against a production build too: the optimizer can erase helper function names.
test('loads and renders a JavaScript game in the sandbox', async ({ page }) => {
  await page.goto('/emulator');
  const source = `
    const frame = new Uint8ClampedArray(64 * 64 * 4);
    for (let i = 0; i < frame.length; i += 4) frame.set([240, 48, 32, 255], i);
    nesbox.init({
      width: 64, height: 64,
      getVideoFrame: () => frame,
      getAudioFrame: () => new Float32Array(735),
      getState: () => ({}),
      setState() {},
    });
  `;
  const drop = page.locator('dy-drop-area');
  await expect(drop).toBeVisible();
  await drop.evaluate((element, script) => {
    const file = new File([script], 'sandbox-test.js', { type: 'text/javascript' });
    element.dispatchEvent(new CustomEvent('change', { detail: [file] }));
  }, source);
  const game = page.locator('nesbox-canvas');
  await expect(game).toHaveAttribute('width', '64');
  await expect(game).toHaveAttribute('height', '64');
  const canvas = game.locator('canvas.canvas');
  await expect
    .poll(async () => {
      const png = await canvas.screenshot();
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2));
        return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
      }, png.toString('base64'));
    })
    .toEqual([240, 48, 32]);
});
