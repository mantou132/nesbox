import { getDisplayKey, isMac } from 'duoyun-ui/lib/hotkeys';
import type { Modify } from 'duoyun-ui/lib/types';
import { createCacheStore } from 'duoyun-ui/lib/utils';
import {
  dispatchGlobalEvent,
  globalEvents,
  localStorageKeys,
  RTCTransportType,
  VideoFilter,
  VideoRefreshRate,
  VideoRenderMethod,
} from 'src/constants';
import type { GetAccountQuery } from 'src/generated/graphql';
import type { LoginMutation } from 'src/generated/guestgraphql';
import { applyTheme, defaultTheme, type ThemeName, themeNames } from 'src/theme';

export const defaultKeybinding = {
  Reset: 'r',
  Select: 'f',
  Start: 'h',

  Up: 'w',
  Left: 'a',
  Down: 's',
  Right: 'd',
  B: 'j',
  A: 'k',
  C: 'l',
  TurboB: 'u',
  TurboA: 'i',
  TurboC: 'o',

  Up_2: 'arrowup',
  Left_2: 'arrowleft',
  Down_2: 'arrowdown',
  Right_2: 'arrowright',
  B_2: '1',
  A_2: '2',
  C_2: '3',
  TurboB_2: '4',
  TurboA_2: '5',
  TurboC_2: '6',
  Reset_2: '7',
  Select_2: '8',
  Start_2: '9',
};

const defaultVolume = {
  hint: 0.1,
  notification: 0.5,
  game: 0.5,
};

const defaultShortcuts = {
  ROOM_SPEECH: {
    win: ['shift'],
    mac: ['shift'],
  },
  QUICK_REPLY: {
    win: ['.'],
    mac: ['.'],
  },
  OPEN_SEARCH: {
    win: ['ctrl', 'k'],
    mac: ['command', 'k'],
  },
  OPEN_HELP: {
    win: ['ctrl', 'h'],
    mac: ['command', 'h'],
  },
  OPEN_SETTINGS: {
    win: ['esc'],
    mac: ['esc'],
  },
  SCREENSHOT: {
    win: ['ctrl', 'shift', 's'],
    mac: ['command', 'shift', 's'],
  },
  SAVE_GAME_STATE: {
    win: ['ctrl', 's'],
    mac: ['command', 's'],
  },
  LOAD_GAME_STATE: {
    win: ['ctrl', 'l'],
    mac: ['command', 'l'],
  },
  OPEN_RAM_VIEWER: {
    win: ['ctrl', 'shift', 'd'],
    mac: ['command', 'shift', 'd'],
  },
  OPEN_CHEAT_SETTINGS: {
    win: ['ctrl', 'shift', 'c'],
    mac: ['command', 'shift', 'c'],
  },
};

const defaultVideoSettings = {
  render: VideoRenderMethod.PIXELATED,
  filter: VideoFilter.DEFAULT,
  refreshRate: VideoRefreshRate.AUTO,
  rtcImprove: RTCTransportType.CLIP,
};

const defaultUISettings = {
  viewTransition: false,
};

export type Cheat = { code: string; enabled: boolean; toggleKey: string; comment: string };
export type Combo = { code: string; enabled: boolean; binding: string; comment: string };

export type Settings = {
  keybinding: typeof defaultKeybinding;
  volume: typeof defaultVolume;
  shortcuts: typeof defaultShortcuts;
  video: typeof defaultVideoSettings;
  ui: typeof defaultUISettings;
  cheat: Record<number, Cheat[] | undefined>;
  combo: Record<number, Combo[] | undefined>;
  tourIndex: number;
};

export type User = Modify<LoginMutation['login']['user'], { settings: Settings }>;

const mergeSettings = <T extends Record<string, unknown>>(defaultValue: T, originValue: T) => {
  return Object.entries(defaultValue).reduce(
    (p, [k, v]) => Object.assign(p, { [k]: originValue && k in originValue ? originValue[k] : v }),
    {} as T,
  );
};
export const parseAccount = (account: GetAccountQuery['account']): User => {
  const settings: Settings = JSON.parse(account.settings || '{}');
  return {
    ...account,
    settings: {
      ...settings,
      keybinding: mergeSettings(defaultKeybinding, settings.keybinding),
      volume: mergeSettings(defaultVolume, settings.volume),
      shortcuts: mergeSettings(defaultShortcuts, settings.shortcuts),
      video: mergeSettings(defaultVideoSettings, settings.video),
      ui: mergeSettings(defaultUISettings, settings.ui),
      cheat: settings.cheat || {},
      combo: settings.combo || {},
      tourIndex: settings.tourIndex || 0,
    },
  };
};

export interface Profile {
  guest?: boolean;
  token: string;
  exp: number;
  nickname: string;
  username: string;
}

// only char
export enum SearchCommand {
  HELP = '?',
  SELECT_GAME = '#', // 没有全角半角之分
}

interface Configure {
  user?: User;
  profile?: Profile;
  authMode?: 'login' | 'register';
  screencastMode?: boolean;
  friendListState?: boolean;
  settingsState?: boolean;
  searchCommand?: SearchCommand;
  searchState?: boolean;
  sideNavState?: boolean;
  usedRelease?: number;
  openNesFile?: File;
  windowHasFocus: boolean;
  theme: ThemeName;
}

addEventListener('focus', () => {
  configure({ windowHasFocus: true });
});

addEventListener('blur', () => {
  configure({ windowHasFocus: false });
});

export const { store: configure, saveStore: saveConfigure } = createCacheStore<Configure>(
  localStorageKeys.CONFIGURE_LOCAL_STORAGE_KEY,
  {
    windowHasFocus: document.hasFocus(),
    theme: defaultTheme,
  },
  { cacheExcludeKeys: ['openNesFile', 'authMode'] },
);

export function getShortcut(command: keyof typeof defaultShortcuts, isDisplay = false) {
  const keys = configure.user?.settings.shortcuts[command][isMac ? 'mac' : 'win'];
  if (!keys) return '';
  if (isDisplay) return keys.map((key) => getDisplayKey(key)).join(' ');
  return keys.join('+');
}

export const deleteUser = () => {
  configure({ user: undefined, profile: undefined });
  saveConfigure();
};

export const toggleScreencastMode = () => {
  configure({ screencastMode: !configure.screencastMode });
};

export const toggleFriendListState = () => {
  configure({ friendListState: !configure.friendListState });
};

export const toggleSettingsState = () => {
  configure({ settingsState: !configure.settingsState });
  if (!configure.settingsState) dispatchGlobalEvent(globalEvents.CLOSE_SETTINGS, null);
};

export const toggleSideNavState = (sideNavState = !configure.sideNavState) => {
  configure({ sideNavState });
};

export const toggleSearchState = () => {
  configure({
    searchState: !configure.searchState,
    searchCommand: configure.searchState ? undefined : configure.searchCommand,
  });
};

export const setSearchCommand = (command: SearchCommand | null) => {
  configure({ searchCommand: command || undefined, searchState: true });
};

export const setNesFile = (file?: File) => {
  configure({ openNesFile: file });
};

export const navStore = createStore({
  room: false,
});

// Older installations may still have the removed "default" theme in local storage.
if (!Object.hasOwn(themeNames, configure.theme)) configure({ theme: defaultTheme });
applyTheme(configure.theme);

export function changeTheme(theme: ThemeName) {
  configure({ theme });
  applyTheme(theme);
}
