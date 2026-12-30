import type { Nes } from '@mantou/nes';

// A WASI reactor with no filesystem, environment variables or network access.
function createWasi(memory: () => WebAssembly.Memory) {
  const view = () => new DataView(memory().buffer);
  return {
    environ_sizes_get(count: number, size: number) {
      view().setUint32(count, 0, true);
      view().setUint32(size, 0, true);
      return 0;
    },
    environ_get: () => 0,
    sched_yield: () => 0,
    clock_time_get(id: number, _precision: bigint, result: number) {
      if (id !== 0 && id !== 1) return 28; // EINVAL
      const ms = id === 0 ? Date.now() : performance.now();
      view().setBigUint64(result, BigInt(Math.floor(ms * 1e6)), true);
      return 0;
    },
    random_get(ptr: number, len: number) {
      const bytes = new Uint8Array(memory().buffer, ptr, len);
      for (let i = 0; i < bytes.length; i += 65536) crypto.getRandomValues(bytes.subarray(i, i + 65536));
      return 0;
    },
    fd_write(fd: number, iovs: number, count: number, written: number) {
      if (fd !== 1 && fd !== 2) return 8; // EBADF
      const data = view();
      const decoder = new TextDecoder();
      let text = '';
      let size = 0;
      for (let i = 0; i < count; i++) {
        const ptr = data.getUint32(iovs + i * 8, true);
        const len = data.getUint32(iovs + i * 8 + 4, true);
        text += decoder.decode(new Uint8Array(data.buffer, ptr, len), { stream: true });
        size += len;
      }
      console.log(text + decoder.decode());
      data.setUint32(written, size, true);
      return 0;
    },
    proc_exit(code: number) {
      throw new Error(`WASI exit ${code}`);
    },
  };
}

export async function loadWasmGame(module: WebAssembly.Module): Promise<Nes> {
  let memory: WebAssembly.Memory;
  const { exports } = await WebAssembly.instantiate(module, { wasi_snapshot_preview1: createWasi(() => memory) });
  const version = exports.nesbox_abi_version;
  if (typeof version !== 'function' || version() !== 1) throw new Error('Unsupported NESBox ABI');
  if (!(exports.memory instanceof WebAssembly.Memory)) throw new Error('Missing NESBox memory');
  memory = exports.memory;
  // Bind once so missing functions fail at load time, before the first frame.
  function bind(name: string) {
    const fn = exports[`nesbox_${name}`];
    if (typeof fn !== 'function') throw new Error(`Missing NESBox export nesbox_${name}`);
    return fn as (...args: number[]) => number;
  }

  const init = bind('init');
  const width = bind('width');
  const height = bind('height');
  const frame = bind('frame');
  const buffer = bind('buffer');
  const decode = bind('decode_qoi');
  const sound = bind('sound');
  const setSound = bind('set_sound');
  const audio = bind('audio');
  const button = bind('button');

  const game: Nes = {
    mem: () => memory,
    width,
    height,
    clock_frame: bind('tick'),
    frame: (qoi, whole) => frame(Number(qoi), Number(whole)),
    frame_len: () => width() * height() * 4,
    qoi_frame: bind('qoi'),
    qoi_frame_len: bind('qoi_len'),
    decode_qoi(bytes) {
      const ptr = buffer(bytes.length);
      new Uint8Array(memory.buffer, ptr, bytes.length).set(bytes);
      return decode();
    },
    decode_qoi_len: bind('buffer_len'),
    sound: () => !!sound(),
    set_sound: (on) => setSound(Number(on)),
    audio_callback(out) {
      const ptr = audio();
      out.set(new Float32Array(memory.buffer, ptr, out.length));
    },
    handle_button_event: (player, key, pressed) => button(player, key, Number(pressed)),
    handle_motion_event: bind('motion'),
    rotate: () => false,
    reset() {
      const enabled = sound();
      init();
      setSound(enabled);
    },
    // Room saves are keyed by the exact ROM. Copy before the next tick can mutate memory.
    state: () => new Uint8Array(memory.buffer.slice(0)),
    load_state(state) {
      const extra = state.byteLength - memory.buffer.byteLength;
      if (extra > 0) memory.grow(Math.ceil(extra / 65536));
      new Uint8Array(memory.buffer).set(state);
    },
    ram: () => new Uint8Array(),
    ram_map: () => new Uint32Array(),
    read_ram: () => 0,
    write_ram() {},
    load_rom() {},
    free() {},
  };
  init();
  return game;
}
