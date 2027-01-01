import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { Button, initSync, Nes, Player } from '@mantou/nes';

import { AgentGameInput } from '../src/utils/agent-game.ts';

test('agent inputs reach the real NES core for the requested frames', async () => {
  initSync({ module: readFileSync(new URL('nes_bg.wasm', import.meta.resolve('@mantou/nes'))) });
  // Original NROM probe: continuously strobe the controller and store P1 A in RAM $00.
  const rom = new Uint8Array(16 + 0x4000 + 0x2000);
  rom.set([0x4e, 0x45, 0x53, 0x1a, 1, 1]);
  rom.set(
    [
      0x78, 0xd8, 0xa2, 0xff, 0x9a, 0xa9, 1, 0x8d, 0x16, 0x40, 0xa9, 0, 0x8d, 0x16, 0x40, 0xad, 0x16, 0x40, 0x29, 1,
      0x85, 0, 0x4c, 0x05, 0x80,
    ],
    16,
  );
  rom.set([0, 0x80, 0, 0x80, 0, 0x80], 16 + 0x3ffa);
  const game = Nes.new(44100);
  try {
    game.load_rom(rom);
    game.clock_frame();
    const input = new AgentGameInput();
    const result = input.run(
      [
        { buttons: ['a'], frames: 2 },
        { buttons: [], frames: 2 },
      ],
      (button, pressed) => game.handle_button_event(Player.One, button, pressed),
      () => true,
    );
    const frames = Array.from({ length: 4 }, () =>
      input.tick(() => {
        game.clock_frame();
        return game.read_ram(0);
      }),
    );
    assert.deepEqual(frames, [1, 1, 0, 0]);
    assert.deepEqual(await result, { completed: true, frames: 4 });
  } finally {
    game.free();
  }
});

test('cancel releases only the current agent input and clears lost manual releases safely', async () => {
  const input = new AgentGameInput();
  const held = new Set();
  const apply = (button, pressed) => (pressed ? held.add(button) : held.delete(button));

  const active = input.run([{ buttons: ['a'], frames: 10 }], apply, () => true);
  input.tick(() => {});
  assert.deepEqual([...held], [Button.JoypadA]);
  input.manualPress(Button.JoypadA, () => apply(Button.JoypadA, false));
  apply(Button.JoypadA, true);
  assert.deepEqual(await active, { completed: false, frames: 1, error: 'Manual input took over' });
  assert.deepEqual([...held], [Button.JoypadA]);

  // Losing focus may drop the physical release event entirely.
  input.reset('Game lost focus');
  assert.equal(input.manualActive, false);
  assert.equal(held.size, 0);

  input.manualPress(Button.JoypadB, () => {
    throw new Error('Release failed');
  });
  input.reset('Game lost focus');
  assert.equal(input.manualActive, true);
  input.reset('ROM changed', true);
  assert.equal(input.manualActive, false);
});
