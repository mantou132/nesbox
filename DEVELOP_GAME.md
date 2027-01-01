# Develop a game for NESBox

You can build a small game without writing any networking code. NESBox runs your game, displays its video and audio, and sends it controller input. For games that support multiple local players, NESBox can also host online game rooms. The host runs the game and remote players send their inputs.

## Choose a runtime

| Runtime | Good for | Playable file |
| --- | --- | --- |
| [WASM-4](#wasm-4) | Existing fantasy-console cartridges and tiny games in many languages | `game.wasm4.wasm` |
| [JavaScript / TypeScript](#javascript--typescript) | A quick prototype or pixel game without a game engine | `game.js` |
| [Rust / WebAssembly](#rust--webassembly) | Bevy ECS games or your own NESBox ABI implementation | `game.wasm` |

These are game runtimes, not arbitrary websites: an HTML page or a generic WebAssembly module cannot be loaded as a NESBox game.

## WASM-4

[WASM-4](https://wasm4.org/) is a fantasy console with a 160 × 160 display and four colors. You can use its existing API and tools without writing a NESBox-specific port.

For example, with Node.js installed, create an AssemblyScript project:

```sh
npm install -g wasm4
w4 new --assemblyscript hello-cart
cd hello-cart
npm install
npm run build
w4 run build/cart.wasm
```

Follow the [official tutorials](https://wasm4.org/docs/getting-started/setup/) for drawing, sound, input and other supported languages. To play in NESBox:

1. Rename the compiled cartridge `build/cart.wasm` to `hello-cart.wasm4.wasm`. NESBox uses the `.wasm4.wasm` suffix to select the WASM-4 runtime.
2. Open the [NESBox emulator](https://nesbox.xianqiao.wang/emulator) on a desktop browser and drop the file into the app.
3. Once it works, ZIP the cartridge and [publish your game](./PUBLISH_GAME.md).

For a multiplayer game, read the WASM-4 `GAMEPAD1` through `GAMEPAD4` registers as needed and use shared-screen local multiplayer. WASM-4 also has its own netplay feature; NESBox provides separate online rooms, so don't depend on WASM-4's netplay-specific state in NESBox.

## JavaScript / TypeScript

You don't need any installation for a plain JavaScript game. Download [collect.js](./examples/collect.js) (use GitHub's Raw or Download button) and drop it into the [NESBox emulator](https://nesbox.xianqiao.wang/emulator). Move the blue square with WASD to collect red targets. Open the source to see the complete game.

The host injects a global `nesbox` object. Your script registers a fixed video size and four callbacks:

- `getVideoFrame()`: update the game, then return a `Uint8ClampedArray` with width × height × 4 RGBA bytes in row-major order. NESBox calls it once per game frame. Use a small even-sized display such as 160 × 160 or 256 × 240; the current JS runtime accepts widths up to 256, heights up to 255, and an even pixel count.
- `getAudioFrame()`: return 735 mono `Float32Array` samples at 44,100 Hz. Return a zero-filled array if your game has no sound.
- `getState()`: return JSON-serializable gameplay state for save/load.
- `setState(state)`: restore a state; reset to the initial state when called without one.

Read NESBox's logical gamepad buttons, not browser keyboard events:

```js
const { players, buttons } = nesbox;
if (nesbox.isPressed(players.One, buttons.JoypadRight)) {
  // Move player 1 to the right while the button is held.
}
if (nesbox.isTap(players.Two, buttons.JoypadA)) {
  // Handle a new press of player 2's A button.
}
```

The [JavaScript API declarations](./packages/sandbox/types.d.ts) also document cursor input. If you prefer TypeScript, install the SDK types and add a reference in your source:

```sh
npm install -D @mantou/nes-sandbox @mantou/nes
```

```ts
/// <reference types="@mantou/nes-sandbox/types" />
```

Bundle your project into a single script with, for example:

```sh
npx esbuild src/index.ts --bundle --format=iife --target=es2022 --outfile=game.js
```

Don't emit ES module imports, HTML or separate asset files. Embed your assets in the bundle. The sandbox does not provide the full DOM or ordinary web page environment; use the game callbacks and the APIs exposed by the runtime. For larger projects, see [Tetris](./games/tetris/) and the optional [@mantou/ecs](https://www.npmjs.com/package/@mantou/ecs) game helpers.

## Rust / WebAssembly

The [nesbox_utils](https://crates.io/crates/nesbox_utils) SDK provides a small Bevy ECS runtime with software pixel rendering, input and audio. It exports the NESBox ABI automatically.

With Rust installed, create a library project:

```sh
cargo new --lib --edition 2021 hello_nesbox
cd hello_nesbox
rustup target add wasm32-wasip1
```

Replace the empty `[dependencies]` section in `Cargo.toml` with the following (keep the generated `[package]` section):

```toml
[lib]
crate-type = ["cdylib"]

[dependencies]
nesbox_utils = "0.0.4"
```

Replace `src/lib.rs` with a minimal app. NESBox drives the Bevy schedule, so return the app instead of calling `run()`.

```rust
use nesbox_utils::prelude::*;

#[nesbox_bevy]
fn create_app() -> App {
    create_bevy_app(256, 240, Color(30, 60, 100, 255))
}
```

Compile for WASI:

```sh
cargo build --release --target wasm32-wasip1
```

Drop `target/wasm32-wasip1/release/hello_nesbox.wasm` into the NESBox emulator. You should see a blue background.

To make a playable game, add Bevy systems and entities to that app. See the complete [Gomoku example](./games/gomoku/src/game.rs), including board rendering, controller input, mouse input, turn logic and audio. Its [build guide](./games/gomoku/README.md) gives a working ZIP command and regression test. For another language or engine, implement the [NESBox ABI v1 contract](./packages/nes/utils/README.md#nesbox-abi-v1) directly. A standard WASM-4 cart instead follows its own API and naming convention described above.

## Local testing and publishing

No server setup is required to try a game file in the desktop browser emulator. If you are developing NESBox itself, the local WebApp can also load games served at `http://localhost:8000` as `index.js`, `index_bg.wasm` or `index.wasm4.wasm` with cross-origin access enabled. See the [WebApp development guide](./packages/webapp/README.md).

Before publishing, test the gameplay, input and reset/save behavior; check each supported player separately. ZIP the playable file directly (not a web project or source directory), add a cover, screenshots and description, and submit it for review. You may include an optional link to your other games, website or donation page.

**[Publish your game →](./PUBLISH_GAME.md)**
