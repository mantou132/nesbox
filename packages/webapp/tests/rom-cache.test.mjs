import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { fetchRom } from '../src/utils/rom-cache.ts';

const cacheName = 'nesbox-rom-v1';
const first = 'https://example.com/game.zip';
const second = 'https://example.com/other.zip';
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

  async keys() {
    return Array.from(this.responses.keys(), (url) => new Request(url));
  }

  async delete(request) {
    return this.responses.delete(key(request));
  }
}

let cache;
let storage;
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
  storage = new Map();
  downloads = 0;
  setGlobal('caches', { open: async () => cache });
  setGlobal('localStorage', {
    getItem: (name) => storage.get(name) ?? null,
    setItem: (name, value) => storage.set(name, value),
  });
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

test('evicts the least recently used ROM once cached bytes exceed 512 MiB', async () => {
  // Model two 256 MiB entries using their size metadata, without allocating 512 MiB in a test.
  const metadata = { headers: { 'Content-Length': String(256 * 1024 * 1024) } };
  await cache.put(first, new Response(bytes, metadata));
  await cache.put(second, new Response(bytes, metadata));
  storage.set(cacheName, JSON.stringify({ [first]: 1, [second]: 2 }));

  await fetchRom(first, {}, () => assert.fail('unexpected download'));
  await fetchRom(updated, {}, download);
  assert.equal(cache.responses.has(first), true);
  assert.equal(cache.responses.has(second), false);
  assert.equal(cache.responses.has(updated), true);
  assert.equal(downloads, 1);
});
