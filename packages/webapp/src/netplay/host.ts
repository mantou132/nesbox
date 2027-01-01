/**
 * 未实现 https://docs.libretro.com/development/retroarch/netplay/
 */

import { Player } from '@mantou/nes';
import { configure } from 'src/configure';
import { globalEvents, type NetplayAttempt, RTCTransportType, type SignalDetail, SignalType } from 'src/constants';
import { logger } from 'src/logger';
import {
  type ChannelMessage,
  ChannelMessageType,
  type KeyDownMsg,
  type Ping,
  type PointerMoveMsg,
  type Role,
  RoleAnswer,
  RoleOffer,
  RTCBasic,
  TextMsg,
} from 'src/netplay/common';
import { packFrame } from 'src/netplay/frame';
import { sendSignal } from 'src/services/api';

export class RTCHost extends RTCBasic {
  #lastOffers = new Map<string, number>();

  #setRoles = (userId: number, msg: RoleOffer) => {
    const role: Role = { userId, username: msg.username, nickname: msg.nickname };
    const player = this.getPlayer(userId);

    if (msg.roleType === null) {
      // leave
      delete this.roles[player!];
    } else if ([Player.Two, Player.Three, Player.Four].includes(msg.roleType!) && !this.roles[msg.roleType!]) {
      // join
      delete this.roles[player!];
      this.roles[msg.roleType!] = role;
    } else {
      // auto
      if (player === undefined) {
        if (!this.roles[Player.Two]) {
          this.roles[Player.Two] = role;
        } else if (!this.roles[Player.Three]) {
          this.roles[Player.Three] = role;
        } else if (!this.roles[Player.Four]) {
          this.roles[Player.Four] = role;
        }
      }
    }
  };

  #emitAnswer = () => {
    const roleAnswer = new RoleAnswer(this.roles);
    this.channelMap.forEach((channel) => channel.send(roleAnswer.toString()));
    this.emitMessage(roleAnswer);
  };

  #onDataChannel = (userId: number, conn: RTCPeerConnection, channel: RTCDataChannel) => {
    channel.onopen = () => {
      if (this.connMap.get(userId)?.conn !== conn) return;
      this.channelMap.set(conn, channel);

      channel.onclose = () => {
        if (this.connMap.get(userId)?.conn !== conn) return;
        const nickname = Object.values(this.roles).find((role) => role?.userId === userId)?.nickname || '';

        this.deleteUser(userId);
        delete this.roles[this.getPlayer(userId)!];
        this.#emitAnswer();

        const textMsg = new TextMsg(['page.room.leaveRoomMsg', nickname]).toSystemRole();
        this.channelMap.forEach((channel) => channel.send(textMsg.toString()));
        this.emitMessage(textMsg);
      };
    };
    channel.onmessage = ({ data }: MessageEvent<string>) => {
      if (this.connMap.get(userId)?.conn !== conn) return;
      const msg = JSON.parse(data) as ChannelMessage;
      switch (msg.type) {
        case ChannelMessageType.CHAT_TEXT:
          this.channelMap.forEach((channel, item) => item !== conn && channel.send(data));
          this.emitMessage(msg);
          break;
        case ChannelMessageType.KEYDOWN:
        case ChannelMessageType.KEYUP:
        case ChannelMessageType.POINTER_MOVE: {
          const player = this.getPlayer(userId);
          if (player !== undefined) {
            this.emitMessage({ ...msg, player } as KeyDownMsg | PointerMoveMsg);
          }
          break;
        }
        case ChannelMessageType.ROLE_OFFER:
          this.#setRoles(userId, msg as RoleOffer);
          this.#emitAnswer();
          break;
        case ChannelMessageType.PING:
          channel.send(JSON.stringify({ ...msg, hostQueueBytes: channel.bufferedAmount }));
          channel.acceptsDeflateV1 = (msg as Ping).acceptsDeflateV1 === true;
          channel.clientPrevPing = (msg as Ping).prevPing;
          break;
      }
    };
  };

  #onOffer = async (userId: number, offer: RTCSessionDescriptionInit, attempt?: NetplayAttempt) => {
    // Offers can arrive out of order, even after the previous channel has closed.
    if (attempt) {
      const key = `${userId}:${attempt.sessionId}`;
      if (attempt.sequence <= (this.#lastOffers.get(key) ?? 0)) return;
      this.#lastOffers.set(key, attempt.sequence);
      if (this.#lastOffers.size > 128) this.#lastOffers.delete(this.#lastOffers.keys().next().value!);
    }
    const peer = this.createPeer(userId, attempt);
    const { conn, controller } = peer;
    conn.addEventListener('datachannel', ({ channel }) => this.#onDataChannel(userId, conn, channel));
    try {
      await Promise.all([this.setRemoteDescription(userId, peer, offer), this.configureTurn(peer)]);
      if (controller.signal.aborted) return;
      await conn.setLocalDescription(await conn.createAnswer());
      if (controller.signal.aborted) return;
      await sendSignal(userId, { type: SignalType.ANSWER, data: conn.localDescription!, attempt }, controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return;
      this.deleteUser(userId);
      logger.error(error);
    }
  };

  #onSignal = async (event: CustomEvent<SignalDetail>) => {
    const { userId, signal } = event.detail;
    try {
      switch (signal.type) {
        case SignalType.OFFER:
          await this.#onOffer(userId, signal.data, signal.attempt);
          break;
        case SignalType.NEW_ICE_CANDIDATE:
          await this.addRemoteIce(userId, signal);
          break;
      }
    } catch (err) {
      logger.error(err);
    }
  };

  start = async ({ stream }: { host: number; stream: MediaStream; audio: HTMLAudioElement }) => {
    this.roles = {
      [Player.One]: {
        userId: configure.user!.id,
        username: configure.user!.username,
        nickname: configure.user!.nickname,
      },
    };
    this.stream = stream;

    this.emitMessage(new RoleAnswer(this.roles));

    addEventListener(globalEvents.SIGNAL, this.#onSignal);
  };

  destroy = () => {
    this.closeConnections();
    this.#lastOffers.clear();
    removeEventListener(globalEvents.SIGNAL, this.#onSignal);
  };

  needSendFrame = () => {
    return !!this.channelMap.size;
  };

  sendFrame = (frame: Uint8Array, frameNum: number) => {
    if (!frame.length) return;
    if (configure.user?.settings.video.rtcImprove !== RTCTransportType.CLIP && frameNum % 2 !== 0) return;

    // Compress at most once per frame, even in rooms with several guests.
    let packed: Uint8Array | undefined;
    this.channelMap.forEach((channel) => {
      if (channel.clientPrevPing === undefined) return;
      if (channel.acceptsDeflateV1) {
        packed ??= packFrame(frame);
        channel.send(packed);
      } else {
        channel.send(frame);
      }
    });
  };

  kickOutRole = (userId: number) => {
    this.#setRoles(userId, new RoleOffer(null));
    this.send(new RoleAnswer(this.roles));
  };

  disablePlayer = (player: Player) => {
    if (this.roles[player]) {
      delete this.roles[player];
    } else {
      this.roles[player] = { userId: 0, nickname: '', username: '' };
    }
    this.send(new RoleAnswer(this.roles));
  };
}
