const cacheName = 'nesbox-rom-v1';

type Download = (url: string, init?: RequestInit) => Promise<Uint8Array<ArrayBuffer>>;

/** Cache complete ROM downloads by URL, independently of the service worker. */
export async function fetchRom(url: string, { signal }: { signal?: AbortSignal }, download: Download) {
  signal?.throwIfAborted();

  let cache: Cache | undefined;
  try {
    cache = await globalThis.caches?.open(cacheName);
    const response = await cache?.match(url);
    if (response) {
      const buffer = await response.arrayBuffer();
      signal?.throwIfAborted();
      return buffer;
    }
  } catch {
    // Cache Storage is optional and may be unavailable.
  }

  signal?.throwIfAborted();
  const bytes = await download(url, { signal });
  signal?.throwIfAborted();
  try {
    if (bytes.byteLength) await cache?.put(url, new Response(bytes));
  } catch {
    // The browser manages storage quotas and eviction. A failed cache write
    // must not prevent the downloaded ROM from playing.
  }
  signal?.throwIfAborted();
  return bytes.buffer;
}
