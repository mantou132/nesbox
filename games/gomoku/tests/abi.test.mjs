import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import JSZip from 'jszip';

import { loadWasmGame } from '../../../packages/webapp/src/utils/wasm-game.ts';

for (const file of ['./abi-v1.zip', '../dist/index_bg.wasm.zip']) {
  test(file, async () => {
    const zip = await JSZip.loadAsync(readFileSync(new URL(file, import.meta.url)), { checkCRC32: true });
    assert.deepEqual(Object.keys(zip.files), ['index_bg.wasm']);
    const bytes = await zip.file('index_bg.wasm').async('uint8array');
    const module = await WebAssembly.compile(bytes);
    for (const entry of WebAssembly.Module.imports(module)) assert.equal(entry.module, 'wasi_snapshot_preview1');

    const game = await loadWasmGame(module);
    const peer = await loadWasmGame(module);
    const read = (ptr, len) => new Uint8Array(game.mem().buffer, ptr, len).slice();
    const frame = () => read(game.frame(false, false), game.frame_len());
    const press = (button) => {
      game.handle_button_event(0, button, true);
      game.clock_frame();
      game.handle_button_event(0, button, false);
      game.clock_frame();
    };

    assert.equal(game.width(), 256);
    assert.equal(game.height(), 240);
    assert.equal(game.clock_frame(), 1);
    assert.equal(game.frame_len(), 256 * 240 * 4);
    const menu = read(game.frame(true, false), game.frame_len());
    const qoi = read(game.qoi_frame(), game.qoi_frame_len());
    const ptr = peer.decode_qoi(qoi);
    assert.deepEqual(new Uint8Array(peer.mem().buffer, ptr, peer.decode_qoi_len()), menu);
    assert.equal(peer.clock_frame(), 1);

    game.set_sound(true);
    press(9); // Down
    assert.notDeepEqual(frame(), menu);
    const audio = new Float32Array(735);
    game.audio_callback(audio);
    assert.ok(audio.every(Number.isFinite) && audio.some(Boolean));
    press(9);
    press(3); // Start a two-player game
    const board = frame();
    const state = game.state();
    press(4); // A places a stone
    assert.notDeepEqual(frame(), board);
    peer.load_state(state);
    const restored = peer.frame(false, false);
    assert.deepEqual(new Uint8Array(peer.mem().buffer, restored, peer.frame_len()), board);
    peer.handle_motion_event(0, 90, 90, 0, 0);
    assert.equal(peer.clock_frame(), 8);
    const moved = peer.frame(false, false);
    assert.notDeepEqual(new Uint8Array(peer.mem().buffer, moved, peer.frame_len()), board);

    for (let i = 0; i < 3; i++) {
      game.reset();
      assert.equal(game.clock_frame(), 1);
      assert.equal(game.sound(), true);
      assert.deepEqual(frame(), menu);
    }
  });
}
