import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import init, { Button, Nes } from '@mantou/nes';

import { patch } from './patch.mjs';

test('reject unknown ROMs before assembling', () => {
  assert.throws(() => patch(import.meta.filename), /不支持的 ROM/);
});

const file = process.env.KAKUTOU_ROM;
test('Select respects practice opponents and story teams', { skip: !file }, async () => {
  await init({ module_or_path: readFileSync(new URL(import.meta.resolve('@mantou/nes/nes_bg.wasm'))) });
  const original = readFileSync(file);
  const patched = patch(file);
  assert.deepEqual(readFileSync(file), original);
  assert.equal(patched[5], 32);
  assert.deepEqual(patched.subarray(0x60010), original.subarray(0x40010));

  const game = Nes.new(44100);
  const { Start, Select, JoypadA: A, JoypadB: B, JoypadLeft: left, JoypadRight: right, JoypadDown: down } = Button;
  const wait = (frames) => {
    for (let i = 0; i < frames; i++) game.clock_frame();
  };
  const press = (buttons, frames, players = [0]) => {
    for (const p of players) for (const b of buttons) game.handle_button_event(p, b, true);
    wait(frames);
    for (const p of players) for (const b of buttons) game.handle_button_event(p, b, false);
  };
  const tap = (button, delay, players = [0]) => {
    press([button], 8, players);
    wait(delay);
  };
  const all = [0, 1, 2, 3];
  const x = (p) => game.read_ram(0x6b + p) + 256 * game.read_ram(0x73 + p);
  const sprite = (p) => game.read_ram(0x5b + p);
  const action = (p) => game.read_ram(0x49e + p) & 0x7f;
  const hp = (p) => game.read_ram(0x4c2 + p);
  // 编号颜色由锁定者决定，3P 和 4P 用橙红色。
  const numberAbove = (p, offset = 0, red = false) => {
    const frame = game.frame(false, false);
    const pixels = new Uint8Array(game.mem().buffer, frame, game.frame_len());
    const px = game.read_ram(0x411 + p) + offset - 2;
    const py = game.read_ram(0x421 + p) - 40; // 马步和站立的头顶相差一行
    return Array.from({ length: 7 }, (_, row) => {
      let bits = 0;
      for (let col = 0; col < 4; col++) {
        const i = ((py + row) * game.width() + px + col) * 4;
        const ink = red ? pixels[i + 1] < 130 && pixels[i + 2] < 130 : pixels[i + 1] > 220 && pixels[i + 2] > 220;
        bits = bits * 2 + Number(pixels[i] > 220 && ink);
      }
      return bits.toString(16);
    }).join('');
  };
  // 检查模拟器实际渲染的头像标记，避免只测锁定变量而漏掉图块更新。
  const markers = (columns = [16, 72, 144, 200], width = 8) => {
    const frame = game.frame(false, false);
    const pixels = new Uint32Array(game.mem().buffer, frame, game.frame_len() / 4);
    // 画面分屏时机受精灵数量影响，用头像上方的白色分隔线定位。
    const divider = Array.from({ length: 8 }, (_, i) => 188 + i).find(
      (y) => (pixels[y * game.width() + 16] & 0xff) > 220,
    );
    assert.ok(divider);
    return columns.map((x) =>
      Array.from({ length: 8 }, (_, row) => {
        const start = (divider + 4 + row) * game.width() + x;
        return pixels.slice(start, start + width);
      }),
    );
  };

  // 标题 → 练习 → 4P → 不编辑角色 → 选择四名角色、地图和规则。
  game.load_rom(patched);
  wait(360);
  for (const delay of [55, 55, 75]) tap(Start, delay);
  tap(down, 10);
  tap(A, 55);
  const playerMenu = game.state();

  // 单人练习选择らいどう。场景滚动时反复切换，P 或锁曾覆盖姓名开头。
  tap(A, 120);
  tap(right, 15);
  tap(A, 180);
  for (const direction of [down, down, right]) {
    press([direction], 4);
    wait(16);
  }
  for (let i = 0; i < 9; i++) tap(A, 90);
  wait(202);
  const name = markers([24], 40);
  for (let i = 0; i < 80; i++) {
    press([Select], 4);
    wait(6);
    assert.deepEqual(markers([24], 40), name, `第 ${i + 1} 次切换后姓名被覆盖`);
  }

  game.load_state(playerMenu);
  for (let i = 0; i < 3; i++) tap(down, 12);
  tap(A, 120);
  for (const p of all) {
    tap(right, 15, [p]);
    tap(A, 120, [p]);
  }
  for (let i = 0; i < 10; i++) tap(A, 90, all);
  wait(300);
  assert.deepEqual(all.map(sprite), [0, 0, 0x80, 0x80]);

  // 练习开局，2P 和 4P 优先选同排的正前方对手，跳过身后更近的人。
  assert.equal(game.read_ram(0x645), 5);
  const restored = game.state();
  tap(Select, 40, [1, 3]);
  assert.match(numberAbove(3), /f1788f/);
  assert.match(numberAbove(1, 0, true), /999f11/);

  // 1P 面朝右。2P 的横向和纵深距离为 16、32，3P 为 64、0。
  // 4P 在身后 40 像素。首次选 3P，3P 出局后按原距离选 4P。
  game.load_state(restored);
  game.write_ram(0x6d, 8);
  game.write_ram(0x6e, 160);
  game.write_ram(0x76, 0);
  game.write_ram(0x86, 16);
  tap(Select, 40);
  assert.match(numberAbove(2), /6e666f/);
  game.write_ram(0x4a4, game.read_ram(0x4a4) | 0x40);
  wait(48);
  assert.match(numberAbove(3), /6e666f/);

  // 让 2P 和 4P 转身，四人两两互锁，检查闪烁和后退。
  game.load_state(restored);
  press([left], 8, [1]);
  press([right], 8, [3]);
  wait(16);
  const plain = markers();
  press([Select], 8, all);
  for (const visible of [true, false, true, false, true, true]) {
    assert.equal(numberAbove(0).includes('f1788f'), visible);
    assert.equal(numberAbove(1).includes('6e666f'), visible);
    assert.equal(numberAbove(2, 0, true).includes('999f11'), visible);
    assert.equal(numberAbove(3, 0, true).includes('f1711f'), visible);
    wait(8);
  }
  const locked = markers();
  for (const p of all) assert.notDeepEqual(locked[p], plain[p]);
  press([left], 16, [0, 3]);
  assert.deepEqual(all.map(action), [0x61, 1, 1, 0x61]);
  press([right], 16, [1, 2]);
  assert.deepEqual(all.map(action), [1, 0x61, 0x61, 1]);
  wait(120);
  assert.deepEqual(all.map(sprite), [8, 0x88, 0x88, 8]);

  // 左右两侧都能从后退切到原版跑步，跑完恢复锁定马步。
  const lockedState = game.state();
  for (const [p, direction, facing] of [
    [0, left, 0x80],
    [2, right, 0],
  ]) {
    game.load_state(lockedState);
    press([direction], 8, [p]);
    assert.equal(action(p), 0x61);
    wait(4);
    const start = x(p);
    press([direction], 12, [p]);
    assert.equal(action(p), 4);
    assert.equal(sprite(p) & 0x80, facing);
    assert.ok(direction === left ? x(p) < start : x(p) > start);
    wait(100);
    assert.equal(sprite(p), facing ^ 0x88);
    assert.deepEqual(markers(), locked);
  }
  game.load_state(lockedState);

  // 行进中直接换向，也应从前进切到后退，纵向移动保持朝向。
  press([right], 20);
  assert.equal(action(0), 3);
  press([left], 16);
  assert.equal(action(0), 0x61);
  press([Button.JoypadUp], 12);
  assert.equal(sprite(0) & 0x80, 0);
  wait(12);
  assert.equal(sprite(0), 8);

  // 同时按方向和 Select 时，面向最近的对手。保持后退方向再按 Select 即可解锁。
  for (const [p, direction, facing] of [
    [0, left, 0x80],
    [2, right, 0],
  ]) {
    game.load_state(restored);
    game.handle_button_event(p, direction, true);
    tap(Select, 12, [p]);
    assert.equal(action(p), 0x61);
    assert.deepEqual(markers()[p], locked[p]);
    press([Select], 16, [p]);
    assert.equal(action(p), 3);
    assert.equal(sprite(p) & 0x80, facing);
    assert.deepEqual(markers(), plain);
    game.handle_button_event(p, direction, false);
    wait(12);
    assert.equal(sprite(p), facing);
  }

  // 1P 背对敌人时长按 Select，立即转向右侧敌人，2P 不受影响。
  game.load_state(restored);
  press([left], 16);
  wait(12);
  press([Select], 24);
  wait(12);
  assert.equal(sprite(0), 8);
  const before = x(0);
  press([left], 24, [0, 1]);
  assert.ok(x(0) < before);
  assert.equal(sprite(0) & 0x80, 0);
  assert.equal(action(0), 0x61);
  assert.equal(action(1), 3);
  press([left, A], 8);
  assert.equal(sprite(0) & 0x80, 0);
  assert.equal(action(0), 0x0f);
  wait(120);
  assert.deepEqual(all.map(sprite), [8, 0x80, 0x80, 0x80]);

  const saved = game.state();
  tap(Select, 12);
  assert.deepEqual(markers(), plain);
  press([left], 20);
  assert.equal(sprite(0) & 0x80, 0x80);
  wait(12);
  assert.equal(sprite(0), 0x80);
  game.load_state(saved);
  press([left], 20);
  assert.equal(action(0), 0x61);
  assert.deepEqual(markers(), [locked[0], ...plain.slice(1)]);

  // 2P 靠近不会抢走 1P 的目标，打中 2P 后才换人。
  game.load_state(restored);
  press([right], 72, [1]);
  wait(20);
  tap(Select, 40);
  press([left], 72, [1]);
  wait(16);
  press([down], 44, [1]);
  wait(16);
  assert.match(numberAbove(2), /6e666f/);
  const beforePunch = game.state();
  const opponent = hp(1);
  tap(A, 48);
  assert.ok(hp(1) < opponent);
  assert.match(numberAbove(1), /6e666f/);

  // 2P 已经空血，命中仍能从 3P 切换到 2P。
  game.load_state(beforePunch);
  game.write_ram(0x4c3, 0);
  tap(A, 48);
  assert.match(numberAbove(1), /6e666f/);

  // 把 2P 放到其他三人的中间，检查三枚编号和解除后的居中。
  game.load_state(restored);
  for (const [p, px, depth] of [
    [1, 256, 16],
    [2, 256, 64],
    [3, 312, 16],
  ]) {
    game.write_ram(0x6b + p, px & 255);
    game.write_ram(0x73 + p, px >> 8);
    game.write_ram(0x83 + p, depth);
  }
  tap(Select, 40, [0, 2, 3]);
  assert.match(numberAbove(1, -8), /6e666f/);
  assert.match(numberAbove(1, 0, true), /f1711f/);
  assert.match(numberAbove(1, 8, true), /999f11/);
  tap(Select, 12, [2]);
  assert.match(numberAbove(1, -4), /6e666f/);
  assert.match(numberAbove(1, 4, true), /999f11/);

  // 空血的玩家也能开启锁定，目标空血时仍能锁定和显示编号。
  game.load_state(restored);
  game.write_ram(0x4c2, 0);
  game.write_ram(0x4c3, 0);
  tap(Select, 40);
  assert.match(numberAbove(1), /6e666f/);

  // 让原版处理击倒和出局。第一次命中打空血条，继续攻击至出局才换人。
  game.load_state(restored);
  press([down], 44, [1]);
  wait(16);
  game.write_ram(0x4c3, 1);
  tap(Select, 40);
  tap(A, 48);
  assert.equal(hp(1), 0);
  assert.equal(game.read_ram(0x4a3) & 0x40, 0);
  assert.match(numberAbove(1), /6e666f/);
  for (let i = 0; i < 3; i++) tap(A, 48);
  wait(180);
  assert.equal(game.read_ram(0x4a3) & 0x40, 0x40);
  assert.match(numberAbove(2), /6e666f/);
  assert.doesNotMatch(numberAbove(1), /6e666f/);

  // 1P 和 2P 先后锁定 3P。3P 绕到左边，两人都要转身。
  game.load_state(restored);
  press([right], 84);
  wait(16);
  const beforeHit = hp(2);
  tap(A, 48);
  const afterFirst = hp(2);
  assert.ok(afterFirst < beforeHit);
  // 有实际追踪目标时，逃跑也应保留目标和头顶编号。
  const afterHit = game.state();
  tap(Select, 12);
  tap(left, 4);
  press([left], 12);
  assert.equal(action(0), 4);
  assert.equal(sprite(0) & 0x80, 0x80);
  wait(100);
  assert.equal(sprite(0), 8);
  assert.match(numberAbove(2), /6e666f/);
  game.load_state(afterHit);
  tap(Select, 40);
  press([Button.JoypadUp], 52);
  wait(12);
  press([down], 44, [1]);
  press([right], 76, [1]);
  wait(16);
  tap(A, 48, [1]);
  assert.ok(hp(2) < afterFirst);
  tap(Select, 40, [1]);
  const shared = game.state();
  assert.match(numberAbove(2, -4), /6e666f/);
  assert.match(numberAbove(2, 4), /f1788f/);
  tap(Select, 12);
  assert.match(numberAbove(2), /f1788f/);
  tap(Select, 12, [1]);
  assert.doesNotMatch(numberAbove(2), /f1788f/);
  game.load_state(shared);
  press([left], 60, [2]);
  wait(12);
  assert.deepEqual([sprite(0), sprite(1)], [0x88, 0x88]);
  assert.deepEqual(markers(), [locked[0], locked[1], plain[2], plain[3]]);
  // 1P 边走边解锁，2P 继续追踪。按住右重新开启时，1P 改锁更近的 4P。
  game.handle_button_event(0, right, true);
  tap(Select, 12);
  assert.equal(action(0), 3);
  assert.deepEqual(markers(), [plain[0], locked[1], plain[2], plain[3]]);
  assert.match(numberAbove(2), /f1788f/);
  tap(Select, 12);
  assert.equal(action(0), 0x61);
  assert.equal(sprite(0) & 0x80, 0x80);
  game.handle_button_event(0, right, false);
  wait(40);
  assert.match(numberAbove(3), /6e666f/);
  assert.match(numberAbove(2), /f1788f/);
  game.load_state(shared);
  press([left], 60, [2]);
  wait(12);
  assert.deepEqual([sprite(0), sprite(1)], [0x88, 0x88]);

  // 2P 开启时选中 4P，随后打中 3P，编号随目标转移，3P 绕到左侧时跟随。
  game.load_state(restored);
  press([left], 72);
  wait(16);
  const fourth = hp(3);
  tap(Select, 40, [1]);
  press([right], 56, [1]);
  wait(16);
  tap(A, 48, [1]);
  assert.ok(hp(3) < fourth);
  press([down], 44, [1]);
  press([right], 16, [1]);
  wait(16);
  tap(A, 48, [1]);
  assert.ok(hp(2) < beforeHit);
  assert.match(numberAbove(2), /f1788f/);
  assert.doesNotMatch(numberAbove(3), /f1788f/);
  press([left], 68, [2]);
  wait(12);
  assert.ok(x(2) < x(1) && x(1) < x(3));
  assert.equal(sprite(1), 0x88);

  // 移动中开启锁定后命中，开始追踪。对手绕到左边时向右走会后退。
  game.load_state(restored);
  press([right], 76);
  wait(16);
  press([right, Select], 8);
  wait(16);
  tap(A, 48);
  assert.ok(hp(2) < beforeHit);
  press([left], 64, [2]);
  wait(12);
  assert.equal(sprite(0), 0x88);
  press([right], 12);
  assert.equal(action(0), 0x61);

  // 复用开局站位，设置双人闯关。1P 跳过更近的 2P，误伤也不换目标。
  game.load_state(restored);
  game.write_ram(0x645, 1);
  tap(Select, 40);
  const teammate = hp(1);
  press([down], 44, [1]);
  wait(16);
  tap(A, 48);
  assert.ok(hp(1) < teammate);
  assert.match(numberAbove(2), /6e666f/);
  tap(Select, 12, [1]);
  press([left], 52, [1]);
  wait(12);
  assert.ok(x(1) < x(0));
  assert.equal(sprite(0), 8);

  // 闯关中锁住右侧 3P，举起 2P 向左投掷。两种投掷结束都应恢复面向 3P。
  game.load_state(restored);
  game.write_ram(0x645, 1);
  press([down], 44, [1]);
  wait(16);
  tap(Select, 40);
  tap(B, 32);
  tap(B, 32);
  press([right], 72);
  wait(4);
  tap(A, 32);
  assert.equal(action(0), 0x39);
  assert.equal(sprite(0) & 0x80, 0);
  press([left], 20);
  assert.equal(action(0), 0x3b);
  assert.equal(sprite(0) & 0x80, 0x80);
  wait(12);
  assert.equal(action(0), 0x39);
  assert.equal(sprite(0) & 0x80, 0x80);
  assert.deepEqual(markers()[0], locked[0]);
  assert.match(numberAbove(2), /6e666f/);
  const carrying = game.state();
  for (const button of [A, B]) {
    game.load_state(carrying);
    press([button], 8);
    assert.ok(x(1) < x(0));
    assert.equal(sprite(0) & 0x80, 0x80);
    wait(72);
    assert.ok(x(1) < x(0) && x(0) < x(2));
    assert.equal(sprite(0), 8);
    assert.match(numberAbove(2), /6e666f/);
  }

  game.free();
});
