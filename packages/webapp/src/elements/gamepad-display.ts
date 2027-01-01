import { Button, Player } from '@mantou/nes';
import gamepadImg from 'src/images/gamepad2.svg?raw';

// The settings use the original square viewBox and their existing key
// positions. Crop only the recording copy's empty vertical margins.
const recordingGamepad = gamepadImg.replace(/viewBox="[^"]+"/, 'viewBox="0 112 512 288"');

const buttonParts: Partial<Record<Button, string>> = {
  [Button.JoypadUp]: 'up',
  [Button.JoypadLeft]: 'left',
  [Button.JoypadDown]: 'down',
  [Button.JoypadRight]: 'right',
  [Button.JoypadA]: 'a',
  [Button.JoypadB]: 'b',
  [Button.JoypadC]: 'c',
  [Button.JoypadTurboA]: 'turbo-a',
  [Button.JoypadTurboB]: 'turbo-b',
  [Button.JoypadTurboC]: 'turbo-c',
  [Button.Start]: 'start',
  [Button.Select]: 'select',
  [Button.Reset]: 'reset',
};

const style = css`
  :host {
    display: block;
    width: var(--controller-width, clamp(13rem, 28vw, 21rem));
    position: relative;
    pointer-events: none;
    user-select: none;
  }
  dy-use {
    display: block;
    width: 100%;
    aspect-ratio: 512 / 288;
    filter: drop-shadow(0 2px 4px #0009);
  }
  dy-use::part(labels) {
    display: inline;
  }
  .player {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    padding: 0.1em 0.5em;
    border-radius: 0.4em;
    background: #20232b;
    color: #fff;
    font: 700 0.8rem system-ui, sans-serif;
  }
  ${Object.values(buttonParts)
    .map(
      (part) => `
        dy-use.${part}::part(${part}) {
          fill: #fff6bc;
          stroke: #ee7d18;
          stroke-width: 5;
          paint-order: stroke;
        }
      `,
    )
    .join('')}
`;

@customElement('nesbox-gamepad-display')
@adoptedStyle(style)
@shadow()
export class NesboxGamepadDisplayElement extends GemElement {
  @property player: Player = Player.One;
  @property buttons: readonly Button[] = [];

  render = () => {
    const held = Object.fromEntries(
      this.buttons.flatMap((button) => (buttonParts[button] ? [[buttonParts[button], true]] : [])),
    );
    return html`
      <dy-use .element=${recordingGamepad} class=${classMap(held)}></dy-use>
      <span class="player">P${this.player + 1}</span>
    `;
  };
}
