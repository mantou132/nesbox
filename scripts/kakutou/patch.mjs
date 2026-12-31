import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// 只校验 iNES 头、PRG 和 CHR。保留部分日版文件末尾的附加数据。
const hashes = [
  'c319ee3ade616e5d39ad90394cccf8f8979b91754c2219483a8765e4290214b3', // 汉化
  '197d501107ac9232ddbafc4a6a0e66a0d35c5c1adc3894dc9376b2119e81d674', // 日版
];

export function patch(input) {
  const rom = readFileSync(input);
  const hash = createHash('sha256').update(rom.subarray(0, 0x40010)).digest('hex');
  if (!hashes.includes(hash)) throw new Error(`不支持的 ROM 版本或已打过补丁 (SHA-256 ${hash})`);

  const source = fileURLToPath(new URL('lock.asm', import.meta.url));
  const path = resolve(input).replaceAll('"', '""');
  const result = execFileSync('64tass', [
    '--quiet',
    '--ascii', // 64tass 用此选项解析 UTF-8 源码和中文路径
    '--flat',
    '-Wno-wrap-pc',
    '-Wno-portable',
    '-D',
    `rom="${path}"`,
    '-o',
    '-',
    source,
  ]);
  // MMC3 额外的 128 KB 图形页存放头顶编号，原文件的附加数据仍放在 CHR 后。
  if (result.length !== 0x60010 || result[5] !== 32) throw new Error('生成的 ROM 长度异常');
  return Buffer.concat([result, rom.subarray(0x40010)]);
}

if (import.meta.main) {
  const [, , input, output] = process.argv;
  if (!input || !output) throw new Error('用法 node scripts/kakutou/patch.mjs 原版.nes 测试版.nes');
  writeFileSync(output, patch(input), { flag: 'wx' });
}
