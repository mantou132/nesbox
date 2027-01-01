import { Button, Player } from '@mantou/nes';
import { configure } from 'src/configure';

// Only P1 is shown in recordings; undefined means no game owns the overlay.
export const gameInputCaptureStore = createStore({
  buttons: undefined as readonly Button[] | undefined,
});

let owner: GameInputCapture | undefined;

export function clearGameInputCapture() {
  if (gameInputCaptureStore.buttons?.length) gameInputCaptureStore({ buttons: [] });
}

// Report already mapped input without participating in gameplay or key mapping.
export class GameInputCapture {
  connect = () => {
    owner = this;
    gameInputCaptureStore({ buttons: [] });
    return () => {
      if (owner !== this) return;
      owner = undefined;
      gameInputCaptureStore({ buttons: undefined });
    };
  };

  clear = (player?: Player) => {
    if (owner === this && (player === undefined || player === Player.One)) clearGameInputCapture();
  };

  update = (player: Player, button: Button, pressed: boolean) => {
    if (
      player !== Player.One ||
      owner !== this ||
      !configure.screencastMode ||
      !configure.windowHasFocus ||
      document.hidden
    )
      return;
    if (button === Button.PointerPrimary || button === Button.PointerSecondary || button === Button.Poweroff) return;
    const { buttons } = gameInputCaptureStore;
    if (!buttons || buttons.includes(button) === pressed) return;
    gameInputCaptureStore({ buttons: pressed ? [...buttons, button] : buttons.filter((value) => value !== button) });
  };
}
