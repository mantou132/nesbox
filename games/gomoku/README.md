# Gomoku - MT

Build a NESBox ABI v1 game from the repository root. You need Rust, zip and the workspace dependencies.

```sh
rustup target add wasm32-wasip1
games/gomoku/build.sh
node --experimental-strip-types --test games/gomoku/tests/abi.test.mjs
```

Run the tests with Node.js 22.6+. They load both the fixed initial ABI v1 fixture (`tests/abi-v1.zip`) and the newly built ZIP. Keep the original fixture when upgrading the SDK or toolchain.

- Drop `games/gomoku/dist/index_bg.wasm` into the local WebApp's `/emulator` page to play.
- Alternatively, run `yarn esbuild --servedir=games/gomoku/dist --serve=localhost:8000` so the local development app can load the game automatically.
- Submit `games/gomoku/dist/index_bg.wasm.zip`. Verify that the target WebApp supports [NESBox ABI v1](../../packages/nes/utils/README.md#nesbox-abi-v1).

During development, run `cargo watch -w games/gomoku/src -w games/gomoku/assets -w packages/nes/utils -s games/gomoku/build.sh` to rebuild automatically.
