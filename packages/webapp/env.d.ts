/// <reference types="network-information-types" />

import type * as fs from '@tauri-apps/api/fs';
import type * as shell from '@tauri-apps/api/shell';
import type * as tauri from '@tauri-apps/api/tauri';
import type * as window from '@tauri-apps/api/window';

declare global {
  interface Window {
    __TAURI__?: {
      window: typeof window;
      shell: typeof shell;
      tauri: typeof tauri;
      fs: typeof fs;
    };
    launchQueue?: any;
  }

  interface Navigator {
    // https://w3c.github.io/badging
    setAppBadge?: (badge?: number) => void;
  }

  interface RTCDataChannel {
    acceptsDeflateV1?: boolean;
    clientPrevPing?: number;
  }

  // gem-ssr 和 gemkit 的源码使用，TypeScript 5.9 才有
  interface ShadowRootInit {
    clonable?: boolean;
  }
  var cookieStore: {
    set(options: { name: string; value: string; path?: string; expires?: number; sameSite?: string }): Promise<void>;
  };
}
