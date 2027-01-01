import { type Button, Player } from '@mantou/nes';
import { configure } from 'src/configure';
import { type NetplayAttempt, type Signal, SignalType } from 'src/constants';
import type { LocaleKey } from 'src/i18n/basic';
import { logger } from 'src/logger';
import { getTurnIceServers, sendSignal } from 'src/services/api';

export enum ChannelMessageType {
  CHAT_TEXT,
  KEYDOWN,
  KEYUP,
  ROLE_OFFER,
  ROLE_ANSWER,
  PING,
  POINTER_MOVE,
}

export type Role =
  | {
      userId: number;
      username: string;
      nickname: string;
    }
  | undefined;

export abstract class ChannelMessageBase {
  type: ChannelMessageType;
  timestamp: number;
  userId: number;
  username: string;
  nickname: string;

  constructor() {
    this.timestamp = Date.now();
    this.userId = configure.user!.id;
    this.username = configure.user!.username;
    this.nickname = configure.user!.nickname;
  }

  toSystemRole() {
    this.userId = 0;
    this.username = '';
    this.nickname = '';
    return this;
  }

  toString() {
    return JSON.stringify(this);
  }
}

export type SysMsg = [LocaleKey, ...string[]];
export class TextMsg extends ChannelMessageBase {
  type = ChannelMessageType.CHAT_TEXT;

  text: string;
  constructor(text: string | SysMsg) {
    super();
    this.text = typeof text === 'string' ? text : text.join('\n');
  }
}

export class PointerMoveMsg extends ChannelMessageBase {
  type = ChannelMessageType.POINTER_MOVE;

  player = Player.One;
  x = 0;
  y = 0;
  dx = 0;
  dy = 0;

  constructor(x: number, y: number, dx: number, dy: number) {
    super();
    this.x = x;
    this.y = y;
    this.dx = dx;
    this.dy = dy;
  }
}

export class KeyDownMsg extends ChannelMessageBase {
  type = ChannelMessageType.KEYDOWN;

  player = Player.One;
  button: Button;
  constructor(button: Button) {
    super();
    this.button = button;
  }
}
export class KeyUpMsg extends KeyDownMsg {
  type = ChannelMessageType.KEYUP;
}

export class RoleOffer extends ChannelMessageBase {
  type = ChannelMessageType.ROLE_OFFER;

  // null 表示踢出
  // undefined 表示自动
  roleType?: Player | null;
  constructor(roleType?: Player | null) {
    super();
    this.roleType = roleType;
  }
}

export class RoleAnswer extends ChannelMessageBase {
  type = ChannelMessageType.ROLE_ANSWER;

  roles: Partial<Record<Player, Role>>;
  constructor(roles: Partial<Record<Player, Role>>) {
    super();
    this.roles = roles;
  }
}

export class Ping extends ChannelMessageBase {
  type = ChannelMessageType.PING;

  acceptsDeflateV1 = true;
  hostQueueBytes?: number;
  prevPing?: number;
  constructor(prevPing?: number) {
    super();
    this.prevPing = prevPing;
  }
}

export type ChannelMessage = TextMsg | KeyDownMsg | KeyUpMsg | RoleOffer | RoleAnswer | Ping | PointerMoveMsg;

export type Peer = {
  conn: RTCPeerConnection;
  controller: AbortController;
  attempt?: NetplayAttempt;
};
type IceSignal = Extract<Signal, { type: SignalType.NEW_ICE_CANDIDATE }>;

const stunServer = { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] };

export function sameAttempt(a?: NetplayAttempt, b?: NetplayAttempt) {
  return a?.sessionId === b?.sessionId && a?.sequence === b?.sequence;
}

export class RTCBasic extends EventTarget {
  protected connMap = new Map<number, Peer>();
  #pendingIce: { userId: number; signal: IceSignal }[] = [];
  #turnServers: RTCIceServer[] = [];
  #turnExpires = 0;
  #turnRequest?: Promise<RTCIceServer[]>;
  channelMap = new Map<RTCPeerConnection, RTCDataChannel>();
  roles: Partial<Record<Player, Role>> = {};

  stream: MediaStream;

  deleteUser = (userId: number) => {
    const peer = this.connMap.get(userId);
    if (!peer) return;
    this.connMap.delete(userId);
    const { conn, controller, attempt } = peer;
    controller.abort();
    this.#pendingIce = this.#pendingIce.filter(
      (item) => item.userId !== userId || !sameAttempt(item.signal.attempt, attempt),
    );
    const channel = this.channelMap.get(conn);
    if (channel) {
      channel.onclose = null;
      this.channelMap.delete(conn);
      channel.close();
    }
    conn.close();
  };

  protected closeConnections() {
    this.connMap.forEach((_, id) => this.deleteUser(id));
    this.#pendingIce = [];
  }

  protected get hasTurnServers() {
    return this.#turnExpires > Date.now() && this.#turnServers.length > 0;
  }

  // Share one request across reconnects and guests in this room. Never persist credentials.
  protected async loadTurnServers() {
    const roomId = configure.user?.playing?.id;
    if (!roomId) return [];
    if (this.#turnExpires > Date.now()) return this.#turnServers;
    this.#turnRequest ??= getTurnIceServers(roomId).catch((error) => {
      if (error) logger.warn('TURN unavailable', error);
      return [];
    });
    this.#turnServers = await this.#turnRequest;
    this.#turnRequest = undefined;
    this.#turnExpires = Date.now() + (this.#turnServers.length ? 60 * 60_000 : 60_000);
    return this.#turnServers;
  }

  protected createPeer(userId: number, attempt?: NetplayAttempt): Peer {
    this.deleteUser(userId);
    const conn = new RTCPeerConnection({ iceServers: [stunServer] });
    const controller = new AbortController();
    const peer = { conn, controller, attempt };
    this.stream.getTracks().forEach((track) => conn.addTrack(track, this.stream));
    conn.addEventListener('icecandidate', ({ candidate }) => {
      if (!candidate || controller.signal.aborted) return;
      sendSignal(userId, { type: SignalType.NEW_ICE_CANDIDATE, data: candidate, attempt }, controller.signal).catch(
        (error) => {
          if (!controller.signal.aborted) logger.error(error);
        },
      );
    });
    this.connMap.set(userId, peer);
    return peer;
  }

  protected async configureTurn({ conn, controller, attempt }: Peer) {
    if (!attempt?.useTurn) return;
    const servers = await this.loadTurnServers();
    if (!servers.length || controller.signal.aborted) return;
    try {
      conn.setConfiguration({ ...conn.getConfiguration(), iceServers: [stunServer, ...servers] });
    } catch (error) {
      // A rejected relay URL must not prevent another direct attempt.
      this.#turnServers = [];
      this.#turnExpires = Date.now() + 60_000;
      logger.warn('Invalid TURN configuration', error);
    }
  }

  protected async addRemoteIce(userId: number, signal: IceSignal) {
    const peer = this.connMap.get(userId);
    if (peer?.conn.remoteDescription && sameAttempt(peer.attempt, signal.attempt)) {
      await peer.conn.addIceCandidate(signal.data);
      return;
    }
    this.#pendingIce.push({ userId, signal });
    if (this.#pendingIce.length > 128) this.#pendingIce.shift();
  }

  protected async setRemoteDescription(userId: number, peer: Peer, description: RTCSessionDescriptionInit) {
    await peer.conn.setRemoteDescription(description);
    if (peer.controller.signal.aborted) return;

    // A separate signaling request can deliver a candidate before its SDP or even its peer.
    const pending = this.#pendingIce;
    this.#pendingIce = [];
    const candidates: RTCIceCandidateInit[] = [];
    for (const item of pending) {
      if (item.userId === userId && sameAttempt(item.signal.attempt, peer.attempt)) {
        candidates.push(item.signal.data);
      } else {
        this.#pendingIce.push(item);
      }
    }
    for (const candidate of candidates) {
      if (peer.controller.signal.aborted) return;
      await peer.conn.addIceCandidate(candidate).catch(logger.error);
    }
  }

  getPlayer = (userId: number) => {
    const player = (Object.keys(this.roles) as unknown as Player[]).find((role) => this.roles[role]?.userId === userId);
    // rust 生成的 enum 值为数字
    return player !== undefined ? (Number(player) as Player) : player;
  };

  emitMessage = (detail: ChannelMessage | ArrayBuffer) => {
    this.dispatchEvent(new CustomEvent('message', { detail }));
  };

  start = async (_options: { host: number; stream: MediaStream; audio: HTMLAudioElement }) => {
    //
  };

  destroy = () => {
    //
  };

  needSendFrame = () => {
    return false;
  };

  sendFrame = (_frame: Uint8Array, _frameNum: number) => {
    //
  };

  send = (data: ChannelMessage, emit = true) => {
    this.channelMap.forEach((c) => {
      if (c.readyState === 'open') {
        c.send(data.toString());
      }
    });
    if (emit) {
      this.emitMessage(data);
    }
  };

  kickOutRole = (_userId: number) => {
    //
  };

  disablePlayer = (_player: Player) => {
    //
  };
}

const dataChannelSend = RTCDataChannel.prototype.send;
RTCDataChannel.prototype.send = function (this: RTCDataChannel, data: string | Blob | ArrayBuffer | ArrayBufferView) {
  try {
    dataChannelSend.apply(this, [data]);
  } catch {
    //
  }
};
