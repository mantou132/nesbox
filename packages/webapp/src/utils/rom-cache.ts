const cacheName = 'nesbox-rom-v1';
const maxBytes = 512 * 1024 * 1024;
type AccessTimes = Record<string, number>;

function readAccess(): AccessTimes {
  try {
    const access = JSON.parse(localStorage.getItem(cacheName) || '{}');
    return access && typeof access === 'object' && !Array.isArray(access) ? access : {};
  } catch {
    return {};
  }
}

function writeAccess(access: AccessTimes) {
  try {
    localStorage.setItem(cacheName, JSON.stringify(access));
  } catch {
    // ROM caching can still work without localStorage (FIFO fallback).
  }
}

function touch(url: string) {
  const access = readAccess();
  access[url] = Date.now();
  writeAccess(access);
}

async function storeRom(cache: Cache, url: string, bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal) {
  if (!bytes.byteLength || bytes.byteLength > maxBytes || signal?.aborted) return;

  const access = readAccess();
  const entries = await Promise.all(
    (await cache.keys()).filter((key) => key.url !== url).map(async (key) => ({
      url: key.url,
      size: Number((await cache.match(key))?.headers.get('Content-Length')) || 0,
    })),
  );
  entries.sort((a, b) => (access[a.url] || 0) - (access[b.url] || 0));

  let total = bytes.byteLength + entries.reduce((sum, entry) => sum + entry.size, 0);
  const remaining = new Set(entries.map((entry) => entry.url));
  for (const entry of entries) {
    if (total <= maxBytes || signal?.aborted) break;
    if (await cache.delete(entry.url)) {
      total -= entry.size;
      remaining.delete(entry.url);
    }
  }

  if (signal?.aborted || total > maxBytes) return;
  await cache.put(url, new Response(bytes, { headers: { 'Content-Length': String(bytes.byteLength) } }));

  // Keep only access metadata for ROMs still in this cache.
  const recent = readAccess();
  remaining.add(url);
  for (const key of Object.keys(recent)) {
    if (!remaining.has(key)) delete recent[key];
  }
  recent[url] = Date.now();
  writeAccess(recent);
}

// Serialize eviction and insertion within a document, and across tabs where Web Locks is available.
let pendingWrite = Promise.resolve();
function saveRom(cache: Cache, url: string, bytes: Uint8Array<ArrayBuffer>, signal?: AbortSignal) {
  const write = pendingWrite.then(() => {
    const save = () => storeRom(cache, url, bytes, signal);
    return globalThis.navigator?.locks ? navigator.locks.request(cacheName, save) : save();
  });
  pendingWrite = write.catch(() => {});
  return write;
}

type Download = (url: string, init?: RequestInit) => Promise<Uint8Array<ArrayBuffer>>;

/** Cache only complete ROM downloads by their full URL, independently of the service worker. */
export async function fetchRom(url: string, { signal }: { signal?: AbortSignal }, download: Download) {
  signal?.throwIfAborted();

  // Fragments are not part of the fetched resource; preserve the full path and query.
  const key = new URL(url);
  key.hash = '';
  const cacheUrl = key.href;

  let cache: Cache | undefined;
  try {
    cache = await globalThis.caches?.open(cacheName);
    const response = await cache?.match(cacheUrl);
    if (response) {
      const buffer = await response.arrayBuffer();
      signal?.throwIfAborted();
      touch(cacheUrl);
      return buffer;
    }
  } catch {
    // Storage may be unavailable or a cached response may be unreadable.
  }

  signal?.throwIfAborted();
  const bytes = await download(url, { signal });
  signal?.throwIfAborted();
  try {
    if (cache) await saveRom(cache, cacheUrl, bytes, signal);
  } catch {
    // A quota or cache error must not prevent the downloaded ROM from playing.
  }
  signal?.throwIfAborted();
  return bytes.buffer;
}
