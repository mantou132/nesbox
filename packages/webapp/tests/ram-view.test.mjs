import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createAddressReader, createRamView, DataViewType, filterRamIndices } from '../src/utils/ram-view.ts';

const snapshot = (bytes, map = []) => ({ bytes: new Uint8Array(bytes), map: new Uint32Array(map) });

test('maps NES RAM and SRAM without allocating an address for every byte', () => {
  const map = new Uint32Array([0, 0x07ff, 0x6000, 0x7fff]);
  for (const stride of [1, 2, 4]) {
    const addressAt = createAddressReader(map, stride);
    assert.equal(addressAt(2048 / stride - 1), 2048 - stride);
    assert.equal(addressAt(2048 / stride), 0x6000);
    assert.equal(addressAt(10240 / stride - 1), 0x8000 - stride);
  }
  assert.equal(createAddressReader(new Uint32Array(), 4)(3), 12);
});

test('view type changes read only the snapshot bytes, including a subarray', () => {
  const bytes = new Uint8Array([99, 1, 2, 3, 4, 5, 99]).subarray(1, 6);
  const ram = { bytes, map: new Uint32Array() };
  const previous = snapshot([0, 2, 0, 4, 5]);
  const u8 = createRamView(ram, previous, DataViewType.U8);
  assert.equal(u8.data, bytes);
  assert.deepEqual([...u8.data], [1, 2, 3, 4, 5]);
  const u16 = createRamView(ram, previous, DataViewType.U16);
  assert.equal(u16.data.length, 2);
  assert.equal(u16.addressAt(1), 2);
  const u32 = createRamView(ram, previous, DataViewType.U32);
  assert.equal(u32.data.length, 1);
  const f32 = createRamView(ram, previous, DataViewType.F32);
  assert.equal(f32.data.length, 1);
});

test('search returns numeric indices and reads values only when needed', () => {
  const view = createRamView(snapshot([1, 2, 3, 4], [0, 1, 0x6000, 0x6001]), snapshot([1, 0, 3, 0]), DataViewType.U8);
  assert.deepEqual(filterRamIndices(view.data.length), [0, 1, 2, 3]);
  assert.deepEqual(
    filterRamIndices(view.data.length, (i) => view.data[i] !== view.prevData[i]),
    [1, 3],
  );
  assert.deepEqual(
    filterRamIndices(view.data.length, (i) => view.addressAt(i) >= 0x6000),
    [2, 3],
  );
  const currentAddr = new Set([0x6001]);
  assert.deepEqual(
    filterRamIndices(view.data.length, (i) => currentAddr.has(view.addressAt(i))),
    [3],
  );
});
