# NESBox for Web

Design [prototype](https://www.figma.com/file/N6DxApZl41524ey9fVL6LF/NESBox)

## codegen

```bash
yarn codegen
```

## development

```bash
yarn start
yarn typecheck
```

Run `yarn start:mt` to preview the MT interface in a browser. Sign in as usual.
The development bridge logs native calls and simulates battery status. Use WASD
to navigate. K or Space maps to A, and J maps to B.

## deploy

```bash
yarn build:dev
# or
yarn build
yarn preview
```

Serve `dist/web` as the static site. Gemkit prerenders the website under
`/zh-CN`, `/zh-TW`, `/en`, and `/ja`. The root selects a language using the
`gemkit-lang` cookie and browser preferences. Use `dy-link` with the route pattern
to navigate between the site and the app without reloading.
Routes under `src/pages/(app)` render in the browser. Rewrite direct visits to
`/game/:gid` and `/room/:rid` to `/200.html` as shown in `packages/webapp/vercel.json`.

## env

```bash
API_BASE=http://localhost:8080/
```
