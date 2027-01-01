import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { clearGameInputCapture, gameInputCaptureStore } from 'src/utils/screencast';

const style = css`
  dy-input-capture::part(container) {
    left: 50%;
    right: auto;
    bottom: calc(env(safe-area-inset-bottom, 0px) + 1rem);
    transform: translateX(-50%);
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.35em;
    width: max-content;
    max-width: calc(100vw - 2rem);
    margin: 0;
    padding: 0.35em;
    border: 1px solid rgba(255, 255, 255, 0.25);
    border-radius: 0.6em;
    background: rgba(17, 20, 27, 0.88);
    box-shadow: 0 0.2em 0.6em rgba(0, 0, 0, 0.25);
    font-size: clamp(1rem, 2.4vw, 1.5rem);
    line-height: 1.2;
    user-select: none;
  }
  dy-input-capture::part(kbd) {
    box-sizing: border-box;
    min-width: 1.8em;
    margin: 0;
    padding: 0.25em 0.5em;
    border: 1px solid rgba(255, 255, 255, 0.4);
    border-radius: 0.35em;
    background: #303641;
    color: white;
    font:
      600 1em / 1.2 system-ui,
      sans-serif;
    text-align: center;
    white-space: nowrap;
  }
  dy-input-capture::part(pressed) {
    background: #f5f7fa;
    border-color: #f5f7fa;
    color: #171a21;
    box-shadow: inset 0 -0.12em 0 rgba(0, 0, 0, 0.2);
  }
  dy-input-capture::part(pointer) {
    box-sizing: border-box;
    width: 2rem;
    border: 2px solid white;
    box-shadow: 0 0 0 2px rgba(17, 20, 27, 0.9);
  }
  /* Keep the game recording hints below the navigation and native title bar,
     on the opposite side of the screen from the wrapping player list. */
  dy-input-capture.game::part(container) {
    top: calc(var(--titlebar-area-height, 0px) + env(safe-area-inset-top, 0px) + 5.5rem);
    bottom: auto;
  }
  dy-input-capture.game::part(kbd) {
    border-radius: 999px;
    font-weight: 700;
  }
`;

@customElement('m-screencast')
@adoptedStyle(contentsContainer)
@adoptedStyle(style)
@connectStore(configure)
@connectStore(gameInputCaptureStore)
export class MScreencastElement extends GemElement {
  @effect(() => [configure.screencastMode, configure.windowHasFocus])
  #reset = () => {
    if (!configure.screencastMode || !configure.windowHasFocus) clearGameInputCapture();
  };

  @mounted()
  #init = () => {
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener('blur', clearGameInputCapture, { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) clearGameInputCapture();
      },
      { signal },
    );
    window.addEventListener('gamepaddisconnected', clearGameInputCapture, { signal });
    return () => {
      controller.abort();
      clearGameInputCapture();
    };
  };

  render = () => {
    const { keys } = gameInputCaptureStore;
    const game = keys !== undefined;
    return html`
      <dy-input-capture
        v-if=${!!configure.screencastMode}
        class=${classMap({ game })}
        .keys=${keys}
        .releaseDelay=${game ? 2000 : 1500}
        ?pointer-disabled=${game}
      ></dy-input-capture>
    `;
  };
}
