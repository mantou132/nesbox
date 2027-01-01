import { history } from '@mantou/gem';
import { Player } from '@mantou/nes';
import { matchPath } from 'duoyun-ui/elements/route';
import { contentsContainer } from 'duoyun-ui/lib/styles';
import { configure } from 'src/configure';
import { routes } from 'src/routes';
import { theme } from 'src/theme';
import { clearGameInputCapture, gameInputCaptureStore } from 'src/utils/screencast';

const style = css`
  /* Gamepads are independent of the generic keyboard sequence overlay. */
  .gamepads {
    position: fixed;
    z-index: calc(${theme.popupZIndex} + 3);
    top: calc(var(--titlebar-area-height, 0px) + env(safe-area-inset-top, 0px) + 5.5rem);
    left: 50%;
    transform: translateX(-50%);
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    width: max-content;
    max-width: calc(100vw - 2rem);
    pointer-events: none;
    user-select: none;
  }
  .gamepads.multi {
    --controller-width: clamp(11rem, 24vw, 19rem);
  }
  @media (max-width: 420px) {
    .gamepads.multi {
      --controller-width: calc((100vw - 2.5rem) / 2);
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
    if (!configure.screencastMode) clearGameInputCapture(true);
    else if (!configure.windowHasFocus) clearGameInputCapture();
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
      clearGameInputCapture(true);
    };
  };

  render = () => {
    if (!configure.screencastMode) return html``;
    const { path } = history.getParams();
    if (!matchPath(routes.room.pattern, path) && !matchPath(routes.emulator.pattern, path)) {
      return html`<dy-input-capture></dy-input-capture>`;
    }

    const entries = Object.entries(gameInputCaptureStore.players || { [Player.One]: [] });
    return html`
      <div class=${classMap({ gamepads: true, multi: entries.length > 1 })} aria-hidden="true">
        ${entries.map(
          ([player, buttons]) => html`
            <nesbox-gamepad-display
              data-player=${Number(player) + 1}
              .player=${Number(player) as Player}
              .buttons=${buttons}
            ></nesbox-gamepad-display>
          `,
        )}
      </div>
    `;
  };
}
