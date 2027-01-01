import { history } from '@mantou/gem';
import { matchPath } from 'duoyun-ui/elements/route';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { routes } from 'src/routes';
import { theme } from 'src/theme';
import { clearGameInputCapture, gameInputCaptureStore } from 'src/utils/screencast';

const style = css`
  .gamepad {
    position: fixed;
    z-index: calc(${theme.popupZIndex} + 3);
    right: calc(1rem + env(safe-area-inset-right, 0px));
    bottom: calc(3.5rem + env(safe-area-inset-bottom, 0px));
    pointer-events: none;
    user-select: none;
  }
  /* The room's four player cards wrap to two rows on narrow screens.
     Keep the indicator above both the cards and the toolbar. */
  @media (max-width: 36rem) {
    .gamepad.room {
      bottom: calc(6.5rem + env(safe-area-inset-bottom, 0px));
    }
  }
  @media (max-width: 18rem) {
    .gamepad.room {
      bottom: calc(12rem + env(safe-area-inset-bottom, 0px));
    }
  }
`;

@customElement('m-screencast')
@adoptedStyle(contentsContainer)
@adoptedStyle(style)
@connectStore(configure)
@connectStore(history.store)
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
    window.addEventListener('blur', () => clearGameInputCapture(), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) clearGameInputCapture();
      },
      { signal },
    );
    window.addEventListener('gamepaddisconnected', () => clearGameInputCapture(), { signal });
    return () => {
      controller.abort();
      clearGameInputCapture();
    };
  };

  render = () => {
    if (!configure.screencastMode) return html``;
    const { path } = history.getParams();
    const room = matchPath(routes.room.pattern, path);
    if (!room && !matchPath(routes.emulator.pattern, path)) {
      return html`<dy-input-capture></dy-input-capture>`;
    }

    return html`
      <nesbox-gamepad-display
        class=${classMap({ gamepad: true, room: !!room })}
        aria-hidden="true"
        .buttons=${gameInputCaptureStore.buttons || []}
      ></nesbox-gamepad-display>
    `;
  };
}
