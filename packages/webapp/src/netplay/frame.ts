import { deflateSync, inflateSync } from 'fflate';

// Raw frames start with "qoif". Compressed frames start with a version byte
// and a 24-bit big-endian length including the four crop coordinates.
const deflateV1 = 0xd1;
const minBytes = 1024;
const maxBytes = 1024 * 1024;

export function packFrame(frame: Uint8Array) {
  if (frame.length < minBytes || frame.length > maxBytes) return frame;

  const compressed = deflateSync(frame, { level: 1 });
  if (compressed.length + 4 >= frame.length) return frame;

  const packet = new Uint8Array(compressed.length + 4);
  new DataView(packet.buffer).setUint32(0, frame.length);
  packet[0] = deflateV1;
  packet.set(compressed, 4);
  return packet;
}

export function unpackFrame(packet: ArrayBuffer) {
  const bytes = new Uint8Array(packet);
  if (bytes[0] !== deflateV1) return packet;
  if (bytes.length <= 4) return;

  const length = new DataView(packet).getUint32(0) & 0xffffff;
  if (length < minBytes || length > maxBytes || length <= bytes.length) return;

  try {
    // Supply a bounded output buffer instead of trusting the compressed stream.
    const out = new Uint8Array(length);
    const frame = inflateSync(bytes.subarray(4), { out });
    if (frame.length === length && new DataView(out.buffer).getUint32(0) === 0x716f6966) return out.buffer;
  } catch {
    // Discard malformed packets before they reach the emulator.
  }
}
