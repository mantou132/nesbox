import { addListener } from '@mantou/gem';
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
    const removeBlur = addListener(window, 'blur', clearGameInputCapture);
    const removeVisibility = addListener(document, 'visibilitychange', () => {
      if (document.hidden) clearGameInputCapture();
    });
    const removeGamepad = addListener(window, 'gamepaddisconnected', clearGameInputCapture);
    return () => {
      removeBlur();
      removeVisibility();
      removeGamepad();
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
