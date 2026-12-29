# NESBox E2E tests

Start the [local API](../server/README.md) on port 8080 with a migrated PostgreSQL database and games in the current language. Use a development database. The tests register four random `test-*` accounts per full run and leave them in the database. No account credentials are needed.

From the repository root, start the web app with the local API. Omit the trailing slash in `API_BASE`.

```sh
API_BASE=http://localhost:8080 yarn --cwd packages/webapp start --port 3013
```

In a second terminal, run Cypress.

```sh
CYPRESS_BASE_URL=http://localhost:3013 yarn --cwd packages/e2e test
```

Use `open` instead of `test` for interactive mode. Cypress defaults to port 3003 when `CYPRESS_BASE_URL` is unset. The account and game tests require a loopback API host.
