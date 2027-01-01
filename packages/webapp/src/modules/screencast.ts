import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { clearGameInputCapture, gameInputCaptureStore } from 'src/utils/screencast';

const style = css`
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
        ?pointer-disabled=${game}
      ></dy-input-capture>
    `;
  };
}
