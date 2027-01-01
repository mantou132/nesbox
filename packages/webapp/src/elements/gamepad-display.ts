import { Button } from '@mantou/nes';

const style = css`
  :host {
    display: block;
    width: max-content;
    padding: 0.3rem;
    border: 1px solid #b9b7ad;
    border-radius: 0.55rem;
    background: #d2d0c6;
    box-shadow:
      0 2px 5px #0008,
      inset 0 -2px 0 #9c9a90;
    font:
      700 0.625rem / 1 system-ui,
      sans-serif;
    color: #f4f5f7;
    pointer-events: none;
    user-select: none;
  }
  .faceplate {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.35rem;
    border-radius: 0.25rem;
    background: #24272c;
    box-shadow: inset 0 2px 2px #0006;
  }
  .directions {
    display: grid;
    grid-template: repeat(3, 1rem) / repeat(3, 1rem);
    filter: drop-shadow(0 1px 1px #0009);
  }
  .key,
  .center {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    background: #41464d;
  }
  .key[data-pressed] {
    background: #ffd466;
    color: #211b10;
  }
  .center {
    grid-area: 2 / 2;
  }
  .up {
    grid-area: 1 / 2;
    border-radius: 0.2rem 0.2rem 0 0;
  }
  .left {
    grid-area: 2 / 1;
    border-radius: 0.2rem 0 0 0.2rem;
  }
  .right {
    grid-area: 2 / 3;
    border-radius: 0 0.2rem 0.2rem 0;
  }
  .down {
    grid-area: 3 / 2;
    border-radius: 0 0 0.2rem 0.2rem;
  }
  .system {
    display: grid;
    gap: 0.2rem;
    width: 1.5rem;
    margin-top: 0.4rem;
    padding-top: 0.3rem;
    border-top: 2px solid #a34643;
  }
  .system .key {
    height: 0.625rem;
    border-radius: 1rem;
    background: #777b81;
    font-size: 0.45rem;
  }
  .actions {
    display: grid;
    grid-template: 0.875rem 1.25rem / repeat(3, 1.25rem);
    align-items: center;
    justify-items: center;
    gap: 0.2rem 0.125rem;
  }
  .actions .key {
    width: 100%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: #ad413e;
    box-shadow:
      0 1px 1px #0008,
      inset 0 -2px 0 #0004;
  }
  .actions .turbo {
    width: 0.875rem;
    background: #813837;
    font-size: 0.45rem;
  }
  .system .key[data-pressed],
  .actions .key[data-pressed] {
    background: #ffd466;
    color: #211b10;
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
    <div class="faceplate">
      <div class="directions">
        ${this.#key(Button.JoypadUp, '↑', 'up')}
        ${this.#key(Button.JoypadLeft, '←', 'left')}
        <span class="center"></span>
        ${this.#key(Button.JoypadRight, '→', 'right')}
        ${this.#key(Button.JoypadDown, '↓', 'down')}
      </div>
      <div class="system">
        ${this.#key(Button.Select, 'SEL', 'select')}
        ${this.#key(Button.Start, 'ST', 'start')}
        ${this.#key(Button.Reset, 'RST', 'reset')}
      </div>
      <div class="actions">
        ${this.#key(Button.JoypadTurboB, 'TB', 'turbo-b', 'turbo')}
        ${this.#key(Button.JoypadTurboA, 'TA', 'turbo-a', 'turbo')}
        ${this.#key(Button.JoypadTurboC, 'TC', 'turbo-c', 'turbo')}
        ${this.#key(Button.JoypadB, 'B', 'b')}
        ${this.#key(Button.JoypadA, 'A', 'a')}
        ${this.#key(Button.JoypadC, 'C', 'c')}
      </div>
    </div>
  `;
}
