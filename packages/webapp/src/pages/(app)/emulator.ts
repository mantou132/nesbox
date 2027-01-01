import { history } from '@mantou/gem';
import { agentTool } from '@mantou/gemkit';
import { Button, type Nes, Player } from '@mantou/nes';
import { Modal } from 'duoyun-ui/elements/modal';
import { createPath } from 'duoyun-ui/elements/route';
import { hotkeys } from 'duoyun-ui/lib/hotkeys';
import { locale } from 'duoyun-ui/lib/locale';
import { clamp } from 'duoyun-ui/lib/number';
import { configure, defaultKeybinding, setNesFile } from 'src/configure';
import type { NesboxCanvasElement } from 'src/elements/canvas';
import { routes } from 'src/routes';
import { AgentGameInput, agentGameInputSchema } from 'src/utils/agent-game';
import { createGame, mapPointerButton, positionMapping, requestFrame, watchDevRom } from 'src/utils/game';
import { listenGameKeyboard } from 'src/utils/game-keyboard';
import { GameInputCapture } from 'src/utils/screencast';

const style = css`
  .canvas {
    position: absolute;
    width: 100%;
    height: 100%;
    background-color: black;
    image-rendering: pixelated;
  }
  .nodata {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5em;
    place-content: center;
    place-items: center;
    margin-block-start: -10vh;
  }
  .nodata[hidden] {
    display: none;
  }
`;

@page({ title: routes.emulator.pageTitle })
@adoptedStyle(style)
@connectStore(configure)
export default class EmulatorPage extends GemElement {
  #inputCapture = new GameInputCapture();
  #agentInput = new AgentGameInput();
  #canvasRef = createRef<NesboxCanvasElement>();

  #state = createState({
    canvasWidth: 0,
    canvasHeight: 0,
    rotate: false,
  });

  get #isVisible() {
    return document.visibilityState === 'visible';
  }

  #game?: Nes;
  #audioContext?: AudioContext;

  #enableAudio = () => {
    this.#game?.set_sound(true);
  };

  #disableAudio = () => {
    this.#game?.set_sound(false);
  };

  #getGamepadButton = (event: KeyboardEvent | PointerEvent) => {
    const map: Record<string, Button> = {
      [defaultKeybinding.Up]: Button.JoypadUp,
      [defaultKeybinding.Left]: Button.JoypadLeft,
      [defaultKeybinding.Down]: Button.JoypadDown,
      [defaultKeybinding.Right]: Button.JoypadRight,
      [defaultKeybinding.A]: Button.JoypadA,
      [defaultKeybinding.B]: Button.JoypadB,
      [defaultKeybinding.C]: Button.JoypadC,
      [defaultKeybinding.TurboA]: Button.JoypadTurboA,
      [defaultKeybinding.TurboB]: Button.JoypadTurboB,
      [defaultKeybinding.TurboC]: Button.JoypadTurboC,
      [defaultKeybinding.Select]: Button.Select,
      [defaultKeybinding.Start]: Button.Start,
      [defaultKeybinding.Reset]: Button.Reset,
    };
    const map2: Record<string, Button> = {
      [defaultKeybinding.Up_2]: Button.JoypadUp,
      [defaultKeybinding.Left_2]: Button.JoypadLeft,
      [defaultKeybinding.Down_2]: Button.JoypadDown,
      [defaultKeybinding.Right_2]: Button.JoypadRight,
      [defaultKeybinding.A_2]: Button.JoypadA,
      [defaultKeybinding.B_2]: Button.JoypadB,
      [defaultKeybinding.C_2]: Button.JoypadC,
      [defaultKeybinding.TurboA_2]: Button.JoypadTurboA,
      [defaultKeybinding.TurboB_2]: Button.JoypadTurboB,
      [defaultKeybinding.TurboC_2]: Button.JoypadTurboC,
      [defaultKeybinding.Select_2]: Button.Select,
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
    if (!this.#game) return;
    const [x, y, dx, dy] = positionMapping(event, this.#canvasRef.value!);
    this.#game.handle_motion_event(Player.One, x, y, dx, dy);
  };

  #quit = async () => {
    await Modal.confirm('Back to Games');
    history.replace({ path: createPath(routes.login.pattern) });
  };

  #onKeyDown = (event: KeyboardEvent) => {
    const button = this.#getGamepadButton(event);
    if (!button) {
      hotkeys({ esc: this.#quit })(event);
      return;
    }
    if (button.btn === Button.Reset) {
      this.#agentInput.cancel('Manual reset');
      this.#game?.reset();
    } else {
      this.#enableAudio();
    }
    this.#pressButton(button.player, button.btn);
    return () => this.#releaseButton(button.player, button.btn);
  };

  #onPointerDown = (event: PointerEvent) => {
    const button = this.#getGamepadButton(event);
    if (!button) return;
    this.#enableAudio();
    const [x, y, dx, dy] = positionMapping(event, this.#canvasRef.value!);
    this.#game?.handle_motion_event(Player.One, x, y, dx, dy);
    this.#pressButton(Player.One, button.btn);
  };

  #onPointerUp = (event: PointerEvent) => {
    const button = this.#getGamepadButton(event);
    if (!button) return;
    this.#releaseButton(button.player, button.btn);
  };

  #applyButton = (game: Nes | undefined, player: Player, button: Button, pressed: boolean) => {
    game?.handle_button_event(player, button, pressed);
    if (game === this.#game && (game || !pressed)) this.#inputCapture.update(player, button, pressed);
  };

  #pressButton = (player: Player, button: Button) => {
    const game = this.#game;
    if (game && player === Player.One) {
      this.#agentInput.manualPress(button, () => this.#applyButton(game, player, button, false));
    }
    this.#applyButton(game, player, button, true);
  };

  #releaseButton = (player: Player, button: Button) => {
    this.#applyButton(this.#game, player, button, false);
    if (player === Player.One) this.#agentInput.manualRelease(button);
  };

  #canAgentPlay = (game = this.#game) =>
    !!(
      game &&
      game === this.#game &&
      this.isConnected &&
      this.#isVisible &&
      configure.openNesFile &&
      configure.windowHasFocus &&
      !configure.settingsState &&
      !configure.friendListState &&
      !configure.searchState &&
      !this.#agentInput.manualActive
    );

  /** Check the current local game and whether P1 input is available. Observe the visible game canvas with a browser screenshot. */
  @agentTool({ name: 'get-game-info' })
  #getGameInfo() {
    return {
      game: configure.openNesFile?.name,
      width: this.#state.canvasWidth,
      height: this.#state.canvasHeight,
      player: 1,
      available: this.#canAgentPlay() && !this.#agentInput.busy,
      busy: this.#agentInput.busy,
    };
  }

  /** Play short P1 joypad sequences in the current game. Inspect the live canvas before and after each call. The game keeps running between calls. */
  @agentTool({ name: 'play-game', inputSchema: agentGameInputSchema, parameters: ['steps'] })
  #playGame(steps: unknown) {
    const game = this.#game;
    return this.#agentInput.run(
      steps,
      (button, pressed) => this.#applyButton(game, Player.One, button, pressed),
      () => this.#canAgentPlay(game),
    );
  }

  #sampleRate = 44100;
  #bufferSize = this.#sampleRate / 60;
  #nextStartTime = 0;
  #loop = () => {
    if (!this.#game || !this.#isVisible) return;
    this.#agentInput.tick(() => this.#game!.clock_frame());

    const memory = this.#game.mem();

    const framePtr = this.#game.frame(false, false);
    const frameLen = this.#game.frame_len();
    this.#canvasRef.value!.paint(new Uint8Array(memory.buffer, framePtr, frameLen));

    if (!this.#game.sound() || !this.#audioContext) return;
    const audioBuffer = this.#audioContext.createBuffer(1, this.#bufferSize, this.#sampleRate);
    this.#game.audio_callback(audioBuffer.getChannelData(0));
    const node = this.#audioContext.createBufferSource();
    node.connect(this.#audioContext.destination);
    node.buffer = audioBuffer;
    const start = clamp(this.#audioContext.currentTime, this.#nextStartTime, this.#audioContext.currentTime + 4 / 60);
    node.start(start);
    this.#nextStartTime = start + 1 / 60;
  };

  @effect(() => [configure.openNesFile])
  #loadRom = async () => {
    this.#agentInput.reset('ROM changed', true);
    this.#inputCapture.clear();
    this.#game = undefined;
    const file = configure.openNesFile;
    if (!file) return;

    const game = await createGame(file.name, await file.arrayBuffer(), this.#sampleRate);
    if (configure.openNesFile !== file || !this.isConnected) return;
    this.#game = game;

    this.#state({
      canvasWidth: this.#game.width(),
      canvasHeight: this.#game.height(),
      rotate: this.#game.rotate(),
    });

    this.#nextStartTime = 0;
  };

  @effect()
  #frame = () => requestFrame(this.#loop);

  @effect(() => [configure.windowHasFocus])
  #updateAudio = () => (configure.windowHasFocus ? this.#enableAudio() : this.#disableAudio());

  @mounted()
  #init = () => {
    this.#audioContext = new AudioContext({ sampleRate: this.#sampleRate });

    this.addEventListener('pointermove', this.#onPointerMove);
    const disposeKeyboard = listenGameKeyboard(this, this.#onKeyDown);
    const disposeCapture = this.#inputCapture.connect();
    const disposeAgentInput = this.#agentInput.connect();
    this.addEventListener('pointerdown', this.#onPointerDown);
    this.addEventListener('pointerup', this.#onPointerUp);
    return () => {
      disposeAgentInput();
      this.#audioContext?.close();
      this.removeEventListener('pointermove', this.#onPointerMove);
      disposeKeyboard();
      disposeCapture();
      this.removeEventListener('pointerdown', this.#onPointerDown);
      this.removeEventListener('pointerup', this.#onPointerUp);
    };
  };

  render = () => {
    const { canvasWidth, canvasHeight, rotate } = this.#state;

    return html`
      <nesbox-canvas
        ${this.#canvasRef}
        class="canvas"
        .width=${canvasWidth}
        .height=${canvasHeight}
        .rotate=${rotate}
      ></nesbox-canvas>
      <div class="nodata" ?hidden=${!!configure.openNesFile}>
        <dy-heading lv="1">${locale.noData}</dy-heading>
        <dy-link .route=${routes.games}><dy-button>Back to Games</dy-button></dy-link>
      </div>
    `;
  };
}

watchDevRom((rom) => setNesFile(new File([rom.romBuffer], rom.filename)));
