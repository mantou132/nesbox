import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { clearGameInputCapture, gameInputCaptureStore } from 'src/utils/screencast';

const style = css`
  /* Keep game recording hints below the navigation and native title bar,
     away from the wrapping player list at the bottom. */ dy-input-capture.game::part(container) {
    top: calc(var(--titlebar-area-height, 0px) + env(safe-area-inset-top, 0px) + 5.5rem);
    bottom: auto;
  }
  dy-input-capture.game::part(kbd) {
    border-radius: 999px;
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
