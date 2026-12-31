# NESBox Playwright tests

Start the [Rust API](../server/README.md) on localhost port 8080 with a migrated development database and games in the app's active language. Each full app run creates twelve random `test-*` accounts and leaves them in the database. Registration is restricted to loopback API hosts.

From the repository root, install dependencies and Chromium, then run the suite.

```sh
yarn install
yarn --cwd packages/e2e playwright install chromium
yarn --cwd packages/e2e test
```

Playwright starts the app on port 3015 and stops it after the run. Set `E2E_BASE_URL` to reuse a running web app configured with `API_BASE=http://localhost:8080`. Use `yarn --cwd packages/e2e open` for the interactive runner. Failed tests retain local traces in `test-results/`.

The multiplayer test uses two browser contexts, real signaling and a WebRTC data channel. It serves a generated JavaScript test game in place of the catalog ZIP. The center pixel shows which player is holding a key. The test closes the channel and checks both screens after reconnection.

The room voice test opens three browser contexts and uses Web Audio tones as microphones. It checks the speaking indicators for all three players while one leaves voice chat and rejoins. Run it separately with `yarn --cwd packages/e2e test -g 'room voice'`.

## Redesigned website

The website project checks game links, localized guides and the installer picker. Set `E2E_WEBSITE_URL` to a running site. Release API responses are fixtures.

```sh
E2E_WEBSITE_URL=http://localhost:3013 yarn --cwd packages/e2e test --project=website
```
