export const DataViewType = {
  U8: 'u8',
  U16: 'u16',
  U32: 'u32',
  F32: 'f32',
} as const;
export type DataViewType = (typeof DataViewType)[keyof typeof DataViewType];

type Snapshot = { bytes: Uint8Array; map: Uint32Array };

function getData(bytes: Uint8Array, type: DataViewType) {
  if (type === DataViewType.U8) return bytes;
  const Ctor = type === DataViewType.U16 ? Uint16Array : type === DataViewType.U32 ? Uint32Array : Float32Array;
  const stride = Ctor.BYTES_PER_ELEMENT;
  // Use only the provided bytes, including when a snapshot is a subarray.
  if (bytes.byteOffset % stride) bytes = bytes.slice();
  return new Ctor(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / stride));
}

export function createAddressReader(map: Uint32Array, stride: number) {
  if (!map.length) return (index: number) => index * stride;
  const ranges: { index: number; start: number; count: number }[] = [];
  let nextIndex = 0;
  for (let i = 0; i < map.length; i += 2) {
    const start = map[i];
    const end = map[i + 1];
    if (end === undefined || end < start) throw new Error('ram map error');
    const count = Math.floor((end - start) / stride) + 1;
    ranges.push({ index: nextIndex, start, count });
    nextIndex += count;
  }
  return (index: number) => {
    // Usually one or two mapped ranges; support sparse maps without an address per byte.
    for (let i = ranges.length - 1; i >= 0; i--) {
      const range = ranges[i];
      if (index >= range.index) {
        if (index >= range.index + range.count) break;
        return range.start + (index - range.index) * stride;
      }
    }
    throw new Error('ram map error');
  };
}

export function createRamView(ram: Snapshot, prevRam: Snapshot, type: DataViewType) {
  const data = getData(ram.bytes, type);
  return {
    data,
    prevData: getData(prevRam.bytes, type),
    addressAt: createAddressReader(ram.map, data.BYTES_PER_ELEMENT),
  };
}

// Tap List accepts an array and builds its own keys. Keep only numeric indices,
// never materialize a Row object for every address.
export function filterRamIndices(length: number, matches?: (index: number) => boolean) {
  if (!matches) return Array.from({ length }, (_, index) => index);
  const result: number[] = [];
  for (let index = 0; index < length; index++) {
    if (matches(index)) result.push(index);
  }
  return result;
}
