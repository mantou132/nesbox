# NESBox Playwright tests

Start the [Rust API](../server/README.md) on localhost port 8080 with a migrated development database and games in the app's active language. Each full app run creates disposable `test-*` accounts and leaves them in the database. The room-capacity test uses nine accounts and targets only the loopback API. Registration is restricted to loopback API hosts.

From the repository root, install dependencies and Chromium, then run the suite.

```sh
yarn install
yarn --cwd packages/e2e playwright install chromium
yarn --cwd packages/e2e test
```

Playwright starts the app on port 3015 and stops it after the run. Set `E2E_BASE_URL` to reuse a running web app configured with `API_BASE=http://localhost:8080`. Use `yarn --cwd packages/e2e open` for the interactive runner. Failed tests retain local traces in `test-results/`.

The multiplayer test uses two browser contexts, real signaling and a WebRTC data channel. It sends ICE before the offer and answer, delays the answer by three seconds and replays the first offer after reconnection. The center pixel of a generated test game shows which player is holding a key. A successful direct connection makes no TURN credential requests.

To exercise relay fallback, [configure Cloudflare TURN on the local API](../server/README.md#optional-cloudflare-turn-for-netplay) and run `E2E_TURN_RELAY=1 yarn --cwd packages/e2e test -g 'synchronizes the room'`. Both browsers will suppress direct candidates. This optional test consumes relay bandwidth and may incur charges. Traces from a failed run can contain temporary credentials.

The room voice test opens three browser contexts and uses Web Audio tones as microphones. It checks the speaking indicators for all three players while one leaves voice chat and rejoins. Run it separately with `yarn --cwd packages/e2e test -g 'room voice'`.

## Production JavaScript sandbox regression

The sandbox test loads a small local JavaScript game without a server account. Run it against the minified production web app to catch optimizations that erase function names:

```sh
yarn --cwd packages/webapp build
yarn --cwd packages/webapp preview
# In another terminal:
E2E_BASE_URL=http://localhost:3003 yarn --cwd packages/e2e test js-sandbox.spec.ts
```

## Redesigned website

The website project checks game links, localized guides and the installer picker. Set `E2E_WEBSITE_URL` to a running site. Release API responses are fixtures.

```sh
E2E_WEBSITE_URL=http://localhost:3013 yarn --cwd packages/e2e test --project=website
```
