import { Button } from '@mantou/nes';

const style = css`
  :host {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    width: max-content;
    padding: 0.375rem;
    border-radius: 0.4rem;
    background: #171a21e6;
    color: #fff;
    font:
      600 0.6875rem / 1 system-ui,
      sans-serif;
    pointer-events: none;
    user-select: none;
  }
  .directions,
  .actions {
    display: grid;
    gap: 2px;
  }
  .directions {
    grid-template: repeat(3, 1.125rem) / repeat(3, 1.125rem);
  }
  .actions {
    grid-template: repeat(3, 1.125rem) / repeat(3, 1.55rem);
  }
  .key,
  .center {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    border-radius: 0.2rem;
    background: #3d434e;
    color: #f4f5f7;
  }
  .key[data-pressed] {
    background: #ffd466;
    color: #171a21;
  }
  .center {
    grid-area: 2 / 2;
    background: #272c35;
  }
  .up {
    grid-area: 1 / 2;
  }
  .left {
    grid-area: 2 / 1;
  }
  .right {
    grid-area: 2 / 3;
  }
  .down {
    grid-area: 3 / 2;
  }
  .system {
    font-size: 0.5625rem;
  }
`;

@customElement('nesbox-gamepad-display')
@adoptedStyle(style)
@shadow()
export class NesboxGamepadDisplayElement extends GemElement {
  @property buttons: readonly Button[] = [];

  #key = (button: Button, label: string, name: string, extra = '') => html`
    <span
      class=${`key ${name} ${extra}`}
      data-button=${name}
      ?data-pressed=${this.buttons.includes(button)}
    >${label}</span>
  `;

  render = () => html`
    <div class="directions">
      ${this.#key(Button.JoypadUp, '↑', 'up')}
      ${this.#key(Button.JoypadLeft, '←', 'left')}
      <span class="center"></span>
      ${this.#key(Button.JoypadRight, '→', 'right')}
      ${this.#key(Button.JoypadDown, '↓', 'down')}
    </div>
    <div class="actions">
      ${this.#key(Button.JoypadTurboB, 'TB', 'turbo-b')}
      ${this.#key(Button.JoypadTurboA, 'TA', 'turbo-a')}
      ${this.#key(Button.JoypadTurboC, 'TC', 'turbo-c')}
      ${this.#key(Button.JoypadB, 'B', 'b')}
      ${this.#key(Button.JoypadA, 'A', 'a')}
      ${this.#key(Button.JoypadC, 'C', 'c')}
      ${this.#key(Button.Select, 'SEL', 'select', 'system')}
      ${this.#key(Button.Start, 'ST', 'start', 'system')}
      ${this.#key(Button.Reset, 'RST', 'reset', 'system')}
    </div>
  `;
}
