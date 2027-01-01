import { Player } from '@mantou/nes';
import { configure } from 'src/configure';
import { globalEvents, type SignalDetail, SignalType } from 'src/constants';
import { logger } from 'src/logger';
import {
  type ChannelMessage,
  ChannelMessageType,
  type Peer,
  Ping,
  RoleAnswer,
  RoleOffer,
  RTCBasic,
  sameAttempt,
  TextMsg,
} from 'src/netplay/common';
import { NetplayDiagnostics } from 'src/netplay/diagnostics';
import { unpackFrame } from 'src/netplay/frame';
import { sendSignal } from 'src/services/api';

export const pingStore = createStore<{ ping?: number; diagnostics?: NetplayDiagnostics }>({});

export class RTCClient extends RTCBasic {
  #diagnostics = new NetplayDiagnostics();
  #sessionId = crypto.randomUUID();
  #sequence = 0;
  #host = 0;
  #connectionTimer = 0;
  #turnTimer = 0;
  #restartTimer = 0;
  #pingTimer = 0;
  #retryDelay = 0;
  #audio: HTMLAudioElement;

  #tryTurn = async (peer: Peer) => {
    const { conn, controller } = peer;
    const pending = () =>
      !controller.signal.aborted && !this.channelMap.has(conn) && conn.connectionState !== 'connected';
    if (!pending()) return;
    const servers = await this.loadTurnServers();
    if (pending() && (servers.length || conn.connectionState === 'failed')) this.#restart();
  };

  #onSignal = async (event: CustomEvent<SignalDetail>) => {
    const { signal, userId } = event.detail;
    const peer = this.connMap.get(this.#host);
    if (userId !== this.#host || !peer || (signal.attempt && !sameAttempt(signal.attempt, peer.attempt))) return;
    try {
      switch (signal.type) {
        case SignalType.ANSWER:
          if (peer.conn.signalingState === 'have-local-offer') {
            await this.setRemoteDescription(userId, peer, signal.data);
            // Keep the direct attempt alive while looking up the optional relay.
            if (!peer.controller.signal.aborted && !peer.attempt?.useTurn && !this.channelMap.has(peer.conn)) {
              this.#turnTimer = window.setTimeout(() => this.#tryTurn(peer), 5000);
            }
          }
          break;
        case SignalType.NEW_ICE_CANDIDATE:
          await this.addRemoteIce(userId, { ...signal, attempt: peer.attempt });
          break;
      }
    } catch (err) {
      if (!peer.controller.signal.aborted) logger.error(err);
    }
  };

  #startClient = async () => {
    const attempt = { sessionId: this.#sessionId, sequence: ++this.#sequence, useTurn: this.hasTurnServers };
    const peer = this.createPeer(this.#host, attempt);
    const { conn, controller } = peer;
    const restart = () => {
      if (!controller.signal.aborted) this.#restart();
    };
    this.#connectionTimer = window.setTimeout(restart, 20_000);

    /**
     * 不按顺序接收消息的问题
     * 1. 帧可能乱序，可以在帧数据上添加帧数，但需要复制内存（性能消耗多少？）
     * 2. ping 值不准确
     */
    const channel = conn.createDataChannel('msg', { ordered: false });
    channel.binaryType = 'arraybuffer';
    channel.onopen = () => {
      if (controller.signal.aborted) return;
      clearTimeout(this.#connectionTimer);
      clearTimeout(this.#turnTimer);
      this.#retryDelay = 0;
      channel.onclose = restart;
      this.channelMap.set(conn, channel);
      // 也许是重连
      this.send(new RoleOffer(this.getPlayer(configure.user!.id)));

      const textMsg = new TextMsg(['page.room.enterRoomMsg', configure.user!.nickname]).toSystemRole();
      this.send(textMsg);

      this.#diagnostics.connected();
      pingStore({ diagnostics: this.#diagnostics });
      this.#sendPing();
    };
    channel.onmessage = ({ data }: MessageEvent<string | ArrayBuffer>) => {
      if (controller.signal.aborted) return;
      if (typeof data === 'string') {
        const msg = JSON.parse(data) as ChannelMessage;
        switch (msg.type) {
          case ChannelMessageType.PING: {
            const ping = Date.now() - msg.timestamp;
            this.#diagnostics.reply(ping, (msg as Ping).hostQueueBytes);
            pingStore({ ping });
            break;
          }
          case ChannelMessageType.ROLE_ANSWER:
            this.roles = (msg as RoleAnswer).roles;
            this.emitMessage(msg);
            break;
          default:
            this.emitMessage(msg);
            break;
        }
      } else {
        const frame = unpackFrame(data);
        if (!frame) return;
        this.#diagnostics.frame(data.byteLength, frame.byteLength);
        this.emitMessage(frame);
      }
    };

    conn.addEventListener('connectionstatechange', () => {
      if (conn.connectionState === 'failed') {
        if (!attempt.useTurn && !this.channelMap.has(conn)) this.#tryTurn(peer);
        else restart();
        return;
      }
      if (!this.channelMap.has(conn)) return;
      if (conn.connectionState === 'connected') clearTimeout(this.#connectionTimer);
      if (conn.connectionState === 'disconnected') {
        clearTimeout(this.#connectionTimer);
        this.#connectionTimer = window.setTimeout(restart, 5000);
      }
    });

    conn.addEventListener('icecandidateerror', (event) => {
      logger.error(event);
    });

    conn.addEventListener('track', ({ streams }) => {
      if (controller.signal.aborted) return;
      this.#audio.srcObject = streams[0];
      if (this.#audio.paused) {
        this.#audio.muted = true;
        this.#audio.play().catch(() => {
          //
        });
      }
    });

    try {
      await this.configureTurn(peer);
      if (controller.signal.aborted) return;
      await conn.setLocalDescription(await conn.createOffer());
      if (controller.signal.aborted) return;
      await sendSignal(
        this.#host,
        { type: SignalType.OFFER, data: conn.localDescription!, attempt },
        controller.signal,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      logger.error(error);
      restart();
    }
  };

  #sendPing = () => {
    this.channelMap.forEach((channel, conn) => this.#diagnostics.sample(conn, channel));
    this.send(new Ping(pingStore.ping), false);
    this.#pingTimer = window.setTimeout(this.#sendPing, 1000);
  };

  #restart = () => {
    logger.info('rtc restarting...');
    if (configure.user && this.roles[Player.One]) {
      delete this.roles[Player.One];
      this.emitMessage(new RoleAnswer(this.roles));
    }
    this.destroy();
    if (!configure.user?.playing) return;
    const delay = this.#retryDelay;
    this.#retryDelay = delay ? Math.min(2 * delay, 8000) : 1000;
    this.#restartTimer = window.setTimeout(() => {
      if (configure.user?.playing) this.start({ host: this.#host, stream: this.stream, audio: this.#audio });
    }, delay);
  };

  start = async ({ host, stream, audio }: { host: number; stream: MediaStream; audio: HTMLAudioElement }) => {
    this.#audio = audio;
    this.#host = host;

    // 发送空流，以便建立起对等链接
    this.stream = stream;

    addEventListener(globalEvents.SIGNAL, this.#onSignal);
    await this.#startClient();
  };

  destroy = () => {
    this.closeConnections();
    removeEventListener(globalEvents.SIGNAL, this.#onSignal);

    clearTimeout(this.#connectionTimer);
    clearTimeout(this.#turnTimer);
    clearTimeout(this.#restartTimer);
    clearTimeout(this.#pingTimer);
    pingStore({ ping: undefined, diagnostics: undefined });
  };
}
