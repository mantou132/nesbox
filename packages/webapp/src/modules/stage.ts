import { state } from '@mantou/gem';
import { agentTool } from '@mantou/gemkit';
import { Button, type Nes, Player } from '@mantou/nes';
import { changeLoading, waitLoading } from 'duoyun-ui/elements/wait';
import { hotkeys } from 'duoyun-ui/lib/hotkeys';
import { clamp } from 'duoyun-ui/lib/number';
import { isNotNullish } from 'duoyun-ui/lib/types';
import JSZip from 'jszip';
import { configure } from 'src/configure';
import {
  type CustomGamepadButton,
  gameStateType,
  globalEvents,
  RTCTransportType,
  VideoFilter,
  VideoRenderMethod,
} from 'src/constants';
import type { NesboxCanvasElement } from 'src/elements/canvas';
import { ScGamePlatform } from 'src/generated/graphql';
import { logger } from 'src/logger';
import type { MRoomChatElement } from 'src/modules/room-chat';
import { RTCClient } from 'src/netplay/client';
import {
  type ChannelMessage,
  ChannelMessageType,
  KeyDownMsg,
  KeyUpMsg,
  PointerMoveMsg,
  type Role,
  type RoleAnswer,
  type RoleOffer,
  type TextMsg,
} from 'src/netplay/common';
import { RTCHost } from 'src/netplay/host';
import { store } from 'src/store';
import { AgentGameInput, agentGameInputSchema } from 'src/utils/agent-game';
import { isValidGameFile, playHintSound, progressFetch } from 'src/utils/common';
import {
  createGame,
  mapPointerButton,
  parseCheatCode,
  parseComboCode,
  positionMapping,
  requestFrame,
  watchDevRom,
} from 'src/utils/game';
import { listenGameKeyboard } from 'src/utils/game-keyboard';
import { GameInputCapture } from 'src/utils/screencast';
import { getCDNSrc } from 'src/utils/url';

const style = css`
  :where(:scope) {
    position: relative;
    display: block;
    background: black;

    &:state(playing) {
      cursor: none;
    }
  }
  .canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    background-color: black;
    pointer-events: none;
  }
  .chat {
    position: absolute;
    inset: auto auto 1rem 1rem;
    width: min(30vw, 20em);
    height: min(40vh, 50em);
  }
  .player-list {
    position: absolute;
    left: 50%;
    transform: translateX(-50%);
    bottom: 1rem;
    box-sizing: border-box;
    width: min(38em, 100vw);
    padding-inline: 1rem;
  }
`;

@customElement('m-stage')
@connectStore(store)
@connectStore(configure)
@adoptedStyle(style)
export class MStageElement extends GemElement {
  @attribute padding: string;
  @state playing: boolean;

  #inputCapture = new GameInputCapture();
  #agentInput = new AgentGameInput();
  #audioRef = createRef<HTMLAudioElement>();
  #chatRef = createRef<MRoomChatElement>();
  #canvasRef = createRef<NesboxCanvasElement>();

  #state = createState({
    messages: [] as TextMsg[],
    roles: {} as Partial<Record<Player, Role>>,
    cheats: [] as Exclude<ReturnType<typeof parseCheatCode>, undefined>[],
    cheatKeyHandles: {} as Record<string, (evt: KeyboardEvent) => void>,
    combos: [] as ReturnType<typeof parseComboCode>[],
    comboKeyHandles: {} as Record<string, (evt: KeyboardEvent) => void>,
    canvasWidth: 0,
    canvasHeight: 0,
    rotate: false,
  });

  get #settings() {
    return configure.user?.settings;
  }

  get #playing() {
    return configure.user?.playing;
  }

  get #userId() {
    return configure.user?.id;
  }

  get #isHost() {
    return this.#userId === this.#playing?.host;
  }

  get #game() {
    return store.games[this.#playing?.gameId || 0];
  }

  get #rom() {
    return this.#game?.rom;
  }

  get #isVisible() {
    return document.visibilityState === 'visible';
  }

  #abortController?: AbortController;
  #gameInstance?: Nes;
  #audioContext?: AudioContext;
  #audioStreamDestination?: MediaStreamAudioDestinationNode;
  #gainNode?: GainNode;
  #rtc?: RTCHost | RTCClient;

  #enableAudio = () => {
    // 在主机和客户机中都作为一个“允许播放”的状态开关
    // 用在重新聚焦后作为判断依据
    this.#gameInstance?.set_sound(true);

    if (this.#isHost) {
      this.#setVolume();
    } else {
      this.#audioRef.value!.muted = false;
    }
  };

  #resumeAudio = () => {
    if (this.#gameInstance?.sound()) {
      this.#enableAudio();
    }
  };

  #pauseAudio = () => {
    if (this.#isHost) {
      this.#setVolume(0);
    } else {
      this.#audioRef.value!.muted = true;
    }
  };

  #setVolume = (volume = this.#settings?.volume.game || 1) => {
    if (this.#gainNode) {
      this.#gainNode.gain.value = volume;
    }
  };

  #createAudioStream = () => {
    const stream = new MediaStream();

    this.#audioContext = new AudioContext({ sampleRate: this.#sampleRate });
    this.#audioStreamDestination = this.#audioContext.createMediaStreamDestination();
    this.#gainNode = this.#audioContext.createGain();
    this.#gainNode.gain.value = this.#settings?.volume.game || 1;
    this.#gainNode.connect(this.#audioContext.destination);
    stream.addTrack(this.#audioStreamDestination.stream.getAudioTracks()[0]);
    return stream;
  };

  #execCheat = () => {
    if (!this.#gameInstance) return;
    const readVal = (addr: number, len: number) => {
      return new Uint32Array(
        new Uint8Array(
          Array.from({ length: len === 3 ? 4 : len }, (_v, i) => {
            return this.#gameInstance!.read_ram(addr + i);
          }),
        ).buffer,
      )[0];
    };
    this.#state.cheats.forEach((cheat) => {
      const { enabled, addr, type, bytes, val, len } = cheat;
      if (!enabled) return;
      const write = () => bytes.forEach((byte, i) => this.#gameInstance!.write_ram(addr + i, byte));
      switch (type) {
        case 0:
          write();
          break;
        case 1:
          write();
          cheat.enabled = false;
          break;
        case 2:
          if (readVal(addr, len) > val) write();
          break;
        case 3:
          if (readVal(addr, len) < val) write();
          break;
      }
    });
  };

  #currentComboMap = new Map<ReturnType<typeof parseComboCode>, number>();
  #stepCombo = () => {
    this.#currentComboMap.forEach((index, combo) => {
      const prevFrame = combo.frames[index - 1];
      const frame = combo.frames[index];
      if (frame === prevFrame) {
        this.#currentComboMap.set(combo, index + 1);
        return;
      }
      prevFrame?.forEach((key) => {
        this.#onKeyUp(new KeyboardEvent('keyup', { key }));
      });
      if (frame) {
        frame.forEach((key) => {
          this.#onKeyDown(new KeyboardEvent('keydown', { key }));
        });
        this.#currentComboMap.set(combo, index + 1);
      } else {
        this.#currentComboMap.delete(combo);
      }
    });
  };

  #sampleRate = 44100;
  #bufferSize = this.#sampleRate / 60;
  #nextStartTime = 0;
  #loop = () => {
    if (!this.#gameInstance || !this.#isVisible) return;
    this.#execCheat();
    this.#stepCombo();
    const frameNum = this.#agentInput.tick(() => this.#gameInstance!.clock_frame());

    const memory = this.#gameInstance.mem();

    const framePtr = this.#gameInstance.frame(
      !!this.#rtc?.needSendFrame(),
      this.#settings?.video.rtcImprove !== RTCTransportType.CLIP || frameNum % 180 === 0,
    );
    const frameLen = this.#gameInstance.frame_len();
    this.#canvasRef.value!.paint(new Uint8Array(memory.buffer, framePtr, frameLen));

    const qoiFramePtr = this.#gameInstance.qoi_frame();
    const qoiFrameLen = this.#gameInstance.qoi_frame_len();
    this.#rtc?.sendFrame(new Uint8Array(memory.buffer, qoiFramePtr, qoiFrameLen), frameNum);

    if (!this.#gameInstance.sound() || !this.#audioContext || !this.#audioStreamDestination || !this.#gainNode) return;
    const audioBuffer = this.#audioContext.createBuffer(1, this.#bufferSize, this.#sampleRate);
    this.#gameInstance.audio_callback(audioBuffer.getChannelData(0));
    const node = this.#audioContext.createBufferSource();
    node.connect(this.#gainNode);
    node.connect(this.#audioStreamDestination);
    node.buffer = audioBuffer;
    const start = clamp(this.#audioContext.currentTime, this.#nextStartTime, this.#audioContext.currentTime + 4 / 60);
    node.start(start);
    this.#nextStartTime = start + 1 / 60;
  };

  hostRomBuffer?: ArrayBuffer;
  #loadRom = async () => {
    this.#agentInput.reset('ROM changed', true);
    this.#inputCapture.clear();
    this.#gameInstance = undefined;
    this.hostRomBuffer = undefined;
    const controller = new AbortController();
    this.#abortController = controller;

    try {
      const url = new URL(this.#rom!);
      let romBuffer = (await progressFetch(getCDNSrc(this.#rom!), { signal: controller.signal })).buffer;
      let filename = url.pathname.split('/').pop()!;

      // 街机模拟器依赖 zip 档文件名，所以不能修改文件名
      // 不是街机需要解压 zip 档
      if (!url.searchParams.has('arcade') && this.#game!.platform !== ScGamePlatform.Arcade) {
        const folder = await JSZip.loadAsync(romBuffer);
        const file = Object.values(folder.files).find((e) => isValidGameFile(e.name))!;
        romBuffer = await file.async('arraybuffer');
        filename = file.name;
      }

      // 区分通用 wasm 游戏
      if (this.#game!.platform === ScGamePlatform.Wasm4) {
        filename = `${filename}.wasm4.wasm`;
      }

      const game: Nes = await createGame(filename, romBuffer, this.#sampleRate, this.#game!.maxPlayer);
      if (controller.signal.aborted || !this.isConnected) return;

      this.#state({
        canvasWidth: game.width(),
        canvasHeight: game.height(),
        rotate: game.rotate(),
      });
      this.#gameInstance = game;
      if (this.#isHost) {
        this.hostRomBuffer = romBuffer;
      }
    } catch (err) {
      if (controller.signal.aborted && err?.name === 'AbortError') return;
      logger.error(err);
      throw new Error(typeof err === 'string' ? err : 'ROM load fail');
    }
    this.#nextStartTime = 0;
  };

  #onMessage = ({ detail }: CustomEvent<ChannelMessage | ArrayBuffer>) => {
    if (detail instanceof ArrayBuffer) {
      if (this.#gameInstance) {
        const memory = this.#gameInstance.mem();
        const qoiBuffer = new Uint8Array(detail);
        if (qoiBuffer.length <= 4) return;
        const part = new Uint8Array(detail, qoiBuffer.length - 4, 4);
        const framePtr = this.#gameInstance.decode_qoi(qoiBuffer);
        const frameLen = this.#gameInstance.decode_qoi_len();
        const frame = new Uint8Array(memory.buffer, framePtr, frameLen);
        this.#canvasRef.value!.paint(frame, [...part]);
      }
      return;
    }
    switch (detail.type) {
      // both
      case ChannelMessageType.CHAT_TEXT:
        if (detail.userId) {
          playHintSound(detail.userId === this.#userId ? 'sended' : 'received');
        }
        this.#state({ messages: [detail as TextMsg, ...this.#state.messages] });
        break;
      // both
      case ChannelMessageType.ROLE_ANSWER: {
        const roleIds = new Set(Object.values(this.#state.roles).map((role) => role?.userId));
        const newRoles = (detail as RoleAnswer).roles;
        if (
          Object.values(newRoles).some(
            (role) => role?.userId && !roleIds.has(role.userId) && role.userId !== this.#userId,
          )
        ) {
          playHintSound('joined');
        }
        for (const player of [Player.One, Player.Two, Player.Three, Player.Four]) {
          if (newRoles[player]?.userId !== this.#state.roles[player]?.userId) this.#inputCapture.clear(player);
        }
        this.#state({ roles: { ...newRoles } });
        break;
      }
      // host
      case ChannelMessageType.KEYDOWN:
      case ChannelMessageType.KEYUP: {
        const { player, button } = detail as KeyDownMsg | KeyUpMsg;
        const pressed = detail.type === ChannelMessageType.KEYDOWN;
        if (this.#gameInstance) {
          this.#gameInstance.handle_button_event(player, button, pressed);
          this.#inputCapture.update(player, button, pressed);
        }
        break;
      }
      // host
      case ChannelMessageType.POINTER_MOVE: {
        const { player, x, y, dx, dy } = detail as PointerMoveMsg;
        this.#gameInstance?.handle_motion_event(player, x, y, dx, dy);
        break;
      }
    }
  };

  #initRtc = () => {
    this.#rtc = this.#isHost ? new RTCHost() : new RTCClient();
    this.#rtc.addEventListener('message', this.#onMessage);

    this.#rtc.start({
      host: this.#playing!.host,
      audio: this.#audioRef.value!,
      stream: this.#createAudioStream(),
    });
  };

  #getGamepadButton = (event: KeyboardEvent | PointerEvent) => {
    const { keybinding } = this.#settings!;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const map: Record<string, Button> = {
      [keybinding.Up]: Button.JoypadUp,
      [keybinding.Left]: Button.JoypadLeft,
      [keybinding.Down]: Button.JoypadDown,
      [keybinding.Right]: Button.JoypadRight,
      [keybinding.A]: Button.JoypadA,
      [keybinding.B]: Button.JoypadB,
      [keybinding.C]: Button.JoypadC,
      [keybinding.TurboA]: Button.JoypadTurboA,
      [keybinding.TurboB]: Button.JoypadTurboB,
      [keybinding.TurboC]: Button.JoypadTurboC,
      [keybinding.Select]: Button.Select,
      [keybinding.Start]: Button.Start,
      [keybinding.Reset]: Button.Reset,
    };
    const map2: Record<string, Button> = {
      [keybinding.Up_2]: Button.JoypadUp,
      [keybinding.Left_2]: Button.JoypadLeft,
      [keybinding.Down_2]: Button.JoypadDown,
      [keybinding.Right_2]: Button.JoypadRight,
      [keybinding.A_2]: Button.JoypadA,
      [keybinding.B_2]: Button.JoypadB,
      [keybinding.C_2]: Button.JoypadC,
      [keybinding.TurboA_2]: Button.JoypadTurboA,
      [keybinding.TurboB_2]: Button.JoypadTurboB,
      [keybinding.TurboC_2]: Button.JoypadTurboC,
      [keybinding.Select_2]: Button.Select,
    };
    if (event instanceof PointerEvent) {
      const btn = mapPointerButton(event);
      return btn && { player: Player.One, btn };
    }
    const key = event.key.toLowerCase();
    if (key in map2) {
      return { player: Player.Two, btn: map2[key] };
    }
    if (key in map) {
      return { player: Player.One, btn: map[key] };
    }
  };

  #onPointerMove = (event: PointerEvent) => {
    this.playing = false;
    if (!this.#gameInstance) return;
    const [x, y, dx, dy] = positionMapping(event, this.#canvasRef.value!);
    if (this.#isHost) {
      this.#gameInstance.handle_motion_event(Player.One, x, y, dx, dy);
    } else {
      this.#rtc?.send(new PointerMoveMsg(x, y, dx, dy));
    }
  };

  #applyHostButton = (game: Nes | undefined, player: Player, button: Button, pressed: boolean) => {
    game?.handle_button_event(player, button, pressed);
    if (game === this.#gameInstance && (game || !pressed)) this.#inputCapture.update(player, button, pressed);
  };

  #pressButton = (player: Player, button: Button) => {
    const game = this.#gameInstance;
    if (game && this.#isHost && player === Player.One) {
      this.#agentInput.manualPress(button, () => this.#applyHostButton(game, player, button, false));
    }
    if (button !== Button.PointerPrimary && button !== Button.PointerSecondary) {
      this.playing = true;
    }
    if (button === Button.Reset) {
      this.#gameInstance?.reset();
    } else {
      this.#enableAudio();
    }
    if (this.#isHost) {
      this.#applyHostButton(this.#gameInstance, player, button, true);
    } else {
      this.#rtc?.send(new KeyDownMsg(button));
      // Remote clients send a button only; the host assigns their actual player.
      const role = this.#rtc?.getPlayer(this.#userId!);
      if (role !== undefined) this.#inputCapture.update(role, button, true);
    }
  };

  #onPressButton = (event: CustomEvent<CustomGamepadButton>) => {
    this.#pressButton(event.detail.player, event.detail.btn);
  };

  #onKeyDown = (event: KeyboardEvent) => {
    const button = this.#getGamepadButton(event);
    if (button) {
      this.#pressButton(button.player, button.btn);
      event.stopPropagation();
      event.preventDefault();
      return () => this.#releaseButton(button.player, button.btn);
    } else {
      hotkeys({
        enter: (event: KeyboardEvent) => {
          this.#chatRef.value?.focus();
          event.stopPropagation();
        },
        ...this.#state.cheatKeyHandles,
        ...this.#state.comboKeyHandles,
      })(event);
    }
  };

  // fixed `setPointerCapture` stage
  #stopPropagation = (event: PointerEvent, onlyInputElement = false) => {
    if (!onlyInputElement || event.composedPath()[0] instanceof HTMLInputElement) {
      event.stopPropagation();
    }
  };

  #onPointerDown = (event: PointerEvent) => {
    const button = this.#getGamepadButton(event);
    if (!button) return;
    this.setPointerCapture(event.pointerId);
    this.#onPointerMove(event);
    this.#pressButton(button.player, button.btn);
  };

  #releaseButton = (player: Player, button: Button) => {
    if (this.#isHost) {
      this.#applyHostButton(this.#gameInstance, player, button, false);
      if (player === Player.One) this.#agentInput.manualRelease(button);
    } else {
      this.#rtc?.send(new KeyUpMsg(button));
      const role = this.#rtc?.getPlayer(this.#userId!);
      if (role !== undefined) this.#inputCapture.update(role, button, false);
    }
  };

  #onReleaseButton = (event: CustomEvent<CustomGamepadButton>) => {
    this.#releaseButton(event.detail.player, event.detail.btn);
  };

  #onKeyUp = (event: KeyboardEvent) => {
    const button = this.#getGamepadButton(event);
    if (!button) return;
    this.#releaseButton(button.player, button.btn);
  };

  #onPointerUp = (event: PointerEvent) => {
    const button = this.#getGamepadButton(event);
    if (!button) return;
    this.#releaseButton(button.player, button.btn);
  };

  #getMaskFactor = () => [
    !configure.windowHasFocus,
    configure.searchState,
    configure.settingsState,
    configure.friendListState,
  ];

  #hasMask = () => this.#getMaskFactor().every((e) => !e);

  #canAgentPlay = (game = this.#gameInstance, roomId = this.#playing?.id) =>
    !!(
      game &&
      game === this.#gameInstance &&
      this.hostRomBuffer &&
      roomId &&
      roomId === this.#playing?.id &&
      this.#isHost &&
      this.#rtc instanceof RTCHost &&
      this.#rtc.getPlayer(this.#userId!) === Player.One &&
      !this.#rtc.connMap.size &&
      this.isConnected &&
      this.#isVisible &&
      this.#hasMask() &&
      !this.#currentComboMap.size &&
      !this.#agentInput.manualActive
    );

  /** Check the active game and whether it accepts agent P1 input. Observe the visible game canvas with a browser screenshot. */
  @agentTool({ name: 'get-game-info' })
  #getGameInfo() {
    return {
      game: this.#game?.name,
      width: this.#state.canvasWidth,
      height: this.#state.canvasHeight,
      player: 1,
      available: this.#canAgentPlay() && !this.#agentInput.busy,
      busy: this.#agentInput.busy,
      soloHostOnly: true,
    };
  }

  /** Play short P1 joypad sequences in the current solo-hosted game. Inspect the live canvas before and after each call. The game keeps running between calls. */
  @agentTool({ name: 'play-game', inputSchema: agentGameInputSchema, parameters: ['steps'] })
  #playGame(steps: unknown) {
    const game = this.#gameInstance;
    const roomId = this.#playing?.id;
    return this.#agentInput.run(
      steps,
      (button, pressed) => this.#applyHostButton(game, Player.One, button, pressed),
      () => this.#canAgentPlay(game, roomId),
    );
  }

  @effect((i) => [i.#settings?.video.refreshRate])
  #refreshRate = () => {
    if (this.#isHost) {
      return requestFrame(this.#loop, this.#settings?.video.refreshRate);
    }
  };

  @effect((i) => [i.#playing?.id])
  #resetRTC = () => {
    this.#agentInput.reset('Room changed');
    if (this.#playing) {
      this.#inputCapture.clear();
      this.#rtc?.destroy();
      this.#audioContext?.close();
      this.#initRtc();
    }
  };

  @memo((i) => [i.#playing?.gameId, i.#settings?.cheat])
  #updateCheats = () => {
    const gameId = this.#playing?.gameId;
    const cheatSettings = this.#settings?.cheat;
    if (!gameId || !cheatSettings) return;
    const cheats = (cheatSettings[gameId] || []).map((cheat) => parseCheatCode(cheat)).filter(isNotNullish);

    this.#state({
      cheats,
      cheatKeyHandles: Object.fromEntries(
        cheats
          .filter((cheat) => cheat.cheat.toggleKey)
          .map((cheat) => [
            cheat.cheat.toggleKey,
            (evt: KeyboardEvent) => {
              cheat.enabled = !cheat.enabled;
              evt.stopPropagation();
            },
          ]),
      ),
    });
  };

  @memo((i) => [i.#playing?.gameId, i.#settings?.cheat])
  #updateCombos = () => {
    const gameId = this.#playing?.gameId;
    const comboSettings = this.#settings?.combo;
    if (!gameId || !comboSettings) return;
    const combos = (comboSettings[gameId] || []).map((combo) => parseComboCode(combo));

    this.#state({
      combos,
      comboKeyHandles: Object.fromEntries(
        combos.map((combo) => [
          combo.combo.binding,
          (evt: KeyboardEvent) => {
            // only once combo
            if (this.#currentComboMap.size) return;
            this.#currentComboMap.set(combo, 0);
            evt.stopPropagation();
          },
        ]),
      ),
    });
  };

  @effect((i) => [i.#rom])
  #showLoading = () => {
    if (this.#rom) {
      this.#abortController?.abort();
      waitLoading(this.#loadRom(), {
        transparent: true,
        position: this.#hasMask() ? 'center' : 'start',
      });
    }
  };

  @effect((i) => i.#getMaskFactor())
  #updateAudio = () => {
    if (this.#hasMask()) {
      this.#resumeAudio();
      changeLoading({ position: 'center' });
    } else {
      this.#agentInput.cancel('Game lost focus or is covered');
      this.#pauseAudio();
      changeLoading({ position: 'start' });
    }
  };

  @mounted()
  #init = () => {
    this.addEventListener('pointermove', this.#onPointerMove);
    const disposeKeyboard = listenGameKeyboard(this, this.#onKeyDown);
    const disposeCapture = this.#inputCapture.connect();
    const disposeAgentInput = this.#agentInput.connect();
    this.addEventListener('pointerdown', this.#onPointerDown);
    this.addEventListener('pointerup', this.#onPointerUp);
    addEventListener(globalEvents.PRESS_BUTTON, this.#onPressButton);
    addEventListener(globalEvents.RELEASE_BUTTON, this.#onReleaseButton);
    return () => {
      disposeAgentInput();
      this.#abortController?.abort();
      this.#audioContext?.close();
      disposeKeyboard();
      disposeCapture();
      this.#rtc?.destroy();
      this.removeEventListener('pointermove', this.#onPointerMove);
      this.removeEventListener('pointerdown', this.#onPointerDown);
      this.removeEventListener('pointerup', this.#onPointerUp);
      removeEventListener(globalEvents.PRESS_BUTTON, this.#onPressButton);
      removeEventListener(globalEvents.RELEASE_BUTTON, this.#onReleaseButton);
    };
  };

  render = () => {
    const { messages, roles, canvasWidth, canvasHeight, rotate } = this.#state;

    return html`
      <nesbox-canvas
        ${this.#canvasRef}
        class="canvas"
        .width=${canvasWidth}
        .height=${canvasHeight}
        .rotate=${rotate}
        .filter=${this.#settings?.video.filter || VideoFilter.DEFAULT}
        style=${styleMap({
          padding: this.padding,
          imageRendering: this.#settings?.video.render || VideoRenderMethod.PIXELATED,
        })}
      ></nesbox-canvas>
      <audio ${this.#audioRef} hidden></audio>
      <m-room-chat
        ${this.#chatRef}
        class="chat"
        .messages=${messages}
        @pointerdown=${(evt: PointerEvent) => this.#stopPropagation(evt, true)}
        @submit=${({ detail }: CustomEvent<TextMsg>) => this.#rtc?.send(detail)}
      ></m-room-chat>
      <m-room-player-list
        class="player-list"
        .isHost=${this.#isHost}
        .roles=${roles}
        @pointerdown=${this.#stopPropagation}
        @rolechange=${({ detail }: CustomEvent<RoleOffer>) => this.#rtc?.send(detail)}
        @kickout=${({ detail }: CustomEvent<number>) => this.#rtc?.kickOutRole(detail)}
        @disableplayer=${({ detail }: CustomEvent<Player>) => this.#rtc?.disablePlayer(detail)}
      ></m-room-player-list>
    `;
  };

  getThumbnail = () => {
    return this.#canvasRef.value!.captureThumbnail();
  };

  screenshot = () => {
    return this.#canvasRef.value!.screenshot();
  };

  getStream = () => {
    const videoTrack = this.#canvasRef.value!.captureVideoTrack();
    const audioTrack = this.#isHost
      ? this.#audioStreamDestination!.stream.getAudioTracks()[0]
      : (this.#audioRef.value!.srcObject as MediaStream).getAudioTracks()[0];
    return {
      stream: new MediaStream([videoTrack, audioTrack]),
      stopStream: () => {
        videoTrack.stop();
      },
    };
  };

  getState = async (): Promise<GameState | undefined> => {
    if (!this.#gameInstance) return;
    // await jszip
    const state = await this.#gameInstance.state();
    if (state.length === 0) {
      const buffer = this.#gameInstance.mem().buffer;
      logger.warn(`Saved wasm memory: ${buffer.byteLength / 1024}KB`);
      return {
        type: gameStateType.WASM,
        // eslint-disable-next-line @typescript-eslint/ban-ts-comment
        // @ts-ignore
        ptr: String(this.#gameInstance.ptr),
        buffer,
      };
    } else {
      return {
        type: gameStateType.NORMAL,
        buffer: state.buffer as ArrayBuffer,
      };
    }
  };

  loadState = ({ buffer, type, ptr }: GameState) => {
    if (!this.#gameInstance) return;
    this.#agentInput.cancel('Game state loaded');
    const stateArray = new Uint8Array(buffer);
    if (type === gameStateType.WASM) {
      const mem: WebAssembly.Memory = this.#gameInstance.mem();
      if (stateArray.length > mem.buffer.byteLength) {
        mem.grow((stateArray.length - mem.buffer.byteLength) / (64 * 1024));
      }
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      this.#gameInstance.ptr = Number(ptr);
      new Uint8Array(mem.buffer).set(stateArray);
    } else {
      this.#gameInstance.load_state(stateArray);
    }
  };

  getRam = () => {
    if (!this.#gameInstance) return;
    // 兼容没有 ram_map 方法的 wasm 游戏
    try {
      return {
        bytes: this.#gameInstance.ram(),
        map: this.#gameInstance.ram_map(),
      };
    } catch (err) {
      logger.warn('Read ram error', err);
    }
  };
}

export type GameState = {
  type: string;
  buffer: ArrayBuffer;
  ptr?: string;
};

watchDevRom();
