import { expect, type Page } from '@playwright/test';
import JSZip from 'jszip';

import { callGameTool, installAgentProbe } from './agent-tools';
import { confirmUsername, register, test } from './player';

const friends = (page: Page) => page.locator('m-nav .group');

test('accepts a friend request and exchanges private messages', async ({ page, browser }) => {
  const peer = await browser.newPage();
  const [, recipient] = await Promise.all([register(page), register(peer)]);
  await friends(page).click();
  await page.locator('m-friend-list .actions dy-button').click();
  await confirmUsername(page, recipient.username);
  await friends(peer).click();
  await peer.locator('m-friend-item .action').first().click();
  await expect(peer.locator('m-friend-item .action')).toHaveCount(1);
  for (const user of [page, peer]) await user.locator('m-friend-item .nickname').click();
  for (const [sender, receiver] of [
    [page, peer],
    [peer, page],
  ]) {
    const message = crypto.randomUUID();
    const input = sender.locator('m-chat input');
    await input.fill(message);
    await input.press('Enter');
    await expect(receiver.locator('m-chat m-msg').last()).toContainText(message);
  }
  await peer.close();
});

// An original two-player input probe. Each controller drives one color channel.
async function installProbe(page: Page) {
  const source = `
    const frame = new Uint8ClampedArray(64 * 64 * 4);
    let tick = 0;
    nesbox.init({
      width: 64, height: 64,
      getVideoFrame() {
        const red = nesbox.isPressed(nesbox.players.One) ? 255 : 0;
        const green = nesbox.isPressed(nesbox.players.Two) ? 255 : 0;
        for (let i = 0; i < frame.length; i += 4) frame.set([red, green, 80, 255], i);
        // A striped border produces repeated QOI data large enough to compress.
        for (let i = 0; i < 64 * 16; i++) frame[i * 4 + 2] = i % 2 ? 80 : 160;
        // Keep delta frames flowing even when no key changes during the handshake.
        frame[2] = tick++ % 2;
        frame[frame.length - 2] = frame[2];
        return frame;
      },
      getAudioFrame: () => new Float32Array(735),
      getState: () => ({}), setState() {}
    });
  `;
  const body = await new JSZip().file('probe.js', source).generateAsync({ type: 'nodebuffer' });
  await page.route('https://files.xianqiao.wang/**/*.zip*', (route) =>
    route.fulfill({ body, contentType: 'application/zip', headers: { 'access-control-allow-origin': '*' } }),
  );
}

async function expectFrame(page: Page, red: number, green: number) {
  const canvas = page.locator('nesbox-canvas canvas.canvas');
  await expect
    .poll(async () => {
      const png = await canvas.screenshot({ timeout: 3000 });
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const ctx = document.createElement('canvas').getContext('2d')!;
        ctx.drawImage(image, -Math.floor(image.width / 2), -Math.floor(image.height / 2));
        return Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3));
      }, png.toString('base64'));
    })
    .toEqual([red, green, 80]);
}

async function skipTour(page: Page) {
  await page.locator('dy-contextmenu dy-card dy-button[color=cancel]').click();
  await expect(page.locator('dy-contextmenu')).toHaveCount(0);
}

async function inviteGuest(host: Page, guest: Page, username: string) {
  await host.locator('m-stage').click({ button: 'right', force: true });
  await host
    .locator('dy-contextmenu [role=option]')
    .filter({ hasText: /^\s*(?:Invite|邀请|邀請|招待)\s*$/ })
    .click();
  await confirmUsername(host, username);
  await friends(guest).click();
  await guest.locator('m-invite-item .action').first().click();
  await expect.poll(() => new URL(guest.url()).pathname).toBe(new URL(host.url()).pathname);
}

test('invites a second player from favorites and synchronizes the room', async ({ page: host, browser }) => {
  const guest = await browser.newPage();
  test.setTimeout(60000);
  await guest.addInitScript(() => {
    // Observe real channels so even an immediate reconnect can be verified.
    const create = RTCPeerConnection.prototype.createDataChannel;
    RTCPeerConnection.prototype.createDataChannel = function (label, options) {
      const channel = create.call(this, label, options);
      if (label === 'msg') {
        channel.addEventListener('open', () => {
          window.addEventListener(
            'drop-channel',
            () => {
              channel.close();
            },
            { once: true },
          );
          window.dispatchEvent(new Event('channel-open'));
        });
      }
      return channel;
    };
  });
  await Promise.all([installProbe(host), installProbe(guest), installAgentProbe(host), installAgentProbe(guest)]);
  const [, recipient] = await Promise.all([register(host), register(guest)]);
  const game = host.locator('m-game-item:visible').first();
  await game.getByTestId('favorite').click();
  await expect(game).toHaveAttribute('favorited');
  for (const path of ['/rooms', '/favorites']) {
    await host.locator(`nesbox-nav-link[pattern="${path}"]`).click();
    await expect(host).toHaveURL(path);
  }
  await game.hover();
  await game.getByTestId('start').click();
  await expect(host).toHaveURL(/\/room\/\d+/);
  await skipTour(host);
  await host.bringToFront();
  await host.evaluate(() => window.dispatchEvent(new Event('focus')));
  await host.waitForFunction(() => window.__gameTools.has('get-game-info'));
  await expect.poll(() => callGameTool(host, 'get-game-info')).toMatchObject({ available: true });
  const agentInput = callGameTool(host, 'play-game', { steps: [{ buttons: ['a'], frames: 120 }] });
  await expectFrame(host, 255, 0);
  expect(await agentInput).toEqual({ completed: true, frames: 120 });
  await expectFrame(host, 0, 0);
  await inviteGuest(host, guest, recipient.username);
  await skipTour(guest);
  await expect(host.locator('m-room-player-list')).toContainText(recipient.username);
  await expect(host.locator('nesbox-canvas')).toHaveAttribute('width', '64');
  await expectFrame(host, 0, 0);
  await expectFrame(guest, 0, 0);
  await host.bringToFront();
  await host.evaluate(() => window.dispatchEvent(new Event('focus')));
  await guest.waitForFunction(() => window.__gameTools.has('get-game-info'));
  await expect.poll(() => callGameTool(host, 'get-game-info')).toMatchObject({ available: false });
  await expect.poll(() => callGameTool(guest, 'get-game-info')).toMatchObject({ available: false });
  for (const page of [host, guest]) {
    expect(await callGameTool(page, 'play-game', { steps: [{ buttons: ['a'], frames: 1 }] })).toMatchObject({
      completed: false,
      frames: 0,
    });
  }
  await host.keyboard.down('k');
  await expectFrame(host, 255, 0);
  await expectFrame(guest, 255, 0);
  await host.keyboard.up('k');
  await expectFrame(guest, 0, 0);
  await guest.evaluate(
    () =>
      new Promise<void>((resolve) => {
        window.addEventListener('channel-open', () => resolve(), { once: true });
        window.dispatchEvent(new Event('drop-channel'));
      }),
  );
  await expect(host.locator('m-room-player-list')).toContainText(recipient.username);
  await guest.keyboard.down('k');
  await expectFrame(host, 0, 255);
  await expectFrame(guest, 0, 255);
  await guest.keyboard.up('k');
  await expectFrame(host, 0, 0);
  await guest.evaluate(() => {
    Object.defineProperty(navigator.clipboard, 'writeText', {
      value: async (report: string) => sessionStorage.setItem('diagnostics', report),
    });
  });
  // Frames start after the Ping handshake. Wait for a complete sample after reconnect.
  await expect(async () => {
    await guest.locator('nesbox-ping button').click();
    const report = await guest.evaluate(() => JSON.parse(sessionStorage.getItem('diagnostics')!));
    expect(report.samples).toContainEqual(
      expect.objectContaining({
        path: 'direct',
        pingMs: expect.any(Number),
        hostQueueBytes: expect.any(Number),
        clientQueueBytes: expect.any(Number),
      }),
    );
    expect(
      report.samples.some(
        (sample: { connection: number; frameBytes: number; qoiBytes: number }) =>
          sample.connection > 1 && sample.frameBytes < sample.qoiBytes,
      ),
    ).toBe(true);
  }).toPass({ timeout: 8000, intervals: [1000] });
  await guest.getByTestId('back').click();
  await expect(guest).toHaveURL('/games');
  await expect(host.locator('m-room-player-list')).not.toContainText(recipient.username);
  await inviteGuest(host, guest, recipient.username);
  await expect(host.locator('m-room-player-list')).toContainText(recipient.username);
  await host.getByTestId('back').click();
  await expect(host).toHaveURL('/favorites');
  await expect(guest).toHaveURL('/games');
  await guest.close();
});

test('forwards room voice to three players across a leave and rejoin', async ({ page: host, browser }) => {
  test.setTimeout(60000);
  const guest = await browser.newPage();
  const third = await browser.newPage();
  const pages = [host, guest, third];
  const players = await Promise.all(
    pages.map(async (page) => {
      await installProbe(page);
      // A continuous tone keeps the speaking indicators deterministic without a real microphone.
      await page.addInitScript(() => {
        navigator.mediaDevices.getUserMedia = async () => {
          const audio = new AudioContext();
          const mic = audio.createMediaStreamDestination();
          const tone = audio.createOscillator();
          tone.connect(mic);
          tone.start();
          return mic.stream;
        };
      });
      return register(page);
    }),
  );
  const game = host.locator('m-game-item:visible').first();
  await game.hover();
  await game.getByTestId('start').click();
  await skipTour(host);
  for (const i of [1, 2]) {
    await inviteGuest(host, pages[i], players[i].username);
    await skipTour(pages[i]);
    await expect(host.locator('m-room-player-list')).toContainText(players[i].username);
  }

  const toggle = (page: Page) => page.locator('m-room-voice dy-use').click();
  async function expectSpeakers(page: Page, speakers: Page[]) {
    for (const [i, player] of players.entries()) {
      const volume = page.locator('m-room-player-item').filter({ hasText: player.username }).locator('.volume');
      await expect(volume).toHaveCSS('opacity', speakers.includes(pages[i]) ? '1' : '0');
    }
  }

  // The offer and trickled ICE travel in independent HTTP requests. Force ICE to arrive first.
  const voiceUrl = '**/graphql?operationName=sendVoiceMsg';
  const firstIce = host.waitForResponse(
    (res) =>
      res.url().endsWith('operationName=sendVoiceMsg') && res.request().postDataJSON().variables.input.kind === 'ICE',
  );
  await host.route(voiceUrl, async (route) => {
    if (route.request().postDataJSON().variables.input.kind === 'OFFER') await firstIce;
    await route.continue();
  });
  await Promise.all(pages.map(toggle));
  await Promise.all(pages.map((page) => expectSpeakers(page, pages)));
  await toggle(guest);
  await Promise.all([
    expectSpeakers(host, [host, third]),
    expectSpeakers(guest, []),
    expectSpeakers(third, [host, third]),
  ]);
  await toggle(guest);
  await Promise.all(pages.map((page) => expectSpeakers(page, pages)));
  await host.getByTestId('back').click();
  await Promise.all([expect(guest).toHaveURL('/games'), expect(third).toHaveURL('/games')]);
  await Promise.all([guest.close(), third.close()]);
});
