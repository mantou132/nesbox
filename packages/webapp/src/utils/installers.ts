import { githubRelease } from 'src/constants';

interface Release {
  tag_name: string;
  draft: boolean;
  prerelease: boolean;
  assets: { name: string; browser_download_url: string }[];
}

export const systems = { windows: 'Windows', mac: 'macOS', android: 'Android TV', linux: 'Linux' };
type System = keyof typeof systems;

const formats: Record<string, System> = {
  msi: 'windows',
  exe: 'windows',
  dmg: 'mac',
  apk: 'android',
  deb: 'linux',
  appimage: 'linux',
};

// Older builds without an architecture in the filename. Values come from the APK's lib/ directory.
const knownArchitectures = new Map([[`${githubRelease}/download/v1.0.8/nesbox.apk`, ['ARM64', 'ARMv7', 'x64']]]);

function architecture(name: string) {
  const text = name.replaceAll('_', '-');
  if (/\b(arm64|aarch64)\b/i.test(text)) return 'ARM64';
  if (/\b(x64|amd64|x86-64)\b/i.test(text)) return 'x64';
  if (/\b(armv7|armeabi-v7a)\b/i.test(text)) return 'ARMv7';
  if (/\b(ia32|i686|x86)\b/i.test(text)) return 'x86';
  if (/\buniversal\b/i.test(text)) return 'Universal';
}

interface Hints {
  platform: string;
  getHighEntropyValues: (keys: string[]) => Promise<{ architecture: string; bitness: string }>;
}

function detectSystem(platform: string, browser: Navigator): System | undefined {
  // Phones and TVs can both report Android or Linux.
  if (/Android TV|Google TV/i.test(browser.userAgent)) return 'android';
  if (/Android/i.test(platform) || /Android/i.test(browser.userAgent)) return;
  if (/Windows/i.test(platform)) return 'windows';
  if (/Mac/i.test(platform) && browser.maxTouchPoints < 2) return 'mac';
  if (/Linux/i.test(platform)) return 'linux';
}

interface Device {
  system?: System;
  arch?: string;
}

export async function detectDevice(browser: Navigator & { userAgentData?: Hints }): Promise<Device> {
  const hints = browser.userAgentData;
  const system = detectSystem(hints?.platform || browser.userAgent, browser);
  if (!system) return {};
  // Safari on Apple Silicon also reports Intel. Never infer Mac architecture from the UA.
  const fallback = system === 'mac' ? undefined : architecture(browser.userAgent);
  const info = await hints?.getHighEntropyValues(['architecture', 'bitness']).catch(() => undefined);
  if (!info || !['32', '64'].includes(info.bitness)) return { system, arch: fallback };
  if (info.architecture === 'arm') return { system, arch: info.bitness === '64' ? 'ARM64' : 'ARMv7' };
  if (info.architecture === 'x86') return { system, arch: info.bitness === '64' ? 'x64' : 'x86' };
  return { system, arch: fallback };
}

interface Installer {
  href: string;
  version: string;
  format: string;
  abis: string[];
  beta: boolean;
}

export function getInstallers(releases: Release[], device: Device) {
  const groups = new Map<System, Installer[]>();
  const seen = new Set<string>();
  let recommended: Installer | undefined;

  // Releases are newest first. Keep the latest stable and beta for each build.
  for (const release of releases) {
    if (release.draft) continue;
    for (const { name, browser_download_url: href } of release.assets) {
      const format = name.slice(name.lastIndexOf('.') + 1).toLowerCase();
      if (!Object.hasOwn(formats, format) || !href.startsWith(`${githubRelease}/download/`)) continue;
      const system = formats[format];
      const arch = architecture(name);
      const abis = knownArchitectures.get(href) ?? (arch ? [arch] : []);
      const beta = !!release.prerelease || system === 'android';
      const id = [format, ...abis, beta].join('/');
      if (seen.has(id)) continue;
      seen.add(id);

      const file = { href, format, abis, beta, version: release.tag_name };
      if (!groups.has(system)) groups.set(system, []);
      groups.get(system)!.push(file);
      if (system !== device.system || !(arch === 'Universal' || (device.arch && abis.includes(device.arch)))) continue;
      if (!recommended || (recommended.beta && !beta)) recommended = file;
    }
  }

  const platforms = [...groups].map(([system, files]) => ({ system, files }));
  if (recommended) platforms.sort((a, b) => Number(b.system === device.system) - Number(a.system === device.system));
  return { platforms, recommended };
}
