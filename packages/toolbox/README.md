# NESBox Toolbox

Gemkit prerenders the image, font and audio tools. File processing runs in the browser.

## Development

Run these commands from `packages/toolbox`. The dev server listens on port 3004.

```bash
yarn typecheck
yarn start
```

## Build and preview

```bash
yarn build
yarn preview
```

Deploy **`dist/web`** to static hosting with directory indexes enabled.
The root redirects to `/image`. Each of `/image`, `/font` and `/audio` has its own
`index.html`. Remove any SPA fallback that rewrites these paths to the root.
