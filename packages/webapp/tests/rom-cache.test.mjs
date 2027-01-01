import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { fetchRom } from '../src/utils/rom-cache.ts';

const first = 'https://example.com/game.zip';
const updated = 'https://example.com/game.zip?v=2';
const bytes = new Uint8Array([1, 2, 3, 4]);
const key = (request) => (typeof request === 'string' ? request : request.url);

class MemoryCache {
  responses = new Map();

  async match(request) {
    return this.responses.get(key(request))?.clone();
  }

  async put(request, response) {
    this.responses.set(key(request), response.clone());
  }
}

let cache;
let downloads;

async function download() {
  downloads++;
  return bytes;
}

function setGlobal(name, value) {
  Object.defineProperty(globalThis, name, { configurable: true, value });
}

beforeEach(() => {
  cache = new MemoryCache();
  downloads = 0;
  setGlobal('caches', { open: async () => cache });
});

test('a complete download is cached; reopening works without a network request', async () => {
  assert.deepEqual(new Uint8Array(await fetchRom(first, {}, download)), bytes);
  assert.deepEqual(new Uint8Array(await fetchRom(first, {}, () => assert.fail('unexpected download'))), bytes);
  assert.equal(downloads, 1);
  assert.equal(cache.responses.size, 1);

  await fetchRom(updated, {}, download);
  assert.equal(downloads, 2);
  assert.equal(cache.responses.size, 2);
});

test('unavailable Cache Storage or a quota error does not prevent playing', async () => {
  setGlobal('caches', { open: async () => { throw new Error('unavailable'); } });
  assert.deepEqual(new Uint8Array(await fetchRom(first, {}, download)), bytes);
  setGlobal('caches', { open: async () => cache });
  cache.put = async () => { throw new DOMException('quota exceeded', 'QuotaExceededError'); };
  assert.deepEqual(new Uint8Array(await fetchRom(first, {}, download)), bytes);
  assert.equal(downloads, 2);
  assert.equal(cache.responses.size, 0);
});

test('failed or aborted downloads are never cached', async () => {
  await assert.rejects(fetchRom(first, {}, async () => { throw new Error('HTTP 500'); }), /HTTP 500/);
  const controller = new AbortController();
  await assert.rejects(
    fetchRom(first, { signal: controller.signal }, async () => {
      controller.abort();
      return bytes;
    }),
    { name: 'AbortError' },
  );
  assert.equal(cache.responses.size, 0);
  await assert.rejects(fetchRom(first, { signal: controller.signal }, download), { name: 'AbortError' });
  assert.equal(downloads, 0);
});

test('a ROM removed by the browser is downloaded again on the next open', async () => {
  await fetchRom(first, {}, download);
  cache.responses.delete(first);
  assert.deepEqual(new Uint8Array(await fetchRom(first, {}, download)), bytes);
  assert.equal(downloads, 2);
});
