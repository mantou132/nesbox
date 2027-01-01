import { mediaQuery } from '@mantou/gem/helper/mediaquery';
import type { Button, Player } from '@mantou/nes';
import { isMtApp } from '@nesbox/mtapp';
import type { ValueOf } from 'duoyun-ui/lib/types';
import type { GamepadBtnIndex } from 'src/gamepad';

export const RELEASE = Number(process.env.RELEASE);
export const COMMAND = process.env.COMMAND as 'serve' | 'build';

export const isTauriMacApp = navigator.appName === 'nesbox-macos';
export const isTauriWinApp = navigator.appName === 'nesbox-windows';
export const isApp = window.__TAURI__ || mediaQuery.isPWA || isMtApp;
export const isSafari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);

export const githubRepo = 'mantou132/nesbox';
export const githubUrl = `https://github.com/${githubRepo}`;
export const githubIssue = `${githubUrl}/issues`;
export const githubRelease = `${githubUrl}/releases`;

export const paramKeys = {
  ROOM_ID: 'rid',
  GAME_ID: 'gid',
};

export const viewTransitionName = {
  PREVIEW: 'game-preview',
  HEADER: 'main-header',
  MAIN: 'main',
};

export const gameStateType = {
  WASM: 'wasm-memory',
  NORMAL: 'normal',
};

export const globalEvents = {
  SIGNAL: 'signal',
  VOICE_SIGNAL: 'voice-signal',
  PRESS_BUTTON: 'pressbutton',
  RELEASE_BUTTON: 'releasebutton',
  PRESS_HOST_BUTTON_INDEX: 'pressbutton-index',
  RELEASE_HOST_BUTTON_INDEX: 'releasebutton-index',
  CLOSE_SETTINGS: 'close-settings',
} as const;

interface CustomEventDetailMap {
  [globalEvents.SIGNAL]: SignalDetail;
  [globalEvents.VOICE_SIGNAL]: VoiceSignalDetail;
  [globalEvents.PRESS_BUTTON]: CustomGamepadButton;
  [globalEvents.RELEASE_BUTTON]: CustomGamepadButton;
  [globalEvents.PRESS_HOST_BUTTON_INDEX]: GamepadBtnIndex;
  [globalEvents.RELEASE_HOST_BUTTON_INDEX]: GamepadBtnIndex;
  [globalEvents.CLOSE_SETTINGS]: null;
}

export function dispatchGlobalEvent<K extends ValueOf<typeof globalEvents>, T = CustomEventDetailMap[K]>(
  type: K,
  detail: T,
) {
  dispatchEvent(new CustomEvent<T>(type, { detail }));
}

declare global {
  function addEventListener<K extends ValueOf<typeof globalEvents>>(
    type: K,
    listener: (this: Window, ev: CustomEvent<CustomEventDetailMap[K]>) => any,
    options?: boolean | AddEventListenerOptions,
  ): void;
}

export type CustomGamepadButton = {
  player: Player;
  btn: Button;
};

export enum SignalType {
  OFFER = 'offer',
  ANSWER = 'answer',
  NEW_ICE_CANDIDATE = 'new-ice-candidate',
}

// Older clients send neither the room session ID nor a reconnect sequence.
export type NetplayAttempt = { sessionId: string; sequence: number; useTurn?: boolean };
export type Signal = { attempt?: NetplayAttempt } & (
  | { type: SignalType.OFFER | SignalType.ANSWER; data: RTCSessionDescriptionInit }
  | { type: SignalType.NEW_ICE_CANDIDATE; data: RTCIceCandidateInit }
);

export type SignalDetail = {
  userId: number;
  signal: Signal;
};

export type VoiceSignalDetail = {
  roomId: number;
  signal: (RTCSessionDescriptionInit & { senderTrackIds: string[] }) | RTCIceCandidateInit;
};

export enum BcMsgType {
  RAM_REQ = 'ram-req',
  RAM_RES = 'ram-res',
}

export type Ram = {
  map: Uint32Array;
  bytes: Uint8Array;
};

export type BcMsgEvent = {
  id: string;
  type: BcMsgType;
  data?: Ram;
};

export const queryKeys = {
  RECENT_GAMES: 'recent',
  REDIRECT_URI: 'redirect_uri',
  JOIN_ROOM: 'join_room',
  ROOM_FROM: 'room_from',
  GAME_KIND: 'game_kind',
  GAME_PLAYER: 'game_player',
  GAME_SERIES: 'game_series',
};

// clean outdate cache data
['configure_v3', 'configure_v4'].forEach((key) => localStorage.removeItem(key));
export const localStorageKeys = {
  CONFIGURE_LOCAL_STORAGE_KEY: 'configure_v6',
  STORE_LOCAL_STORAGE_KEY: 'store_v2',
  FRIEND_CHAT_STORAGE_KEY: 'friend_chat_v2',
};

// https://developer.mozilla.org/en-US/docs/Web/CSS/image-rendering
export enum VideoRenderMethod {
  SMOOTH = 'auto',
  PIXELATED = 'pixelated',
}

export enum VideoFilter {
  DEFAULT = 'default',
  NTSC = 'NTSC',
  CRT = 'CRT',
}

export enum VideoRefreshRate {
  AUTO = 'auto',
  FIXED = 'fixed',
  SYNC = 'sync',
}

export enum RTCTransportType {
  CLIP = 'clip',
  REDUCE = 'reduce',
}
