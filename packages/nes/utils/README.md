# nesbox_utils

Build a Bevy game for NESBox as a single WebAssembly file. The SDK re-exports
the `nesbox_bevy` macro, so only one direct dependency is needed.

## Quick start

Add these sections to your game's `Cargo.toml`.

```toml
[lib]
crate-type = ["cdylib"]

[dependencies]
nesbox_utils = "0.0.4"
```

Start with a blank 256 × 240 screen in `src/lib.rs`.

```rust
use nesbox_utils::prelude::*;

#[nesbox_bevy]
fn create_app() -> App {
    create_bevy_app(256, 240, Color::default())
}
```

```sh
rustup target add wasm32-wasip1
cargo build --release --target wasm32-wasip1
```

Drag the resulting `.wasm` from `target/wasm32-wasip1/release/` into the
[NESBox emulator](https://nesbox.xianqiao.wang/emulator). When upgrading from
0.0.3, replace the wasm-pack build step with the Cargo command above.

## NESBox ABI v1

The `#[nesbox_bevy]` macro exports the initializer. See the [Gomoku build](https://github.com/mantou132/nesbox/blob/master/games/gomoku/README.md)
and the [WebApp adapter](https://github.com/mantou132/nesbox/blob/master/packages/webapp/src/utils/wasm-game.ts).
The macro only registers the Bevy app. The SDK's [ABI module](https://github.com/mantou132/nesbox/blob/master/packages/nes/utils/src/abi.rs)
uses Rust method names matching the WebApp API and explicit `export_name`
attributes to preserve the v1 binary names. The NES emulator enables the
`wasm-bindgen` feature for its own bindings and legacy games. WASM-4 has
its own loader.

Each instance runs one game. Export linear memory as `memory`. Host calls are
synchronous. All values are i32 unless marked f32. Booleans use 0 and 1.
Pointers are byte offsets into memory. Copy views before another call may grow
memory or replace a buffer. The host ignores extra exports. Keep v1 names,
signatures and semantics stable and introduce a new version for breaking changes.

| Export | Contract |
| --- | --- |
| `nesbox_abi_version() -> i32` | Return 1 before initialization. |
| `nesbox_init()` | Start or reset the game. |
| `nesbox_width() -> i32`, `nesbox_height() -> i32` | Fixed dimensions in pixels. QOI updates support heights up to 255. |
| `nesbox_tick() -> i32` | Advance one frame at 60 Hz and return the frame counter. |
| `nesbox_frame(qoi, whole) -> ptr` | Return width × height × 4 RGBA8 bytes, row-major. When requested, also encode the changed rows or the whole frame. |
| `nesbox_qoi() -> ptr`, `nesbox_qoi_len() -> i32` | Read QOI bytes followed by a four-byte region suffix [0, y, 0, height]. Zero length means no update. |
| `nesbox_buffer(len) -> ptr` | Reserve writable scratch bytes for an incoming QOI packet. |
| `nesbox_decode_qoi() -> ptr`, `nesbox_buffer_len() -> i32` | Replace scratch bytes with decoded RGBA8 and return its address and length. |
| `nesbox_audio() -> ptr` | Return 735 mono f32 samples at 44,100 Hz. |
| `nesbox_sound() -> i32`, `nesbox_set_sound(on)` | Read or change sound output. |
| `nesbox_button(player, button, pressed)` | Players 0–3. Buttons 0–15 in order are power, reset, select, start, A, B, turbo A, turbo B, up, down, left, right, primary pointer, secondary pointer, C, turbo C. |
| `nesbox_motion(player, x, y, dx, dy)` | Position and movement are f32 values in game pixels. |

The host provides only `wasi_snapshot_preview1` imports for `clock_time_get`
(realtime and monotonic), `random_get`, `environ_sizes_get` and `environ_get`
(empty environment), `fd_write` (stdout and stderr), `sched_yield` and `proc_exit`.
Call imports only after instantiation. Store persistent game state in linear
memory. Saves are memory snapshots keyed by the exact game binary. They do
not transfer across rebuilds.
